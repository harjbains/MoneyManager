import { describe, expect, it } from 'vitest'
import { fillProperty, fillSelfEmployment, propFigures, seFigures } from './mtd'
import type { Txn, UberWeek } from './supabase'
import se from './templates/self-employment.csv?raw'
import prop from './templates/uk-property.csv?raw'

describe('template fill', () => {
  it('reproduces the submitted Q2 self-employment file exactly', () => {
    const out = fillSelfEmployment(se, { turnover: 22418.07, otherIncome: 252.6, mileage: 8041.5, fees: 3796.28, otherExpenses: 1826.28, miles: 0, weeks: 0, uncoveredDays: 0 })
    expect(out).toBe(se)
  })
  it('reproduces the submitted Q2 property file exactly', () => {
    const out = fillProperty(prop, { rent: 14500, repairs: 0, premises: 218.02, professional: 1390, other: 2872.36, finance: 6198.88 })
    expect(out).toBe(prop)
  })
  it('changes only the intended cells', () => {
    const out = fillProperty(prop, { rent: 1, repairs: 2, premises: 3, professional: 4, other: 5, finance: 6 })
    const a = prop.split('\r\n'), b = out.split('\r\n')
    expect(b.length).toBe(a.length)
    expect(a.filter((l: string, i: number) => l !== b[i]).length).toBe(6)
  })
})

const wk = (week_start: string, c: number, miles: number): UberWeek => ({ id: week_start, week_start, customer_payments: c, tips: 1, fees: c / 5, net_payout: 0, miles, note: '' })
const tx = (o: Partial<Txn>): Txn => ({ id: 'x', txn_date: '2026-05-01', amount: 100, direction: 'out', source: 'property', category: '', property_id: null, status: 'actual', note: '', ...o })

describe('figures', () => {
  it('only counts complete weeks inside the quarter and reports the gap', () => {
    const weeks = [wk('2026-09-28', 1000, 500), wk('2026-10-05', 900, 400)]
    const f = seFigures(weeks, [], { start: '2026-04-06', end: '2026-10-05' })
    expect(f.weeks).toBe(1)
    expect(f.turnover).toBe(1000)
    expect(f.uncoveredDays).toBe(1)
  })
  it('maps property categories and uses cash received only', () => {
    const txns = [tx({ direction: 'in', category: 'Rent', amount: 1000 }), tx({ category: 'Insurance', amount: 50 }), tx({ category: 'Property management', amount: 70 }), tx({ category: 'Mortgage interest', amount: 300 }), tx({ category: 'Repairs and maintenance', amount: 25 }), tx({ category: 'Rent', direction: 'in', status: 'planned', amount: 999 })]
    expect(propFigures(txns, { start: '2026-04-06', end: '2026-10-05' })).toEqual({ rent: 1000, repairs: 25, premises: 50, professional: 70, other: 0, finance: 300 })
  })
})
