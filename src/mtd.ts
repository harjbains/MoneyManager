// Builds the cumulative figures for each MTD quarterly update and fills the Abratax bridging templates.
import { mileageAllowance } from './tax'
import type { Txn, UberWeek } from './supabase'

export const QUARTERS = [
  { id: 'Q1', label: 'Q1: 6 Apr to 5 Jul 2026', start: '2026-04-06', end: '2026-07-05' },
  { id: 'Q2', label: 'Q2: 6 Apr to 5 Oct 2026', start: '2026-04-06', end: '2026-10-05' },
  { id: 'Q3', label: 'Q3: 6 Apr 2026 to 5 Jan 2027', start: '2026-04-06', end: '2027-01-05' },
  { id: 'Q4', label: 'Q4: 6 Apr 2026 to 5 Apr 2027', start: '2026-04-06', end: '2027-04-05' },
] as const
export type Quarter = (typeof QUARTERS)[number]

const r2 = (n: number) => Math.round(n * 100) / 100
const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10)

export interface SEFigures { turnover: number; otherIncome: number; mileage: number; miles: number; fees: number; otherExpenses: number; weeks: number; uncoveredDays: number }

export function seFigures(weeks: UberWeek[], txns: Txn[], q: { start: string; end: string }): SEFigures {
  const inPeriod = weeks.filter(w => w.week_start >= q.start && addDays(w.week_start, 6) <= q.end)
  const lastCovered = inPeriod.length ? addDays(inPeriod.map(w => w.week_start).sort().at(-1)!, 6) : addDays(q.start, -1)
  const uncovered = Math.max(0, Math.round((Date.parse(q.end) - Date.parse(lastCovered)) / 86400000))
  const sum = (f: (w: UberWeek) => number) => inPeriod.reduce((a, w) => a + f(w), 0)
  const miles = sum(w => w.miles)
  const other = txns.filter(t => t.source === 'uber' && t.direction === 'out' && t.status === 'actual' && t.txn_date >= q.start && t.txn_date <= q.end).reduce((a, t) => a + t.amount, 0)
  return { turnover: r2(sum(w => w.customer_payments)), otherIncome: r2(sum(w => w.tips)), mileage: r2(mileageAllowance(miles)), miles, fees: r2(sum(w => w.fees)), otherExpenses: r2(other), weeks: inPeriod.length, uncoveredDays: uncovered }
}

export interface PropFigures { rent: number; repairs: number; premises: number; professional: number; other: number; finance: number }

export function propFigures(txns: Txn[], q: { start: string; end: string }, propertyId?: string): PropFigures {
  const f: PropFigures = { rent: 0, repairs: 0, premises: 0, professional: 0, other: 0, finance: 0 }
  for (const t of txns) {
    if (t.source !== 'property' || t.status !== 'actual' || t.txn_date < q.start || t.txn_date > q.end) continue
    if (propertyId && t.property_id !== propertyId) continue
    if (t.direction === 'in') { f.rent += t.amount; continue }
    switch (t.category) {
      case 'Repairs and maintenance': f.repairs += t.amount; break
      case 'Insurance': f.premises += t.amount; break
      case 'Property management':
      case 'Professional fees': f.professional += t.amount; break
      case 'Mortgage interest': f.finance += t.amount; break
      default: f.other += t.amount
    }
  }
  return { rent: r2(f.rent), repairs: r2(f.repairs), premises: r2(f.premises), professional: r2(f.professional), other: r2(f.other), finance: r2(f.finance) }
}

/** Replace the amount in the row starting with `prefix` (nth occurrence, 0-based). Keeps every other byte. */
export function setAmount(raw: string, prefix: string, value: number, occurrence = 0): string {
  const lines = raw.split('\r\n')
  let seen = 0
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith(prefix + ',')) {
      if (seen++ === occurrence) {
        lines[i] = prefix + ',' + String(r2(value)) + lines[i].slice(prefix.length + 1).replace(/^[^,]*/, '')
        return lines.join('\r\n')
      }
    }
  }
  throw new Error(`Template row not found: ${prefix}`)
}

export function fillSelfEmployment(template: string, s: SEFigures): string {
  let t = template
  t = setAmount(t, 'Turnover / sales income', s.turnover)
  t = setAmount(t, 'Other business income', s.otherIncome)
  t = setAmount(t, '"Car, van, travel expenses"', s.mileage)
  t = setAmount(t, '"Office, stationery and admin costs"', s.fees)
  t = setAmount(t, 'Other business expenses', s.otherExpenses)
  return t
}

export function fillProperty(template: string, p: PropFigures): string {
  let t = template
  t = setAmount(t, 'Total rental income for the period', p.rent)
  t = setAmount(t, 'Repairs and maintenance', p.repairs)
  t = setAmount(t, 'Premises running costs', p.premises)
  t = setAmount(t, 'Professional fees', p.professional)
  t = setAmount(t, 'Other allowable property expenses', p.other)
  t = setAmount(t, 'Residential finance costs', p.finance, 1) // detailed section, as used in earlier submissions
  return t
}
