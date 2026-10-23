import Link from 'next/link'

/**
 * Mission selection (spec §3 P0-2).
 *
 * M1 replaces this with the real mission catalog. Until then this page is
 * deliberately honest about its state rather than showing empty cards or
 * dead buttons (spec §5.F: every option must do something real, or say why
 * it cannot).
 */
export default function MissionsPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col gap-8 p-8" data-testid="missions">
      <header className="space-y-3">
        <p className="text-xs tracking-[0.3em] text-arena-accent uppercase">Step 1 of 3</p>
        <h1 className="text-3xl font-bold">Mission Selection</h1>
        <p className="text-slate-400">
          The mission catalog and the controlled demo website are built in Milestone&nbsp;1.
        </p>
      </header>

      <section className="arena-panel p-6" data-testid="empty-state">
        <p className="font-semibold">No missions available yet</p>
        <p className="mt-2 text-sm text-slate-400">
          This is the empty state, not a failure. Missions appear once the demo world is running.
        </p>
      </section>

      <Link href="/" className="text-sm text-arena-accent hover:underline">
        ← Back to the arena
      </Link>
    </main>
  )
}