import { PageHeader } from '../components/Layout'
import { todayIST } from '../lib/data'

// The 16-week plan to a new job: study and job search side by side. Read-only.

export interface Phase {
  name: string
  weeks: [number, number]
  dates: string
  goal: string
  study: string[]
  jobs: string[]
  exit: string
}

export const PHASES: Phase[] = [
  {
    name: 'Foundation',
    weeks: [1, 5],
    dates: '7 Dec to 10 Jan',
    goal: 'Finish the A2Z backlog through DP, and get the job-search machinery ready.',
    study: [
      'A2Z in sheet order, one topic at a time: DP (W1 to W3), then graphs (W3 to W5)',
      'CS: OOP and SOLID in C#, DBMS and SQL, OS, networks, .NET async',
      'Weekly contest every Sunday, from W1',
    ],
    jobs: [
      'W1: update Foundit; create Instahyre, Wellfound and Cutshort profiles',
      'W2: master resume reviewed; job scan starts (Practice and Target companies only)',
      'From W2: 8 to 12 applications a week, mostly Practice tier, to get interview practice early',
    ],
    exit: '27 Dec: DP done. 10 Jan: Graphs done',
  },
  {
    name: 'Depth',
    weeks: [6, 9],
    dates: '11 Jan to 7 Feb',
    goal: 'Graphs, tries and strings done; LLD practice; the first real interview loops.',
    study: [
      'A2Z: tries, heaps and greedy (W6, W7), then the remaining problems (W7, W8), then revision passes',
      'LLD: patterns, then Parking Lot, Tic-Tac-Toe, Splitwise, BookMyShow, Elevator',
      'HLD fundamentals from W9',
    ],
    jobs: [
      '15 to 20 applications a week; Target tier opens fully',
      'W8 (from 25 Jan): referral asks for Dream companies, 5 a week',
      'Every interview gets a short debrief in Applications notes',
    ],
    exit: '24 Jan: Tries, Heaps and Greedy done. 31 Jan: A2Z 100%',
  },
  {
    name: 'Interview mode',
    weeks: [10, 12],
    dates: '8 Feb to 28 Feb',
    goal: 'Interview-ready on all three rounds: DSA, design, behavioral.',
    study: [
      'Revision passes by topic; company-tagged problem lists',
      'HLD: URL shortener, rate limiter, chat, news feed, ride-hailing',
      '6 STAR stories written and rehearsed; 4 mocks',
    ],
    jobs: [
      'Peak: 20 to 25 applications and 5 referral asks a week',
      'Dream companies applied to through referrals',
      'Track every loop: rounds, feedback, next step date',
    ],
    exit: '14 Feb: interview-ready test. 28 Feb: 4+ mocks, 3+ loops',
  },
  {
    name: 'Close',
    weeks: [13, 16],
    dates: '1 Mar to 28 Mar',
    goal: 'Convert loops into offers and negotiate.',
    study: ['2 problems a day plus contests', 'Company-specific prep before each loop', '2 mocks a week on weak spots'],
    jobs: [
      'Keep applying until 2 offers are in hand',
      'Negotiate with competing offers; aim above your minimum for product companies',
      'Decide by 28 Mar',
    ],
    exit: '28 Mar: offers or final rounds',
  },
]

export const RHYTHM: [string, string][] = [
  ['Every morning', 'The 5:42 AM email: the day’s list. Open Today and work it top to bottom.'],
  ['Every evening', 'Log what you did. If nothing is logged by 9:30 PM, the nudge arrives.'],
  ['Every morning, by 10 AM', 'Apply to the 7 AM job list: open each Shortlisted job, apply, move it to Applied (15 minutes).'],
  ['Tue and Fri', 'Send that week’s referral asks; Claude drafts them.'],
  ['Sunday', 'Contest, revisions, the 2-minute review. Then read the coach’s suggestions on Automation.'],
  ['Checkpoint days', 'Check the target on Progress. Behind? Accept the re-plan rather than cram.'],
]

