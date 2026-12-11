import { useState } from 'react'
import { supabase, gbp, gbp0, today } from '../supabase'
import type { DayRecord, Pension, Txn, UberWeek } from '../supabase'
import { uberYtd } from '../uber'
import { RATES, annualise, daysBetween, estimateTax } from '../tax'

interface P { txns: Txn[]; weeks: UberWeek[]; days: DayRecord[]; pension: Pension | null; reload: () => Promise<void> }

export function Tax({ txns, weeks, days, pension, reload }: P) {
  const [g, setG] = useState(pension ? String(pension.gross_pension) : '')
  const [d, setD] = useState(pension ? String(pension.tax_deducted) : '')
  const yearTx = txns.filter(t => t.status === 'actual' && t.txn_date >= RATES.start)
  const sum = (f: (t: Txn) => boolean) => yearTx.filter(f).reduce((a, t) => a + t.amount, 0)

  const elapsed = Math.min(365, Math.max(1, daysBetween(RATES.start, today()) + 1))
  const u = uberYtd(weeks, days)
  const uberOther = sum(t => t.source === 'uber' && t.direction === 'out')
  const rent = sum(t => t.source === 'property' && t.direction === 'in')
  const finance = sum(t => t.source === 'property' && t.direction === 'out' && t.category === 'Mortgage interest')
  const propCosts = sum(t => t.source === 'property' && t.direction === 'out' && t.category !== 'Mortgage interest')
  const paid = sum(t => t.source === 'tax' && t.direction === 'out')

  const gross = Number(pension?.gross_pension ?? 0), ded = Number(pension?.tax_deducted ?? 0)
  const annual = estimateTax({
    // Profit only needs what Uber actually pays out (net of its fees), so the estimate uses net payout and no separate fees.
    uberTurnover: annualise(u.net, u.daysCovered), uberFees: 0, uberMiles: annualise(u.miles, u.daysCovered),
    uberOtherExpenses: annualise(uberOther, elapsed),
    propertyIncome: annualise(rent, elapsed), propertyExpenses: annualise(propCosts, elapsed), financeCosts: annualise(finance, elapsed),
    pensionGross: gross, pensionTaxDeducted: ded,
  })
  const toDate = annual.total * (elapsed / 365)
  const setAside = Math.max(0, toDate - paid)

  async function savePension(e: React.FormEvent) {
    e.preventDefault()
    await supabase.from('fin_pension_years').upsert({ tax_year: RATES.taxYear, gross_pension: Number(g || 0), tax_deducted: Number(d || 0) }, { onConflict: 'user_id,tax_year' })
    await reload()
  }

  return (
    <>
      {!pension && <p className="error">Enter your pension figures below, or this estimate will be too low.</p>}
      <div className="card big">
        <div className="muted">Set aside so far this tax year ({RATES.taxYear})</div>
        <div className="figure">{gbp0(setAside)}</div>
        <div className="muted small">After {gbp0(paid)} of tax payments already recorded. Estimated full-year bill {gbp0(annual.total)}. Treat as roughly ±£3,000.</div>
      </div>
      <div className="card">
        <h3>How it is worked out (full year, projected)</h3>
        <div className="row between"><span>Uber profit</span><span>{gbp0(annual.uberProfit)}</span></div>
        <div className="row between small muted"><span>after fees, other costs and {gbp0(annual.mileage)} mileage</span><span /></div>
        <div className="row between"><span>Property profit (cash basis)</span><span>{gbp0(annual.propertyProfit)}</span></div>
        <div className="row between"><span>Pension (gross)</span><span>{gbp0(gross)}</span></div>
        <div className="row between"><strong>Total income</strong><strong>{gbp0(annual.totalIncome)}</strong></div>
        <hr />
        <div className="row between"><span>Income tax before credits</span><span>{gbp0(annual.incomeTaxBeforeCredits)}</span></div>
        <div className="row between"><span>Mortgage interest credit (20%)</span><span>-{gbp0(annual.financeCredit)}</span></div>
        <div className="row between"><span>Tax already taken from pension</span><span>-{gbp0(ded)}</span></div>
        <div className="row between"><span>Income tax due</span><span>{gbp0(annual.incomeTax)}</span></div>
        <div className="row between"><span>Class 4 National Insurance</span><span>{gbp0(annual.class4)}</span></div>
      </div>
      <div className="card">
        <h3>Year to date</h3>
        <div className="row between"><span>Uber net payout (after fees)</span><span>{gbp(u.net)}</span></div>
        <div className="row between"><span>Business miles</span><span>{u.miles.toLocaleString('en-GB')}</span></div>
        <div className="row between small muted"><span>{u.statementWeeks} statement weeks, then {u.dailyDays} daily records from Map Engine, up to {u.coveredUntil.slice(8)}/{u.coveredUntil.slice(5, 7)}</span><span /></div>
        <div className="row between"><span>Rent received</span><span>{gbp(rent)}</span></div>
        <div className="row between"><span>Property costs</span><span>{gbp(propCosts)}</span></div>
        <div className="row between"><span>Mortgage interest</span><span>{gbp(finance)}</span></div>
        <p className="muted small">Uber figures use your weekly statements, then the Map Engine daily £ for any days after the last statement. Property figures count only entries marked as happened.</p>
      </div>
      <form className="card" onSubmit={savePension}>
        <h3>Private pension, {RATES.taxYear}</h3>
        <label>Gross pension for the year (£)<input inputMode="decimal" value={g} onChange={e => setG(e.target.value)} /></label>
        <label>Tax already deducted (£)<input inputMode="decimal" value={d} onChange={e => setD(e.target.value)} /></label>
        <button className="primary">Save pension</button>
      </form>
    </>
  )
}
