import { useState } from 'react'
import { FileText, FolderKanban, Landmark, TrendingUp, Wallet } from 'lucide-react'
import Summary from '@/components/Summary'
import BudgetRanking from '@/components/budget/BudgetRanking'
import DPWHRankings from '@/components/dpwh/DPWHRankings'
import LoanGroupTable from './LoanGroupTable'
import LoansLayout, { ArrowLink, LoansTrend, Note, SearchBox, YearBar, YearNote } from './LoansLayout'
import { browseLink, groupBy, groupLoans, latestLoans, plural, releasedFrom, selectedYear, sum, topTen, usd, useLoanParams, useLoans } from './loansData'

const description = 'See how much the Philippines borrows for development, who lends it, and which programs and projects it pays for.'

const statusColors: Record<string, string> = {
  New: '#b8893a',
  Ongoing: '#0b4fd9',
  Closed: '#006939',
  'Fully availed': '#64748b',
  Cancelled: '#b42525',
}

export default function LoansOverview() {
  const { data, failed } = useLoans()
  const [params, update] = useLoanParams()
  const [query, setQuery] = useState('')
  if (!data) return <LoansLayout title="Development loans" description={description} failed={failed} loading />

  const year = params.get('year') === 'all' ? undefined : selectedYear(params, data.years)
  const years = year ? [year] : []
  const rows = year ? data.loans.filter(loan => loan.year === year) : latestLoans(data.loans)
  const listed = sum(rows)
  const total = data.totals.find(row => row.year === year) ?? { net: listed, count: rows.length }
  const previous = year && data.totals.find(row => row.year === year - 1)
  const change = previous ? (total.net / previous.net - 1) * 100 : undefined
  const withoutAmount = rows.filter(loan => loan.net === null).length
  // The 2014 list has no usable amounts, so its rankings go by number of loans.
  const byCount = !listed
  const link = (name: string, value: string) => browseLink(years, name, value)
  const lenders = groupLoans(rows, 'partner', link)
  const agencies = groupLoans(rows, 'agency', link).filter(agency => agency.title.toLowerCase().includes(query.trim().toLowerCase()))
  const released = releasedFrom(rows)
  const order = Object.keys(statusColors)
  const statuses = groupBy(rows, loan => [loan.status])
    .sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name))
    .map(({ name, loans, net }) => ({ label: name, count: loans.length, net, color: statusColors[name], href: link('status', name) }))
  const withStatus = rows.filter(loan => loan.status).length
  const statusMeta = withStatus < rows.length ? `Stated for ${withStatus} of ${plural(rows.length, 'loan')}` : String(year)
  const hasList = rows.length > 0
  const search = year && hasList ? `?year=${year}` : ''
  const selectYear = (value: number) => update({ year: String(value) })

  return (
    <LoansLayout title="Development loans" description={description} year={year}>
      <YearBar years={data.years} year={year} onChange={selectYear} onSelectAll={() => update({ year: 'all' })}>
        <div className="text-sm"><ArrowLink to={'/loans/browse' + search}>Search loans</ArrowLink></div>
      </YearBar>
      <main className="page-width flex-1 space-y-6 py-6">
        <Summary items={[
          {
            label: 'Net commitment', icon: Wallet, value: usd(total.net),
            detail: !year ? 'Each loan counted once' : change === undefined ? 'All active loans' : <><strong>{change > 0 ? '+' : ''}{change.toFixed(1)}%</strong> from {year - 1}</>,
          },
          { label: year ? 'Active loans' : 'Loans', icon: FileText, value: total.count, detail: hasList ? <ArrowLink to={'/loans/browse' + search}>Browse loans</ArrowLink> : 'Total only' },
          {
            label: 'Projects', icon: FolderKanban, value: hasList ? new Set(rows.map(loan => loan.project)).size : '—',
            detail: hasList ? <ArrowLink to={'/loans/projects' + search}>View projects</ArrowLink> : 'Not stated',
          },
          {
            label: 'Released', icon: TrendingUp, value: released.stated ? `${released.percent.toFixed(1)}%` : '—',
            detail: !released.stated ? 'Not stated before 2023'
              : <>{usd(released.amount)} so far{released.stated < rows.length && `, stated for ${plural(released.stated, 'loan')}`}</>,
          },
        ]} />
        {year ? <YearNote year={year} /> : (
          <Note>
            Covers the loans listed in {data.listedYears.at(-1)} to 2015 and 2019 to {data.listedYears[0]}. Each loan counts once, with the figures and status
            from the latest year that lists it. {plural(withoutAmount, 'loan')} last listed in 2014 {withoutAmount === 1 ? 'has' : 'have'} no usable amount.
          </Note>
        )}
        {statuses.length ? (
          <div className="grid items-start gap-5 lg:grid-cols-2">
            <DPWHRankings title="Loans by status" rows={statuses.map(row => ({ ...row, amount: row.count }))} meta={statusMeta} />
            <DPWHRankings title="Net commitment by status" rows={statuses.map(row => ({ ...row, amount: row.net }))} format={usd} meta={statusMeta} />
          </div>
        ) : !hasList ? (
          <Note>The {year} report gives totals but no loan list, so there is no data by status, lender or agency.</Note>
        ) : <Note>The {year} list does not give loan statuses. They are available for 2006 to 2011 and 2023 to {data.years[0]}.</Note>}
        <div className={hasList ? 'grid gap-5 lg:grid-cols-2' : 'grid h-96'}>
          <LoansTrend totals={data.totals} year={year} onSelect={selectYear} />
          {hasList && (
            <BudgetRanking
              title={`${lenders.length > 10 ? 'Top 10 lenders' : 'Lenders'} by ${byCount ? 'number of loans' : 'net commitment'}`}
              format={byCount ? amount => plural(amount, 'loan') : usd}
              items={topTen(lenders, byCount)}
            />
          )}
        </div>

        {hasList && (
          <section aria-labelledby="agency-loans" className="border border-ed-rule">
            <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 lg:px-5">
              <div>
                <h2 id="agency-loans" className="flex items-center gap-2 text-lg font-semibold">
                  <Landmark className="text-ed-navy" size={18} aria-hidden="true" />
                  Loans by agency
                </h2>
                <p className="mt-1 text-sm text-ed-ink-2">Select an agency to view the loans it implements.</p>
              </div>
              <SearchBox label="Search agencies" value={query} onChange={setQuery} />
            </div>
            {agencies.length > 0 && (
              <div className="border-t border-ed-rule">
                <LoanGroupTable label="Agency" groups={agencies} shareOf={listed ? { net: listed } : { loans: rows.length }} />
              </div>
            )}
            {!agencies.length && <p className="p-5 text-sm" role="status">No matching agencies. Try another name.</p>}
          </section>
        )}
        <Note>
          Source: ODA Portfolio Reviews by the Department of Economy, Planning, and Development (formerly NEDA), 2001 to 2025.
          These reviews cover official development assistance only, not all government debt.
        </Note>
      </main>
    </LoansLayout>
  )
}
