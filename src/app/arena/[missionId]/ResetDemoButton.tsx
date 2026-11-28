'use client'

import { useState } from 'react'

import { RoomCopyText } from '@/app/_components/room-copy-text'
import { roomCopyFor, roomCopyWithFor } from '@/domain/arena/room-copy'
import type { RoomLanguage } from '@/domain/arena/room-language'

/**
 * The player's way back to a clean shop.
 *
 * One demo store serves every live mission, so its state follows the player
 * from one mission to the next: a basket left over ฿2,000, an account created
 * during the auth mission, stock sold down to zero. Left alone, that state can
 * hide the very defect a mission promises — a basket over the free-shipping
 * threshold makes the missing ฿50 invisible. The store could already be reset;
 * what was missing was a button a player could press.
 *
 * The reset is irreversible for anything the player did in the store, so it is
 * confirmed before it is sent (spec §9: "Require human approval for risky or
 * irreversible operations"). The button reports what actually happened: a
 * store that did not answer is reported as a store that did not answer, and the
 * page is only reloaded once the store has confirmed the reset — so the frame
 * below shows a fresh shop rather than an old one wearing a success message.
 *
 * ## What the confirmation says
 *
 * The store's reset clears **every** world — the shop is a shop per visitor
 * now (D-079), and "reset the shop" means the shop is as it was when the
 * process started. In a room that is every visitor's shop, so the confirmation
 * says so: a person who is about to clear somebody else's basket is told
 * exactly that (the PM, 2026-11-06).
 */

type Status = 'idle' | 'confirming' | 'working' | 'done' | 'failed'

export function ResetDemoButton({ language }: { language: RoomLanguage }) {
  const [status, setStatus] = useState<Status>('idle')
  const [reason, setReason] = useState<string | null>(null)

  async function reset(): Promise<void> {
    setStatus('working')
    setReason(null)

    try {
      const response = await fetch('/api/demo/reset', { method: 'POST' })
      const body = (await response.json().catch(() => null)) as {
        ok?: boolean
        reason?: string
      } | null

      if (!response.ok || body?.ok !== true) {
        setStatus('failed')
        setReason(
          body?.reason ?? roomCopyWithFor('arenaAnswered', { status: response.status }, language),
        )
        return
      }

      setStatus('done')
      // The frame holds the store's own document; a client-side refresh of the
      // arena would leave it showing the state we just cleared.
      window.setTimeout(() => window.location.reload(), 400)
    } catch {
      setStatus('failed')
      setReason(roomCopyFor('arenaNotReached', language))
    }
  }

  if (status === 'confirming') {
    return (
      <div
        className="flex flex-wrap items-center gap-2 rounded-lg border border-arena-warn/50 bg-arena-warn/10 px-3 py-2"
        data-testid="reset-demo-store-confirm"
        role="group"
        aria-label={roomCopyFor('resetDemoStoreConfirmLabel', language)}
      >
        {/* The two languages are one statement, side by side. The warning is
            the warning in both of them — the Thai is not a quieter version
            of the same sentence, it is the same sentence. */}
        <RoomCopyText
          name="resetDemoStoreQuestion"
          className="max-w-sm text-xs text-arena-strong"
        />
        <button
          type="button"
          onClick={() => void reset()}
          className="rounded-lg border border-arena-warn px-2 py-1 text-xs font-semibold text-arena-warn"
          data-testid="reset-demo-store-confirm-yes"
        >
          <RoomCopyText name="resetDemoStoreConfirm" className="text-xs font-semibold text-arena-warn" />
        </button>
        <button
          type="button"
          onClick={() => setStatus('idle')}
          className="rounded-lg border border-arena-border px-2 py-1 max-w-sm text-xs text-arena-mute"
          data-testid="reset-demo-store-cancel"
        >
          <RoomCopyText name="resetDemoStoreCancel" className="max-w-sm text-xs text-arena-mute" />
        </button>
      </div>
    )
  }

  if (status === 'failed') {
    return (
      <p className="text-xs text-arena-warn" data-testid="reset-demo-store-failed">
        <RoomCopyText
          name="resetDemoStoreFailed"
          values={{ reason: reason ?? '' }}
          className="text-xs text-arena-warn"
        />
      </p>
    )
  }

  if (status === 'done') {
    return (
      <p className="text-xs text-arena-ink" data-testid="reset-demo-store-done">
        <RoomCopyText name="resetDemoStoreDone" className="text-xs text-arena-ink" />
      </p>
    )
  }

  return (
    <button
      type="button"
      disabled={status === 'working'}
      onClick={() => setStatus('confirming')}
      className="rounded-lg border border-arena-border px-3 py-1.5 text-xs font-semibold text-arena-body hover:border-arena-border-strong hover:text-arena-ink disabled:opacity-50"
      data-testid="reset-demo-store"
      title={roomCopyFor('resetDemoStoreTitle', language)}
    >
      <RoomCopyText
        name={status === 'working' ? 'resettingTheDemoStore' : 'resetDemoStore'}
        className="text-xs font-semibold text-arena-body"
      />
    </button>
  )
}
