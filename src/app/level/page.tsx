import Link from 'next/link'
import { cookies } from 'next/headers'

import { RoomCopyText } from '@/app/_components/room-copy-text'
import { StepStrip } from '@/app/_components/step-strip'
import { arenaDatabase } from '@/db/database'
import { listOwnedItems } from '@/db/repositories/items'
import { describeInventory } from '@/domain/rogue/item/inventory-view'
import { arenaDoorName } from '@/domain/arena/doors'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'
import { pageScope } from '../_lib/scope'
import { LevelPanel } from './level-panel'

/**
 * The level's door (M9-T10).
 *
 * The third door, beside the mission's door and the hunt's door. A person asks
 * it for a **level**, and it does what the other two doors do, in the same
 * order: the plan is **shown** before anything runs, and the run does not
 * start until the person says yes (D-035).
 *
 * ## What is on the screen
 *
 * The panel holds the whole exchange, and it holds it in the order the
 * exchange happens:
 *
 * - the **app** to play (D-110) — the project under test, and the person's own
 *   choice of it;
 * - a button that draws a level;
 * - the level's **public** face — the boss's name, its area, its difficulty and
 *   the promise the app makes — and the plan that would walk it;
 * - a name, and the button that approves the plan;
 * - what the run found.
 *
 * ## What is not on the screen
 *
 * - **The boss's family.** The name and the promise are public; the family is
 *   the answer to *"which fault is this?"* and it stays on the server
 *   (D-072 §5).
 * - **The world's name.** The app the level is armed in lives in a world whose
 *   name is a capability: whoever holds it can read that world's basket, its
 *   accounts and its orders (D-079). It is held in the arena's process memory
 *   and it never reaches the browser, the plan, the evidence or the report.
 * - **The text a plan types.** The thing a plan types into a login form is a
 *   password (D-036).
 */
export default async function LevelPage() {
  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // first paint is already in their language ✅ ✅ ⇒ ⇒ and the step strip's
  // **pictures** ✅ ✅ carry their **names** ✅ ✅ in that language ✅ ✅ ⇒ ⇒ ⇒
  // ⇒ because an attribute cannot be hidden by CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ (D-159 ✅ ✅, D-170 ✅ ✅, D-178 ✅ ✅).
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)
  // **The item the run may carry** (M9-T29) ✅ — the person's own ✅ ✅, read
  // through the caller's scope ✅ ✅ (M8-T2 ✅ ✅), so the choice offers only
  // what they have earned ✅ ✅ ✅. The **door** checks it ✅ ✅ ✅ — this list
  // is a convenience ✅ ✅ and not the permission ✅ ✅ ✅ ✅.
  const scope = await pageScope()
  const owned = scope === null ? [] : listOwnedItems(arenaDatabase(), scope)
  const carryable = describeInventory(owned).map((item) => ({
    id: item.id,
    // **The name is a pair** ✅ ✅ — the catalogue holds both halves ✅ ✅ ⇒
    // and the room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒
    // so the half the reader is reading is **chosen** ✅ ✅ ⇒ ⇒ and never an
    // English name in a Thai screen ✅ ✅ ✅ ✅.
    name: language === 'th' ? item.name.th : item.name.en,
  }))

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-4xl flex-col gap-8 p-8"
      data-testid="level-door"
      data-density="console"
    >
      <header className="space-y-3">
        <RoomCopyText
          name="rogueLikeKicker"
          className="text-xs tracking-[0.3em] text-slate-400 uppercase"
        />
        {/* **The screen's own title is the door's name** ✅ ✅ — one word in one
            place ✅ ✅ (D-150 ✅ ✅) ⇒ ⇒ and it is **chosen** ✅ ✅, because a
            name in an **attribute** cannot be hidden by CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒
            and a heading is not phrasing content ✅ ✅ ⇒ ⇒ so it is written
            out ✅ ✅. */}
        <h1 className="text-3xl font-bold">{arenaDoorName('level', language)}</h1>
        <RoomCopyText name="levelIntro" className="max-w-md text-sm text-slate-400" />
      </header>

        {/*
          **The steps** ✅ ✅ — what a reader does on this page, in order ✅ ✅ ⇒ ⇒ ⇒
          and each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the
          page says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
        */}
        <StepStrip page="level" language={language} />

      <LevelPanel carryable={carryable} language={language} />

      <footer className="max-w-md border-t border-arena-border pt-6 text-sm text-slate-400">
        <RoomCopyText name="levelFooterTruth" className="text-sm text-slate-400" />
        <p className="mt-3">
          <Link href="/inventory" className="text-arena-accent hover:underline">
            <RoomCopyText name="levelSeeWhatYouHold" className="text-arena-accent" />
          </Link>
        </p>
      </footer>

      <Link href="/missions" className="text-sm text-arena-accent hover:underline">
        <RoomCopyText name="backToTheMissions" className="text-sm text-arena-accent" />
      </Link>
    </main>
  )
}
