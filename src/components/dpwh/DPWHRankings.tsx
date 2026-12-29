import { Link } from 'react-router-dom'
import { formatCompact, formatCurrency, formatNumber } from './dpwhData'

interface Row {
  label: string
  amount: number
  color?: string
  href: string
  detail?: string
}

interface RankingsProps {
  title: string
  rows: Row[]
  currency?: boolean
  /** Formats amounts that are neither pesos nor counts. */
  format?: (amount: number) => string
  meta?: string
}

export default function DPWHRankings({ title, rows, currency, meta, format = currency ? formatCurrency : formatNumber }: RankingsProps) {
  const max = Math.max(...rows.map(row => row.amount), 1)
  return (
    <section className="card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ed-rule px-4 py-3 sm:px-5">
        <h2 className="text-lg font-semibold">{title}</h2>
        {meta && <span className="eyebrow">{meta}</span>}
      </div>
      <ul className="divide-y divide-ed-rule text-sm tabular-nums">
        {rows.map(({ label, amount, href, detail, color }) => (
          <li key={label}>
            <Link
              to={href}
              className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 sm:grid-cols-[minmax(0,1.3fr)_1fr_auto] px-4 py-3 hover:bg-ed-paper-2 sm:px-5"
              title={`${label} · ${format(amount)}`}
            >
              <span className="min-w-0 text-ed-navy group-hover:underline">
                <span className="line-clamp-2 wrap-anywhere">{label}</span>
                {detail && <span className="mt-1 block text-xs text-ed-ink-2">{detail}</span>}
              </span>
              <span aria-hidden className="bg-ed-paper-3 max-sm:col-span-2 max-sm:row-start-2">
                <span className="block h-2.5 bg-ed-navy" style={{ width: `${100 * amount / max}%`, backgroundColor: color }} />
              </span>
              <span className="min-w-16 text-right font-semibold">
                {currency ? <span aria-label={formatCurrency(amount)}>{formatCompact(amount)}</span> : format(amount)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
