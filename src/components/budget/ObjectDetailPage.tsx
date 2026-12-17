import { useState, useEffect } from 'react'
import { Link, useParams, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Helmet } from '@dr.pogodin/react-helmet'
import { Package, ChartBarStacked, Calendar } from 'lucide-react'
import Navigation from '../Navigation'
import Footer from '../Footer'
import BudgetHeader from './BudgetHeader'
import Pagination from '../Pagination'
import Summary from '@/components/Summary'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { searchBudgetDocuments, type BudgetSearchResult } from '@/lib/meilisearch'
import { formatGAAAmount } from '@/lib/formatGAAAmount'
import type { ObjectData } from './AllocationsPage'

interface AllocationDetail {
  allocation: ObjectData
  agencyName: string
}

const itemsPerPage = 50

async function loadLineItems(allocation: ObjectData, year: number, page: number) {
  const agencyFilter = [
    `year = ${year}`,
    `department = "${allocation.department_id}"`,
    `agency = "${allocation.agency_id.split('-')[1]}"`,
  ].join(' AND ')
  const offset = (page - 1) * itemsPerPage
  const result = await searchBudgetDocuments({
    query: '',
    filter: `${agencyFilter} AND uacs_sobj_cd = "${allocation.object_code}"`,
    limit: itemsPerPage,
    offset,
    sort: ['amt:desc']
  })
  if (result.estimatedTotalHits) return result

  // Some records store the code in uacs_obj_cd, which the index cannot filter.
  // Only display a local match when one bounded query covers the whole group.
  const count = allocation.years[year]?.count
  const limit = 100
  if (!count || count > limit) return result
  const group = await searchBudgetDocuments({ query: '', filter: agencyFilter, limit, sort: ['amt:desc'] })
  const matches = group.hits.filter(doc => doc.uacs_obj_cd === allocation.object_code)
  if (matches.length !== count) return result
  return { ...result, hits: matches.slice(offset, offset + itemsPerPage), estimatedTotalHits: matches.length }
}

