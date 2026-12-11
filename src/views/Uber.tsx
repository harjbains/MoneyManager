import { useState } from 'react'
import { supabase, gbp, num } from '../supabase'
import type { DayRecord, UberWeek } from '../supabase'
import { mileageAllowance } from '../tax'

export function Uber({ weeks, days, reload }: { weeks: UberWeek[]; days: DayRecord[]; reload: () => Promise<void> }) {
  const [f, setF] = useState({ week_start: '', customer: '', tips: '', fees: '', miles: '', net: '' })
  const [msg, setMsg] = useState('')
  const tot = weeks.reduce((a, w) => ({ c: a.c + w.customer_payments, t: a.t + w.tips, f: a.f + w.fees, n: a.n + w.net_payout, m: a.m + w.miles }), { c: 0, t: 0, f: 0, n: 0, m: 0 })

  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg('')
    const d = new Date(f.week_start + 'T00:00:00Z')
    if (!f.week_start || d.getUTCDay() !== 1) { setMsg('Week start must be a Monday'); return }
    const c = num(f.customer), t = num(f.tips), fe = num(f.fees)
    const { error } = await supabase.from('fin_uber_weeks').upsert(
      { week_start: f.week_start, customer_payments: c, tips: t, fees: fe, net_payout: f.net === '' ? c + t - fe : num(f.net), miles: num(f.miles) },
      { onConflict: 'user_id,week_start' })
    if (error) { setMsg(error.message); return }
    setF({ week_start: '', customer: '', tips: '', fees: '', miles: '', net: '' }); await reload()
  }

  const sorted = [...weeks].sort((a, b) => b.week_start.localeCompare(a.week_start))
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
      <h2>Daily net payout (from Map Engine)</h2>
      <ul className="list">
        {[...days].reverse().slice(0, 14).map(d => (
          <li key={d.date}><div><div>{d.date.slice(8)}/{d.date.slice(5, 7)}</div><div className="muted small">{d.business_miles} miles{d.status === 'missed' ? ' · missed' : ''}</div></div><div className="right">{gbp(d.net_payout)}</div></li>
        ))}
        {days.length === 0 && <li className="muted small">No daily records yet.</li>}
      </ul>
      <h2>Add or correct a week</h2>
      <form className="card" onSubmit={save}>
        <label>Week start (Monday)<input type="date" value={f.week_start} onChange={e => setF({ ...f, week_start: e.target.value })} /></label>
        <label>Customer payments (£)<input inputMode="decimal" value={f.customer} onChange={e => setF({ ...f, customer: e.target.value })} /></label>
        <label>Tips (£)<input inputMode="decimal" value={f.tips} onChange={e => setF({ ...f, tips: e.target.value })} /></label>
        <label>Uber fees (£)<input inputMode="decimal" value={f.fees} onChange={e => setF({ ...f, fees: e.target.value })} /></label>
        <label>Net payout (£, optional)<input inputMode="decimal" value={f.net} onChange={e => setF({ ...f, net: e.target.value })} placeholder="worked out if blank" /></label>
        <label>Business miles<input inputMode="decimal" value={f.miles} onChange={e => setF({ ...f, miles: e.target.value })} /></label>
        <button className="primary">Save week</button>
        {msg && <p className="error">{msg}</p>}
      </form>
      <h2>Weeks</h2>
      <ul className="list">
        {sorted.map(w => (
          <li key={w.id}>
            <div><div>Week of {w.week_start.slice(8)}/{w.week_start.slice(5, 7)}</div><div className="muted small">{w.miles} miles · fees {gbp(w.fees)}</div></div>
            <div className="right"><div>{gbp(w.net_payout)}</div><div className="muted small">gross {gbp(w.customer_payments + w.tips)}</div></div>
          </li>
        ))}
      </ul>
    </>
  )
}
