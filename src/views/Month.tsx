import { useMemo, useState } from 'react'
import { supabase, gbp, today } from '../supabase'
import { complianceAlerts } from '../supabase'
import type { Compliance, Property, Txn } from '../supabase'

interface P { txns: Txn[]; props: Property[]; compliance: Compliance[]; opening: Record<string, number>; reload: () => Promise<void>; goAdd: () => void }

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
type Filter = 'all' | 'out' | 'in' | 'todo'

const dayLabel = (iso: string) =>
  new Date(iso + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })

export function Month({ txns, props, compliance, opening, reload, goAdd }: P) {
  const alerts = complianceAlerts(props, compliance)
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d })
  const [filter, setFilter] = useState<Filter>('all')
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [edit, setEdit] = useState<{ amount: string; date: string; note: string } | null>(null)
  const [openInput, setOpenInput] = useState('')
  const key = monthKey(cursor)
  const isThisMonth = key === monthKey(new Date())
  const t0 = today()

  const list = useMemo(() => txns.filter(t => t.txn_date.startsWith(key)), [txns, key])
  const sum = (f: (t: Txn) => boolean) => list.filter(f).reduce((a, t) => a + t.amount, 0)
  const inA = sum(t => t.direction === 'in' && t.status === 'actual')
  const inP = sum(t => t.direction === 'in' && t.status === 'planned')
  const outA = sum(t => t.direction === 'out' && t.status === 'actual')
  const outP = sum(t => t.direction === 'out' && t.status === 'planned')
  const open = opening[key] ?? 0
  const now = open + inA - outA
  const end = now + inP - outP

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return list
      .filter(t => filter === 'all' || (filter === 'todo' ? t.status === 'planned' : t.direction === filter))
      .filter(t => !needle || `${t.category} ${t.note} ${t.source}`.toLowerCase().includes(needle))
      .sort((a, b) => b.txn_date.localeCompare(a.txn_date))
  }, [list, filter, q])
  const groups = useMemo(() => {
    const m = new Map<string, Txn[]>()
    for (const t of shown) m.set(t.txn_date, [...(m.get(t.txn_date) ?? []), t])
    return [...m.entries()]
  }, [shown])

  async function setOpening() {
    const amount = Number(openInput)
    if (openInput.trim() === '' || Number.isNaN(amount)) return
    await supabase.from('fin_settings').upsert({ key: `opening:${key}`, value: { amount } })
    setOpenInput(''); await reload()
  }
  async function markPaid(t: Txn) { await supabase.from('fin_transactions').update({ status: 'actual' }).eq('id', t.id); setOpenId(null); await reload() }
  async function remove(t: Txn) { if (confirm('Delete this entry?')) { await supabase.from('fin_transactions').delete().eq('id', t.id); setOpenId(null); await reload() } }
  async function saveEdit(t: Txn) {
    if (!edit) return
    const amount = Number(edit.amount)
    if (!(amount > 0)) return
    await supabase.from('fin_transactions').update({ amount, txn_date: edit.date, note: edit.note }).eq('id', t.id)
    setEdit(null); setOpenId(null); await reload()
  }
  const shift = (n: number) => { setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1)); setOpenId(null) }
  const toggle = (t: Txn) => { setEdit(null); setOpenId(openId === t.id ? null : t.id) }

  return (
    <>
      {alerts > 0 && <p className="alert">{alerts} property safety item{alerts > 1 ? 's' : ''} overdue, due soon or not recorded. See Property.</p>}
      <div className="row between monthbar">
        <button aria-label="Previous month" onClick={() => shift(-1)}>‹</button>
        <div className="center-col">
          <strong>{cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</strong>
          {!isThisMonth && <button className="link" onClick={() => { const d = new Date(); d.setDate(1); setCursor(d) }}>Back to this month</button>}
        </div>
        <button aria-label="Next month" onClick={() => shift(1)}>›</button>
      </div>

      <div className="card big hero">
        <div className="muted">{isThisMonth ? 'In the account now' : 'Balance at last paid entry'}</div>
        <div className={`figure ${now < 0 ? 'out' : ''}`}>{gbp(now)}</div>
        <div className="muted small">Expected at month end</div>
        <div className={`mid ${end < 0 ? 'out' : ''}`}>{gbp(end)}</div>
      </div>
      <div className="tiles">
        <div className="tile"><div className="muted small">Still to come in</div><div className="in">{gbp(inP)}</div></div>
        <div className="tile"><div className="muted small">Still to leave</div><div className="out">{gbp(outP)}</div></div>
        <div className="tile"><div className="muted small">Received so far</div><div>{gbp(inA)}</div></div>
        <div className="tile"><div className="muted small">Spent so far</div><div>{gbp(outA)}</div></div>
      </div>
      <details className="card">
        <summary>Opening balance {gbp(open)}{open === 0 ? ' (not set)' : ''} · change</summary>
        <div className="row"><input inputMode="decimal" placeholder="Balance on the 1st" value={openInput} onChange={e => setOpenInput(e.target.value)} /><button onClick={setOpening}>Save</button></div>
      </details>

      <div className="seg">
        {([['all', 'All'], ['out', 'Out'], ['in', 'In'], ['todo', 'To do']] as [Filter, string][]).map(([k, l]) => (
          <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      <input className="search" type="search" placeholder="Search this month" value={q} onChange={e => setQ(e.target.value)} />

      {groups.length === 0 && (
        <div className="card big">
          <p className="muted">{list.length === 0 ? 'Nothing recorded for this month yet.' : 'Nothing matches.'}</p>
          {list.length === 0 && <button className="primary" onClick={goAdd}>Add the first entry</button>}
        </div>
      )}
      {groups.map(([date, items]) => (
        <section key={date}>
          <h2>{date === t0 ? 'Today' : dayLabel(date)}</h2>
          <ul className="list">
            {items.map(t => {
              const overdue = t.status === 'planned' && t.txn_date < t0
              return (
                <li key={t.id} className={`${t.status} ${openId === t.id ? 'open' : ''}`} onClick={() => toggle(t)}>
                  <div className="rowtop">
                    <div>
                      <div>{t.category || t.source}</div>
                      <div className="muted small">
                        {t.note || t.source}
                        {t.status === 'planned' && <span className={`badge ${overdue ? 'late' : ''}`}>{overdue ? 'Overdue' : 'Planned'}</span>}
                      </div>
                    </div>
                    <div className={`amt ${t.direction}`}>{t.direction === 'in' ? '+' : '−'}{gbp(t.amount)}</div>
                  </div>
                  {openId === t.id && (
                    <div className="actions" onClick={e => e.stopPropagation()}>
                      {edit ? (
                        <>
                          <label>Amount (£)<input inputMode="decimal" value={edit.amount} onChange={e => setEdit({ ...edit, amount: e.target.value })} /></label>
                          <label>Date<input type="date" value={edit.date} onChange={e => setEdit({ ...edit, date: e.target.value })} /></label>
                          <label>Note<input value={edit.note} onChange={e => setEdit({ ...edit, note: e.target.value })} /></label>
                          <div className="row"><button className="primary" onClick={() => saveEdit(t)}>Save</button><button onClick={() => setEdit(null)}>Cancel</button></div>
                        </>
                      ) : (
                        <div className="row">
                          {t.status === 'planned' && <button className="primary" onClick={() => markPaid(t)}>{t.direction === 'in' ? 'Received' : 'Paid'}</button>}
                          <button onClick={() => setEdit({ amount: String(t.amount), date: t.txn_date, note: t.note })}>Edit</button>
                          <button className="danger" onClick={() => remove(t)}>Delete</button>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </>
  )
}
