import { useState, useEffect } from 'react'
import { Helmet } from '@dr.pogodin/react-helmet'
import { ArrowUpRight, ChevronDown, ChevronUp } from 'lucide-react'
import PageMasthead from '@/components/PageMasthead'
import { RevenueStatus } from './revenue/RevenueControls'
import { TreasuryNavigation, TreasuryTrend } from './revenue/TreasuryControls'
import { axisCurrency, chartColors, formatCurrency, preliminaryYear } from './revenue/chart'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer
} from 'recharts'
import Navigation from './Navigation'
import Footer from './Footer'

interface TreasuryRecord {
  year: number
  month: string
  category: string
  subcategory: string
  line_item: string
  value: number
}

interface LineItemTrend {
  name: string
  data: { year: number; total: number }[]
}

interface ChartDataPoint {
  year: number
  [key: string]: string | number
}

interface RevenueSubcategory {
  name: string
  lineItems: LineItemTrend[]
  chartData: ChartDataPoint[]
  latestTotals: { name: string; total: number }[]
  total: number
}

interface LineItemRow {
  category: string
  subcategory: string
  line_item: string
  total: number
}

interface SpecificItemConfig {
  label: string
  category: string
  subcategory: string
  line_item: string
}

interface BreakdownProps {
  chartData: ChartDataPoint[]
  lineItems: LineItemTrend[]
  latestTotals: { name: string; total: number }[]
  total: number
  latestYear: number
  onSelect: (name: string, total: number) => void
}

