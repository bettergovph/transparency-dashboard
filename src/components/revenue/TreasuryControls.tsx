import { useEffect, useRef, useTransition } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { ArrowDownCircle, ArrowUpCircle, TrendingDown, TrendingUp, Wallet, X } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Summary from '@/components/Summary'
import { CsvButton } from './RevenueControls'
import { axisCurrency, chartColors, formatCurrency } from './chart'

type NavigationProps = {
  years: number[]
  selectedYear?: number
  downloadCSV?: () => void
}

export function TreasuryNavigation({ years, selectedYear, downloadCSV }: NavigationProps) {
  const navigate = useNavigate()
  const [pending, startTransition] = useTransition()
  return (
    <nav aria-label="Treasury reports" className="flex flex-wrap items-center gap-3 border-b border-ed-rule pb-5">
      <div className="flex border border-ed-rule-strong max-sm:w-full">
        {[['/treasury', 'Overview'], ['/treasury/alltime', 'All-time totals']].map(([path, label]) => (
          <NavLink
            end
            key={path}
            to={path}
            className={({ isActive }) => `flex min-h-11 flex-1 items-center justify-center px-4 text-sm font-semibold whitespace-nowrap ${isActive
              ? 'bg-ed-navy text-white'
              : 'bg-ed-paper-2 text-ed-navy-ink hover:bg-ed-navy-tint'}`}
          >
            {label}
          </NavLink>
        ))}
      </div>
      <label className="flex items-center gap-3 max-sm:flex-1 sm:ml-auto">
        <span className="eyebrow max-sm:sr-only">Jump to year</span>
        <select
          className="min-h-11 max-sm:w-full border border-ed-rule-strong bg-white px-3 text-sm font-semibold text-ed-navy-ink"
          value={selectedYear ?? ''}
          onChange={event => {
            const year = event.target.value
            startTransition(() => navigate(`/treasury/year/${year}`))
          }}
        >
          <option value="" disabled>By year</option>
          {years.map(year => <option key={year} value={year}>{year}</option>)}
        </select>
      </label>
      {downloadCSV && <CsvButton disabled={pending} onClick={downloadCSV} />}
    </nav>
  )
}

type Totals = {
  revenues: number
  expenditures: number
  surplus: number
  financing: number
}

export function TreasurySummary({ revenues, expenditures, surplus, financing }: Totals) {
  return (
    <Summary items={[
      { label: 'Total revenues', value: formatCurrency(revenues), icon: ArrowUpCircle },
      { label: 'Expenditures', value: formatCurrency(expenditures), icon: ArrowDownCircle },
      { label: surplus >= 0 ? 'Surplus' : 'Deficit', value: <span className={surplus < 0 ? 'text-ed-error' : ''}>{formatCurrency(surplus)}</span>, icon: surplus >= 0 ? TrendingUp : TrendingDown },
      { label: 'Net financing', value: formatCurrency(financing), icon: Wallet },
    ]} />
  )
}

type TrendProps = {
  title: string
  context: string
  data: { year: number, total: number }[]
  onDismiss: () => void
}

export function TreasuryTrend({ title, context, data, onDismiss }: TrendProps) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      onCancel={onDismiss}
      onClick={event => { if (event.target === event.currentTarget) onDismiss() }}
      aria-labelledby="treasury-trend-title"
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-3xl overflow-auto bg-white text-ed-ink backdrop:bg-ed-navy-ink/60"
    >
      <div>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-ed-rule bg-white p-4 sm:px-6">
          <div>
            <p className="eyebrow">{context}</p>
            <h2 id="treasury-trend-title" className="mt-1 text-xl font-bold">{title}</h2>
          </div>
          <button onClick={onDismiss} className="p-3 text-ed-navy hover:bg-ed-paper-2" aria-label="Close historical trend">
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        {data.length ? (
          <div className="p-4 sm:p-6">
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={data} margin={{ top: 8, right: 12, bottom: 8 }}>
                <CartesianGrid stroke="#dbe3ef" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                <YAxis tickFormatter={axisCurrency} tick={{ fontSize: 11 }} />
                <Tooltip formatter={value => formatCurrency(Number(value))} />
                <Line dataKey="total" name="Total" stroke={chartColors[0]} strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
            <table className="mt-4 w-full text-sm">
              <caption className="sr-only">Yearly values for {title}</caption>
              <thead className="bg-ed-paper-2">
                <tr>
                  <th scope="col" className="px-3 py-2 text-left">Year</th>
                  <th scope="col" className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ed-rule">
                {[...data].reverse().map(({ year, total }) => (
                  <tr key={year}>
                    <th scope="row" className="px-3 py-2 text-left font-medium">{year}</th>
                    <td className={`px-3 py-2 text-right font-mono ${total < 0 ? 'text-ed-error' : ''}`}>{formatCurrency(total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="p-6">No values reported for this item.</p>}
      </div>
    </dialog>
  )
}
