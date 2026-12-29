import { useEffect, useState } from 'react'
import { useDashboardParams } from '@/lib/useDashboardParams'

export interface Loan {
  year: number
  loan_id: string
  /** Same loan across yearly lists, whatever way each list prints its ID. */
  key: string
  title: string
  project: string
  partner: string
  agency: string | null
  kind: 'Program' | 'Project' | null
  status: string | null
  regions: string[]
  sector: string | null
  signed: string | null
  effective: string | null
  closing: string | null
  revised_closing: string | null
  /** Net commitment and cumulative availment, in millions of US dollars. */
  net: number | null
  availed: number | null
}

export interface YearTotal {
  year: number
  count: number
  net: number
  /** Loans in the list published that year; 0 when the report has no list. */
  listed: number
}

type LoanFile = { metadata: { fields: (keyof Loan)[] }, data: unknown[][] }
type LoanData = {
  loans: Loan[]
  totals: YearTotal[]
  /** Every year with a report, newest first. */
  years: number[]
  /** The years whose report lists its loans. */
  listedYears: number[]
}

async function get<T>(file: string): Promise<T> {
  const response = await fetch('/data/oda/' + file)
  if (!response.ok) throw new Error('Could not load ' + file)
  return response.json()
}

async function load(): Promise<LoanData> {
  const [file, totals] = await Promise.all([
    get<LoanFile>('loans.json'),
    get<{ data: YearTotal[] }>('aggregates/yearly_totals.json'),
  ])
  const { fields } = file.metadata
  return {
    loans: file.data.map(row => Object.fromEntries(fields.map((field, i) => [field, row[i]])) as unknown as Loan),
    totals: totals.data,
    years: totals.data.map(row => row.year).reverse(),
    listedYears: totals.data.filter(row => row.listed).map(row => row.year).reverse(),
  }
}

let loans: Promise<LoanData> | undefined
let descriptions: Promise<Record<string, string>> | undefined

function useCached<T>(request: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T, failed?: boolean }>({})
  useEffect(() => {
    let cancelled = false
    request().then(
      data => { if (!cancelled) setState({ data }) },
      () => { if (!cancelled) setState({ failed: true }) },
    )
    return () => { cancelled = true }
  }, [request])
  return state
}

// Each file is fetched once per visit. A failed request can be tried again.
const getLoans = () => loans ??= load().catch(error => { loans = undefined; throw error })
const getDescriptions = () => descriptions ??= get<{ data: Record<string, string> }>('descriptions.json')
  .then(file => file.data)
  .catch(error => { descriptions = undefined; throw error })

export const useLoans = () => useCached(getLoans)
export const useDescriptions = () => useCached(getDescriptions).data
export const describe = (all: Record<string, string> | undefined, loan: Loan) => all?.[loan.project + '|' + loan.key]

/** The fiscal year and filters live in the URL so that every view can be shared. */
export function useLoanParams() {
  const [params, setParams] = useDashboardParams()
  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(params)
    if (!('page' in changes)) next.delete('page')
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value)
      else next.delete(name)
    }
    setParams(next, { replace: 'q' in changes })
  }
  function setValues(name: string, values: string[]) {
    const next = new URLSearchParams(params)
    next.delete('page')
    next.delete(name)
    values.forEach(value => next.append(name, value))
    setParams(next)
  }
  return [params, update, setValues] as const
}

export function selectedYear(params: URLSearchParams, years: number[]) {
  const year = Number(params.get('year'))
  return years.includes(year) ? year : years[0]
}

/** One entry per loan, from the most recent of these lists that includes it. */
export function latestLoans(all: Loan[]) {
  const latest = new Map<string, Loan>()
  for (const loan of all) {
    const id = loan.project + '|' + loan.key
    if ((latest.get(id)?.year ?? 0) <= loan.year) latest.set(id, loan)
  }
  return [...latest.values()]
}

export function sum(rows: Loan[]) {
  return rows.reduce((total, loan) => total + (loan.net ?? 0), 0)
}

/** How much of their net commitment has been released, for the loans whose list states it. */
export function releasedFrom(rows: Loan[]) {
  const stated = rows.filter(loan => loan.availed !== null)
  const amount = stated.reduce((total, loan) => total + loan.availed!, 0)
  return { stated: stated.length, amount, percent: 100 * amount / sum(stated) }
}

export type Group = { name: string, loans: Loan[], net: number }

