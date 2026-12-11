import { useMemo, useState } from 'react'
import { supabase, gbp, num, today } from '../supabase'
import type { DayRecord, UberWeek } from '../supabase'
import { mileageAllowance, RATES } from '../tax'

const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10)
const short = (d: string) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const weekLabel = (mon: string) => `Mon ${short(mon)} – Sun ${short(addDays(mon, 6))}`
const mondayOf = (d: string) => { const x = new Date(d + 'T12:00:00Z'); const dow = (x.getUTCDay() + 6) % 7; return addDays(d, -dow) }
const blank = { customer: '', tips: '', fees: '', miles: '', net: '' }

export function Uber({ weeks, days, reload }: { weeks: UberWeek[]; days: DayRecord[]; reload: () => Promise<void> }) {
  const byStart = useMemo(() => new Map(weeks.map(w => [w.week_start, w])), [weeks])
  // Every Monday-to-Sunday week from the start of the tax year to the current week, newest first.
  const allWeeks = useMemo(() => {
    const out: string[] = []
    for (let m = mondayOf(today()); m >= RATES.start; m = addDays(m, -7)) out.push(m)
    return out
  }, [])
  const firstMissing = allWeeks.slice().reverse().find(m => !byStart.has(m)) ?? allWeeks[0]
  const milesFor = (m: string) => days.filter(d => d.date >= m && d.date <= addDays(m, 6) && d.status !== 'missed').reduce((a, d) => a + d.business_miles, 0)
  const formFor = (m: string) => {
    const w = byStart.get(m)
    if (w) return { customer: String(w.customer_payments), tips: String(w.tips), fees: String(w.fees), miles: String(w.miles), net: String(w.net_payout) }
    const miles = milesFor(m)
    return { ...blank, miles: miles ? String(Math.round(miles * 10) / 10) : '' }
  }
  const [week, setWeek] = useState(firstMissing)
  const [f, setF] = useState(() => formFor(firstMissing))
  const [msg, setMsg] = useState('')

  const mapMiles = milesFor(week)
  const existing = byStart.get(week)
  function choose(m: string) { setWeek(m); setMsg(''); setF(formFor(m)) }

  const tot = weeks.reduce((a, w) => ({ c: a.c + w.customer_payments, t: a.t + w.tips, f: a.f + w.fees, n: a.n + w.net_payout, m: a.m + w.miles }), { c: 0, t: 0, f: 0, n: 0, m: 0 })

  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg('')
    const c = num(f.customer), t = num(f.tips), fe = num(f.fees)
    if (c === 0 && t === 0 && fe === 0 && num(f.miles) === 0) { setMsg('Enter the figures from the weekly earnings report'); return }
    const { error } = await supabase.from('fin_uber_weeks').upsert(
      { week_start: week, customer_payments: c, tips: t, fees: fe, net_payout: f.net === '' ? c + t - fe : num(f.net), miles: num(f.miles) },
      { onConflict: 'user_id,week_start' })
    if (error) { setMsg(error.message); return }
    await reload()
    const next = allWeeks.slice().reverse().find(m => m !== week && !byStart.has(m))
    setMsg(`Saved ${weekLabel(week)}.`)
    if (next) choose(next)
  }

  const missing = allWeeks.filter(m => !byStart.has(m) && addDays(m, 6) < today())
  return (
    <>
      <div className="card">
        <div className="row between"><span>Weeks recorded</span><strong>{weeks.length}</strong></div>
        <div className="row between"><span>Customer payments</span><span>{gbp(tot.c)}</span></div>
        <div className="row between"><span>Tips</span><span>{gbp(tot.t)}</span></div>
        <div className="row between"><span>Uber fees</span><span>{gbp(tot.f)}</span></div>
        <div className="row between"><span>Net payout</span><strong>{gbp(tot.n)}</strong></div>
        <div className="row between"><span>Business miles</span><span>{tot.m.toLocaleString('en-GB')}</span></div>
        <div className="row between"><span>Mileage allowance (55p / 25p)</span><span>{gbp(mileageAllowance(tot.m))}</span></div>
      </div>
      {missing.length > 0 && <p className="alert">{missing.length} finished week{missing.length > 1 ? 's' : ''} still to enter, starting {weekLabel(missing[missing.length - 1])}.</p>}

      <h2>Enter a weekly earnings report</h2>
      <form className="card" onSubmit={save}>
        <label>Week (Monday to Sunday)
          <select value={week} onChange={e => choose(e.target.value)}>
            {allWeeks.map(m => <option key={m} value={m}>{weekLabel(m)}{byStart.has(m) ? ' ✓' : addDays(m, 6) >= today() ? ' (this week)' : ' – to enter'}</option>)}
          </select>
        </label>
        {existing && <p className="muted small">Already recorded. Saving will replace it.</p>}
        <label>Customer payments (£)<input inputMode="decimal" value={f.customer} onChange={e => setF({ ...f, customer: e.target.value })} /></label>
        <label>Tips (£)<input inputMode="decimal" value={f.tips} onChange={e => setF({ ...f, tips: e.target.value })} /></label>
        <label>Uber fees (£), service fee plus any other deductions<input inputMode="decimal" value={f.fees} onChange={e => setF({ ...f, fees: e.target.value })} /></label>
        <label>Net payout (£, optional)<input inputMode="decimal" value={f.net} onChange={e => setF({ ...f, net: e.target.value })} placeholder="worked out if blank" /></label>
        <label>Business miles
          <input inputMode="decimal" value={f.miles} onChange={e => setF({ ...f, miles: e.target.value })} />
          {!existing && mapMiles > 0 && <span className="small">Prefilled from your daily records: {Math.round(mapMiles * 10) / 10} miles</span>}
          {existing && mapMiles > 0 && Math.abs(mapMiles - num(f.miles)) > 0.5 && (
            <span className="small">Daily records total {Math.round(mapMiles * 10) / 10} miles. <button type="button" className="link" onClick={() => setF({ ...f, miles: String(Math.round(mapMiles * 10) / 10) })}>Use that</button></span>)}
        </label>
        <button className="primary">Save week</button>
        {msg && <p className={msg.startsWith('Saved') ? 'in' : 'error'}>{msg}</p>}
      </form>

      <h2>Weeks</h2>
      <ul className="list">
        {allWeeks.map(m => {
          const w = byStart.get(m)
          return (
            <li key={m} onClick={() => { choose(m); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
              <div className="rowtop">
                <div><div>{weekLabel(m)}</div><div className="muted small">{w ? `${w.miles} miles · fees ${gbp(w.fees)} · gross ${gbp(w.customer_payments + w.tips)}` : 'Not entered'}</div></div>
                <div className="amt">{w ? gbp(w.net_payout) : <span className="badge late">To enter</span>}</div>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
