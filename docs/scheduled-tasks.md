# Scheduled tasks

Six jobs keep Cadence running. Every one of them writes a row to the run log
(`engine.log_run`), so the Automation page shows, day by day, whether it ran, skipped or failed.
A day with no row is shown as **missing**: that is how you spot a task that silently did not run.

| Task | When (IST) | Runs in | Needs |
| --- | --- | --- | --- |
| Nightly close | 00:05 daily | Supabase pg_cron | nothing (logs itself) |
| Morning email | 05:42 daily | claude.ai scheduled task | Supabase + Gmail connectors |
| 9:30 PM nudge | 21:30 daily | claude.ai scheduled task | Supabase + Gmail connectors |
| Job scan | 07:00 daily, from `scan_from` | Claude desktop scheduled task | Supabase connector, Claude's browser, Gmail |
| Weekly coach | Sunday 19:00 | claude.ai scheduled task | Supabase connector |

All prompts use project `<project-ref>`. The Supabase connector runs SQL as `postgres`,
so tasks call the private `engine.*` functions. The app cannot call them.

```sql
-- task: nightly_close | morning_email | nudge | job_scan | weekly_coach
-- status: ok | sent | skipped | error
select engine.log_run('morning_email', 'sent', 'W1 D2: 3 new, 4 revisions');
select engine.log_run('job_scan', 'error', 'LinkedIn asked for a sign-in', '{"step": "linkedin"}');
```

Every prompt below ends with the same rule: **if any step fails, log `error` with the reason, and
stop.** A failed run that logs is visible; a failed run that does not log shows as missing.

## Morning email (05:42)

> Using the Supabase connector, run `select engine.email_plan();` on project <project-ref>.
> Using the Gmail connector, send an email from and to your Gmail address (do not use Resend).
> Subject: "Cadence: W{plan_week} · Day {plan_day} · {day_type}". Body as in docs/email-switch.md, Task 1.
> Then run `select engine.log_run('morning_email', 'sent', 'W{plan_week} D{plan_day}: {n} new, {m} revisions');`.
> If any step fails, run `select engine.log_run('morning_email', 'error', '<what failed>');` and stop.
> No emoji. Do not change any other data.

## 9:30 PM nudge

> Using the Supabase connector, run `select engine.email_plan();` on project <project-ref>.
> If `nudge` is true, send the nudge email as in docs/email-switch.md, Task 2, then run
> `select engine.log_run('nudge', 'sent', 'Nothing logged');`.
> If `nudge` is false, send nothing and run
> `select engine.log_run('nudge', 'skipped', 'Logged {logged.new} new, {logged.revisions} revisions');`.
> If any step fails, log `error` with the reason and stop. No emoji.

## Weekly coach (Sunday 19:00)

The coach proposes changes; it never applies them. You accept or dismiss each one on the
Automation page. Accepting a revision boost brings the weak problems into tomorrow's revisions;
accepting new match weights changes how the job scan scores jobs.

> On project <project-ref>, run `select engine.weekly_insights();`.
> 1. For each entry in `weak_topics` (3 or more attempts in 14 days, 40% or more not clean), run
>    `select engine.add_suggestion('revision_boost', 'Extra revision: {topic}', '{misses} of {attempts} attempts were not clean in 2 weeks.', jsonb_build_object('topic', '{topic}', 'problem_ids', '{weak_problem_ids}'::jsonb));`
>    At most 3 topics, worst first.
> 2. Read `applications.by_match` and `applications.by_referral`. Only if `by_match` covers at least 15
>    applied jobs: when high-score jobs do not interview more than low-score
>    ones, or referrals clearly convert better, propose new weights that add up to 100 with
>    `select engine.add_suggestion('match_weights', '<one-line title>', '<the numbers behind it>', '{"weights": {...}}');`.
>    Move at most 10 points in a week. Otherwise propose nothing.
> 3. If something else stands out (a stalled checkpoint, no applications this week), add one
>    `note` suggestion with a plain one-line title.
> 4. Run `select engine.log_run('weekly_coach', 'ok', '{n} suggestions');`. On failure log `error` and stop.
> Never change problems, revisions or settings directly.

## Job scan (07:00, Claude desktop)

