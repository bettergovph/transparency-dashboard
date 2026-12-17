import { useState, useEffect } from 'react'
import { useParams } from 'react-router-dom'
import { Helmet } from '@dr.pogodin/react-helmet'
import { HardHat, TrendingUp, Wallet, Banknote } from 'lucide-react'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts'
import { dpwhIndex } from '@/lib/meilisearch'
import type { DPWHProject } from '@/types/dpwh'
import Navigation from '../Navigation'
import Footer from '../Footer'
import PageMasthead from '@/components/PageMasthead'
import Summary from '@/components/Summary'
import DPWHBrowser from './DPWHBrowser'
import DPWHRankings from './DPWHRankings'
import { formatNumber, formatCurrency, formatCompact } from './dpwhData'

export default function DPWHContractorPage() {
  const { slug: contractorName = '' } = useParams()
  const [projects, setProjects] = useState<DPWHProject[]>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    dpwhIndex.search<DPWHProject>('', {
      filter: `contractor = ${JSON.stringify(contractorName)}`,
      limit: 10000,
    }, { signal }).then(result => {
      if (!signal.aborted) setProjects(result.hits)
    }).catch(() => {
      if (!signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [contractorName])

  const years = new Map<number, { year: number; count: number; budget: number }>()
  const regions = new Map<string, { count: number; budget: number }>()
  let totalBudget = 0
  let totalPaid = 0
  let progress = 0
  for (const project of projects ?? []) {
    totalBudget += project.budget || 0
    totalPaid += project.amountPaid || 0
    progress += project.progress || 0
    const year = project.infraYear
    const region = project.location?.region || 'Unknown'
    const byYear = years.get(year) ?? { year, count: 0, budget: 0 }
    byYear.count++
    byYear.budget += project.budget || 0
    years.set(year, byYear)
    const byRegion = regions.get(region) ?? { count: 0, budget: 0 }
    byRegion.count++
    byRegion.budget += project.budget || 0
    regions.set(region, byRegion)
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Helmet>
        <title>{contractorName} - DPWH Contractors</title>
        <meta name="description" content={`View DPWH infrastructure projects by ${contractorName}. Statistics, charts, and project details.`} />
      </Helmet>
      <Navigation />
      <PageMasthead
        eyebrow="DPWH · Contractor"
        title={contractorName}
        description="Infrastructure projects by year and region, including reported budgets and payments."
      />

      <main className="page-width flex-1 py-6">
        {!projects?.length ? (
          <p role="status">{failed ? 'Could not load the contractor’s projects.' : projects ? 'No matching projects.' : 'Loading projects…'}</p>
        ) : (
          <>
            <Summary className="mb-6" items={[
              { label: 'Projects', icon: HardHat, value: formatNumber(projects.length) },
              { label: 'Budget', icon: Wallet, value: formatCompact(totalBudget), detail: formatCurrency(totalBudget) },
              { label: 'Amount paid', icon: Banknote, value: formatCompact(totalPaid), detail: totalPaid > 0 ? formatCurrency(totalPaid) : null },
              { label: 'Avg. progress', icon: TrendingUp, value: `${(progress / projects.length).toFixed(1)}%` },
            ]} />
            <div className="mb-6 grid items-start gap-5 lg:grid-cols-2">
              <section className="card p-4 text-xs sm:p-5">
                <h2 className="mb-5 text-lg font-semibold">Projects by year</h2>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={Array.from(years.values()).sort((a, b) => a.year - b.year)}>
                    <CartesianGrid vertical={false} stroke="var(--color-ed-rule)" />
                    <XAxis dataKey="year" type="category" />
                    <YAxis yAxisId="left" width={35} allowDecimals={false} />
                    <YAxis yAxisId="right" orientation="right" width={68} tickFormatter={formatCompact} />
                    <Tooltip formatter={(value, name) => name === 'Budget' ? formatCurrency(Number(value)) : formatNumber(Number(value))} />
                    <Legend />
                    <Bar yAxisId="left" dataKey="count" fill="var(--color-ed-navy)" name="Projects" />
                    <Bar yAxisId="right" dataKey="budget" fill="var(--color-ed-sage)" name="Budget" />
                  </BarChart>
                </ResponsiveContainer>
              </section>
              <DPWHRankings
                title="Top regions by project count"
                rows={Array.from(regions).sort((a, b) => b[1].count - a[1].count).slice(0, 10).map(([label, row]) => ({
                  label,
                  detail: formatCurrency(row.budget),
                  amount: row.count,
                  href: `/dpwh/contractors/${encodeURIComponent(contractorName)}/projects?regions=${encodeURIComponent(label)}`,
                }))}
              />
            </div>
          </>
        )}

        {projects && <DPWHBrowser filterType="contractor" filterValue={contractorName} embedded />}
      </main>

      <Footer />
    </div>
  )
}
