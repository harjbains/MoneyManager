import { describe, expect, it } from 'vitest'
import { annualise, daysBetween, estimateTax, mileageAllowance, taxYearOf } from './tax'

const zero = { uberTurnover: 0, uberFees: 0, uberMiles: 0, uberOtherExpenses: 0, propertyIncome: 0, propertyExpenses: 0, financeCosts: 0, pensionGross: 0, pensionTaxDeducted: 0 }

describe('mileage', () => {
  it('uses 55p for first 10,000 and 25p after', () => {
    expect(mileageAllowance(9922)).toBeCloseTo(5457.1, 2)
    expect(mileageAllowance(20166)).toBeCloseTo(8041.5, 2)
    expect(mileageAllowance(0)).toBe(0)
  })
})

describe('tax estimate', () => {
  it('is zero under the personal allowance', () => {
    expect(estimateTax({ ...zero, pensionGross: 12000 }).total).toBe(0)
  })
  it('self-employed profit of 30,000: tax and Class 4', () => {
    const r = estimateTax({ ...zero, uberTurnover: 30000 })
    expect(r.incomeTax).toBeCloseTo((30000 - 12570) * 0.2, 2)
    expect(r.class4).toBeCloseTo((30000 - 12570) * 0.06, 2)
  })
  it('higher rate applies above 50,270 total income', () => {
    const r = estimateTax({ ...zero, uberTurnover: 60000 })
    expect(r.incomeTax).toBeCloseTo(37700 * 0.2 + (60000 - 12570 - 37700) * 0.4, 2)
    expect(r.class4).toBeCloseTo((50270 - 12570) * 0.06 + (60000 - 50270) * 0.02, 2)
  })
  it('pension tax deducted at source is credited', () => {
    const r = estimateTax({ ...zero, pensionGross: 20000, pensionTaxDeducted: 1486 })
    expect(r.incomeTax).toBeCloseTo((20000 - 12570) * 0.2 - 1486, 2)
  })
  it('residential finance costs get 20% credit, not a deduction', () => {
    const base = estimateTax({ ...zero, propertyIncome: 30000 })
    const withInterest = estimateTax({ ...zero, propertyIncome: 30000, financeCosts: 10000 })
    expect(withInterest.propertyProfit).toBe(30000)
    expect(base.incomeTax - withInterest.incomeTax).toBeCloseTo(2000, 2)
  })
  it('finance credit is limited by property profit', () => {
    const r = estimateTax({ ...zero, uberTurnover: 40000, propertyIncome: 5000, financeCosts: 9000 })
    expect(r.financeCredit).toBeCloseTo(1000, 2)
  })
  it('personal allowance tapers above 100,000', () => {
    expect(estimateTax({ ...zero, uberTurnover: 110000 }).personalAllowance).toBeCloseTo(12570 - 5000 - 0, 0)
  })
})

describe('helpers', () => {
  it('tax year of a date', () => {
    expect(taxYearOf('2026-04-05')).toBe('2025-26')
    expect(taxYearOf('2026-04-06')).toBe('2026-27')
    expect(taxYearOf('2027-01-10')).toBe('2026-27')
  })
  it('annualises', () => {
    expect(annualise(1000, 73)).toBeCloseTo(5000, 5)
    expect(daysBetween('2026-04-06', '2026-04-16')).toBe(10)
  })
})
