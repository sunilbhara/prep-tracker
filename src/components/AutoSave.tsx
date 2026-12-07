import { useId, useRef, useState } from 'react'

type SaveState = 'idle' | 'saving' | 'saved' | 'error'

/**
 * A labelled textarea with a Save button. It also saves on blur and Ctrl/Cmd+Enter when the text changed.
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
  const busy = useRef(false)
  const dirty = value.trim() !== saved.current

  const save = async () => {
    const next = value.trim()
    if (next === saved.current || busy.current) return
    busy.current = true
    setState('saving')
    try {
      await onSave(next)
      saved.current = next
      setState('saved')
    } catch {
      setState('error')
    } finally {
      busy.current = false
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
      <div className="mt-1.5 flex justify-end">
        <SaveButton disabled={!dirty || state === 'saving'} onClick={save} />
      </div>
    </div>
  )
}

export function SaveButton({ disabled, onClick, label = 'Save' }: { disabled?: boolean; onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="h-7 rounded-[4px] bg-accent px-3 text-[13px] font-medium text-bg hover:opacity-90 disabled:opacity-50"
    >
      {label}
    </button>
  )
}

/** Two or more labelled URL inputs saved together with one Save button. Empty means no link. */
export function LinkFields({
  fields,
  onSave,
}: {
  fields: { key: string; label: string; initial: string; placeholder?: string }[]
  onSave: (values: Record<string, string | null>) => Promise<unknown>
}) {
  const id = useId()
  const [values, setValues] = useState(() => Object.fromEntries(fields.map((f) => [f.key, f.initial])))
  const saved = useRef(values)
  const [state, setState] = useState<SaveState | 'invalid'>('idle')
  const dirty = fields.some((f) => values[f.key].trim() !== saved.current[f.key].trim())

  const save = async () => {
    const clean = Object.fromEntries(fields.map((f) => [f.key, values[f.key].trim()]))
    if (Object.values(clean).some((v) => v && !/^https?:\/\/\S+$/.test(v))) {
      setState('invalid')
      return
    }
    setState('saving')
    try {
      await onSave(Object.fromEntries(Object.entries(clean).map(([k, v]) => [k, v || null])))
      saved.current = clean
      setValues(clean)
      setState('saved')
    } catch {
      setState('error')
    }
  }

  return (
    <div className="space-y-2">
      {fields.map((f) => (
        <div key={f.key} className="flex items-center gap-2">
          <label htmlFor={`${id}-${f.key}`} className="w-16 shrink-0 text-[12px] text-muted">
            {f.label}
          </label>
          <input
            id={`${id}-${f.key}`}
            type="url"
            inputMode="url"
            value={values[f.key]}
            placeholder={f.placeholder}
            onChange={(e) => {
              setValues((v) => ({ ...v, [f.key]: e.target.value }))
              if (state !== 'idle') setState('idle')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save()
            }}
            className="h-7 min-w-0 flex-1 rounded-[4px] border border-border bg-bg px-2 text-[13px] placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>
      ))}
      <div className="flex items-center justify-end gap-3">
        <span role="status" className={`text-[12px] ${state === 'error' || state === 'invalid' ? 'text-danger' : 'text-muted'}`}>
          {state === 'saving'
            ? 'Saving'
            : state === 'saved'
              ? 'Saved'
              : state === 'error'
                ? 'Not saved. Try again.'
                : state === 'invalid'
                  ? 'Links must start with https://'
                  : ''}
        </span>
        <SaveButton label="Save links" disabled={!dirty || state === 'saving'} onClick={save} />
      </div>
    </div>
  )
}
