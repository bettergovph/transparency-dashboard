import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Helmet } from '@dr.pogodin/react-helmet'
import { ArrowRight, Calendar, MapPin, HardHat, Wallet, TrendingUp } from 'lucide-react'
import { XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, LineChart, Line, Area, AreaChart } from 'recharts'
import Navigation from '../Navigation'
import Footer from '../Footer'
import PageMasthead from '@/components/PageMasthead'
import Summary from '@/components/Summary'
import type { DPWHCategoryAggregate, DPWHRegionAggregate, DPWHStatusAggregate } from '@/types/dpwh'
import DPWHRankings from './DPWHRankings'
import { formatCompact, formatCurrency, formatNumber, loadAggregate, statusColors } from './dpwhData'

interface YearData {
  year: string
  project_count: number
  total_budget: number
  avg_progress: number
  statuses: Record<string, number>
}

async function loadOverview() {
  const [years, regions, statuses, categories] = await Promise.all([
    loadAggregate<YearData>('years'),
    loadAggregate<DPWHRegionAggregate>('regions'),
    loadAggregate<DPWHStatusAggregate>('statuses'),
    loadAggregate<DPWHCategoryAggregate>('categories'),
  ])
  return { years, regions: regions.data, statuses: statuses.data, categories: categories.data }
}

