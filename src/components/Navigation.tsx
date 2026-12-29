import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ArrowUpRight, BarChart3, Building2, ChevronDown, Coins, Database,
  Blocks, FileText, FolderKanban, Grid2X2, Handshake, HardHat, Landmark, MapPin, Menu, Orbit,
  Search, Users, X,
} from 'lucide-react'
import { projectGroups } from '@/data/projects'
import { cn } from '@/lib/utils'

const groups = [
  {
    label: 'Procurement', icon: FileText,
    links: [
      { path: '/procurement', label: 'Search contracts', icon: Search },
      { path: '/contractors', label: 'Contractors', icon: Users },
      { path: '/organizations', label: 'Organizations', icon: Building2 },
      { path: '/locations', label: 'Locations', icon: MapPin },
      { path: '/categories', label: 'Categories', icon: Grid2X2 },
    ],
  },
  {
    label: 'Budget', icon: Landmark,
    links: [
      { path: '/budget', label: 'National budget', icon: Landmark },
      { path: '/budget/2026/departments', label: 'Departments', icon: Building2 },
      { path: '/budget/regional', label: 'Regions', icon: MapPin },
      { path: '/budget/2026/allocations', label: 'Allocations', icon: Grid2X2 },
      { path: '/budget/search', label: 'Search budget items', icon: Search },
    ],
  },
  {
    label: 'Infrastructure', icon: HardHat,
    links: [
      { path: '/dpwh/overview', label: 'DPWH overview', icon: BarChart3 },
      { path: '/dpwh', label: 'Browse projects', icon: HardHat },
      { path: '/dpwh/regions', label: 'Regions', icon: MapPin },
      { path: '/dpwh/provinces', label: 'Provinces', icon: Building2 },
      { path: '/dpwh/categories', label: 'Categories', icon: Grid2X2 },
      { path: '/dpwh/contractors', label: 'Contractors', icon: Users },
    ],
  },
  {
    label: 'Loans', icon: Handshake,
    links: [
      { path: '/loans', label: 'Loans overview', icon: BarChart3 },
      { path: '/loans/browse', label: 'Browse loans', icon: Search },
      { path: '/loans/projects', label: 'Projects', icon: FolderKanban },
      { path: '/loans/regions', label: 'Regions', icon: MapPin },
    ],
  },
]

const navItem = 'flex w-full items-center gap-[7px] border-b-[3px] border-transparent px-[18px] xl:max-[1400px]:px-3.5 lg:max-xl:px-2 lg:max-xl:gap-1 lg:max-xl:[&>svg:first-child]:hidden whitespace-nowrap py-[15px] text-left font-display text-[14.5px] font-semibold text-ed-ink-2 transition-colors hover:bg-ed-navy-tint hover:text-ed-navy lg:w-auto'
const activeItem = 'border-ed-navy bg-ed-navy-tint text-ed-navy'

