import { NavLink } from 'react-router-dom'
import { NAV } from '../components/Layout'

/** Mobile: the screens that do not fit in the bottom bar. */
export function More() {
  return (
    <nav aria-label="More screens" className="py-2">
      {NAV.filter((n) => !n.mobile).map(({ to, label, icon: Icon, hue }) => (
        <NavLink key={to} to={to} className="flex h-12 items-center gap-3 border-b border-border px-4 text-[14px] hover:bg-surface-hover">
          <Icon size={18} strokeWidth={1.75} style={{ color: `oklch(var(--topic-l) 0.12 ${hue})` }} />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