function BreakdownChart({ chartData, lineItems, latestTotals, total, latestYear, onSelect }: BreakdownProps) {
  const combined = latestTotals.reduce((sum, item) => sum + item.total, 0)
  const overlapping = total > 0 && Math.round(combined / total * 1000) > 1000
  const colorFor = (name: string) => {
    const index = lineItems.findIndex(item => item.name === name)
    return index < 0 ? '#9fb2cc' : chartColors[index % chartColors.length]
  }
  return (
    <div className="p-3 sm:p-5">
      <ResponsiveContainer width="100%" height={200}>
        <LineChart data={chartData} margin={{ top: 5, right: 16, bottom: 8 }}>
          <CartesianGrid stroke="#dbe3ef" vertical={false} />
          <XAxis dataKey="year" tick={{ fontSize: 11 }} minTickGap={20} />
          <YAxis tickFormatter={axisCurrency} tick={{ fontSize: 11 }} />
          <Tooltip formatter={value => formatCurrency(Number(value))} contentStyle={{ fontSize: 12 }} />
          {lineItems.map(item => (
            <Line
              key={item.name}
              dataKey={item.name}
              stroke={colorFor(item.name)}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
      <p className="eyebrow mt-2 border-b border-ed-rule pb-2">{latestYear} breakdown</p>
      {overlapping && (
        <p className="border-b border-ed-rule py-2 text-xs leading-relaxed text-ed-ink-2">
          Some line items overlap. Shares use the Treasury’s reported total and can add up to more than 100%.
        </p>
      )}
      {latestTotals.map(item => (
        <button
          key={item.name}
          className="flex min-h-11 w-full items-center gap-2 border-b border-ed-rule py-2 text-left text-sm hover:bg-ed-paper-2 last:border-0"
          onClick={() => onSelect(item.name, item.total)}
          aria-haspopup="dialog"
        >
          <span className="size-2 shrink-0" style={{ backgroundColor: colorFor(item.name) }} />
          <span className="grow text-ed-navy">{item.name}</span>
          <span className="text-right text-xs text-ed-ink-2 tabular-nums">{total ? ((item.total / total) * 100).toFixed(1) : 0}%</span>
          <span className="min-w-20 text-right font-medium tabular-nums">{formatCurrency(item.total)}</span>
        </button>
      ))}
    </div>
  )
}

const TreasuryOverview = () => {
  const [data, setData] = useState<TreasuryRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [latestYear, setLatestYear] = useState<number>(2024)
  const [availableYears, setAvailableYears] = useState<number[]>([])
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['rev-0']))
  const [selectedLineItem, setSelectedLineItem] = useState<LineItemRow | null>(null)
  const [selectedMetric, setSelectedMetric] = useState<SpecificItemConfig | null>(null)

  const toggleSection = (key: string) => {
    const newExpanded = new Set(expandedSections)
    if (newExpanded.has(key)) {
      newExpanded.delete(key)
    } else {
      newExpanded.add(key)
    }
    setExpandedSections(newExpanded)
  }

  const handleLineItemClick = (category: string, subcategory: string, lineItem: string, total: number) => {
    setSelectedLineItem({ category, subcategory, line_item: lineItem, total })
  }

  const getHistoricalData = (row: LineItemRow) => {
    const availableYears = [...new Set(data.map(r => r.year))].sort((a, b) => a - b)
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

    return historicalData
  }

  useEffect(() => {
    const loadData = async () => {
      try {
        const response = await fetch('/data/treasury/cor_data.csv')
        const csvText = await response.text()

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
        const years = [...new Set(records.map(r => r.year))].sort((a, b) => b - a)
        setAvailableYears(years)
        if (years.length > 0) setLatestYear(years[0])
        setIsLoading(false)
      } catch (error) {
        console.error('Error loading treasury data:', error)
        setIsLoading(false)
      }
    }
    loadData()
  }, [])

  const convertToChartData = (trends: LineItemTrend[]): ChartDataPoint[] => {
    const allYears = new Set<number>()
    trends.forEach(trend => trend.data.forEach(d => allYears.add(d.year)))
    const sortedYears = Array.from(allYears).sort((a, b) => a - b)

    return sortedYears.map(year => {
      const point: ChartDataPoint = { year }
      trends.forEach(trend => {
        const yearData = trend.data.find(d => d.year === year)
        point[trend.name] = yearData?.total || 0
      })
      return point
    })
  }

  const getLineItemTrends = (category: string, subcategory?: string): LineItemTrend[] => {
    const filteredData = data.filter(r => {
      if (subcategory === '') return r.category === category && r.subcategory === '' && r.line_item !== ''
      if (subcategory) return r.category === category && r.subcategory === subcategory && r.line_item !== ''
      return r.category === category && r.subcategory !== '' && r.line_item === ''
    })

    const items = [...new Set(filteredData.map(r => subcategory !== undefined ? r.line_item : r.subcategory))]
    const years = [...new Set(data.map(r => r.year))].sort((a, b) => a - b)

    return items.map(item => {
      const itemData = years.map(year => {
        const yearData = data.filter(r => {
          if (subcategory === '') return r.year === year && r.category === category && r.subcategory === '' && r.line_item === item
          if (subcategory) return r.year === year && r.category === category && r.subcategory === subcategory && r.line_item === item
          return r.year === year && r.category === category && r.subcategory === item && r.line_item === ''
        })
        const total = yearData.reduce((sum, r) => sum + r.value, 0)
        return { year, total }
      }).filter(d => d.total > 0)

      return { name: item, data: itemData }
    }).filter(item => item.data.length > 0)
  }

  const getLatestYearTotals = (category: string, subcategory?: string) => {
    const filteredData = data.filter(r => {
      if (subcategory === '') return r.year === latestYear && r.category === category && r.subcategory === '' && r.line_item !== ''
      if (subcategory) return r.year === latestYear && r.category === category && r.subcategory === subcategory && r.line_item !== ''
      return r.year === latestYear && r.category === category && r.subcategory !== '' && r.line_item === ''
    })

    const items = [...new Set(filteredData.map(r => subcategory !== undefined ? r.line_item : r.subcategory))]
    return items.map(item => {
      const total = filteredData
        .filter(r => subcategory !== undefined ? r.line_item === item : r.subcategory === item)
        .reduce((sum, r) => sum + r.value, 0)
      return { name: item, total }
    }).sort((a, b) => b.total - a.total)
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

  // Detail rows can overlap or round differently. Sum the monthly parent rows.
  const reportedTotal = (category: string, subcategory = '') => data
    .filter(row => row.year === latestYear && row.category === category && row.subcategory === subcategory && !row.line_item)
    .reduce((sum, row) => sum + row.value, 0)

  // Get all revenue subcategories
  const revenueSubcategories = [...new Set(data.filter(r => r.category === 'Revenues' && r.subcategory !== '').map(r => r.subcategory))]
  const revenueData: RevenueSubcategory[] = revenueSubcategories.map(subcat => {
    const lineItems = getLineItemTrends('Revenues', subcat)
    const chartData = convertToChartData(lineItems)
    const latestTotals = getLatestYearTotals('Revenues', subcat)
    const total = reportedTotal('Revenues', subcat)
    return { name: subcat, lineItems, chartData, latestTotals, total }
  })

  // Specific line items to expose as individual charts
  const specificItems: SpecificItemConfig[] = [
    { label: 'Bureau of Internal Revenue', category: 'Revenues', subcategory: 'Tax Revenues', line_item: 'BIR' },
    { label: 'Bureau of Customs', category: 'Revenues', subcategory: 'Tax Revenues', line_item: 'BOC' },
    { label: 'Allotment to LGUs', category: 'Expenditures', subcategory: '', line_item: 'Allotment to LGUs' },
    { label: 'Interest payments', category: 'Expenditures', subcategory: '', line_item: 'Interest Payments' },
    { label: 'Tax expenditures', category: 'Expenditures', subcategory: '', line_item: 'Tax Expenditures' },
    { label: 'Subsidy', category: 'Expenditures', subcategory: '', line_item: 'Subsidy' },
    { label: 'External financing', category: 'Financing', subcategory: 'External (Net)', line_item: '' },
    { label: 'Domestic financing', category: 'Financing', subcategory: 'Domestic (Net)', line_item: '' },
    { label: 'Surplus or deficit', category: 'Surplus/(-)Deficit', subcategory: '', line_item: '' },
  ]

  // Helper to match category with variations (e.g., Surplus/(-)Deficit vs Surplus/(Deficit))
  const matchCategory = (recordCategory: string, configCategory: string) => {
    if (recordCategory === configCategory) return true
    // Handle Surplus/Deficit variations
    if (configCategory === 'Surplus/(-)Deficit') {
      return recordCategory === 'Surplus/Deficit' || recordCategory === 'Surplus/(Deficit)'
    }
    return false
  }

  const getSpecificItemTrend = (config: SpecificItemConfig) => {
    const years = [...new Set(data.map(r => r.year))].sort((a, b) => a - b)
    return years.map(year => {
      const yearData = data.filter(r => {
        if (config.line_item) {
          return r.year === year && matchCategory(r.category, config.category) && r.subcategory === config.subcategory && r.line_item === config.line_item
        } else if (config.subcategory) {
          return r.year === year && matchCategory(r.category, config.category) && r.subcategory === config.subcategory && r.line_item === ''
        } else {
          return r.year === year && matchCategory(r.category, config.category) && r.subcategory === '' && r.line_item === ''
        }
      })
      const total = yearData.reduce((sum, r) => sum + r.value, 0)
      return { year, total }
    }).filter(d => d.total !== 0 || config.category === 'Surplus/(-)Deficit')
  }

  const expenditureLineItems = getLineItemTrends('Expenditures', '')
  const expenditureChartData = convertToChartData(expenditureLineItems)
  const expenditureLatestTotals = getLatestYearTotals('Expenditures', '')
  const totalExpenditures = reportedTotal('Expenditures')

  return (
    <>
      <Helmet>
        <title>Treasury cash operations · BetterGov.ph</title>
      </Helmet>

      <Navigation />
      <PageMasthead
        eyebrow="Bureau of the Treasury"
        meta={`${availableYears.at(-1)}–${latestYear}`}
        title="Treasury cash operations"
        description="Track how much the Philippine government collected, spent and borrowed each year."
      />
      <main className="page-width space-y-6 py-6 sm:pb-12">
        <TreasuryNavigation years={availableYears} />
        <section>
          <h2 className="text-2xl font-semibold">Key fiscal indicators</h2>
          <p className="mt-1 mb-4 text-sm text-ed-ink-2">
            Figures show {latestYear === preliminaryYear && 'preliminary '}{latestYear} totals. Select a chart to see its yearly values.
          </p>
          <div className="grid gap-px border border-ed-rule bg-ed-rule md:grid-cols-2 xl:grid-cols-3">
            {specificItems.map(config => {
              const trend = getSpecificItemTrend(config)
              const latestTotal = trend.find(point => point.year === latestYear)?.total ?? 0
              return (
                <div
                  key={config.label}
                  className="group min-w-0 cursor-pointer bg-white p-4 hover:bg-ed-paper-2 sm:p-5"
                  onClick={() => setSelectedMetric(config)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="eyebrow">
                      {config.category.includes('Surplus') ? 'Fiscal balance' : config.category}
                      {config.subcategory && ` · ${config.subcategory}`}
                    </span>
                    <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-ed-navy" />
                  </div>
                  <h3 className="mt-2 text-lg font-semibold">
                    <button
                      className="text-left group-hover:text-ed-navy"
                      aria-haspopup="dialog"
                    >
                      {config.label}
                    </button>
                  </h3>
                  <p className={`mt-1 font-display text-3xl font-bold tracking-tight tabular-nums ${latestTotal < 0 ? 'text-ed-error' : ''}`}>
                    {formatCurrency(latestTotal)}
                  </p>
                  <ResponsiveContainer width="100%" height={130}>
                    <LineChart data={trend} margin={{ top: 12, right: 14 }}>
                      <CartesianGrid stroke="#dbe3ef" vertical={false} />
                      <XAxis dataKey="year" type="number" domain={['dataMin', 'dataMax']} tick={{ fontSize: 11 }} tickLine={false} />
                      <YAxis tickFormatter={axisCurrency} tickCount={3} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <Tooltip formatter={value => formatCurrency(Number(value))} contentStyle={{ fontSize: 12 }} />
                      <Line
                        dataKey="total"
                        name="Total"
                        stroke={chartColors[0]}
                        strokeWidth={2}
                        dot={false}
                        isAnimationActive={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )
            })}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section>
            <h2 className="mb-4 text-2xl font-semibold">Revenue breakdown</h2>
            <div className="space-y-3">
              {revenueData.map((category, index) => {
                const key = `rev-${index}`
                const expanded = expandedSections.has(key)
                return (
                  <div key={category.name} className="border border-ed-rule">
                    <button
                      className="flex min-h-12 w-full items-center gap-3 bg-ed-paper-2 px-4 py-3 text-left text-sm hover:bg-ed-navy-tint"
                      aria-expanded={expanded}
                      onClick={() => toggleSection(key)}
                    >
                      <span className="grow font-semibold text-ed-navy">{category.name}</span>
                      <span className="font-medium tabular-nums">{formatCurrency(category.total)}</span>
                      {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                    </button>
                    {expanded && (
                      <BreakdownChart
                        {...category}
                        latestYear={latestYear}
                        onSelect={(name, total) => handleLineItemClick('Revenues', category.name, name, total)}
                      />
                    )}
                  </div>
                )
              })}
            </div>
          </section>
          <section>
            <h2 className="mb-4 text-2xl font-semibold">Expenditure breakdown</h2>
            <div className="border border-ed-rule">
              <div className="flex min-h-12 items-center justify-between bg-ed-paper-2 px-4 py-3 text-sm font-semibold">
                <span>Expenditures</span>
                <span>{formatCurrency(totalExpenditures)}</span>
              </div>
              <BreakdownChart
                chartData={expenditureChartData}
                lineItems={expenditureLineItems}
                latestTotals={expenditureLatestTotals}
                total={totalExpenditures}
                latestYear={latestYear}
                onSelect={(name, total) => handleLineItemClick('Expenditures', '', name, total)}
              />
            </div>
          </section>
        </div>
      </main>
      <Footer />
      {selectedMetric && (
        <TreasuryTrend
          title={selectedMetric.label}
          context={[selectedMetric.category.includes('Surplus') ? 'Fiscal balance' : selectedMetric.category, selectedMetric.subcategory].filter(Boolean).join(' · ')}
          data={getSpecificItemTrend(selectedMetric)}
          onDismiss={() => setSelectedMetric(null)}
        />
      )}
      {selectedLineItem && (
        <TreasuryTrend
          title={selectedLineItem.line_item}
          context={[selectedLineItem.category, selectedLineItem.subcategory].filter(Boolean).join(' · ')}
          data={getHistoricalData(selectedLineItem)}
          onDismiss={() => setSelectedLineItem(null)}
        />
      )}
    </>
  )
}

export default TreasuryOverview
