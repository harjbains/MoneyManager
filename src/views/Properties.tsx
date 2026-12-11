import { useMemo, useState } from 'react'
import { supabase, gbp, today, KINDS, CORE_KINDS, health, latestByKind } from '../supabase'
import type { Compliance, Property, Tenancy, Txn } from '../supabase'
import { buildPeriods } from '../periods'

interface P { props: Property[]; tenancies: Tenancy[]; compliance: Compliance[]; txns: Txn[]; reload: () => Promise<void> }
const dmy = (d: string | null) => (d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '—')

export function Properties({ props, tenancies, compliance, txns, reload }: P) {
  const [t, setT] = useState({ property_id: '', tenant_name: '', start_date: '', end_date: '', monthly_rent: '', deposit_amount: '', deposit_scheme: '', deposit_ref: '' })
  const [c, setC] = useState({ property_id: '', kind: 'gas_safety', done_on: '', expires_on: '', reference: '' })
  const [msg, setMsg] = useState('')
  const [sel, setSel] = useState<string>('all')
  const [periodId, setPeriodId] = useState('')
  const [catFilter, setCatFilter] = useState('')
  const periods = useMemo(() => buildPeriods(txns, today()), [txns])
  const period = periods.find(x => x.id === periodId) ?? periods[0]

  async function addTenancy(e: React.FormEvent) {
    e.preventDefault(); setMsg('')
    if (!t.property_id || !t.tenant_name || !t.start_date) { setMsg('Choose a property, enter the tenant and start date'); return }
    const { error } = await supabase.from('fin_tenancies').insert({
      property_id: t.property_id, tenant_name: t.tenant_name, start_date: t.start_date, end_date: t.end_date || null,
      monthly_rent: t.monthly_rent ? Number(t.monthly_rent) : null, deposit_amount: t.deposit_amount ? Number(t.deposit_amount) : null,
      deposit_scheme: t.deposit_scheme, deposit_ref: t.deposit_ref,
    })
    if (error) { setMsg(error.message); return }
    setT({ ...t, tenant_name: '', start_date: '', end_date: '', monthly_rent: '', deposit_amount: '', deposit_scheme: '', deposit_ref: '' }); await reload()
  }
  async function addCompliance(e: React.FormEvent) {
    e.preventDefault(); setMsg('')
    if (!c.property_id) { setMsg('Choose a property'); return }
    const { error } = await supabase.from('fin_compliance').insert({ property_id: c.property_id, kind: c.kind, done_on: c.done_on || null, expires_on: c.expires_on || null, reference: c.reference })
    if (error) { setMsg(error.message); return }
    setC({ ...c, done_on: '', expires_on: '', reference: '' }); await reload()
  }
  async function endTenancy(id: string) { await supabase.from('fin_tenancies').update({ end_date: today() }).eq('id', id); await reload() }

  const inPeriod = (t: Txn) => t.txn_date >= period.start && t.txn_date <= period.end
  const propTx = (id: string | null) => txns.filter(t => t.source === 'property' && t.property_id === id && inPeriod(t))
  const totals = (list: Txn[]) => {
    const act = list.filter(t => t.status === 'actual')
    const rent = act.filter(t => t.direction === 'in').reduce((a, t) => a + t.amount, 0)
    const expected = list.filter(t => t.status === 'planned' && t.direction === 'in').reduce((a, t) => a + t.amount, 0)
    const finance = act.filter(t => t.direction === 'out' && t.category === 'Mortgage interest').reduce((a, t) => a + t.amount, 0)
    const costs = act.filter(t => t.direction === 'out' && t.category !== 'Mortgage interest').reduce((a, t) => a + t.amount, 0)
    return { rent, expected, finance, costs, profit: rent - costs - finance }
  }

  function Portfolio() {
    const rows = props.map(p => ({ p, t: totals(propTx(p.id)) }))
    const unassigned = txns.filter(t => t.source === 'property' && !t.property_id && inPeriod(t))
    const all = rows.reduce((a, r) => ({ rent: a.rent + r.t.rent, costs: a.costs + r.t.costs, finance: a.finance + r.t.finance, profit: a.profit + r.t.profit }), { rent: 0, costs: 0, finance: 0, profit: 0 })
    return (
      <>
        {unassigned.length > 0 && <p className="alert">{unassigned.length} property entr{unassigned.length > 1 ? 'ies are' : 'y is'} not assigned to a property, so not counted below. Edit them on the Money tab.</p>}
        <div className="card">
          <h3>{period.label}, money that has actually moved</h3>
          {rows.map(({ p, t }) => (
            <div key={p.id} className="row between" onClick={() => setSel(p.id)} style={{ cursor: 'pointer' }}>
              <span>{p.name}</span><span className="mono">{gbp(t.rent)} in · {gbp(t.costs + t.finance)} out · <strong className={t.profit < 0 ? 'out' : ''}>{gbp(t.profit)}</strong></span>
            </div>
          ))}
          <hr />
          <div className="row between"><strong>All properties</strong><span className="mono">{gbp(all.rent)} in · {gbp(all.costs + all.finance)} out · <strong className={all.profit < 0 ? 'out' : ''}>{gbp(all.profit)}</strong></span></div>
          <p className="muted small">Rent counts when received (cash basis). Profit here is before the 20% mortgage interest credit.</p>
        </div>
      </>
    )
  }

  function Detail({ p }: { p: Property }) {
    const latest = latestByKind(compliance, p.id)
    const list = tenancies.filter(x => x.property_id === p.id).sort((a, b) => b.start_date.localeCompare(a.start_date))
    const tx = propTx(p.id)
    const t = totals(tx)
    const spend = tx.filter(x => x.direction === 'out').sort((a, b) => b.txn_date.localeCompare(a.txn_date))
    const byCat = new Map<string, number>()
    for (const x of spend.filter(x => x.status === 'actual')) byCat.set(x.category || 'Other', (byCat.get(x.category || 'Other') ?? 0) + x.amount)
    const shownSpend = catFilter ? spend.filter(x => (x.category || 'Other') === catFilter) : spend
    const rentIn = (x: Tenancy) => txns.filter(r => r.property_id === p.id && r.direction === 'in' && r.status === 'actual' && r.category === 'Rent' && r.txn_date >= x.start_date && (!x.end_date || r.txn_date <= x.end_date)).reduce((a, r) => a + r.amount, 0)
    return (
      <>
        <div className="card">
          <h3>{p.name}</h3>
          <div className="chips">
            {CORE_KINDS.concat(Object.keys(latest).filter(k => !CORE_KINDS.includes(k))).map(k => {
              const rec = latest[k]; const h = health(rec?.expires_on ?? null)
              return <span key={k} className={`chip ${h}`}>{KINDS[k]}: {rec?.expires_on ? dmy(rec.expires_on) : 'not recorded'}</span>
            })}
          </div>
        </div>
        <div className="card">
          <h3>Accounts, {period.label}</h3>
          <div className="row between"><span>Rent received</span><span className="mono">{gbp(t.rent)}</span></div>
          {t.expected > 0 && <div className="row between muted"><span>Rent still expected</span><span className="mono">{gbp(t.expected)}</span></div>}
          {[...byCat.entries()].filter(([c]) => c !== 'Mortgage interest').map(([c, v]) => <div key={c} className="row between"><span>{c}</span><span className="mono">-{gbp(v)}</span></div>)}
          {t.finance > 0 && <div className="row between"><span>Mortgage interest</span><span className="mono">-{gbp(t.finance)}</span></div>}
          <hr />
          <div className="row between"><strong>Profit before interest credit</strong><strong className={t.profit < 0 ? 'out' : ''}>{gbp(t.profit)}</strong></div>
        </div>
        <div className="card">
          <h3>Expenses</h3>
          {byCat.size > 0 && <div className="pills"><button type="button" className={catFilter === '' ? 'on' : ''} onClick={() => setCatFilter('')}>All</button>{[...byCat.keys()].map(c => <button type="button" key={c} className={catFilter === c ? 'on' : ''} onClick={() => setCatFilter(c)}>{c}</button>)}</div>}
          {shownSpend.length === 0 && <p className="muted small">No expenses recorded for this property in this period.</p>}
          <ul className="list">{shownSpend.map(x => (
            <li key={x.id}><div className="rowtop"><div><div>{x.category || 'Other'}</div><div className="muted small">{dmy(x.txn_date)}{x.note ? ` · ${x.note}` : ''}{x.status === 'planned' ? ' · planned' : ''}</div></div><div className="amt out">{gbp(x.amount)}</div></div></li>
          ))}</ul>
        </div>
        <div className="card">
          <h3>Tenancies</h3>
          {list.length === 0 && <p className="muted small">None recorded. Add one below.</p>}
          {list.map(x => {
            const current = !x.end_date || x.end_date >= today()
            return (
              <div key={x.id} className="row between">
                <div>
                  <div>{x.tenant_name} {current ? <span className="badge">Current</span> : <span className="badge">Past</span>}</div>
                  <div className="muted small">{dmy(x.start_date)} to {x.end_date ? dmy(x.end_date) : 'ongoing'}{x.monthly_rent != null ? ` · ${gbp(x.monthly_rent)} a month` : ''}</div>
                  <div className="muted small">Rent received in this tenancy: {gbp(rentIn(x))}</div>
                  {x.deposit_scheme && <div className="muted small">Deposit {x.deposit_amount != null ? gbp(x.deposit_amount) : ''} {x.deposit_scheme} {x.deposit_ref}</div>}
                </div>
                {current && <button className="link" onClick={() => endTenancy(x.id)}>End today</button>}
              </div>
            )
          })}
        </div>
      </>
    )
  }

  return (
    <>
      <div className="pills">
        {[{ id: 'all', name: 'All properties' }, ...props].map(p => <button type="button" key={p.id} className={sel === p.id ? 'on' : ''} onClick={() => { setSel(p.id); setCatFilter('') }}>{p.name}</button>)}
      </div>
      <label>Period
        <select value={period.id} onChange={e => setPeriodId(e.target.value)}>{periods.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
      </label>
      {sel === 'all' ? Portfolio() : Detail({ p: props.find(x => x.id === sel) ?? props[0] })}
      <details className="card" open={false}>
        <summary>Add a tenancy</summary>
        <form onSubmit={addTenancy} className="card" style={{ border: 0, padding: 0 }}>
          <label>Property<select value={t.property_id} onChange={e => setT({ ...t, property_id: e.target.value })}><option value="">Choose…</option>{props.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Tenant name<input value={t.tenant_name} onChange={e => setT({ ...t, tenant_name: e.target.value })} /></label>
          <label>Start date<input type="date" value={t.start_date} onChange={e => setT({ ...t, start_date: e.target.value })} /></label>
          <label>End date (if fixed)<input type="date" value={t.end_date} onChange={e => setT({ ...t, end_date: e.target.value })} /></label>
          <label>Rent per month (£)<input inputMode="decimal" value={t.monthly_rent} onChange={e => setT({ ...t, monthly_rent: e.target.value })} /></label>
          <label>Deposit (£)<input inputMode="decimal" value={t.deposit_amount} onChange={e => setT({ ...t, deposit_amount: e.target.value })} /></label>
          <label>Deposit scheme<input value={t.deposit_scheme} onChange={e => setT({ ...t, deposit_scheme: e.target.value })} /></label>
          <label>Deposit reference<input value={t.deposit_ref} onChange={e => setT({ ...t, deposit_ref: e.target.value })} /></label>
          <button className="primary">Save tenancy</button>
        </form>
      </details>
      <details className="card">
        <summary>Add a safety certificate</summary>
        <form onSubmit={addCompliance} className="card" style={{ border: 0, padding: 0 }}>
          <label>Property<select value={c.property_id} onChange={e => setC({ ...c, property_id: e.target.value })}><option value="">Choose…</option>{props.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
          <label>Type<select value={c.kind} onChange={e => setC({ ...c, kind: e.target.value })}>{Object.entries(KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label>Date done<input type="date" value={c.done_on} onChange={e => setC({ ...c, done_on: e.target.value })} /></label>
          <label>Expires<input type="date" value={c.expires_on} onChange={e => setC({ ...c, expires_on: e.target.value })} /></label>
          <label>Reference<input value={c.reference} onChange={e => setC({ ...c, reference: e.target.value })} /></label>
          <button className="primary">Save certificate</button>
        </form>
      </details>
      {msg && <p className="error">{msg}</p>}
      <p className="muted small">Add rent and costs with the Add tab: choose Property, then the property name.</p>
    </>
  )
}
