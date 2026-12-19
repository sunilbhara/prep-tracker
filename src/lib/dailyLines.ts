import { daysBetween, PLAN_START } from './plan'

/**
 * One line a day for the 16-week plan, written for it: DSA through DP and graphs, revisions,
 * LLD/HLD, applications and referrals, interviews by March. Read in order from the plan start.
 */
export const DAILY_LINES = [
  'Nobody gets an offer for one great day. They get it for ninety ordinary ones.',
  'Two problems today is enough. Two problems every day is the plan.',
  'Revisions are where solved problems become problems you can solve in an interview.',
  'The interviewer will not ask how motivated you felt. Only what you can do.',
  'A short day logged beats a perfect day planned.',
  'DP is a pattern you learn by repetition, not by insight. Repeat.',
  'You are not behind. You are on week {week}, and today is the only day you can work on.',
  'Every Struggled you log today is a Clean you get in two weeks.',
  'Small, boring, daily. That is what compounding looks like from the inside.',
  'The goal is not to feel ready. The goal is to be practised.',
  'Each referral ask is one message. Each message is a chance at an interview.',
  'Write the recurrence first. The code follows.',
  'A streak is just a promise you keep to yourself, one day at a time.',
  'The hardest problem today is starting. After that it is just thinking.',
  'You chose this plan on a good day. Trust that version of you today.',
  'Failed is useful data. Skipped is not.',
  'Interviewers hire people who stay calm on problems they have not seen. Practice makes that calm.',
  'One topic done properly beats three topics skimmed.',
  'Today’s revision is cheaper than relearning it in February.',
  'Consistency is not intensity. Show up, do the list, close the app.',
  'Somewhere a hiring manager will read your resume in March. Today decides what it says in the room.',
  'If it feels slow, look at the calendar. The green squares are real.',
  'Graphs are just BFS and DFS wearing different clothes.',
  'Apply before 10 AM. Early applications get read first.',
  'Do the easy win first. Momentum is a strategy, not a mood.',
  'The best time to revise was the due date. The second best is today.',
  'You do not need more resources. You need more reps with the ones you have.',
  'Explain your solution out loud once. That is half an interview.',
  'Strong DSA and system design is not a line on a resume. It is what you are building now.',
  'Most people quit in week three. Be in week four.',
  'Missed yesterday? Never miss twice. That is the whole rule.',
  'A good LLD answer starts with the right questions, not the right classes.',
  'Every pattern you learn makes the next ten problems shorter.',
  'Do today’s list. Tomorrow’s list will be easier because of it.',
  'The offer is made in March. It is earned in December and January.',
  'Brute force first, then improve. Interviewers want to see the path.',
  'Your future team needs someone who finishes things. Practise finishing.',
  'Each log is a vote for the engineer you are becoming.',
  'Hard problems are just medium problems you have not broken down yet.',
  'Tired days count double. They are the ones that build the habit.',
  'You are one good loop away from a new job. Prepare for that loop today.',
  'Revise the ones you struggled with. That is where the score moves.',
  'Rejections are part of the funnel. Keep the top of the funnel full.',
  'A mock interview that goes badly is the cheapest lesson you will get.',
  'Write the edge cases before you run the code.',
  'Ten quiet minutes on one problem beat an hour of scrolling solutions.',
  'Your streak is the proof. Keep adding to it.',
  'System design is trade-offs said clearly. Practise saying them.',
  'Today is a normal day in a plan that works. Do the normal thing.',
  'The checkpoint is a date, not a threat. Move toward it.',
  'Your STAR stories are already lived. Now write them down.',
  'If a problem beats you today, it gets a revision date, not the last word.',
  'Five applications a day, with care, beats fifty sent blindly.',
  'Discipline is choosing what you want most over what you want now.',
  'Halfway through the plan is where the results start to show. Keep going.',
  'Ask for the referral. The worst answer costs you nothing.',
  'Interview mode is coming. Every problem now is a rehearsal.',
  'You have done hard things before. This is one more, done daily.',
  'Close the laptop proud tonight. One more logged day.',
  'The plan ends in offers. Today is a step on it.',
]

export const COMEBACK_LINES = [
  'Yesterday was a zero. Today is not. Start with the easy win.',
  'Missing one day is life. Missing two is a pattern. Break it today.',
  'Come back small: one problem logged keeps the plan alive.',
]

export function dailyLine(today: string, week: number, comeback = false) {
  const n = Math.max(0, daysBetween(PLAN_START, today))
  const line = comeback ? COMEBACK_LINES[n % COMEBACK_LINES.length] : DAILY_LINES[n % DAILY_LINES.length]
  return line.replace('{week}', String(week))
}
