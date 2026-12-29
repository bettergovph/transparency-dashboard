import { Link } from 'react-router-dom'
import { plural, usd, type Group } from './loansData'

export type RankedGroup = Group & { title: string, href: string, rank: number, detail?: string, change?: string }

interface LoanGroupTableProps {
  label: string
  groups: RankedGroup[]
  /** What each group is a share of: a total in millions of US dollars, or a number of loans. */
  shareOf: { net: number } | { loans: number }
  amountLabel?: string
  changeLabel?: string
}

export default function LoanGroupTable({ label, groups, shareOf, amountLabel = 'Net commitment', changeLabel }: LoanGroupTableProps) {
  const hasChange = groups.some(group => group.change)
  const byCount = 'loans' in shareOf
  return (
    <table className="w-full text-left text-sm tabular-nums">
      <thead className="bg-ed-paper-2">
        <tr>
          <th scope="col" className="px-3 py-3 sm:px-5">{label}</th>
          <th scope="col" className="hidden px-3 py-3 text-right sm:table-cell">Loans</th>
          <th scope="col" className="hidden px-3 py-3 text-right sm:table-cell">{byCount ? 'Share of loans' : 'Share'}</th>
          <th scope="col" className="px-3 py-3 text-right sm:px-5">{amountLabel}</th>
          {hasChange && <th scope="col" className="hidden px-3 py-3 text-right sm:px-5 md:table-cell">{changeLabel}</th>}
        </tr>
      </thead>
      <tbody className="divide-y divide-ed-rule">
        {groups.map(group => {
          const percent = byCount ? 100 * group.loans.length / shareOf.loans : 100 * group.net / shareOf.net
          return (
            <tr key={group.name} className="align-top hover:bg-ed-paper-2">
              <th scope="row" className="px-3 py-3 font-medium wrap-anywhere sm:w-1/2 sm:px-5">
                <Link to={group.href} className="flex items-start gap-3 text-ed-navy hover:underline">
                  <span className="hidden w-6 shrink-0 font-mono text-xs leading-5 text-ed-ink-2 sm:block">{group.rank}</span>
                  {group.title}
                </Link>
                <span className="mt-1 block text-xs font-normal text-ed-ink-2 sm:ml-9">
                  {group.detail}
                  <span className="sm:hidden">{group.detail && ' · '}{plural(group.loans.length, 'loan')}</span>
                </span>
              </th>
              <td className="hidden px-3 py-3 text-right sm:table-cell">{group.loans.length}</td>
              <td className="hidden px-3 py-3 text-right sm:table-cell">
                <div className="flex items-center justify-end gap-3">
                  <div className="hidden h-1.5 w-28 bg-ed-paper-3 lg:block">
                    <div className="h-full bg-ed-navy" style={{ width: `${Math.min(percent, 100)}%` }} />
                  </div>
                  <span className="w-14">{percent.toFixed(1)}%</span>
                </div>
              </td>
              <td className="px-3 py-3 text-right font-semibold whitespace-nowrap sm:px-5">
                {group.loans.some(loan => loan.net !== null) ? usd(group.net) : '—'}
              </td>
              {hasChange && <td className="hidden px-3 py-3 text-right whitespace-nowrap sm:px-5 md:table-cell">{group.change}</td>}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