This one runs in the **Claude desktop app** because it needs a browser that is signed in to
LinkedIn and Naukri (Claude's built-in browser). Keep the Claude app open and the computer awake overnight, or the run
shows as missing and runs at the next launch.

It only **shortlists**. Nothing is submitted until you approve the batch.

> Read the scan settings: `select * from public.job_settings where user_id = engine.owner_uid();`
> If today is before `scan_from`, run `select engine.log_run('job_scan', 'skipped', 'Not started');` and stop.
>
> 1. **Find.** For today's 5 company picks and the Dream list, check career pages (Greenhouse,
>    Lever and Ashby have public job APIs; use them). Then search LinkedIn (past 24 hours, levels
>    Entry and Associate, `NOT staff NOT lead NOT principal NOT manager NOT architect`) and Naukri
>    (experience 3, last day) for every title in `titles`, in India or remote. Career-page postings: last 3 days only. Titles vary by company: also
>    take a posting whose title is not on the list when its duties match (for example "Engineer II",
>    "Developer 2", "Consultant - Software Engineer"). A "Senior" title is fine when it asks for
>    `max_years_required` years or fewer.
> 2. **Filter.** Skip a job when it asks for more than `max_years_required` years, shows pay below
>    `min_ctc_lpa`, is at an excluded company, or its `job_url` is already in `applications`.
> 3. **Score** 0 to 100 with `weights` against the master resume (Resumes page, kind master).
>    Keep the best, up to `daily_target`, scoring 60 or more.
> 4. **Log** each as a row in `public.applications` with `user_id = engine.owner_uid()`,
>    `stage = 'Shortlisted'`, `entry_type = 'automated'`, company, role, `source` (LinkedIn,
>    Naukri, Careers page), `job_url`, `location`, `match_score`, and `match_notes` in two lines
>    ("Strong: ... Missing: ..."). The company link fills itself.
> 5. **Resume.** For a job scoring 75 or more where the master resume misses its must-have
>    keywords, prepare a tailored LaTeX version (never add experience that is not in the master),
>    add a `public.resumes` row (`kind = 'tailored'`, `status = 'draft'`, `target` = company and role)
>    with its Overleaf link, and set the job's `resume_id`.
> 6. **Referral.** For a Dream company or a score of 80 or more, set `next_step = 'Ask for referral'`
>    and draft the message in `notes`.
> 7. Email a digest from and to your Gmail address, subject "Cadence jobs: {n} to apply before 10 AM": count, the top 5 with score and link,
>    and the Applications link. Then run `select engine.log_run('job_scan', 'ok', '{n} shortlisted, {r} resumes to review');`.
> If a site asks for a sign-in, OTP or CAPTCHA, do not try to pass it: skip that site, note it in
> the log message, and continue. If the whole run fails, log `error` and stop.

Why 7 AM: it catches everything posted overnight (US and remote companies) and the previous day's
Indian postings, and the list is ready before HR starts reviewing around 9:30 to 10 AM. LinkedIn and
Naukri are searched for the past 24 hours by title, so any company can appear. Career pages
(15 listed companies a run) keep only postings from the last 3 days.

### Applying (every morning before 10 AM, about 15 minutes)

1. Applications, filter Automated, column Shortlisted.
2. For each job: open the link, check the resume (Resumes page), then apply yourself on
   LinkedIn or Naukri (their rules forbid bots), or say "submit the approved batch" for career-page jobs.
3. Move the card to Applied. The date stamps itself and the company's numbers update.
4. Not interested? Move it to Closed with reason "Withdrawn", so the coach learns from it.

## Overleaf resumes

Overleaf has no API, and its git access needs a paid plan, so Claude works through the browser:

- **Read the master once.** Sign in to Overleaf in Claude's browser pane, then Claude reads the
  master project's `main.tex` and keeps it as the Resumes page's master entry.
- **Make a tailored copy.** Claude opens the master, uses Overleaf's Copy, renames it
  (`backend-dotnet-v1`), edits the copy and recompiles. The master is never edited.
  Without a session, Claude can instead post the LaTeX to Overleaf's "Open in Overleaf" link,
  which creates a new project in your account.
- **Review.** The new project's URL goes on the Resumes page as a draft. You open it, compare,
  download the PDF, and mark it Approved. Only approved resumes are used for applying.

## Solution notes (Sunday 18:00, Claude desktop)

Task `cadence-solution-notes` writes a short revision and pattern note for every solution saved on the
Problems page in the last 8 days that has none yet. It logs `solution_notes`.
