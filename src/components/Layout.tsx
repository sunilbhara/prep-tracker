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
  { to: '/', label: 'Today', icon: CalendarCheck, key: 'g t', mobile: true },
  { to: '/problems', label: 'Problems', icon: ListChecks, key: 'g p', mobile: true },
  { to: '/prep', label: 'Prep', icon: NotebookPen, key: 'g r', mobile: true },
  { to: '/applications', label: 'Applications', icon: Briefcase, key: 'g a', mobile: true },
  { to: '/messages', label: 'Messages', icon: MessageSquare, key: 'g s', mobile: false },
  { to: '/companies', label: 'Companies', icon: Building2, key: 'g c', mobile: false },
  { to: '/resumes', label: 'Resumes', icon: FileText, key: 'g v', mobile: false },
  { to: '/progress', label: 'Progress', icon: BarChart3, key: 'g g', mobile: false },
  { to: '/plan', label: 'Plan', icon: MapIcon, key: 'g l', mobile: false },
  { to: '/automation', label: 'Automation', icon: Activity, key: 'g m', mobile: false },
  { to: '/guide', label: 'Guide', icon: BookOpen, key: 'g h', mobile: false },
] as const

const iconProps = { size: 16, strokeWidth: 1.5 }

export function Layout() {
  const { theme, toggle } = useTheme()
  const location = useLocation()
  const outlet = useOutlet()
  const reduce = useReducedMotion()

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
          {NAV.map(({ to, label, icon: Icon, key }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              title={`${label} (${key})`}
              className={({ isActive }) =>
                `relative flex h-8 items-center gap-2.5 rounded-[6px] px-2 text-[13px] transition-colors duration-150 ${
                  isActive
                    ? 'bg-accent/[0.09] font-medium text-text before:absolute before:inset-y-1.5 before:-left-2 before:w-0.5 before:rounded-[1px] before:bg-accent'
                    : 'text-muted hover:bg-surface-hover hover:text-text'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon {...iconProps} className={isActive ? 'text-accent' : ''} />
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

      <main className="min-w-0 flex-1 overflow-y-auto pb-14 md:pb-0">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={location.pathname}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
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
        className="fixed inset-x-0 bottom-0 z-20 flex h-14 border-t border-border bg-surface md:hidden"
        aria-label="Main mobile"
      >
        {[...NAV.filter((n) => n.mobile), { to: '/more', label: 'More', icon: Menu }].map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] ${isActive ? 'text-accent' : 'text-muted'}`
            }
          >
            <Icon {...iconProps} />
            {label === 'Applications' ? 'Apps' : label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

export function PageHeader({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <header className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-4 py-3 md:px-6">
      <h1 className="text-[24px] font-semibold leading-8 tracking-[-0.01em]">{title}</h1>
      {children}
    </header>
  )
}
