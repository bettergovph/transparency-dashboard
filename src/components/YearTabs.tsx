import { CalendarDays } from 'lucide-react'
import { cn } from '@/lib/utils'

interface YearTabsProps {
  /** Newest first. */
  years: number[]
  /** Leave empty when all years are selected. */
  year?: number
  onChange: (year: number) => void
  /** Adds an "All years" tab. */
  onSelectAll?: () => void
  /** How many years get a tab. The rest go in a menu after the tabs. */
  tabs?: number
}

export default function YearTabs({ years, year, onChange, onSelectAll, tabs = years.length }: YearTabsProps) {
  const earlier = years.slice(tabs)
  const inEarlier = year !== undefined && earlier.includes(year)
  // With the extra menu, the tabs need a desktop width to fit in one row.
  const [showTabs, hideSelect] = earlier.length ? ['lg:flex', 'lg:hidden'] : ['sm:flex', 'sm:hidden']
  const tab = cn(
    'min-h-10 bg-white px-3 text-sm font-semibold whitespace-nowrap text-ed-ink-2 hover:bg-blue-50 aria-pressed:bg-ed-navy aria-pressed:text-white',
    !earlier.length && 'lg:px-4',
  )
  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <span className="eyebrow flex items-center gap-2" id="fiscal-year">
        <CalendarDays size={16} className="text-ed-navy" aria-hidden="true" />
        Fiscal year
      </span>
      <select
        className={cn('h-10 border border-ed-rule-strong bg-white px-2 text-sm font-semibold text-ed-navy', hideSelect)}
        aria-labelledby="fiscal-year"
        value={year ?? ''}
        onChange={event => event.target.value ? onChange(Number(event.target.value)) : onSelectAll?.()}
      >
        {onSelectAll && <option value="">All years</option>}
        {years.map(option => <option key={option} value={option}>{option}</option>)}
      </select>
      <div className={cn('hidden divide-x divide-ed-rule-strong border border-ed-rule-strong', showTabs)} role="group" aria-labelledby="fiscal-year">
        {onSelectAll && <button onClick={onSelectAll} aria-pressed={year === undefined} className={tab}>All years</button>}
        {years.slice(0, tabs).map(option => (
          <button key={option} onClick={() => onChange(option)} aria-pressed={option === year} className={tab}>
            {option}
          </button>
        ))}
        {earlier.length > 0 && (
          <select
            aria-label="Earlier years"
            value={inEarlier ? year : ''}
            onChange={event => onChange(Number(event.target.value))}
            className={cn('min-h-10 cursor-pointer px-2 text-sm font-semibold', inEarlier ? 'bg-ed-navy text-white' : 'bg-white text-ed-ink-2 hover:bg-blue-50')}
          >
            <option value="" disabled hidden>Earlier years</option>
            {earlier.map(option => <option key={option} value={option} className="bg-white text-ed-ink">{option}</option>)}
          </select>
        )}
      </div>
    </div>
  )
}
