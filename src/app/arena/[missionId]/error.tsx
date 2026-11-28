'use client'

import { useEffect } from 'react'

import { Bilingual } from '@/app/_components/bilingual'

/**
 * Route-level error boundary (M1-T7).
 *
 * Reached when this segment's server render throws. The alternative — no
 * boundary — is Next's built-in fallback, which says "Application error: a
 * server-side exception has occurred" and offers no way back. A player stuck
 * in the arena should get a way back.
 *
 * ## What is deliberately not shown here
 *
 * `error.message` is not rendered. In production Next redacts server-side
 * messages, but rendering the field at all means that the moment a message
 * does survive (development, a future config change) a stack path leaks into
 * the page. The `digest` is shown instead: it is a short opaque handle that
 * correlates the failure with server logs and reveals nothing.
 *
 * ## What this does not cover
 *
 * This boundary cannot catch a failure in the Web World's own region — that
 * region already handles its own failure by reporting the demo store as
 * unreachable, which is a product state rather than a crash.
 */

export default function ArenaError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    // Console only. Nothing is persisted yet — M5 adds the run store, and
    // until then there is nowhere for a crash report to honestly go.
    console.error('arena render failed', error.digest ?? '(no digest)')
  }, [error])

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-2xl flex-col items-center gap-6 p-8"
      data-testid="arena-error"
    >
      <section className="arena-panel w-full p-8 text-center">
        <p className="text-xs tracking-[0.3em] text-arena-fail uppercase">Raid interrupted</p>
        <h1 className="mt-3 text-2xl font-bold">The arena could not be set up</h1>

        <Bilingual
          en="Something failed while building this mission view. Nothing was tested and no evidence was collected."
          th="การเตรียมสนามล้มเหลว ไม่มีการทดสอบเกิดขึ้นและไม่มีหลักฐานถูกเก็บ"
          className="mt-4 max-w-md text-sm text-arena-body"
        />

        {error.digest ? (
          <p className="mt-4 max-w-sm text-xs text-arena-mute">
            Reference for the log: <code className="text-arena-mute">{error.digest}</code>
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={reset} className="arena-button px-4 py-2" data-testid="arena-retry">
            Try again
          </button>
          <a
            href="/missions"
            className="rounded-lg border border-arena-border px-4 py-2 max-w-md text-sm text-arena-body hover:border-arena-border-strong"
          >
            Back to missions
          </a>
        </div>
      </section>
    </main>
  )
}