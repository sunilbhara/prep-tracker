import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { PageHeader } from '../components/Layout'
import { FIELDS, type FieldKey, GROUPS, type Template, draft, fill } from '../lib/messages'

type Values = Partial<Record<FieldKey, string>>

/** Your own details are remembered on this device. The rest change with every message. */
const KEPT: FieldKey[] = ['me', 'resume']
const STORE = 'message-profile'

function saved(): Values {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}') as Values
  } catch {
    return {}
  }
}

export function MessagesPage() {
  const [params] = useSearchParams()
  const [values, setValues] = useState<Values>(() => ({
    ...saved(),
    company: params.get('company') ?? '',
    role: params.get('role') ?? '',
    job: params.get('job') ?? '',
  }))

  const [group, setGroup] = useState(GROUPS[0].title)

  const set = (key: FieldKey, value: string) => {
    const next = { ...values, [key]: value }
    setValues(next)
    if (KEPT.includes(key)) localStorage.setItem(STORE, JSON.stringify(Object.fromEntries(KEPT.map((k) => [k, next[k] ?? '']))))
  }

  return (
    <div className="flex h-full flex-col">
      <PageHeader title="Messages">
        <span className="text-[13px] text-muted">Fill the details once, then copy a draft.</span>
      </PageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="grid grid-cols-2 gap-3 border-b border-border px-4 py-3 md:grid-cols-3 md:px-6">
          {FIELDS.map(([key, label, example]) => (
            <label key={key} className="flex min-w-0 flex-col gap-1 text-[12px] text-muted">
              {label}
              <input
                value={values[key] ?? ''}
                onChange={(e) => set(key, e.target.value)}
                placeholder={example}
                className="h-8 w-full rounded-[6px] border border-border bg-bg px-2 text-[13px] text-text placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </label>
          ))}
        </div>
        <div role="tablist" aria-label="Message type" className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-4 md:px-6">
          {GROUPS.map((g) => (
            <button
              key={g.title}
              type="button"
              role="tab"
              aria-selected={group === g.title}
              onClick={() => setGroup(g.title)}
              className={`h-8 shrink-0 rounded-full border px-3 text-[13px] ${
                group === g.title ? 'border-accent bg-accent/10 text-accent' : 'border-border text-muted hover:text-text'
              }`}
            >
              {g.title}
            </button>
          ))}
        </div>
        <div className="grid items-start gap-3 px-4 py-4 md:px-6 xl:grid-cols-2">
          {GROUPS.find((g) => g.title === group)!.items.map((t) => (
            <Draft key={t.id} template={t} values={values} />
          ))}
        </div>
      </div>
    </div>
  )
}

function Draft({ template: t, values }: { template: Template; values: Values }) {
  // null: follow the details above. A typed edit wins until it is reset.
  const [edited, setEdited] = useState<string | null>(null)
  const [copied, setCopied] = useState<'body' | 'subject' | null>(null)
  const text = edited ?? draft(t, values)
  const subject = t.subject ? fill(t.subject, values) : null

  const copy = async (what: 'body' | 'subject', value: string) => {
    await navigator.clipboard.writeText(value)
    setCopied(what)
    setTimeout(() => setCopied(null), 1500)
  }
  const button = 'flex h-8 items-center gap-1.5 rounded-[6px] border border-border px-2 text-[13px] hover:bg-surface-hover'

  return (
    <article className="rounded-[6px] border border-border bg-surface p-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <h3 className="text-[14px] font-medium">{t.title}</h3>
        <span className="text-[12px] text-muted">{t.when}</span>
      </div>
      {subject && (
        <div className="mt-2 flex items-center gap-2 text-[13px]">
          <span className="min-w-0 flex-1">Subject: {subject}</span>
          <button type="button" onClick={() => copy('subject', subject)} className={button}>
            {copied === 'subject' ? 'Copied' : 'Copy subject'}
          </button>
        </div>
      )}
      <textarea
        aria-label={t.title}
        value={text}
        onChange={(e) => setEdited(e.target.value)}
        className="field-sizing-content mt-2 w-full resize-y rounded-[6px] border border-border bg-bg px-2 py-1.5 text-[13px] leading-relaxed focus:border-accent focus:outline-none"
      />
      <div className="mt-2 flex items-center gap-2">
        <button type="button" onClick={() => copy('body', text)} className={button}>
          {copied === 'body' ? <Check size={14} strokeWidth={1.5} /> : <Copy size={14} strokeWidth={1.5} />}
          {copied === 'body' ? 'Copied' : 'Copy'}
        </button>
        {edited !== null && (
          <button type="button" onClick={() => setEdited(null)} className="text-[13px] text-muted hover:text-text">
            Reset
          </button>
        )}
        {t.note && (
          <span className={`num ml-auto text-[12px] ${text.length > 300 ? 'text-danger' : 'text-muted'}`}>
            {text.length} / 300
          </span>
        )}
      </div>
    </article>
  )
}
