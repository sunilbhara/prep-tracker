/** Ready-to-send message drafts. `{key}` is replaced by the value typed on the Messages page. */

export const FIELDS = [
  ['name', 'Their name', 'Priya'],
  ['company', 'Company', 'ServiceNow'],
  ['role', 'Role', 'Software Engineer'],
  ['job', 'Job ID or link', 'JB0076168'],
  ['me', 'Your name', 'Your name'],
  ['resume', 'Resume link', 'https://'],
] as const

export type FieldKey = (typeof FIELDS)[number][0]

export interface Template {
  id: string
  title: string
  when: string
  /** LinkedIn connection note: has a character limit. */
  note?: boolean
  subject?: string
  body: string
}

export const GROUPS: { title: string; items: Template[] }[] = [
  {
    title: 'Ask for a referral',
    items: [
      {
        id: 'connect',
        title: 'Connection note',
        when: 'Up to 300 characters.',
        note: true,
        body: "Hi {name}, I'm applying for {role} ({job}) at {company}. I have 2+ years in Full Stack Development with strong DSA & System Design. Would appreciate a referral if suitable. Resume: {resume}. Happy to discuss.",
      },
      {
        id: 'connect-short',
        title: 'Connection note (short)',
        when: 'For when LinkedIn allows only 200 characters.',
        note: true,
        body: "Hi {name}, applying for {role} at {company}. 2+ yrs full stack, strong DSA & System Design. Could you refer me? Resume: {resume}",
      },
      {
        id: 'after-accept',
        title: 'After they accept',
        when: 'Send the same day they accept.',
        body: "Thanks for connecting, {name}.\n\nI'm applying for {role} at {company} ({job}). I have 2+ years in full stack development (.NET, React) with strong DSA & System Design.\n\nWould you be open to referring me? Resume: {resume}\n\nNo problem at all if not.",
      },
      {
        id: 'referral-followup',
        title: 'Referral follow-up',
        when: 'Once, 3 to 4 days after no reply.',
        body: "Hi {name}, following up on the {role} opening at {company}. I'd still value a referral if you're comfortable. Resume: {resume}. Thanks either way.",
      },
      {
        id: 'referral-thanks',
        title: 'Thank you for referring',
        when: 'Right after they refer you.',
        body: "Thank you for the referral, {name}. I really appreciate it. I'll keep you posted on how it goes.",
      },
    ],
  },
  {
    title: 'After you apply',
    items: [
      {
        id: 'hr-note',
        title: 'Message to recruiter or HR',
        when: 'The same day you apply.',
        body: "Hi {name}, I applied for {role} ({job}) at {company} today.\n\nI have 2+ years in full stack development (.NET, React) with strong DSA & System Design, and the role matches my recent work. Resume: {resume}\n\nHappy to share anything else you need.",
      },
      {
        id: 'hr-followup',
        title: 'Recruiter follow-up',
        when: '5 to 7 days later, once.',
        body: "Hi {name}, checking in on my application for {role} ({job}). I'm still very interested in {company}. Is there an update, or anything more I can send?",
      },
      {
        id: 'interview-thanks',
        title: 'Thank you after an interview',
        when: 'Within a day of the interview.',
        body: "Hi {name}, thank you for your time today. I enjoyed discussing the {role} role and I'm keen to take it forward. Please let me know if you need anything else from me.",
      },
    ],
  },
  {
    title: 'Cold email',
    items: [
      {
        id: 'cold-email',
        title: 'Referral by email',
        when: 'To an engineer or manager you are not connected with.',
        subject: 'Referral request: {role} at {company} ({job})',
        body: "Hi {name},\n\nI'm {me}, a full stack developer with 2+ years of experience in .NET and React, with strong DSA & System Design.\n\nI saw the {role} opening at {company} ({job}) and it matches my work closely. Would you be willing to refer me, or point me to the right person?\n\nResume: {resume}\n\nThank you for your time,\n{me}",
      },
      {
        id: 'cold-email-followup',
        title: 'Email follow-up',
        when: 'Reply on the same thread after 4 days, once.',
        body: "Hi {name}, just bringing this back up in case it got buried. I'd be grateful for a referral or a pointer for the {role} role. Thanks, {me}",
      },
    ],
  },
  {
    title: 'Learn from people',
    items: [
      {
        id: 'journey-note',
        title: 'Connection note: their journey',
        when: 'Mention one real thing from their profile after sending.',
        note: true,
        body: "Hi {name}, your path to {company} is inspiring. I'm preparing for similar roles and would love to learn how you prepared. Glad to connect.",
      },
      {
        id: 'guidance',
        title: 'Ask for preparation guidance',
        when: 'After they accept. Keep it to two or three questions.',
        body: "Thanks for connecting, {name}. I'm preparing for {role} roles and your move to {company} stood out.\n\nIf you have a few minutes:\n1. What did you focus on most for DSA and System Design?\n2. Is there anything you would do differently?\n\nEven a short reply helps.",
      },
      {
        id: 'guidance-thanks',
        title: 'Thank you for the advice',
        when: 'After they answer.',
        body: "Thank you, {name}. This is very useful, and I'll work it into my preparation. I appreciate you taking the time.",
      },
    ],
  },
]

/** A pasted job link is too long for a connection note, so notes drop it. */
export function draft(t: Template, values: Partial<Record<FieldKey, string>>): string {
  const body = t.note && /^https?:/.test(values.job ?? '') ? t.body.replace(' ({job})', '') : t.body
  return fill(body, values)
}

/** Empty fields stay visible as [Label], so a draft is never sent with a silent gap. */
export function fill(text: string, values: Partial<Record<FieldKey, string>>): string {
  return text.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const field = FIELDS.find(([k]) => k === key)
    if (!field) return whole
    return values[field[0]]?.trim() || `[${field[1]}]`
  })
}
