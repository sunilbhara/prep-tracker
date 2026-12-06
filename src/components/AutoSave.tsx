import { useId, useRef, useState } from 'react'

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/**
 * A labelled textarea that saves on blur (and Ctrl/Cmd+Enter) when the text changed.
 * Mount with a `key` per record so switching records resets it.
 */
export function AutoSaveText({
  label,
  hint,
  initial,
  onSave,
  rows = 4,
  placeholder,
}: {
  label: string
  hint?: string
  initial: string
  onSave: (value: string) => Promise<unknown>
  rows?: number
  placeholder?: string
}) {
  const id = useId()
  const [value, setValue] = useState(initial)
  const saved = useRef(initial.trim())
  const [state, setState] = useState<SaveState>('idle')

  const save = async () => {
    const next = value.trim()
    if (next === saved.current) return
    setState('saving')
    try {
      await onSave(next)
      saved.current = next
      setState('saved')
    } catch {
      setState('error')
    }
  }

  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-[12px] font-medium uppercase tracking-wide text-muted">
          {label}
          {hint && <span className="ml-2 font-normal normal-case tracking-normal">{hint}</span>}
        </label>
        <span role="status" className={`text-[12px] ${state === 'error' ? 'text-danger' : 'text-muted'}`}>
          {state === 'saving' ? 'Saving' : state === 'saved' ? 'Saved' : state === 'error' ? 'Not saved. Try again.' : ''}
        </span>
      </div>
      <textarea
        id={id}
        value={value}
        onChange={(e) => {
          setValue(e.target.value)
          if (state !== 'idle') setState('idle')
        }}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save()
        }}
        rows={rows}
        placeholder={placeholder}
        className="w-full resize-y rounded-[4px] border border-border bg-bg px-2 py-1.5 text-[13px] placeholder:text-muted focus:border-accent focus:outline-none"
      />
    </div>
  )
}
