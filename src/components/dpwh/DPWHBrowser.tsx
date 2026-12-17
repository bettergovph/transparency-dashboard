import React, { useState, useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useProjectParams } from './useProjectParams'
import { Helmet } from '@dr.pogodin/react-helmet'
import { Search, SlidersHorizontal, ChevronRight, X, Download, BarChart3, Table, MapPin, Users, Loader2, ChevronDown, ArrowUpDown, Info, Map as MapIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import Navigation from '../Navigation'
import Footer from '../Footer'
import PageMasthead from '@/components/PageMasthead'
import { dpwhIndex } from '@/lib/meilisearch'
import type { DPWHProject, DPWHCategoryAggregate, DPWHRegionAggregate, DPWHProvinceAggregate } from '@/types/dpwh'
import MapView from './DPWHMapView'
import DPWHVisualizationsTab from './DPWHVisualizationsTab'
import Pagination from '../Pagination'
import { formatNumber, formatCurrency, loadAggregate, statusColors } from './dpwhData'

interface DPWHBrowserProps {
  filterType?: 'category' | 'region' | 'province' | 'contractor'
  filterValue?: string
  embedded?: boolean
}

const views = [
  { id: 'results', label: 'Results', icon: Table },
  { id: 'visualizations', label: 'Charts', icon: BarChart3 },
  { id: 'map', label: 'Map', icon: MapIcon },
  { id: 'contractors', label: 'Contractors', icon: Users },
  { id: 'regions', label: 'Regions', icon: MapPin },
] as const

const columns = [
  ['contractId', 'Contract ID'], ['description', 'Description'], ['category', 'Category'],
  ['contractor', 'Contractor'], ['province', 'Province'], ['budget', 'Budget'],
  ['amountPaid', 'Amount paid'], ['year', 'Year'], ['progress', 'Progress'],
  ['status', 'Status'], ['startDate', 'Start date'], ['completionDate', 'Completion date'],
] as const

type SortField = typeof columns[number][0]

function fieldValue(project: DPWHProject, key: SortField) {
  if (key === 'province') return project.location?.province
  if (key === 'year') return project.infraYear
  return project[key]
}

const searchLimit = 10000
const textSort = new Intl.Collator('en-PH', { numeric: true, sensitivity: 'base' })

const DPWHBrowser: React.FC<DPWHBrowserProps> = ({ filterType, filterValue, embedded = false }) => {
  const [params, setParams] = useProjectParams()
  const [results, setResults] = useState<DPWHProject[]>([])
  const [completedSearch, setCompletedSearch] = useState<{ query: string; filter?: string; failed: boolean }>()
  const [showFilters, setShowFilters] = useState(() => window.matchMedia('(min-width: 1024px)').matches)
  const [resultsPerPage, setResultsPerPage] = useState(20)
  const [currentPage, setCurrentPage] = useState(1)
  const [tableSortField, setTableSortField] = useState<SortField | null>(null)
  const [tableSortDirection, setTableSortDirection] = useState<'asc' | 'desc'>('asc')
  const [expandedRegions, setExpandedRegions] = useState<Set<string>>(new Set())
  const resultsRef = useRef<HTMLDivElement>(null)
  const [regions, setRegions] = useState<DPWHRegionAggregate[]>([])
  const [provinces, setProvinces] = useState<DPWHProvinceAggregate[]>([])
  const [availableCategories, setAvailableCategories] = useState<string[]>([])

  useEffect(() => {
    Promise.all([
      loadAggregate<DPWHRegionAggregate>('regions'),
      loadAggregate<DPWHProvinceAggregate>('provinces'),
      loadAggregate<DPWHCategoryAggregate>('categories'),
    ]).then(([regions, provinces, categories]) => {
      setRegions(regions.data)
      setProvinces(provinces.data)
      setAvailableCategories(categories.data.slice(0, 20).map(c => c.category))
    }).catch(error => console.error('Error loading DPWH filters:', error))
  }, [])

  // Derive the search directly from the URL, including searches started on the home page.
  const query = params.get('q') ?? ''
  const activeTab = views.find(view => view.id === params.get('view'))?.id ?? 'results'
  const readList = (key: string) => params.get(key)?.split(',').filter(Boolean) ?? []
  const selectedRegions = filterType === 'region' && filterValue && !params.has('regions')
    ? [filterValue] : readList('regions')
  const selectedProvinces = filterType === 'province' && filterValue && !params.has('provinces')
    ? [filterValue] : readList('provinces')
  // Preserve old comma-separated links. Category names containing commas need one parameter per value.
  const selectedCategories = params.has('category') ? params.getAll('category')
    : filterType === 'category' && filterValue && !params.has('categories') ? [filterValue] : readList('categories')
  const selectedYears = readList('years')
  const selectedStatuses = readList('statuses')
  const filteredProvinces = selectedRegions.length > 0
    ? provinces.filter(p => selectedRegions.includes(p.region))
    : provinces

  const groups = [
    { key: 'years', label: 'Year', field: 'infraYear', choices: Array.from({ length: 11 }, (_, i) => String(2026 - i)), selected: selectedYears },
    { key: 'regions', label: 'Region', field: 'location.region', choices: regions.map(r => r.region), selected: selectedRegions },
    { key: 'provinces', label: 'Province', field: 'location.province', choices: filteredProvinces.map(p => p.province), selected: selectedProvinces },
    { key: 'categories', label: 'Category', field: 'category', choices: availableCategories, selected: selectedCategories },
    { key: 'statuses', label: 'Status', field: 'status', choices: Object.keys(statusColors), selected: selectedStatuses },
  ]
  const selectedCount = groups.reduce((sum, group) => sum + group.selected.length, 0)
  const changeFilter = (key: string, values: string[]) => {
    const next = new URLSearchParams(params)
    if (key === 'categories') next.delete('category')
    if (key === 'categories' && values.some(value => value.includes(','))) {
      next.delete('categories')
      values.forEach(value => next.append('category', value))
    } else if (values.length || key === `${filterType}s` || (key === 'categories' && filterType === 'category')) {
      next.set(key, values.join(','))
    } else {
      next.delete(key)
    }
    if (key === 'regions' && selectedRegions.some(region => !values.includes(region))) {
      const remaining = selectedProvinces.filter(name => provinces.some(p => p.province === name && values.includes(p.region)))
      if (remaining.length) next.set('provinces', remaining.join(','))
      else next.delete('provinces')
    }
    setParams(next)
    setCurrentPage(1)
  }
  const updateQuery = (key: 'q' | 'view', value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next)
    if (key === 'q') setCurrentPage(1)
  }

  const filters = groups.filter(group => group.selected.length).map(({ field, selected }) =>
    '(' + selected.map(value => `${field} = ${field === 'infraYear' ? Number(value) : JSON.stringify(value)}`).join(' OR ') + ')'
  )
  if (filterType === 'contractor' && filterValue) filters.push(`contractor = ${JSON.stringify(filterValue)}`)
  const filter = filters.join(' AND ') || undefined
  const loading = completedSearch?.query !== query || completedSearch?.filter !== filter
  const scope = filterType === 'category' ? selectedCategories
    : filterType === 'region' ? selectedRegions
    : filterType === 'province' ? selectedProvinces : [filterValue]
  const title = filterValue && scope.length === 1 && scope[0] === filterValue ? filterValue : 'DPWH infrastructure projects'

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(async () => {
      try {
        const response = await dpwhIndex.search<DPWHProject>(query, { filter, limit: searchLimit }, { signal })
        if (!signal.aborted) {
          setResults(response.hits)
          setCompletedSearch({ query, filter, failed: false })
        }
      } catch {
        if (!signal.aborted) {
          setCompletedSearch({ query, filter, failed: true })
          setResults([])
        }
      }
    }, 350)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [query, filter])

  const formatDate = (dateString?: string) => {
    if (!dateString) return 'N/A'
    try {
      return new Date(dateString).toLocaleDateString('en-PH', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      })
    } catch {
      return 'N/A'
    }
  }

  // Pagination calculations
  const totalPages = Math.ceil(results.length / resultsPerPage)
  const startIndex = (currentPage - 1) * resultsPerPage
  const endIndex = startIndex + resultsPerPage

  const sortedResults = useMemo(() => {
    if (!tableSortField) return results
    const direction = tableSortDirection === 'asc' ? 1 : -1
    return [...results].sort((a, b) => {
      const first = fieldValue(a, tableSortField)
      const second = fieldValue(b, tableSortField)
      if (typeof first === 'number' && typeof second === 'number') return direction * (first - second)
      return direction * textSort.compare(String(first ?? ''), String(second ?? ''))
    })
  }, [results, tableSortField, tableSortDirection])

  const paginatedResults = sortedResults.slice(startIndex, endIndex)

  // Download functions
  const downloadJSON = () => {
    const data = sortedResults.map(p => ({
      contractId: p.contractId,
      description: p.description,
      category: p.category,
      contractor: p.contractor,
      region: p.location?.region,
      province: p.location?.province,
      budget: p.budget,
      amountPaid: p.amountPaid,
      year: p.infraYear,
      progress: p.progress,
      status: p.status,
      startDate: p.startDate,
      completionDate: p.completionDate
    }))
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `dpwh-projects-${new Date().toISOString().split('T')[0]}.json`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const downloadCSV = () => {
    const headers = ['Contract ID', 'Description', 'Category', 'Contractor', 'Region', 'Province', 'Budget', 'Amount Paid', 'Year', 'Progress', 'Status', 'Start Date', 'Completion Date']
    const rows = sortedResults.map(p => [
      p.contractId,
      `"${(p.description || '').replace(/"/g, '""')}"`,
      `"${(p.category || '').replace(/"/g, '""')}"`,
      `"${(p.contractor || '').replace(/"/g, '""')}"`,
      `"${(p.location?.region || '').replace(/"/g, '""')}"`,
      `"${(p.location?.province || '').replace(/"/g, '""')}"`,
      p.budget,
      p.amountPaid,
      p.infraYear,
      p.progress,
      p.status,
      p.startDate || '',
      p.completionDate || ''
    ])
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `dpwh-projects-${new Date().toISOString().split('T')[0]}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const totalBudget = results.reduce((sum, doc) => sum + (doc.budget || 0), 0)
  const avgProgress = results.length > 0
    ? results.reduce((sum, doc) => sum + (doc.progress || 0), 0) / results.length
    : 0

  // Compute aggregates from search results for visualizations
  const aggregates = useMemo(() => {
    if (results.length === 0) return null

    // Top Regions
    const regionMap = new Map<string, { count: number; budget: number }>()
    results.forEach(p => {
      const region = p.location?.region || 'Unknown'
      const existing = regionMap.get(region) || { count: 0, budget: 0 }
      regionMap.set(region, {
        count: existing.count + 1,
        budget: existing.budget + (p.budget || 0)
      })
    })
    const topRegions = Array.from(regionMap.entries())
      .map(([region, data]) => ({ region, ...data }))
      .sort((a, b) => b.budget - a.budget)
      .slice(0, 10)

    // Top Contractors (for visualizations - top 10)
    const contractorMap = new Map<string, { count: number; budget: number }>()
    results.forEach(p => {
      const contractor = p.contractor || 'Unknown'
      const existing = contractorMap.get(contractor) || { count: 0, budget: 0 }
      contractorMap.set(contractor, {
        count: existing.count + 1,
        budget: existing.budget + (p.budget || 0)
      })
    })
    const allContractors = Array.from(contractorMap.entries())
      .map(([contractor, data]) => ({ contractor, ...data }))
      .sort((a, b) => b.budget - a.budget)
    const topContractors = allContractors.slice(0, 10)

    // Top Categories
    const categoryMap = new Map<string, { count: number; budget: number }>()
    results.forEach(p => {
      const category = p.category || 'Unknown'
      const existing = categoryMap.get(category) || { count: 0, budget: 0 }
      categoryMap.set(category, {
        count: existing.count + 1,
        budget: existing.budget + (p.budget || 0)
      })
    })
    const topCategories = Array.from(categoryMap.entries())
      .map(([category, data]) => ({ category, ...data }))
      .sort((a, b) => b.budget - a.budget)
      .slice(0, 10)

    // Status Distribution
    const statusMap = new Map<string, { count: number; budget: number }>()
    results.forEach(p => {
      const status = p.status || 'Unknown'
      const existing = statusMap.get(status) || { count: 0, budget: 0 }
      statusMap.set(status, {
        count: existing.count + 1,
        budget: existing.budget + (p.budget || 0)
      })
    })
    const statusDistribution = Array.from(statusMap.entries())
      .map(([status, data]) => ({ status, ...data }))
      .sort((a, b) => b.count - a.count)

    // Year Distribution
    const yearMap = new Map<string, { count: number; budget: number }>()
    results.forEach(p => {
      const year = String(p.infraYear || 'Unknown')
      const existing = yearMap.get(year) || { count: 0, budget: 0 }
      yearMap.set(year, {
        count: existing.count + 1,
        budget: existing.budget + (p.budget || 0)
      })
    })
    const yearDistribution = Array.from(yearMap.entries())
      .map(([year, data]) => ({ year, ...data }))
      .sort((a, b) => a.year.localeCompare(b.year))

    // Top Provinces
    const provinceMap = new Map<string, { count: number; budget: number }>()
    results.forEach(p => {
      const province = p.location?.province || 'Unknown'
      const existing = provinceMap.get(province) || { count: 0, budget: 0 }
      provinceMap.set(province, {
        count: existing.count + 1,
        budget: existing.budget + (p.budget || 0)
      })
    })
    const topProvinces = Array.from(provinceMap.entries())
      .map(([province, data]) => ({ province, ...data }))
      .sort((a, b) => b.budget - a.budget)
      .slice(0, 10)

    // Hierarchical Regions with Provinces (for Regions tab)
    const regionHierarchy = Array.from(regionMap.entries())
      .map(([region, regionData]) => {
        // Get all provinces for this region
        const provincesInRegion = results
          .filter(p => p.location?.region === region)
          .reduce((acc, p) => {
            const province = p.location?.province || 'Unknown'
            const existing = acc.get(province) || { count: 0, budget: 0 }
            acc.set(province, {
              count: existing.count + 1,
              budget: existing.budget + (p.budget || 0)
            })
            return acc
          }, new Map<string, { count: number; budget: number }>())

        const provinces = Array.from(provincesInRegion.entries())
          .map(([province, data]) => ({ province, ...data }))
          .sort((a, b) => b.budget - a.budget)

        return {
          region,
          ...regionData,
          provinces
        }
      })
      .sort((a, b) => b.budget - a.budget)

    return {
      topRegions,
      topContractors,
      allContractors,
      topCategories,
      statusDistribution,
      yearDistribution,
      topProvinces,
      regionHierarchy
    }
  }, [results])

  const handleTableSort = (field: SortField) => {
    setTableSortDirection(tableSortField === field && tableSortDirection === 'asc' ? 'desc' : 'asc')
    setTableSortField(field)
    setCurrentPage(1)
  }

  return (
    <div className={embedded ? '' : 'min-h-screen flex flex-col'}>
      {!embedded && (
        <>
          <Helmet>
            <title>{title} - Transparency Dashboard</title>
            <meta name="description" content="Search DPWH infrastructure projects. Find roads, bridges, flood control and building projects across the Philippines." />
            <meta name="keywords" content="DPWH, infrastructure, projects, roads, bridges, Philippines" />
          </Helmet>
          <Navigation />
          <PageMasthead
            eyebrow="Department of Public Works and Highways"
            title={title}
            meta={filterType ? `Projects by ${filterType}` : 'Project search'}
            description="Find projects by contract ID, description, contractor or location."
          />
        </>
      )}

      <div role={embedded ? undefined : 'main'} className={embedded ? '' : 'page-width flex-1 py-6'}>
        <section aria-label="Project search" className="mb-5 border border-ed-rule bg-ed-paper-2 p-3 sm:p-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative min-w-0 flex-1">
              {loading ? (
                <Loader2 className="absolute left-3 top-1/2 size-5 -translate-y-1/2 animate-spin text-ed-navy" />
              ) : (
                <Search className="absolute left-3 top-1/2 size-5 -translate-y-1/2 text-ed-ink-2" />
              )}
              <input
                type="search"
                aria-label="Search projects"
                placeholder="Search projects"
                value={query}
                onChange={event => updateQuery('q', event.target.value)}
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
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-[0.7fr_1.2fr_1.2fr_1.4fr_1fr]">
              {groups.map(({ key, label, choices, selected }) => {
                const all = choices.every(choice => selected.includes(choice))
                return (
                  <fieldset key={key} className="min-w-0">
                    <legend className="flex w-full items-center justify-between gap-1 pb-1">
                      <span className="eyebrow">{label}</span>
                      <button
                        onClick={() => changeFilter(key, all ? [] : choices)}
                        disabled={!choices.length}
                        aria-label={`${all ? 'Clear all' : 'Select all'} ${key}`}
                        className="min-h-6 text-xs font-medium text-ed-navy hover:underline"
                      >
                        {all ? 'Clear all' : 'Select all'}
                      </button>
                    </legend>
                    <div className="h-36 overflow-y-auto border border-ed-rule-strong bg-white">
                      {choices.map(choice => (
                        <label key={choice} title={choice} className="flex min-h-7 cursor-pointer items-center gap-2 px-2 py-1 text-[13px] leading-5 hover:bg-ed-paper-2">
                          <input
                            type="checkbox"
                            checked={selected.includes(choice)}
                            onChange={event => changeFilter(key, event.target.checked
                              ? [...selected, choice]
                              : selected.filter(item => item !== choice))}
                            className="size-3.5 shrink-0"
                          />
                          <span className="truncate">{choice}</span>
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )
              })}
            </div>
          )}

          {selectedCount > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {groups.map(({ key, selected }) => selected.map(value => (
                <button
                  key={`${key}:${value}`}
                  aria-label={`Remove ${value}`}
                  onClick={() => changeFilter(key, selected.filter(item => item !== value))}
                  className="inline-flex max-w-full items-center gap-2 border border-ed-rule-strong bg-white px-2 py-1 text-xs text-ed-navy-ink hover:border-ed-navy"
                >
                  <span className="truncate">{value}</span>
                  <X className="size-4 shrink-0" />
                </button>
              )))}
            </div>
          )}
        </section>

        <div ref={resultsRef} className="scroll-mt-32">
          {results.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border border-ed-rule bg-white">
                <div role="group" aria-label="Project view" className="flex min-w-0 overflow-x-auto max-sm:w-full max-sm:justify-between">
                  {views.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      aria-pressed={id === activeTab}
                      onClick={() => updateQuery('view', id === 'results' ? '' : id)}
                      className="flex min-h-12 items-center gap-2 border-b-2 border-transparent px-3 text-sm max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:px-1 max-sm:text-[11px] font-medium hover:bg-ed-paper-2 aria-pressed:border-ed-navy aria-pressed:bg-ed-navy-tint aria-pressed:text-ed-navy sm:px-4"
                    >
                      <Icon className="size-4 shrink-0" />
                      {label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2 px-3 pb-3 lg:py-1">
                  {activeTab === 'results' && (
                    <select
                      aria-label="Rows per page"
                      value={resultsPerPage}
                      onChange={event => {
                        setResultsPerPage(Number(event.target.value))
                        setCurrentPage(1)
                      }}
                      className="h-9 border border-ed-rule-strong bg-white px-2 text-sm"
                    >
                      {[10, 20, 50, 100].map(size => <option key={size} value={size}>{size} rows</option>)}
                    </select>
                  )}
                  <Button variant="outline" size="sm" onClick={downloadJSON} disabled={loading}>
                    <Download className="size-4" />JSON
                  </Button>
                  <Button variant="outline" size="sm" onClick={downloadCSV} disabled={loading}>
                    <Download className="size-4" />CSV
                  </Button>
                </div>
              </div>

              <div role="status" className="flex flex-wrap items-center gap-x-5 gap-y-2 py-4 text-[13px] text-ed-ink-2 empty:py-2">
                {loading ? <span>Updating projects…</span> : (
                  <>
                    {activeTab !== 'visualizations' && (
                      <>
                        <span><strong>{formatNumber(results.length)}</strong> {results.length === 1 ? 'project' : 'projects'}</span>
                        <span><strong>{formatCurrency(totalBudget)}</strong> budget</span>
                        <span><strong>{avgProgress.toFixed(1)}%</strong> average progress</span>
                      </>
                    )}
                    {results.length >= searchLimit && (
                      <span className="flex items-center gap-2 text-ed-navy-ink lg:not-first:ml-auto">
                        <Info className="size-4 shrink-0" />
                        Only the first 10,000 matches are included. Use filters to narrow your search.
                      </span>
                    )}
                  </>
                )}
              </div>
            </>
          )}

          {results.length > 0 && activeTab === 'results' && (
            <>
              <div className="overflow-x-auto border border-ed-rule" role="region" aria-label="Project results" tabIndex={0}>
                <table className="min-w-full text-[13px]">
                  <thead>
                    <tr>
                      {columns.map(([field, label]) => (
                        <th
                          key={field}
                          scope="col"
                          aria-sort={tableSortField === field ? (tableSortDirection === 'asc' ? 'ascending' : 'descending') : undefined}
                          className={`${['budget', 'amountPaid', 'year', 'progress'].includes(field) ? 'text-right' : 'text-left'} ${field === 'contractId' ? 'sticky left-0 z-10 bg-ed-paper-2' : ''}`}
                        >
                          <button
                            onClick={() => handleTableSort(field)}
                            className="inline-flex items-center gap-1 px-3 py-3 uppercase whitespace-nowrap hover:text-ed-navy"
                          >
                            {label}
                            {tableSortField === field ? (tableSortDirection === 'asc' ? '↑' : '↓') : <ArrowUpDown className="size-3" />}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {paginatedResults.map((project) => (
                      <tr key={project.contractId} className="hover:bg-gray-50 transition-colors">
                        <td className="sticky left-0 border-r border-ed-rule bg-white px-3 py-3 font-mono whitespace-nowrap text-ed-navy">
                          <Link
                            to={`/dpwh/projects/${project.contractId}`}
                            className="hover:underline"
                          >
                            {project.contractId}
                          </Link>
                        </td>
                        <td className="px-3 py-2 text-gray-900 max-w-xs">
                          <Link
                            to={`/dpwh/projects/${project.contractId}`}
                            className="line-clamp-2 w-48 hover:underline lg:w-72"
                            title={project.description}
                          >
                            {project.description}
                          </Link>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-gray-700">
                          <Link
                            title={project.category}
                            to={`/dpwh/categories/${encodeURIComponent(project.category)}`}
                            className="block truncate max-w-48 text-blue-600 hover:text-blue-800 hover:underline"
                          >
                            {project.category}
                          </Link>
                        </td>
                        <td className="px-3 py-2 text-gray-900 max-w-xs">
                          <div className="truncate" title={project.contractor}>
                            <Link
                              to={`/dpwh/contractors/${encodeURIComponent(project.contractor)}`}
                              className="block truncate max-w-48 text-blue-600 hover:text-blue-800 hover:underline"
                            >
                              {project.contractor}
                            </Link>
                          </div>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-gray-700">
                          <Link
                            to={`/dpwh/provinces/${encodeURIComponent(project.location?.province || '')}`}
                            className="block truncate max-w-48 text-blue-600 hover:text-blue-800 hover:underline"
                          >
                            {project.location?.province}
                          </Link>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-right font-semibold text-gray-900">
                          {formatCurrency(project.budget)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-right text-gray-600">
                          {formatCurrency(project.amountPaid)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-center text-gray-700">
                          {project.infraYear}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-right text-gray-600">
                          {project.progress.toFixed(1)}%
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-xs">
                          <span className={`inline-flex px-2 py-0.5 text-xs font-medium ${project.status === 'Completed' ? 'bg-green-100 text-green-800' :
                            project.status === 'On-Going' ? 'bg-ed-navy-tint text-blue-800' :
                              project.status === 'For Procurement' ? 'bg-yellow-100 text-yellow-800' :
                                'bg-gray-100 text-gray-800'
                            }`}>
                            {project.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-gray-600">
                          {formatDate(project.startDate)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-gray-600">
                          {formatDate(project.completionDate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={currentPage} pages={totalPages} onChange={page => {
                setCurrentPage(page)
                resultsRef.current?.scrollIntoView()
              }} />
            </>
          )}

          {results.length === 0 && (
            <div className="border border-ed-rule p-8 text-center" role="status">
              {loading ? 'Searching projects…' : completedSearch?.failed ? (
                <>
                  <h2 className="text-xl font-semibold">Project search is unavailable</h2>
                  <Link className="mt-2 inline-block text-ed-navy underline" to="/dpwh/overview">
                    View the infrastructure overview
                  </Link>
                </>
              ) : (
                <>
                  <h2 className="text-xl font-semibold">No projects found</h2>
                  <p className="mt-2 text-sm text-ed-ink-2">Try a different search term or remove a filter.</p>
                </>
              )}
            </div>
          )}

          {/* Visualizations Tab */}
          {!loading && results.length > 0 && activeTab === 'visualizations' && aggregates && (
            <DPWHVisualizationsTab
              results={results}
              aggregates={aggregates}
              totalBudget={totalBudget}
              avgProgress={avgProgress}
            />
          )}

          {/* Map Tab */}
          {!loading && results.length > 0 && activeTab === 'map' && (
            <div className="border border-ed-rule bg-white">
              <MapView projects={results} />
            </div>
          )}

          {/* Contractors Tab */}
          {!loading && results.length > 0 && activeTab === 'contractors' && aggregates && (
            <div className="border border-ed-rule bg-white">
              <div className="p-4">
                <div className="flex flex-wrap gap-3 items-center justify-between mb-4">
                  <h2 className="text-xl font-bold text-gray-900">All Contractors</h2>
                  <p className="text-sm text-gray-600">
                    {aggregates.allContractors.length} unique contractors
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 text-xs">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          #
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Contractor Name
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Projects
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Total Budget
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Avg Budget/Project
                        </th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Market Share
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {aggregates.allContractors.map((contractor, index) => {
                        const avgBudget = contractor.budget / contractor.count
                        const marketShare = totalBudget ? (contractor.budget / totalBudget) * 100 : 0

                        return (
                          <tr key={contractor.contractor} className="hover:bg-gray-50 transition-colors">
                            <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">
                              {index + 1}
                            </td>
                            <td className="px-4 py-3 text-sm text-gray-900">
                              <Link
                                to={`/dpwh/contractors/${encodeURIComponent(contractor.contractor)}`}
                                className="text-blue-600 hover:text-blue-800 hover:underline font-medium"
                              >
                                {contractor.contractor}
                              </Link>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-right text-sm text-gray-700">
                              {formatNumber(contractor.count)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-semibold text-gray-900">
                              {formatCurrency(contractor.budget)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-right text-sm text-gray-600">
                              {formatCurrency(avgBudget)}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap text-center text-sm">
                              <div className="flex items-center justify-center gap-2">
                                <div className="w-20 bg-gray-200 rounded-full h-2">
                                  <div
                                    className="bg-blue-600 h-2 rounded-full"
                                    style={{ width: `${Math.min(marketShare, 100)}%` }}
                                  />
                                </div>
                                <span className="text-gray-700 font-medium">{marketShare.toFixed(2)}%</span>
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Regions Tab */}
          {!loading && results.length > 0 && activeTab === 'regions' && aggregates && (
            <div className="border border-ed-rule bg-white">
              <div className="p-4">
                <div className="flex flex-wrap gap-3 items-center justify-between mb-4">
                  <h2 className="text-xl font-bold text-gray-900">Regions & Provinces</h2>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setExpandedRegions(new Set(aggregates.regionHierarchy.map(r => r.region)))}
                      className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                    >
                      Expand All
                    </button>
                    <button
                      onClick={() => setExpandedRegions(new Set())}
                      className="text-xs text-blue-600 hover:text-blue-800 font-medium"
                    >
                      Collapse All
                    </button>
                    <p className="text-sm text-gray-600">
                      {aggregates.regionHierarchy.length} regions
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs">
                    <thead className="bg-gray-50 sticky top-0">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          #
                        </th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Region / Province
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Projects
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Total Budget
                        </th>
                        <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Share
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white">
                      {aggregates.regionHierarchy.map((region, regionIndex) => {
                        const isExpanded = expandedRegions.has(region.region)
                        const regionShare = totalBudget ? (region.budget / totalBudget) * 100 : 0

                        return (
                          <React.Fragment key={region.region}>
                            {/* Region Row */}
                            <tr className="border-b border-gray-200 bg-blue-50 hover:bg-blue-100 transition-colors">
                              <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500 font-medium">
                                {regionIndex + 1}
                              </td>
                              <td className="px-4 py-3 text-sm">
                                <button
                                  onClick={() => {
                                    const newExpanded = new Set(expandedRegions)
                                    if (isExpanded) {
                                      newExpanded.delete(region.region)
                                    } else {
                                      newExpanded.add(region.region)
                                    }
                                    setExpandedRegions(newExpanded)
                                  }}
                                  aria-expanded={isExpanded}
                                  className="flex items-center gap-2 w-full text-left font-bold text-gray-900 hover:text-blue-600 transition-colors"
                                >
                                  {isExpanded ? (
                                    <ChevronDown className="h-4 w-4 flex-shrink-0" />
                                  ) : (
                                    <ChevronRight className="h-4 w-4 flex-shrink-0" />
                                  )}
                                  <span>{region.region}</span>
                                  <span className="text-xs text-gray-500 font-normal">({region.provinces.length} provinces)</span>
                                </button>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-right text-sm text-gray-900 font-semibold">
                                {formatNumber(region.count)}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-right text-sm font-bold text-gray-900">
                                {formatCurrency(region.budget)}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-center text-sm">
                                <div className="flex items-center justify-center gap-2">
                                  <div className="w-20 bg-gray-200 rounded-full h-2">
                                    <div
                                      className="bg-blue-600 h-2 rounded-full"
                                      style={{ width: `${Math.min(regionShare, 100)}%` }}
                                    />
                                  </div>
                                  <span className="text-gray-700 font-medium">{regionShare.toFixed(2)}%</span>
                                </div>
                              </td>
                            </tr>

                            {/* Province Rows (only if expanded) */}
                            {isExpanded && region.provinces.map((province, provinceIndex) => {
                              const provinceShare = totalBudget ? (province.budget / totalBudget) * 100 : 0

                              return (
                                <tr key={`${region.region}-${province.province}`} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                                  <td className="px-4 py-2 whitespace-nowrap text-xs text-gray-400">
                                    {regionIndex + 1}.{provinceIndex + 1}
                                  </td>
                                  <td className="px-4 py-2 text-sm">
                                    <div className="flex items-center gap-2 pl-8">
                                      <Link
                                        to={`/dpwh/provinces/${encodeURIComponent(province.province)}`}
                                        className="text-blue-600 hover:text-blue-800 hover:underline"
                                      >
                                        {province.province}
                                      </Link>
                                    </div>
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-right text-sm text-gray-700">
                                    {formatNumber(province.count)}
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-right text-sm text-gray-900">
                                    {formatCurrency(province.budget)}
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-center text-sm">
                                    <div className="flex items-center justify-center gap-2">
                                      <div className="w-20 bg-gray-200 rounded-full h-2">
                                        <div
                                          className="bg-green-500 h-2 rounded-full"
                                          style={{ width: `${Math.min(provinceShare, 100)}%` }}
                                        />
                                      </div>
                                      <span className="text-gray-600">{provinceShare.toFixed(2)}%</span>
                                    </div>
                                  </td>
                                </tr>
                              )
                            })}
                          </React.Fragment>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {!embedded && <Footer />}
    </div>
  )
}

export default DPWHBrowser
