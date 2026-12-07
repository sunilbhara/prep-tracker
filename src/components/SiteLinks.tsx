import { siGeeksforgeeks, siLeetcode } from 'simple-icons'

type Links = { leetcode_url?: string | null; gfg_url?: string | null; tuf_url?: string | null }

function BrandIcon({ path, color, size }: { path: string; color: string; size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden fill={color}>
      <path d={path} />
    </svg>
  )
}

/** takeUforward has no published icon set: a plain mark in its red. */
function TufIcon({ size }: { size: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <rect width="24" height="24" rx="5" fill="#d9442b" />
      <text x="12" y="16" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#fff" fontFamily="system-ui, sans-serif">
        TUF
      </text>
    </svg>
  )
}

const SITES = [
  { key: 'leetcode_url', name: 'LeetCode', icon: (s: number) => <BrandIcon path={siLeetcode.path} color={`#${siLeetcode.hex}`} size={s} /> },
  { key: 'gfg_url', name: 'GeeksforGeeks', icon: (s: number) => <BrandIcon path={siGeeksforgeeks.path} color={`#${siGeeksforgeeks.hex}`} size={s} /> },
  { key: 'tuf_url', name: 'takeUforward', icon: (s: number) => <TufIcon size={s} /> },
] as const

/** Icon links to the problem on each site that has it. Renders nothing when there are none. */
export function SiteLinks({ links, size = 16, tabIndex }: { links: Links; size?: number; tabIndex?: number }) {
  const present = SITES.filter((s) => links[s.key])
  if (present.length === 0) return null
  return (
    <span className="inline-flex items-center gap-2">
      {present.map((s) => (
        <a
          key={s.key}
          href={links[s.key]!}
          target="_blank"
          rel="noreferrer"
          tabIndex={tabIndex}
          aria-label={`Open on ${s.name}`}
          title={s.name}
          className="inline-flex rounded-[3px] opacity-90 hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
          onClick={(e) => e.stopPropagation()}
        >
          {s.icon(size)}
        </a>
      ))}
    </span>
  )
}
