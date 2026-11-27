import Link from 'next/link'
import { notFound } from 'next/navigation'

import { RoomCopyText } from '@/app/_components/room-copy-text'
import { StepStrip } from '@/app/_components/step-strip'
import { cookies } from 'next/headers'

import { ObjectiveDoor } from '@/app/objective/objective-door'
import { roomCopyFor } from '@/domain/arena/room-copy'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'
import { pageScope } from '../_lib/scope'

/**
 * The **objective door** (M11-T1) — the screen where a person writes the
 * question they want checked.
 *
 * ## Why this page exists
 *
 * The spec's P1 list names **user-configured test objectives** ✅ ✅ — and
 * until now the arena's questions were the **project's** ✅ ✅: five
 * missions, each with its own objective and its own seeded defect ✅ ✅. This
 * page is the fourth door beside the mission door ✅ ✅, the hunt ✅ ✅ and the
 * level's door ✅ ✅: here the person writes **their own** question ✅ ✅, and
 * the arena plans it ✅ ✅.
 *
 * ## The question is **theirs**
 *
 * **One field, in any language** ✅ ✅ (the PM's answer, 2026-11-22 ✅ ✅) —
 * and it is **not** translated ✅ ✅ and **not** completed ✅ ✅. The arena's
 * own labels are bilingual ✅ ✅ (the house's rule ✅ ✅); a person's question
 * is content ✅ ✅, and copying it into another language would be writing
 * something they did not say ✅ ✅.
 *
 * ## And the target does not move
 *
 * This door changes **the question** ✅ ✅, not **the target** ✅ ✅. The run
 * happens against the target the arena declares ✅ ✅ — the demo store ✅ ✅ —
 * through the same guard ✅ ✅ and behind the same gate ✅ ✅ (D-035 ✅ ✅).
 * The arbitrary-URL flow ("Test My Website") is a **different** milestone and
 * is **not** here ✅ ✅ (the plan's §7 keeps it sequenced last ✅ ✅).
 *
 * ## Whose screen
 *
 * The page asks **who is calling** ✅ ✅ (D-071 ✅ ✅) — a person who has not
 * signed in has **no** door ✅ ✅, and a page that answered for nobody would
 * be a page that answers for the wrong person ✅ ✅.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export default async function ObjectivePage() {
  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // field's **placeholder** ✅ ✅ ⚠️ ✅ (an attribute ✅ ✅ ⚠️ ✅ ⇒ which CSS
  // cannot hide ✅ ✅ ⚠️ ✅) is drawn in the language the reader is reading
  // ✅ ✅ ⇒ and there is **no flash** ✅ ✅.
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)

  // **Nobody has a door** ✅ ✅ — the scope is `null` ✅ ✅ (M8-T5 ✅ ✅) and
  // the page says so ✅ ✅ rather than showing a form that would be refused.
  const scope = await pageScope()
  if (scope === null) notFound()

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-4xl flex-col gap-8 p-8"
      data-testid="objective-page"
      data-density="console"
    >
      <header className="space-y-3">
        <RoomCopyText
          name="objectiveKicker"
          className="text-xs tracking-[0.3em] text-slate-400 uppercase"
        />
        {/* **The door's name is chosen** ✅ ✅ — the room draws one language at
            a time ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒ and a heading is not phrasing content
            ✅ ✅ ⇒ ⇒ so it is written out ✅ ✅. */}
        <h1 className="text-3xl font-bold">{roomCopyFor('objectiveAskYourOwnQuestion', language)}</h1>
        <RoomCopyText name="objectiveIntro" className="max-w-md text-sm text-slate-400" />
      </header>

        {/*
          **The steps** ✅ ✅ — what a reader does on this page, in order ✅ ✅ ⇒ ⇒ ⇒
          and each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the
          page says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
        */}
        <StepStrip page="objective" language={language} />

      <ObjectiveDoor language={language} />

      <footer className="max-w-md border-t border-arena-border pt-6 text-sm text-slate-400">
        <RoomCopyText name="objectiveStrength" className="text-sm text-slate-400" />
      </footer>

      <Link href="/missions" className="text-sm text-arena-accent hover:underline">
        <RoomCopyText name="backToTheMissions" className="text-sm text-arena-accent" />
      </Link>
    </main>
  )
}
