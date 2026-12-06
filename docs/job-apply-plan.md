# Job application plan: how the automated side will work

Status: **built, not live yet.** The tracker side is done: Companies (182 targets with portals and
counts), Resumes, the Shortlisted stage, match score, referral flag and analytics. The job scan
prompt is in docs/scheduled-tasks.md and is created after deploy. It starts on Mon 14 Dec (W2).

## 1. What "automated" means, honestly

| Step | Who does it | Why |
| --- | --- | --- |
| Find jobs on job boards and career pages | Claude, daily | Reading public listings is safe and fast |
| Score each job against your profile | Claude | Same scoring every time, recorded in the tracker |
| Tailor the resume for a job | Claude drafts, you approve the first few versions | It must never invent experience |
| Draft the referral message and cover note | Claude | |
| Log the job in Cadence as Shortlisted | Claude | You see everything before anything is sent |
| **Submit the application** | **You approve each batch; then Claude or you submit** | Submitting sends your personal data, so it always needs your OK |
| Log in, OTPs, CAPTCHAs, passwords | You | Claude never types passwords and never solves CAPTCHAs |
| Ask for a referral | You send it (Claude drafts it) | It comes from your account and your network |

**Platform rules matter.** LinkedIn and Naukri forbid bots that apply automatically, and accounts
get restricted for it. On those sites Claude prepares everything, and you press Apply (Easy Apply
takes about a minute). On company career pages (Greenhouse, Lever, Ashby, Workday), Claude can
fill and submit the form in your Chrome after you approve the batch.

## 2. Platforms

| Platform | Use | How Claude helps |
| --- | --- | --- |
| LinkedIn Jobs | Biggest pool; referrals through connections | Search, score, find 1st and 2nd-degree contacts, draft messages. You click Apply. |
| Naukri | Large Indian volume; recruiters search it | Search and score. Keep your profile updated weekly: it ranks fresh profiles higher. You click Apply. |
| Company career pages (Greenhouse, Lever, Ashby, Workday) | Best signal for target companies | Search, score, fill and submit after your approval |
| Instahyre, Cutshort, Hirist, Wellfound | Product companies and startups | Search and score; submit where allowed |
| Referrals (LinkedIn, alumni, ex-colleagues) | Highest interview rate | Suggest who to ask; draft the message |

## 3. Match score (0 to 100)

Hard filters come first; a job that fails one is skipped and never scored:
- location or remote policy;
- minimum CTC, if the posting shows a range;
- years of experience you are too senior or too junior for;
- companies you excluded.

| Part | Weight | How |
| --- | --- | --- |
| Must-have skills | 35 | Share of the posting's required skills found in your resume |
| Tech stack | 15 | Your main stack (for example C#/.NET, SQL, cloud) versus theirs |
| Seniority and title | 15 | Title level and years asked versus yours |
| Domain | 10 | Industry or product area you have worked in |
| Location and work mode | 10 | Exact city or remote scores highest |
| Company fit | 10 | On your target list, company tier, likely pay band |
| Freshness | 5 | Posted in the last 3 days scores highest; 30+ days scores 0 |

The tracker stores the score, plus a 2-line breakdown in "Why it matches" (for example
"Missing: Kafka. Strong: .NET, SQL, system design."). Every few weeks, the analytics table
"Automated, by match score" shows whether high scores really get more interviews. If they don't,
we change the weights.

## 4. Resume tailoring

1. You give one master resume with everything true about you.
2. For each job scoring 70 or more, Claude makes a version from it:
   - reorders the bullets so the posting's must-have skills come first;
   - uses the posting's words where your experience genuinely matches;
   - trims what is irrelevant, keeping it to one page;
   - adds nothing you have not done.
3. Each version gets a name (for example `backend-dotnet-v4`), stored in the tracker as "Resume version". You can see which version got interviews.
4. The first 5 tailored resumes come to you for review. After that, only those with big changes do.

## 5. When Claude suggests a referral instead

A job stays in **Shortlisted** with the next step "Ask for referral", and is not applied to cold, when:
- the company is on your target list, or the match score is 80 or more; and
- you have a 1st or 2nd-degree connection, an alumnus or an ex-colleague there, or the company is known to hire mostly through referrals.

Claude drafts a short message: the role link, why you fit (2 lines from the match notes) and your
resume. If there is no reply in 4 days, it suggests a second contact or applying directly. Some
applicant systems keep the first application on file, so applying cold first can block a later
referral. That is why these jobs wait.

## 6. Schedule

| When | What |
| --- | --- |
| W1 (7 to 13 Dec) | Sign in to Overleaf in Claude's browser; master resume reviewed; update Foundit; create Instahyre, Wellfound, Cutshort and Hirist profiles |
| From W2 (14 Dec) | Job scan live, daily 7 AM: up to 8 jobs shortlisted, emailed as "apply before 10 AM" |
| Daily, before 10 AM | Apply to that morning's list in Applications (15 minutes). Early applicants get read first. |
| Tue and Fri, from W8 | Send that week's referral asks (Claude drafts them) |
| Daily | Follow-ups: a next step 7 days after applying; overdue ones turn red |
| Sunday 7 PM | Weekly coach reviews the numbers and proposes weight changes on Automation |

Target pace: 8 to 12 applications a week in W2 to W5, 15 to 20 in W6 to W9, then 20 to 25 with 5
referral asks. The 16-week view is on the Plan page.

## Platforms to add (all free and genuine)

| Platform | Why | Watch out for |
| --- | --- | --- |
| Instahyre | Product companies reach out; good for 2 to 5 years | None |
| Wellfound (AngelList Talent) | Funded startups, salary shown on most posts | Early startups pay partly in equity |
| Cutshort | Tech-only, salary filters work | None |
| Hirist (Hirist.tech) | IT-only, recruiters active | None |
| Foundit | Still searched by recruiters; update it once | Low response, do not spend time applying there |
| Uplers, Turing, Toptal | Remote roles for Indian engineers | Vetting tests take a few hours |

Avoid anything that charges you to apply, "guaranteed placement" services, and recruiters who
ask for a fee, an "activation" payment or your bank details. A real employer never charges you.

## 7. How it plugs into Cadence

- The job task writes to the same `applications` table with `entry_type = automated`, starting at stage Shortlisted. It fills `job_url`, `match_score`, `match_notes`, `resume_version` and `source`. It uses `job_url` to avoid duplicates.
- You approve by moving a card to Applied, or the task does it after submitting. The stage dates fill themselves.
- Later, with your OK: read recruiter replies in Gmail and suggest stage changes (OA, Interviewing, Rejected). You confirm.

## 8. Inputs (received)

Received on 6 Dec: Overleaf master, titles, 2.5 years, India or remote at an MNC, both company
lists, LinkedIn and Naukri profiles, per-batch approval. Pay figures are set on the Automation
page and stay out of the repo. Still open: sign in to Overleaf in Claude's browser pane.

### The original list

1. Master resume (DOCX, PDF or LaTeX).
2. Target titles (for example SDE 2, Senior Software Engineer, Backend Engineer) and years of experience.
3. Locations and work mode: cities, and whether remote or hybrid is OK.
4. Current CTC, expected CTC, notice period. These are used only to fill application forms and are kept out of the repo.
5. Companies to avoid, and the target company list (or let W7 build it).
6. Which platforms you use and are signed in to in Chrome.
7. Standard answers: why you are switching, earliest joining date, relocation, work authorization.
8. Approval style: per batch (recommended) or per job.