export function groupBy(rows: Loan[], names: (loan: Loan) => (string | null)[]): Group[] {
  const groups = new Map<string, Loan[]>()
  for (const loan of rows) {
    for (const name of names(loan)) {
      if (name) groups.set(name, [...groups.get(name) ?? [], loan])
    }
  }
  return [...groups].map(([name, loans]) => ({ name, loans, net: sum(loans) }))
    .sort((a, b) => b.net - a.net || b.loans.length - a.loans.length || a.name.localeCompare(b.name))
}

export function browseLink(years: number[], name: string, value: string) {
  return '/loans/browse?' + new URLSearchParams([...years.map(year => ['year', String(year)]), [name, value]])
}

export type GroupKind = 'project' | 'partner' | 'agency' | 'area'

/** Rank groups of loans, each linked to its project page or, through `link`, to its loans. */
export function groupLoans(rows: Loan[], kind: GroupKind, link: (name: string, value: string) => string) {
  const groups = groupBy(rows, loan => kind === 'area' ? loan.regions : [loan[kind]])
  if (kind === 'area') groups.sort((a, b) => b.loans.length - a.loans.length)
  return groups.map((group, index) => ({
    ...group,
    rank: index + 1,
    title: kind === 'project' ? group.loans[0].title : areaNames[group.name] ?? group.name,
    href: kind === 'project' ? `/loans/projects/${group.name}`
      : link(kind, group.name),
    detail: kind === 'partner' ? undefined
      : [...new Set(group.loans.flatMap(loan => kind === 'project' ? [loan.partner, loan.agency] : [loan.partner]))].filter(Boolean).join(', '),
  }))
}

/** The ten largest groups, by number of loans or by net commitment, for a ranking chart. */
export function topTen(groups: (Group & { title: string, href: string })[], byCount: boolean) {
  return groups
    .map(group => ({ id: group.name, label: group.title, href: group.href, amount: byCount ? group.loans.length : group.net }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 10)
}

/** Format millions of US dollars. */
export function usd(millions: number | null, digits = 2) {
  if (millions === null) return '—'
  if (!millions) return 'US$0'
  const [value, unit] = millions >= 1000 ? [millions / 1000, 'B'] : [millions, 'M']
  return 'US$' + value.toLocaleString('en-PH', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + unit
}

export function usdTick(millions: number) {
  return millions ? usd(millions, 1).replace('.0', '') : '0'
}

export function formatDate(value: string | null) {
  return value ? new Date(value + 'T00:00:00').toLocaleDateString('en-PH', { dateStyle: 'medium' }) : '—'
}

export const plural = (count: number, noun: string) => `${count.toLocaleString('en-PH')} ${noun}${count === 1 ? '' : 's'}`

export const areaNames: Record<string, string> = {
  Nationwide: 'Nationwide',
  NCR: 'Metro Manila (NCR)',
  CAR: 'Cordillera (CAR)',
  NIR: 'Negros Island (NIR)',
  I: 'Ilocos (Region I)',
  II: 'Cagayan Valley (Region II)',
  III: 'Central Luzon (Region III)',
  'IV-A': 'Calabarzon (Region IV-A)',
  'IV-B': 'Mimaropa (Region IV-B)',
  V: 'Bicol (Region V)',
  VI: 'Western Visayas (Region VI)',
  VII: 'Central Visayas (Region VII)',
  VIII: 'Eastern Visayas (Region VIII)',
  IX: 'Zamboanga Peninsula (Region IX)',
  X: 'Northern Mindanao (Region X)',
  XI: 'Davao Region (Region XI)',
  XII: 'Soccsksargen (Region XII)',
  XIII: 'Caraga (Region XIII)',
  BARMM: 'Bangsamoro (BARMM)',
}

export const sectorNames: Record<string, string> = {
  INFRA: 'Infrastructure',
  SRCD: 'Social reform and community development',
  AARNR: 'Agriculture, agrarian reform and natural resources',
  GID: 'Governance and institutions',
  ITT: 'Industry, trade and tourism',
}

/** Known problems in a year's published list, shown wherever that year is. */
export const yearNotes: Record<number, string> = {
  2014: 'The 2014 list prints loan amounts beside the wrong loans, so they are left out here. The total comes from the same list.',
  2015: 'The 2015 list has 69 of the 73 loans in the report’s total.',
  2021: 'The 2021 list prints loan IDs beside the wrong titles. IDs here were matched from the 2020 and 2022 lists.',
}
