'use client'

import { useState } from 'react'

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
 */

type Status = 'idle' | 'confirming' | 'working' | 'done' | 'failed'

export function ResetDemoButton() {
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
        setReason(body?.reason ?? `the arena answered ${response.status}`)
        return
      }

      setStatus('done')
      // The frame holds the store's own document; a client-side refresh of the
      // arena would leave it showing the state we just cleared.
      window.setTimeout(() => window.location.reload(), 400)
    } catch {
      setStatus('failed')
      setReason('the arena could not be reached')
    }
  }

  if (status === 'confirming') {
    return (
      <div
        className="flex flex-wrap items-center gap-2 rounded-lg border border-arena-warn/50 bg-arena-warn/10 px-3 py-2"
        data-testid="reset-demo-store-confirm"
        role="group"
        aria-label="Confirm reset"
      >
        <p className="text-xs text-slate-200">
          Clear the shop&rsquo;s cart, accounts and orders? This cannot be undone.
        </p>
        <p className="text-xs text-slate-400" lang="th">
          ล้างตะกร้า บัญชี และคำสั่งซื้อของร้านทิ้งทั้งหมด — ย้อนกลับไม่ได้
        </p>
        <button
          type="button"
          onClick={() => void reset()}
          className="rounded-lg border border-arena-warn px-2 py-1 text-xs font-semibold text-arena-warn"
          data-testid="reset-demo-store-confirm-yes"
        >
          Yes, reset it
        </button>
        <button
          type="button"
          onClick={() => setStatus('idle')}
          className="rounded-lg border border-arena-border px-2 py-1 text-xs text-slate-400"
          data-testid="reset-demo-store-cancel"
        >
          Cancel
        </button>
      </div>
    )
  }

  if (status === 'failed') {
    return (
      <p className="text-xs text-arena-warn" data-testid="reset-demo-store-failed">
        Reset failed — {reason}.
      </p>
    )
  }

  if (status === 'done') {
    return (
      <p className="text-xs text-arena-accent" data-testid="reset-demo-store-done">
        Reset done — reloading the arena…
      </p>
    )
  }

  return (
    <button
      type="button"
      disabled={status === 'working'}
      onClick={() => setStatus('confirming')}
      className="rounded-lg border border-arena-border px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-arena-accent hover:text-arena-accent disabled:opacity-50"
      data-testid="reset-demo-store"
      title="Clear the demo store's cart, accounts and orders"
    >
      {status === 'working' ? 'Resetting…' : 'Reset demo store'}
    </button>
  )
}
