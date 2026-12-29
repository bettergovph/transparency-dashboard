import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpDown, BarChart3, Download, FolderKanban, Handshake, Landmark, MapPin, Search, SlidersHorizontal, Table, X } from 'lucide-react'
import Pagination from '@/components/Pagination'
import { Button } from '@/components/ui/button'
import BudgetRanking from '@/components/budget/BudgetRanking'
import LoanGroupTable from './LoanGroupTable'
import LoansLayout, { Note, YearNote } from './LoansLayout'
import {
  areaNames, describe, formatDate, groupLoans, latestLoans, plural, releasedFrom, sum, topTen, usd,
  useDescriptions, useLoanParams, useLoans, type GroupKind, type Loan,
} from './loansData'

const pages = {
  loans: { title: 'Browse loans', view: 'results', description: 'Find loans by project, place, lender, agency or loan ID.' },
  projects: { title: 'Loan projects', view: 'project', description: 'See which programs and projects the loans pay for. One project can have several loans.' },
}

const views = [
  { id: 'results', label: 'Loans', icon: Table },
  { id: 'charts', label: 'Charts', icon: BarChart3 },
  { id: 'project', label: 'Projects', icon: FolderKanban },
  { id: 'partner', label: 'Lenders', icon: Handshake },
  { id: 'agency', label: 'Agencies', icon: Landmark },
  { id: 'area', label: 'Regions', icon: MapPin },
]

const filters: { key: string, label: string, values: (loan: Loan) => (string | null)[] }[] = [
  { key: 'year', label: 'Year', values: loan => [String(loan.year)] },
  { key: 'partner', label: 'Lender', values: loan => [loan.partner] },
  { key: 'agency', label: 'Agency', values: loan => [loan.agency] },
  { key: 'area', label: 'Region', values: loan => loan.regions },
  { key: 'kind', label: 'Loan type', values: loan => [loan.kind] },
  { key: 'status', label: 'Status', values: loan => [loan.status] },
]

const columns = [
  ['loan_id', 'Loan ID'], ['title', 'Title'], ['year', 'Year'], ['partner', 'Lender'], ['agency', 'Agency'], ['regions', 'Region'],
  ['net', 'Net commitment'], ['availed', 'Released'], ['progress', '% released'], ['status', 'Status'], ['kind', 'Type'],
  ['signed', 'Signed'], ['closing', 'Closing'],
] as const

type SortField = typeof columns[number][0]
const numeric: SortField[] = ['year', 'net', 'availed', 'progress']

const statusStyles: Record<string, string> = {
  Closed: 'bg-green-100 text-green-800',
  'Fully availed': 'bg-green-100 text-green-800',
  Ongoing: 'bg-ed-navy-tint text-blue-800',
  New: 'bg-yellow-100 text-yellow-800',
}

const textSort = new Intl.Collator('en-PH', { numeric: true, sensitivity: 'base' })
const optionName = (value: string) => areaNames[value] ?? value

function fieldValue(loan: Loan, field: SortField) {
  if (field === 'progress') return loan.availed !== null && loan.net ? 100 * loan.availed / loan.net : null
  if (field === 'closing') return loan.revised_closing ?? loan.closing
  if (field === 'regions') return loan.regions.join(', ')
  return loan[field]
}

function compare(field: SortField, descending: boolean) {
  return (a: Loan, b: Loan) => {
    const [first, second] = [fieldValue(a, field), fieldValue(b, field)]
    // Loans without a value stay last in both directions.
    if (first === null || first === '') return second === null || second === '' ? 0 : 1
    if (second === null || second === '') return -1
    const order = typeof first === 'number' ? first - Number(second) : textSort.compare(first, String(second))
    return descending ? -order : order
  }
}

