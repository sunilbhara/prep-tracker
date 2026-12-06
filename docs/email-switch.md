# Switching the daily email to Cadence

The email runs as Claude scheduled tasks on claude.ai, not from this repo.

**Sender.** Send with the **Gmail connector** (`send_message`), not Resend. Mail sent through the
Gmail connector comes from the signed-in Google account, so it arrives from
your Gmail address to itself. Resend cannot send as an @gmail.com address: it only sends
from domains you have verified.

**How to switch.** In the claude.ai thread that owns "Daily Prep Schedule", say:
"switch the email to the app, and send it with the Gmail connector from your Gmail address".
Then paste the two prompts below.

Both tasks need the Gmail connector, and the Supabase connector with access to project
`<project-ref>`. The Supabase connector runs SQL as
`postgres`, so the tasks call the private entry point `engine.email_plan()`. The API does not
expose that function.

```sql
select engine.email_plan();              -- today in IST
select engine.email_plan('2026-12-07');  -- a given day
```

It returns the same JSON as `today_plan` plus three keys:

| Key | Meaning |
| --- | --- |
| `logged` | `{new, revisions, prep}` logged on the day so far |
| `nudge` | `true` when the day has a plan and nothing is logged (an off day never nudges) |
| `app_url` | https://cadence-prep.netlify.app |

Other keys the email reads:
- `day_type`: normal, light, comeback or off.
- `message`: "Don't miss two days in a row." after a zero day, otherwise null.
- `plan_week` and `plan_day`.
- `streak`.
- `capacity`.
- `week`: `{target, done_new, revisions}`.
- `solve[]`, `revise[]` and `catch_up.items[]`. Each entry has title, topic, difficulty, `leetcode_url`, `tuf_url` and `easy_win`.
- `catch_up.size`.
- `tonight[]`: track and title.
- `trimmed[]`.
- `checkpoint`: `{title, due_on, days_left}`.

Before 7 Dec 2026 it returns `{before_start: true, starts_on, days_to_start, first_day[], due_revisions}` instead.

The first call of a day also closes yesterday, if the 00:05 job has not already done so, and
fixes today's plan. The email and the app always show the same list.

## Task 1: edit "Daily Prep Schedule" (5:42 AM IST)

Replace the task's prompt with:

> Using the Supabase connector, run `select engine.email_plan();` on project <project-ref>.
> Using the Gmail connector, send an email from and to your Gmail address (do not use Resend). Subject: "Cadence: W{plan_week} · Day {plan_day} · {day_type}".
> Body, plain and short, in this order:
> 1. If `message` is set, put it as the first line.
> 2. Solve: each title with its difficulty and LeetCode link.
> 3. Revise: each title, oldest first. Mark the item where `easy_win` is true as "start here".
> 4. Catch-up: only when there are items.
> 5. Tonight: each prep title.
> 6. One line with the week's progress: `week.done_new`/`week.target`, the streak, and the next checkpoint with its days left.
> 7. If `trimmed` is not empty, one line listing what was dropped and why.
> 8. End with `app_url`.
> If `before_start` is true, send one line saying the plan starts on `starts_on`, then list `first_day`.
> No emoji. Do not change any data.

## Task 2: new "Cadence nudge" (9:30 PM IST, daily)

> Using the Supabase connector, run `select engine.email_plan();` on project <project-ref>.
> If `nudge` is true, use the Gmail connector to send an email from and to your Gmail address (do not use Resend). Subject: "Nothing logged today". Body: one line naming the first Solve or Revise title, then `app_url`.
> If `nudge` is false, send nothing. No emoji. Do not change any data.

## Checked before switching

`npm run simulate` plays Mon 7 to Sun 13 Dec on a copy of the real data, then rolls back. Its
83 checks cover the normal, light, zero, comeback and Sunday days, the 9:30 PM nudge, and the
Sunday review. `supabase/tests/email.test.sql` covers the entry point.
