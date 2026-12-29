import { TrendingUp } from 'lucide-react'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceDot } from 'recharts'
import { formatGAAAmount } from '@/lib/formatGAAAmount'

interface BudgetTrendProps {
  title: string
  data: { year: number, amount: number | null }[]
  selectedYear?: number
  footer?: React.ReactNode
  format?: (amount: number) => string
  formatAxis?: (amount: number) => string
  valueLabel?: string
  onYearSelect?: (year: number) => void
}

function formatTick(value: number) {
  return value === 0 ? '₱0' : formatGAAAmount(value).replace(/\.00/, '')
}

export default function BudgetTrend({
  title, data, selectedYear, footer, format = formatGAAAmount, formatAxis = formatTick, valueLabel = 'Budget', onYearSelect,
}: BudgetTrendProps) {
  const selected = data.find(item => item.year === selectedYear)
  return (
    <section className="flex min-w-0 flex-col border border-ed-rule" aria-labelledby="annual-budget">
      <h2 className="flex items-center gap-2 border-b border-ed-rule px-4 py-4 text-lg font-semibold lg:px-5" id="annual-budget">
        <TrendingUp className="text-ed-navy" size={18} aria-hidden="true" />
        {title}
      </h2>
      <div className="min-h-64 flex-1 p-4 lg:p-5">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ left: 0, right: 16, top: 16 }}
            className={onYearSelect && 'cursor-pointer'}
            onClick={onYearSelect && (({ activeLabel }) => { if (activeLabel !== undefined) onYearSelect(Number(activeLabel)) })}
          >
            <CartesianGrid vertical={false} stroke="var(--color-ed-rule)" />
            <XAxis dataKey="year" tickLine={false} axisLine={false} tickMargin={10} tick={{ fontSize: 11 }} />
            <YAxis axisLine={false} tickLine={false} tickFormatter={formatAxis} tick={{ fontSize: 11 }} width={68} />
            <Tooltip
              formatter={value => [format(Number(value)), valueLabel]}
              contentStyle={{ border: '1px solid var(--color-ed-rule-strong)', fontSize: 14 }}
            />
            <Area
              dataKey="amount"
              stroke="var(--color-ed-navy)"
              fill="var(--color-ed-navy)"
              fillOpacity={0.08}
              strokeWidth={2.5}
              dot={{ fill: '#fff', r: 4, strokeWidth: 2 }}
              isAnimationActive={false}
            />
            {selected?.amount != null && (
              <ReferenceDot x={selectedYear} y={selected.amount} r={6} fill="var(--color-ed-navy)" stroke="#fff" strokeWidth={2} />
            )}
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <ul className="sr-only">
        {data.map(y => y.amount !== null && <li key={y.year}>{y.year} {valueLabel.toLowerCase()} {format(y.amount)}</li>)}
      </ul>
      {footer}
    </section>
  )
}
