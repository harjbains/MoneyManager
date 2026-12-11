import { useState } from 'react'
import { supabase, gbp, today, KINDS, CORE_KINDS, health, latestByKind } from '../supabase'
import type { Compliance, Property, Tenancy, Txn } from '../supabase'
import { QUARTERS, propFigures } from '../mtd'

interface P { props: Property[]; tenancies: Tenancy[]; compliance: Compliance[]; txns: Txn[]; reload: () => Promise<void> }
const dmy = (d: string | null) => (d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : '—')
const YEAR = { start: '2026-04-06', end: '2027-04-05' }

export function Properties({ props, tenancies, compliance, txns, reload }: P) {
  const [t, setT] = useState({ property_id: '', tenant_name: '', start_date: '', end_date: '', monthly_rent: '', deposit_amount: '', deposit_scheme: '', deposit_ref: '' })
  const [c, setC] = useState({ property_id: '', kind: 'gas_safety', done_on: '', expires_on: '', reference: '' })
  const [msg, setMsg] = useState('')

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

  return (
    <>
      {props.map(p => {
        const latest = latestByKind(compliance, p.id)
        const list = tenancies.filter(x => x.property_id === p.id)
        const current = list.filter(x => !x.end_date || x.end_date >= today())
        const past = list.filter(x => x.end_date && x.end_date < today())
        const f = propFigures(txns, { start: YEAR.start, end: YEAR.end }, p.id)
        const costs = f.repairs + f.premises + f.professional + f.other
        return (
          <div className="card" key={p.id}>
            <h3>{p.name}</h3>
            <div className="chips">
              {CORE_KINDS.concat(Object.keys(latest).filter(k => !CORE_KINDS.includes(k))).map(k => {
                const rec = latest[k]; const h = health(rec?.expires_on ?? null)
                return <span key={k} className={`chip ${h}`}>{KINDS[k]}: {rec?.expires_on ? dmy(rec.expires_on) : 'not recorded'}</span>
              })}
            </div>
            {current.length === 0 && <div className="muted small">No current tenancy recorded.</div>}
            {current.map(x => (
              <div key={x.id} className="row between">
                <div><div>{x.tenant_name}</div><div className="muted small">From {dmy(x.start_date)}{x.end_date ? ` to ${dmy(x.end_date)}` : ''}{x.monthly_rent != null ? ` · ${gbp(x.monthly_rent)} a month` : ''}</div>
                  {x.deposit_scheme && <div className="muted small">Deposit {x.deposit_amount != null ? gbp(x.deposit_amount) : ''} {x.deposit_scheme} {x.deposit_ref}</div>}</div>
                <button className="link" onClick={() => endTenancy(x.id)}>End today</button>
              </div>
            ))}
            {past.length > 0 && <details><summary>Past tenancies ({past.length})</summary>{past.map(x => <div key={x.id} className="muted small">{x.tenant_name}: {dmy(x.start_date)} to {dmy(x.end_date)}</div>)}</details>}
            <hr />
            <div className="small muted">This tax year, money that has actually moved</div>
            <div className="row between small"><span>Rent received</span><span className="mono">{gbp(f.rent)}</span></div>
            <div className="row between small"><span>Costs</span><span className="mono">{gbp(costs)}</span></div>
            <div className="row between small"><span>Mortgage interest</span><span className="mono">{gbp(f.finance)}</span></div>
          </div>
        )
      })}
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
      <p className="muted small">Quarters used for submissions: {QUARTERS.map(q => q.id).join(', ')}. Add rent and costs through Add, choosing Property and the property name.</p>
    </>
  )
}
