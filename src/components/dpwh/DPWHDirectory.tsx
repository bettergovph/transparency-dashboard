import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useDashboardParams } from '@/lib/useDashboardParams'
import { Helmet } from '@dr.pogodin/react-helmet'
import { Search } from 'lucide-react'
import PageMasthead from '@/components/PageMasthead'
import Navigation from '../Navigation'
import Footer from '../Footer'
import Pagination from '../Pagination'
import { formatNumber, formatCurrency, loadAggregate } from './dpwhData'
import type {
  DPWHAggregateResponse, DPWHCategoryAggregate, DPWHContractorAggregate,
  DPWHProvinceAggregate, DPWHRegionAggregate,
} from '@/types/dpwh'

const directories = {
  regions: { name: 'Region', title: 'DPWH regions', extra: 'Provinces' },
  provinces: { name: 'Province', title: 'DPWH provinces', extra: 'Region' },
  categories: { name: 'Category', title: 'DPWH project categories', extra: 'Avg. budget' },
  contractors: { name: 'Contractor', title: 'DPWH contractors', extra: 'Avg. budget' },
}

type Directory = keyof typeof directories
type Row = DPWHCategoryAggregate | DPWHContractorAggregate | DPWHProvinceAggregate | DPWHRegionAggregate

function rowName(row: Row) {
  if ('contractor' in row) return row.contractor
  if ('category' in row) return row.category
  if ('province' in row) return row.province
  return row.region
}

function extraValue(row: Row) {
  if ('province' in row) return row.region
  if ('province_count' in row) return formatNumber(row.province_count)
  return formatCurrency(row.avg_budget)
}

