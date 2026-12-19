import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Activity,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  CalendarCheck,
  FileText,
  Keyboard,
  ListChecks,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Moon,
  NotebookPen,
  Sun,
} from 'lucide-react'
import { NavLink, useLocation, useOutlet } from 'react-router-dom'
import { signOut } from '../lib/auth'
import { fast } from '../lib/motion'
import { useTheme } from '../lib/theme'
import { Shortcuts } from './Shortcuts'

export const NAV = [
  { to: '/', label: 'Today', icon: CalendarCheck, key: 'g t', mobile: true, hue: 70 },
  { to: '/problems', label: 'Problems', icon: ListChecks, key: 'g p', mobile: true, hue: 250 },
  { to: '/prep', label: 'Prep', icon: NotebookPen, key: 'g r', mobile: true, hue: 185 },
  { to: '/applications', label: 'Applications', icon: Briefcase, key: 'g a', mobile: true, hue: 300 },
  { to: '/messages', label: 'Messages', icon: MessageSquare, key: 'g s', mobile: false, hue: 350 },
  { to: '/companies', label: 'Companies', icon: Building2, key: 'g c', mobile: false, hue: 220 },
  { to: '/resumes', label: 'Resumes', icon: FileText, key: 'g v', mobile: false, hue: 35 },
  { to: '/progress', label: 'Progress', icon: BarChart3, key: 'g g', mobile: false, hue: 150 },
  { to: '/plan', label: 'Plan', icon: MapIcon, key: 'g l', mobile: false, hue: 275 },
  { to: '/automation', label: 'Automation', icon: Activity, key: 'g m', mobile: false, hue: 110 },
  { to: '/guide', label: 'Guide', icon: BookOpen, key: 'g h', mobile: false, hue: 20 },
] as const

const iconProps = { size: 16, strokeWidth: 1.5 }

/** Each area has its own colour; lightness follows the theme. */
const tone = (hue: number) => `oklch(var(--topic-l) 0.12 ${hue})`

export function Layout() {
  const { theme, toggle } = useTheme()
  const location = useLocation()
  const outlet = useOutlet()
  const reduce = useReducedMotion()
  const section = NAV.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to)))

  return (
    <div className="flex h-full">
      <Shortcuts />
      {/* Desktop sidebar */}
      <aside className="hidden w-52 shrink-0 flex-col border-r border-border bg-surface md:flex">
        <div className="flex h-12 items-center gap-2 border-b border-border px-4">
          <img src="/favicon.svg" alt="" className="h-4 w-4" />
          <span className="font-semibold">Cadence</span>
        </div>
        <nav className="flex flex-1 flex-col gap-px p-2" aria-label="Main">
          {NAV.map(({ to, label, icon: Icon, key, hue }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={`${label} (${key})`}
              style={{ '--c-section': tone(hue) } as React.CSSProperties}
              className={({ isActive }) =>
                `relative flex h-9 items-center gap-2.5 rounded-[6px] px-2 text-[13px] transition-colors duration-150 ${
                  isActive
                    ? 'section-fill font-medium text-text before:absolute before:inset-y-1.5 before:-left-2 before:w-1 before:rounded-full before:bg-[var(--c-section)]'
                    : 'text-muted hover:bg-surface-hover hover:text-text'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon {...iconProps} className={`text-[var(--c-section)] ${isActive ? '' : 'opacity-80'}`} />
                  {label}
                  <span className="ml-auto hidden font-mono text-[11px] text-muted lg:inline">{key}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-border p-2">
          <button
            type="button"
            onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: '?' }))}
            className="flex h-8 w-full items-center gap-2.5 rounded-[6px] px-2 text-[13px] text-muted transition-colors duration-150 hover:bg-surface-hover hover:text-text"
          >
            <Keyboard {...iconProps} />
            Shortcuts
            <kbd className="ml-auto">?</kbd>
          </button>
          <button
            type="button"
            onClick={toggle}
            className="flex h-8 w-full items-center gap-2.5 rounded-[6px] px-2 text-[13px] text-muted transition-colors duration-150 hover:bg-surface-hover hover:text-text"
          >
            {theme === 'dark' ? <Sun {...iconProps} /> : <Moon {...iconProps} />}
            {theme === 'dark' ? 'Light theme' : 'Dark theme'}
          </button>
          <button
            type="button"
            onClick={() => signOut()}
            className="flex h-8 w-full items-center gap-2.5 rounded-[6px] px-2 text-[13px] text-muted transition-colors duration-150 hover:bg-surface-hover hover:text-text"
          >
            <LogOut {...iconProps} />
            Sign out
          </button>
        </div>
      </aside>

      <main
        className="min-w-0 flex-1 overflow-y-auto pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0"
        style={{ '--c-section': tone(section?.hue ?? 70) } as React.CSSProperties}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0 }}
            transition={fast}
            className="h-full"
          >
            {outlet}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile bottom bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-20 flex h-[calc(4rem+env(safe-area-inset-bottom))] border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Main mobile"
      >
        {[...NAV.filter((n) => n.mobile), { to: '/more', label: 'More', icon: Menu, hue: 20 }].map(({ to, label, icon: Icon, hue }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            style={{ '--c-section': tone(hue) } as React.CSSProperties}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center justify-center gap-1 text-[11px] ${isActive ? 'text-text' : 'text-muted'}`
            }
          >
            {({ isActive }) => (
              <>
                <span className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors duration-200 ${isActive ? 'section-fill' : ''}`}>
                  <Icon size={18} strokeWidth={1.75} className="text-[var(--c-section)]" />
                </span>
                {label === 'Applications' ? 'Apps' : label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="section-header flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-4 py-3 md:px-6">
      <span aria-hidden className="-mr-1 h-6 w-1.5 rounded-full bg-[var(--c-section,var(--c-accent))]" />
      <h1 className="text-[24px] font-semibold leading-8 tracking-[-0.01em]">{title}</h1>
      {children}
    </header>
  )
}
