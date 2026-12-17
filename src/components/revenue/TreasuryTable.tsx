import { Fragment, type ReactNode } from 'react'
import { ChartNoAxesCombined, ChevronDown, ChevronRight } from 'lucide-react'
import { formatCurrency } from './chart'

export type TreasuryItem = {
  category: string
  subcategory: string
  line_item: string
  total: number
}

type TableProps = {
  rows: TreasuryItem[]
  onSelect: (item: TreasuryItem) => void
  year?: number
  expandedKey?: string | null
  children?: ReactNode
}

export default function TreasuryTable({ rows, onSelect, year, expandedKey, children }: TableProps) {
  return (
    <div className="max-h-[32rem] overflow-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 z-10">
          <tr>
            <th scope="col" className="px-4 py-3 text-left">Description</th>
            <th scope="col" className="px-4 py-3 text-right">Total {year && `(${year})`}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ed-rule">
          {!rows.length && (
            <tr>
              <td colSpan={2} className="p-6 text-center">No matching items. Try another category or search term.</td>
            </tr>
          )}
          {rows.map(row => {
            const key = [row.category, row.subcategory, row.line_item].join('|')
            const expanded = key === expandedKey
            const interactive = !!year || !!row.line_item
            const title = row.line_item || row.subcategory || row.category
            const level = row.line_item ? 'pl-8 font-normal sm:pl-16' : row.subcategory ? 'pl-6 font-semibold sm:pl-10' : 'pl-4 font-bold'
            const background = row.line_item ? '' : row.subcategory ? 'bg-ed-paper-2' : 'bg-ed-navy-tint'
            const Icon = year ? ChartNoAxesCombined : expanded ? ChevronDown : ChevronRight
            return (
              <Fragment key={key}>
                <tr
                  className={`${background} ${interactive ? 'cursor-pointer hover:bg-ed-paper-3' : ''}`}
                  onClick={interactive ? () => onSelect(row) : undefined}
                >
                  <th scope="row" className={`text-left ${level}`}>
                    {interactive ? (
                      <button
                        aria-haspopup={year ? 'dialog' : undefined}
                        aria-expanded={year ? undefined : expanded}
                        className="flex min-h-11 w-full items-center gap-2 py-2 text-left text-ed-navy-ink hover:underline"
                      >
                        <Icon className="size-4 shrink-0 text-ed-navy" aria-hidden="true" />
                        {title}
                      </button>
                    ) : title}
                  </th>
                  <td className={`px-4 py-3 text-right font-mono text-xs font-medium whitespace-nowrap sm:text-sm ${row.total < 0 ? 'text-ed-error' : ''}`}>
                    {formatCurrency(row.total)}
                  </td>
                </tr>
                {expanded && (
                  <tr className="bg-ed-paper-2">
                    <td colSpan={2} className="p-4 sm:pl-16">{children}</td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
