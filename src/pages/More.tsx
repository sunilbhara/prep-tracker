import { NavLink } from 'react-router-dom'
import { NAV } from '../components/Layout'

/** Mobile: the screens that do not fit in the bottom bar. */
export function More() {
  return (
    <nav aria-label="More screens" className="py-2">
      {NAV.filter((n) => !n.mobile).map(({ to, label, icon: Icon }) => (
        <NavLink key={to} to={to} className="flex h-12 items-center gap-3 border-b border-border px-4 text-[14px] hover:bg-surface-hover">
          <Icon size={16} strokeWidth={1.5} className="text-muted" />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
