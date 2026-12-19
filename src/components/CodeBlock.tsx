import { Check, Copy, Maximize2, X } from 'lucide-react'
import { useState } from 'react'

const TOKEN =
  /(\/\/.*|\/\*.*?\*\/|^\s*#.*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:auto|bool|break|case|char|class|const|continue|def|double|elif|else|false|float|for|foreach|function|if|in|int|let|long|new|null|nullptr|private|public|return|static|string|struct|switch|this|true|using|var|void|while)\b|\b\d+\b)/g

function colour(token: string) {
  if (/^(\/\/|\/\*|\s*#)/.test(token)) return 'text-muted italic'
  if (/^["']/.test(token)) return 'text-success'
  if (/^\d/.test(token)) return 'text-warning'
  return 'text-info'
}

function Lines({ code }: { code: string }) {
  return (
    <pre className="num overflow-auto py-2 text-[12px] leading-5">
      {code.split('\n').map((line, i) => (
        <div key={i} className="flex">
          <span className="w-9 shrink-0 select-none pr-2 text-right text-muted">{i + 1}</span>
          <code className="whitespace-pre pr-3">
            {line.split(TOKEN).map((t, j) => (j % 2 ? <span key={j} className={colour(t)}>{t}</span> : t))}
          </code>
        </div>
      ))}
    </pre>
  )
}

/** Read-only code with line numbers, copy, and a full-screen view. */
export function CodeBlock({ code, language }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false)
  const [full, setFull] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }
  const bar = (
    <div className="flex items-center gap-2 border-b border-border px-2 py-1 text-[12px] text-muted">
      <span>{language || 'code'}</span>
      <button type="button" onClick={copy} aria-label="Copy code" className="ml-auto p-1 hover:text-text">
        {copied ? <Check size={14} /> : <Copy size={14} />}
      </button>
      <button type="button" onClick={() => setFull(!full)} aria-label={full ? 'Close full screen' : 'Full screen'} className="p-1 hover:text-text">
        {full ? <X size={14} /> : <Maximize2 size={14} />}
      </button>
    </div>
  )
  return (
    <div
      className={
        full
          ? 'fixed inset-3 z-50 flex flex-col overflow-auto rounded-[6px] border border-border bg-bg shadow-xl'
          : 'rounded-[4px] border border-border bg-bg'
      }
    >
      {bar}
      <div className={full ? '' : 'max-h-80 overflow-auto'}>
        <Lines code={code} />
      </div>
    </div>
  )
}
