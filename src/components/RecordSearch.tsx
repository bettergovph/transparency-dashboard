import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Building2, FileText, Handshake, HardHat, Landmark, Loader2, MapPin, Search, Users, X } from 'lucide-react'
import { displayRecord } from '@/lib/utils'
import { searchIndex, budgetIndex, dpwhIndex, loansIndex, awardeesIndex, areasIndex, organizationsIndex } from '@/lib/meilisearch'

const indices = [
  { index: searchIndex, label: 'Contract', path: '/procurement', icon: FileText },
  { index: budgetIndex, label: 'Budget item', path: '/budget/search', icon: Landmark },
  { index: dpwhIndex, label: 'Project', path: '/dpwh', icon: HardHat },
  { index: loansIndex, label: 'Loan', path: '/loans/browse', icon: Handshake },
  { index: awardeesIndex, label: 'Contractor', path: '/awardees', icon: Users },
  { index: organizationsIndex, label: 'Organization', path: '/organizations', icon: Building2 },
  { index: areasIndex, label: 'Location', path: '/locations', icon: MapPin },
] as const

async function lookup(query: string) {
  const keyword = encodeURIComponent(query)
  const groups = await Promise.allSettled(indices.map(async ({ index, label, icon, path }) => {
    const { hits, estimatedTotalHits } = await index.search(query, {
      limit: 2,
      // The Browse loans page only lists loans that match every word.
      matchingStrategy: label === 'Loan' ? 'all' : 'last',
    })
    const url = path + '?q=' + keyword
    const results = hits.map(hit => {
      const result = { label, icon, url }
      if (label === 'Contract') return { ...result, title: hit.award_title || hit.awardee_name, detail: hit.organization_name }
      if (label === 'Budget item') return { ...result, title: hit.dsc || hit.uacs_agy_dsc, detail: hit.uacs_dpt_dsc }
      if (label === 'Project') return {
        ...result, title: hit.description,
        detail: hit.location?.province || hit.location?.region,
        url: hit.contractId ? path + '/projects/' + encodeURIComponent(hit.contractId) : url,
      }
      if (label === 'Loan') return { ...result, title: hit.title, detail: hit.partner, url: '/loans/projects/' + hit.project }
      const name = hit.awardee_name || hit.organization_name || hit.area_of_delivery
      return { ...result, title: name, detail: hit.count === 1 ? '1 contract' : (hit.count || 0).toLocaleString('en-PH') + ' contracts', url: path + '/' + encodeURIComponent(name) }
    })
    const unique = results.filter((item, index) => item.title && index === results.findIndex(other =>
      other.title === item.title && other.detail === item.detail && other.url === item.url))
    return { results: unique, count: estimatedTotalHits, url }
  }))

  // Enter searches the record index with the most matches. Directory suggestions
  // are separate destinations and should only be opened by explicit selection.
  const best = groups.slice(0, 4).flatMap(group => group.status === 'fulfilled' ? [group.value] : [])
    .sort((a, b) => b.count - a.count)[0]
  return {
    query,
    url: best?.url ?? '/procurement?q=' + keyword,
    results: groups.flatMap(group => group.status === 'fulfilled' ? group.value.results : []),
    unavailable: !best,
  }
}

const examples = [
  ['Flood control', '/dpwh'],
  ['Education', '/budget/search'],
  ['Medicines', '/procurement'],
]

