import { Link } from 'react-router-dom'
import { CalendarDays, Search } from 'lucide-react'
import PageMasthead from '@/components/PageMasthead'

interface BudgetHeaderProps {
  title: string
  subtitle: string
  availableYears: number[]
  selectedYear: number
  onYearChange: (year: number) => void
  searchQuery?: string
  onSearchChange?: (query: string) => void
  searchPlaceholder?: string
  linkToSearch?: boolean
}

const BudgetHeader = ({
  title,
  subtitle,
  availableYears,
  selectedYear,
  onYearChange,
  searchQuery = '',
  onSearchChange,
  searchPlaceholder = 'Search',
  linkToSearch
}: BudgetHeaderProps) => (
  <>
    <PageMasthead
      eyebrow="General Appropriations Act"
      title={title}
      description={subtitle}
      meta={`FY ${selectedYear}`}
    />
    <div className="border-b border-ed-rule bg-ed-paper-2">
      <div className="page-width flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="eyebrow flex items-center gap-2" id="budget-year">
            <CalendarDays size={16} className="text-ed-navy" aria-hidden="true" />
            Fiscal year
          </span>
          <select
            className="h-10 border border-ed-rule-strong bg-white px-2 text-sm font-semibold text-ed-navy sm:hidden"
            aria-labelledby="budget-year"
            value={selectedYear}
            onChange={event => onYearChange(Number(event.target.value))}
          >
            {availableYears.map(year => <option key={year}>{year}</option>)}
          </select>
          <div className="hidden divide-x divide-ed-rule-strong border border-ed-rule-strong sm:flex" role="group" aria-labelledby="budget-year">
            {availableYears.map(year => (
              <button
                key={year}
                onClick={() => onYearChange(year)}
                aria-pressed={year === selectedYear}
                className="min-h-10 bg-white px-3 text-sm font-semibold text-ed-ink-2 hover:bg-blue-50 aria-pressed:bg-ed-navy aria-pressed:text-white lg:px-4"
              >
                {year}
              </button>
            ))}
          </div>
        </div>
        {onSearchChange && (
          <label className="relative w-full lg:max-w-sm">
            <Search size={18} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ed-ink-2" aria-hidden="true" />
            <input
              type="search"
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              value={searchQuery}
              onChange={event => onSearchChange(event.target.value)}
              className="h-11 w-full border border-ed-rule-strong bg-white pr-3 pl-10 text-base sm:text-sm"
            />
          </label>
        )}
        {linkToSearch && (
          <Link to={`/budget/search?year=${selectedYear}`} className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-ed-navy hover:underline">
            <Search size={16} aria-hidden="true" />
            <span>Search<span className="hidden min-[400px]:inline"> line items</span></span>
          </Link>
        )}
      </div>
    </div>
  </>
)

export default BudgetHeader
