/** A coloured initial so names are found at a glance. The colour comes from the name, so it stays put. */
export function Monogram({ name, size = 28 }: { name: string; size?: number }) {
  let hue = 0
  for (const c of name) hue = (hue * 31 + c.charCodeAt(0)) % 360
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-[8px] text-[13px] font-semibold"
      style={{
        width: size,
        height: size,
        color: `oklch(var(--topic-l) 0.09 ${hue})`,
        background: `oklch(var(--topic-l) 0.09 ${hue} / 0.16)`,
      }}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  )
}