export function PlanPage() {
  return <PlanView today={todayIST()} />
}

export function PlanView({ today }: { today: string }) {
  const start = Date.parse('2026-12-07T00:00:00Z')
  const week = Math.floor((Date.parse(`${today}T00:00:00Z`) - start) / (7 * 86_400_000)) + 1
  return (
    <div className="pb-8">
      <PageHeader title="Plan">
        <span className="text-[13px] text-muted">
          16 weeks to a new job ·{' '}
          {week < 1 ? 'starts Mon 7 Dec' : week > 16 ? 'plan finished' : <span className="num text-text">Week {week}</span>}
        </span>
      </PageHeader>
      <div className="mx-auto max-w-[960px] px-4 md:px-6">
        <p className="mt-4 text-[14px] text-muted">
          Two tracks run together: study keeps you interview-ready, and the job search keeps interviews coming. Applications start early on
          Practice companies so the first real interviews are not your Dream ones.
        </p>

        <ol className="mt-5 border-l-2 border-border">
          {PHASES.map((p) => {
            const now = week >= p.weeks[0] && week <= p.weeks[1]
            return (
              <li
                key={p.name}
                aria-current={now ? 'step' : undefined}
                className={`relative mb-4 ml-5 rounded-[10px] border p-4 ${now ? 'border-accent bg-surface' : 'border-border'}`}
              >
                <span
                  aria-hidden
                  className={`absolute -left-[27px] top-5 h-3 w-3 rounded-full border-2 ${
                    week > p.weeks[1] ? 'border-success bg-success' : now ? 'border-accent bg-accent' : 'border-border bg-bg'
                  }`}
                />
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <h2 className="text-[16px] font-semibold">{p.name}</h2>
                  <span className="num text-[13px] text-muted">
                    W{p.weeks[0]} to W{p.weeks[1]} · {p.dates}
                  </span>
                  {now && <span className="text-[12px] font-medium text-accent">Now</span>}
                </div>
                <p className="mt-1 text-[14px]">{p.goal}</p>
                {now && (
                  <div className="mt-2 flex gap-1" role="img" aria-label={`Week ${week - p.weeks[0] + 1} of ${p.weeks[1] - p.weeks[0] + 1} in this phase`}>
                    {Array.from({ length: p.weeks[1] - p.weeks[0] + 1 }, (_, i) => (
                      <span key={i} className={`h-1.5 flex-1 rounded-full ${p.weeks[0] + i <= week ? 'bg-accent' : 'bg-border'}`} />
                    ))}
                  </div>
                )}
                <div className="mt-2 grid gap-4 text-[13px] md:grid-cols-2">
                  <div>
                    <h3 className="mb-1 text-[13px] font-medium text-muted">Study</h3>
                    <ul className="list-disc space-y-0.5 pl-4 text-muted">
                      {p.study.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="mb-1 text-[13px] font-medium text-muted">Job search</h3>
                    <ul className="list-disc space-y-0.5 pl-4 text-muted">
                      {p.jobs.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                <p className="mt-2 text-[13px]">
                  <span className="text-muted">Done when: </span>
                  {p.exit}
                </p>
              </li>
            )
          })}
        </ol>

        <section aria-label="Rhythm" className="border-t border-border pt-4">
          <h2 className="mb-2 text-[16px] font-semibold">The rhythm</h2>
          <dl className="grid gap-x-6 gap-y-1.5 text-[13px] sm:grid-cols-[140px_1fr]">
            {RHYTHM.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-medium">{k}</dt>
                <dd className="text-muted">{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-label="Weekly hours" className="mt-4 border-t border-border pt-4 text-[13px]">
          <h2 className="mb-2 text-[16px] font-semibold">Time budget</h2>
          <p className="text-muted">
            Weekdays 2.5 to 3 hours (problems in the morning or after work, prep item at night). Saturday 6 hours. Sunday 4 hours
            including the contest. Job search: about 2 hours a week of your time; scanning and drafting run without you.
          </p>
        </section>
      </div>
    </div>
  )
}
