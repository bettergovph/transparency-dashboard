import { Fragment, useState, useEffect } from 'react'
import { Helmet } from '@dr.pogodin/react-helmet'
import {
  TrendingUp, MapPin, Building2, Calendar, ChartPie, Info, ChevronDown, ChevronRight,
  Wallet, Table2, Percent, LandPlot
} from 'lucide-react'
import PageMasthead from '@/components/PageMasthead'
import Summary from '@/components/Summary'
import { CsvButton, RevenueStatus, ReportPanel, RankedBars } from './revenue/RevenueControls'
import { axisCurrency, chartColors, formatCurrency } from './revenue/chart'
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
interface RegionData {
  region: string
  total: number
  count: number
  average: number
}

interface AreaByYearData {
  region: string
  area: string
  year: number
  total: number
  count: number
  average: number
}

interface MonthlyData {
  year: number
  month: string
  month_num: number
  total: number
  count: number
}

interface YearlyData {
  year: number
  total: number
  count: number
  average: number
}

interface RegionByYearData {
  region: string
  values: { year: number; total: number; count: number }[]
}

interface RegionByMonthData {
  region: string
  months: { month: string; month_num: number; total: number; count: number; average: number }[]
}

interface GAARegionData {
  region: string
  gaa: number
}

interface GAAYearData {
  year: number
  regions: GAARegionData[]
}

interface GAAData {
  metadata: {
    title: string
    description: string
    generated_at: string
    years_covered: string
    total_years: number
    source: string
    note: string
  }
  data: GAAYearData[]
}

