import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDashboardParams } from '@/lib/useDashboardParams'
import { Helmet } from '@dr.pogodin/react-helmet'
import { Info, Search } from 'lucide-react'
import { displayRecord } from '@/lib/utils'
import { filterIndices } from '@/lib/meilisearch'
import Navigation from './Navigation'
import Footer from './Footer'
import PageMasthead from './PageMasthead'
import Pagination from './Pagination'

const directories = {
  contractors: {
    index: filterIndices.awardee, field: 'awardee_name', path: 'awardees',
    title: 'Government contractors', label: 'Contractor',
    description: 'Find suppliers and contractors, then review the contracts awarded to each one.',
  },
  organizations: {
    index: filterIndices.organizations, field: 'organization_name', path: 'organizations',
    title: 'Procuring organizations', label: 'Organization',
    description: 'Compare the number and value of contracts awarded by government offices.',
  },
  locations: {
    index: filterIndices.area, field: 'area_of_delivery', path: 'locations',
    title: 'Delivery locations', label: 'Location',
    description: 'Find contracts by the delivery area listed in each award notice.',
  },
  categories: {
    index: filterIndices.business_categories, field: 'business_category', path: 'categories',
    title: 'Business categories', label: 'Category',
    description: 'Explore the goods, services and construction projects that government offices procure.',
  },
}

type Directory = keyof typeof directories
type Row = { name: string, count: number, total: number, start?: string, end?: string }

