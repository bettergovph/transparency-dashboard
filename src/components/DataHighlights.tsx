import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight, BookOpen, Building2, ChartColumn, FileText, Handshake, HardHat, Info, Landmark,
  LayoutGrid, ReceiptText, Table2,
} from 'lucide-react'
import Navigation from './Navigation'
import Footer from './Footer'
import RecordSearch from './RecordSearch'
import { filterIndices } from '@/lib/meilisearch'
import { usd } from './loans/loansData'

const datasets = [
  {
    key: 'procurement', title: 'Procurement', source: 'PhilGEPS', icon: FileText,
    description: 'Government contracts, winning bids, and suppliers.',
    unit: 'award records', path: '/procurement',
  },
  {
    key: 'budget', title: 'National budget', source: 'DBM · GAA', icon: Landmark,
    description: 'Annual budget allocations by department, agency, and region.',
    unit: 'line items', path: '/budget',
  },
  {
    key: 'infrastructure', title: 'Infrastructure', source: 'DPWH', icon: HardHat,
    description: 'Public works projects, costs, contractors, and progress.',
    unit: 'projects', path: '/dpwh/overview',
  },
  {
    key: 'loans', title: 'Loans', source: 'DEPDev', icon: Handshake,
    description: 'Foreign loans for development projects, by lender and region.',
    unit: 'active loans', path: '/loans',
  },
  {
    key: 'tax', title: 'Tax collections', source: 'BIR', icon: ReceiptText,
    description: 'Monthly tax collections by revenue region and district.',
    unit: 'monthly records', path: '/bir',
  },
  {
    key: 'treasury', title: 'Treasury', source: 'BTr', icon: Building2,
    description: 'Government revenue, spending, and borrowing each month.',
    unit: 'monthly reports', path: '/treasury',
  },
] as const

type Dataset = typeof datasets[number]['key']
type Year = { year: number, amount: number, count: number }
type Totals = { amount: number, count: number, years?: Year[], latest?: number }

async function procurement(): Promise<Totals> {
  const { hits, estimatedTotalHits } = await filterIndices.business_categories.search('', {
    limit: 1000, attributesToRetrieve: ['count', 'total'],
  })
  if (!hits.length || hits.length < estimatedTotalHits) throw new Error('Incomplete category totals')
  return hits.reduce<Totals>((totals, hit) => ({
    amount: totals.amount + hit.total, count: totals.count + hit.count,
  }), { amount: 0, count: 0 })
}

async function yearly(file: string, convert: (row: Record<string, number>) => Year): Promise<Totals> {
  const response = await fetch('/data/' + file)
  if (!response.ok) throw new Error('Could not load annual totals')
  const rows: Year[] = (await response.json()).data.map(convert)
  return {
    amount: rows.reduce((total, row) => total + row.amount, 0),
    count: rows.reduce((total, row) => total + row.count, 0),
    years: rows,
  }
}

function latestYear(years: Year[]): Totals {
  const { year, amount, count } = years[years.length - 1]
  return { amount, count, years: years.slice(-7), latest: year }
}

// Each report lists every loan still active, so adding the years would count a loan more than once.
async function loans(): Promise<Totals> {
  const { years = [] } = await yearly('oda/aggregates/yearly_totals.json', row => ({ year: row.year, amount: row.net, count: row.count }))
  return latestYear(years)
}

// Monthly revenue in millions of pesos. Rows with a subcategory or line item are parts of the total.
async function treasury(): Promise<Totals> {
  const response = await fetch('/data/treasury/cor_data.csv')
  if (!response.ok) throw new Error('Could not load annual totals')
  const totals = new Map<number, Year>()
  for (const line of (await response.text()).split('\n').slice(1)) {
    const [year, , category, subcategory, item, value] = line.trim().split(',')
    if (category !== 'Revenues' || subcategory || item) continue
    const row = totals.get(+year) || { year: +year, amount: 0, count: 0 }
    totals.set(+year, { year: +year, amount: row.amount + Number(value) * 1_000_000, count: row.count + 1 })
  }
  return latestYear([...totals.values()].sort((a, b) => a.year - b.year))
}

// The GAA source is in thousands of pesos, BIR in millions, DPWH in pesos.
const loadTotals = {
  procurement,
  budget: () => yearly('gaa/aggregates/yearly_totals.json', row => ({ year: row.year, amount: row.amount * 1000, count: row.count })),
  infrastructure: () => yearly('dpwh/aggregates/years.json', row => ({ year: Number(row.year), amount: row.total_budget, count: row.project_count })),
  loans,
  tax: () => yearly('bir/aggregates/total_by_year.json', row => ({ year: row.year, amount: row.total * 1_000_000, count: row.count })),
  treasury,
}

