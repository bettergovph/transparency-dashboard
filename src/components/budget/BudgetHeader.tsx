import { Link } from 'react-router-dom'
import { Search } from 'lucide-react'
import PageMasthead from '@/components/PageMasthead'
import YearTabs from '@/components/YearTabs'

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
        <YearTabs years={availableYears} year={selectedYear} onChange={onYearChange} />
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
