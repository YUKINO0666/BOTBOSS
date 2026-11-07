'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

/**
 * "Try again" for the Web World region (M1-T7).
 *
 * The probe runs on the server, so a client-side refetch is not available —
 * and must not be: the demo store sends no CORS headers, so a browser fetch
 * would fail even when the store is perfectly healthy.
 *
 * `router.refresh()` re-renders the server component, which re-runs the probe.
 * That is a real re-check against a real connection, not a UI-only redraw.
 */
export function RefreshButton() {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  return (
    <button
      type="button"
      data-testid="web-world-retry"
      disabled={pending}
      onClick={() => {
        setPending(true)
        router.refresh()
      }}
      className="arena-action rounded-lg border border-arena-accent px-3 py-1.5 text-xs font-semibold text-arena-accent disabled:opacity-50"
    >
      {pending ? 'Checking…' : 'Check again'}
    </button>
  )
}