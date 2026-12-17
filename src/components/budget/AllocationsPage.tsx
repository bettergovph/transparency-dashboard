import { useState, useEffect } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { Helmet } from '@dr.pogodin/react-helmet'
import { Package, TrendingUp } from 'lucide-react'
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import Navigation from '../Navigation'
import Footer from '../Footer'
import BudgetHeader from './BudgetHeader'
import Pagination from '../Pagination'
import Summary from '@/components/Summary'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { formatGAAAmount } from '@/lib/formatGAAAmount'
import { toSlug } from '@/lib/utils'

export interface ObjectData {
  slug: string
  id: string
  object_code: string
  description: string
  department_id: string
  agency_id: string
  years: Record<string, { count: number; amount: number }>
}

interface ObjectsData {
  metadata: {
    title: string
    source: string
    total_items: number
  }
  data: ObjectData[]
}

const AllocationsPage = () => {
  const { year } = useParams<{ year: string }>()
  const navigate = useNavigate()
  const [objectsData, setObjectsData] = useState<ObjectsData | null>(null)
  const [departments, setDepartments] = useState<Map<string, { id: string; description: string }>>(new Map())
  const [agencies, setAgencies] = useState<Map<string, { id: string; description: string; department_id: string }>>(new Map())
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [availableYears, setAvailableYears] = useState<number[]>([])
  const selectedYear = year ? Number(year) : availableYears[0]
  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 50

  useEffect(() => {
    const loadObjectsData = async () => {
      try {
        const response = await fetch('/data/gaa/aggregates/objects.json')
        const data: ObjectsData = await response.json()
        setObjectsData(data)

        // Extract available years from all objects
        if (data.data.length > 0) {
          const allYears = new Set<number>()
          data.data.forEach(obj => {
            Object.keys(obj.years).forEach(year => allYears.add(Number(year)))
          })
          const years = Array.from(allYears).sort((a, b) => b - a)
          setAvailableYears(years)
        }

        setLoading(false)
      } catch (error) {
        console.error('Error loading objects data:', error)
        setLoading(false)
      }
    }

    const loadMappingData = async () => {
      try {
        const [deptRes, agencyRes] = await Promise.all([
          fetch('/data/gaa/aggregates/departments.json'),
          fetch('/data/gaa/aggregates/agencies.json')
        ])
        const deptData = await deptRes.json()
        const agencyData = await agencyRes.json()

        // Create department map
        const deptMap = new Map()
        deptData.data.forEach((dept: { id: string, description: string }) => {
          deptMap.set(dept.id, { id: dept.id, description: dept.description })
        })
        setDepartments(deptMap)

        // Create agency map
        const agencyMap = new Map()
        agencyData.data.forEach((agency: { id: string, description: string, department_id: string }) => {
          agencyMap.set(agency.id, { id: agency.id, description: agency.description, department_id: agency.department_id })
        })
        setAgencies(agencyMap)
      } catch (error) {
        console.error('Error loading mapping data:', error)
      }
    }

    loadObjectsData()
    loadMappingData()
  }, [])

  const formatCurrency = (value: number) => formatGAAAmount(value)

  if (loading || !objectsData) {
    return (
      <>
        <Navigation />
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Loading Budget Allocations...</p>
          </div>
        </div>
        <Footer />
      </>
    )
  }

  // Filter and sort objects
  const filteredObjects = objectsData.data
    .filter(obj => {
      const hasDataForYear = obj.years[String(selectedYear)]?.amount > 0
      if (!hasDataForYear) return false

      if (!searchQuery) return true

      const query = searchQuery.toLowerCase()
      return obj.description.toLowerCase().includes(query) ||
        obj.object_code.includes(query) ||
        obj.department_id.toLowerCase().includes(query) ||
        departments.get(obj.department_id)?.description.toLowerCase().includes(query) ||
        agencies.get(obj.agency_id)?.description.toLowerCase().includes(query) ||
        obj.agency_id.toLowerCase().includes(query)
    })
    .sort((a, b) => {
      const aAmount = a.years[String(selectedYear)]?.amount || 0
      const bAmount = b.years[String(selectedYear)]?.amount || 0
      return bAmount - aAmount
    })

  const totalAllocation = filteredObjects.reduce((sum, obj) => {
    return sum + (obj.years[String(selectedYear)]?.amount || 0)
  }, 0)

  const totalItems = filteredObjects.reduce((sum, obj) => {
    return sum + (obj.years[String(selectedYear)]?.count || 0)
  }, 0)

  // Pagination
  const totalPages = Math.ceil(filteredObjects.length / itemsPerPage)
  const startIndex = (currentPage - 1) * itemsPerPage
  const endIndex = startIndex + itemsPerPage
  const paginatedObjects = filteredObjects.slice(startIndex, endIndex)

  return (
    <>
      <Helmet>
        <title>Allocations - GAA Budget Browser</title>
        <meta name="description" content="Explore the goods, services and expenses funded by each department and agency. from the Philippine General Appropriations Act (GAA)." />
      </Helmet>

      <Navigation />

      <main>
        <BudgetHeader
          title="Budget allocations"
          subtitle="Explore the goods, services and expenses funded by each department and agency."
          availableYears={availableYears}
          selectedYear={selectedYear}
          onYearChange={newYear => {
            setCurrentPage(1)
            navigate(`/budget/${newYear}/allocations`)
          }}
          searchQuery={searchQuery}
          onSearchChange={value => {
            setCurrentPage(1)
            setSearchQuery(value)
          }}
          searchPlaceholder="Search by object, code or agency"
        />

        <div className="page-width py-6">
          <Summary className="mb-6 max-md:grid-cols-2 max-md:[&>div:first-child]:col-span-2" items={[
            { label: 'Total allocation', value: formatCurrency(totalAllocation), detail: 'Combined budget' },
            { label: 'Objects', value: filteredObjects.length.toLocaleString(), detail: 'Allocation types', icon: Package },
            { label: 'Line items', value: totalItems.toLocaleString(), detail: 'Budget entries' },
          ]} />

          {/* Objects Table/Cards */}
          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-gray-900">
                Budget Allocations ({selectedYear})
              </h2>
              <p className="text-sm text-gray-600">
                Showing {filteredObjects.length ? startIndex + 1 : 0}–{Math.min(endIndex, filteredObjects.length)} of {filteredObjects.length.toLocaleString()}
              </p>
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block mb-6">
              <Card>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50 border-b border-gray-200">
                      <tr>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Rank
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Object Code
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Description
                        </th>
                        <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Department
                        </th>
                        <th className="px-6 py-4 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Allocation
                        </th>
                        <th className="px-6 py-4 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Items
                        </th>
                        <th className="px-6 py-4 text-right text-xs font-semibold text-gray-600 uppercase tracking-wider">
                          Trend
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {paginatedObjects.map((obj, index) => {
                        const globalRank = startIndex + index + 1
                        const yearData = obj.years[String(selectedYear)]

                        // Prepare year-over-year data for mini chart
                        const chartData = availableYears
                          .map(year => ({
                            year,
                            amount: obj.years[String(year)]?.amount || 0
                          }))
                          .sort((a, b) => a.year - b.year)

                        // Calculate YoY change
                        const previousYear = selectedYear - 1
                        const previousYearAmount = obj.years[String(previousYear)]?.amount || 0
                        const yoyChange = previousYearAmount > 0
                          ? ((yearData.amount - previousYearAmount) / previousYearAmount) * 100
                          : 0

                        const department = departments.get(obj.department_id)
                        const agency = agencies.get(obj.agency_id)

                        return (
                          <tr key={obj.id} className="hover:bg-gray-50 transition-colors">
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className="inline-flex items-center justify-center w-8 h-8 bg-ed-paper-2 text-ed-navy font-mono text-sm">
                                {globalRank}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <span className="text-xs font-mono text-gray-700 bg-gray-100 px-2 py-1 rounded">
                                {obj.object_code}
                              </span>
                            </td>
                            <td className="px-6 py-4">
                              {department && agency ? (
                                <Link
                                  to={`/budget/${selectedYear}/departments/${toSlug(department.description)}/${toSlug(agency.description)}/objects/${obj.slug}?id=${encodeURIComponent(obj.id)}`}
                                  state={{ allocation: obj, agencyName: agency.description }}
                                  className="block max-w-md"
                                >
                                  <p className="text-sm font-medium text-blue-600 hover:text-blue-800 hover:underline line-clamp-2">
                                    {obj.description}
                                  </p>
                                </Link>
                              ) : (
                                <div className="max-w-md">
                                  <p className="text-sm font-medium text-gray-900 line-clamp-2">
                                    {obj.description}
                                  </p>
                                </div>
                              )}
                            </td>
                            <td className="px-6 py-4">
                              {department ? (
                                <Link
                                  to={`/budget/${selectedYear}/departments/${toSlug(department.description)}`}
                                  state={{ departmentId: department.id, departmentName: department.description }}
                                  className="block max-w-xs"
                                >
                                  <p className="text-xs text-blue-600 hover:text-blue-800 hover:underline line-clamp-2">
                                    {department.description}
                                  </p>
                                </Link>
                              ) : (
                                <div className="max-w-xs">
                                  <p className="text-xs text-gray-600 line-clamp-2">
                                    {obj.department_id}
                                  </p>
                                </div>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right">
                              <span className="text-sm font-bold text-blue-600">
                                {formatCurrency(yearData.amount)}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right">
                              <span className="text-sm text-gray-700">
                                {yearData.count.toLocaleString()}
                              </span>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right">
                              <div className="flex items-center justify-end gap-2">
                                <ResponsiveContainer width={60} height={30}>
                                  <LineChart data={chartData}>
                                    <Line
                                      isAnimationActive={false}
                                      type="monotone"
                                      dataKey="amount"
                                      stroke="var(--color-ed-navy)"
                                      strokeWidth={1.5}
                                      dot={false}
                                    />
                                  </LineChart>
                                </ResponsiveContainer>
                                {yoyChange !== 0 && (
                                  <span className={`text-xs font-semibold flex items-center gap-1 ${yoyChange > 0 ? 'text-ed-success' : 'text-ed-error'
                                    }`}>
                                    <TrendingUp className={`h-3 w-3 ${yoyChange < 0 ? 'rotate-180' : ''
                                      }`} />
                                    {yoyChange > 0 ? '+' : ''}{yoyChange.toFixed(1)}%
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            {/* Mobile Card View */}
            <div className="md:hidden space-y-4 mb-6">
              {paginatedObjects.map((obj, index) => {
                const globalRank = startIndex + index + 1
                const yearData = obj.years[String(selectedYear)]

                const chartData = availableYears
                  .map(year => ({
                    year,
                    amount: obj.years[String(year)]?.amount || 0
                  }))
                  .sort((a, b) => a.year - b.year)

                const previousYear = selectedYear - 1
                const previousYearAmount = obj.years[String(previousYear)]?.amount || 0
                const yoyChange = previousYearAmount > 0
                  ? ((yearData.amount - previousYearAmount) / previousYearAmount) * 100
                  : 0

                const department = departments.get(obj.department_id)
                const agency = agencies.get(obj.agency_id)

                return (
                  <Card key={obj.id} className="border-ed-rule">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <span className="inline-flex items-center justify-center w-10 h-10 bg-ed-paper-2 text-ed-navy font-mono text-sm shrink-0">
                            #{globalRank}
                          </span>
                          <div className="min-w-0 flex-1">
                            {department && agency ? (
                              <Link
                                to={`/budget/${selectedYear}/departments/${toSlug(department.description)}/${toSlug(agency.description)}/objects/${obj.slug}?id=${encodeURIComponent(obj.id)}`}
                                state={{ allocation: obj, agencyName: agency.description }}
                              >
                                <h3 className="text-base font-bold text-blue-600 hover:text-blue-800 hover:underline line-clamp-2">
                                  {obj.description}
                                </h3>
                              </Link>
                            ) : (
                              <h3 className="text-base font-bold text-gray-900 line-clamp-2">
                                {obj.description}
                              </h3>
                            )}
                            <p className="text-xs font-mono text-gray-500 mt-0.5 bg-gray-100 px-2 py-0.5 rounded inline-block">
                              {obj.object_code}
                            </p>
                          </div>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        <div>
                          <p className="text-xs text-gray-500 mb-1">Department</p>
                          {department ? (
                            <Link
                              to={`/budget/${selectedYear}/departments/${toSlug(department.description)}`}
                              state={{ departmentId: department.id, departmentName: department.description }}
                            >
                              <p className="text-sm text-blue-600 hover:text-blue-800 hover:underline line-clamp-2">{department.description}</p>
                            </Link>
                          ) : (
                            <p className="text-sm text-gray-700 line-clamp-2">{obj.department_id}</p>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="bg-gray-50 rounded-lg p-2">
                            <p className="text-xs text-gray-500">Allocation</p>
                            <p className="text-sm font-bold text-blue-600">{formatCurrency(yearData.amount)}</p>
                          </div>
                          <div className="bg-gray-50 rounded-lg p-2">
                            <p className="text-xs text-gray-500">Line Items</p>
                            <p className="text-sm font-bold text-gray-900">{yearData.count.toLocaleString()}</p>
                          </div>
                        </div>

                        <div className="bg-gray-50 rounded-lg p-2">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-xs text-gray-500">Budget Trend</p>
                            {yoyChange !== 0 && (
                              <span className={`text-xs font-semibold flex items-center gap-1 ${yoyChange > 0 ? 'text-ed-success' : 'text-ed-error'
                                }`}>
                                <TrendingUp className={`h-3 w-3 ${yoyChange < 0 ? 'rotate-180' : ''
                                  }`} />
                                {yoyChange > 0 ? '+' : ''}{yoyChange.toFixed(1)}%
                              </span>
                            )}
                          </div>
                          <ResponsiveContainer width="100%" height={50}>
                            <LineChart data={chartData}>
                              <XAxis
                                dataKey="year"
                                tick={{ fontSize: 9 }}
                                stroke="var(--color-ed-ink-2)"
                              />
                              <YAxis hide />
                              <Tooltip
                                content={({ active, payload }) => {
                                  if (active && payload && payload.length) {
                                    return (
                                      <div className="bg-white px-2 py-1 border border-gray-200 rounded shadow-sm">
                                        <p className="text-xs font-semibold">{payload[0].payload.year}</p>
                                        <p className="text-xs text-blue-600">
                                          {formatCurrency(payload[0].value as number)}
                                        </p>
                                      </div>
                                    )
                                  }
                                  return null
                                }}
                              />
                              <Line
                                isAnimationActive={false}
                                type="monotone"
                                dataKey="amount"
                                stroke="var(--color-ed-navy)"
                                strokeWidth={2}
                                dot={{ fill: 'var(--color-ed-navy)', r: 2 }}
                              />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>

            <Pagination page={currentPage} pages={totalPages} onChange={setCurrentPage} />

            {filteredObjects.length === 0 && (
              <Card>
                <CardContent className="p-12 text-center">
                  <Package className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No allocations found</h3>
                  <p className="text-gray-600">
                    {searchQuery ? 'Try adjusting your search terms' : `No allocation data for ${selectedYear}`}
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </>
  )
}

export default AllocationsPage
