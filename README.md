<div align="center">

<img src="public/favicon.svg" width="72" height="72" alt="Cadence logo" />

# Cadence

**A daily coach for interview prep and the job search, run by AI agents.**

Cadence turns a 16-week plan into one list each morning: which problems to solve, which to revise, and what to read tonight. A PostgreSQL engine schedules spaced revisions and re-plans after missed days. Claude agents send the daily email, scan job boards, shortlist matching jobs with tailored resumes, and coach the plan every Sunday. Nothing changes until you approve it.

[![React](https://img.shields.io/badge/React-19-149eca?logo=react)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)](https://vite.dev)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38bdf8?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ecf8e?logo=supabase&logoColor=white)](https://supabase.com)
[![Claude](https://img.shields.io/badge/Claude-agents_via_MCP-d97757)](https://www.anthropic.com/claude)
[![License: MIT](https://img.shields.io/badge/License-MIT-0e9f90.svg)](LICENSE)

</div>

![Today screen](docs/screenshots/today-dark.png)

## Why

A study plan in a spreadsheet works for a week. Then a day gets missed, revisions pile up, and nobody tells you which ten problems matter today. A job search has the same problem: the postings worth applying to appear overnight and are gone from the top of the pile by noon.

Cadence does the bookkeeping for both. You open one screen, work the list, and log how each problem went. The engine and the agents handle the rest.

## Features

### Daily plan

- **Today**: the day's new problems, due revisions (oldest first), catch-up items and one study topic for tonight. Log each as Clean, Struggled or Failed with one key.
- **Spaced repetition**: a solved problem comes back after 1, 3, 7 and 21 days, then counts as mastered. A struggle repeats the same interval; a failure starts again at 1 day.
- **Adaptive days**: mark a light day and the plan shrinks. After a missed day, the next one is a comeback day that starts with an easy win. Nothing is ever silently dropped: trimmed work is listed.
- **Checkpoints and re-planning**: dated goals (for example "Heaps, Greedy and backlog done by 3 Jan"). The Sunday review proposes pulling work forward or pushing it back.
- **Problems and Prep**: the whole problem bank (A2Z sheet, 400+ problems) with topic and subtopic filters, and a second track for CS fundamentals, LLD and HLD.
- **Progress**: solved against the plan line, week-by-week targets and a 2-minute Sunday review.

### Job search

- **Applications**: a board from Shortlisted to Offer, each card with its source, match score, referral flag, resume used and next step. Stage dates stamp themselves.
- **Analytics**: funnel, response and interview rates, applications per week, and what converts: manual against automated, by source, with or without a referral, by match score.
- **Companies**: 180+ target companies with their careers pages and one-click LinkedIn and Naukri searches tuned to your experience. Five companies to check today, different every day. Applied, interview and rejection counts per company.
- **Resumes**: the master resume and every tailored copy in Overleaf, with which applications each one went to and how many interviews it got.

### AI agents and automation

| Agent | When | What it does |
| --- | --- | --- |
| Nightly close | 00:05, pg_cron | Closes the day, moves unfinished work to catch-up, schedules revisions |
| Morning email | 05:42, Claude | Emails the day's list through Gmail |
| Evening nudge | 21:30, Claude | Emails a reminder only if nothing was logged |
| Job scan | 07:00, Claude | Finds new postings (Greenhouse, Lever and Ashby APIs, LinkedIn, Naukri), scores them with a weighted match model, shortlists the best with a tailored LaTeX resume, emails "apply before 10 AM" |
| Weekly coach | Sunday 19:00, Claude | Reads practice and application data, proposes extra revision for weak topics and new match weights |

The agents reach the database through the **Model Context Protocol** (Supabase and Gmail connectors) and call a small set of private `engine.*` functions. The app itself cannot call them.

**Human in the loop.** The job scan only shortlists: you apply. The coach only proposes: a suggestion changes nothing until you press Accept. Every agent writes to a run log, and the Automation page shows a 14-day grid of ran, skipped, failed and missing runs, so a task that silently stopped is visible the next morning.

![Automation page](docs/screenshots/automation.png)

### Everywhere

- Installable PWA that works on a phone, with a bottom bar for the main screens.
- Keyboard first: `j`/`k` to move, `1` `2` `3` to log, `g` then a letter to jump between screens, `?` for the list.
- Light and dark themes. Reduced motion respected.

## Screenshots

| Applications analytics | Companies |
|---|---|
| ![Applications analytics](docs/screenshots/applications-analytics.png) | ![Companies](docs/screenshots/companies.png) |

| Applications board | Resumes |
|---|---|
| ![Applications board](docs/screenshots/applications-board.png) | ![Resumes](docs/screenshots/resumes.png) |

| Progress | 16-week plan |
|---|---|
| ![Progress](docs/screenshots/progress.png) | ![Plan](docs/screenshots/plan.png) |

| Problems | Prep |
|---|---|
| ![Problems](docs/screenshots/problems.png) | ![Prep](docs/screenshots/prep.png) |

| Today, light theme | Progress, light theme |
|---|---|
| ![Today, light theme](docs/screenshots/today-light.png) | ![Progress, light theme](docs/screenshots/progress-light.png) |

| Phone: Today | Phone: Applications | Guide |
|---|---|---|
| ![Today on a phone](docs/screenshots/mobile-today.png) | ![Applications on a phone](docs/screenshots/mobile-applications.png) | ![Guide](docs/screenshots/guide.png) |

Screenshots use demo data.

## How it works

```mermaid
flowchart LR
  subgraph Browser
    A["React app<br/>TanStack Query"]
  end
  subgraph Supabase
    R["RPCs<br/>public.*"]
    E["Engine<br/>engine.* in PL/pgSQL"]
    D[("Postgres<br/>Row-Level Security")]
    C["pg_cron<br/>nightly close"]
  end
  subgraph Agents["Claude agents (MCP)"]
    M["Morning email<br/>Evening nudge"]
    J["Job scan"]
    W["Weekly coach"]
  end
  A -->|"magic-link session"| R --> E --> D
  C --> E
  M -->|"engine.email_plan"| E
  J -->|"shortlist + resumes"| D
  W -->|"engine.add_suggestion"| D
  M --> G["Gmail"]
  J --> G
```

- **The engine lives in the database.** Planning, revisions, rollover and the coach's insights are PL/pgSQL functions, so the app, the email and the agents always see the same list for the same day.
- **Two doors.** The app calls `public.*` functions that act only on the signed-in user's rows. Agents connect as the database owner and call `engine.*`, which the app's roles cannot execute.
- **Writes the app may not make.** The run log and coach suggestions are read-only to the app; match weights change only by accepting a suggestion.
- **Time zone.** Every day boundary is computed in IST, on the server.

## Getting started

Requires **Node.js 22**, **Docker** and the **Supabase CLI**.

```bash
git clone https://github.com/sunilbhara/prep-tracker.git
cd prep-tracker
npm install
supabase start                    # local Postgres, Auth and the API
cp .env.example .env.local        # fill in the URL and anon key that supabase start prints
```

Only one account may sign up. Set it to your email:

```bash
docker exec -i supabase_db_prep-tracker psql -U postgres -c \
  "update engine.app_config set owner_email = 'you@example.com'"
```

Then run `npm run dev`, open <http://localhost:5173>, request a magic link, and open it from the local mailbox at <http://127.0.0.1:54324>. Once signed in, load the problem bank and the company list:

```bash
npm run db:seed:local
docker exec -i supabase_db_prep-tracker psql -U postgres -f - < supabase/seed-companies.sql
```

| Script | What it does |
|---|---|
| `npm run dev` | Start the app |
| `npm run build` | Type-check and build |
| `npm test` | Run the Vitest suite |
| `npm run db:test` | Run the pgTAP database tests |
| `npm run db:reset` | Rebuild the local database from the migrations |
| `npm run simulate` | Play a whole plan week against a copy of the data, then roll back |
| `npm run seed:build` | Regenerate `supabase/seed.sql` from the problem and prep sheets |
| `npm run companies:build` | Regenerate `supabase/seed-companies.sql` from the company lists |

### Deploying

1. Create a Supabase project and apply `supabase/migrations` in order.
2. Set `engine.app_config.owner_email` as above, sign in once, then run the two seed files.
3. Deploy the app to Netlify (the included `netlify.toml` handles routing and caching) with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Create the scheduled agents from the prompts in [docs/scheduled-tasks.md](docs/scheduled-tasks.md).

## Tests

- **326 automated tests.** 248 pgTAP tests cover the engine, row-level security, the email entry point and the automation functions. 78 Vitest tests cover the screens and the analytics.
- `npm run simulate` plays seven days (normal, light, missed, comeback and Sunday) against a copy of the data and checks 83 expectations, then rolls back.

## Project structure

```text
src/
  pages/             Today, Problems, Prep, Applications, Companies, Resumes,
                     Progress, Plan, Automation, Guide
  components/        Layout, analytics, charts, shortcuts, panels
  lib/               Data hooks, plan maths, application stats, auth, theme
supabase/
  migrations/        Schema, engine, cron, email, applications, automation
  tests/             pgTAP tests
  seed.sql           Problem bank and prep track (generated)
  seed-companies.sql Target companies (generated)
scripts/             Seed generators and the week simulation
data/                Source sheets for the seeds
docs/                Scheduled task prompts, job-search plan, screenshots
```

## Security

- **Single owner.** Sign-ups are refused for any email except the one in `engine.app_config`. Sign-in is by magic link only, so there are no passwords.
- **Row-Level Security on every table.** Each row carries its owner's id, and every policy checks it.
- **Least privilege.** The anon role has no access. Signed-in users reach data only through their own rows and a fixed list of RPCs. Agent entry points are not executable by app roles.
- **No secrets in the repo.** The app needs only the public Supabase URL and anon key, set as environment variables. Pay expectations and personal answers are stored in the database, not in code.
- **Agents never act alone.** No agent submits an application, enters a password or solves a CAPTCHA.

If you find a security problem, please report it privately through GitHub's **Report a vulnerability** option rather than opening a public issue.

## Credits

The problem bank follows Striver's [A2Z DSA sheet](https://takeuforward.org/strivers-a2z-dsa-course/strivers-a2z-dsa-course-sheet-2/) by takeUforward. Problem names link to LeetCode and GeeksforGeeks.

## License

[MIT](LICENSE)
