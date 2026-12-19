import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fast } from '../lib/motion'

/** `g` then a letter: go to a screen. Same letters as the sidebar hints. */
export const GO: Record<string, { to: string; label: string }> = {
  t: { to: '/', label: 'Today' },
  p: { to: '/problems', label: 'Problems' },
  r: { to: '/prep', label: 'Prep' },
  a: { to: '/applications', label: 'Applications' },
  s: { to: '/messages', label: 'Messages' },
  c: { to: '/companies', label: 'Companies' },
  v: { to: '/resumes', label: 'Resumes' },
  g: { to: '/progress', label: 'Progress' },
  l: { to: '/plan', label: 'Plan' },
  m: { to: '/automation', label: 'Automation' },
  h: { to: '/guide', label: 'Guide' },
}

const GROUPS: { title: string; keys: [string, string][] }[] = [
  {
    title: 'Anywhere',
    keys: [...Object.entries(GO).map(([k, v]) => [`g ${k}`, v.label] as [string, string]), ['?', 'This list'], ['Esc', 'Close panel or dialog']],
  },
  {
    title: 'Today',
    keys: [
      ['j k', 'Move'],
      ['1', 'Clean'],
      ['2', 'Struggled'],
      ['3', 'Failed'],
      ['Enter', 'Done (Tonight items)'],
    ],
  },
  { title: 'Problems', keys: [['/', 'Search'], ['j k', 'Move'], ['Enter', 'Open details']] },
  { title: 'Prep', keys: [['j k', 'Move'], ['x', 'Done / not done'], ['Enter', 'Open details']] },
  { title: 'Applications', keys: [['n', 'New application']] },
]

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || !!t.closest('input, textarea, select'))

/** Global keyboard shortcuts and the `?` help dialog. Mount once inside the router. */
export function Shortcuts() {
  const navigate = useNavigate()
  const [help, setHelp] = useState(false)
  const pendingG = useRef<number | null>(null)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return
      if (e.key === '?') {
        e.preventDefault()
        setHelp((h) => !h)
        return
      }
      if (e.key === 'Escape') {
        setHelp(false)
        return
      }
      if (pendingG.current !== null) {
        window.clearTimeout(pendingG.current)
        pendingG.current = null
        const dest = GO[e.key]
        if (dest) {
          e.preventDefault()
          e.stopImmediatePropagation()
          setHelp(false)
          navigate(dest.to)
        }
        return
      }
      if (e.key === 'g') {
        pendingG.current = window.setTimeout(() => (pendingG.current = null), 1200)
      }
    }
    // capture: the second key of a `g` sequence must not reach page handlers (e.g. `g p` on Prep)
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [navigate])

  return <AnimatePresence>{help && <HelpDialog onClose={() => setHelp(false)} />}</AnimatePresence>
}

function HelpDialog({ onClose }: { onClose: () => void }) {
  const reduce = useReducedMotion()
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    return () => prev?.focus?.()
  }, [])

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-[10vh]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={fast}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        initial={reduce ? false : { y: 8 }}
        animate={{ y: 0 }}
        transition={fast}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Tab') {
            e.preventDefault() // one focusable control: keep focus inside
            closeRef.current?.focus()
          }
        }}
        className="max-h-[80vh] w-full max-w-[560px] overflow-y-auto rounded-[6px] border border-border bg-surface"
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 id="shortcuts-title" className="font-semibold">
            Keyboard shortcuts
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-[4px] p-1 text-muted hover:bg-surface-hover hover:text-text"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        </div>
        <div className="grid gap-x-6 px-4 py-2 sm:grid-cols-2">
          {GROUPS.map((g) => (
            <section key={g.title} className="py-2">
              <h3 className="mb-1 text-[12px] font-medium uppercase tracking-wide text-muted">{g.title}</h3>
              <dl className="text-[13px]">
                {g.keys.map(([k, label]) => (
                  <div key={k} className="flex h-7 items-center justify-between gap-3">
                    <dt className="text-muted">{label}</dt>
                    <dd className="flex gap-1">
                      {k.split(' ').map((part, i) => (
                        <kbd key={i}>{part}</kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </motion.div>
    </motion.div>
  )
}
