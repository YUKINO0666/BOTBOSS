'use client'

import { useState } from 'react'

import { RoomCopyText } from '@/app/_components/room-copy-text'
import { roomCopyFor } from '@/domain/arena/room-copy'
import type { RoomLanguage } from '@/domain/arena/room-language'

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
 *
 * ## What this component does with the **answer**
 *
 * When the session is good, the browser is sent to the room's landing page
 * **as a request, not as a cache hit** — see the note where it happens. The
 * short reason: in room mode the door's own redirect to this page is cached
 * under `/`, and a cached answer cannot be told apart from a fresh one.
 */
export function SignInForm({ language }: { language: RoomLanguage }) {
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
        setReason(body.reason ?? roomCopyFor('signInThatDidNotWork', language))
        setBusy(false)
        return
      }

      // The password has done its work. It is not kept.
      setPassword('')

      // **The room opens; the browser's cache does not know it yet.**
      //
      // Everything this tab holds was fetched **before** the session
      // existed. In room mode the door answers an unsigned request for `/`
      // with a redirect to this page, and Next.js keeps that answer in the
      // **client Router Cache**, keyed by `/`. So a client-side
      // `router.push('/')` finds a *matching prefetch* and **replays the old
      // answer**: the visitor is sent straight back to the sign-in page they
      // have just left, and reads it as a door that refused them.
      //
      // The honest answer is that **the person changed**. Every page this
      // browser holds now belongs to somebody who was not signed in — in a
      // room whose pages are per person (D-071, M8-T5), that is not a
      // detail, it is the whole point. So the only correct answer is the one
      // the server gives **now**, and the only way to ask for it is a request
      // that does not read the cache.
      window.location.replace('/')
    } catch {
      setReason(roomCopyFor('signInTheRoomDidNotAnswer', language))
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
        <label htmlFor="sign-in-name" className="block text-sm font-semibold text-arena-strong">
          <RoomCopyText name="signInYourName" className="text-sm font-semibold text-arena-strong" />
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
          className="w-full rounded border border-arena-inset bg-arena-inset/40 px-3 py-2 text-arena-ink"
          data-testid="sign-in-name"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="sign-in-password" className="block text-sm font-semibold text-arena-strong">
          <RoomCopyText
            name="signInYourPassword"
            className="text-sm font-semibold text-arena-strong"
          />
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
          className="w-full rounded border border-arena-inset bg-arena-inset/40 px-3 py-2 text-arena-ink"
          data-testid="sign-in-password"
        />
        <p className="text-xs text-arena-mute">
          <RoomCopyText name="signInPasswordNote" className="text-xs text-arena-mute" />
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => void send('sign-in')}
          className="arena-secondary px-4 py-2 text-sm disabled:opacity-50"
          data-testid="sign-in-submit"
        >
          <RoomCopyText name="signIn" className="text-sm font-semibold text-arena-ink" />
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void send('create')}
          className="arena-secondary px-4 py-2 text-sm disabled:opacity-50"
          data-testid="sign-up-submit"
        >
          <RoomCopyText
            name="signInCreateAccount"
            className="text-sm font-semibold text-arena-ink"
          />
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
