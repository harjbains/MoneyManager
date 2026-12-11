import { useState } from 'react'
import { supabase, today } from '../supabase'
import type { Property } from '../supabase'

const CATS: Record<string, string[]> = {
  uber: ['Uber payout', 'Licensing and set-up', 'Phone', 'Other business cost'],
  property: ['Rent', 'Mortgage interest', 'Repairs and maintenance', 'Insurance', 'Property management', 'Professional fees', 'Other property cost'],
  pension: ['Pension payment'],
  household: ['Bills', 'Groceries', 'Transfer', 'Other'],
  tax: ['Tax payment'],
  other: ['Other'],
}

export function Add({ props, done, reload }: { props: Property[]; done: () => void; reload: () => Promise<void> }) {
  const [direction, setDirection] = useState<'in' | 'out'>('out')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(today())
  const [source, setSource] = useState('household')
  const [category, setCategory] = useState('Bills')
  const [propertyId, setPropertyId] = useState('')
  const [status, setStatus] = useState<'actual' | 'planned'>('actual')
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  function pickSource(s: string) { setSource(s); setCategory(CATS[s][0]) }

  async function save(e: React.FormEvent) {
    e.preventDefault()
    const a = Number(amount)
    if (!(a > 0)) { setMsg('Enter an amount above zero'); return }
    setBusy(true); setMsg('')
    const { error } = await supabase.from('fin_transactions').insert({
      txn_date: date, amount: a, direction, source, category, status, note,
      property_id: source === 'property' && propertyId ? propertyId : null,
    })
    setBusy(false)
    if (error) { setMsg(error.message); return }
    await reload(); done()
  }

  return (
    <form className="card" onSubmit={save}>
      <div className="seg">
        <button type="button" className={direction === 'out' ? 'on' : ''} onClick={() => setDirection('out')}>Money out</button>
        <button type="button" className={direction === 'in' ? 'on' : ''} onClick={() => setDirection('in')}>Money in</button>
      </div>
      <label>Amount (£)<input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" autoFocus /></label>
      <label>Date<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      <label>What is it for
        <select value={source} onChange={e => pickSource(e.target.value)}>
          <option value="household">Household</option><option value="uber">Uber</option><option value="property">Property</option>
          <option value="pension">Pension</option><option value="tax">Tax</option><option value="other">Other</option>
        </select>
      </label>
      <label>Category
        <select value={category} onChange={e => setCategory(e.target.value)}>{CATS[source].map(c => <option key={c}>{c}</option>)}</select>
      </label>
      {source === 'property' && (
        <label>Property
          <select value={propertyId} onChange={e => setPropertyId(e.target.value)}><option value="">All / not specific</option>{props.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </label>
      )}
      <div className="seg">
        <button type="button" className={status === 'actual' ? 'on' : ''} onClick={() => setStatus('actual')}>Happened</button>
        <button type="button" className={status === 'planned' ? 'on' : ''} onClick={() => setStatus('planned')}>Planned</button>
      </div>
      <label>Note<input value={note} onChange={e => setNote(e.target.value)} /></label>
      <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
      {msg && <p className="error">{msg}</p>}
    </form>
  )
}