export default function DPWHOverview() {
  const [overview, setOverview] = useState<Awaited<ReturnType<typeof loadOverview>>>()
  const [failed, setFailed] = useState(false)
  const [year, setYear] = useState('all')

  useEffect(() => {
    loadOverview().then(setOverview).catch(() => setFailed(true))
  }, [])

  const current = overview?.years.data.find(row => row.year === year)
  const meta = overview?.years.metadata
  // The incomplete year contributes to overall totals, but not annual comparisons.
  const completeYears = overview?.years.data.filter(row => row.year !== '2026') ?? []
  const statusRows = overview?.statuses.map(row => ({
    label: row.status,
    amount: current ? current.statuses[row.status] ?? 0 : row.project_count,
    budget: row.total_budget,
    color: statusColors[row.status],
    href: `/dpwh?statuses=${encodeURIComponent(row.status)}${current ? '&years=' + year : ''}`,
  })) ?? []

  return (
    <div className="flex min-h-screen flex-col">
      <Helmet>
        <title>DPWH Infrastructure Overview - Transparency Dashboard</title>
        <meta name="description" content="Compare infrastructure projects across the Philippines by year, status, category and region." />
        <meta name="keywords" content="DPWH, infrastructure, Philippines, overview, statistics, budget" />
      </Helmet>
      <Navigation />
      <PageMasthead
        eyebrow="Department of Public Works and Highways"
        title="DPWH infrastructure overview"
        meta={meta && `Updated ${new Date(meta.generated_at).toLocaleDateString('en-PH', { dateStyle: 'medium' })}`}
        description="Compare public works budgets, project counts and progress across the Philippines."
      />
      <main className="page-width flex-1 space-y-6 py-6">
        {!overview || !meta ? (
          <p role="status">{failed ? 'Could not load the infrastructure overview. Please reload the page.' : 'Loading projects…'}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div role="group" aria-label="Project year" className="flex flex-wrap gap-px border border-ed-rule bg-ed-rule max-sm:w-full">
                {['all', ...completeYears.map(row => row.year).reverse()].map(option => (
                  <button
                    key={option}
                    aria-pressed={year === option}
                    onClick={() => setYear(option)}
                    className="min-h-11 flex-auto bg-white px-3 text-sm font-medium whitespace-nowrap hover:bg-ed-navy-tint aria-pressed:bg-ed-navy aria-pressed:text-white sm:px-4"
                  >
                    {option === 'all' ? 'All years' : option}
                  </button>
                ))}
              </div>
              <Link to={current ? `/dpwh?years=${year}` : '/dpwh'} className="btn btn-primary min-h-11 px-4">
                Browse {current ? year : 'all'} projects <ArrowRight size={16} />
              </Link>
            </div>
            <Summary items={[
              { label: 'Projects', icon: HardHat, value: formatNumber(current?.project_count ?? meta.total_projects) },
              { label: 'Total budget', icon: Wallet, value: formatCompact(current?.total_budget ?? meta.total_budget) },
              { label: 'Avg. progress', icon: TrendingUp, value: `${(current?.avg_progress ?? meta.avg_progress).toFixed(1)}%` },
              current
                ? { label: 'Year', icon: Calendar, value: year }
                : { label: 'Regions', icon: MapPin, value: overview.regions.length },
            ]} />
            <div className={current ? '' : 'grid gap-5 lg:grid-cols-2'}>
              <DPWHRankings title="Projects by status" rows={statusRows} meta={current ? year : 'All years'} />
              {!current && (
                <DPWHRankings
                  title="Budget by status"
                  rows={statusRows.map(row => ({ ...row, amount: row.budget }))}
                  currency
                  meta="All years"
                />
              )}
            </div>

            {!current && (
              <section>
                <h2 className="text-2xl font-semibold">Yearly trends</h2>
                <p className="mt-1 mb-4 text-sm text-ed-ink-2">Overall totals include partial data for 2026. Annual comparisons run through 2025.</p>
                <div className="grid gap-5 lg:grid-cols-2">
                  <div className="card p-4 text-xs sm:p-5">
                    <h3 className="mb-5 text-lg font-semibold">Budget and project count</h3>
                    <ResponsiveContainer width="100%" height={260}>
                      <AreaChart data={completeYears}>
                        <CartesianGrid vertical={false} stroke="var(--color-ed-rule)" />
                        <XAxis dataKey="year" />
                        <YAxis yAxisId="left" tickFormatter={formatCompact} />
                        <YAxis yAxisId="right" orientation="right" width={38} tickFormatter={value => `${value / 1000}k`} />
                        <Tooltip formatter={(value, name) => name === 'Budget' ? formatCurrency(Number(value)) : formatNumber(Number(value))} />
                        <Legend />
                        <Area yAxisId="left" dataKey="total_budget" stroke="var(--color-ed-navy)" fill="var(--color-ed-navy)" strokeWidth={2} fillOpacity={0.12} name="Budget" />
                        <Area yAxisId="right" dataKey="project_count" stroke="var(--color-ed-sage)" fill="var(--color-ed-sage)" strokeWidth={2} fillOpacity={0.10} name="Projects" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="card p-4 text-xs sm:p-5">
                    <h3 className="mb-5 text-lg font-semibold">Average project progress</h3>
                    <ResponsiveContainer width="100%" height={260}>
                      <LineChart data={completeYears} margin={{ right: 12 }}>
                        <CartesianGrid vertical={false} stroke="var(--color-ed-rule)" />
                        <XAxis dataKey="year" />
                        <YAxis domain={[0, 100]} width={44} tickFormatter={value => `${value}%`} />
                        <Tooltip formatter={value => `${Number(value).toFixed(1)}%`} />
                        <Legend />
                        <Line dataKey="avg_progress" stroke="var(--color-ed-navy)" strokeWidth={2} name="Average progress" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
            )}

            <section>
              <h2 className="mb-4 text-2xl font-semibold">Infrastructure across all years</h2>
              <div className="grid gap-5 lg:grid-cols-2">
                <DPWHRankings
                  title="Top 10 regions by budget"
                  currency
                  rows={overview.regions.slice(0, 10).map(row => ({
                    label: row.region,
                    amount: row.total_budget,
                    detail: `${formatNumber(row.project_count)} projects · ${row.avg_progress.toFixed(1)}% progress`,
                    href: `/dpwh/regions/${encodeURIComponent(row.region)}`,
                  }))}
                />
                <DPWHRankings
                  title="Top 10 categories by project count"
                  rows={[...overview.categories].sort((a, b) => b.project_count - a.project_count).slice(0, 10).map(row => ({
                    label: row.category,
                    amount: row.project_count,
                    detail: `${formatCompact(row.total_budget)} budget · ${row.avg_progress.toFixed(1)}% progress`,
                    href: `/dpwh/categories/${encodeURIComponent(row.category)}`,
                  }))}
                />
              </div>
            </section>
            <nav aria-label="Browse infrastructure" className="flex flex-wrap gap-3">
              {['categories', 'regions', 'provinces', 'contractors'].map(name => (
                <Link key={name} to={`/dpwh/${name}`} className="btn btn-outline min-h-11 px-4">
                  All {name} <ArrowRight size={16} />
                </Link>
              ))}
            </nav>
          </>
        )}
      </main>
      <Footer />
    </div>
  )
}
