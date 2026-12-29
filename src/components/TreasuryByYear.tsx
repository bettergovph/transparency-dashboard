import { useState, useEffect } from 'react'
import { Helmet } from '@dr.pogodin/react-helmet'
import { useParams } from 'react-router-dom'
import { TrendingUp, Calendar, ChartPie, Table2 } from 'lucide-react'
import PageMasthead from '@/components/PageMasthead'
import { RevenueStatus, ReportPanel } from './revenue/RevenueControls'
import { TreasuryNavigation, TreasurySummary, TreasuryTrend } from './revenue/TreasuryControls'
import TreasuryTable, { type TreasuryItem } from './revenue/TreasuryTable'
import { axisCurrency, chartColors, formatCurrency, preliminaryYear } from './revenue/chart'
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts'
import Navigation from './Navigation'
import Footer from './Footer'

// Type definitions
interface TreasuryRecord {
  year: number
  month: string
  category: string
  subcategory: string
  line_item: string
  value: number
}

interface YearSummary {
  year: number
  revenues: number
  expenditures: number
  surplus: number
  financing: number
}

interface MonthlyData {
  month: string
  revenues: number
  expenditures: number
  surplus: number
  monthNum: number
}

type CategoryBreakdown = {
  category: string
  value: number
}

const MONTH_ORDER = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const TreasuryByYear = () => {
  const { year: yearParam } = useParams<{ year: string }>()
  const [data, setData] = useState<TreasuryRecord[]>([])
  const [yearSummaries, setYearSummaries] = useState<YearSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [availableYears, setAvailableYears] = useState<number[]>([])
  const [selectedLineItem, setSelectedLineItem] = useState<TreasuryItem | null>(null)
  const selectedYear = Number(yearParam)

  useEffect(() => {
    const loadData = async () => {
      try {
        const response = await fetch('/data/treasury/cor_data.csv')
        const csvText = await response.text()

        // Parse CSV
        const lines = csvText.split('\n')

        const records: TreasuryRecord[] = []
        for (let i = 1; i < lines.length; i++) {
          if (!lines[i].trim()) continue

          const values = lines[i].split(',')
          if (values.length >= 6) {
            records.push({
              year: parseInt(values[0]),
              month: values[1],
              category: values[2],
              subcategory: values[3] || '',
              line_item: values[4] || '',
              value: parseFloat(values[5]) || 0
            })
          }
        }

        setData(records)

        // Calculate year summaries
        const years = [...new Set(records.map(r => r.year))].sort((a, b) => b - a)
        setAvailableYears(years)

        const summaries = years.map(year => {
          const yearData = records.filter(r => r.year === year)

          const revenues = yearData
            .filter(r => r.category === 'Revenues' && !r.subcategory && !r.line_item)
            .reduce((sum, r) => sum + r.value, 0)

          const expenditures = yearData
            .filter(r => r.category === 'Expenditures' && !r.subcategory && !r.line_item)
            .reduce((sum, r) => sum + r.value, 0)

          const surplus = yearData
            .filter(r => r.category === 'Surplus/Deficit' && !r.subcategory && !r.line_item)
            .reduce((sum, r) => sum + r.value, 0)

          const financing = yearData
            .filter(r => r.category === 'Financing' && !r.subcategory && !r.line_item)
            .reduce((sum, r) => sum + r.value, 0)

          return { year, revenues, expenditures, surplus, financing }
        })

        setYearSummaries(summaries)
        setIsLoading(false)
      } catch (error) {
        console.error('Error loading treasury data:', error)
        setIsLoading(false)
      }
    }
    loadData()
  }, [])

  // Get monthly data for selected year
  const getMonthlyData = (): MonthlyData[] => {
    const yearData = data.filter(r => r.year === selectedYear)
    
    return MONTH_ORDER.map((month, index) => {
      const monthData = yearData.filter(r => r.month === month)
      
      const revenues = monthData
        .filter(r => r.category === 'Revenues' && !r.subcategory && !r.line_item)
        .reduce((sum, r) => sum + r.value, 0)
      
      const expenditures = monthData
        .filter(r => r.category === 'Expenditures' && !r.subcategory && !r.line_item)
        .reduce((sum, r) => sum + r.value, 0)
      
      const surplus = revenues - expenditures
      
      return {
        month,
        revenues,
        expenditures,
        surplus,
        monthNum: index + 1
      }
    }).filter(d => d.revenues > 0 || d.expenditures > 0)
  }

  // Get category breakdown for selected year and category
  const getCategoryBreakdown = (category: string): CategoryBreakdown[] => {
    const yearData = data.filter(r => r.year === selectedYear && r.category === category)
    
    // Expenditures are listed directly under the category, without a subcategory.
    const groups = new Map<string, number>()
    for (const row of yearData) {
      if (row.subcategory && row.line_item) continue
      const label = row.subcategory || row.line_item
      if (label) groups.set(label, (groups.get(label) ?? 0) + row.value)
    }
    const breakdown = Array.from(groups, ([category, value]) => ({ category, value }))
      .filter(item => item.value > 0)

    return breakdown.sort((a, b) => b.value - a.value)
  }

  // Get yearly aggregated rows for selected year (maintains CSV order)
  const getYearlyRows = (): TreasuryItem[] => {
    const yearData = data.filter(r => r.year === selectedYear)

    const map = new Map<string, TreasuryItem>()
    const orderMap = new Map<string, number>()
    let orderIndex = 0

    for (const record of yearData) {
      const key = `${record.category}||${record.subcategory}||${record.line_item}`
      
      if (!orderMap.has(key)) {
        orderMap.set(key, orderIndex++)
      }
      
      const existing = map.get(key)
      if (existing) {
        existing.total += record.value
      } else {
        map.set(key, {
          category: record.category,
          subcategory: record.subcategory,
          line_item: record.line_item,
          total: record.value
        })
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const keyA = `${a.category}||${a.subcategory}||${a.line_item}`
      const keyB = `${b.category}||${b.subcategory}||${b.line_item}`
      return (orderMap.get(keyA) || 0) - (orderMap.get(keyB) || 0)
    })
  }

  // Get historical data for a specific line item across all years
  const getHistoricalData = (row: TreasuryItem) => {
    const historicalData: { year: number; total: number }[] = []

    availableYears.forEach(year => {
      const yearData = data.filter(r => 
        r.year === year &&
        r.category === row.category &&
        r.subcategory === row.subcategory &&
        r.line_item === row.line_item
      )

      const total = yearData.reduce((sum, r) => sum + r.value, 0)
      if (total !== 0) {
        historicalData.push({ year, total })
      }
    })

    return historicalData.sort((a, b) => a.year - b.year)
  }

  // Calculate summary statistics
  const currentYearSummary = yearSummaries.find(y => y.year === selectedYear)
  const revenues = currentYearSummary?.revenues || 0
  const expenditures = currentYearSummary?.expenditures || 0
  const surplus = currentYearSummary?.surplus || 0
  const financing = currentYearSummary?.financing || 0

  // Download CSV function
  const downloadCSV = () => {
    const yearData = data.filter(r => r.year === selectedYear)
    
    let csvContent = 'Year,Month,Category,Subcategory,Line Item,Value (in millions)\n'
    yearData.forEach((row) => {
      csvContent += `${row.year},"${row.month}","${row.category}","${row.subcategory}","${row.line_item}",${row.value}\n`
    })
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)
    
    link.setAttribute('href', url)
    link.setAttribute('download', `Treasury_COR_${selectedYear}.csv`)
    link.style.visibility = 'hidden'
    
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (isLoading || !data.length) {
    return (
      <>
        <Navigation />
        <RevenueStatus loading={isLoading}>Loading treasury reports…</RevenueStatus>
        <Footer />
      </>
    )
  }

  const monthlyData = getMonthlyData()
  const revenuesBreakdown = getCategoryBreakdown('Revenues')
  const expendituresBreakdown = getCategoryBreakdown('Expenditures')
  const yearlyRows = getYearlyRows()
 
  return (
    <>
      <Helmet>
        <title>{`Treasury cash operations in ${selectedYear} · BetterGov.ph`}</title>
        <meta name="description" content="Explore Philippine government treasury cash operations, revenues, expenditures, and fiscal health indicators." />
      </Helmet>

      <Navigation />
      <PageMasthead
        eyebrow="Bureau of the Treasury"
        meta="Annual report"
        title={currentYearSummary ? `Treasury cash operations in ${selectedYear}` : 'Report unavailable'}
        description="Review the monthly cash receipts, spending and financing in the national government’s Cash Operations Report."
      />
      <main className="page-width space-y-6 py-6 sm:pb-12">
        <TreasuryNavigation
          years={availableYears}
          selectedYear={currentYearSummary?.year}
          downloadCSV={currentYearSummary ? downloadCSV : undefined}
        />
        {!currentYearSummary ? (
          <p>Choose an available year to view its report.</p>
        ) : (
          <>
            <TreasurySummary revenues={revenues} expenditures={expenditures} surplus={surplus} financing={financing} />
            <ReportPanel
              title={`Cash operations in ${selectedYear}`}
              icon={Table2}
              description={`${selectedYear === preliminaryYear ? 'These figures are preliminary. ' : ''}Select a row to compare its values across years.`}
            >
              <TreasuryTable rows={yearlyRows} year={selectedYear} onSelect={setSelectedLineItem} />
            </ReportPanel>
            <div className="grid gap-6 lg:grid-cols-2">
              <ReportPanel
                title="Historical trend"
                icon={TrendingUp}
                description="Annual revenues and expenditures across all available years"
              >
                <div className="p-3 sm:p-5">
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={[...yearSummaries].reverse()} margin={{ right: 12 }}>
                      <CartesianGrid stroke="#dbe3ef" vertical={false} />
                      <XAxis dataKey="year" tick={{ fontSize: 11 }} minTickGap={20} />
                      <YAxis tickFormatter={axisCurrency} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={value => formatCurrency(Number(value))} />
                      <Legend />
                      <Line dataKey="revenues" name="Revenues" stroke={chartColors[0]} strokeWidth={2} dot={false} isAnimationActive={false} />
                      <Line dataKey="expenditures" name="Expenditures" stroke={chartColors[1]} strokeWidth={2} strokeDasharray="5 3" dot={false} isAnimationActive={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </ReportPanel>
              <ReportPanel
                title={`Monthly cash operations in ${selectedYear}`}
                icon={Calendar}
                description="Revenue and spending by month"
              >
                <div className="p-3 sm:p-5">
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={monthlyData}>
                      <CartesianGrid stroke="#dbe3ef" vertical={false} />
                      <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                      <YAxis tickFormatter={axisCurrency} tick={{ fontSize: 11 }} />
                      <Tooltip formatter={value => formatCurrency(Number(value))} />
                      <Legend />
                      <Bar dataKey="revenues" fill={chartColors[0]} name="Revenues" isAnimationActive={false} />
                      <Bar dataKey="expenditures" fill={chartColors[1]} name="Expenditures" isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </ReportPanel>
              {revenuesBreakdown.length > 0 && (
                <ReportPanel
                  title={`Revenue breakdown in ${selectedYear}`}
                  icon={ChartPie}
                  description="Share of revenue by source"
                >
                  <div className="p-3 sm:p-5">
                    <ResponsiveContainer width="100%" height={320}>
                      <PieChart>
                        <Pie
                          data={revenuesBreakdown}
                          dataKey="value"
                          nameKey="category"
                          outerRadius="64%"
                          innerRadius="40%"
                          label={({ percent }) => `${((percent ?? 0) * 100).toFixed(1)}%`}
                          isAnimationActive={false}
                        >
                          {revenuesBreakdown.map((item, index) => (
                            <Cell key={item.category} fill={chartColors[index % chartColors.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={value => formatCurrency(Number(value))} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </ReportPanel>
              )}
              {expendituresBreakdown.length > 0 && (
                <ReportPanel
                  title={`Expenditure breakdown in ${selectedYear}`}
                  icon={TrendingUp}
                  description="Spending by line item"
                >
                  <div className="p-3 sm:p-5">
                    <ResponsiveContainer width="100%" height={320}>
                      <BarChart data={expendituresBreakdown} layout="vertical">
                        <CartesianGrid stroke="#dbe3ef" horizontal={false} />
                        <XAxis type="number" tickFormatter={axisCurrency} tick={{ fontSize: 11 }} />
                        <YAxis type="category" dataKey="category" width={120} tick={{ fontSize: 11 }} />
                        <Tooltip formatter={value => formatCurrency(Number(value))} />
                        <Bar dataKey="value" fill={chartColors[0]} name="Expenditures" isAnimationActive={false} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </ReportPanel>
              )}
            </div>
          </>
        )}
      </main>
      <Footer />
      {selectedLineItem && (
        <TreasuryTrend
          title={selectedLineItem.line_item || selectedLineItem.subcategory || selectedLineItem.category}
          context={[selectedLineItem.category, selectedLineItem.subcategory].filter(Boolean).join(' · ')}
          data={getHistoricalData(selectedLineItem)}
          onDismiss={() => setSelectedLineItem(null)}
        />
      )}
    </>
  )
}

export default TreasuryByYear
