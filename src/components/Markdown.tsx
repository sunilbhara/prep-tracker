import type { ReactNode } from 'react'
import { CodeBlock } from './CodeBlock'

// Small Markdown preview: headings, lists, fenced code, bold, inline code, links.
// Everything is rendered as React text, so pasted HTML stays text.

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)]+)/g

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (i % 2 === 0) return part
    if (part.startsWith('`')) return <code key={i} className="num rounded-[3px] bg-surface-hover px-1">{part.slice(1, -1)}</code>
    if (part.startsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>
    const link = /^\[([^\]]+)\]\((.+)\)$/.exec(part)
    return (
      <a key={i} href={link ? link[2] : part} target="_blank" rel="noreferrer" className="break-all text-info hover:underline">
        {link ? link[1] : part}
      </a>
    )
  })
}

export function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, '').split('\n')
  const out: ReactNode[] = []
  let list: ReactNode[] = []
  const flush = () => {
    if (list.length) out.push(<ul key={`l${out.length}`} className="list-disc pl-5">{list}</ul>)
    list = []
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const fence = /^```\s*(\S*)/.exec(line)
    if (fence) {
      flush()
      const code: string[] = []
      while (++i < lines.length && !lines[i].startsWith('```')) code.push(lines[i])
      out.push(<CodeBlock key={i} code={code.join('\n')} language={fence[1]} />)
      continue
    }
    const item = /^\s*(?:[-*]|\d+\.)\s+(.*)/.exec(line)
    if (item) {
      list.push(<li key={i}>{inline(item[1])}</li>)
      continue
    }
    flush()
    const head = /^#{1,4}\s+(.*)/.exec(line)
    if (head) out.push(<p key={i} className="pt-1 font-semibold">{inline(head[1])}</p>)
    else if (line.trim()) out.push(<p key={i}>{inline(line)}</p>)
  }
  flush()
  return <div className="flex flex-col gap-1.5 break-words text-[13px] leading-relaxed">{out}</div>
}
