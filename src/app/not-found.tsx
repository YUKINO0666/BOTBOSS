import Link from 'next/link'

import { Bilingual } from '@/app/_components/bilingual'
import { NOT_FOUND_COPY } from '@/domain/arena/not-found'

/**
 * The 404 page.
 *
 * Reached directly for an unknown path, and via `src/proxy.ts` for an
 * unknown mission id — the proxy rewrites here so the status can be 404 while
 * the arena streams (see the note in that file).
 *
 * **The words live in the domain** (`src/domain/arena/not-found.ts`), and this
 * page shows them and adds nothing of its own. That is deliberate: this page
 * answers for a path, a mission, a hunt and a run alike, and it cannot tell
 * them apart — so a sentence written here would be true for one of them and
 * false for the other three. The module's judgement (`notFoundProblems`) says
 * what the room's rule is, and a unit test holds the words to it; the page
 * only renders.
 */
export default function NotFound() {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-2xl flex-col items-center gap-6 p-8 text-center"
      data-testid="not-found"
    >
      <section className="arena-panel w-full p-8">
        <p className="text-xs tracking-[0.3em] text-arena-fail uppercase">404 — nothing here</p>
        <h1 className="mt-3 text-2xl font-bold">{NOT_FOUND_COPY.title}</h1>

        <Bilingual
          en={NOT_FOUND_COPY.english}
          th={NOT_FOUND_COPY.thai}
          className="max-w-md text-sm text-slate-300"
          wrapClassName="mt-4"
        />

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/missions" className="arena-button px-4 py-2" data-testid="not-found-missions">
            Mission selection
          </Link>
          <Link href="/" className="rounded-lg border border-arena-border px-4 py-2 max-w-md text-sm text-slate-300 hover:border-arena-accent">
            Back to the arena
          </Link>
        </div>
      </section>
    </main>
  )
}