export default function DPWHDirectory({ directory }: { directory: Directory }) {
  const { name, title, extra } = directories[directory]
  const [data, setData] = useState<DPWHAggregateResponse<Row>>()
  const [failed, setFailed] = useState(false)
  const [params, setParams] = useDashboardParams()
  const query = params.get('q') ?? ''
  const region = params.get('region') ?? ''
  const sortBy = params.get('sort') === 'count' ? 'count' : 'budget'
  const paginated = directory === 'contractors'
  const pageSize = Number(params.get('limit'))
  const limit = paginated ? ([20, 50, 100].includes(pageSize) ? pageSize : 20) : Infinity

  useEffect(() => {
    let active = true
    loadAggregate<Row>(directory)
      .then(result => { if (active) setData(result) })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [directory])

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (key !== 'page') next.delete('page')
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
  }

  const regions = useMemo(() => {
    if (directory !== 'provinces' || !data) return []
    return Array.from(new Set(data.data.flatMap(row => 'region' in row ? [row.region] : []))).sort()
  }, [directory, data])

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase()
    const field = sortBy === 'budget' ? 'total_budget' : 'project_count'
    return (data?.data ?? [])
      .filter(row => !region || directory !== 'provinces' || ('region' in row && row.region === region))
      .filter(row => rowName(row).toLowerCase().includes(term))
      .sort((a, b) => b[field] - a[field])
  }, [query, region, sortBy, data, directory])

  const pages = Math.ceil(rows.length / limit)
  const page = Math.max(1, Math.min(pages, Math.floor(Number(params.get('page'))) || 1))
  const start = paginated ? (page - 1) * limit : 0
  const metadata = data?.metadata

  return (
    <div className="flex min-h-screen flex-col">
      <Helmet>
        <title>{title} - Transparency Dashboard</title>
        <meta name="description" content={`Compare DPWH infrastructure projects by ${name.toLowerCase()}. View budgets, project counts and average progress.`} />
        <meta name="keywords" content={`DPWH, infrastructure, projects, ${directory}, Philippines`} />
      </Helmet>
      <Navigation />
      <PageMasthead
        eyebrow="Public works · Directory"
        title={title}
        meta={metadata && `Updated ${new Date(metadata.generated_at).toLocaleDateString('en-PH', { dateStyle: 'medium' })}`}
        description={metadata && `${formatNumber(metadata.total_items)} ${directory} · ${formatNumber(metadata.total_projects)} projects · ${formatCurrency(metadata.total_budget)} total budget`}
      />
      <main className="page-width flex-1 py-6">
        <div className="flex flex-col gap-3 border border-ed-rule bg-ed-paper-2 p-4 md:flex-row md:items-center md:justify-between">
          <div className="relative min-w-0 flex-1 md:max-w-xl">
            <Search aria-hidden className="absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ed-ink-2" />
            <input
              type="search"
              aria-label={`Search ${directory}`}
              placeholder={`Search ${directory}`}
              value={query}
              onChange={event => update('q', event.target.value)}
              className="h-11 w-full border border-ed-rule-strong bg-white pr-3 pl-10 text-base sm:text-sm"
            />
          </div>
          {directory === 'provinces' && (
            <select
              aria-label="Filter by region"
              value={region}
              onChange={event => update('region', event.target.value)}
              className="h-11 min-w-0 border border-ed-rule-strong bg-white px-3 text-sm"
            >
              <option value="">All regions</option>
              {regions.map(name => <option key={name}>{name}</option>)}
            </select>
          )}
          <div role="group" aria-label="Sort by" className="flex shrink-0 border border-ed-rule-strong bg-white">
            {(['budget', 'count'] as const).map(key => (
              <button
                key={key}
                aria-pressed={key === sortBy}
                onClick={() => update('sort', key === 'budget' ? '' : key)}
                className="min-h-10 flex-1 px-2 text-sm font-medium whitespace-nowrap text-ed-navy-ink hover:bg-ed-navy-tint aria-pressed:bg-ed-navy aria-pressed:text-white sm:px-4"
              >
                {key === 'budget' ? 'By budget' : 'By projects'}
              </button>
            ))}
          </div>
        </div>

        <div className="my-4 flex flex-wrap items-center justify-between gap-3 text-sm">
          <p role="status">
            {failed ? `Could not load ${directory}. Please reload the page.` : !data ? `Loading ${directory}…` : rows.length === 0
              ? `No matching ${directory}.`
              : <>{paginated && `${start + 1}–${Math.min(start + limit, rows.length)} of `}<strong>{formatNumber(rows.length)}</strong> {rows.length === 1 ? name.toLowerCase() : directory}</>}
          </p>
          {paginated && (
            <label>
              Rows per page
              <select
                value={limit}
                onChange={event => update('limit', event.target.value)}
                className="ml-2 min-h-9 border border-ed-rule-strong bg-white px-2"
              >
                {[20, 50, 100].map(size => <option key={size}>{size}</option>)}
              </select>
            </label>
          )}
        </div>

        {rows.length > 0 && (
          <div className="border border-ed-rule">
            <table className="w-full text-sm tabular-nums">
              <thead className="bg-ed-paper-2 text-right max-md:sr-only">
                <tr>
                  <th className="px-4 py-3 text-left">{name}</th>
                  <th className="px-4 py-3" aria-sort={sortBy === 'count' ? 'descending' : undefined}>Projects</th>
                  <th className="px-4 py-3" aria-sort={sortBy === 'budget' ? 'descending' : undefined}>Total budget</th>
                  <th className="px-4 py-3">{extra}</th>
                  <th className="px-4 py-3">Avg. progress</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ed-rule">
                {rows.slice(start, start + limit).map(row => {
                  const label = rowName(row)
                  return (
                    <tr key={label} className="text-right hover:bg-ed-paper-2 max-md:grid max-md:gap-1 max-md:p-4">
                      <td className="text-left font-medium wrap-anywhere max-md:pb-2 md:w-1/3 md:px-4 md:py-3">
                        <Link to={`/dpwh/${directory}/${encodeURIComponent(label)}`} className="text-ed-navy hover:underline">
                          {label}
                        </Link>
                      </td>
                      <td className="md:px-4 md:py-3">
                        <span className="float-left text-ed-ink-2 md:hidden">Projects</span>
                        {formatNumber(row.project_count)}
                      </td>
                      <td className="md:px-4 md:py-3">
                        <span className="float-left text-ed-ink-2 md:hidden">Total budget</span>
                        <strong>{formatCurrency(row.total_budget)}</strong>
                      </td>
                      <td className="md:px-4 md:py-3">
                        <span className="float-left text-ed-ink-2 md:hidden">{extra}</span>
                        {extraValue(row)}
                      </td>
                      <td className="md:px-4 md:py-3">
                        <span className="float-left text-ed-ink-2 md:hidden">Avg. progress</span>
                        <span className="inline-block w-16 bg-ed-paper-3 align-middle xl:w-24" aria-hidden>
                          <span className="block h-1.5 bg-ed-navy" style={{ width: `${Math.min(row.avg_progress, 100)}%` }} />
                        </span>
                        <span className="inline-block w-16">{row.avg_progress.toFixed(1)}%</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <Pagination page={page} pages={pages} onChange={next => {
          update('page', next === 1 ? '' : String(next))
          window.scrollTo({ top: 0 })
        }} />
      </main>
      <Footer />
    </div>
  )
}
