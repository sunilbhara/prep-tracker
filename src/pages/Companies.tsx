import { ExternalLink, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PageHeader } from '../components/Layout'
import { CompanyLogo } from '../components/CompanyLogo'
import { Select } from '../components/Panel'
import {
  type Application,
  type Company,
  type CompanyPatch,
  companySearchLinks,
  todayIST,
  useApplications,
  useCompanies,
  useSaveCompany,
} from '../lib/data'
import { formatShort } from '../lib/plan'

export interface CompanyRow extends Company {
  applied: number
  interviews: number
  rejected: number
  offers: number
  active: number
  lastApplied: string | null
}

/** Attach application counts to each company: by link, else by name. */
export function companyRows(companies: Company[], apps: Application[]): CompanyRow[] {
  const byId = new Map(companies.map((c) => [c.id, c]))
  const byName = new Map(companies.map((c) => [c.name.trim().toLowerCase(), c]))
  const stats = new Map<string, Omit<CompanyRow, keyof Company>>()
  for (const a of apps) {
    const c = (a.company_id && byId.get(a.company_id)) || byName.get(a.company.trim().toLowerCase())
    if (!c || a.stage === 'Shortlisted' || a.closed_reason === 'Not relevant') continue
    const s = stats.get(c.id) ?? { applied: 0, interviews: 0, rejected: 0, offers: 0, active: 0, lastApplied: null }
    s.applied += 1
    if (a.interview_on || a.offer_on || a.stage === 'Interviewing' || a.stage === 'Offer') s.interviews += 1
    if (a.closed_reason === 'Rejected') s.rejected += 1
    if (a.offer_on || a.stage === 'Offer') s.offers += 1
    if (a.stage !== 'Closed') s.active += 1
    if (a.applied_on && (!s.lastApplied || a.applied_on > s.lastApplied)) s.lastApplied = a.applied_on
    stats.set(c.id, s)
  }
  return companies.map((c) => ({
    ...c,
    ...(stats.get(c.id) ?? { applied: 0, interviews: 0, rejected: 0, offers: 0, active: 0, lastApplied: null }),
  }))
}

/** Five companies to check today: priority first, never applied first, rotating by date. Same picks all day. */
export function todaysPicks(rows: CompanyRow[], today: string, n = 5): CompanyRow[] {
  const pool = rows.filter((r) => !r.excluded && r.active === 0)
  const seed = Number(today.replaceAll('-', ''))
  const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0) + seed) % 1_000_003, 7)
  return [...pool]
    .sort((a, b) => a.priority - b.priority || Number(a.applied > 0) - Number(b.applied > 0) || hash(a.name) - hash(b.name))
    .slice(0, n)
}

export function CompaniesPage() {
  const companies = useCompanies()
  const apps = useApplications()
  const save = useSaveCompany()
  if (companies.isPending || apps.isPending) return <Loading />
  if (companies.isError || apps.isError)
    return (
      <div>
        <PageHeader title="Companies" />
        <p className="px-4 py-6 text-danger md:px-6">Could not load companies: {(companies.error ?? apps.error)?.message}</p>
      </div>
    )
  return (
    <CompaniesView
      companies={companies.data}
      apps={apps.data}
      today={todayIST()}
      onSave={(id, patch) => save.mutate({ id, patch })}
    />
  )
}

const Loading = () => (
  <div>
    <PageHeader title="Companies" />
    <p className="px-4 py-6 text-muted md:px-6">Loading companies</p>
  </div>
)

export interface CompaniesViewProps {
  companies: Company[]
  apps: Application[]
  today: string
  onSave: (id: string, patch: CompanyPatch) => void
}

