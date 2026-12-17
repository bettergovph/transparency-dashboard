import { Download, LoaderCircle, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatCurrency } from './chart'

export function CsvButton({ onClick, disabled }: { onClick: () => void, disabled?: boolean }) {
  return (
    <button className="btn btn-primary min-h-11 gap-2 px-4" onClick={onClick} disabled={disabled}>
      <Download className="size-4" aria-hidden="true" />
      Download CSV
    </button>
  )
}

export function RevenueStatus({ loading, children }: { loading: boolean, children: ReactNode }) {
  return (
    <main className="page-width flex min-h-[50vh] flex-col items-center justify-center gap-3 text-ed-ink-2">
      {loading && <LoaderCircle aria-hidden="true" className="size-7 animate-spin text-ed-navy" />}
      <p role="status">{loading ? children : 'This report could not be loaded.'}</p>
      {!loading && (
        <button className="btn btn-outline min-h-11 px-4" onClick={() => window.location.reload()}>
          Try again
        </button>
      )}
    </main>
  )
}

type PanelProps = {
  title: string
  description: ReactNode
  icon?: LucideIcon
  children: ReactNode
  className?: string
}

export function ReportPanel({ title, description, icon: Icon, children, className = '' }: PanelProps) {
  return (
    <section className={`min-w-0 border border-ed-rule ${className}`}>
      <div className="border-b border-ed-rule p-4 sm:px-5">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          {Icon && <Icon aria-hidden="true" className="size-4 shrink-0 text-ed-navy" />}
          {title}
        </h2>
        <div className="mt-1 text-sm text-ed-ink-2">{description}</div>
      </div>
      {children}
    </section>
  )
}

type RankingProps = {
  items: { label: string, value: number, detail?: string }[]
  onSelect?: (label: string) => void
}

export function RankedBars({ items, onSelect }: RankingProps) {
  const max = Math.max(...items.map(item => Math.abs(item.value)), 1)
  return (
    <ol className="max-h-[29rem] divide-y divide-ed-rule overflow-auto px-4 sm:px-5">
      {items.map(({ label, value, detail }, index) => (
        <li key={index} className="py-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              {onSelect ? (
                <button className="text-left text-ed-navy hover:underline" onClick={() => onSelect(label)}>
                  {label}
                </button>
              ) : label}
              {detail && <span className="ml-1.5 text-xs text-ed-ink-2">{detail}</span>}
            </div>
            <span className="font-mono text-xs font-medium whitespace-nowrap">{formatCurrency(value)}</span>
          </div>
          <div className="mt-1 h-1.5 bg-ed-paper-2">
            <div className="h-full bg-ed-navy" style={{ width: `${Math.abs(value) / max * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  )
}
