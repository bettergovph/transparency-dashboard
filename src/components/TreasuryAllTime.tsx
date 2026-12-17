import { useState, useEffect, useRef } from 'react'
import { Helmet } from '@dr.pogodin/react-helmet'
import { ChartPie, Table2, TrendingUp } from 'lucide-react'
import PageMasthead from '@/components/PageMasthead'
import { RevenueStatus, ReportPanel, RankedBars } from './revenue/RevenueControls'
import { TreasuryNavigation, TreasurySummary } from './revenue/TreasuryControls'
import TreasuryTable, { type TreasuryItem } from './revenue/TreasuryTable'
import { chartColors, formatCurrency } from './revenue/chart'
import {
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell
} from 'recharts'
import Navigation from './Navigation'
import Footer from './Footer'

interface AggregateMetadata {
  title: string
  source: string
  description: string
  generated_at: string
  date_range: {
    start_year: number
    end_year: number
    total_years: number
  }
  total_line_items: number
  scale: string
  note: string
  category_summary: {
    category: string
    total: number
    line_item_count: number
  }[]
}

interface AggregateData {
  metadata: AggregateMetadata
  data: TreasuryItem[]
}

const TreasuryAllTime = () => {
  const [aggregateData, setAggregateData] = useState<AggregateData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [selectedCategory, setSelectedCategory] = useState<string>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [expandedLineItem, setExpandedLineItem] = useState<string | null>(null)
  const [yearlyBreakdown, setYearlyBreakdown] = useState<{year: number, value: number}[]>([])
  const [loadingBreakdown, setLoadingBreakdown] = useState(false)
  const breakdownRequest = useRef<AbortController | null>(null)

  useEffect(() => {
    const loadData = async () => {
      try {
        const response = await fetch('/data/treasury/alltime_aggregates.json')
        const data: AggregateData = await response.json()
        setAggregateData(data)
        setIsLoading(false)
      } catch (error) {
        console.error('Error loading treasury aggregate data:', error)
        setIsLoading(false)
      }
    }
    loadData()
    return () => breakdownRequest.current?.abort()
  }, [])

  // Load yearly breakdown for a specific line item
  const loadYearlyBreakdown = async (category: string, subcategory: string, lineItem: string) => {
    const key = `${category}|${subcategory}|${lineItem}`
    
    breakdownRequest.current?.abort()
    // If clicking the same item, collapse it
    if (expandedLineItem === key) {
      setExpandedLineItem(null)
      setYearlyBreakdown([])
      return
    }

    const request = new AbortController()
    breakdownRequest.current = request
    setLoadingBreakdown(true)
    setYearlyBreakdown([])
    setExpandedLineItem(key)

    try {
      // Load the full CSV data
      const response = await fetch('/data/treasury/cor_data.csv', { signal: request.signal })
      const csvText = await response.text()
      
      // Parse CSV and aggregate by year
      const lines = csvText.split('\n')
      const yearlyData: { [year: number]: number } = {}
      
      for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue
        
        const values = lines[i].split(',')
        if (values.length >= 6) {
          const rowYear = parseInt(values[0])
          const rowCategory = values[2]
          const rowSubcategory = values[3] || ''
          const rowLineItem = values[4] || ''
          const rowValue = parseFloat(values[5]) || 0
          
          // Match the line item
          if (rowCategory === category && rowSubcategory === subcategory && rowLineItem === lineItem) {
            if (!yearlyData[rowYear]) {
              yearlyData[rowYear] = 0
            }
            yearlyData[rowYear] += rowValue
          }
        }
      }
      
      // Convert to array and sort by year
      const breakdown = Object.entries(yearlyData)
        .map(([year, value]) => ({ year: parseInt(year), value }))
        .sort((a, b) => b.year - a.year) // Most recent first
      
      setYearlyBreakdown(breakdown)
      setLoadingBreakdown(false)
    } catch (error) {
      if (request.signal.aborted) return
      console.error('Error loading yearly breakdown:', error)
      setLoadingBreakdown(false)
    }
  }

  // Download CSV function
  const downloadCSV = () => {
    if (!aggregateData) return

    let csvContent = 'Category,Subcategory,Line Item,Total (in millions)\n'
    aggregateData.data.forEach((row) => {
      csvContent += `"${row.category}","${row.subcategory}","${row.line_item}",${row.total}\n`
    })

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)

    link.setAttribute('href', url)
    link.setAttribute('download', `Treasury_AllTime_Aggregates.csv`)
    link.style.visibility = 'hidden'

    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  // Get filtered data based on category and search
  const getFilteredData = (): TreasuryItem[] => {
    if (!aggregateData) return []

    let filtered = aggregateData.data

    // Filter by category
    if (selectedCategory !== 'All') {
      filtered = filtered.filter(item => item.category === selectedCategory)
    }

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase()
      filtered = filtered.filter(item =>
        item.category.toLowerCase().includes(query) ||
        item.subcategory.toLowerCase().includes(query) ||
        item.line_item.toLowerCase().includes(query)
      )
    }

    return filtered
  }

  // Get top line items
  const getTopLineItems = (limit: number = 20) => {
    if (!aggregateData) return []

    return [...aggregateData.data]
      .filter(item => item.line_item) // Only items with line_item
      .sort((a, b) => Math.abs(b.total) - Math.abs(a.total))
      .slice(0, limit)
  }

  if (isLoading || !aggregateData) {
    return (
      <>
        <Navigation />
        <RevenueStatus loading={isLoading}>Loading treasury totals…</RevenueStatus>
        <Footer />
      </>
    )
  }

  const filteredData = getFilteredData()
  const topLineItems = getTopLineItems()
  const { start_year, end_year, total_years } = aggregateData.metadata.date_range
  const years = Array.from({ length: total_years }, (_, index) => end_year - index)

  // Each category already contains the sum of its children. The metadata
  // summary also includes the subtotals and would count the same pesos twice.
  const totals = aggregateData.data.filter(row => !row.subcategory && !row.line_item)
  const categories = ['All', ...totals.map(row => row.category)]
  const categoryTotal = (name: string) => totals.find(row => row.category === name)?.total ?? 0
  const categoryData = totals
    .filter(row => row.category !== 'Budgetary Change-In-Cash')
    .map(row => ({ name: row.category, value: Math.abs(row.total) }))
    .sort((a, b) => b.value - a.value)

  return (
    <>
      <Helmet>
        <title>Treasury totals · BetterGov.ph</title>
        <meta name="description" content={`Philippine government treasury operations from ${start_year} to ${end_year}.`} />
      </Helmet>

      <Navigation />
      <PageMasthead
        eyebrow="Bureau of the Treasury"
        meta={`${start_year}–${end_year}`}
        title="All-time treasury totals"
        description={`Explore ${total_years} years of monthly Cash Operations Reports, with annual figures for each line item.`}
      />
      <main className="page-width space-y-6 py-6 sm:pb-12">
        <TreasuryNavigation years={years} downloadCSV={downloadCSV} />
        <TreasurySummary
          revenues={categoryTotal('Revenues')}
          expenditures={categoryTotal('Expenditures')}
          surplus={categoryTotal('Surplus/Deficit')}
          financing={categoryTotal('Financing')}
        />
        <div className="grid gap-6 lg:grid-cols-2">
          <ReportPanel
            title="Category distribution"
            description="Relative size of the four major categories, using absolute amounts"
            icon={ChartPie}
          >
            <div className="p-3 sm:p-5">
              <ResponsiveContainer width="100%" height={440}>
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    outerRadius="62%"
                    innerRadius="40%"
                    isAnimationActive={false}
                    label={({ percent }) => `${((percent ?? 0) * 100).toFixed(1)}%`}
                  >
                    {categoryData.map((item, index) => <Cell key={item.name} fill={chartColors[index]} />)}
                  </Pie>
                  <Tooltip formatter={value => formatCurrency(Number(value))} />
                  <Legend wrapperStyle={{ fontSize: 13 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </ReportPanel>
          <ReportPanel
            title="Top 20 line items"
            description="Largest absolute totals across all categories"
            icon={TrendingUp}
          >
            <RankedBars items={topLineItems.map(row => ({
              label: row.line_item,
              value: row.total,
              detail: row.subcategory || row.category,
            }))} />
          </ReportPanel>
        </div>
        <ReportPanel
          title="All line items"
          description="Select a line item to view a breakdown by year."
          icon={Table2}
        >
          <div className="flex flex-wrap items-end gap-3 border-b border-ed-rule p-4 sm:px-5">
            <label className="min-w-0 max-sm:w-full">
              <span className="eyebrow mb-1 block">Category</span>
              <select
                className="input text-sm"
                value={selectedCategory}
                onChange={event => setSelectedCategory(event.target.value)}
              >
                {categories.map(category => <option key={category}>{category}</option>)}
              </select>
            </label>
            <label className="w-full sm:w-auto sm:grow">
              <span className="eyebrow mb-1 block">Search line items</span>
              <input
                type="search"
                placeholder="Category, subcategory or line item"
                value={searchQuery}
                onChange={event => setSearchQuery(event.target.value)}
                className="input sm:text-sm"
              />
            </label>
            <p className="text-sm text-ed-ink-2 sm:py-3" role="status">{filteredData.length} items</p>
          </div>
          <TreasuryTable
            rows={filteredData}
            onSelect={row => loadYearlyBreakdown(row.category, row.subcategory, row.line_item)}
            expandedKey={expandedLineItem}
          >
            {loadingBreakdown ? (
              <p role="status">Loading yearly breakdown…</p>
            ) : yearlyBreakdown.length ? (
              <dl className="grid gap-x-6 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
                {yearlyBreakdown.map(({ year, value }) => (
                  <div key={year} className="flex justify-between gap-2 border-b border-ed-rule py-2 text-xs">
                    <dt>{year}</dt>
                    <dd className={`font-mono font-medium ${value < 0 ? 'text-ed-error' : ''}`}>{formatCurrency(value)}</dd>
                  </div>
                ))}
              </dl>
            ) : <p>No yearly data available.</p>}
          </TreasuryTable>
        </ReportPanel>
      </main>
      <Footer />
    </>
  )
}

export default TreasuryAllTime
