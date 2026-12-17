import { useState, useEffect } from 'react'
import { useParams, useLocation, Link, useNavigate } from 'react-router-dom'
import { Helmet } from '@dr.pogodin/react-helmet'
import { Building2 } from 'lucide-react'
import Navigation from '../Navigation'
import Footer from '../Footer'
import BudgetHeader from './BudgetHeader'
import Summary from '@/components/Summary'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { formatGAAAmount } from '@/lib/formatGAAAmount'
import BudgetTrend from './BudgetTrend'
import BudgetRanking from './BudgetRanking'

interface Agency {
  id: string  // Composite key: "department_id-agency_code"
  slug: string
  agency_code: string  // Original agency code
  description: string
  department_id: string
  years: Record<string, { count: number; amount: number }>
}

interface Department {
  id: string
  slug: string
  description: string
  years: Record<string, { count: number; amount: number }>
}

const DepartmentPage = () => {
  const { slug, year } = useParams<{ slug: string; year: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const departmentId = location.state?.departmentId

  const [department, setDepartment] = useState<Department | null>(null)
  const [agencies, setAgencies] = useState<Agency[]>([])
  const [loading, setLoading] = useState(true)
  const [availableYears, setAvailableYears] = useState<number[]>([])
  const selectedYear = year ? Number(year) : availableYears[0]

  useEffect(() => {
    const loadData = async () => {
      try {
        const [deptRes, agenciesRes] = await Promise.all([
          fetch('/data/gaa/aggregates/departments.json'),
          fetch('/data/gaa/aggregates/agencies.json')
        ])

        const deptData = await deptRes.json()
        const agenciesData = await agenciesRes.json()

        // Find the department
        const foundDept = deptData.data.find((d: Department) =>
          d.id === departmentId || d.slug === slug
        )

        if (foundDept) {
          setDepartment(foundDept)

          const years = Object.keys(foundDept.years).map(Number).sort((a, b) => b - a)
          setAvailableYears(years)

          // Filter agencies for this department
          const deptAgencies = agenciesData.data.filter((a: Agency) => a.department_id === foundDept.id)
          setAgencies(deptAgencies)
        }

        setLoading(false)
      } catch (error) {
        console.error('Error loading data:', error)
        setLoading(false)
      }
    }

    loadData()
  }, [departmentId, slug])

  const formatCurrency = (value: number) => formatGAAAmount(value)

  if (loading) {
    return (
      <>
        <Navigation />
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Loading Department Data...</p>
          </div>
        </div>
        <Footer />
      </>
    )
  }

  if (!department) {
    return (
      <>
        <Navigation />
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <Card className="max-w-md">
            <CardContent className="p-8 text-center">
              <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Department not found</h3>
              <Link to={`/budget/${selectedYear}/departments`} className="text-blue-600 hover:text-blue-800">
                ← Back to departments
              </Link>
            </CardContent>
          </Card>
        </div>
        <Footer />
      </>
    )
  }

  const yearData = department.years[String(selectedYear)]
  const totalAmount = yearData?.amount || 0
  const totalItems = yearData?.count || 0

  // Filter and sort agencies for selected year
  const filteredAgencies = agencies
    .filter(agency => agency.years[String(selectedYear)]?.amount > 0)
    .sort((a, b) => {
      const aAmount = a.years[String(selectedYear)]?.amount || 0
      const bAmount = b.years[String(selectedYear)]?.amount || 0
      return bAmount - aAmount
    })

  // Year-over-year data
  const yearOverYearData = [...availableYears]
    .sort((a, b) => a - b)
    .map(year => ({
      year,
      amount: department.years[String(year)]?.amount || 0,
      count: department.years[String(year)]?.count || 0
    }))

  return (
    <>
      <Helmet>
        <title>{department.description} - GAA Budget Browser</title>
        <meta name="description" content={`Browse budget allocations and agencies under ${department.description}`} />
      </Helmet>

      <Navigation />

      <main>
        <BudgetHeader
          title={department.description}
          subtitle={`Department ${department.id} · Compare agencies and their allocations.`}
          linkToSearch
          availableYears={availableYears}
          selectedYear={selectedYear}
          onYearChange={(newYear) => navigate(`/budget/${newYear}/departments/${slug}`)}
        />

        <div className="page-width py-6">
          <Summary className="mb-6 max-md:grid-cols-2 max-md:[&>div:first-child]:col-span-2" items={[
            { label: 'Total budget', value: formatCurrency(totalAmount), detail: 'Department allocation' },
            { label: 'Agencies', value: filteredAgencies.length, detail: 'With active allocations', icon: Building2 },
            { label: 'Line items', value: totalItems.toLocaleString(), detail: 'Budget allocations' },
          ]} />

          <div className="mb-6 grid gap-5 lg:grid-cols-2">
            <BudgetTrend title="Annual budget" data={yearOverYearData} selectedYear={selectedYear} />
            <BudgetRanking
              title="Top agencies by budget"
              items={filteredAgencies.slice(0, 10).map(agency => ({
                id: agency.id, label: agency.description, amount: agency.years[selectedYear].amount,
                href: `/budget/${selectedYear}/departments/${slug}/agencies/${agency.slug}`
              }))}
            />
          </div>

          {/* Agencies List */}
          <Card>
            <CardHeader>
              <CardTitle>Agencies ({selectedYear})</CardTitle>
              <CardDescription>
                Select an agency to see its funding sources and expenses.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {filteredAgencies.map((agency, index) => {
                  const agencyYearData = agency.years[String(selectedYear)]
                  const percentage = totalAmount > 0 ? (agencyYearData.amount / totalAmount) * 100 : 0

                  return (
                    <Link
                      key={agency.id}
                      to={`/budget/${selectedYear}/departments/${slug}/agencies/${agency.slug}`}
                      state={{
                        agencyId: agency.id,
                        agencyName: agency.description,
                        departmentId: department.id,
                        departmentName: department.description
                      }}
                      className="block"
                    >
                      <div className="p-4 bg-gray-50 hover:bg-gray-100 rounded-lg transition-all cursor-pointer border-l-4 border-l-green-600">
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-3 mb-2">
                              <span className="inline-flex items-center justify-center w-6 h-6 shrink-0 text-ed-ink-2 font-mono font-semibold text-xs">
                                #{index + 1}
                              </span>
                              <h3 className="text-sm font-semibold text-gray-900">
                                {agency.description}
                              </h3>
                            </div>

                            <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                              <span>Agency ID: {agency.id}</span>
                              <span className="font-semibold">{percentage.toFixed(2)}% of dept budget</span>
                            </div>
                            <div className="w-full bg-gray-200 h-1.5">
                              <div
                                className="bg-ed-navy h-1.5"
                                style={{ width: `${Math.min(percentage, 100)}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center justify-between sm:block sm:text-right">
                            <div className="text-lg font-bold text-ed-navy">
                              {formatCurrency(agencyYearData.amount)}
                            </div>
                            <div className="text-xs text-gray-500">
                              {agencyYearData.count.toLocaleString()} items
                            </div>
                          </div>
                        </div>
                      </div>
                    </Link>
                  )
                })}
              </div>

              {filteredAgencies.length === 0 && (
                <div className="text-center py-8">
                  <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-600">No agencies found for {selectedYear}</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>

      <Footer />
    </>
  )
}

export default DepartmentPage
