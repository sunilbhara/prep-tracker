import { type AppStats, appStats, type Breakdown, pct } from '../lib/appStats'
import type { Application } from '../lib/data'
import { formatShort } from '../lib/plan'
import { Bar, Stat, Ticker } from './Stats'

/** Job-search analytics: funnel, rates, weekly pace and what converts. */
export function AppAnalytics({ apps, today }: { apps: Application[]; today: string }) {
  const s = appStats(apps, today)

  if (s.applied === 0 && s.shortlisted === 0) {
    return (
      <p className="px-4 py-6 text-muted md:px-6">
        No applications yet. Numbers appear here once you add one, by hand or from the job task.
      </p>
    )
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto">
      <div className="grid grid-cols-2 border-b border-border md:grid-cols-6">
        <Stat label="Applied">
          <Ticker value={s.applied} className="num text-[20px] font-semibold" />
          <span className="ml-1.5 text-[12px] text-muted">
            <span className="num">{s.thisWeek}</span> this week
          </span>
        </Stat>
        <Stat label="Response rate">
          <span className="num text-[20px] font-semibold">{pct(s.responseRate)}</span>
        </Stat>
        <Stat label="Interview calls">
          <Ticker value={s.interviews} className="num text-[20px] font-semibold text-accent" />
          <span className="ml-1.5 num text-[12px] text-muted">{pct(s.interviewRate)}</span>
        </Stat>
        <Stat label="Offers">
          <Ticker value={s.offers} className="num text-[20px] font-semibold text-success" />
        </Stat>
        <Stat label="First reply">
          <span className="num text-[20px] font-semibold">
            {s.medianDaysToResponse === null ? '-' : Math.round(s.medianDaysToResponse)}
          </span>
          <span className="ml-1.5 text-[12px] text-muted">days, median</span>
        </Stat>
        <Stat label="No reply 3+ weeks">
          <span className={`num text-[20px] font-semibold ${s.noReply ? 'text-warning' : ''}`}>{s.noReply}</span>
        </Stat>
      </div>

      <div className="grid md:grid-cols-2 md:divide-x md:divide-border">
        <Section title="Funnel">
          <Funnel s={s} />
        </Section>
        <Section title="Applied per week">
          <Weeks weeks={s.weeks} />
        </Section>
      </div>

      <div className="grid md:grid-cols-2 md:divide-x md:divide-border">
        <Section title="Manual vs automated">
          <Table rows={s.byType} />
        </Section>
        <Section title="Referral">
          <Table rows={s.byReferral} />
        </Section>
      </div>
      <div className="grid md:grid-cols-2 md:divide-x md:divide-border">
        <Section title="By source">
          <Table rows={s.bySource} />
        </Section>
        <Section title="Automated, by match score">
          {s.byMatch.length ? <Table rows={s.byMatch} /> : <Empty>No automated applications yet.</Empty>}
        </Section>
      </div>
      <Section title="Closed">
        {s.closedReasons.length ? (
          <ul className="px-4 pb-3 text-[13px] md:px-6">
            {s.closedReasons.map((r) => (
              <li key={r.reason} className="flex h-7 items-center justify-between border-b border-border last:border-b-0">
                <span className="text-muted">{r.reason}</span>
                <span className="num">{r.n}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nothing closed yet.</Empty>
        )}
      </Section>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 border-b border-border">
      <h2 className="flex h-9 items-center px-4 text-[12px] font-medium uppercase tracking-wide text-muted md:px-6">{title}</h2>
      {children}
    </section>
  )
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="px-4 pb-3 text-[13px] text-muted md:px-6">{children}</p>
)

function Funnel({ s }: { s: AppStats }) {
  const steps: [string, number, string][] = [
    ['Shortlisted', s.shortlisted, 'bg-muted'],
    ['Applied', s.applied, 'bg-info'],
    ['Got a reply', s.responded, 'bg-info'],
    ['Online assessment', s.oa, 'bg-warning'],
    ['Interview', s.interviews, 'bg-accent'],
    ['Offer', s.offers, 'bg-success'],
  ]
  return (
    <ul className="px-4 pb-3 text-[13px] md:px-6">
      {steps.map(([label, n, color]) => (
        <li key={label} className="grid h-8 grid-cols-[140px_1fr_44px] items-center gap-3">
          <span className="text-muted">{label}</span>
          <Bar done={n} total={Math.max(s.applied, s.shortlisted, 1)} color={color} className="" label={`${label}: ${n}`} />
          <span className="num text-right">{n}</span>
        </li>
      ))}
    </ul>
  )
}

function Weeks({ weeks }: { weeks: AppStats['weeks'] }) {
  const max = Math.max(1, ...weeks.map((w) => w.applied))
  return (
    <ul className="px-4 pb-3 text-[13px] md:px-6">
      {weeks.map((w) => (
        <li key={w.start} className="grid h-7 grid-cols-[64px_1fr_76px] items-center gap-3">
          <span className="num text-muted">{formatShort(w.start)}</span>
          <Bar
            done={w.applied}
            total={max}
            color="bg-info"
            className=""
            label={`Week of ${formatShort(w.start)}: ${w.applied} applied`}
          />
          <span className="num text-right">
            {w.applied}
            {w.interviews > 0 && <span className="text-accent"> · {w.interviews} int</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

function Table({ rows }: { rows: Breakdown[] }) {
  return (
    <table className="mb-3 w-full text-[13px]">
      <thead>
        <tr className="text-left text-[12px] text-muted">
          <th className="px-4 py-1 font-normal md:pl-6"> </th>
          <th className="px-2 py-1 text-right font-normal">Applied</th>
          <th className="px-2 py-1 text-right font-normal">Replies</th>
          <th className="px-2 py-1 text-right font-normal">Interviews</th>
          <th className="px-4 py-1 text-right font-normal md:pr-6">Rate</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className="border-t border-border">
            <th scope="row" className="h-8 px-4 text-left font-normal md:pl-6">
              {r.key}
            </th>
            <td className="num px-2 text-right">{r.applied}</td>
            <td className="num px-2 text-right">{r.responded}</td>
            <td className="num px-2 text-right">{r.interviews}</td>
            <td className="num px-4 text-right md:pr-6">{pct(r.interviewRate)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
