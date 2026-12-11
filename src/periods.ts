import type { Txn } from './supabase'

export interface Period { id: string; label: string; start: string; end: string }

const ty = (y: number): Period => ({ id: `ty${y}`, label: `Tax year ${y}-${String(y + 1).slice(2)}`, start: `${y}-04-06`, end: `${y + 1}-04-05` })
const cy = (y: number): Period => ({ id: `cy${y}`, label: `Calendar year ${y}`, start: `${y}-01-01`, end: `${y}-12-31` })

/** Tax years and calendar years that cover the data, plus the current tax year, plus "all time". */
export function buildPeriods(txns: Txn[], nowIso: string): Period[] {
  const dates = txns.map(t => t.txn_date).concat(nowIso).sort()
  const first = dates[0], last = dates[dates.length - 1]
  const taxYearStart = (d: string) => (d >= `${d.slice(0, 4)}-04-06` ? Number(d.slice(0, 4)) : Number(d.slice(0, 4)) - 1)
  const out: Period[] = []
  for (let y = taxYearStart(last); y >= taxYearStart(first); y--) out.push(ty(y))
  for (let y = Number(last.slice(0, 4)); y >= Number(first.slice(0, 4)); y--) out.push(cy(y))
  out.push({ id: 'all', label: 'Whole history', start: '0000-01-01', end: '9999-12-31' })
  return out
}
