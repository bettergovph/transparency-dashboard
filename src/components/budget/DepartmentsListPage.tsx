import { useState, useEffect } from 'react'
import { Link, useParams, useNavigate } from 'react-router-dom'
import { Helmet } from '@dr.pogodin/react-helmet'
import { Building2, TrendingUp, ArrowRight } from 'lucide-react'
import { LineChart, Line, ResponsiveContainer, XAxis, YAxis, Tooltip } from 'recharts'
import Navigation from '../Navigation'
import Footer from '../Footer'
import BudgetHeader from './BudgetHeader'
import Summary from '@/components/Summary'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { formatGAAAmount } from '@/lib/formatGAAAmount'

interface Department {
  id: string
  slug: string
  description: string
  years: Record<string, { count: number; amount: number }>
}

const DepartmentsListPage = () => {
  const { year } = useParams<{ year: string }>()
  const navigate = useNavigate()
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [availableYears, setAvailableYears] = useState<number[]>([])
  const selectedYear = year ? Number(year) : availableYears[0]

  useEffect(() => {
    const loadDepartments = async () => {
      try {
        const response = await fetch('/data/gaa/aggregates/departments.json')
        const data = await response.json()
        setDepartments(data.data)

        // Extract available years from first department
        if (data.data.length > 0) {
          const years = Object.keys(data.data[0].years).map(Number).sort((a, b) => b - a)
          setAvailableYears(years)
        }

        setLoading(false)
      } catch (error) {
        console.error('Error loading departments:', error)
        setLoading(false)
      }
    }

    loadDepartments()
  }, [])

  const formatCurrency = (value: number) => formatGAAAmount(value)

  // Filter and sort departments
  const filteredDepartments = departments
    .filter(dept => {
      const hasDataForYear = dept.years[String(selectedYear)]?.amount > 0
      const matchesSearch = dept.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        dept.id.includes(searchQuery)
      return hasDataForYear && matchesSearch
    })
    .sort((a, b) => {
      const aAmount = a.years[String(selectedYear)]?.amount || 0
      const bAmount = b.years[String(selectedYear)]?.amount || 0
      return bAmount - aAmount
    })

  const totalBudget = filteredDepartments.reduce((sum, dept) => {
    return sum + (dept.years[String(selectedYear)]?.amount || 0)
  }, 0)

  const totalItems = filteredDepartments.reduce((sum, dept) => {
    return sum + (dept.years[String(selectedYear)]?.count || 0)
  }, 0)

  if (loading) {
    return (
      <>
        <Navigation />
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Loading Departments...</p>
          </div>
        </div>
        <Footer />
      </>
    )
  }

  return (
    <>
      <Helmet>
        <title>Departments - GAA Budget Browser</title>
        <meta name="description" content="Browse Philippine government departments and their budget allocations from the General Appropriations Act." />
      </Helmet>

      <Navigation />

      <main>
        <BudgetHeader
          title="Department budgets"
          subtitle="Compare department allocations and select a department to see its agencies."
          availableYears={availableYears}
          selectedYear={selectedYear}
          onYearChange={(newYear) => navigate(`/budget/${newYear}/departments`)}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Search departments"
        />

        <div className="page-width py-6">
          <Summary className="mb-6 max-md:grid-cols-2 max-md:[&>div:first-child]:col-span-2" items={[
            { label: 'Total budget', value: formatCurrency(totalBudget), detail: 'Combined appropriations' },
            { label: 'Departments', value: filteredDepartments.length, detail: 'With active allocations', icon: Building2 },
            { label: 'Line items', value: totalItems.toLocaleString(), detail: 'Budget allocations' },
          ]} />

          {/* Departments Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredDepartments.map((dept, index) => {
              const yearData = dept.years[String(selectedYear)]
              const percentage = totalBudget > 0 ? (yearData.amount / totalBudget) * 100 : 0

              // Prepare year-over-year data for chart
              const chartData = availableYears
                .map(year => ({
                  year,
                  amount: dept.years[String(year)]?.amount || 0
                }))
                .sort((a, b) => a.year - b.year)

              // Calculate year-over-year change
              const currentYearAmount = dept.years[String(selectedYear)]?.amount || 0
              const previousYear = selectedYear - 1
              const previousYearAmount = dept.years[String(previousYear)]?.amount || 0
              const yoyChange = previousYearAmount > 0
                ? ((currentYearAmount - previousYearAmount) / previousYearAmount) * 100
                : 0

              return (
                <Link
                  key={dept.id}
                  to={`/budget/${selectedYear}/departments/${dept.slug}`}
                  state={{ departmentId: dept.id, departmentName: dept.description }}
                >
                  <Card className="flex h-full flex-col transition-colors hover:border-ed-navy">
                    <CardHeader className="grow pb-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex w-full items-start gap-3">
                          <span className="inline-flex items-center justify-center w-10 h-10 bg-ed-paper-2 text-ed-navy font-mono text-sm shrink-0">
                            #{index + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <h3 className="text-lg font-semibold leading-tight text-ed-navy">
                              {dept.description}
                            </h3>
                            <p className="text-xs text-gray-500 mt-0.5">ID: {dept.id}</p>
                          </div>
                        </div>
                        <div className="mt-auto flex w-full items-baseline justify-between gap-2 pt-2">
                          <div className="font-display text-2xl font-bold text-ed-ink">
                            {formatCurrency(yearData.amount)}
                          </div>
                          <div className="text-xs text-gray-500 mt-0.5">
                            {selectedYear}
                          </div>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="mt-auto">
                      {/* Year-over-Year Chart */}
                      <div className="mb-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-semibold text-gray-600">Annual budget</span>
                          {yoyChange !== 0 && (
                            <span className={`text-xs font-semibold flex items-center gap-1 ${yoyChange > 0 ? 'text-ed-success' : 'text-ed-error'
                              }`}>
                              <TrendingUp className={`h-3 w-3 ${yoyChange < 0 ? 'rotate-180' : ''
                                }`} />
                              {yoyChange > 0 ? '+' : ''}{yoyChange.toFixed(1)}% YoY
                            </span>
                          )}
                        </div>
                        <ResponsiveContainer width="100%" height={80}>
                          <LineChart data={chartData} margin={{ left: 16, right: 16 }}>
                            <XAxis
                              dataKey="year"
                              interval="preserveStartEnd"
                              tick={{ fontSize: 10 }}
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
                              dot={{ fill: 'var(--color-ed-navy)', r: 3 }}
                              activeDot={{ r: 5 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>

                      {/* Stats Row */}
                      <div className="grid grid-cols-2 gap-3 mb-3">
                        <div className="bg-gray-50 rounded-lg p-2">
                          <p className="text-xs text-gray-500">Budget Items</p>
                          <p className="text-sm font-bold text-gray-900">{yearData.count.toLocaleString()}</p>
                        </div>
                        <div className="bg-gray-50 rounded-lg p-2">
                          <p className="text-xs text-gray-500">Share of Total</p>
                          <p className="text-sm font-bold text-gray-900">{percentage.toFixed(2)}%</p>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="w-full bg-gray-200 h-2 mb-3">
                        <div
                          className="bg-ed-navy h-2 transition-all"
                          style={{ width: `${Math.min(percentage, 100)}%` }}
                        />
                      </div>

                      {/* Action Button */}
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-ed-navy">View agencies</span>
                        <ArrowRight className="h-4 w-4 text-blue-600" />
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              )
            })}
          </div>

          {filteredDepartments.length === 0 && (
            <div className="col-span-full">
              <Card>
                <CardContent className="p-12 text-center">
                  <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">No departments found</h3>
                  <p className="text-gray-600">
                    {searchQuery ? 'Try adjusting your search terms' : `No departments with budget data for ${selectedYear}`}
                  </p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>

      <Footer />
    </>
  )
}

export default DepartmentsListPage
