import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from '@dr.pogodin/react-helmet'
import {
  ArrowRight, ArrowUpDown, Building2, Download, Grid2X2, Info, Loader2,
  MapPin, Search, SlidersHorizontal, Users, X,
} from 'lucide-react'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Autocomplete } from '@/components/ui/autocomplete'
import { searchIndex, filterIndices } from '@/lib/meilisearch'
import type { SearchDocument } from '@/types/search'
import { displayRecord } from '@/lib/utils'
import { useDashboardParams } from '@/lib/useDashboardParams'
import SearchGuide from './SearchGuide'
import Navigation from './Navigation'
import Footer from './Footer'
import PageMasthead from './PageMasthead'
import Summary from './Summary'
import Pagination from './Pagination'

const directories = {
  awardee: { label: 'Contractors', path: '/contractors', icon: Users, field: 'awardee_name', index: filterIndices.awardee },
  organization: { label: 'Organizations', path: '/organizations', icon: Building2, field: 'organization_name', index: filterIndices.organizations },
  location: { label: 'Locations', path: '/locations', icon: MapPin, field: 'area_of_delivery', index: filterIndices.area },
  category: { label: 'Categories', path: '/categories', icon: Grid2X2, field: 'business_category', index: filterIndices.business_categories },
}

const columns = [
  ['award_title', 'Award title'], ['contract_amount', 'Amount'], ['awardee_name', 'Awardee'],
  ['organization_name', 'Organization'], ['award_date', 'Award date'], ['business_category', 'Category'],
  ['reference_id', 'Reference ID'], ['contract_no', 'Contract'], ['award_status', 'Status'],
] as const

const fieldNames: Record<string, string> = {
  awardee: 'awardee_name', organization: 'organization_name', contract: 'contract_no',
  reference: 'reference_id', title: 'award_title', category: 'business_category', status: 'award_status',
}

function parseSearch(input: string, strict: boolean, filters: Record<string, string[]>) {
  const constraints = Object.entries(filters).filter(([, values]) => values.length).map(([field, values]) =>
    '(' + values.map(value => field + ' = ' + JSON.stringify(value)).join(' OR ') + ')'
  )
  const keywords = input.replace(/\b(awardee|organization|contract|reference|title|category|status):(?:"([^"]+)"|(\S+))/gi,
    (_match, field, quoted, single) => {
      constraints.push(fieldNames[field.toLowerCase()] + ' = ' + JSON.stringify(quoted || single))
      return ''
    }).trim().replace(/\s+/g, ' ')
  return {
    query: strict && keywords && !keywords.includes('"') ? '"' + keywords + '"' : keywords,
    filter: constraints.join(' AND ') || undefined,
  }
}

function deduplicate(rows: SearchDocument[]) {
  const seen = new Set<string>()
  return rows.filter(row => {
    const id = [row.contract_amount, row.awardee_name, row.award_title, row.contract_no].join('_').toLowerCase()
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
}

const pesos = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 0 })
const formatCurrency = (value: number) => pesos.format(value)
const dateFormat = new Intl.DateTimeFormat('en-PH', { year: 'numeric', month: 'short', day: 'numeric' })