export default function RecordSearch() {
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const [selected, setSelected] = useState(-1)
  const [response, setResponse] = useState<Awaited<ReturnType<typeof lookup>>>()
  const query = value.trim()
  const current = response?.query === query ? response : undefined
  const suggestions = current?.results || []
  const visible = Boolean(open && query)

  useEffect(() => {
    if (!query) return
    let cancelled = false
    const timer = setTimeout(async () => {
      const data = await lookup(query)
      if (!cancelled) setResponse(data)
    }, 250)
    return () => {
      clearTimeout(timer)
      cancelled = true
    }
  }, [query])

  useEffect(() => {
    if (selected !== -1) document.getElementById('record-' + selected)?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  return (
    <div>
      <form
        role="search"
        className="relative text-ed-ink"
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
        }}
        onSubmit={async event => {
          event.preventDefault()
          if (!query) {
            input.current?.focus()
            return
          }
          if (visible && suggestions[selected]) {
            navigate(suggestions[selected].url)
            return
          }
          const data = current ?? await lookup(query)
          if (input.current?.value.trim() === query) navigate(data.url)
        }}
      >
        <div className="flex items-center border-2 border-white bg-white focus-within:ring-2 focus-within:ring-white focus-within:ring-offset-4 focus-within:ring-offset-ed-navy-2">
          <Search size={21} className="ml-4 shrink-0 text-gray-500 max-sm:hidden" aria-hidden />
          <input
            ref={input}
            aria-label="Search contracts, budget items, infrastructure projects, and loans"
            role="combobox"
            aria-autocomplete="list"
            aria-controls={visible ? 'record-options' : undefined}
            aria-expanded={visible}
            aria-activedescendant={visible && selected !== -1 ? 'record-' + selected : undefined}
            autoComplete="off"
            value={value}
            onChange={event => {
              setValue(event.target.value)
              setOpen(true)
              setSelected(-1)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={event => {
              if (event.key === 'Escape') {
                setOpen(false)
                setSelected(-1)
              } else if (['ArrowDown', 'ArrowUp'].includes(event.key) && suggestions.length) {
                event.preventDefault()
                setOpen(true)
                const last = suggestions.length - 1
                setSelected(event.key === 'ArrowDown' ? (selected === last ? 0 : selected + 1) : (selected <= 0 ? last : selected - 1))
              }
            }}
            placeholder="Search contracts, budgets, projects, or loans"
            className="h-12 min-w-0 flex-1 px-3 text-base max-lg:placeholder:text-transparent! outline-none! focus-visible:shadow-none! sm:h-14 sm:text-[17px]"
          />
          {!value && <span aria-hidden className="pointer-events-none absolute left-3 text-base text-gray-500 sm:left-12 lg:hidden">Search records</span>}
          {value && (
            <button type="button" className="p-2 text-ed-ink-2" aria-label="Clear search" onClick={() => {
              setValue('')
              setSelected(-1)
              input.current?.focus()
            }}><X size={18} /></button>
          )}
          <button type="submit" className="flex items-center justify-center gap-3 self-stretch bg-ed-navy-ink px-4 text-[15px] font-semibold text-white hover:bg-ed-ink sm:px-7">
            Search <ArrowRight size={18} aria-hidden className="max-sm:hidden" />
          </button>
        </div>

        {visible && (
          <div tabIndex={0} role="region" aria-label="Matching records" className="absolute top-full z-30 mt-2 max-h-[min(44vh,24rem)] w-full overflow-y-auto border border-ed-rule-strong bg-white text-sm">
            <div role="listbox" aria-label="Search suggestions" id="record-options">
              {suggestions.map(({ label, title, detail, icon: Icon, url }, index) => (
                <Link
                  key={index}
                  id={'record-' + index}
                  to={url}
                  tabIndex={-1}
                  role="option"
                  aria-selected={selected === index}
                  onMouseDown={event => event.preventDefault()}
                  className="flex items-center gap-3 border-b border-ed-rule px-4 py-3 last:border-0 hover:bg-ed-paper-2 aria-selected:bg-ed-navy-tint"
                >
                  <Icon aria-hidden size={18} className="shrink-0 text-ed-navy" />
                  <div className="min-w-0 grow">
                    <div className="truncate font-medium">{displayRecord(title || label)}</div>
                    <div className="truncate text-xs text-gray-600">{label}{detail && ' · ' + displayRecord(detail)}</div>
                  </div>
                  <ArrowRight aria-hidden size={16} className="shrink-0 text-ed-navy" />
                </Link>
              ))}
            </div>
            {!suggestions.length && (
              <div role="status" className="flex items-center gap-2 p-4">
                {!current ? <><Loader2 size={16} className="animate-spin" /> Searching…</> :
                  current.unavailable ? 'Search is temporarily unavailable. Browse a dataset below.' : 'No matches. Try a different keyword.'}
              </div>
            )}
          </div>
        )}
      </form>
      <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-2 sm:gap-x-4 text-[13px] text-white/90">
        <span className="font-semibold text-white">Try</span>
        {examples.map(([term, path]) => (
          <Link className="underline decoration-white/60 underline-offset-4 hover:decoration-white" key={term} to={path + '?q=' + encodeURIComponent(term)}>{term}</Link>
        ))}
      </div>
    </div>
  )
}