const BIRDashboard = () => {
  const [areaByYear, setAreaByYear] = useState<AreaByYearData[]>([])
  const [monthlyTimeSeries, setMonthlyTimeSeries] = useState<MonthlyData[]>([])
  const [totalByYear, setTotalByYear] = useState<YearlyData[]>([])
  const [regionByYear, setRegionByYear] = useState<RegionByYearData[]>([])
  const [regionByMonth, setRegionByMonth] = useState<RegionByMonthData[]>([])
  const [gaaData, setGaaData] = useState<GAAData | null>(null)
  const [nationalBudget, setNationalBudget] = useState<{ year: number; amount: number }[]>([])
  const [isLoading, setIsLoading] = useState(true)

  // Filters
  const [selectedRegion, setSelectedRegion] = useState<string>('All Regions')
  const [selectedYear, setSelectedYear] = useState<number>(2024)
  const topN = 10

  // Available years
  const [availableYears, setAvailableYears] = useState<number[]>([])

  // Expanded regions for drill-down
  const [expandedRegions, setExpandedRegions] = useState<Set<string>>(new Set())

  const selectRegion = (region: string) => {
    setSelectedRegion(region)
    setExpandedRegions(new Set(region === 'All Regions' ? [] : [region]))
  }

  useEffect(() => {
    const loadData = async () => {
      try {

        const [
          areaYearRes,
          monthlyRes,
          yearRes,
          regionYearRes,
          regionMonthRes,
          gaaRes,
          nationalTotals
        ] = await Promise.all([
          fetch('/data/bir/aggregates/area_by_year.json'),
          fetch('/data/bir/aggregates/monthly_time_series.json'),
          fetch('/data/bir/aggregates/total_by_year.json'),
          fetch('/data/bir/aggregates/region_by_year.json'),
          fetch('/data/bir/aggregates/region_by_month.json'),
          fetch('/data/bir/aggregates/gaa_by_region.json'),
          fetch('/data/gaa/aggregates/yearly_totals.json')
            .then(response => response.json())
            .then(result => result.data ?? [])
            .catch(() => [])
        ])

        const areaYearData = await areaYearRes.json()
        const monthlyData = await monthlyRes.json()
        const yearData = await yearRes.json()
        const regionYearData = await regionYearRes.json()
        const regionMonthData = await regionMonthRes.json()
        const gaaDataRes = await gaaRes.json()

        setAreaByYear(areaYearData.data)
        setMonthlyTimeSeries(monthlyData.data)
        setTotalByYear(yearData.data)
        setRegionByYear(regionYearData.data)
        setRegionByMonth(regionMonthData.data)
        setGaaData(gaaDataRes)
        setNationalBudget(nationalTotals)

        const years = yearData.data.map((y: YearlyData) => y.year).sort((a: number, b: number) => b - a)
        setAvailableYears(years)
        if (years.length > 0) {
          setSelectedYear(years[0])
        }

        setIsLoading(false)
      } catch (error) {
        console.error('Error loading BIR data:', error)
        setIsLoading(false)
      }
    }
    loadData()
  }, [])

  // Calculate summary statistics (year-aware)
  const yearData = totalByYear.find(y => y.year === selectedYear)
  const grandTotal = yearData?.total || 0

  // Region-specific data when a region is selected
  const selectedRegionData = regionByYear.find(r => r.region === selectedRegion)
  const regionYearValue = selectedRegionData?.values.find(v => v.year === selectedYear)
  const regionTotal = regionYearValue?.total || 0

  // Get GAA (National Budget) for selected region and year
  const getGAAForRegion = (region: string, year: number): number => {
    if (!gaaData) return 0
    const yearData = gaaData.data.find(d => d.year === year)
    if (!yearData) return 0
    const regionData = yearData.regions.find(r => r.region === region)
    return regionData?.gaa || 0
  }

  const regionGAA = getGAAForRegion(selectedRegion, selectedYear)
  const collectionEfficiency = regionGAA > 0 ? (regionTotal / (regionGAA / 1_000_000)) * 100 : 0

  const yearRegionData = regionByYear
    .map(r => {
      const yearValue = r.values.find(v => v.year === selectedYear)
      return yearValue ? {
        region: r.region,
        total: yearValue.total,
        count: yearValue.count,
        average: yearValue.total / yearValue.count
      } : null
    })
    .filter((r): r is RegionData => r !== null)
    .sort((a, b) => b.total - a.total)

  const totalRegions = yearRegionData.length
  const national = selectedRegion === 'All Regions'
  const yearAreas = areaByYear.filter(a => a.year === selectedYear)
  const filteredRegionData = national ? yearRegionData : yearRegionData.filter(r => r.region === selectedRegion)
  const filteredAreaData = yearAreas
    .filter(row => national || row.region === selectedRegion)
    .sort((a, b) => b.total - a.total)
    .slice(0, topN)

  const yearMonthlyData = monthlyTimeSeries.filter(m => m.year === selectedYear)

  // The regional monthly source groups each month across all reporting years.
  const regionMonths = [...(regionByMonth.find(r => r.region === selectedRegion)?.months ?? [])]
    .sort((a, b) => a.month_num - b.month_num)
  const filteredMonthlyData = national
    ? yearMonthlyData
    : regionMonths.map(row => ({ ...row, total: row.total / availableYears.length }))

  const regionShares = yearRegionData.slice(0, 4).map(({ region, total }) => ({ region, total }))
  if (yearRegionData.length > 4) {
    regionShares.push({
      region: 'Other regions',
      total: yearRegionData.slice(4).reduce((sum, row) => sum + row.total, 0)
    })
  }
  const years = `${availableYears.at(-1)}–${availableYears[0]}`
  const trend = [...(national ? totalByYear : selectedRegionData?.values ?? [])]
    .sort((a, b) => a.year - b.year)
    .map(({ year, total }) => {
      // The regional file has partial coverage in 2020–21. Compare national
      // collections with full GAA totals (thousands), regional ones with pesos.
      const budgetMillions = national
        ? (nationalBudget.find(row => row.year === year)?.amount ?? 0) / 1_000
        : getGAAForRegion(selectedRegion, year) / 1_000_000
      return { year, total, gaa: budgetMillions || null }
    })

  const formatCurrencyInMillions = (value: number) =>
    `₱${value.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}M`

  // Toggle region expansion
  const toggleRegion = (regionName: string) => {
    const newExpanded = new Set(expandedRegions)
    if (newExpanded.has(regionName)) {
      newExpanded.delete(regionName)
    } else {
      newExpanded.add(regionName)
    }
    setExpandedRegions(newExpanded)
  }

  // Get areas for a specific region and year
  const getAreasForRegion = (regionName: string) => {
    return areaByYear
      .filter(a => a.region === regionName && a.year === selectedYear)
      .sort((a, b) => b.total - a.total)
  }

  const downloadCSV = () => {
    let csvContent = ''
    if (national) {
      csvContent = 'Region,Year,Total Collection (Millions),Number of Records\n'
      yearRegionData.forEach(row => {
        csvContent += `"${row.region}",${selectedYear},${row.total.toFixed(2)},${row.count}\n`
      })
    } else {
      csvContent = 'Region,Area,Year,Total Collection (Millions),Number of Records,Average\n'
      getAreasForRegion(selectedRegion).forEach(row => {
        csvContent += `"${row.region}","${row.area}",${row.year},${row.total.toFixed(2)},${row.count},${row.average.toFixed(2)}\n`
      })
    }

    // Create blob and download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    const url = URL.createObjectURL(blob)

    link.setAttribute('href', url)
    const filename = selectedRegion === 'All Regions'
      ? `BIR_Tax_Collection_All_Regions_${selectedYear}.csv`
      : `BIR_Tax_Collection_${selectedRegion.replace(/[^a-zA-Z0-9]/g, '_')}_${selectedYear}.csv`
    link.setAttribute('download', filename)
    link.style.visibility = 'hidden'

    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  if (isLoading || !availableYears.length) {
    return (
      <>
        <Navigation />
        <RevenueStatus loading={isLoading}>Loading tax collections…</RevenueStatus>
        <Footer />
      </>
    )
  }

  return (
    <>
      <Helmet>
        <title>BIR tax collections · BetterGov.ph</title>
        <meta name="description" content="Explore Philippine tax collection data by region, area, and time period. Interactive visualizations for transparency and accountability." />
      </Helmet>

      <Navigation />
      <PageMasthead
        eyebrow="Bureau of Internal Revenue"
        meta={years}
        title="BIR tax collections"
        description="Explore collections by region and district, and compare them with the national budget."
      />
      <main className="page-width space-y-6 py-6 sm:pb-12">
        <div className="flex flex-wrap items-end gap-3 max-sm:[&>button]:w-full lg:gap-5">
          <div className="w-full lg:w-auto" role="group" aria-labelledby="year-label">
            <span className="eyebrow mb-1 block" id="year-label">Year</span>
            <div className="flex divide-x divide-ed-rule-strong border border-ed-rule-strong">
              {availableYears.map(year => (
                <button
                  key={year}
                  className={`min-h-11 flex-1 px-2 text-sm font-semibold sm:px-4 ${selectedYear === year
                    ? 'bg-ed-navy text-white'
                    : 'bg-ed-paper-2 text-ed-navy-ink hover:bg-ed-navy-tint'}`}
                  aria-pressed={selectedYear === year}
                  onClick={() => setSelectedYear(year)}
                >
                  {year}
                </button>
              ))}
            </div>
          </div>
          <label className="w-full min-w-0 sm:w-auto sm:flex-1">
            <span className="eyebrow mb-1 block">Region or service</span>
            <select
              id="region-select"
              className="input h-[46px] truncate text-sm font-medium"
              value={selectedRegion}
              onChange={event => selectRegion(event.target.value)}
            >
              <option value="All Regions">All regions</option>
              {yearRegionData.map(({ region, total }, index) => (
                <option key={region} value={region}>{index + 1}. {region} · {formatCurrency(total)}</option>
              ))}
            </select>
          </label>
          <CsvButton onClick={downloadCSV} />
        </div>

        <div className="flex items-start gap-3 border border-ed-rule-strong border-l-4 border-l-ed-navy bg-ed-paper-2 p-4 text-sm leading-relaxed">
          <Info className="mt-0.5 size-4 shrink-0 text-ed-navy" aria-hidden="true" />
          <p>
            <strong>Coverage</strong> excludes tax refunds and collections outside the BIR.
            The Large Taxpayers Service appears separately because it serves taxpayers nationwide and lacks a regional breakdown.
            Sulu counts under Region IX from 2025 and under BARMM in earlier years.
          </p>
        </div>

        {national ? (
          <Summary className="max-md:grid-cols-2 max-md:[&>div:first-child]:col-span-2" items={[
            { label: `National collections · ${selectedYear}`, value: formatCurrency(grandTotal, 3), detail: formatCurrencyInMillions(grandTotal), icon: Wallet },
            { label: 'Reporting units', value: totalRegions, detail: 'Regions and services', icon: MapPin },
            { label: 'Collection areas', value: yearAreas.length, detail: 'Tax districts', icon: Building2 },
          ]} />
        ) : (
          <Summary className="max-xl:grid-cols-2 max-xl:[&>div:first-child]:col-span-2" items={[
            { label: `Collections · ${selectedYear}`, value: formatCurrency(regionTotal), detail: selectedRegion, icon: Wallet },
            { label: 'Regional budget', value: regionGAA ? formatCurrency(regionGAA / 1_000_000) : '—', detail: 'General Appropriations Act', icon: LandPlot },
            { label: 'Collection ratio', value: regionGAA ? `${collectionEfficiency.toFixed(2)}%` : '—', detail: 'Collections as a share of budget', icon: Percent },
            { label: 'National share', value: `${(regionTotal / grandTotal * 100).toFixed(2)}%`, detail: 'Share of BIR collections', icon: ChartPie },
            { label: 'Collection areas', value: getAreasForRegion(selectedRegion).length, detail: 'Tax districts', icon: Building2 },
          ]} />
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <ReportPanel
            title="Tax collections and budget"
            icon={TrendingUp}
            description={`${national ? 'National' : selectedRegion} · ${years}`}
          >
            <div className="p-3 sm:p-5">
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={trend} margin={{ right: 15 }}>
                  <CartesianGrid stroke="#dbe3ef" vertical={false} />
                  <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={axisCurrency} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={value => formatCurrency(Number(value))} />
                  <Legend wrapperStyle={{ fontSize: 13 }} />
                  <Line dataKey="total" stroke={chartColors[0]} strokeWidth={2.5} name="Tax collections" isAnimationActive={false} />
                  {trend.some(item => item.gaa) && (
                    <Line dataKey="gaa" stroke={chartColors[1]} strokeWidth={2.5} name="GAA budget" strokeDasharray="5 4" isAnimationActive={false} />
                  )}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </ReportPanel>
          {national ? (
            <ReportPanel
              title={`Regional shares in ${selectedYear}`}
              icon={ChartPie}
              description="Percentage of national collections"
            >
              <div className="flex flex-col items-center gap-3 p-4 sm:flex-row lg:flex-col xl:flex-row">
                <div className="w-full sm:w-2/5 lg:w-full xl:w-2/5">
                  <ResponsiveContainer width="100%" height={270}>
                    <PieChart>
                      <Pie
                        data={regionShares}
                        dataKey="total"
                        nameKey="region"
                        outerRadius="92%"
                        innerRadius="60%"
                        isAnimationActive={false}
                      >
                        {regionShares.map(({ region }, index) => <Cell key={region} fill={chartColors[index]} />)}
                      </Pie>
                      <Tooltip formatter={value => formatCurrency(Number(value))} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <dl className="w-full grow divide-y divide-ed-rule text-sm sm:w-3/5 lg:w-full xl:w-3/5">
                  {regionShares.map(({ region, total }, index) => (
                    <div className="flex items-center justify-between gap-2 py-2" key={region}>
                      <dt className="flex items-center gap-2">
                        <span className="size-2 shrink-0" style={{ backgroundColor: chartColors[index] }} />
                        {region}
                      </dt>
                      <dd className="font-mono text-xs font-medium">{(total / grandTotal * 100).toFixed(1)}%</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </ReportPanel>
          ) : (
            <ReportPanel
              title="Monthly collection pattern"
              icon={Calendar}
              description={`Totals for each month across ${years}`}
            >
              <div className="p-3 sm:p-5">
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={regionMonths}>
                    <CartesianGrid stroke="#dbe3ef" vertical={false} />
                    <XAxis dataKey="month" tickFormatter={month => month.slice(0, 3)} tick={{ fontSize: 11 }} />
                    <YAxis tickFormatter={axisCurrency} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={value => formatCurrency(Number(value))} />
                    <Bar dataKey="total" fill={chartColors[0]} name="Collections" isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ReportPanel>
          )}
          <ReportPanel
            title={national ? `Monthly collections in ${selectedYear}` : 'Average monthly collections'}
            icon={TrendingUp}
            description={national ? 'National tax collections by month' : `Monthly averages across ${years} for ${selectedRegion}`}
            className={national ? 'lg:col-span-2' : ''}
          >
            <div className="p-3 sm:p-5">
              <ResponsiveContainer width="100%" height={national ? 280 : 400}>
                <LineChart data={filteredMonthlyData} margin={{ right: 14 }}>
                  <CartesianGrid stroke="#dbe3ef" vertical={false} />
                  <XAxis dataKey="month" tickFormatter={month => month.slice(0, 3)} tick={{ fontSize: 11 }} />
                  <YAxis tickFormatter={axisCurrency} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={value => formatCurrency(Number(value))} />
                  <Line dataKey="total" name="Collections" stroke={chartColors[0]} strokeWidth={2.5} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </ReportPanel>
          {national && (
            <ReportPanel
              title={`Tax collections by region in ${selectedYear}`}
              description="Select a region to explore its collections."
              icon={MapPin}
            >
              <RankedBars
                items={filteredRegionData.map(({ region, total }) => ({ label: region, value: total }))}
                onSelect={region => {
                  selectRegion(region)
                  const control = document.getElementById('region-select')
                  control?.focus()
                  control?.scrollIntoView({ block: 'center' })
                }}
              />
            </ReportPanel>
          )}
          <ReportPanel
            title={`Top collection areas in ${selectedYear}`}
            description={national ? 'Highest collections nationwide' : selectedRegion}
            icon={Building2}
          >
            <RankedBars items={filteredAreaData.map(({ area, total }) => ({ label: area, value: total }))} />
          </ReportPanel>
        </div>

        <ReportPanel
          title={`Regional summary in ${selectedYear}`}
          description={
            <>
              Select a region to see its districts. A dash means no budget figure is available.
              <span className="lg:hidden"> Scroll sideways for more columns.</span>
            </>
          }
          icon={Table2}
        >
          <div className="overflow-x-auto" role="region" aria-label="Regional collections" tabIndex={0}>
            <table className="min-w-full text-sm whitespace-nowrap max-sm:text-xs max-sm:[&_td]:px-2 max-sm:[&_th]:px-2">
              <thead>
                <tr>
                  <th scope="col" className="px-3 py-3 text-left">Rank</th>
                  <th scope="col" className="px-3 py-3 text-left">Region or area</th>
                  <th scope="col" className="px-3 py-3 text-right">Collections</th>
                  <th scope="col" className="px-3 py-3 text-right">GAA budget</th>
                  <th scope="col" className="px-3 py-3 text-right">Collection ratio</th>
                  <th scope="col" className="px-3 py-3 text-right">National share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ed-rule">
                {filteredRegionData.map(region => {
                  const isExpanded = expandedRegions.has(region.region)
                  const rank = yearRegionData.indexOf(region) + 1
                  const budget = getGAAForRegion(region.region, selectedYear) / 1_000_000
                  const Icon = isExpanded ? ChevronDown : ChevronRight
                  return (
                    <Fragment key={region.region}>
                      <tr
                        className="cursor-pointer hover:bg-ed-paper-2"
                        onClick={() => toggleRegion(region.region)}
                      >
                        <td className="px-3 py-2 font-mono text-xs">{rank}</td>
                        <th scope="row" className="px-3 text-left font-semibold whitespace-normal">
                          <button
                            aria-expanded={isExpanded}
                            className="flex min-h-11 w-[clamp(7.5rem,40vw,18rem)] items-center gap-1 py-2 text-left text-ed-navy hover:underline sm:gap-2"
                          >
                            <Icon className="size-4 shrink-0" aria-hidden="true" />
                            {region.region}
                          </button>
                        </th>
                        <td className="px-3 py-2 text-right font-mono font-medium">{formatCurrency(region.total)}</td>
                        <td className="px-3 py-2 text-right font-mono">{budget ? formatCurrency(budget) : '—'}</td>
                        <td className="px-3 py-2 text-right font-mono">{budget ? `${(region.total / budget * 100).toFixed(2)}%` : '—'}</td>
                        <td className="px-3 py-2 text-right font-mono">{(region.total / grandTotal * 100).toFixed(2)}%</td>
                      </tr>
                      {isExpanded && getAreasForRegion(region.region).map((area, index) => (
                        <tr key={area.area} className="bg-ed-paper-2">
                          <td className="px-3 py-2 font-mono text-xs">{rank}.{index + 1}</td>
                          <th scope="row" className="py-2 pr-3 pl-10 text-left font-normal whitespace-normal">{area.area}</th>
                          <td className="px-3 py-2 text-right font-mono">{formatCurrency(area.total)}</td>
                          <td className="px-3 py-2 text-right">—</td>
                          <td className="px-3 py-2 text-right">—</td>
                          <td className="px-3 py-2 text-right font-mono">{(area.total / grandTotal * 100).toFixed(2)}%</td>
                        </tr>
                      ))}
                    </Fragment>
                  )
                })}
              </tbody>
              <tfoot className="border-t border-ed-rule-strong bg-ed-paper-2 font-semibold">
                <tr>
                  <th scope="row" colSpan={2} className="px-3 py-3 text-left">National total</th>
                  <td className="px-3 py-3 text-right font-mono">{formatCurrency(grandTotal)}</td>
                  <td className="px-3 py-3 text-right">—</td>
                  <td className="px-3 py-3 text-right">—</td>
                  <td className="px-3 py-3 text-right font-mono">100.00%</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </ReportPanel>
      </main>
      <Footer />
    </>
  )
}

export default BIRDashboard
