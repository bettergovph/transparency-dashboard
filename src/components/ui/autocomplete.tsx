import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { Input } from './input'
import { searchFilterOptions, type filterIndices, type FilterOption } from '@/lib/meilisearch'

interface AutocompleteProps {
  field: keyof typeof filterIndices
  label: string
  selectedValues: string[]
  onChange: (values: string[]) => void
}

export function Autocomplete({ field, label, selectedValues, onChange }: AutocompleteProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [response, setResponse] = useState<{ query: string, options: FilterOption[] }>()
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    const timer = setTimeout(async () => {
      const options = await searchFilterOptions(field, query)
      if (!cancelled) setResponse({ query, options })
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, query, field])

  return (
    <div
      className="relative min-w-0"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={event => {
        if (event.key === 'Escape' && open) {
          event.preventDefault()
          input.current?.focus()
          setOpen(false)
        }
      }}
    >
      <Input
        ref={input}
        type="search"
        autoComplete="off"
        placeholder={label}
        aria-label={label}
        value={query}
        onChange={event => { setOpen(true); setQuery(event.target.value) }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        className="sm:text-sm"
      />
      {open && (
        <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto border border-ed-rule-strong bg-white text-sm">
          {response?.query !== query ? <p className="p-3">Loading…</p> :
            !response.options.length ? <p className="p-3">No matches found.</p> :
              response.options.map(({ value, label }) => {
                const selected = selectedValues.includes(value)
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => {
                      onChange(selected ? selectedValues.filter(item => item !== value) : [...selectedValues, value])
                      input.current?.focus()
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-ed-paper-2 aria-pressed:bg-ed-navy-tint"
                  >
                    <span className="wrap-anywhere">{label}</span>
                    {selected && <Check size={16} className="shrink-0 text-ed-navy" aria-hidden />}
                  </button>
                )
              })}
        </div>
      )}
    </div>
  )
}
