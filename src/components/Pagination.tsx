import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface PaginationProps {
  page: number
  pages: number
  onChange: (page: number) => void
}

export default function Pagination({ page, pages, onChange }: PaginationProps) {
  if (pages <= 1) return null

  const first = Math.max(2, Math.min(page - 1, pages - 3))
  const numbers = [1]
  for (let i = first; i <= Math.min(first + 2, pages - 1); i++) numbers.push(i)
  numbers.push(pages)

  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-1 py-4 md:justify-end">
      <Button variant="outline" aria-label="Previous page" disabled={page === 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft className="size-4" />
        <span className="hidden sm:inline">Previous</span>
      </Button>
      <span className="text-sm md:hidden">Page {page} of {pages}</span>
      {numbers.map((n, i) => (
        <div key={n} className="hidden items-center md:flex">
          {n > numbers[i - 1] + 1 && <span className="px-2">…</span>}
          <Button
            aria-label={`Page ${n}`}
            variant={page === n ? 'default' : 'outline'}
            aria-current={page === n ? 'page' : undefined}
            onClick={() => onChange(n)}
          >
            {n}
          </Button>
        </div>
      ))}
      <Button variant="outline" aria-label="Next page" disabled={page === pages} onClick={() => onChange(page + 1)}>
        <span className="hidden sm:inline">Next</span>
        <ChevronRight className="size-4" />
      </Button>
    </nav>
  )
}
