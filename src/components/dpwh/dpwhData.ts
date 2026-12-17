import type { DPWHAggregateResponse } from '@/types/dpwh'

export async function loadAggregate<T>(name: string): Promise<DPWHAggregateResponse<T>> {
  const response = await fetch(`/data/dpwh/aggregates/${name}.json`)
  if (!response.ok) throw new Error(`Could not load DPWH ${name}`)
  return response.json()
}

export const formatCurrency = new Intl.NumberFormat('en-PH', {
  style: 'currency',
  currency: 'PHP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
}).format

export const formatNumber = new Intl.NumberFormat('en-PH').format

export function formatCompact(amount: number) {
  if (amount >= 1e12) return `₱${(amount / 1e12).toFixed(2)}T`
  if (amount >= 1e9) return `₱${(amount / 1e9).toFixed(2)}B`
  if (amount >= 1e6) return `₱${(amount / 1e6).toFixed(2)}M`
  return formatCurrency(amount)
}

// Leaflet markers use an inline SVG, so these must be concrete colour values.
export const statusColors: Record<string, string> = {
  'Completed': '#006939',
  'On-Going': '#0b4fd9',
  'For Procurement': '#b8893a',
  'Not Yet Started': '#64748b',
  'Terminated': '#b42525',
}
