import { Link } from 'react-router-dom'
import { FileText, Globe, MapPin } from 'lucide-react'
import Summary from '@/components/Summary'
import BudgetRanking from '@/components/budget/BudgetRanking'
import LoanGroupTable from './LoanGroupTable'
import LoansLayout, { Note, SearchBox, summaryLayout, YearBar, YearNote } from './LoansLayout'
import { browseLink, groupLoans, plural, selectedYear, topTen, usd, useLoanParams, useLoans } from './loansData'

const title = 'Loans by region'
const description = 'Compare the loans that cover each region of the Philippines.'

export default function LoanRegionsPage() {
  const { data, failed } = useLoans()
  const [params, update] = useLoanParams()
  if (!data) return <LoansLayout title={title} description={description} failed={failed} loading />

  const year = selectedYear(params, data.years)
  const loans = data.loans.filter(loan => loan.year === year)
  const located = loans.filter(loan => loan.regions.length).length
  const link = (name: string, value: string) => browseLink([year], name, value)
  const query = params.get('q') ?? ''
  const byLoans = params.get('sort') === 'loans'
  const before = data.loans.filter(loan => loan.year === year - 1)
  // Compare only with a year whose list names an area for every loan.
  const previous = before.length && before.every(loan => loan.regions.length)
    ? new Map(groupLoans(before, 'area', link).map(region => [region.name, region.net])) : undefined
  const regions = groupLoans(loans, 'area', link)
    .sort((a, b) => byLoans ? b.loans.length - a.loans.length : b.net - a.net)
    .map((region, index) => {
      const amount = previous?.get(region.name)
      const change = amount && (region.net / amount - 1) * 100
      return { ...region, rank: index + 1, change: previous && (change ? `${change > 0 ? '+' : ''}${change.toFixed(1)}%` : change === 0 ? '0.0%' : 'New') }
    })
  const shown = regions.filter(region => region.title.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <LoansLayout title={title} description={description} year={year}>
      <YearBar years={data.years} year={year} onChange={value => update({ year: String(value) })}>
        <SearchBox label="Search regions" value={query} onChange={value => update({ q: value })} />
      </YearBar>
      <main className="page-width flex-1 space-y-6 py-6">
        {/* Earlier lists name no areas; only the few loans that stayed active until later lists have one. */}
        {located <= loans.length / 2 ? (
          <p role="status">
            {loans.length ? `The ${year} list does not say which regions its loans cover.` : `The ${year} report has no loan list.`} Regions are available from 2019.{' '}
            <button className="font-semibold text-ed-navy hover:underline" onClick={() => update({ year: '' })}>Open {data.years[0]}</button>
          </p>
        ) : (
          <>
            <Summary className={summaryLayout} items={[
              { label: 'Active loans', icon: FileText, value: loans.length, detail: located < loans.length ? `${loans.length - located} without a region` : 'All with a region' },
              { label: 'Regions', icon: MapPin, value: regions.filter(region => region.name !== 'Nationwide').length, detail: 'Named by at least one loan' },
              { label: 'Nationwide', icon: Globe, value: regions.find(region => region.name === 'Nationwide')?.loans.length ?? 0, detail: 'Loans that cover the whole country' },
            ]} />
            <YearNote year={year} />
            <Note>
              The source names regions, not provinces, and does not split a loan between them. A loan that covers several
              regions counts in full in each one, so do not add the amounts together.{' '}
              {year < 2021 && 'Regions for this year come from later lists of the same loans. '}
              To look for a province or city, <Link to={`/loans/browse?year=${year}`} className="font-semibold text-ed-navy hover:underline">search the loans</Link> by name.
            </Note>
            <div className="grid gap-5 lg:grid-cols-2">
              <BudgetRanking title="Top 10 regions by number of loans" items={topTen(regions, true)} format={count => plural(count, 'loan')} />
              <BudgetRanking title="Top 10 regions by total of their loans" items={topTen(regions, false)} format={usd} />
            </div>
            {shown.length ? (
              <div className="border border-ed-rule">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ed-rule px-3 py-4 sm:px-5">
                  <h2 className="flex items-center gap-2 text-lg font-semibold">
                    <MapPin className="text-ed-navy" size={18} aria-hidden="true" />
                    All regions in {year}
                  </h2>
                  <div role="group" aria-label="Sort by" className="flex shrink-0 border border-ed-rule-strong bg-white">
                    {[['', 'By amount'], ['loans', 'By loans']].map(([value, label]) => (
                      <button
                        key={label}
                        aria-pressed={byLoans === (value === 'loans')}
                        onClick={() => update({ sort: value })}
                        className="min-h-10 px-3 text-sm font-medium whitespace-nowrap text-ed-navy-ink hover:bg-ed-navy-tint aria-pressed:bg-ed-navy aria-pressed:text-white sm:px-4"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <LoanGroupTable label="Region" groups={shown} shareOf={{ loans: located }} amountLabel="Total of these loans" changeLabel={`From ${year - 1}`} />
              </div>
            ) : <p role="status" className="text-sm">No matching regions. Try another region name.</p>}
          </>
        )}
      </main>
    </LoansLayout>
  )
}
