import { useState, useEffect } from 'react'
import { Helmet } from '@dr.pogodin/react-helmet'
import { Link } from 'react-router-dom'
import { ArrowRight, Building2, FileText, Search, Wallet } from 'lucide-react'
import BudgetTrend from './BudgetTrend'
import BudgetRanking from './BudgetRanking'
import Navigation from '../Navigation'
import Footer from '../Footer'
import BudgetHeader from './BudgetHeader'
import Summary from '@/components/Summary'
import { formatGAAAmount } from '@/lib/formatGAAAmount'

interface YearlyTotal {
  year: number
  count: number
  amount: number
}

interface Department {
  id: string
  slug: string
  description: string
  years: Record<string, { count: number; amount: number }>
}

const BudgetBrowser = () => {
  const [isDataLoading, setIsDataLoading] = useState(true)
  const [selectedYear, setSelectedYear] = useState(2026)
  const [searchQuery, setSearchQuery] = useState('')
  const [yearlyTotals, setYearlyTotals] = useState<YearlyTotal[]>([])
  const [departments, setDepartments] = useState<Department[]>([])

  useEffect(() => {
    const load = async () => {
      try {
        const [yearlyRes, departmentsRes] = await Promise.all([
          fetch('/data/gaa/aggregates/yearly_totals.json'),
          fetch('/data/gaa/aggregates/departments.json')
        ])
        if (!yearlyRes.ok || !departmentsRes.ok) throw new Error('Budget data unavailable')
        const yearlyData: YearlyTotal[] = (await yearlyRes.json()).data
        const departmentsData: Department[] = (await departmentsRes.json()).data
        setYearlyTotals(yearlyData)
        setDepartments(departmentsData)
        setSelectedYear(Math.max(...yearlyData.map(y => y.year)))
      } catch {
        setYearlyTotals([])
      } finally {
        setIsDataLoading(false)
      }
    }
    load()
  }, [])

  const yearData = yearlyTotals.find(y => y.year === selectedYear)
  const previous = yearlyTotals.find(y => y.year === selectedYear - 1)
  const change = previous?.amount && yearData ? (yearData.amount / previous.amount - 1) * 100 : null
  const sortedDepartments = departments
    .filter(dept => dept.years[selectedYear]?.amount > 0)
    .sort((a, b) => b.years[selectedYear].amount - a.years[selectedYear].amount)
  const query = searchQuery.trim().toLowerCase()
  const filteredDepartments = sortedDepartments
    .filter(dept => dept.description.toLowerCase().includes(query) || dept.id.includes(query))
  const topDepartments = filteredDepartments.slice(0, 10)
  const departmentsPath = `/budget/${selectedYear}/departments`

  return (
    <>
      <Helmet>
        <title>National budget | BetterGov.ph Transparency Dashboard</title>
        <meta name="description" content="Explore Philippine government budget allocations from the General Appropriations Act (GAA). View year-by-year budget data by department and agency." />
      </Helmet>

      <Navigation />
      <main>
        <BudgetHeader
          title="National budget"
          subtitle="Compare annual appropriations and see how much each department and agency receives."
          availableYears={yearlyTotals.map(y => y.year).sort((a, b) => b - a)}
          selectedYear={selectedYear}
          onYearChange={setSelectedYear}
          linkToSearch
        />
        {!yearData ? (
          <div className="page-width py-20 text-center text-ed-ink-2" role="status">
            {isDataLoading ? 'Loading the national budget…' : 'The budget data could not be loaded. Please try again later.'}
          </div>
        ) : (
          <div className="page-width py-6">
            <Summary className="mb-6 max-md:grid-cols-2 max-md:[&>div:first-child]:col-span-2" items={[
              {
                label: 'Total budget',
                value: formatGAAAmount(yearData.amount),
                icon: Wallet,
                detail: change === null ? 'National appropriations' : (
                  <>
                    <strong className={change >= 0 ? 'text-ed-success' : 'text-ed-error'}>
                      {change > 0 ? '+' : ''}{change.toFixed(1)}%
                    </strong> from {selectedYear - 1}
                  </>
                )
              },
              {
                label: 'Line items', value: yearData.count.toLocaleString(), icon: FileText,
                detail: <Link to={`/budget/${selectedYear}/allocations`} className="inline-flex items-center gap-1 font-semibold text-ed-navy hover:underline">
                  View allocations <ArrowRight size={14} aria-hidden="true" />
                </Link>
              },
              {
                label: 'Departments', value: sortedDepartments.length, icon: Building2,
                detail: <Link to={departmentsPath} className="inline-flex items-center gap-1 font-semibold text-ed-navy hover:underline">
                  View departments <ArrowRight size={14} aria-hidden="true" />
                </Link>
              },
            ]} />

            <div className="mb-6 grid gap-5 lg:grid-cols-2">
              <BudgetTrend
                title="National budget by year"
                data={yearlyTotals}
                selectedYear={selectedYear}
                footer={
                  <div className="flex justify-between gap-2 border-t border-ed-rule px-4 py-3 text-xs lg:px-5">
                    <span className="text-ed-ink-2">Source · General Appropriations Act</span>
                    <Link to="/budget/regional" className="inline-flex items-center gap-1 font-semibold text-ed-navy hover:underline">
                      Regional budgets <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                }
              />
              <BudgetRanking
                title="Top 10 departments by budget"
                items={topDepartments.map(dept => ({
                  id: dept.id, label: dept.description, amount: dept.years[selectedYear].amount,
                  href: `${departmentsPath}/${dept.slug}`
                }))}
              />
            </div>

            <section aria-labelledby="department-budgets" className="border border-ed-rule">
              <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 lg:px-5">
                <div>
                  <h2 id="department-budgets" className="flex items-center gap-2 text-lg font-semibold">
                    <Building2 className="text-ed-navy" size={18} aria-hidden="true" />
                    Department budgets
                  </h2>
                  <p className="mt-1 text-sm text-ed-ink-2">Select a department to view its agencies and allocations.</p>
                </div>
                <label className="relative w-full sm:max-w-sm">
                  <Search className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ed-ink-2" size={18} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label="Search departments"
                    placeholder="Search departments"
                    value={searchQuery}
                    onChange={event => setSearchQuery(event.target.value)}
                    className="h-11 w-full border border-ed-rule-strong pr-3 pl-10 text-base sm:text-sm"
                  />
                </label>
              </div>
              <table className="w-full border-t border-ed-rule text-left text-sm tabular-nums">
                <thead className="bg-ed-paper-2">
                  <tr>
                    <th scope="col" className="px-3 py-3 sm:px-5">Department</th>
                    <th scope="col" className="hidden px-3 py-3 text-right sm:table-cell">Line items</th>
                    <th scope="col" className="hidden px-3 py-3 text-right sm:table-cell">Share</th>
                    <th scope="col" className="px-3 py-3 text-right sm:px-5">Budget</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ed-rule">
                  {filteredDepartments.map((dept, index) => {
                    const { count, amount } = dept.years[selectedYear]
                    const percentage = (amount / yearData.amount) * 100
                    return (
                      <tr key={dept.id} className="hover:bg-ed-paper-2">
                        <th scope="row" className="px-3 py-3 font-medium sm:px-5">
                          <Link
                            to={`${departmentsPath}/${dept.slug}`}
                            state={{ departmentId: dept.id, departmentName: dept.description }}
                            className="flex items-start gap-3 text-ed-navy hover:underline"
                          >
                            <span className="hidden w-6 shrink-0 font-mono text-xs leading-5 text-ed-ink-2 sm:block">{index + 1}</span>
                            {dept.description}
                          </Link>
                          <span className="mt-1 block text-xs font-normal text-ed-ink-2 sm:ml-9">
                            ID {dept.id}
                            <span className="sm:hidden"> · {count.toLocaleString()} line items</span>
                          </span>
                        </th>
                        <td className="hidden px-3 py-3 text-right sm:table-cell">{count.toLocaleString()}</td>
                        <td className="hidden px-3 py-3 text-right sm:table-cell">
                          <div className="flex items-center justify-end gap-3">
                            <div className="hidden h-1.5 w-28 bg-ed-paper-3 lg:block">
                              <div className="h-full bg-ed-navy" style={{ width: `${percentage}%` }} />
                            </div>
                            <span className="w-16">{percentage.toFixed(2)}%</span>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right font-semibold sm:px-5">
                          {formatGAAAmount(amount)}
                          <span className="mt-1 block text-xs font-normal text-ed-ink-2 sm:hidden">{percentage.toFixed(2)}%</span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {!filteredDepartments.length && <p className="p-5 text-sm" role="status">No matching departments. Try another name or ID.</p>}
            </section>
          </div>
        )}
      </main>
      <Footer />
    </>
  )
}

export default BudgetBrowser