function Projects({ close }: { close: () => void }) {
  return (
    <nav id="nav-projects" aria-label="Other BetterGov projects" className="absolute inset-x-0 top-full z-10 max-h-[calc(100dvh-10rem)] overflow-y-auto overscroll-contain lg:max-h-[calc(100dvh-13rem)] border-y-2 border-ed-navy-ink bg-white">
      <div className="page-width grid gap-6 py-6 sm:grid-cols-2 lg:grid-cols-5">
        {projectGroups.map(({ title, links }, index) => (
          <section key={title} className={index === 0 ? 'sm:col-span-2' : undefined}>
            <h2 className="eyebrow mb-2 border-b border-ed-rule pb-3 text-ed-navy-ink">{title}</h2>
            <ul className={index === 0 ? 'gap-6 sm:columns-2' : undefined}>
              {links.map(([name, url]) => (
                <li key={url} className="break-inside-avoid">
                  <a
                    className="flex items-center justify-between gap-1 px-2 py-2.5 text-sm font-medium hover:bg-ed-navy-tint hover:text-ed-navy"
                    href={url} target="_blank" rel="noopener noreferrer" onClick={close}
                  >
                    {name}<ArrowUpRight size={14} className="shrink-0 text-ed-navy" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  )
}

export default function Navigation() {
  const { pathname, hash } = useLocation()
  const [mobile, setMobile] = useState(false)
  const [expanded, setExpanded] = useState('')
  const projectsOpen = expanded === 'projects'
  const header = useRef<HTMLElement>(null)
  const quickLinks = useRef<HTMLElement>(null)
  const mobileToggle = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const nav = quickLinks.current
    const current = nav?.querySelector<HTMLElement>('[aria-current]')
    if (!nav || !current) return
    // Keep preceding tabs readable when bringing the selected tab into view.
    const previous = current.previousElementSibling
    nav.scrollLeft = current.offsetLeft + current.offsetWidth <= nav.clientWidth
      ? 0
      : previous instanceof HTMLElement ? previous.offsetLeft : current.offsetLeft
  }, [pathname, hash])

  function close() {
    setExpanded('')
    setMobile(false)
  }

  useEffect(() => {
    if (!expanded && !mobile) return
    const outside = (e: Event) => {
      if (!header.current?.contains(e.target as Node)) close()
    }
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (expanded) {
        header.current?.querySelector<HTMLButtonElement>('[aria-controls="nav-' + expanded + '"]')?.focus()
        setExpanded('')
      } else {
        close()
        mobileToggle.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [expanded, mobile])

  return (
    <>
      <div role="region" aria-label="BetterGov.ph" className="bg-ed-navy-2 text-white">
        <div className="page-width flex items-center justify-between gap-2 py-1.5 text-xs md:py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="shrink-0 bg-white px-2 py-0.5 font-mono text-[10px] font-bold tracking-[0.14em] text-ed-navy-ink uppercase">Open data</span>
            <span className="truncate max-md:hidden">BETTERGOV.PH · Philippine government spending and revenue</span>
            <span className="text-[11px] whitespace-nowrap max-[400px]:hidden md:hidden">Transparency Dashboard</span>
          </div>
          <div className="flex shrink-0 items-center gap-3.5">
            <a href="https://github.com/bettergovph/transparency-dashboard" className="eyebrow hover:underline max-md:hidden">GitHub</a>
            <span aria-hidden className="text-white/60 max-md:hidden">·</span>
            <a href="https://about.bettergov.ph" className="eyebrow hover:underline max-md:hidden">About</a>
            <a href="https://bettergov.ph" className="flex items-center gap-1 border border-white/25 bg-ed-navy-ink px-2.5 py-1 text-[11px] font-semibold hover:bg-ed-ink">
              BetterGov.ph →
            </a>
          </div>
        </div>
      </div>
      <header ref={header} className="sticky top-0 z-[1100] border-b-2 border-ed-navy-ink bg-white text-ed-ink">
        <div className="page-width">
          <div className="flex items-center justify-between gap-2 border-b border-ed-rule py-3 lg:py-6">
            <Link to="/" onClick={close} className="flex items-center gap-[22px]" aria-label="BetterGov.ph Transparency Dashboard home">
              <img src="/logos/bettergov-primary.png" alt="BetterGov.ph" width="176" height="44" className="w-[116px] sm:w-40 lg:w-44" />
              <span className="hidden border-l border-ed-rule-strong pl-[22px] font-mono text-[10.5px] leading-4 font-medium tracking-[0.14em] text-ed-ink-3 uppercase lg:block">
                Transparency Dashboard<br />Philippine public finance
              </span>
            </Link>
            <div className="flex shrink-0 items-center gap-2">
              <button
                aria-label="Other projects"
                aria-expanded={projectsOpen}
                aria-controls="nav-projects"
                onClick={() => { setMobile(false); setExpanded(projectsOpen ? '' : 'projects') }}
                className="flex h-10 items-center gap-1.5 border-2 border-ed-navy-ink bg-ed-navy-ink px-2 text-[13px] font-semibold text-white hover:bg-ed-navy-2 sm:gap-3 sm:bg-ed-navy sm:px-3.5 lg:h-[46px]"
              >
                <Blocks size={16} aria-hidden className="hidden sm:block" />
                <span className="sm:font-mono sm:text-[11px] sm:font-medium sm:tracking-[0.12em] sm:uppercase"><span className="max-sm:hidden">Other </span>Projects</span>
                <span className="flex items-center gap-2 sm:bg-ed-navy-ink sm:px-2.5 sm:py-1.5">
                  <span className="max-sm:hidden">BetterGov.ph</span>
                  <ChevronDown size={16} aria-hidden className={cn(projectsOpen && 'rotate-180')} />
                </span>
              </button>
              {projectsOpen && <Projects close={close} />}
              <button
                ref={mobileToggle}
                aria-expanded={mobile}
                aria-label={mobile ? 'Close menu' : 'Open menu'}
                aria-controls="primary-navigation"
                onClick={() => { setExpanded(''); setMobile(!mobile) }}
                className="flex h-10 items-center gap-1.5 border border-ed-rule-strong px-2 text-[13px] font-semibold text-ed-navy-ink lg:hidden"
              >
                {mobile ? <X size={18} /> : <Menu size={18} />}
                <span className="max-[370px]:hidden">{mobile ? 'Close' : 'Menu'}</span>
              </button>
            </div>
          </div>
          <nav
            id="primary-navigation"
            aria-label="Main"
            className={cn(
              'bg-white max-lg:absolute max-lg:inset-x-0 max-lg:top-full max-lg:max-h-[calc(100dvh-11rem)] max-lg:overflow-y-auto max-lg:border-y max-lg:border-ed-rule-strong lg:flex lg:gap-1',
              !mobile && 'hidden'
            )}
          >
            <Link to="/" onClick={close} aria-current={pathname === '/' && !hash ? 'page' : undefined} className={cn(navItem, pathname === '/' && !hash && activeItem)}>
              <BarChart3 size={15} aria-hidden /> Overview
            </Link>
            {groups.map(({ label, links, icon: GroupIcon }) => {
              const isOpen = expanded === label
              const active = links.some(({ path }) => pathname === path || pathname.startsWith(path + '/')) ||
                (label === 'Procurement' && pathname.startsWith('/awardees/'))
              return (
                <div key={label} className="relative max-lg:border-t max-lg:border-ed-rule lg:h-full">
                  <button
                    className={cn(navItem, (active || isOpen) && activeItem)}
                    aria-expanded={isOpen}
                    aria-controls={'nav-' + label}
                    onClick={() => setExpanded(isOpen ? '' : label)}
                  >
                    <GroupIcon size={15} aria-hidden /> {label} <ChevronDown size={13} className={cn('max-lg:ml-auto', isOpen && 'rotate-180')} />
                  </button>
                  {isOpen && (
                    <div id={'nav-' + label} className="border-ed-rule bg-white max-lg:pl-4 lg:absolute lg:top-full lg:left-0 lg:w-64 lg:max-h-[calc(100dvh-13rem)] lg:overflow-y-auto lg:border lg:border-t-2 lg:border-t-ed-navy">
                      {links.map(({ label, path, icon: Icon }) => (
                        <Link
                          key={path}
                          to={path}
                          onClick={close}
                          aria-current={pathname === path ? 'page' : undefined}
                          className="flex items-center gap-3 px-5 py-3 text-sm font-medium hover:bg-ed-paper-2 hover:text-ed-navy aria-[current=page]:bg-ed-navy-tint aria-[current=page]:text-ed-navy"
                        >
                          <Icon size={16} aria-hidden className="text-ed-navy" /> {label}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
            <Link to="/bir" onClick={close} className={cn(navItem, pathname === '/bir' && activeItem)}>
              <Coins size={15} aria-hidden /> Tax collections
            </Link>
            <Link to="/treasury" onClick={close} className={cn(navItem, pathname.startsWith('/treasury') && activeItem)}>
              <Building2 size={15} aria-hidden /> Treasury
            </Link>
            <Link to="/universe" onClick={close} className={cn(navItem, pathname === '/universe' && activeItem)}>
              <Orbit size={15} aria-hidden /> Universe
            </Link>
            <Link to="/#sources" onClick={close} className={cn(navItem, hash === '#sources' && activeItem)}>
              <Database size={15} aria-hidden /> Data sources
            </Link>
          </nav>
          <nav ref={quickLinks} aria-label="Quick links" className="relative flex gap-0.5 overflow-x-auto [scrollbar-width:none] lg:hidden">
            {[['Overview', '/'], ['Procurement', '/procurement'], ['Budget', '/budget'], ['Infrastructure', '/dpwh'], ['Loans', '/loans'], ['Tax collections', '/bir'], ['Treasury', '/treasury'], ['Universe', '/universe'], ['Data sources', '/#sources']].map(([label, path]) => {
              const active = pathname + hash === path || pathname.startsWith(path + '/') ||
                (path === '/procurement' && /^\/(awardees|locations|contractors|categories|organizations)(\/|$)/.test(pathname))
              return (
                <Link key={path} to={path} onClick={close} aria-current={active ? 'page' : undefined}
                  className={cn(navItem, 'w-auto shrink-0 px-3 py-2.5 text-[13px]', active && activeItem)}>
                  {label}
                </Link>
              )
            })}
          </nav>
        </div>
      </header>
    </>
  )
}
