import { animate, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { ease } from '../lib/motion'

export function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 border-b border-r border-border px-4 py-3 md:border-b-0 md:px-6 md:last:border-r-0">
      <div className="text-[13px] font-medium text-muted">{label}</div>
      <div className="mt-1 [&>.num:first-child]:text-[22px] [&>.num:first-child]:leading-7">{children}</div>
    </div>
  )
}

/** Thin progress bar; fills once on entry (instantly with reduced motion). */
export function Bar({
  done,
  total,
  color = 'bg-accent',
  className = 'mt-1.5 max-w-40',
  label,
}: {
  done: number
  total: number
  color?: string
  className?: string
  label?: string
}) {
  const reduce = useReducedMotion()
  const pct = Math.min(100, Math.round((done / Math.max(total, 1)) * 100))
  return (
    <span
      className={`block h-1.5 w-full overflow-hidden rounded-full bg-border ${className}`}
      role="img"
      aria-label={label ?? `${pct}%`}
    >
      <motion.span
        className={`block h-full ${color}`}
        initial={reduce ? false : { width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.25, ease }}
      />
    </span>
  )
}

/** A number that counts up from 0 once on entry. Shows the final value straight away with reduced motion. */
export function Ticker({ value, className = 'num' }: { value: number; className?: string }) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(reduce ? value : 0)
  const first = useRef(true)
  useEffect(() => {
    if (reduce || !first.current) {
      setShown(value)
      return
    }
    first.current = false
    const c = animate(0, value, { duration: 0.25, ease, onUpdate: (v) => setShown(Math.round(v)) })
    return () => c.stop()
  }, [value, reduce])
  return <span className={className}>{shown}</span>
}
