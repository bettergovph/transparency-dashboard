import { useState, useEffect } from 'react'
import { useParams, useLocation, Link, useNavigate } from 'react-router-dom'
import { Helmet } from '@dr.pogodin/react-helmet'
import { Building2, TrendingUp, Package, ChartBarStacked } from 'lucide-react'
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

interface FundSubCategory {
  id: string  // Composite key: "department_id-agency_code-description"
  description: string
  department_id: string
  agency_id: string  // References agency composite ID
  years: Record<string, { count: number; amount: number }>
}

interface Expense {
  id: string  // Composite key: "department_id-agency_code-expense_code"
  expense_code: string  // Original expense code
  description: string
  department_id: string
  agency_id: string  // References agency composite ID
  years: Record<string, { count: number; amount: number }>
}

interface Object {
  id: string  // Composite key: "department_desc::agency_desc::object_desc"
  object_code: string  // Original object code
  description: string
  department_id: string
  agency_id: string  // References agency composite ID
  years: Record<string, { count: number; amount: number }>
}

const AgencyPage = () => {
  const { agencySlug, deptSlug, year } = useParams<{ deptSlug: string; agencySlug: string; year: string }>()
  const navigate = useNavigate()
  const location = useLocation()
  const agencyId = location.state?.agencyId
  const departmentName = location.state?.departmentName

  // Get department info from either state or loaded data
  const [department, setDepartment] = useState<{ id: string, description: string } | null>(null)
  const [agency, setAgency] = useState<Agency | null>(null)
  const [fundSubCategories, setFundSubCategories] = useState<FundSubCategory[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [objects, setObjects] = useState<Object[]>([])
  const [loading, setLoading] = useState(true)
  const [availableYears, setAvailableYears] = useState<number[]>([])
  const selectedYear = year ? Number(year) : availableYears[0]
  const [activeTab, setActiveTab] = useState<'fund_subcategories' | 'expenses' | 'objects'>('fund_subcategories')

  useEffect(() => {
    const loadData = async () => {
      try {
        const [agenciesRes, fundRes, expensesRes, objectsRes, departmentsRes] = await Promise.all([
          fetch('/data/gaa/aggregates/agencies.json'),
          fetch('/data/gaa/aggregates/fund_subcategories.json'),
          fetch('/data/gaa/aggregates/expenses.json'),
          fetch('/data/gaa/aggregates/objects.json'),
          fetch('/data/gaa/aggregates/departments.json')
        ])

        const agenciesData = await agenciesRes.json()
        const fundData = await fundRes.json()
        const expensesData = await expensesRes.json()
        const objectsData = await objectsRes.json()
        const departmentsData = await departmentsRes.json()

        // Agencies with the same name can belong to different departments.
        const owner = departmentsData.data.find((d: { slug: string }) => d.slug === deptSlug)
        const foundAgency = agenciesData.data.find((a: Agency) =>
          a.id === agencyId || (a.department_id === owner?.id && a.slug === agencySlug)
        )

        if (foundAgency) {
          setAgency(foundAgency)

          // Find and set the department for breadcrumb
          const foundDept = departmentsData.data.find((d: { id: string }) => d.id === foundAgency.department_id)
          if (foundDept) {
            setDepartment({ id: foundDept.id, description: foundDept.description })
          }

          const years = Object.keys(foundAgency.years).map(Number).sort((a, b) => b - a)
          setAvailableYears(years)

          // Filter fund subcategories, expenses, and objects for this agency using composite ID
          const agencyFunds = fundData.data.filter((f: FundSubCategory) =>
            f.agency_id === foundAgency.id  // Match using composite agency ID
          )
          const agencyExpenses = expensesData.data.filter((e: Expense) =>
            e.agency_id === foundAgency.id  // Match using composite agency ID
          )
          const agencyObjects = objectsData.data.filter((o: Object) =>
            o.agency_id === foundAgency.id  // Match using composite agency ID
          )

          setFundSubCategories(agencyFunds)
          setExpenses(agencyExpenses)
          setObjects(agencyObjects)
        }

        setLoading(false)
      } catch (error) {
        console.error('Error loading data:', error)
        setLoading(false)
      }
    }

    loadData()
  }, [agencyId, deptSlug, agencySlug])

  const formatCurrency = (value: number) => formatGAAAmount(value)

  if (loading) {
    return (
      <>
        <Navigation />
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-gray-600">Loading Agency Data...</p>
          </div>
        </div>
        <Footer />
      </>
    )
  }

  if (!agency) {
    return (
      <>
        <Navigation />
        <div className="min-h-screen bg-gray-50 flex items-center justify-center">
          <Card className="max-w-md">
            <CardContent className="p-8 text-center">
              <Building2 className="h-12 w-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Agency not found</h3>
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

  const yearData = agency.years[String(selectedYear)]
  const totalAmount = yearData?.amount || 0

  // Filter items for selected year
  const filteredFunds = fundSubCategories
    .filter(fund => fund.years[String(selectedYear)]?.amount > 0)
    .sort((a, b) => {
      const aAmount = a.years[String(selectedYear)]?.amount || 0
      const bAmount = b.years[String(selectedYear)]?.amount || 0
      return bAmount - aAmount
    })

  const filteredExpenses = expenses
    .filter(exp => exp.years[String(selectedYear)]?.amount > 0)
    .sort((a, b) => {
      const aAmount = a.years[String(selectedYear)]?.amount || 0
      const bAmount = b.years[String(selectedYear)]?.amount || 0
      return bAmount - aAmount
    })

  const filteredObjects = objects
    .filter(obj => obj.years[String(selectedYear)]?.amount > 0)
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
      amount: agency.years[String(year)]?.amount || 0,
      count: agency.years[String(year)]?.count || 0
    }))

  return (
    <>
      <Helmet>
        <title>{agency.description} - GAA Budget Browser</title>
        <meta name="description" content={`Browse budget allocations for ${agency.description} under ${department?.description || departmentName || 'the national government'}`} />
      </Helmet>

      <Navigation />

      <main>
        <BudgetHeader
          title={agency.description}
          subtitle={`Agency ID: ${agency.id} · ${department?.description || departmentName || 'Department'}`}
          linkToSearch
          availableYears={availableYears}
          selectedYear={selectedYear}
          onYearChange={(newYear) => navigate(`/budget/${newYear}/departments/${deptSlug}/agencies/${agencySlug}`)}
        />

        <div className="page-width py-6">
          <Summary className="mb-6" items={[
            { label: 'Total budget', value: formatCurrency(totalAmount), detail: 'Agency allocation', icon: Building2 },
            { label: 'Fund categories', value: filteredFunds.length, detail: 'Sources of funding', icon: ChartBarStacked },
            { label: 'Expense categories', value: filteredExpenses.length, detail: 'Types of spending', icon: TrendingUp },
            { label: 'Objects', value: filteredObjects.length, detail: 'Allocation types', icon: Package },
          ]} />

          <div className="mb-6 grid gap-5 lg:grid-cols-2">
            <BudgetTrend title="Annual budget" data={yearOverYearData} selectedYear={selectedYear} />
            <BudgetRanking
              title="Top funding sources"
              items={filteredFunds.slice(0, 10).map(fund => ({
                id: fund.id, label: fund.description, amount: fund.years[selectedYear].amount
              }))}
            />
          </div>

          {/* Desktop: All Sections Visible, Mobile: Tabs */}
          <div className="hidden lg:grid lg:grid-cols-3 gap-6">
            {/* Objects Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Package className="h-5 w-5 text-ed-navy" />
                  Objects ({filteredObjects.length})
                </CardTitle>
                <CardDescription>Budget allocation objects</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-h-[600px] overflow-y-auto">
                  {filteredObjects.map((object, index) => {
                    const objectYearData = object.years[String(selectedYear)]
                    const percentage = totalAmount > 0 ? (objectYearData.amount / totalAmount) * 100 : 0

                    return (
                      <div
                        key={`${object.id}-${index}`}
                        className="block p-3 bg-gray-50 border border-ed-rule"
                      >
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="inline-flex items-center justify-center w-6 h-6 shrink-0 text-ed-ink-2 font-mono font-semibold text-xs">
                                #{index + 1}
                              </span>
                              <h4 className="text-sm font-semibold text-gray-900">
                                {object.description}
                              </h4>
                            </div>

                            <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                              <span className="truncate">Code: {object.object_code}</span>
                              <span className="font-semibold">{percentage.toFixed(1)}%</span>
                            </div>
                            <div className="w-full bg-gray-200 h-1.5">
                              <div
                                className="bg-ed-navy h-1.5"
                                style={{ width: `${Math.min(percentage, 100)}%` }}
                              />
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold text-ed-navy">
                              {formatCurrency(objectYearData.amount)}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  {filteredObjects.length === 0 && (
                    <div className="text-center py-8">
                      <Package className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600">No objects found</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Expenses Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5 text-ed-navy" />
                  Expense Categories ({filteredExpenses.length})
                </CardTitle>
                <CardDescription>Expense classification</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-h-[600px] overflow-y-auto">
                  {filteredExpenses.map((expense, index) => {
                    const expenseYearData = expense.years[String(selectedYear)]
                    const percentage = totalAmount > 0 ? (expenseYearData.amount / totalAmount) * 100 : 0

                    return (
                      <div key={`${expense.id}-${index}`} className="p-3 bg-gray-50 border border-ed-rule">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="inline-flex items-center justify-center w-6 h-6 shrink-0 text-ed-ink-2 font-mono font-semibold text-xs">
                                #{index + 1}
                              </span>
                              <h4 className="text-sm font-semibold text-gray-900">
                                {expense.description}
                              </h4>
                            </div>

                            <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                              <span className="truncate">Code: {expense.expense_code}</span>
                              <span className="font-semibold">{percentage.toFixed(1)}%</span>
                            </div>
                            <div className="w-full bg-gray-200 h-1.5">
                              <div
                                className="bg-ed-navy h-1.5"
                                style={{ width: `${Math.min(percentage, 100)}%` }}
                              />
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold text-ed-navy">
                              {formatCurrency(expenseYearData.amount)}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  {filteredExpenses.length === 0 && (
                    <div className="text-center py-8">
                      <TrendingUp className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600">No expenses found</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Fund Sub-Categories Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ChartBarStacked className="h-5 w-5 text-ed-navy" />
                  Fund Sub-Categories ({filteredFunds.length})
                </CardTitle>
                <CardDescription>Funding sources</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-h-[600px] overflow-y-auto">
                  {filteredFunds.map((fund, index) => {
                    const fundYearData = fund.years[String(selectedYear)]
                    const percentage = totalAmount > 0 ? (fundYearData.amount / totalAmount) * 100 : 0

                    return (
                      <div key={`${fund.description}-${index}`} className="p-3 bg-gray-50 border border-ed-rule">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="inline-flex items-center justify-center w-6 h-6 shrink-0 text-ed-ink-2 font-mono font-semibold text-xs">
                                #{index + 1}
                              </span>
                              <h4 className="text-sm font-semibold text-gray-900">
                                {fund.description}
                              </h4>
                            </div>

                            <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                              <span className="truncate">{fundYearData.count.toLocaleString()} items</span>
                              <span className="font-semibold">{percentage.toFixed(1)}%</span>
                            </div>
                            <div className="w-full bg-gray-200 h-1.5">
                              <div
                                className="bg-ed-navy h-1.5"
                                style={{ width: `${Math.min(percentage, 100)}%` }}
                              />
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-sm font-bold text-ed-navy">
                              {formatCurrency(fundYearData.amount)}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  {filteredFunds.length === 0 && (
                    <div className="text-center py-8">
                      <ChartBarStacked className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600">No fund sub-categories found</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Mobile: Tabs */}
          <Card className="lg:hidden">
            <CardHeader>
              <div className="grid grid-cols-3 border-b border-ed-rule">
                <button
                  aria-pressed={activeTab === 'objects'}
                  onClick={() => setActiveTab('objects')}
                  className={`py-2 font-semibold text-xs sm:text-sm ${activeTab === 'objects'
                    ? 'border-b-2 border-ed-navy text-ed-navy'
                    : 'text-gray-600 hover:text-gray-900'
                    }`}
                >
                  Objects ({filteredObjects.length})
                </button>
                <button
                  aria-pressed={activeTab === 'expenses'}
                  onClick={() => setActiveTab('expenses')}
                  className={`py-2 font-semibold text-xs sm:text-sm ${activeTab === 'expenses'
                    ? 'border-b-2 border-ed-navy text-ed-navy'
                    : 'text-gray-600 hover:text-gray-900'
                    }`}
                >
                  Expenses ({filteredExpenses.length})
                </button>
                <button
                  aria-pressed={activeTab === 'fund_subcategories'}
                  onClick={() => setActiveTab('fund_subcategories')}
                  className={`py-2 font-semibold text-xs sm:text-sm ${activeTab === 'fund_subcategories'
                    ? 'border-b-2 border-ed-navy text-ed-navy'
                    : 'text-gray-600 hover:text-gray-900'
                    }`}
                >
                  Categories ({filteredFunds.length})
                </button>
              </div>
            </CardHeader>
            <CardContent>
              {activeTab === 'objects' && (
                <div className="space-y-2">
                  {filteredObjects.map((object, index) => {
                    const objectYearData = object.years[String(selectedYear)]
                    const percentage = totalAmount > 0 ? (objectYearData.amount / totalAmount) * 100 : 0

                    return (
                      <div
                        key={`${object.id}-${index}`}
                        className="block p-3 bg-gray-50 border border-ed-rule"
                      >
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="inline-flex items-center justify-center w-6 h-6 shrink-0 text-ed-ink-2 font-mono font-semibold text-xs">
                                #{index + 1}
                              </span>
                              <h4 className="text-sm font-semibold text-gray-900">
                                {object.description}
                              </h4>
                            </div>

                            <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                              <span>Code: {object.object_code} • {objectYearData.count.toLocaleString()} items</span>
                              <span className="font-semibold">{percentage.toFixed(2)}%</span>
                            </div>
                            <div className="w-full bg-gray-200 h-1.5">
                              <div
                                className="bg-ed-navy h-1.5"
                                style={{ width: `${Math.min(percentage, 100)}%` }}
                              />
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-lg font-bold text-ed-navy">
                              {formatCurrency(objectYearData.amount)}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  {filteredObjects.length === 0 && (
                    <div className="text-center py-8">
                      <Package className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600">No objects found for {selectedYear}</p>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'expenses' && (
                <div className="space-y-2">
                  {filteredExpenses.map((expense, index) => {
                    const expenseYearData = expense.years[String(selectedYear)]
                    const percentage = totalAmount > 0 ? (expenseYearData.amount / totalAmount) * 100 : 0

                    return (
                      <div key={`${expense.id}-${index}`} className="p-3 bg-gray-50 border border-ed-rule">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="inline-flex items-center justify-center w-6 h-6 shrink-0 text-ed-ink-2 font-mono font-semibold text-xs">
                                #{index + 1}
                              </span>
                              <h4 className="text-sm font-semibold text-gray-900">
                                {expense.description}
                              </h4>
                            </div>

                            <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                              <span>Code: {expense.expense_code} • {expenseYearData.count.toLocaleString()} items</span>
                              <span className="font-semibold">{percentage.toFixed(2)}%</span>
                            </div>
                            <div className="w-full bg-gray-200 h-1.5">
                              <div
                                className="bg-ed-navy h-1.5"
                                style={{ width: `${Math.min(percentage, 100)}%` }}
                              />
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-lg font-bold text-ed-navy">
                              {formatCurrency(expenseYearData.amount)}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  {filteredExpenses.length === 0 && (
                    <div className="text-center py-8">
                      <TrendingUp className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600">No expense categories found for {selectedYear}</p>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'fund_subcategories' && (
                <div className="space-y-2">
                  {filteredFunds.map((fund, index) => {
                    const fundYearData = fund.years[String(selectedYear)]
                    const percentage = totalAmount > 0 ? (fundYearData.amount / totalAmount) * 100 : 0

                    return (
                      <div key={`${fund.description}-${index}`} className="p-3 bg-gray-50 border border-ed-rule">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="inline-flex items-center justify-center w-6 h-6 shrink-0 text-ed-ink-2 font-mono font-semibold text-xs">
                                #{index + 1}
                              </span>
                              <h4 className="text-sm font-semibold text-gray-900">
                                {fund.description}
                              </h4>
                            </div>

                            <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                              <span>{fundYearData.count.toLocaleString()} items</span>
                              <span className="font-semibold">{percentage.toFixed(2)}%</span>
                            </div>
                            <div className="w-full bg-gray-200 h-1.5">
                              <div
                                className="bg-ed-navy h-1.5"
                                style={{ width: `${Math.min(percentage, 100)}%` }}
                              />
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-lg font-bold text-ed-navy">
                              {formatCurrency(fundYearData.amount)}
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  {filteredFunds.length === 0 && (
                    <div className="text-center py-8">
                      <ChartBarStacked className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-600">No fund sub-categories found for {selectedYear}</p>
                    </div>
                  )}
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

export default AgencyPage
