import { useCallback, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Compliance, DayRecord, Pension, Property, Tenancy, Txn, UberWeek } from './supabase'
import { Login } from './views/Login'
import { Month } from './views/Month'
import { Add } from './views/Add'
import { Tax } from './views/Tax'
import { Uber } from './views/Uber'
import { Properties } from './views/Properties'
import { Submit } from './views/Submit'
import { num } from './supabase'
import { RATES } from './tax'

type Tab = 'month' | 'add' | 'tax' | 'uber' | 'props' | 'submit'
const ICONS: Record<Tab, string> = { month: '£', add: '＋', tax: '％', uber: '🚗', props: '🏠', submit: '⬆' }

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [tab, setTab] = useState<Tab>('month')
  const [txns, setTxns] = useState<Txn[]>([])
  const [weeks, setWeeks] = useState<UberWeek[]>([])
  const [props, setProps] = useState<Property[]>([])
  const [tenancies, setTenancies] = useState<Tenancy[]>([])
  const [compliance, setCompliance] = useState<Compliance[]>([])
  const [days, setDays] = useState<DayRecord[]>([])
  const [pension, setPension] = useState<Pension | null>(null)
  const [opening, setOpening] = useState<Record<string, number>>({})
  const [error, setError] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true) })
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const load = useCallback(async () => {
    setError('')
    const [t, w, p, pn, st, tn, cp, dr] = await Promise.all([
      supabase.from('fin_transactions').select('*').order('txn_date', { ascending: true }),
      supabase.from('fin_uber_weeks').select('*').order('week_start', { ascending: true }),
      supabase.from('fin_properties').select('id,name').order('name'),
      supabase.from('fin_pension_years').select('*').eq('tax_year', RATES.taxYear).maybeSingle(),
      supabase.from('fin_settings').select('key,value').like('key', 'opening:%'),
      supabase.from('fin_tenancies').select('*').order('start_date', { ascending: false }),
      supabase.from('fin_compliance').select('*'),
      supabase.from('uber_day_records').select('date,net_payout,business_miles,trips,status').gte('date', RATES.start).order('date', { ascending: true }),
    ])
    const err = t.error || w.error || p.error || pn.error || st.error || tn.error || cp.error || dr.error
    if (err) { setError(err.message); return }
    setTxns((t.data ?? []).map(r => ({ ...r, amount: num(r.amount) })) as Txn[])
    setWeeks((w.data ?? []).map(r => ({ ...r, customer_payments: num(r.customer_payments), tips: num(r.tips), fees: num(r.fees), net_payout: num(r.net_payout), miles: num(r.miles) })) as UberWeek[])
    setProps((p.data ?? []) as Property[])
    setTenancies((tn.data ?? []).map(r => ({ ...r, monthly_rent: r.monthly_rent == null ? null : num(r.monthly_rent), deposit_amount: r.deposit_amount == null ? null : num(r.deposit_amount) })) as Tenancy[])
    setCompliance((cp.data ?? []) as Compliance[])
    setDays((dr.data ?? []).map(r => ({ ...r, net_payout: num(r.net_payout), business_miles: num(r.business_miles) })) as DayRecord[])
    setPension(pn.data ? { tax_year: pn.data.tax_year, gross_pension: num(pn.data.gross_pension), tax_deducted: num(pn.data.tax_deducted) } : null)
    const o: Record<string, number> = {}
    for (const r of st.data ?? []) o[String(r.key).slice(8)] = num((r.value as { amount?: number }).amount)
    setOpening(o)
  }, [])

  useEffect(() => { if (session) void load() }, [session, load])

  if (!ready) return <div className="center">Loading…</div>
  if (!session) return <Login />

  const data = { txns, weeks, days, props, tenancies, compliance, pension, opening, reload: load }
  return (
    <div className="app">
      <header><h1>MoneyManager</h1><button className="link" onClick={() => supabase.auth.signOut()}>Sign out</button></header>
      {error && <p className="error">{error}</p>}
      <main>
        {tab === 'month' && <Month {...data} goAdd={() => setTab('add')} />}
        {tab === 'add' && <Add {...data} done={() => setTab('month')} />}
        {tab === 'tax' && <Tax key={pension ? `${pension.gross_pension}-${pension.tax_deducted}` : 'none'} {...data} />}
        {tab === 'uber' && <Uber {...data} />}
        {tab === 'props' && <Properties {...data} />}
        {tab === 'submit' && <Submit {...data} />}
      </main>
      <nav>
        {([['month', 'Money'], ['add', 'Add'], ['tax', 'Tax'], ['uber', 'Uber'], ['props', 'Property'], ['submit', 'Submit']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); window.scrollTo(0, 0) }}><span className="ico">{ICONS[k]}</span>{l}</button>
        ))}
      </nav>
    </div>
  )
}