const sources = [
  ['PhilGEPS', 'Philippine Government Electronic Procurement System', 'Contract awards', '/procurement'],
  ['DBM', 'Department of Budget and Management', 'General Appropriations Act', '/budget'],
  ['DPWH', 'Department of Public Works and Highways', 'Infrastructure projects', '/dpwh'],
  ['DEPDev', 'Department of Economy, Planning, and Development', 'Development loans', '/loans'],
  ['BIR', 'Bureau of Internal Revenue', 'Tax collections', '/bir'],
  ['BTr', 'Bureau of the Treasury', 'Cash operations', '/treasury'],
]

function money(pesos: number) {
  return pesos >= 1e12 ? '₱' + (pesos / 1e12).toFixed(2) + 'T' : '₱' + (pesos / 1e9).toFixed(2) + 'B'
}

// Loan amounts are in millions of US dollars, the rest in pesos.
function format(key: Dataset, amount: number) {
  return key === 'loans' ? usd(amount) : money(amount)
}

function records({ count, latest }: Totals, unit: string) {
  return count.toLocaleString('en-PH') + ' ' + unit + (latest ? ', ' + latest : '')
}

export default function DataHighlights() {
  const [table, setTable] = useState(false)
  const [totals, setTotals] = useState<Partial<Record<Dataset, Totals | null>>>({})
  const [trend, setTrend] = useState<Dataset>('budget')
  const years = totals[trend]?.years
  const peak = Math.max(...(years || []).map(row => row.amount))

  useEffect(() => {
    let cancelled = false
    for (const { key } of datasets) {
      loadTotals[key]().catch(() => null).then(result => {
        if (!cancelled) setTotals(previous => ({ ...previous, [key]: result }))
      })
    }
    return () => { cancelled = true }
  }, [])

  return (
    <>
      <Navigation />
      <main>
        <section className="relative isolate bg-ed-navy-2 text-white">
          <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden select-none mix-blend-screen">
            <img
              src="/civic-building.webp" width="1774" height="887" fetchPriority="high" alt=""
              className="civic-illustration absolute bottom-0 max-w-none"
            />
          </div>
          <div className="page-width">
            <div className="pt-8 pb-[min(calc(34vw+22px),13rem)] md:w-[65%] md:py-12 lg:w-[57%] lg:py-[54px]">
              <div className="eyebrow mb-4 flex items-center gap-3 text-white/90">
                <span className="w-8 border-t-2 border-white/70" /> Philippine government data
              </div>
              <h1 className="text-[clamp(2rem,4.2vw,3.5rem)] leading-[1.05] font-bold tracking-[-0.03em]">Transparency Dashboard</h1>
              <p className="mt-4 mb-6 max-w-[36rem] text-pretty text-[16px] leading-relaxed text-white/90 md:text-lg">
                Explore how the Philippine government collects, allocates, and spends public funds.
              </p>
              <div className="max-w-[44rem]"><RecordSearch /></div>
            </div>
          </div>
        </section>

        <div className="page-width">
          <section aria-labelledby="data-heading" className="py-8 md:py-10">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 id="data-heading" className="text-2xl font-bold md:text-[28px]">Explore datasets</h2>
              <div role="group" aria-label="Dataset view" className="flex border border-ed-rule-strong">
                {[{ label: 'Cards', icon: LayoutGrid }, { label: 'Table', icon: Table2 }].map(({ label, icon: Icon }) => (
                  <button
                    key={label} aria-label={label} aria-pressed={table === (label === 'Table')}
                    onClick={() => setTable(label === 'Table')}
                    className="flex h-9 items-center gap-2 px-3 text-[13px] font-medium text-ed-ink-2 hover:bg-ed-paper-2 aria-pressed:bg-ed-navy aria-pressed:text-white sm:px-4"
                  >
                    <Icon size={16} aria-hidden /> <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
              </div>
            </div>
            {!table ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {datasets.map(({ key, title, source, icon: Icon, description, unit, path }) => {
                  const stats = totals[key]
                  return (
                    <Link key={key} to={path} className="group flex flex-col border border-ed-rule bg-white p-5 transition-colors hover:border-ed-navy hover:bg-ed-paper-2 xl:p-6">
                      <div className="mb-4 flex items-center justify-between">
                        <span className="flex size-11 items-center justify-center bg-ed-navy-tint text-ed-navy"><Icon size={24} strokeWidth={1.8} aria-hidden /></span>
                        <span className="eyebrow text-gray-600">{source}</span>
                      </div>
                      <h3 className="flex items-center justify-between gap-2 text-xl leading-tight font-bold group-hover:text-ed-navy xl:text-[22px]">
                        {title} <ArrowRight size={20} aria-hidden className="shrink-0 text-ed-navy transition-transform group-hover:translate-x-1" />
                      </h3>
                      <p className="mt-1 mb-5 grow text-sm leading-relaxed text-ed-ink-2">{description}</p>
                      <div className="flex min-h-11 flex-wrap items-baseline justify-between gap-x-2 gap-y-1 border-t border-ed-rule pt-4">
                        {stats ? <>
                          <strong className="font-display text-xl leading-tight tracking-tight">{format(key, stats.amount)}</strong>
                          <span className="text-xs text-gray-600">{records(stats, unit)}</span>
                        </> : <span className="text-sm text-gray-600">{stats === null ? 'Totals unavailable' : 'Loading totals…'}</span>}
                      </div>
                    </Link>
                  )
                })}
              </div>
            ) : (
              <div role="region" aria-label="Dataset comparison" tabIndex={0} className="overflow-x-auto border border-ed-rule">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead><tr>{['Dataset', 'Source', 'Records', 'Total value'].map((title, index) => (
                    <th scope="col" key={title} className={index > 1 ? 'p-4 text-right' : 'p-4'}>{title}</th>
                  ))}</tr></thead>
                  <tbody>
                    {datasets.map(({ key, title, source, path, unit, icon: Icon }) => {
                      const stats = totals[key]
                      return (
                        <tr key={key} className="border-t border-ed-rule hover:bg-ed-paper-2">
                          <th scope="row" className="p-4">
                            <Link to={path} className="flex items-center gap-3 font-semibold text-ed-navy hover:underline"><Icon size={18} aria-hidden />{title}</Link>
                          </th>
                          <td className="p-4">{source}</td>
                          <td className="p-4 text-right">{stats ? records(stats, unit) : '—'}</td>
                          <td className="p-4 text-right font-semibold">{stats ? format(key, stats.amount) : '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-gray-600">
              <Info size={15} aria-hidden className="mt-0.5 shrink-0 text-ed-navy" />
              Totals cover different periods and may overlap. Procurement figures include possible duplicates. Loans show the latest year’s net commitments in US dollars; Treasury shows the latest year’s revenue.
            </p>
          </section>

          <section className="border-y border-ed-rule py-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 className="flex items-center gap-2.5 text-2xl font-bold">
                <ChartColumn aria-hidden size={22} className="text-ed-navy" /> Annual totals
              </h2>
              <select aria-label="Annual totals by dataset" value={trend} onChange={event => setTrend(event.target.value as Dataset)}
                className="h-10 border border-ed-rule-strong bg-white pr-6 pl-3 text-sm font-medium">
                {datasets.slice(1).map(({ key, title }) => <option key={key} value={key}>{title}</option>)}
              </select>
            </div>
            {years ? (
              <div className="mt-6">
                <ul className="flex max-md:flex-col max-md:gap-3">
                  {years.map(({ year, amount }) => (
                    <li key={year} className="flex flex-1 flex-col items-center text-xs max-md:flex-row-reverse max-md:gap-3">
                      <div className="flex w-full items-center gap-2 max-md:flex-row-reverse max-md:justify-end md:h-44 md:flex-col md:justify-end md:border-b md:border-ed-rule-strong" style={{ '--bar-length': (amount / peak * 80) + '%' } as React.CSSProperties}>
                        <span className="font-medium tabular-nums">{format(trend, amount)}</span>
                        <span aria-hidden className="bg-ed-navy max-md:h-4 max-md:w-[calc(var(--bar-length)*0.9)] md:h-(--bar-length) md:w-2/3 md:max-w-24" />
                      </div>
                      <span className="font-mono md:mt-2">{year}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : <p className="py-10 text-sm" role="status">{totals[trend] === null ? 'Annual figures unavailable.' : 'Loading annual figures…'}</p>}
          </section>

          <section id="sources" tabIndex={-1} aria-labelledby="sources-heading" className="outline-none py-10 md:grid md:grid-cols-[1fr_2fr] md:gap-14">
            <div>
              <h2 id="sources-heading" className="flex items-center gap-2.5 text-2xl font-bold"><BookOpen size={22} className="text-ed-navy" aria-hidden /> Data sources</h2>
              <p className="mt-3 mb-5 max-w-prose text-sm leading-relaxed text-ed-ink-2">
                This independent community project uses public records from six government sources. Records may change or contain errors. Check the original reports before drawing conclusions.
              </p>
            </div>
            <ul className="divide-y divide-ed-rule border-y border-ed-rule">
              {sources.map(([abbr, source, label, path]) => (
                <li key={abbr}>
                  <Link className="flex items-center gap-4 py-3 hover:bg-ed-paper-2" to={path}>
                    <span className="eyebrow w-16 shrink-0 text-ed-ink-2">{abbr}</span>
                    <div className="grow">
                      <div className="text-sm font-semibold text-ed-navy">{label}</div>
                      <div className="mt-0.5 text-xs text-ed-ink-2">{source}</div>
                    </div>
                    <ArrowRight className="mr-2 shrink-0 text-ed-navy" aria-hidden size={17} />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
      <Footer />
    </>
  )
}
