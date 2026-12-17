import type { ReactNode } from 'react'

type PageMastheadProps = {
  eyebrow: string
  title: string
  description?: ReactNode
  meta?: ReactNode
  children?: ReactNode
}

export default function PageMasthead({ eyebrow, title, description, meta, children }: PageMastheadProps) {
  return (
    <section aria-label={title} className="bg-ed-navy-2 text-white">
      <div className="page-width py-6 md:py-9">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-white/25 pb-3 text-white/90">
          <span className="eyebrow">{eyebrow}</span>
          {meta && <div className="eyebrow">{meta}</div>}
        </div>
        <h1 className="mt-4 text-[clamp(1.75rem,3.2vw,2.625rem)] leading-[1.1] font-bold tracking-tight wrap-anywhere">
          {title}
        </h1>
        {description && <div className="mt-2 max-w-3xl text-sm leading-relaxed text-white/90 md:text-base">{description}</div>}
        {children && <div className="mt-5">{children}</div>}
      </div>
    </section>
  )
}
