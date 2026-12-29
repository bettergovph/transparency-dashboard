import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'

const sections = [
  {
    title: 'Dashboard',
    links: [
      ['Procurement', '/procurement'],
      ['National budget', '/budget'],
      ['DPWH projects', '/dpwh'],
      ['DPWH contractors', '/dpwh/contractors'],
      ['Development loans', '/loans'],
      ['BIR tax collections', '/bir'],
      ['Treasury', '/treasury'],
    ],
  },
  {
    title: 'BetterGov.ph',
    links: [
      ['About us', 'https://about.bettergov.ph'],
      ['Documentation', 'https://docs.bettergov.ph/'],
      ['Accessibility', 'https://bettergov.ph/accessibility'],
      ['Terms of use', 'https://bettergov.ph/terms-of-service'],
      ['Contact us', 'https://bettergov.ph/contact'],
      ['Facebook', 'https://facebook.com/bettergovph'],
      ['Discord', 'https://bettergov.ph/discord'],
    ],
  },
  {
    title: 'More projects',
    links: [
      ['2026 budget report', 'https://2026-budget.bettergov.ph'],
      ['Salaries and allowances', 'https://salaries.bettergov.ph/'],
      ['Bisto.ph', 'https://bisto.ph'],
      ['Open Data Portal', 'https://data.bettergov.ph'],
      ['SALN Tracker', 'https://saln.bettergov.ph'],
      ['OpenGov Blockchain', 'https://govchain.bettergov.ph'],
      ['Visualizations', 'https://visualizations.bettergov.ph/'],
    ],
  },
  {
    title: 'Government',
    links: [
      ['GOV.PH', 'https://www.gov.ph'],
      ['Open Data', 'https://data.gov.ph'],
      ['Freedom of Information', 'https://www.foi.gov.ph'],
      ['Contact Center', 'https://contactcenterngbayan.gov.ph'],
      ['Official Gazette', 'https://www.officialgazette.gov.ph'],
    ],
  },
]

export default function Footer() {
  return (
    <footer className="mt-auto bg-ed-navy-ink text-white">
      <div className="page-width">
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 py-10 md:grid-cols-4 lg:grid-cols-[1.7fr_repeat(4,1fr)]">
          <div className="col-span-full lg:col-span-1">
            <a href="https://bettergov.ph/" className="-ml-2 inline-block">
              <img src="/logos/bettergov-inverse.png" alt="BetterGov.ph" width="168" height="42" />
            </a>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-white/85">
              Volunteers built this independent dashboard to help people follow Philippine public funds.
            </p>
            <p className="mt-3 text-xs">Cost to build ₱0 · Cost to the public ₱0</p>
          </div>
          {sections.map(({ title, links }) => (
            <div key={title}>
              <h2 className="eyebrow mb-3 text-white/75">{title}</h2>
              <ul className="space-y-2 text-[13px]">
                {links.map(([label, url]) => (
                  <li key={url}>
                    <Link className="hover:underline" to={url}>{label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap justify-between gap-4 border-t border-white/30 py-5 text-xs">
          <span>All content is in the public domain unless otherwise specified.</span>
          <a className="inline-flex items-center gap-1 font-semibold hover:underline" href="https://github.com/bettergovph/transparency-dashboard">
            Contribute on GitHub <ArrowUpRight size={14} aria-hidden />
          </a>
        </div>
      </div>
    </footer>
  )
}
