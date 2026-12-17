import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Helmet } from '@dr.pogodin/react-helmet'
import { Search, Filter, Download, ChevronDown, ChevronUp, ArrowRight } from 'lucide-react'
import Navigation from '../Navigation'
import Footer from '../Footer'
import BudgetHeader from './BudgetHeader'
import Pagination from '../Pagination'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { formatGAAAmount } from '@/lib/formatGAAAmount'
import { searchBudgetDocuments, type BudgetSearchResult } from '@/lib/meilisearch'
import { toSlug } from '@/lib/utils'

const availableYears = [2026, 2025, 2024, 2023, 2022, 2021, 2020]
const itemsPerPage = 50

const SearchPage = () => {
  const [params, setParams] = useSearchParams()
  const searchQuery = params.get('q') || ''
  const requestedYear = Number(params.get('year'))
  const selectedYear = availableYears.includes(requestedYear) ? requestedYear : availableYears[0]
  const [currentPage, setCurrentPage] = useState(1)
  const [showFilters, setShowFilters] = useState(false)
  const [departmentFilter, setDepartmentFilter] = useState('')
  const [agencyFilter, setAgencyFilter] = useState('')
  const [minAmount, setMinAmount] = useState('')
  const [maxAmount, setMaxAmount] = useState('')
  const [response, setResponse] = useState<{ key: string, data?: BudgetSearchResult }>()

  const updateQuery = (q: string, year: number) => {
    setCurrentPage(1)
    setParams({ year: String(year), ...(q && { q }) }, { replace: true })
  }

  const query = searchQuery.trim()
  const filter = [
    `year = ${selectedYear}`,
    departmentFilter && `uacs_dpt_dsc = ${JSON.stringify(departmentFilter)}`,
    agencyFilter && `uacs_agy_dsc = ${JSON.stringify(agencyFilter)}`,
    minAmount && `amt >= ${Number(minAmount)}`,
    maxAmount && `amt <= ${Number(maxAmount)}`,
  ].filter(Boolean).join(' AND ')
  const key = JSON.stringify([query, filter, currentPage])

  useEffect(() => {
    if (!query) return
    let cancelled = false
    const timeout = setTimeout(async () => {
      try {
        const data = await searchBudgetDocuments({
          query, filter, limit: itemsPerPage, offset: (currentPage - 1) * itemsPerPage, sort: ['amt:desc']
        })
        if (!cancelled) setResponse({ key, data })
      } catch {
        if (!cancelled) setResponse({ key })
      }
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timeout)
    }
  }, [query, filter, currentPage, key])

  const loading = query && response?.key !== key
  const failed = query && !loading && !response?.data
  const results = !loading && query ? response?.data?.hits || [] : []
  const totalHits = response?.data?.estimatedTotalHits || 0
  const searchTime = response?.data?.processingTimeMs || 0

  const clearFilters = () => {
    setDepartmentFilter('')
    setAgencyFilter('')
    setMinAmount('')
    setMaxAmount('')
    setCurrentPage(1)
  }

  const downloadCSV = () => {
    const csvContent = [
      'Year,ID,Department,Agency,Description,Amount,Operating Unit,Fund Sub-Category,Expense,Object',
      ...results.map(doc =>
        `${doc.year},"${doc.id}","${doc.uacs_dpt_dsc}","${doc.uacs_agy_dsc}","${doc.dsc}",${doc.amt},"${doc.uacs_oper_dsc}","${doc.uacs_fundsubcat_dsc}","${doc.uacs_exp_dsc}","${doc.uacs_sobj_dsc || doc.uacs_obj_dsc}"`
      )
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    link.setAttribute('href', url)
    link.setAttribute('download', `GAA_Search_Results_${selectedYear}.csv`)
    link.style.visibility = 'hidden'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const totalPages = Math.ceil(totalHits / itemsPerPage)
  const hasActiveFilters = departmentFilter || agencyFilter || minAmount || maxAmount

  return (
    <>
      <Helmet>
        <title>Search - GAA Budget Browser</title>
        <meta name="description" content="Search Philippine government budget allocations from the General Appropriations Act (GAA)." />
      </Helmet>

      <Navigation />

      <main>
        <BudgetHeader
          title="Search budget line items"
          subtitle="Find appropriations by description, department or agency, then narrow the results by amount."
          availableYears={availableYears}
          selectedYear={selectedYear}
          onYearChange={year => updateQuery(searchQuery, year)}
          searchQuery={searchQuery}
          onSearchChange={value => updateQuery(value, selectedYear)}
          searchPlaceholder="Search budget line items"
        />

        <div className="page-width py-6">
          <div className="mb-4 space-y-3">
            {/* Filter Toggle */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowFilters(!showFilters)}
                aria-expanded={showFilters}
                className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-700"
              >
                <Filter className="h-4 w-4" />
                {showFilters ? 'Hide filters' : 'Show filters'}
                {showFilters ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                {hasActiveFilters && (
                  <span className="bg-blue-100 text-blue-700 px-2 py-0.5 text-xs">
                    Active
                  </span>
                )}
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-sm text-gray-600 hover:text-gray-900"
                >
                  Clear filters
                </button>
              )}
            </div>

            {/* Advanced Filters */}
            {showFilters && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-gray-50 rounded-lg">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="budget-department">
                    Department
                  </label>
                  <Input
                    id="budget-department"
                    type="text"
                    placeholder="Filter by department..."
                    value={departmentFilter}
                    onChange={event => {
                      setDepartmentFilter(event.target.value)
                      setCurrentPage(1)
                    }}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="budget-agency">
                    Agency
                  </label>
                  <Input
                    id="budget-agency"
                    type="text"
                    placeholder="Filter by agency..."
                    value={agencyFilter}
                    onChange={event => {
                      setAgencyFilter(event.target.value)
                      setCurrentPage(1)
                    }}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="budget-min-amount">
                    Minimum amount (₱ thousands)
                  </label>
                  <Input
                    id="budget-min-amount"
                    type="number"
                    placeholder="e.g., 1000"
                    value={minAmount}
                    onChange={event => {
                      setMinAmount(event.target.value)
                      setCurrentPage(1)
                    }}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="budget-max-amount">
                    Maximum amount (₱ thousands)
                  </label>
                  <Input
                    id="budget-max-amount"
                    type="number"
                    placeholder="e.g., 1000000"
                    value={maxAmount}
                    onChange={event => {
                      setMaxAmount(event.target.value)
                      setCurrentPage(1)
                    }}
                  />
                </div>
              </div>
            )}
          </div>

          <section aria-label="Budget line items">
            {/* Results Summary */}
            {query && !failed && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3" role="status">
                <div className="text-sm text-gray-600">
                  {loading ? (
                    'Searching...'
                  ) : (
                    <>
                      Found <span className="font-semibold text-gray-900">{totalHits.toLocaleString()}</span> results
                      {searchTime > 0 && ` in ${searchTime}ms`}
                      {currentPage > 1 && ` (page ${currentPage} of ${totalPages})`}
                    </>
                  )}
                </div>

                {results.length > 0 && (
                  <button
                    onClick={downloadCSV}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-blue-600 hover:text-blue-700 bg-blue-50 px-4 py-2 rounded-lg transition-colors"
                  >
                    <Download className="h-4 w-4" />
                    Download CSV
                  </button>
                )}
              </div>
            )}

            {/* Results */}
            {failed ? (
              <div role="alert" className="border border-ed-rule border-l-4 border-l-ed-red bg-ed-paper-2 p-4 text-sm">
                We couldn’t load the budget results. Please try again later.
              </div>
            ) : loading ? (
              <Card>
                <CardContent className="p-12 text-center">
                  <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
                  <p className="text-gray-600">Searching budget allocations...</p>
                </CardContent>
              </Card>
            ) : results.length > 0 ? (
              <>
                {/* Desktop Table */}
                <div className="hidden md:block">
                  <Card>
                    <div className="overflow-x-auto">
                      <table className="w-full">
                        <thead className="bg-gray-50 border-b border-gray-200">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              ID
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Description
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Department
                            </th>
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Agency
                            </th>
                            <th className="px-4 py-3 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                              Amount
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {results.map((doc) => (
                            <tr key={doc.id} className="hover:bg-gray-50 transition-colors">
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span className="text-xs font-mono text-gray-500">{doc.id}</span>
                              </td>
                              <td className="px-4 py-3">
                                <div className="max-w-md">
                                  <p className="text-sm font-medium text-gray-900 line-clamp-2">
                                    {doc.dsc}
                                  </p>
                                  <div className="flex flex-wrap gap-2 mt-1">
                                    {(doc.uacs_sobj_dsc || doc.uacs_obj_dsc) && (
                                      <span className="text-xs bg-ed-paper-2 text-ed-ink-2 px-2 py-0.5 rounded">
                                        {doc.uacs_sobj_dsc || doc.uacs_obj_dsc}
                                      </span>
                                    )}
                                    {doc.uacs_exp_dsc && (
                                      <span className="text-xs bg-ed-paper-3 text-ed-ink-2 px-2 py-0.5 rounded">
                                        {doc.uacs_exp_dsc}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                {doc.uacs_dpt_dsc && (
                                  <Link
                                    to={`/budget/${selectedYear}/departments/${toSlug(doc.uacs_dpt_dsc)}`}
                                    state={{ departmentId: doc.uacs_dpt_dsc, departmentName: doc.uacs_dpt_dsc }}
                                    className="text-sm text-blue-600 hover:text-blue-800 hover:underline line-clamp-2 max-w-xs block"
                                  >
                                    {doc.uacs_dpt_dsc}
                                  </Link>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                {doc.uacs_agy_dsc && (
                                  <Link
                                    to={`/budget/${selectedYear}/departments/${toSlug(doc.uacs_dpt_dsc || '')}/agencies/${toSlug(doc.uacs_agy_dsc)}`}
                                    state={{
                                      agencyId: doc.uacs_agy_dsc,
                                      agencyName: doc.uacs_agy_dsc,
                                      departmentId: doc.uacs_dpt_dsc,
                                      departmentName: doc.uacs_dpt_dsc
                                    }}
                                    className="text-sm text-blue-600 hover:text-blue-800 hover:underline line-clamp-2 max-w-xs block"
                                  >
                                    {doc.uacs_agy_dsc}
                                  </Link>
                                )}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap text-right">
                                <span className="text-sm font-bold text-blue-600">
                                  {doc.amt != null && !isNaN(doc.amt) ? formatGAAAmount(doc.amt) : 'N/A'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                </div>

                {/* Mobile Cards */}
                <div className="md:hidden space-y-4">
                  {results.map((doc) => (
                    <Card key={doc.id} className="border-ed-rule">
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <h3 className="text-base font-bold text-gray-900 line-clamp-2 mb-2">
                              {doc.dsc}
                            </h3>
                            <p className="text-xs font-mono text-gray-500">ID: {doc.id}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-lg font-bold text-blue-600">
                              {doc.amt != null && !isNaN(doc.amt) ? formatGAAAmount(doc.amt) : 'N/A'}
                            </div>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="space-y-2">
                          <div>
                            <p className="text-xs text-gray-500">Department</p>
                            {doc.uacs_dpt_dsc ? (
                              <Link
                                to={`/budget/${selectedYear}/departments/${toSlug(doc.uacs_dpt_dsc)}`}
                                state={{ departmentId: doc.uacs_dpt_dsc, departmentName: doc.uacs_dpt_dsc }}
                                className="text-sm text-blue-600 hover:text-blue-800 hover:underline"
                              >
                                {doc.uacs_dpt_dsc}
                              </Link>
                            ) : (
                              <p className="text-sm text-gray-400">N/A</p>
                            )}
                          </div>
                          <div>
                            <p className="text-xs text-gray-500">Agency</p>
                            {doc.uacs_agy_dsc ? (
                              <Link
                                to={`/budget/${selectedYear}/departments/${toSlug(doc.uacs_dpt_dsc || '')}/agencies/${toSlug(doc.uacs_agy_dsc)}`}
                                state={{
                                  agencyId: doc.uacs_agy_dsc,
                                  agencyName: doc.uacs_agy_dsc,
                                  departmentId: doc.uacs_dpt_dsc,
                                  departmentName: doc.uacs_dpt_dsc
                                }}
                                className="text-sm text-blue-600 hover:text-blue-800 hover:underline"
                              >
                                {doc.uacs_agy_dsc}
                              </Link>
                            ) : (
                              <p className="text-sm text-gray-400">N/A</p>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {(doc.uacs_sobj_dsc || doc.uacs_obj_dsc) && (
                              <span className="wrap-anywhere text-xs bg-ed-paper-2 text-ed-ink-2 px-2 py-1">
                                {doc.uacs_sobj_dsc || doc.uacs_obj_dsc}
                              </span>
                            )}
                            {doc.uacs_exp_dsc && (
                              <span className="text-xs bg-ed-paper-3 text-ed-ink-2 px-2 py-1 rounded">
                                {doc.uacs_exp_dsc}
                              </span>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                <Pagination page={currentPage} pages={totalPages} onChange={setCurrentPage} />
              </>
            ) : query ? (
              <Card>
                <CardContent className="p-12 text-center">
                  <Search className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No results found</h3>
                  <p className="text-gray-600">
                    Try adjusting your search terms or filters
                  </p>
                </CardContent>
              </Card>
            ) : (
              <section className="border border-ed-rule" aria-labelledby="sample-queries">
                <h2 className="border-b border-ed-rule px-5 py-4 text-lg font-semibold" id="sample-queries">Try a search</h2>
                <div className="grid divide-y divide-ed-rule sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                  {['School buildings', 'Flood control', 'Hospitals'].map(term => (
                    <button
                      key={term}
                      className="flex items-center justify-between p-5 text-sm font-semibold text-ed-navy hover:bg-ed-paper-2"
                      onClick={() => updateQuery(term, selectedYear)}
                    >
                      {term} <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </section>
        </div>
      </main>

      <Footer />
    </>
  )
}

export default SearchPage
