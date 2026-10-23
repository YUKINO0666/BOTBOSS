import Link from 'next/link'

/**
 * The 404 page.
 *
 * Reached directly for an unknown path, and via `src/middleware.ts` for an
 * unknown mission id — middleware rewrites here so the status can be 404 while
 * the arena streams (see the note in that file).
 *
 * It says which thing was not found and offers the two places that do exist.
 * A 404 that only says "not found" makes the visitor guess whether they mistyped
 * a URL or followed a link to something we removed.
 */
export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-center gap-6 p-8 text-center" data-testid="not-found">
      <section className="arena-panel w-full p-8">
        <p className="text-xs tracking-[0.3em] text-arena-fail uppercase">404 — nothing here</p>
        <h1 className="mt-3 text-2xl font-bold">That page or mission does not exist</h1>

        <p className="mt-4 text-sm text-slate-300">
          No mission is registered under that id. The catalogue holds{' '}
          <Link href="/missions" className="text-arena-accent hover:underline">
            a fixed set of missions
          </Link>
          , and nothing is created at runtime — so this is a mistyped link or a mission that no
          longer ships, not a temporary outage.
        </p>
        <p className="mt-2 text-sm text-slate-500" lang="th">
          ไม่พบภารกิจที่มี id นี้ — ระบบไม่สร้างภารกิจใหม่ระหว่างทำงาน จึงเป็นการพิมพ์ผิดหรือภารกิจที่ถูกนำออกไปแล้ว
        </p>

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/missions" className="arena-button px-4 py-2" data-testid="not-found-missions">
            Mission selection
          </Link>
          <Link href="/" className="rounded-lg border border-arena-border px-4 py-2 text-sm text-slate-300 hover:border-arena-accent">
            Back to the arena
          </Link>
        </div>
      </section>
    </main>
  )
}