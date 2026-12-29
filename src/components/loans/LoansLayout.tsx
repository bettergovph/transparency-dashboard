import type { ReactNode } from 'react'
import { Helmet } from '@dr.pogodin/react-helmet'
import { Link } from 'react-router-dom'
import { ArrowRight, Info, Search } from 'lucide-react'
import Navigation from '@/components/Navigation'
import Footer from '@/components/Footer'
import PageMasthead from '@/components/PageMasthead'
import YearTabs from '@/components/YearTabs'
import BudgetTrend from '@/components/budget/BudgetTrend'
import { usd, usdTick, yearNotes, type YearTotal } from './loansData'

interface LoansLayoutProps {
  title: string
  description: string
  year?: number
  failed?: boolean
  loading?: boolean
  children?: ReactNode
}

export default function LoansLayout({ title, description, year, failed, loading, children }: LoansLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <Helmet>
        <title>{title} | BetterGov.ph Transparency Dashboard</title>
        <meta name="description" content={description} />
      </Helmet>
      <Navigation />
      <PageMasthead
        eyebrow="Official development assistance"
        title={title}
        description={description}
        meta={year ? `FY ${year}` : undefined}
      />
      {failed || loading ? (
        <main className="page-width flex-1 py-10">
          <p role="status">{failed ? 'Could not load the loans data. Please reload the page.' : 'Loading loans…'}</p>
        </main>
      ) : children}
      <Footer />
    </div>
  )
}

interface YearBarProps {
  years: number[]
  year?: number
  onChange: (year: number) => void
  onSelectAll?: () => void
  children?: ReactNode
}

export function YearBar({ years, year, onChange, onSelectAll, children }: YearBarProps) {
  return (
    <div className="border-b border-ed-rule bg-ed-paper-2">
      <div className="page-width flex flex-wrap items-center justify-between gap-3 py-4">
        <YearTabs years={years} year={year} onChange={onChange} onSelectAll={onSelectAll} tabs={7} />
        {children}
      </div>
    </div>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 text-sm text-ed-ink-2">
      <Info size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-ed-navy" />
      <p>{children}</p>
    </div>
  )
}

export function YearNote({ year }: { year: number }) {
  return yearNotes[year] ? <Note>{yearNotes[year]}</Note> : null
}

export const summaryLayout = 'max-md:grid-cols-2 max-md:[&>div:first-child]:col-span-2'

export function ArrowLink({ to, children }: { to: string, children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex items-center gap-1 font-semibold text-ed-navy hover:underline">
      {children} <ArrowRight size={14} aria-hidden="true" />
    </Link>
  )
}

interface SearchBoxProps {
  label: string
  value: string
  onChange: (value: string) => void
}

export function SearchBox({ label, value, onChange }: SearchBoxProps) {
  return (
    <label className="relative w-full md:max-w-sm">
      <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ed-ink-2" aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={event => onChange(event.target.value)}
        className="h-11 w-full border border-ed-rule-strong bg-white pr-3 pl-10 text-base sm:text-sm"
      />
    </label>
  )
}

interface LoansTrendProps {
  totals: YearTotal[]
  year?: number
  onSelect: (year: number) => void
}

export function LoansTrend({ totals, year, onSelect }: LoansTrendProps) {
  return (
    <BudgetTrend
      title="Net commitment by year"
      data={totals.map(row => ({ year: row.year, amount: row.net }))}
      selectedYear={year}
      format={usd}
      formatAxis={usdTick}
      valueLabel="Net commitment"
      onYearSelect={onSelect}
      footer={
        <p className="border-t border-ed-rule px-4 py-3 text-xs text-ed-ink-2 lg:px-5">
          A loan counts in every year it stays active, so do not add years together. The reports for 2001 to 2005 and
          2016 to 2018 give totals but no loan list.
        </p>
      }
    />
  )
}