function downloadCSV(results: SearchDocument[]) {
  const headers = ['Reference ID', 'Contract No', 'Award Title', 'Awardee', 'Organization', 'Contract Amount',
    'Award Date', 'Status', 'Business Category', 'Area of Delivery', 'Notice Title']
  const rows = results.map(row => [
    row.reference_id, row.contract_no, row.award_title, row.awardee_name, row.organization_name, row.contract_amount,
    row.award_date, row.award_status, row.business_category, row.area_of_delivery, row.notice_title,
  ].map(value => '"' + String(value ?? '').replaceAll('"', '""') + '"').join(','))
  const blob = new Blob([[headers.join(','), ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'philgeps-search-results-' + new Date().toISOString().slice(0, 10) + '.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

type Props = {
  filterType?: keyof typeof directories
  filterValue?: string
  enableDeduplication?: boolean
  limit?: number
}

type SortField = typeof columns[number][0]

export default function EnhancedSearchInterface({ filterType, filterValue, enableDeduplication = true, limit = 10000 }: Props) {
  const [params, setParams] = useDashboardParams()
  const query = params.get('q') ?? ''
  const [showFilters, setShowFilters] = useState(false)
  const [strict, setStrict] = useState(false)
  const [removeDuplicates, setRemoveDuplicates] = useState(enableDeduplication)
  const [areas, setAreas] = useState<string[]>([])
  const [awardees, setAwardees] = useState<string[]>([])
  const [organizations, setOrganizations] = useState<string[]>([])
  const [pageSize, setPageSize] = useState(20)
  const [page, setPage] = useState(1)
  const [sort, setSort] = useState<{ field: SortField, descending: boolean }>()
  const [response, setResponse] = useState<{ key: string, hits?: SearchDocument[] }>()
  const [overall, setOverall] = useState<{ count: number, total: number }>()
  const directory = filterType && directories[filterType]
  const choices = [
    { field: 'area', label: 'Delivery area', values: areas, update: setAreas, column: 'area_of_delivery' },
    { field: 'awardee', label: 'Awardee', values: awardees, update: setAwardees, column: 'awardee_name' },
    { field: 'organizations', label: 'Organization', values: organizations, update: setOrganizations, column: 'organization_name' },
  ] as const
  const filters = choices.filter(item => item.column !== directory?.field)
  const selections = Object.fromEntries(filters.map(item => [item.column, item.values]))
  if (directory && filterValue) selections[directory.field] = [filterValue]
  const { query: keywords, filter } = parseSearch(query, strict, selections)
  const key = JSON.stringify([keywords, filter])
  const active = Boolean(keywords || filter)
  const loading = active && response?.key !== key
  const failed = active && !loading && !response?.hits
  const matches = response?.key === key ? response.hits : undefined
  const results = useMemo(() => {
    if (!matches) return []
    return removeDuplicates ? deduplicate(matches) : matches
  }, [matches, removeDuplicates])
  const showOverall = overall && !query.trim() && !removeDuplicates && filters.every(item => !item.values.length)

  useEffect(() => {
    if (!directory || !filterValue) return
    const controller = new AbortController()
    directory.index.search(filterValue, {
      attributesToRetrieve: [directory.field, 'count', 'total'], limit: 10,
    }, { signal: controller.signal }).then(({ hits }) => {
      const match = hits.find(hit => hit[directory.field] === filterValue)
      if (match && !controller.signal.aborted) setOverall({ count: match.count, total: match.total })
    }).catch(() => { /* The individual awards remain usable without aggregate data. */ })
    return () => controller.abort()
  }, [directory, filterValue])

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(async () => {
      try {
        const { hits } = await searchIndex.search<SearchDocument>(keywords, { filter, limit }, { signal })
        if (!signal.aborted) setResponse({ key, hits })
      } catch {
        if (!signal.aborted) setResponse({ key })
      }
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [keywords, filter, active, key, limit])

  const sorted = useMemo(() => {
    if (!sort) return results
    const { field, descending } = sort
    return [...results].sort((a, b) => {
      const diff = field === 'contract_amount'
        ? Number(a[field]) - Number(b[field])
        : String(a[field] || '').localeCompare(String(b[field] || ''), 'en', { numeric: true })
      return descending ? -diff : diff
    })
  }, [results, sort])

  function changePage(next: number) {
    setPage(next)
    document.getElementById('contract-results')?.scrollIntoView()
  }

  function changeQuery(value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set('q', value)
    else next.delete('q')
    setParams(next)
    setPage(1)
  }

  function clearSearch() {
    changeQuery('')
    setStrict(false)
    filters.forEach(item => item.update([]))
  }

  const totalContractAmount = results.reduce((sum, row) => sum + Number(row.contract_amount || 0), 0)
  const totalContractCount = results.length
  const pages = Math.ceil(totalContractCount / pageSize)
  const rows = sorted.slice((page - 1) * pageSize, page * pageSize)

  // Detailed statistics for detail pages
  const detailedStats = useMemo(() => {
    if (!filterType || !filterValue) return null

    // Unique business categories
    const uniqueCategories = new Set(results.map(doc => doc.business_category).filter(Boolean))

    const monthlyData: Record<string, number> = {}

    results.forEach(doc => {
      const amount = parseFloat(String(doc.contract_amount || 0))
      if (isNaN(amount)) return

      const date = new Date(doc.award_date)
      if (Number.isNaN(date.getTime())) return
      const year = date.getFullYear()
      const monthKey = `${year}-${String(date.getMonth() + 1).padStart(2, '0')}`

      monthlyData[monthKey] = (monthlyData[monthKey] || 0) + amount
    })

    // Format monthly data for chart
    const monthlyChartData = Object.entries(monthlyData)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, amount]) => ({
        month,
        amount,
        displayMonth: new Date(month + '-01').toLocaleDateString('en-US', { year: 'numeric', month: 'short' })
      }))

    const partners = new Map<string, number>()
    for (const row of results) {
      const name = filterType === 'organization' ? row.awardee_name : row.organization_name
      if (name) partners.set(name, (partners.get(name) || 0) + Number(row.contract_amount || 0))
    }
    const topPartners = Array.from(partners, ([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10)

    const averageCost = totalContractCount > 0 ? totalContractAmount / totalContractCount : 0

    return {
      uniqueCategories: uniqueCategories.size,
      averageCost,
      monthlyChartData,
      topPartners,
    }
  }, [results, filterType, filterValue, totalContractAmount, totalContractCount])

  const title = filterValue ? displayRecord(filterValue) : 'Procurement contracts'
  return (
    <div className="flex min-h-screen flex-col">
      <Helmet>
        <title>{title} · PhilGEPS · BetterGov.ph</title>
        <meta name="description" content={filterValue ? 'PhilGEPS contract awards for ' + filterValue : 'Search Philippine government contract awards, suppliers, organizations and deliveries.'} />
        <meta property="og:title" content={title + ' · PhilGEPS'} />
        <link rel="canonical" href={'https://transparency.bettergov.ph' + window.location.pathname} />
      </Helmet>
      <Navigation />
      <PageMasthead
        eyebrow={'PhilGEPS · ' + (directory?.label ?? 'Procurement')}
        title={title}
        description={directory ? <Link className="inline-flex items-center gap-2 underline underline-offset-4" to={directory.path}>Browse all {directory.label.toLowerCase()} <ArrowRight size={16} /></Link>
          : 'Find contract awards, compare suppliers, and see which agencies purchased goods and services.'}
      />
      <main className="page-width flex-1 py-6">
        <div className="mb-6 space-y-3 border border-ed-rule bg-ed-paper-2 p-4">
          <div className="flex flex-wrap items-center gap-3 sm:gap-5">
            <label className="relative min-w-0 grow max-md:w-full">
              <Search size={18} aria-hidden className="absolute top-1/2 left-3 -translate-y-1/2 text-gray-500" />
              <Input
                type="search" aria-label="Search contracts" placeholder="Search contracts or IDs"
                value={query} onChange={event => changeQuery(event.target.value)} className="pl-10 sm:text-sm"
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={strict} onChange={event => { setStrict(event.target.checked); setPage(1) }} />
              Exact phrase
            </label>
            <Button className="ml-auto" variant="outline" aria-expanded={showFilters} onClick={() => setShowFilters(!showFilters)}>
              <SlidersHorizontal size={16} aria-hidden /> {showFilters ? 'Hide filters' : 'Filters'}
            </Button>
          </div>
          {showFilters && (
            <div className="grid gap-3 md:grid-flow-col md:auto-cols-fr">
              {filters.map(({ field, label, update, values }) => (
                <Autocomplete key={field} field={field} label={label} selectedValues={values} onChange={next => { update(next); setPage(1) }} />
              ))}
            </div>
          )}
          {filters.some(item => item.values.length > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {filters.map(({ field, values, update }) => values.map(value => (
                <button key={field + value} className="flex max-w-full items-center gap-2 border border-ed-rule-strong bg-white px-2 py-1.5 text-left text-xs text-ed-navy"
                  aria-label={'Remove ' + value} onClick={() => { update(values.filter(item => item !== value)); setPage(1) }}>
                  <span className="truncate">{value}</span><X size={14} className="shrink-0" />
                </button>
              )))}
              <button onClick={clearSearch} className="px-2 text-sm font-medium text-ed-navy hover:underline">Clear all</button>
            </div>
          )}
        </div>

        {!active && (
          <section className="mb-8">
            <h2 className="mb-4 text-2xl font-bold">Browse directories</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Object.values(directories).map(({ label, path, icon: Icon }) => (
                <Link to={path} key={path} className="flex items-center gap-3 border border-ed-rule p-5 text-base font-semibold hover:border-ed-navy hover:bg-ed-paper-2">
                  <Icon size={20} className="text-ed-navy" /> {label} <ArrowRight className="ml-auto text-ed-navy" size={17} />
                </Link>
              ))}
            </div>
          </section>
        )}

        {showOverall && overall && (
          <p className="mb-4 text-sm leading-relaxed text-ed-ink-2">
            The directory lists <strong>{overall.count.toLocaleString('en-PH')} awards</strong> worth <strong>{formatCurrency(overall.total)}</strong>.
            Figures below cover the records returned by this search.
          </p>
        )}
        {loading && <p role="status" className="flex items-center justify-center gap-2 py-12 text-sm"><Loader2 size={18} className="animate-spin text-ed-navy" /> Searching contracts…</p>}
        {active && !loading && !results.length && (
          <div role="status" className="pb-10 pt-5">
            <h2 className="mb-2 text-xl font-bold">{failed ? 'Could not load contract awards' : 'No contracts found'}</h2>
            <p className="mb-4 text-sm">{failed ? 'Check your connection or try a different search.' : 'Try a different keyword or remove a filter.'}</p>
            {filterValue && !query ? <Link className="btn btn-outline h-10 px-4" to="/procurement">Search all contracts</Link>
              : <Button variant="outline" onClick={clearSearch}>Clear search</Button>}
          </div>
        )}
        {detailedStats && results.length > 0 && (
          <div className="mb-6 space-y-4">
            <h2 className="sr-only">Award summary</h2>
            <Summary items={[
              { label: 'Business categories', value: detailedStats.uniqueCategories },
              { label: 'Total value', value: formatCurrency(totalContractAmount) },
              { label: 'Average contract', value: formatCurrency(detailedStats.averageCost) },
              { label: 'Contract awards', value: totalContractCount.toLocaleString('en-PH') },
            ]} />
            {/* Charts Section */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 empty:hidden">
              {/* Monthly Cost Trend */}
              {filterType !== 'category' && filterType !== 'location' && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Contract value by month</CardTitle>
                    <CardDescription className="text-xs">Contract amounts over time</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <LineChart data={detailedStats.monthlyChartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis
                          dataKey="displayMonth"
                          tick={{ fontSize: 10 }}
                          angle={-45}
                          textAnchor="end"
                          height={60}
                        />
                        <YAxis
                          tick={{ fontSize: 10 }}
                          tickFormatter={(value) => `₱${(value / 1000000).toFixed(1)}M`}
                        />
                        <Tooltip
                          formatter={(value: number) => formatCurrency(value)}
                          contentStyle={{ fontSize: '12px' }}
                        />
                        <Line
                          type="monotone"
                          dataKey="amount"
                          stroke="#0b4fd9"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              )}

              {/* Top Partners */}
              {detailedStats.topPartners.length > 0 && filterType !== 'category' && filterType !== 'location' && (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">
                      Top {filterType === 'organization' ? 'awardees' : 'organizations'}
                    </CardTitle>
                    <CardDescription className="text-xs">By total contract value</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart
                        data={detailedStats.topPartners}
                        layout="vertical"
                        margin={{ left: 10, right: 10 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis
                          type="number"
                          tick={{ fontSize: 10 }}
                          tickFormatter={(value) => `₱${(value / 1000000).toFixed(1)}M`}
                        />
                        <YAxis
                          type="category"
                          dataKey="name"
                          tick={{ fontSize: 10 }}
                          tickFormatter={(name: string) => name.length > 16 ? name.slice(0, 15) + '…' : name}
                          width={120}
                        />
                        <Tooltip
                          formatter={(value: number) => formatCurrency(value)}
                          contentStyle={{ fontSize: '12px' }}
                        />
                        <Bar dataKey="amount" fill="#0b4fd9" />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        )}
        {results.length > 0 && (
          <section id="contract-results">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold">{results.length.toLocaleString('en-PH')} contract awards</h2>
                <p className="mt-1 text-sm text-ed-ink-2">{formatCurrency(totalContractAmount)} across {new Set(results.map(row => row.organization_name)).size.toLocaleString('en-PH')} organizations</p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={removeDuplicates} onChange={event => { setRemoveDuplicates(event.target.checked); setPage(1) }} />
                  Remove duplicate contracts
                </label>
                <label className="flex items-center gap-2">
                  Rows
                  <select value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1) }} className="h-10 border border-ed-rule-strong bg-white px-2">
                    {[10, 20, 50, 100].map(size => <option key={size}>{size}</option>)}
                  </select>
                </label>
                <Button onClick={() => downloadCSV(sorted)}><Download size={16} aria-hidden /> Download CSV</Button>
              </div>
            </div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm md:hidden">
              <label className="flex items-center gap-2">Sort by
                <select
                  className="h-10 border border-ed-rule-strong px-2"
                  value={sort?.field ?? ''}
                  onChange={event => {
                    const field = event.target.value as SortField
                    setSort(field ? { field, descending: false } : undefined)
                    setPage(1)
                  }}
                >
                  <option value="">Relevance</option>
                  {columns.map(([field, label]) => <option key={field} value={field}>{label}</option>)}
                </select>
              </label>
              <Button variant="outline" aria-label="Reverse sort direction" disabled={!sort} onClick={() => {
                if (sort) setSort({ ...sort, descending: !sort.descending })
                setPage(1)
              }}>
                <ArrowUpDown size={16} aria-hidden />
                {sort?.descending ? 'Desc' : 'Asc'}
              </Button>
            </div>
            <div className="contract-table border border-ed-rule md:overflow-auto" tabIndex={0} role="region" aria-label="Contract awards">
              <table className="w-full text-left text-[13px] md:min-w-[1280px]">
                <thead>
                  <tr>{columns.map(([field, label]) => (
                    <th key={field} scope="col" aria-sort={sort?.field !== field ? 'none' : sort.descending ? 'descending' : 'ascending'}>
                      <button
                        className="flex w-full items-center gap-2 px-3 py-3 font-medium tracking-wider whitespace-nowrap uppercase hover:bg-ed-navy-tint"
                        onClick={() => { setSort({ field, descending: sort?.field === field && !sort.descending }); setPage(1) }}
                      >
                        {label} {sort?.field === field ? (sort.descending ? '↓' : '↑') : <ArrowUpDown size={12} aria-hidden />}
                      </button>
                    </th>
                  ))}</tr>
                </thead>
                <tbody className="divide-y divide-ed-rule">
                  {rows.map(row => (
                    <tr key={row.id} className="align-top hover:bg-ed-paper-2">
                      <td data-label={columns[0][1]} className="min-w-64 p-3 font-medium wrap-anywhere">{displayRecord(row.award_title || row.notice_title || '—')}</td>
                      <td data-label={columns[1][1]} className="p-3 text-right font-semibold whitespace-nowrap">{formatCurrency(row.contract_amount)}</td>
                      <td data-label={columns[2][1]} className="min-w-44 p-3 wrap-anywhere">{row.awardee_name && <Link className="text-ed-navy hover:underline" to={'/awardees/' + encodeURIComponent(row.awardee_name)}>{displayRecord(row.awardee_name)}</Link>}</td>
                      <td data-label={columns[3][1]} className="min-w-44 p-3 wrap-anywhere">{row.organization_name && <Link className="text-ed-navy hover:underline" to={'/organizations/' + encodeURIComponent(row.organization_name)}>{displayRecord(row.organization_name)}</Link>}</td>
                      <td data-label={columns[4][1]} className="p-3 whitespace-nowrap">{row.award_date && !isNaN(Date.parse(row.award_date)) ? dateFormat.format(new Date(row.award_date)) : '—'}</td>
                      <td data-label={columns[5][1]} className="min-w-40 p-3">{row.business_category && <Link className="text-ed-navy hover:underline" to={'/categories/' + encodeURIComponent(row.business_category)}>{displayRecord(row.business_category)}</Link>}</td>
                      <td data-label={columns[6][1]} className="p-3 font-mono">{row.reference_id || '—'}</td>
                      <td data-label={columns[7][1]} className="max-w-40 p-3 wrap-anywhere">{row.contract_no || '—'}</td>
                      <td data-label={columns[8][1]} className="p-3"><span className="inline-block bg-ed-paper-2 px-2 py-1 text-xs">{row.award_status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pages={pages} onChange={changePage} />
          </section>
        )}
        <div className="mt-6"><SearchGuide /></div>
        <p className="my-5 flex items-start gap-2 text-xs leading-relaxed text-ed-ink-2">
          <Info size={15} aria-hidden className="mt-0.5 shrink-0 text-ed-navy" />
          PhilGEPS records may contain errors and duplicates. Search results can be limited to the first 1,000 matches. Narrow your search to see more specific records.
        </p>
      </main>
      <Footer />
    </div>
  )
}