function save(content: string, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

function exportRows(rows: Loan[]) {
  return rows.map(({ net, availed, year, loan_id, title, partner, agency, kind, status, regions, signed, effective, closing, revised_closing }) => ({
    year, loan_id, title, partner, agency, kind, status, regions, signed, effective, closing, revised_closing,
    net_commitment_usd_m: net, availed_usd_m: availed,
  }))
}

function toCsv(rows: Loan[]) {
  const data = exportRows(rows)
  const cell = (value: unknown) => `"${String(Array.isArray(value) ? value.join('; ') : value ?? '').replace(/"/g, '""')}"`
  return '\ufeff' + [Object.keys(data[0]).join(','), ...data.map(row => Object.values(row).map(cell).join(','))].join('\n')
}

export default function LoansBrowser({ page: pageName = 'loans' }: { page?: keyof typeof pages }) {
  const { title, description, view: defaultView } = pages[pageName]
  const { data, failed } = useLoans()
  const descriptions = useDescriptions()
  const [params, update, setValues] = useLoanParams()
  const [showFilters, setShowFilters] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  const [rowsPerPage, setRowsPerPage] = useState(20)
  const [sort, setSort] = useState<{ field: SortField, descending: boolean }>({ field: 'net', descending: true })
  const resultsRef = useRef<HTMLDivElement>(null)
  if (!data) return <LoansLayout title={title} description={description} failed={failed} loading />

  const years = data.listedYears.filter(year => params.getAll('year').includes(String(year)))
  // A loan is listed in every year it stays active, so count it once, from the latest year chosen.
  const inYears = latestLoans(years.length ? data.loans.filter(loan => years.includes(loan.year)) : data.loans)
  const query = params.get('q') ?? ''
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const view = views.find(({ id }) => id === params.get('view'))?.id ?? defaultView
  const groups = filters.map(filter => {
    if (filter.key === 'year') return { ...filter, selected: years.map(String), choices: data.years.map(String) }
    const selected = params.getAll(filter.key)
    const choices = [...new Set([...inYears.flatMap(filter.values), ...selected])].filter((value): value is string => Boolean(value))
    const order = Object.keys(areaNames)
    choices.sort((a, b) => filter.key === 'area' ? order.indexOf(a) - order.indexOf(b) : textSort.compare(a, b))
    return { ...filter, selected, choices }
  })
  const active = groups.filter(group => group.selected.length)

  const rows = inYears.filter(loan => {
    if (active.some(({ key, values, selected }) => key !== 'year' && !values(loan).some(value => value && selected.includes(value)))) return false
    if (!words.length) return true
    const text = [loan.title, loan.loan_id, loan.partner, loan.agency, ...loan.regions.map(optionName), describe(descriptions, loan)]
      .join(' ').toLowerCase()
    return words.every(word => text.includes(word))
  }).sort(compare(sort.field, sort.descending))

  const total = sum(rows)
  const released = releasedFrom(rows)
  const located = rows.filter(loan => loan.regions.length).length
  // Narrows the current search and filters to one lender, agency or region.
  const filterLink = (name: string, value: string) => {
    const next = new URLSearchParams(params)
    next.set(name, value)
    next.delete('view')
    next.delete('page')
    return '/loans/browse?' + next
  }
  const grouped = view === 'results' || view === 'charts' ? undefined : groupLoans(rows, view as GroupKind, filterLink)
  const count = (grouped ?? rows).length
  const pageCount = Math.ceil(count / rowsPerPage)
  const page = Math.max(1, Math.min(pageCount, Math.floor(Number(params.get('page'))) || 1))
  const start = (page - 1) * rowsPerPage
  const fileName = ['oda-loans', ...years].join('-')
  const shareOf = view === 'area' ? { loans: located } : total ? { net: total } : { loans: rows.length }
  const chart = (kind: GroupKind, plural_: string) => {
    const items = groupLoans(rows, kind, filterLink)
    const byCount = kind === 'area' || !total
    return (
      <BudgetRanking
        title={`${items.length > 10 ? 'Top 10 ' + plural_ : plural_[0].toUpperCase() + plural_.slice(1)} by ${byCount ? 'number of loans' : 'net commitment'}`}
        items={topTen(items, byCount)}
        format={byCount ? amount => plural(amount, 'loan') : usd}
      />
    )
  }

  return (
    <LoansLayout title={title} description={description} year={years.length === 1 ? years[0] : undefined}>
      <main className="page-width flex-1 py-6">
        <section aria-label="Loan search" className="mb-5 border border-ed-rule bg-ed-paper-2 p-3 sm:p-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ed-ink-2" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search loans"
                placeholder="Search loans, places or agencies"
                value={query}
                onChange={event => update({ q: event.target.value })}
                className="input pl-10 sm:text-sm"
              />
            </div>
            <Button
              variant={showFilters ? 'default' : 'outline'}
              aria-expanded={showFilters}
              onClick={() => setShowFilters(!showFilters)}
              className="h-11 max-sm:px-2"
            >
              <SlidersHorizontal className="size-4" />
              <span><span className="hidden sm:inline">{showFilters ? 'Hide ' : 'Show '}</span>Filters</span>
            </Button>
          </div>

          {showFilters && (
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[0.8fr_0.9fr_0.9fr_1.4fr_1fr_1fr]">
              {groups.map(({ key, label, choices, selected }) => {
                // Years without a loan list are shown but cannot be chosen.
                const available = key === 'year' ? data.listedYears.map(String) : choices
                const all = available.length > 0 && available.every(choice => selected.includes(choice))
                return (
                  <fieldset key={key} className="min-w-0">
                    <legend className="flex w-full items-center justify-between gap-1 pb-1">
                      <span className="eyebrow">{label}</span>
                      <button
                        onClick={() => setValues(key, all ? [] : available)}
                        disabled={!choices.length}
                        aria-label={`${all ? 'Clear all' : 'Select all'}: ${label}`}
                        className="min-h-6 text-xs font-medium text-ed-navy hover:underline disabled:invisible"
                      >
                        {all ? 'Clear all' : 'Select all'}
                      </button>
                    </legend>
                    <div className="h-36 overflow-y-auto border border-ed-rule-strong bg-white">
                      {choices.map(choice => (
                        <label
                          key={choice}
                          title={available.includes(choice) ? optionName(choice) : `The ${choice} report has no loan list`}
                          className="flex min-h-7 cursor-pointer items-center gap-2 px-2 py-1 text-[13px] leading-5 hover:bg-ed-paper-2 has-disabled:cursor-not-allowed has-disabled:text-ed-ink-2 has-disabled:opacity-60"
                        >
                          <input
                            type="checkbox"
                            disabled={!available.includes(choice)}
                            checked={selected.includes(choice)}
                            onChange={event => setValues(key, event.target.checked
                              ? [...selected, choice]
                              : selected.filter(item => item !== choice))}
                            className="size-3.5 shrink-0"
                          />
                          <span className="truncate">{optionName(choice)}{!available.includes(choice) && ' (no list)'}</span>
                        </label>
                      ))}
                      {!choices.length && <p className="p-2 text-[13px] text-ed-ink-2">Not in {years.length === 1 ? `the ${years[0]} list` : 'these lists'}</p>}
                    </div>
                  </fieldset>
                )
              })}
            </div>
          )}

          {active.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {active.map(({ key, selected }) => selected.map(value => (
                <button
                  key={`${key}:${value}`}
                  aria-label={`Remove ${optionName(value)}`}
                  onClick={() => setValues(key, selected.filter(item => item !== value))}
                  className="inline-flex max-w-full items-center gap-2 border border-ed-rule-strong bg-white px-2 py-1 text-xs text-ed-navy-ink hover:border-ed-navy"
                >
                  <span className="truncate">{optionName(value)}</span>
                  <X className="size-4 shrink-0" />
                </button>
              )))}
            </div>
          )}
        </section>

        <div ref={resultsRef} className="scroll-mt-40">
          {rows.length === 0 ? (
            <div className="border border-ed-rule p-8 text-center" role="status">
              <h2 className="text-xl font-semibold">No loans found</h2>
              <p className="mt-2 text-sm text-ed-ink-2">Try a different search term or remove a filter.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border border-ed-rule bg-white">
                <div role="group" aria-label="Loan view" className="flex min-w-0 overflow-x-auto max-sm:w-full max-sm:justify-between">
                  {views.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      aria-pressed={id === view}
                      onClick={() => update({ view: id === defaultView ? '' : id })}
                      className="flex min-h-12 items-center gap-2 border-b-2 border-transparent px-3 text-sm max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:px-1 max-sm:text-[11px] font-medium hover:bg-ed-paper-2 aria-pressed:border-ed-navy aria-pressed:bg-ed-navy-tint aria-pressed:text-ed-navy xl:px-4"
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2 px-3 max-lg:pb-3 lg:py-1">
                  {view !== 'charts' && (
                    <select
                      aria-label="Rows per page"
                      value={rowsPerPage}
                      onChange={event => {
                        setRowsPerPage(Number(event.target.value))
                        update({ page: '' })
                      }}
                      className="h-9 border border-ed-rule-strong bg-white px-2 text-sm"
                    >
                      {[10, 20, 50, 100].map(size => <option key={size} value={size}>{size} rows</option>)}
                    </select>
                  )}
                  <Button variant="outline" size="sm" onClick={() => save(JSON.stringify(exportRows(rows), null, 2), 'application/json', fileName + '.json')}>
                    <Download className="size-4" />JSON
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => save(toCsv(rows), 'text/csv;charset=utf-8', fileName + '.csv')}>
                    <Download className="size-4" />CSV
                  </Button>
                </div>
              </div>

              <div role="status" className="flex flex-wrap items-center gap-x-5 gap-y-2 py-4 text-[13px] text-ed-ink-2">
                <span><strong>{rows.length.toLocaleString('en-PH')}</strong> {rows.length === 1 ? 'loan' : 'loans'}</span>
                <span><strong>{new Set(rows.map(loan => loan.project)).size}</strong> projects</span>
                {total > 0 && <span><strong>{usd(total)}</strong> net commitment</span>}
                {released.stated > 0 && <span><strong>{released.percent.toFixed(1)}%</strong> released{released.stated < rows.length && ` (stated for ${plural(released.stated, 'loan')})`}</span>}
              </div>
              <div className="mb-4 space-y-2 empty:hidden">
                {years.length !== 1 && (
                  <Note>Each loan counts once, with the figures from the latest {years.length ? 'chosen year' : 'year'} that lists it.</Note>
                )}
                {years.map(year => <YearNote key={year} year={year} />)}
                {(view === 'area' || view === 'charts') && located < rows.length && (
                  <Note>Only {located} of these {plural(rows.length, 'loan')} {located === 1 ? 'has' : 'have'} a stated region. The region figures leave out the rest.</Note>
                )}
                {view === 'area' && <Note>A loan that covers several regions counts in full in each one, so do not add the regions together.</Note>}
              </div>

              {view === 'charts' && (
                <div className="grid gap-5 lg:grid-cols-2">
                  {chart('project', 'projects')}
                  {chart('partner', 'lenders')}
                  {chart('agency', 'agencies')}
                  {chart('area', 'regions')}
                </div>
              )}

              {grouped && (grouped.length ? (
                <div className="border border-ed-rule">
                  <LoanGroupTable
                    label={{ project: 'Project', partner: 'Lender', agency: 'Agency', area: 'Region' }[view as GroupKind]}
                    groups={grouped.slice(start, start + rowsPerPage)}
                    shareOf={shareOf}
                    amountLabel={view === 'area' ? 'Total of these loans' : undefined}
                  />
                </div>
              ) : <p className="text-sm">The source does not state this for these loans.</p>)}

              {view === 'results' && (
                <div className="overflow-x-auto border border-ed-rule" role="region" aria-label="Loan results" tabIndex={0}>
                  <table className="min-w-full text-[13px] tabular-nums">
                    <thead>
                      <tr>
                        {columns.map(([field, label]) => (
                          <th
                            key={field}
                            scope="col"
                            aria-sort={sort.field === field ? (sort.descending ? 'descending' : 'ascending') : undefined}
                            className={`${numeric.includes(field) ? 'text-right' : 'text-left'} ${field === 'loan_id' ? 'left-0 z-10 bg-ed-paper-2 sm:sticky' : ''}`}
                          >
                            <button
                              onClick={() => {
                                setSort({ field, descending: sort.field === field ? !sort.descending : numeric.includes(field) })
                                update({ page: '' })
                              }}
                              className="inline-flex items-center gap-1 px-3 py-3 uppercase whitespace-nowrap hover:text-ed-navy"
                            >
                              {label}
                              {sort.field === field ? (sort.descending ? '↓' : '↑') : <ArrowUpDown className="size-3" />}
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ed-rule bg-white">
                      {rows.slice(start, start + rowsPerPage).map((loan, index) => {
                        const progress = fieldValue(loan, 'progress')
                        const areas = loan.regions.map(optionName).join(', ')
                        return (
                          <tr key={start + index} className="hover:bg-ed-paper-2">
                            <td className="left-0 border-r border-ed-rule bg-white px-3 py-3 font-mono whitespace-nowrap text-ed-navy sm:sticky">
                              <Link to={`/loans/projects/${loan.project}`} className="hover:underline">{loan.loan_id || 'No ID'}</Link>
                            </td>
                            <td className="px-3 py-2">
                              <Link to={`/loans/projects/${loan.project}`} className="line-clamp-2 w-48 hover:underline lg:w-72" title={loan.title}>{loan.title}</Link>
                            </td>
                            <td className="px-3 py-2 text-right">{loan.year}</td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              <Link to={filterLink('partner', loan.partner)} className="text-ed-navy hover:underline">{loan.partner}</Link>
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              {loan.agency ? <Link to={filterLink('agency', loan.agency)} className="text-ed-navy hover:underline">{loan.agency}</Link> : '—'}
                            </td>
                            <td className="px-3 py-2"><span className="block max-w-36 truncate" title={areas}>{loan.regions.join(', ') || '—'}</span></td>
                            <td className="px-3 py-2 text-right font-semibold whitespace-nowrap">{usd(loan.net)}</td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">{usd(loan.availed)}</td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">{typeof progress === 'number' ? progress.toFixed(1) + '%' : '—'}</td>
                            <td className="px-3 py-2 whitespace-nowrap">
                              {loan.status ? <span className={`inline-flex px-2 py-0.5 text-xs font-medium ${statusStyles[loan.status] ?? 'bg-gray-100 text-gray-800'}`}>{loan.status}</span> : '—'}
                            </td>
                            <td className="px-3 py-2 whitespace-nowrap">{loan.kind ?? '—'}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{formatDate(loan.signed)}</td>
                            <td className="px-3 py-2 whitespace-nowrap">{formatDate(loan.revised_closing ?? loan.closing)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {view !== 'charts' && (
                <Pagination page={page} pages={pageCount} onChange={next => {
                  update({ page: String(next) })
                  resultsRef.current?.scrollIntoView()
                }} />
              )}
            </>
          )}
        </div>
      </main>
    </LoansLayout>
  )
}
