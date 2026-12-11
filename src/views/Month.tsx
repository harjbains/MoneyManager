import { useMemo, useState } from 'react'
import { supabase, gbp } from '../supabase'
import { complianceAlerts } from '../supabase'
import type { Compliance, Property, Txn } from '../supabase'

interface P { txns: Txn[]; props: Property[]; compliance: Compliance[]; opening: Record<string, number>; reload: () => Promise<void> }

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

export function Month({ txns, props, compliance, opening, reload }: P) {
  const alerts = complianceAlerts(props, compliance)
  const [cursor, setCursor] = useState(() => { const d = new Date(); d.setDate(1); return d })
  const key = monthKey(cursor)
  const list = useMemo(() => txns.filter(t => t.txn_date.startsWith(key)), [txns, key])
  const sum = (f: (t: Txn) => boolean) => list.filter(f).reduce((a, t) => a + t.amount, 0)
  const inA = sum(t => t.direction === 'in' && t.status === 'actual')
  const inP = sum(t => t.direction === 'in' && t.status === 'planned')
  const outA = sum(t => t.direction === 'out' && t.status === 'actual')
  const outP = sum(t => t.direction === 'out' && t.status === 'planned')
  const open = opening[key] ?? 0
  const [openInput, setOpenInput] = useState('')

  async function setOpening() {
    const amount = Number(openInput)
    if (Number.isNaN(amount)) return
    await supabase.from('fin_settings').upsert({ key: `opening:${key}`, value: { amount } })
    setOpenInput(''); await reload()
  }
  async function markPaid(t: Txn) { await supabase.from('fin_transactions').update({ status: 'actual' }).eq('id', t.id); await reload() }
  async function remove(t: Txn) { if (confirm('Delete this entry?')) { await supabase.from('fin_transactions').delete().eq('id', t.id); await reload() } }
  const shift = (n: number) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + n, 1))

  return (
    <>
      {alerts > 0 && <p className="alert">{alerts} property safety item{alerts > 1 ? 's' : ''} overdue, due within 60 days or not recorded. See Property.</p>}
      <div className="row between">
        <button onClick={() => shift(-1)}>‹</button>
        <strong>{cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</strong>
        <button onClick={() => shift(1)}>›</button>
      </div>
      <div className="card">
        <div className="row between"><span>Opening balance</span><strong>{gbp(open)}</strong></div>
        <div className="row"><input inputMode="decimal" placeholder="Set opening balance" value={openInput} onChange={e => setOpenInput(e.target.value)} /><button onClick={setOpening}>Set</button></div>
        <hr />
        <div className="row between"><span>In (received)</span><span>{gbp(inA)}</span></div>
        <div className="row between"><span>Out (paid)</span><span>{gbp(outA)}</span></div>
        <div className="row between"><span>Balance now</span><strong>{gbp(open + inA - outA)}</strong></div>
        <hr />
        <div className="row between"><span>Still to come in</span><span>{gbp(inP)}</span></div>
        <div className="row between"><span>Still to leave</span><span>{gbp(outP)}</span></div>
        <div className="row between"><span>Projected month end</span><strong>{gbp(open + inA - outA + inP - outP)}</strong></div>
      </div>
      <h2>Entries</h2>
      {list.length === 0 && <p className="muted">Nothing this month yet. Use Add.</p>}
      <ul className="list">
        {list.map(t => (
          <li key={t.id} className={t.status}>
            <div>
              <div>{t.txn_date.slice(8)}/{t.txn_date.slice(5, 7)} · {t.category || t.source}{t.status === 'planned' ? ' (planned)' : ''}</div>
              {t.note && <div className="muted small">{t.note}</div>}
            </div>
            <div className="right">
              <div className={t.direction}>{t.direction === 'in' ? '+' : '-'}{gbp(t.amount)}</div>
              <div className="small">
                {t.status === 'planned' && <button className="link" onClick={() => markPaid(t)}>Mark done</button>}
                <button className="link" onClick={() => remove(t)}>Delete</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
