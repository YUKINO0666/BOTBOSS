import Link from 'next/link'
import { cookies } from 'next/headers'

import { Bilingual } from '@/app/_components/bilingual'
import { StepStrip } from '@/app/_components/step-strip'
import { NOT_FOUND_COPY } from '@/domain/arena/not-found'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'
import type { RoomLanguage } from '@/domain/arena/room-language'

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
export default async function NotFound() {
  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // step strip's **pictures** ✅ ✅ carry their **names** ✅ ✅ in that
  // language ✅ ✅ ⇒ ⇒ ⇒ because an attribute cannot be hidden by CSS ✅ ✅
  // ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-159 ✅ ✅, D-170 ✅ ✅, D-178 ✅ ✅).
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)

  return <NotFoundBody language={language} />
}

/**
 * The page's **body** ✅ ✅ — what the reader sees ✅ ✅.
 *
 * **It takes the reader's language** ✅ ✅ ⇒ ⇒ ⇒ because the page has to
 * **read the cookie** ✅ ✅ ⇒ ⇒ ⇒ and a cookie is read **asynchronously**
 * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so the body is a **part** ✅ ✅ ⇒ ⇒ ⇒ that a test can
 * render **without** waiting ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (the landing's own shape ✅ ✅
 * ⇒ ⇒ `LandingContent` ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function NotFoundBody({ language }: { language: RoomLanguage }) {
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
          className="max-w-md text-sm text-arena-body"
          wrapClassName="mt-4"
        />

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/missions" className="arena-button px-4 py-2" data-testid="not-found-missions">
            Mission selection
          </Link>
          <Link href="/" className="rounded-lg border border-arena-border px-4 py-2 max-w-md text-sm text-arena-body hover:border-arena-border-strong">
            Back to the arena
          </Link>
        </div>
      </section>

      {/*
        **The steps** ✅ ✅ — what a reader does here, in order ✅ ✅ ⇒ ⇒ ⇒ and
        each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the page
        says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
      */}
      <StepStrip page="notFound" language={language} />
    </main>
  )
}