const ObjectDetailPage = () => {
  const { deptSlug, agencySlug, objectSlug, year } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const objectId = params.get('id') || location.state?.objectId
  const selectedYear = Number(year)
  const [currentPage, setCurrentPage] = useState(1)
  const [detail, setDetail] = useState<AllocationDetail | null | undefined>(
    location.state?.allocation ? location.state : undefined
  )
  const [response, setResponse] = useState<{ key: string, data?: BudgetSearchResult }>()

  // Links opened in another tab have no router state. Names alone are ambiguous.
  useEffect(() => {
    if (detail !== undefined) return
    let cancelled = false
    const loadDetail = async () => {
      try {
        const [objects, agencies] = await Promise.all([
          fetch('/data/gaa/aggregates/objects.json').then(res => res.json()),
          fetch('/data/gaa/aggregates/agencies.json').then(res => res.json())
        ])
        const allocation = objects.data.find((obj: ObjectData) => obj.id === objectId)
        const agency = agencies.data.find((entry: { id: string }) => entry.id === allocation?.agency_id)
        if (!cancelled) setDetail(allocation && agency ? { allocation, agencyName: agency.description } : null)
      } catch {
        if (!cancelled) setDetail(null)
      }
    }
    loadDetail()
    return () => { cancelled = true }
  }, [detail, objectId])

  const allocation = detail?.allocation
  const key = `${allocation?.id}-${selectedYear}-${currentPage}`
  useEffect(() => {
    if (!allocation) return
    let cancelled = false
    loadLineItems(allocation, selectedYear, currentPage).then(data => {
      if (!cancelled) setResponse({ key, data })
    }).catch(() => {
      if (!cancelled) setResponse({ key })
    })
    return () => { cancelled = true }
  }, [allocation, currentPage, selectedYear, key])

  const total = allocation?.years[selectedYear]
  if (!detail || !allocation || !total) {
    return (
      <>
        <Navigation />
        <main className="page-width py-20 text-center" role="status">
          {detail === undefined ? 'Loading allocation…' : (
            <>
              <h1 className="mb-3 text-2xl font-bold">Allocation unavailable</h1>
              <Link to={`/budget/${selectedYear}/allocations`} className="text-ed-navy hover:underline">Browse budget allocations</Link>
            </>
          )}
        </main>
        <Footer />
      </>
    )
  }

  const { agencyName } = detail
  const objectName = allocation.description
  const availableYears = Object.keys(allocation.years).map(Number).sort((a, b) => b - a)
  const loading = response?.key !== key
  const items = response?.data?.hits || []
  const totalPages = Math.ceil((response?.data?.estimatedTotalHits || 0) / itemsPerPage)

  return (
    <>
      <Helmet>
        <title>{objectName || 'Object'} - GAA Budget Browser</title>
        <meta name="description" content={`Browse budget line items for ${objectName} under ${agencyName}`} />
      </Helmet>

      <Navigation />

      <main>
        <BudgetHeader
          title={objectName || 'Object Details'}
          subtitle={`Object ${allocation.object_code} · ${agencyName}`}
          linkToSearch
          availableYears={availableYears}
          selectedYear={selectedYear}
          onYearChange={(newYear) => {
            navigate(`/budget/${newYear}/departments/${deptSlug}/${agencySlug}/objects/${objectSlug}?id=${encodeURIComponent(allocation.id)}`, { state: detail })
            setCurrentPage(1)
          }}
        />

        <div className="page-width py-6">
          <Summary className="mb-6 max-md:grid-cols-2 max-md:[&>div:first-child]:col-span-2" items={[
            { label: 'Total allocation', value: formatGAAAmount(total.amount), detail: `Fiscal year ${selectedYear}` },
            { label: 'Line items', value: total.count.toLocaleString(), detail: 'In the allocation', icon: ChartBarStacked },
            { label: 'Object code', value: allocation.object_code, icon: Package, detail: (
              <Link to={`/budget/${selectedYear}/departments/${deptSlug}/agencies/${agencySlug}`} className="font-semibold text-ed-navy hover:underline">
                View agency
              </Link>
            ) },
          ]} />

          {/* Items List */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ChartBarStacked className="h-5 w-5 text-ed-navy" />
                Budget Line Items
              </CardTitle>
              <CardDescription>Detailed budget allocations for {objectName}</CardDescription>
            </CardHeader>
            <CardContent>
              {loading ? (
                <p role="status" className="py-4 text-sm">Loading line items…</p>
              ) : items.length > 0 ? (
                <div className="space-y-3">
                  {items.map((item, index) => (
                    <div key={`${item.id}-${index}`} className="p-4 bg-ed-paper-2 border border-ed-rule">
                      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-2">
                            <Calendar className="h-4 w-4 text-ed-navy" />
                            <span className="text-sm font-semibold text-ed-navy">{item.year}</span>
                          </div>

                          <h4 className="text-sm font-semibold text-gray-900 mb-2">
                            {item.dsc}
                          </h4>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-gray-600">
                            {[
                              ['Operating unit', item.uacs_oper_dsc],
                              ['Fund', item.uacs_fundsubcat_dsc],
                              ['Expense', item.uacs_exp_dsc],
                              ['Division', item.uacs_div_dsc],
                            ].map(([label, value]) => value && value !== 'nan' && (
                              <div key={label}>
                                <span className="font-semibold">{label}</span> {value}
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-xl font-bold text-ed-navy">
                            {formatGAAAmount(item.amt)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="border-l-4 border-ed-navy bg-ed-paper-2 p-4 text-sm" role="status">
                  {response?.data
                    ? 'The search index has no matching line items for this allocation. The totals above come from the published budget tables.'
                    : 'Line items could not be loaded. Please try again later.'}
                </p>
              )}

              {!loading && <Pagination page={currentPage} pages={totalPages} onChange={setCurrentPage} />}
            </CardContent>
          </Card>
        </div>
      </main>

      <Footer />
    </>
  )
}

export default ObjectDetailPage
