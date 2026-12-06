import { useState } from 'react'
import { sendMagicLink } from '../lib/auth'

type State = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent'; email: string } | { kind: 'error'; message: string }

export function Login() {
  const [email, setEmail] = useState('')
  const [state, setState] = useState<State>({ kind: 'idle' })

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setState({ kind: 'sending' })
    try {
      await sendMagicLink(email)
      setState({ kind: 'sent', email })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not send the link.'
      setState({ kind: 'error', message: /signups? (not allowed|are closed)|database error/i.test(message) ? 'This app has one user. That email is not it.' : message })
    }
  }

  return (
    <div className="flex min-h-full items-center justify-center px-4">
      <div className="w-full max-w-[340px]">
        <div className="mb-6 flex items-center gap-2">
          <img src="/favicon.svg" alt="" className="h-5 w-5" />
          <span className="text-[20px] font-semibold">Cadence</span>
        </div>
        {state.kind === 'sent' ? (
          <div className="rounded-[6px] border border-border bg-surface p-4">
            <p className="font-medium">Check your email</p>
            <p className="mt-1 text-[13px] text-muted">
              A sign-in link went to <span className="text-text">{state.email}</span>. Open it on this device.
            </p>
            <button
              type="button"
              onClick={() => setState({ kind: 'idle' })}
              className="mt-3 text-[13px] text-info hover:underline"
            >
              Use a different email
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="rounded-[6px] border border-border bg-surface p-4">
            <label htmlFor="email" className="block text-[13px] text-muted">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoFocus
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 h-8 w-full rounded-[4px] border border-border bg-bg px-2 text-[14px] focus:border-accent focus:outline-none"
            />
            <button
              type="submit"
              disabled={state.kind === 'sending'}
              className="mt-3 h-8 w-full rounded-[4px] bg-accent text-[13px] font-medium text-bg transition-opacity duration-150 hover:opacity-90 disabled:opacity-60"
            >
              {state.kind === 'sending' ? 'Sending' : 'Send sign-in link'}
            </button>
            {state.kind === 'error' && <p className="mt-2 text-[13px] text-danger">{state.message}</p>}
          </form>
        )}
      </div>
    </div>
  )
}
