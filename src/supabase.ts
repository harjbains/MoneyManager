import { createClient } from '@supabase/supabase-js'

// The project URL and publishable key are public by design (every table needs a signed-in owner),
// so they are safe as defaults. Environment variables override them.
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://ixhxsylbdscfapmsjhlb.supabase.co'
const key = (import.meta.env.VITE_SUPABASE_KEY as string | undefined) || 'sb_publishable_JBlVdOh59UhN0MNbvvibAg_So1n4Myz'
export const supabase = createClient(url, key)

export interface Txn { id: string; txn_date: string; amount: number; direction: 'in' | 'out'; source: string; category: string; property_id: string | null; status: 'planned' | 'actual'; note: string }
export interface UberWeek { id: string; week_start: string; customer_payments: number; tips: number; fees: number; net_payout: number; miles: number; note: string }
export interface Property { id: string; name: string }
export interface Pension { tax_year: string; gross_pension: number; tax_deducted: number }

export const num = (v: unknown) => Number(v ?? 0)
export const gbp = (n: number) => (n < 0 ? '-' : '') + '£' + Math.abs(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const gbp0 = (n: number) => (n < 0 ? '-' : '') + '£' + Math.abs(Math.round(n)).toLocaleString('en-GB')
export const today = () => new Date().toISOString().slice(0, 10)

export interface Tenancy { id: string; property_id: string; tenant_name: string; start_date: string; end_date: string | null; monthly_rent: number | null; deposit_amount: number | null; deposit_scheme: string; deposit_ref: string; notes: string }
export interface Compliance { id: string; property_id: string; kind: string; done_on: string | null; expires_on: string | null; reference: string; note: string }
export const KINDS: Record<string, string> = { gas_safety: 'Gas safety', eicr: 'Electrical (EICR)', epc: 'EPC', smoke_co: 'Smoke and CO alarms', deposit: 'Deposit protection', right_to_rent: 'Right to rent', licence: 'Licence', other: 'Other' }
export const CORE_KINDS = ['gas_safety', 'eicr', 'epc']
export type Health = 'ok' | 'soon' | 'overdue' | 'missing'
export function health(expires: string | null, now = today()): Health {
  if (!expires) return 'missing'
  if (expires < now) return 'overdue'
  const days = (Date.parse(expires) - Date.parse(now)) / 86400000
  return days <= 60 ? 'soon' : 'ok'
}
/** Latest record per kind for a property. */
export function latestByKind(items: Compliance[], propertyId: string): Record<string, Compliance> {
  const out: Record<string, Compliance> = {}
  for (const c of items.filter(i => i.property_id === propertyId)) {
    const cur = out[c.kind]
    if (!cur || (c.expires_on ?? '') > (cur.expires_on ?? '')) out[c.kind] = c
  }
  return out
}
export function complianceAlerts(props: Property[], items: Compliance[]): number {
  let n = 0
  for (const p of props) {
    const l = latestByKind(items, p.id)
    for (const k of CORE_KINDS) { const h = health(l[k]?.expires_on ?? null); if (h !== 'ok') n++ }
  }
  return n
}

export interface DayRecord { date: string; net_payout: number; business_miles: number; trips: number; status: 'working' | 'completed' | 'missed' }
