import { PageHeader } from '../components/Layout'

// Read-only: how to run a day, a week and a checkpoint with Cadence. Text only, no data.

const SECTIONS = [
  ['daily-loop', 'The daily loop'],
  ['outcomes', 'Logging an outcome'],
  ['week', 'Day by day'],
  ['special-days', 'Light, off and missed days'],
  ['sunday', 'Sunday review'],
  ['checkpoints', 'Checkpoint days'],
  ['screens', 'The other screens'],
  ['jobs', 'Applications'],
  ['job-search', 'Companies, resumes and the job scan'],
  ['automation', 'Automation'],
] as const

export function Guide() {
  return (
    <div>
      <PageHeader title="Guide">
        <span className="text-[13px] text-muted">How to use Cadence, day by day</span>
      </PageHeader>
      <div className="mx-auto flex max-w-[1100px] gap-10 px-4 py-6 md:px-6">
        <nav aria-label="On this page" className="sticky top-6 hidden w-48 shrink-0 self-start text-[13px] lg:block">
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-muted">On this page</p>
          <ul className="flex flex-col gap-1.5">
            {SECTIONS.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="text-muted hover:text-text">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <article className="min-w-0 max-w-[720px] flex-1 text-[14px] leading-6">
          <p className="text-muted">
            Cadence decides what to do each day. Your job is to do it and log it honestly. The plan runs 16 weeks from Mon 7 Dec 2026,
            and adjusts itself when you fall behind or get ahead.
          </p>

          <Section id="daily-loop" title="The daily loop">
            <Steps
              items={[
                [
                  '5:42 AM: read the email',
                  "It is the same list the app shows: today's new problems (Solve), due revisions (Revise), catch-up items on Friday and Saturday, and tonight's prep item. It also gives your week's progress, your streak and the next checkpoint. Nothing to do in the email itself.",
                ],
                [
                  'Open Today',
                  'Start with Revise: the oldest revisions are listed first. A day has at most 3 Hard problems and at most 2 Hard revisions; other Hard revisions wait for the next days. On a comeback day, the first one is marked easy win; do it first to get moving.',
                ],
                [
                  'Solve the new problems in order',
                  'New problems follow the A2Z sheet order, one topic at a time: DP, Graphs, Tries, Heaps, Greedy, then the rest. Open the LeetCode, GFG or TUF icon and solve. Then press Clean, Struggled or Failed (keys 1, 2, 3). The row leaves the list and the next one is focused.',
                ],
                ['Tonight', 'Read or practise the prep item (CS, LLD, HLD, behavioral) and press Done (Enter).'],
                [
                  '9:30 PM: the nudge',
                  'If nothing is logged by 9:30 PM, an email reminds you. One revision or one problem is enough to keep the streak on a light day.',
                ],
              ]}
            />
            <Tip>
              Problems you skip today are not added to tomorrow. They go to the catch-up pile, which is cleared on Friday night and Saturday
              morning.
            </Tip>
          </Section>

          <Section id="outcomes" title="Logging an outcome">
            <Table
              head={['Button', 'Use it when', 'Next revision']}
              rows={[
                ['Clean (1)', 'Solved alone, within time, no hints', 'Moves up a step: 1, 3, 7, 21 days, then Mastered'],
                ['Struggled (2)', 'Solved, but slowly or after a hint', 'Same interval again'],
                ['Failed (3)', 'Could not solve, or read the answer', 'Back to 1 day'],
              ]}
            />
            <p className="mt-3">
              Be strict: a generous Clean hides a weak spot until an interview finds it. Made a mistake? Press the undo button on the
              logged row.
            </p>
          </Section>

          <Section id="week" title="Day by day">
            <Table
              head={['Day', 'New', 'Revisions', 'Also']}
              rows={[
                ['Mon, Tue, Thu', '3', '4', 'Prep item tonight'],
                ['Wed', '2', '4', 'One timed set: solve against the clock as in an interview'],
                ['Fri', '3', '4', 'Catch-up pile tonight (up to 3)'],
                ['Sat', '6', '4', 'Catch-up 10:00 to 12:30 (up to 5)'],
                ['Sun', '0', '6', 'Weekly contest, then the Sunday review'],
              ]}
            />
            <p className="mt-3">
              When this week's new problems run out early, spare slots turn into extra revisions (3 per unused problem). The prep items of
              the week are spread across the days up to Saturday.
            </p>
          </Section>

          <Section id="special-days" title="Light, off and missed days">
            <dl className="flex flex-col gap-3">
              <Def term="Light day">
                Busy day ahead? Set it in advance with the Light day control on Today. The plan becomes 2 revisions (or 1 new problem if
                nothing is due). Cadence also makes the next day light by itself if you logged only 1 or 2 items.
              </Def>
              <Def term="Off day">Planned rest. No list, no nudge. Does not break the streak.</Def>
              <Def term="Zero day">
                A planned day with nothing logged. It breaks the streak, and the next day opens with "Don't miss two days in a row."
              </Def>
              <Def term="Comeback day">
                The day after a zero day runs at half capacity. It starts with one easy win, then the 2 most important new problems.
                Finish it and you are back to normal the next day.
              </Def>
              <Def term="Catch-up pile">
                Holds unsolved problems. When it passes 8, Cadence drops the least useful ones and lists them in the email: Easy problems
                in nearly finished topics first, then theory rows, then Mediums you have already solved a close copy of. It never drops
                revisions, Hard Graph or DP problems, LLD/HLD items or mocks.
              </Def>
              <Def term="Streak">Days with at least 1 new problem or 2 revisions. A light day keeps it with any one item.</Def>
            </dl>
          </Section>

          <Section id="sunday" title="Sunday review">
            <Steps
              items={[
                ['Morning', 'Do the weekly contest, then the 6 revisions.'],
                ['Open Progress', 'Fill in the two-minute review: contest rank, hours studied, one line on what went well or badly.'],
                [
                  'Check the re-plan',
                  'If you are more than a week behind, Cadence offers to move the next checkpoint by a week. If you finished everything, it offers to pull next week’s first topic forward. One click accepts it.',
                ],
                ['Look ahead', 'Read next week’s topics on Progress so Monday holds no surprises.'],
              ]}
            />
          </Section>

          <Section id="checkpoints" title="Checkpoint days">
            <p>Each checkpoint is a target date on Progress. On the day:</p>
            <Table
              head={['Date', 'Target', 'On the day']}
              rows={[
                ['27 Dec', 'DP done', 'Solve 3 DP Mediums timed; Failed ones come back tomorrow'],
                ['10 Jan', 'Graphs done', 'Solve 3 Graph Mediums timed; clear the catch-up pile'],
                ['24 Jan', 'Tries, Heaps and Greedy done', 'Check the Tries, Heaps and Greedy bars on Progress'],
                ['31 Jan', 'A2Z sheet 100%', 'Problems: Status Todo should be empty'],
                ['14 Feb', 'Interview-ready test', 'A full mock: 2 problems in 60 minutes, plus one design question'],
                ['28 Feb', '4+ mocks, 3+ interview loops', 'Count mocks on Prep and interviews on Applications'],
                ['28 Mar', 'Offers or final rounds', 'Review Applications analytics; decide where to push'],
              ]}
            />
            <Tip>Missed a checkpoint? Accept the Sunday re-plan instead of cramming. A one-week slip costs less than burning out.</Tip>
          </Section>

          <Section id="screens" title="The other screens">
            <dl className="flex flex-col gap-3">
              <Def term="Problems">
                The whole A2Z sheet. Press / to search; filter by Topic and then Subtopic, status, confidence or due date; j and k to
                move; Enter opens the details panel with your note and every attempt.
              </Def>
              <Def term="Prep">
                CS, LLD, HLD, behavioral and job prep items by track. Behavioral items have a STAR editor (Situation, Task, Action,
                Result). Write each story once and rehearse it before interviews.
              </Def>
              <Def term="Progress">
                Problems solved against the plan line, week by week targets, topic bars, checkpoints and the Sunday review.
              </Def>
              <Def term="Shortcuts">Press ? anywhere. g then t, p, r, a, g, c, v, l, m or h jumps between screens.</Def>
            </dl>
          </Section>

          <Section id="jobs" title="Applications">
            <p>
              Each application is either Manual (you applied) or Automated (found and prepared by the Claude job task). Shortlisted
              holds matched jobs not applied yet, including the ones where a referral is worth asking for first.
            </p>
            <ul className="mt-2 list-disc pl-5">
              <li>Move a card through Applied, OA, Interviewing, Offer, Closed. Dates are recorded on their own.</li>
              <li>When closing, say why (Rejected, No response). Analytics uses it.</li>
              <li>Set a next step and its date: overdue ones turn red.</li>
              <li>Analytics shows the funnel, reply and interview rates, weekly pace, and what converts: referral or not, source, match score.</li>
            </ul>
          </Section>

          <Section id="job-search" title="Companies, resumes and the job scan">
            <ul className="list-disc pl-5">
              <li>
                Companies lists your target companies with their careers page, plus LinkedIn and Naukri searches set to your experience.
                Today's picks are five companies to look at today; they change every day.
              </li>
              <li>Applied, interviews and rejected counts come from Applications, matched by company name.</li>
              <li>Set a company to Dream, Target or Practice, or exclude it. The job scan follows these.</li>
              <li>
                Resumes holds the master and every tailored copy, each with its Overleaf link. Review a draft, download the PDF, then mark
                it Approved. Pick the resume on an application to see which one gets interviews.
              </li>
              <li>
                The job scan runs at 7 AM and emails the list. Apply before 10 AM, when HR starts reviewing: it adds up to 8 matched jobs as Shortlisted, and nothing is sent until you apply, then move
                the card to Applied.
              </li>
            </ul>
          </Section>

          <Section id="automation" title="Automation">
            <p>
              One row per scheduled task, one square per day: ran, skipped, failed or missing. Missing means the task did not report, so
              check it. A failed square shows the reason.
            </p>
            <p className="mt-2">
              On Sunday evening the coach suggests extra revision for weak topics and, once there is enough data, new match weights for
              the job scan. Nothing changes until you press Accept.
            </p>
          </Section>
        </article>
      </div>
    </div>
  )
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-4 border-t border-border pt-5 mt-6">
      <h2 id={`${id}-h`} className="mb-3 text-[16px] font-semibold">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Steps({ items }: { items: [string, string][] }) {
  return (
    <ol className="flex flex-col gap-3">
      {items.map(([head, body], i) => (
        <li key={head} className="grid grid-cols-[24px_1fr] gap-2">
          <span className="num pt-px text-accent">{i + 1}</span>
          <div>
            <p className="font-medium">{head}</p>
            <p className="text-muted">{body}</p>
          </div>
        </li>
      ))}
    </ol>
  )
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-border text-left text-[12px] text-muted">
            {head.map((h) => (
              <th key={h} className="py-1.5 pr-4 font-normal">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-b border-border align-top">
              {r.map((c, i) => (
                <td key={i} className={`py-1.5 pr-4 ${i === 0 ? 'whitespace-nowrap font-medium' : 'text-muted'}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Def({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-medium">{term}</dt>
      <dd className="text-muted">{children}</dd>
    </div>
  )
}

function Tip({ children }: { children: React.ReactNode }) {
  return <p className="mt-3 border-l-2 border-accent pl-3 text-[13px] text-muted">{children}</p>
}
