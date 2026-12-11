import type { DayRecord, UberWeek } from './supabase'
import { RATES, daysBetween } from './tax'

const addDays = (d: string, n: number) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10)

export interface UberYtd {
  net: number // what Uber paid after fees
  miles: number
  gross: number // customer payments + tips, statement weeks only
  fees: number // statement weeks only
  coveredUntil: string // last date included
  daysCovered: number
  statementWeeks: number
  dailyDays: number // days counted from Map Engine records after the last statement week
  dailyNet: number
}

/** Statement weeks are authoritative up to the end of the last recorded week; Map Engine daily records fill the days after it. */
export function uberYtd(weeks: UberWeek[], days: DayRecord[], start: string = RATES.start): UberYtd {
  const sw = weeks.filter(w => w.week_start >= start)
  const lastStatement = sw.length ? addDays(sw.map(w => w.week_start).sort().at(-1)!, 6) : addDays(start, -1)
  const after = days.filter(d => d.date > lastStatement && d.date >= start && d.status !== 'missed')
  const lastDaily = after.length ? after.map(d => d.date).sort().at(-1)! : lastStatement
  const coveredUntil = lastDaily > lastStatement ? lastDaily : lastStatement
  const dailyNet = after.reduce((a, d) => a + d.net_payout, 0)
  return {
    net: sw.reduce((a, w) => a + w.net_payout, 0) + dailyNet,
    miles: sw.reduce((a, w) => a + w.miles, 0) + after.reduce((a, d) => a + d.business_miles, 0),
    gross: sw.reduce((a, w) => a + w.customer_payments + w.tips, 0),
    fees: sw.reduce((a, w) => a + w.fees, 0),
    coveredUntil,
    daysCovered: Math.max(0, daysBetween(start, coveredUntil) + 1),
    statementWeeks: sw.length,
    dailyDays: after.length,
    dailyNet,
  }
}