const letters = ['0–9', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']
const maxHits = 1000
const pesos = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' })
const month = new Intl.DateTimeFormat('en-PH', { month: 'short', year: 'numeric' })

function period({ start, end }: Row) {
  if (!start || !end) return '—'
  const first = new Date(start)
  const last = new Date(end)
  if (Number.isNaN(first.getTime()) || Number.isNaN(last.getTime())) return '—'
  const from = first.getFullYear() < 2000 ? 'Before 2000' : month.format(first)
  const to = month.format(last)
  return from === to ? from : `${from} – ${to}`
}

export default function ProcurementDirectory({ directory }: { directory: Directory }) {
  const { index, field, path, title, label, description } = directories[directory]
  const [params, setParams] = useDashboardParams()
  const query = params.get('q') || ''
  const letter = params.get('letter') || ''
  const sort = params.get('sort') === 'count' ? 'count' : 'total'
  const size = Number(params.get('limit'))
  const limit = [20, 50, 100].includes(size) ? size : 20
  const term = query.trim()
  const key = JSON.stringify([directory, term, letter, sort])
  const [response, setResponse] = useState<{ key: string, rows?: Row[], capped?: boolean }>()

  useEffect(() => {
    let cancelled = false
    const timeout = setTimeout(async () => {
      try {
        const numeric = letter === '0–9'
        const result = await index.search(term || (numeric ? '' : letter), {
          limit: term || letter ? maxHits : 100,
          attributesToRetrieve: [field, 'count', 'total', 'start_date', 'end_date'],
          sort: [`${sort}:desc`],
        })
        if (cancelled) return
        const rows = result.hits.map(hit => ({
          name: String(hit[field] || ''),
          count: Number(hit.count || 0),
          total: Number(hit.total || 0),
          start: hit.start_date as string | undefined,
          end: hit.end_date as string | undefined,
        })).filter(row => row.name && (numeric
          ? /^\d/.test(row.name.trim())
          : row.name.trim().toUpperCase().startsWith(letter)))
        setResponse({ key, rows, capped: result.hits.length >= maxHits })
      } catch {
        if (!cancelled) setResponse({ key })
      }
    }, term ? 250 : 0)
    return () => {
      cancelled = true
      clearTimeout(timeout)
    }
  }, [index, field, term, letter, sort, key])

  function update(name: string, value: string) {
    const next = new URLSearchParams(params)
    if (name !== 'page') next.delete('page')
    if (value) next.set(name, value)
    else next.delete(name)
    setParams(next, { replace: name === 'q' })
  }

  const loading = response?.key !== key
  const rows = !loading && response?.rows ? response.rows : []
  const pages = Math.ceil(rows.length / limit)
  const page = Math.max(1, Math.min(pages, Math.floor(Number(params.get('page'))) || 1))
  const start = (page - 1) * limit

  return (
    <div className="flex min-h-screen flex-col">
      <Helmet>
        <title>{title} | BetterGov.ph Transparency Dashboard</title>
        <meta name="description" content={description} />
        <meta property="og:title" content={`${title} | PhilGEPS`} />
        <meta property="og:description" content={description} />
        <meta property="og:type" content="website" />
        <link rel="canonical" href={`https://transparency.bettergov.ph/${directory}`} />
      </Helmet>
      <Navigation />
      <PageMasthead eyebrow="Procurement · Directory" title={title} description={description} meta="PhilGEPS" />
      <main className="page-width flex-1 py-6">
        <div className="border border-ed-rule bg-ed-paper-2 p-4">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <label className="relative min-w-0 flex-1 md:max-w-xl">
              <Search aria-hidden className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ed-ink-2" />
              <input
                type="search"
                aria-label={`Search ${directory}`}
                placeholder={`Search ${directory}`}
                value={query}
                onChange={event => update('q', event.target.value)}
                className="h-11 w-full border border-ed-rule-strong bg-white pr-3 pl-10 text-base sm:text-sm"
              />
            </label>
            <div role="group" aria-label="Sort by" className="flex shrink-0 border border-ed-rule-strong bg-white">
              {(['total', 'count'] as const).map(option => (
                <button
                  key={option}
                  aria-pressed={option === sort}
                  onClick={() => update('sort', option)}
                  className="min-h-10 flex-1 px-2 text-sm font-medium whitespace-nowrap text-ed-navy-ink hover:bg-ed-navy-tint aria-pressed:bg-ed-navy aria-pressed:text-white sm:px-4"
                >
                  {option === 'total' ? 'By amount' : 'By contracts'}
                </button>
              ))}
            </div>
          </div>
          <div role="group" aria-label="Starts with" className="mt-4 hidden divide-x divide-ed-rule border border-ed-rule-strong bg-white lg:flex">
            {['', ...letters].map(option => (
              <button
                key={option}
                aria-pressed={option === letter}
                onClick={() => update('letter', option)}
                className="min-h-10 grow px-1 text-sm font-semibold text-ed-navy-ink hover:bg-ed-navy-tint aria-pressed:bg-ed-navy aria-pressed:text-white"
              >
                {option || 'All'}
              </button>
            ))}
          </div>
          <label className="mt-3 flex items-center justify-between gap-3 text-sm lg:hidden">
            Starts with
            <select value={letter} onChange={event => update('letter', event.target.value)} className="min-h-10 min-w-28 border border-ed-rule-strong bg-white px-2">
              <option value="">All</option>
              {letters.map(option => <option key={option}>{option}</option>)}
            </select>
          </label>
        </div>

        <div className="my-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <p role="status">
            {loading ? `Loading ${directory}…` : !response?.rows ? `Could not load ${directory}. Please reload the page.`
              : rows.length === 0 ? `No matching ${directory} in the results.`
                : <>Showing <strong>{start + 1}–{Math.min(start + limit, rows.length)}</strong> of {term || letter ? '' : 'the top '}{rows.length.toLocaleString()} {rows.length === 1 ? label.toLowerCase() : directory}</>}
          </p>
          <label>
            Rows per page
            <select value={limit} onChange={event => update('limit', event.target.value)} className="ml-2 min-h-9 border border-ed-rule-strong bg-white px-2">
              {[20, 50, 100].map(size => <option key={size}>{size}</option>)}
            </select>
          </label>
        </div>
        <div className="mb-4 flex items-start gap-2 text-sm text-ed-ink-2">
          <Info size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-ed-navy" />
          <p>
            Totals may include duplicate awards.
            {!loading && response?.capped && ' Only the first 1,000 search results are available. Narrow your search for more specific matches.'}
          </p>
        </div>
        {rows.length > 0 && (
          <div className="border border-ed-rule">
            <table className="w-full text-sm tabular-nums">
              <thead className="text-right max-md:sr-only">
                <tr>
                  <th scope="col" className="px-4 py-3 text-left">Rank</th>
                  <th scope="col" className="px-4 py-3 text-left">{label}</th>
                  <th scope="col" className="px-4 py-3" aria-sort={sort === 'count' ? 'descending' : undefined}>Contracts</th>
                  <th scope="col" className="px-4 py-3" aria-sort={sort === 'total' ? 'descending' : undefined}>Total amount</th>
                  <th scope="col" className="px-4 py-3">Period</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ed-rule">
                {rows.slice(start, start + limit).map((row, i) => (
                  <tr key={row.name} className="text-right hover:bg-ed-paper-2 max-md:grid max-md:gap-1 max-md:p-4">
                    <td className="text-left font-mono text-xs text-ed-ink-2 md:w-14 md:px-4 md:py-3">
                      <span className="md:hidden">#</span>{start + i + 1}
                    </td>
                    <th scope="row" className="text-left font-medium wrap-anywhere max-md:pb-2 md:w-2/5 md:px-4 md:py-3">
                      <Link to={`/${path}/${encodeURIComponent(row.name)}`} className="text-ed-navy hover:underline">{displayRecord(row.name)}</Link>
                    </th>
                    <td className="md:px-4 md:py-3">
                      <span className="float-left text-ed-ink-2 md:hidden">Contracts</span>
                      {row.count.toLocaleString()}
                    </td>
                    <td className="md:px-4 md:py-3">
                      <span className="float-left text-ed-ink-2 md:hidden">Total amount</span>
                      <strong>{pesos.format(row.total)}</strong>
                    </td>
                    <td className="text-ed-ink-2 md:px-4 md:py-3">
                      <span className="float-left md:hidden">Period</span>
                      {period(row)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pages={pages} onChange={next => {
          update('page', String(next))
          window.scrollTo({ top: 0 })
        }} />
      </main>
      <Footer />
    </div>
  )
}
