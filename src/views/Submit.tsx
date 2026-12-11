import { useState } from 'react'
import { gbp } from '../supabase'
import type { Txn, UberWeek } from '../supabase'
import { QUARTERS, fillProperty, fillSelfEmployment, propFigures, seFigures } from '../mtd'
import seTemplate from '../templates/self-employment.csv?raw'
import propTemplate from '../templates/uk-property.csv?raw'

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url)
}

export function Submit({ txns, weeks }: { txns: Txn[]; weeks: UberWeek[] }) {
  const [qid, setQid] = useState<string>('Q3')
  const q = QUARTERS.find(x => x.id === qid)!
  const se = seFigures(weeks, txns, q)
  const pf = propFigures(txns, q)
  const profit = se.turnover + se.otherIncome - se.mileage - se.fees - se.otherExpenses
  const costs = pf.repairs + pf.premises + pf.professional + pf.other
  return (
    <>
      <p className="muted small">Cumulative figures from 6 April, in the Abratax import layout. Check them against the quarter summary before you upload.</p>
      <label>Quarter<select value={qid} onChange={e => setQid(e.target.value)}>{QUARTERS.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>

      <div className="card">
        <h3>Self-employment (Uber)</h3>
        <div className="row between"><span>Turnover (customer payments)</span><span className="mono">{gbp(se.turnover)}</span></div>
        <div className="row between"><span>Other income (tips)</span><span className="mono">{gbp(se.otherIncome)}</span></div>
        <div className="row between"><span>Car, van, travel ({se.miles.toLocaleString('en-GB')} miles)</span><span className="mono">{gbp(se.mileage)}</span></div>
        <div className="row between"><span>Uber fees (office and admin)</span><span className="mono">{gbp(se.fees)}</span></div>
        <div className="row between"><span>Other business expenses</span><span className="mono">{gbp(se.otherExpenses)}</span></div>
        <div className="row between"><strong>Profit</strong><strong className="mono">{gbp(profit)}</strong></div>
        {se.uncoveredDays > 0 && <p className="alert">{se.weeks} complete weeks counted. The last {se.uncoveredDays} day{se.uncoveredDays > 1 ? 's' : ''} up to the quarter end have no weekly record yet; add the week on the Uber tab, or they will be picked up in the next update.</p>}
        <button className="primary" onClick={() => download(`abratax-self-employment-2026-27-${qid.toLowerCase()}-cumulative.csv`, fillSelfEmployment(seTemplate, se))}>Download self-employment CSV</button>
      </div>

      <div className="card">
        <h3>UK property (cash basis)</h3>
        <div className="row between"><span>Rent received</span><span className="mono">{gbp(pf.rent)}</span></div>
        <div className="row between"><span>Repairs and maintenance</span><span className="mono">{gbp(pf.repairs)}</span></div>
        <div className="row between"><span>Premises running costs</span><span className="mono">{gbp(pf.premises)}</span></div>
        <div className="row between"><span>Professional fees</span><span className="mono">{gbp(pf.professional)}</span></div>
        <div className="row between"><span>Other allowable</span><span className="mono">{gbp(pf.other)}</span></div>
        <div className="row between"><span>Residential finance costs</span><span className="mono">{gbp(pf.finance)}</span></div>
        <div className="row between"><strong>Profit before finance costs</strong><strong className="mono">{gbp(pf.rent - costs)}</strong></div>
        <button className="primary" onClick={() => download(`abratax-uk-property-2026-27-${qid.toLowerCase()}-cumulative.csv`, fillProperty(propTemplate, pf))}>Download property CSV</button>
      </div>
    </>
  )
}
