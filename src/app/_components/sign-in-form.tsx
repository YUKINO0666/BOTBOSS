'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

/**
 * The sign-in form — the room's front door (D-071, M8-T1).
 *
 * One form, two actions, because the person at the door has one question and
 * two answers to it: *sign in* and *create an account*. The first visit
 * creates; every visit after that signs in.
 *
 * ## What this component does with the password
 *
 * It holds the password in the form field while it is being typed, sends it
 * once to `/api/session`, and **forgets it**: the field is cleared as soon as
 * the answer comes back, and the password is never put anywhere else — not in
 * the URL, not in the history, not in a log, not in the evidence. It is never
 * rendered back into the page either, so a page that is screenshotted cannot
 * leak it.
 *
 * The two buttons are **`type="button"` with an explicit action**, not a
 * submit button whose meaning is the form's. A submit button that means
 * "create" is a button whose meaning is whatever the form happened to do.
 */
export function SignInForm() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [reason, setReason] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function send(action: 'sign-in' | 'create'): Promise<void> {
    if (busy) return
    setBusy(true)
    setReason(null)

    try {
      const response = await fetch('/api/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, name, password }),
      })
      const body = (await response.json()) as { ok?: boolean; reason?: string }

      if (!response.ok || body.ok !== true) {
        setReason(body.reason ?? 'that did not work')
        setBusy(false)
        return
      }

      // The password has done its work. It is not kept.
      setPassword('')
      router.push('/')
      router.refresh()
    } catch {
      setReason('the room did not answer')
      setBusy(false)
    }
  }

  return (
    <form
      className="space-y-4"
      data-testid="sign-in-form"
      onSubmit={(event) => {
        event.preventDefault()
        void send('sign-in')
      }}
    >
      <div className="space-y-1">
        <label htmlFor="sign-in-name" className="block text-sm font-semibold text-slate-200">
          Your name
          <span lang="th" className="ml-2 text-xs font-normal text-slate-400">
            ชื่อที่คุณจะใช้ในห้อง
          </span>
        </label>
        <input
          id="sign-in-name"
          name="name"
          type="text"
          autoComplete="username"
          required
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="w-full rounded border border-arena-inset bg-arena-inset/40 px-3 py-2 text-slate-100"
          data-testid="sign-in-name"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="sign-in-password" className="block text-sm font-semibold text-slate-200">
          Your password
          <span lang="th" className="ml-2 text-xs font-normal text-slate-400">
            รหัสผ่าน
          </span>
        </label>
        <input
          id="sign-in-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={200}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          className="w-full rounded border border-arena-inset bg-arena-inset/40 px-3 py-2 text-slate-100"
          data-testid="sign-in-password"
        />
        <p className="text-xs text-slate-400">
          At least 8 characters. It is stored as a hash, never as itself.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void send('sign-in')}
          className="arena-action rounded-lg border border-arena-accent px-4 py-2 text-sm font-semibold text-arena-accent disabled:opacity-50"
          data-testid="sign-in-submit"
        >
          Sign in
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void send('create')}
          className="arena-action rounded-lg border border-arena-accent px-4 py-2 text-sm font-semibold text-arena-accent disabled:opacity-50"
          data-testid="sign-up-submit"
        >
          Create an account
        </button>
      </div>

      {reason !== null && (
        <p role="alert" className="text-sm text-arena-warn" data-testid="sign-in-reason">
          {reason}
        </p>
      )}
    </form>
  )
}
