import { Link, useParams } from 'react-router-dom'
import { Building2, CalendarDays, FileText, Handshake, History, MapPin, Wallet } from 'lucide-react'
import Summary from '@/components/Summary'
import { ReportPanel } from '@/components/revenue/RevenueControls'
import BudgetRanking from '@/components/budget/BudgetRanking'
import BudgetTrend from '@/components/budget/BudgetTrend'
import LoansLayout, { Note, YearNote } from './LoansLayout'
import { areaNames, describe, formatDate, latestLoans, plural, sectorNames, sum, usd, usdTick, useDescriptions, useLoans } from './loansData'

const unique = (values: (string | null)[]) => [...new Set(values.filter((value): value is string => Boolean(value)))]

export default function LoanProjectPage() {
  const { slug } = useParams()
  const { data, failed } = useLoans()
  const descriptions = useDescriptions()
  if (!data) return <LoansLayout title="Loan project" description="" failed={failed} loading />

  const history = data.loans.filter(loan => loan.project === slug)
  if (!history.length) {
    return (
      <LoansLayout title="Project not found" description="No loan in the published lists has this address.">
        <main className="page-width flex-1 py-10">
          <Link to="/loans/projects" className="font-semibold text-ed-navy hover:underline">Browse all loan projects</Link>
        </main>
      </LoansLayout>
    )
  }

  const loans = latestLoans(history).sort((a, b) => b.year - a.year || (b.net ?? 0) - (a.net ?? 0))
  const years = [...new Set(history.map(loan => loan.year))].sort((a, b) => b - a)
  const lastYear = years[0]
  const current = history.filter(loan => loan.year === lastYear)
  const areas = unique(loans.flatMap(loan => loan.regions)).map(area => areaNames[area] ?? area)
  const trend = []
  for (let year = years.at(-1)!; year <= lastYear; year++) {
    const rows = history.filter(loan => loan.year === year && loan.net !== null)
    trend.push({ year, amount: rows.length ? sum(rows) : null })
  }
  const hasTrend = trend.filter(row => row.amount !== null).length > 1
  const sector = loans.find(loan => loan.sector)?.sector
  const texts = unique(loans.map(loan => describe(descriptions, loan) ?? null))

  return (
    <LoansLayout
      title={current[0].title}
      description={sector ? sectorNames[sector] ?? sector : 'Loan-funded program or project'}
      year={lastYear}
    >
      <main className="page-width flex-1 space-y-6 py-6">
        <Summary items={[
          { label: 'Net commitment', icon: Wallet, value: current.some(loan => loan.net !== null) ? usd(sum(current)) : '—', detail: `${plural(current.length, 'loan')} in the ${lastYear} list` },
          { label: 'Lender', icon: Handshake, value: unique(loans.map(loan => loan.partner)).join(', ') },
          { label: 'Agency', icon: Building2, value: unique(current.map(loan => loan.agency)).join(', ') || '—' },
          { label: 'Region', icon: MapPin, value: areas.length === 1 ? areas[0] : areas.length ? plural(areas.length, 'region') : 'Not stated', detail: areas.length > 1 ? areas.join(', ') : undefined },
        ]} />
        <YearNote year={lastYear} />
        <div className={hasTrend && (texts.length || current.length > 1) ? 'grid gap-5 lg:grid-cols-2' : 'space-y-5'}>
        {hasTrend && (
          <BudgetTrend
            title="Net commitment by year"
            data={trend}
            selectedYear={lastYear}
            format={usd}
            formatAxis={usdTick}
            valueLabel="Net commitment"
          />
        )}
        {texts.length > 0 ? (
          <ReportPanel icon={FileText} title="About the project" description="As described in the ODA Portfolio Review">
            <div className="max-w-prose space-y-3 p-4 text-sm leading-relaxed lg:px-5">
              {texts.map(text => <p key={text}>{text}</p>)}
            </div>
          </ReportPanel>
        ) : current.length > 1 && current.some(loan => loan.net) && (
          <BudgetRanking
            title={`Loans in ${lastYear}`}
            format={usd}
            items={[...current].sort((a, b) => (b.net ?? 0) - (a.net ?? 0)).map(loan => ({ id: loan.key, label: `${loan.partner} · ${loan.loan_id}`, amount: loan.net ?? 0 }))}
          />
        )}
        </div>
        <ReportPanel icon={CalendarDays} title="Loans" description="Figures from the last yearly list that includes each loan">
          <ul className="divide-y divide-ed-rule">
            {loans.map((loan, index) => (
              <li key={index} className="p-4 text-sm lg:px-5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h3 className="font-semibold">{loan.title}</h3>
                  <strong className="tabular-nums">{usd(loan.net)}</strong>
                </div>
                <p className="mt-1 text-xs text-ed-ink-2">
                  {[loan.partner, loan.loan_id || 'No ID printed', loan.kind && `${loan.kind} loan`, loan.status, `${loan.year} list`].filter(Boolean).join(' · ')}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-5">
                  {[
                    ['Signed', formatDate(loan.signed)],
                    ['Effective', formatDate(loan.effective)],
                    ['Original closing', formatDate(loan.closing)],
                    ['Revised closing', formatDate(loan.revised_closing)],
                    ['Released so far', loan.availed === null ? '—' : usd(loan.availed)],
                  ].map(([label, value]) => (
                    <div key={label}><dt className="text-xs text-ed-ink-2">{label}</dt><dd className="mt-0.5 tabular-nums">{value}</dd></div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </ReportPanel>
        <ReportPanel icon={History} title="By fiscal year" description="Net commitment in each yearly list that includes the project">
          <table className="w-full text-sm tabular-nums">
            <thead className="bg-ed-paper-2 text-left">
              <tr>
                <th scope="col" className="px-4 py-3 lg:px-5">Fiscal year</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3 text-right">Loans</th>
                <th scope="col" className="px-4 py-3 text-right lg:px-5">Net commitment</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ed-rule">
              {years.map(year => {
                const rows = history.filter(loan => loan.year === year)
                return (
                  <tr key={year}>
                    <th scope="row" className="px-4 py-3 text-left font-medium lg:px-5">{year}</th>
                    <td className="px-4 py-3">{unique(rows.map(loan => loan.status)).join(', ') || '—'}</td>
                    <td className="px-4 py-3 text-right">{rows.length}</td>
                    <td className="px-4 py-3 text-right font-semibold lg:px-5">{rows.some(loan => loan.net !== null) ? usd(sum(rows)) : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </ReportPanel>
        <Note>Amounts are in US dollars at each year’s exchange rate, so they can change without a change to the loan. There are no loan lists for 2016 to 2018.</Note>
      </main>
    </LoansLayout>
  )
}
