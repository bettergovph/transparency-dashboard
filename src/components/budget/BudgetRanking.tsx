import { useId } from 'react'
import { ChartBar } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatGAAAmount } from '@/lib/formatGAAAmount'

interface BudgetRankingProps {
  title: string
  items: { id: string, label: string, amount: number, href?: string }[]
  format?: (amount: number) => string
}

export default function BudgetRanking({ title, items, format = formatGAAAmount }: BudgetRankingProps) {
  const headingId = useId()
  return (
    <section className="min-w-0 border border-ed-rule" aria-labelledby={headingId}>
      <h2 className="flex items-center gap-2 border-b border-ed-rule px-4 py-4 text-lg font-semibold lg:px-5" id={headingId}>
        <ChartBar className="text-ed-navy" size={18} aria-hidden="true" />
        {title}
      </h2>
      <ol className="space-y-2 px-4 py-4 lg:px-5">
        {items.map(({ id, label, amount, href }) => (
          <li key={id} className="text-sm">
            <div className="flex justify-between gap-3">
              {href ? (
                <Link className="min-w-0 truncate hover:text-ed-navy hover:underline" to={href} title={label}>{label}</Link>
              ) : (
                <span>{label}</span>
              )}
              <span className="shrink-0 font-semibold tabular-nums">{format(amount)}</span>
            </div>
            <div className="mt-1 h-1 bg-ed-paper-2">
              <div className="h-full bg-ed-navy" style={{ width: `${100 * amount / items[0].amount}%` }} />
            </div>
          </li>
        ))}
      </ol>
      {!items.length && <p className="p-5 text-sm">No matching allocations.</p>}
    </section>
  )
}
