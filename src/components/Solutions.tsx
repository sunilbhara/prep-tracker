import { useState } from 'react'
import { useAddSolution, useDeleteSolution, useSolutions } from '../lib/data'
import { formatShort } from '../lib/plan'
import { CodeBlock } from './CodeBlock'
import { Markdown } from './Markdown'
import { PanelHeading } from './Panel'

const LANGUAGES = ['C++', 'C#', 'Java', 'Python', 'JavaScript', 'TypeScript', 'SQL']

/** Paste the submitted code; read it back with its weekly revision note. */
export function Solutions({ problemId }: { problemId: string }) {
  const list = useSolutions(problemId)
  const add = useAddSolution()
  const del = useDeleteSolution()
  const [code, setCode] = useState('')
  const [language, setLanguage] = useState('C++')
  const [adding, setAdding] = useState(false)
  const [confirm, setConfirm] = useState<string | null>(null)
  const error = list.error ?? add.error ?? del.error

  const save = async () => {
    if (!code.trim()) return
    await add.mutateAsync({ problemId, code: code.replace(/\s+$/, ''), language })
    setCode('')
    setAdding(false)
  }

  return (
    <section className="border-b border-border px-4 py-3" aria-label="Solutions">
      <PanelHeading>Solutions</PanelHeading>
      <div className="flex flex-col gap-3">
        {list.data?.map((s) => (
          <article key={s.id} className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-[12px] text-muted">
              <span className="num">{formatShort(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(s.created_at)))}</span>
              <button
                type="button"
                onClick={() => (confirm === s.id ? del.mutate({ id: s.id, problemId }) : setConfirm(s.id))}
                className="ml-auto hover:text-danger"
              >
                {confirm === s.id ? 'Confirm delete' : 'Delete'}
              </button>
            </div>
            {s.revision_note && (
              <div className="rounded-[4px] border border-accent/40 px-3 py-2">
                <Markdown text={s.revision_note} />
              </div>
            )}
            <CodeBlock code={s.code} language={s.language} />
          </article>
        ))}
        {adding ? (
          <div className="flex flex-col gap-2">
            <select aria-label="Language" value={language} onChange={(e) => setLanguage(e.target.value)} className="h-7 w-40 rounded-[4px] border border-border bg-bg px-1.5 text-[13px]">
              {LANGUAGES.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            <textarea
              aria-label="Submitted code"
              autoFocus
              rows={10}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              placeholder="Paste the accepted code"
              className="num w-full rounded-[4px] border border-border bg-bg px-2 py-1.5 text-[12px] focus:border-accent focus:outline-none"
            />
            <div className="flex gap-2">
              <button type="button" onClick={save} disabled={add.isPending || !code.trim()} className="h-7 rounded-[4px] bg-accent px-3 text-[13px] font-medium text-bg disabled:opacity-50">
                Save code
              </button>
              <button type="button" onClick={() => setAdding(false)} className="h-7 px-2 text-[13px] text-muted hover:text-text">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="h-7 self-start rounded-[4px] border border-border px-2 text-[13px] text-muted hover:text-text">
            Add code
          </button>
        )}
        {error && <p role="alert" className="text-[13px] text-danger">{error.message}</p>}
        {!!list.data?.length && !list.data[0].revision_note && (
          <p className="text-[12px] text-muted">The revision note is written on Sunday.</p>
        )}
      </div>
    </section>
  )
}
