import { motion, useReducedMotion } from 'framer-motion'
import { Maximize2, Minimize2, X } from 'lucide-react'
import { useState } from 'react'
import { slow } from '../lib/motion'

/** Right-hand detail panel: slides in from the right on desktop, full screen on mobile. */
export function Panel({
  label,
  title,
  meta,
  onClose,
  children,
}: {
  label: string
  title: string
  meta?: React.ReactNode
  onClose: () => void
  children: React.ReactNode
}) {
  const reduce = useReducedMotion()
  const [wide, setWide] = useState(() => localStorage.getItem('panel-wide') === '1')
  const toggleWide = () => {
    localStorage.setItem('panel-wide', wide ? '0' : '1')
    setWide(!wide)
  }
  return (
    <motion.aside
      initial={reduce ? { opacity: 0 } : { x: 24, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={reduce ? { opacity: 0 } : { x: 24, opacity: 0 }}
      transition={slow}
      aria-label={label}
      className={`fixed inset-0 z-30 flex flex-col overflow-y-auto bg-surface md:border-l md:border-border ${
        wide ? 'md:left-auto md:w-[min(900px,92vw)] md:shadow-2xl' : 'md:static md:inset-auto md:z-auto md:w-[380px] md:shrink-0'
      }`}
    >
      <div className="flex items-start gap-2 border-b border-border px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold leading-snug">{title}</h2>
          {meta && <div className="mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-muted">{meta}</div>}
        </div>
        <button
          type="button"
          onClick={toggleWide}
          aria-label={wide ? 'Shrink panel' : 'Expand panel'}
          title={wide ? 'Shrink panel' : 'Expand panel'}
          className="hidden rounded-[4px] p-1 text-muted hover:bg-surface-hover hover:text-text md:block"
        >
          {wide ? <Minimize2 size={16} strokeWidth={1.5} /> : <Maximize2 size={16} strokeWidth={1.5} />}
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close panel"
          className="rounded-[4px] p-1 text-muted hover:bg-surface-hover hover:text-text"
        >
          <X size={16} strokeWidth={1.5} />
        </button>
      </div>
      {children}
    </motion.aside>
  )
}

export function Select({
  label,
  value,
  onChange,
  options,
  neutral = 'all',
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: [string, string][]
  /** Value shown in muted style (an unset filter). */
  neutral?: string | null
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`h-7 rounded-[4px] border bg-bg px-2 text-[13px] focus:border-accent focus:outline-none ${
        value === neutral ? 'border-border text-muted' : 'border-accent text-text'
      }`}
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  )
}

/** Section heading inside a panel. */
export function PanelHeading({ children }: { children: React.ReactNode }) {
  return <h3 className="mb-1.5 text-[12px] font-medium uppercase tracking-wide text-muted">{children}</h3>
}
