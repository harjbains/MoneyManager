import { describe, expect, it } from 'vitest'
import { uberYtd } from './uber'
import type { DayRecord, UberWeek } from './supabase'

const wk = (week_start: string, net: number, miles: number): UberWeek => ({ id: week_start, week_start, customer_payments: net + 20, tips: 5, fees: 25, net_payout: net, miles, note: '' })
const day = (date: string, net: number, miles: number, status: DayRecord['status'] = 'working'): DayRecord => ({ date, net_payout: net, business_miles: miles, trips: 1, status })

describe('uberYtd', () => {
  it('uses statement weeks, then daily records only after the last statement week (no double count)', () => {
    const weeks = [wk('2026-11-02', 500, 600), wk('2026-11-09', 400, 500)] // covers to 15 Nov
    const days = [day('2026-11-10', 999, 999), day('2026-11-16', 100, 120), day('2026-11-18', 80, 90), day('2026-11-17', 0, 0, 'missed')]
    const r = uberYtd(weeks, days, '2026-11-02')
    expect(r.net).toBe(500 + 400 + 100 + 80)
    expect(r.miles).toBe(600 + 500 + 120 + 90)
    expect(r.dailyDays).toBe(2)
    expect(r.coveredUntil).toBe('2026-11-18')
    expect(r.daysCovered).toBe(17)
  })
  it('with no statements, daily records count from the start of the year', () => {
    const r = uberYtd([], [day('2026-04-07', 50, 40)], '2026-04-06')
    expect(r.net).toBe(50)
    expect(r.coveredUntil).toBe('2026-04-07')
  })
})
