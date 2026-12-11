// Tax estimator for England, 2026-27. Estimate only (target accuracy: give or take a few thousand pounds).
export const RATES = {
  taxYear: '2026-27',
  start: '2026-04-06',
  personalAllowance: 12570,
  taperStart: 100000,
  basicBand: 37700,
  higherLimit: 125140,
  basic: 0.2,
  higher: 0.4,
  additional: 0.45,
  class4Lower: 12570,
  class4Upper: 50270,
  class4Main: 0.06,
  class4Upper2: 0.02,
  mileageHigh: 0.55, // first 10,000 miles, backdated to 6 Apr 2026
  mileageLow: 0.25,
  mileageThreshold: 10000,
  financeCreditRate: 0.2,
}

export function mileageAllowance(miles: number): number {
  const m = Math.max(0, miles)
  return Math.min(m, RATES.mileageThreshold) * RATES.mileageHigh + Math.max(m - RATES.mileageThreshold, 0) * RATES.mileageLow
}

export interface TaxInputs {
  uberTurnover: number // customer payments + tips, full year
  uberFees: number
  uberMiles: number
  uberOtherExpenses: number // licensing, set-up, phone etc (not vehicle costs)
  propertyIncome: number // cash basis: rent received
  propertyExpenses: number // excluding finance costs
  financeCosts: number // residential mortgage interest etc
  pensionGross: number
  pensionTaxDeducted: number
}

export interface TaxResult {
  mileage: number
  uberProfit: number
  propertyProfit: number
  totalIncome: number
  personalAllowance: number
  taxableIncome: number
  incomeTaxBeforeCredits: number
  financeCredit: number
  pensionTaxCredit: number
  incomeTax: number
  class4: number
  total: number
}

const r2 = (n: number) => Math.round(n * 100) / 100

export function estimateTax(i: TaxInputs): TaxResult {
  const mileage = mileageAllowance(i.uberMiles)
  const uberProfit = i.uberTurnover - i.uberFees - i.uberOtherExpenses - mileage
  const propertyProfit = i.propertyIncome - i.propertyExpenses
  const totalIncome = Math.max(0, uberProfit) + propertyProfit + i.pensionGross
  const pa = totalIncome <= RATES.taperStart ? RATES.personalAllowance : Math.max(0, RATES.personalAllowance - (totalIncome - RATES.taperStart) / 2)
  const taxable = Math.max(0, totalIncome - pa)
  const basic = Math.min(taxable, RATES.basicBand)
  const higher = Math.min(Math.max(taxable - RATES.basicBand, 0), RATES.higherLimit - RATES.basicBand)
  const addl = Math.max(taxable - RATES.higherLimit, 0)
  const before = basic * RATES.basic + higher * RATES.higher + addl * RATES.additional
  const financeCredit = RATES.financeCreditRate * Math.max(0, Math.min(i.financeCosts, propertyProfit, taxable))
  const incomeTax = Math.max(0, before - financeCredit - i.pensionTaxDeducted)
  const se = Math.max(0, uberProfit)
  const c4 = Math.max(0, Math.min(se, RATES.class4Upper) - RATES.class4Lower) * RATES.class4Main + Math.max(0, se - RATES.class4Upper) * RATES.class4Upper2
  return {
    mileage: r2(mileage), uberProfit: r2(uberProfit), propertyProfit: r2(propertyProfit), totalIncome: r2(totalIncome),
    personalAllowance: r2(pa), taxableIncome: r2(taxable), incomeTaxBeforeCredits: r2(before), financeCredit: r2(financeCredit),
    pensionTaxCredit: r2(i.pensionTaxDeducted), incomeTax: r2(incomeTax), class4: r2(c4), total: r2(incomeTax + c4),
  }
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86400000)
}

/** Scale a year-to-date figure to a full tax year. */
export function annualise(ytd: number, daysCovered: number): number {
  return daysCovered > 0 ? (ytd * 365) / daysCovered : 0
}

export function taxYearOf(date: string): string {
  const y = Number(date.slice(0, 4))
  const startsThisYear = date >= `${y}-04-06`
  const s = startsThisYear ? y : y - 1
  return `${s}-${String((s + 1) % 100).padStart(2, '0')}`
}
