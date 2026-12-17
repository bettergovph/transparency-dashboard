import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { useSearchParams } from 'react-router-dom'
import { MapPin, Wallet, HardHat, TrendingUp } from 'lucide-react'
import Summary from '@/components/Summary'
import DPWHRankings from './DPWHRankings'
import { formatNumber, formatCurrency, formatCompact, statusColors } from './dpwhData'
import type { DPWHProject } from '@/types/dpwh'

interface AggregateData {
  topRegions: Array<{ region: string; count: number; budget: number }>
  topContractors: Array<{ contractor: string; count: number; budget: number }>
  topCategories: Array<{ category: string; count: number; budget: number }>
  statusDistribution: Array<{ status: string; count: number; budget: number }>
  yearDistribution: Array<{ year: string; count: number; budget: number }>
  topProvinces: Array<{ province: string; count: number; budget: number }>
  regionHierarchy: Array<{ region: string }>
}

interface DPWHVisualizationsTabProps {
  results: DPWHProject[]
  aggregates: AggregateData
  totalBudget: number
  avgProgress: number
}

export default function DPWHVisualizationsTab({ results, aggregates, totalBudget, avgProgress }: DPWHVisualizationsTabProps) {
  const [params] = useSearchParams()
  const statusRows = aggregates.statusDistribution.map(({ status, count, budget }) => {
    const next = new URLSearchParams(params)
    next.delete('view')
    next.set('statuses', status)
    return { label: status, color: statusColors[status], amount: count, budget, href: `?${next}` }
  })
  const rankings = [
    { name: 'regions', rows: aggregates.topRegions.map(row => ({ ...row, label: row.region })) },
    { name: 'contractors', rows: aggregates.topContractors.map(row => ({ ...row, label: row.contractor })) },
    { name: 'categories', rows: aggregates.topCategories.map(row => ({ ...row, label: row.category })) },
    { name: 'provinces', rows: aggregates.topProvinces.map(row => ({ ...row, label: row.province })) },
  ]

  return (
    <div className="space-y-5">
      <Summary items={[
        { label: 'Projects', icon: HardHat, value: formatNumber(results.length) },
        { label: 'Budget', icon: Wallet, value: formatCompact(totalBudget) },
        { label: 'Avg. progress', icon: TrendingUp, value: `${avgProgress.toFixed(1)}%` },
        { label: 'Regions', icon: MapPin, value: aggregates.regionHierarchy.length },
      ]} />

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <DPWHRankings title="Projects by status" rows={statusRows} />
        <DPWHRankings title="Budget by status" currency rows={statusRows.map(row => ({ ...row, amount: row.budget }))} />
        {rankings.map(({ name, rows }) => (
          <DPWHRankings
            key={name}
            title={`Top ${name} by budget`}
            currency
            rows={rows.map(({ label, count, budget }) => ({
              label,
              amount: budget,
              href: `/dpwh/${name}/${encodeURIComponent(label)}`,
              detail: `${formatNumber(count)} ${count === 1 ? 'project' : 'projects'}`,
            }))}
          />
        ))}
      </div>

      {aggregates.yearDistribution.length > 1 && (
        <section className="card p-4 text-xs sm:p-5">
          <h2 className="mb-5 text-lg font-semibold">Projects and budget by year</h2>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={aggregates.yearDistribution}>
              <CartesianGrid vertical={false} stroke="var(--color-ed-rule)" />
              <XAxis dataKey="year" />
              <YAxis yAxisId="left" width={46} tickFormatter={formatNumber} />
              <YAxis yAxisId="right" orientation="right" width={68} tickFormatter={formatCompact} />
              <Tooltip formatter={(value, name) => name === 'Budget' ? formatCurrency(Number(value)) : formatNumber(Number(value))} />
              <Legend />
              <Bar yAxisId="left" dataKey="count" fill="var(--color-ed-navy)" name="Projects" />
              <Bar yAxisId="right" dataKey="budget" fill="var(--color-ed-sage)" name="Budget" />
            </BarChart>
          </ResponsiveContainer>
        </section>
      )}
    </div>
  )
}
