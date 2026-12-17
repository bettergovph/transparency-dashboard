import { CircleHelp, ChevronDown } from 'lucide-react'

const examples = [
  ['Awardee', 'awardee:"ABC Corp"'],
  ['Organization', 'organization:"Department of Health"'],
  ['Contract number', 'contract:2024-001'],
  ['Reference ID', 'reference:12345'],
  ['Award title', 'title:"Road Construction"'],
  ['Category', 'category:Construction'],
  ['Status', 'status:Awarded'],
]

export default function SearchGuide() {
  return (
    <details className="group border-y border-ed-rule">
      <summary className="flex items-center gap-2 py-4 text-sm font-semibold text-ed-navy">
        <CircleHelp size={17} aria-hidden /> How to search contracts
        <ChevronDown className="ml-auto group-open:rotate-180" size={16} aria-hidden />
      </summary>
      <div className="pb-5 text-sm leading-relaxed text-ed-ink-2">
        <p>Enter a keyword or use quotation marks to match a phrase. Combine fields to narrow the results.</p>
        <dl className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {examples.map(([label, code]) => (
            <div key={label} className="border-l-2 border-ed-rule pl-3">
              <dt className="font-semibold">{label}</dt>
              <dd><code className="text-xs wrap-anywhere">{code}</code></dd>
            </div>
          ))}
        </dl>
      </div>
    </details>
  )
}
