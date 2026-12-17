import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

type SummaryItem = {
  label: string
  value: ReactNode
  detail?: ReactNode
  icon?: LucideIcon
}

const columns: Record<number, string> = {
  2: 'sm:grid-cols-2',
  3: 'md:grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
  5: 'sm:grid-cols-2 xl:grid-cols-5',
}

export default function Summary({ items, className }: { items: SummaryItem[], className?: string }) {
  return (
    <dl className={cn('grid gap-px border border-ed-rule bg-ed-rule', columns[items.length], className)}>
      {items.map(({ label, value, detail, icon: Icon }) => (
        <div key={label} className="min-w-0 bg-white p-3 sm:p-5">
          <dt className="eyebrow flex items-start justify-between gap-2 text-ed-ink-2">
            {label}
            {Icon && <Icon aria-hidden size={16} className="shrink-0 text-ed-navy max-sm:hidden" />}
          </dt>
          <dd className="mt-2 font-display text-[clamp(1.25rem,2.1vw,1.875rem)] leading-tight font-bold tracking-tight tabular-nums wrap-anywhere">{value}</dd>
          {detail != null && <dd className="mt-1 text-xs leading-relaxed text-ed-ink-2">{detail}</dd>}
        </div>
      ))}
    </dl>
  )
}
