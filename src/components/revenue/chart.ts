// The Treasury source workbook and BIR aggregates both report amounts in millions of pesos.
export function formatCurrency(value: number, precision = 2) {
  const amount = Math.abs(value)
  const [scale, suffix] = amount >= 1_000_000 ? [1_000_000, 'T'] : amount >= 1000 ? [1000, 'B'] : [1, 'M']
  const number = (amount / scale).toLocaleString('en-PH', {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  })
  return `${value < 0 ? '−' : ''}₱${number}${suffix}`
}

export function axisCurrency(value: number) {
  if (!value) return '₱0'
  return formatCurrency(value, 1).replace('.0', '')
}

// The Treasury marks its latest full-year report as preliminary.
export const preliminaryYear = 2025

export const chartColors = ['#0b4fd9', '#4a6b5a', '#8e621e', '#08286e', '#7b519e', '#006f82', '#9c4a59', '#526277']