export function CompaniesView({ companies, apps, today, onSave }: CompaniesViewProps) {
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('all')
  const [show, setShow] = useState('open')
  const rows = useMemo(() => companyRows(companies, apps), [companies, apps])
  const picks = useMemo(() => todaysPicks(rows, today), [rows, today])
  const categories = useMemo(() => [...new Set(companies.map((c) => c.category ?? 'Other'))].sort(), [companies])

  const shown = rows.filter((r) => {
    if (q && !r.name.toLowerCase().includes(q.trim().toLowerCase())) return false
    if (category !== 'all' && (r.category ?? 'Other') !== category) return false
    if (show === 'open' && r.excluded) return false
    if (show === 'remote' && !r.remote_friendly) return false
    if (show === 'applied' && r.applied === 0) return false
    if (show === 'never' && (r.applied > 0 || r.excluded)) return false
    if (show === 'excluded' && !r.excluded) return false
    return true
  })
  const appliedTo = rows.filter((r) => r.applied > 0).length

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Companies">
        <span className="text-[13px] text-muted">
          <span className="num text-text">{appliedTo}</span>
          <span className="num">/{rows.length}</span> applied to
        </span>
      </PageHeader>

      <section aria-label="Today's picks" className="border-b border-border px-4 py-3 md:px-6">
        <h2 className="mb-1.5 text-[13px] font-medium text-muted">Check today</h2>
        <ul className="no-scrollbar flex gap-2 overflow-x-auto text-[13px] md:flex-wrap">
          {picks.map((p) => (
            <li key={p.id} className="flex shrink-0 items-center gap-2 rounded-[10px] border border-border bg-surface px-3 py-2">
              <CompanyLogo name={p.name} size={24} />
              <CareersLink row={p} />
              <span className="ml-1.5 text-[12px] text-muted">{p.category}</span>
            </li>
          ))}
          {picks.length === 0 && <li className="text-muted">Every open company has an active application.</li>}
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-2 border-b border-border px-4 py-2 md:px-6">
        <label className="relative flex items-center">
          <Search size={14} strokeWidth={1.5} className="pointer-events-none absolute left-2 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            aria-label="Search companies"
            className="h-8 w-48 rounded-[6px] border border-border bg-bg pl-7 pr-2 text-[13px] placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </label>
        <Select
          label="Group"
          value={category}
          onChange={setCategory}
          options={[['all', 'All groups'], ...categories.map((c) => [c, c] as [string, string])]}
        />
        <Select
          label="Show"
          value={show}
          onChange={setShow}
          options={[
            ['open', 'Not excluded'],
            ['never', 'Never applied'],
            ['applied', 'Applied to'],
            ['remote', 'Remote-friendly'],
            ['excluded', 'Excluded'],
            ['all', 'Everything'],
          ]}
        />
        <span className="num ml-auto text-[12px] text-muted">{shown.length} shown</span>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full text-[13px]">
          <thead className="sticky top-0 z-10 bg-surface text-left text-[12px] text-muted">
            <tr className="border-b border-border">
              <th className="h-8 px-4 font-normal md:pl-6">Company</th>
              <th className="hidden px-2 font-normal md:table-cell">Group</th>
              <th className="px-2 text-right font-normal">Applied</th>
              <th className="hidden px-2 text-right font-normal sm:table-cell">Interviews</th>
              <th className="hidden px-2 text-right font-normal sm:table-cell">Rejected</th>
              <th className="hidden px-2 font-normal lg:table-cell">Last applied</th>
              <th className="hidden px-2 font-normal sm:table-cell">Search</th>
              <th className="px-2 font-normal">Priority</th>
              <th className="hidden px-4 font-normal sm:table-cell md:pr-6">
                <span className="sr-only">Exclude</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const links = companySearchLinks(r.name)
              return (
                <tr key={r.id} className={`border-b border-border hover:bg-surface-hover ${r.excluded ? 'text-muted' : ''}`}>
                  <td className="h-12 px-4 md:pl-6">
                    <span className="mr-2 inline-block align-middle">
                      <CompanyLogo name={r.name} size={24} />
                    </span>
                    <CareersLink row={r} />
                    {r.remote_friendly && <span className="ml-1.5 text-[12px] text-info">Remote</span>}
                  </td>
                  <td className="hidden px-2 text-muted md:table-cell">{r.category}</td>
                  <td className="num px-2 text-right">{r.applied || '-'}</td>
                  <td className={`num hidden px-2 text-right sm:table-cell ${r.interviews ? 'text-accent' : ''}`}>{r.interviews || '-'}</td>
                  <td className="num hidden px-2 text-right sm:table-cell">{r.rejected || '-'}</td>
                  <td className="num hidden px-2 text-muted lg:table-cell">{r.lastApplied ? formatShort(r.lastApplied) : '-'}</td>
                  <td className="hidden sm:table-cell px-2">
                    <span className="flex gap-2.5 text-[12px]">
                      <a href={links.linkedin} target="_blank" rel="noreferrer" className="text-info hover:underline">
                        LinkedIn
                      </a>
                      <a href={links.naukri} target="_blank" rel="noreferrer" className="text-info hover:underline">
                        Naukri
                      </a>
                    </span>
                  </td>
                  <td className="px-2">
                    <select
                      aria-label={`Priority for ${r.name}`}
                      value={r.priority}
                      onChange={(e) => onSave(r.id, { priority: Number(e.target.value) as 1 | 2 | 3 })}
                      className="h-6 rounded-[6px] border border-border bg-bg px-1 text-[12px] focus:border-accent focus:outline-none"
                    >
                      <option value={1}>Dream</option>
                      <option value={2}>Target</option>
                      <option value={3}>Practice</option>
                    </select>
                  </td>
                  <td className="hidden sm:table-cell px-4 text-right md:pr-6">
                    <button
                      type="button"
                      onClick={() => onSave(r.id, { excluded: !r.excluded })}
                      className="text-[12px] text-muted hover:text-text"
                    >
                      {r.excluded ? 'Include' : 'Exclude'}
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {shown.length === 0 && <p className="px-4 py-4 text-muted md:px-6">No companies match.</p>}
      </div>
    </div>
  )
}

function CareersLink({ row }: { row: CompanyRow }) {
  const href = row.careers_url ?? companySearchLinks(row.name).search
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      title={row.careers_url ? 'Careers page' : 'No careers page saved: web search'}
      className="inline-flex items-center gap-1 font-medium hover:text-accent"
    >
      {row.name}
      <ExternalLink size={12} strokeWidth={1.5} className="text-muted" />
    </a>
  )
}
