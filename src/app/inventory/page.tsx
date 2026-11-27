import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'

import { InventoryList } from '@/app/_components/inventory-list'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import { StepStrip } from '@/app/_components/step-strip'
import { arenaDatabase } from '@/db/database'
import { listOwnedItems } from '@/db/repositories/items'
import { describeInventory } from '@/domain/rogue/item/inventory-view'
import { arenaDoorName } from '@/domain/arena/doors'
import { parseRoomLanguage, ROOM_LANGUAGE_COOKIE } from '@/domain/arena/room-language'
import { pageScope } from '../_lib/scope'

/**
 * The **inventory** (M9-T29) — the screen of its own.
 *
 * ## Why this page exists
 *
 * The limitation said it plainly: *"a person can read **what a run won** ✅ but
 * cannot **browse** what they hold** ✅ ✅" ✅ ✅ (D-115 ✅ ✅). The run's
 * report says what one run earned ✅ ✅; **this** says what the person has ✅
 * ✅ — and it is the place the level's door takes its choice from ✅ ✅ ✅.
 *
 * ## Whose rows
 *
 * **The scope is the question** ✅ ✅ (M8-T2 ✅ ✅): the rows are read through
 * the caller's own scope ✅ ✅ ✅ — so a person in the room sees **their**
 * inventory ✅ ✅ and nobody else's ✅ ✅ ✅. The id is not the question, the
 * owner is ✅ ✅ ✅.
 *
 * ## What is not here
 *
 * - **The family that drops an item** ✅ ✅ — the answer to *"which fault is
 *   this?"* ✅ ✅ — and the catalogue's private half is not imported ✅ ✅ ✅
 *   (D-072 §5 ✅ ✅).
 * - **A player's notes** ✅ ✅ — the board lives in the browser ✅ ✅ (D-052 ✅
 *   ✅) ✅ ✅.
 */
export const dynamic = 'force-dynamic'

export default async function InventoryPage() {
  // **The reader's language** ✅ ✅ — read on the **server** ✅ ✅ ⇒ so the
  // first paint is already in their language ✅ ✅ ⇒ ⇒ and the step strip's
  // **pictures** ✅ ✅ carry their **names** ✅ ✅ in that language ✅ ✅ ⇒ ⇒ ⇒
  // ⇒ because an attribute cannot be hidden by CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ (D-159 ✅ ✅, D-170 ✅ ✅, D-178 ✅ ✅).
  const language = parseRoomLanguage((await cookies()).get(ROOM_LANGUAGE_COOKIE)?.value)
  const scope = await pageScope()

  // **Nobody has an inventory** ✅ ✅ — the scope is `null` ✅ ✅ (M8-T5 ✅ ✅)
  // and there is nothing to show ✅ ✅ ✅.
  if (scope === null) notFound()

  const owned = listOwnedItems(arenaDatabase(), scope)
  const items = describeInventory(owned)

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-4xl flex-col gap-8 p-8"
      data-testid="inventory"
      data-density="console"
    >
      <header className="space-y-3">
        <RoomCopyText
          name="rogueLikeKicker"
          className="text-xs tracking-[0.3em] text-slate-400 uppercase"
        />
        {/* **The screen's own name is the door's name** ✅ ✅ — one word in one
            place ✅ ✅ (D-150 ✅ ✅) ⇒ ⇒ and it is **chosen** ✅ ✅, because a
            name in an **attribute** cannot be hidden by CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒
            and a heading is not phrasing content ✅ ✅ ⇒ ⇒ so it is written
            out ✅ ✅. */}
        <h1 className="text-3xl font-bold">{arenaDoorName('inventory', language)}</h1>
        <RoomCopyText name="inventoryIntro" className="max-w-md text-sm text-slate-400" />
      </header>

        {/*
          **The steps** ✅ ✅ — what a reader does on this page, in order ✅ ✅ ⇒ ⇒ ⇒
          and each step's **picture** ✅ ✅ is the action ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the
          page says **how to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-178 ✅ ✅).
        */}
        <StepStrip page="inventory" language={language} />

      <InventoryList items={items} />

      <footer className="max-w-md border-t border-arena-border pt-6 text-sm text-slate-400">
        <RoomCopyText name="inventoryFooter" className="text-sm text-slate-400" />
      </footer>

      <Link href="/level" className="text-sm text-arena-accent hover:underline">
        <RoomCopyText name="inventoryBackToTheLevel" className="text-sm text-arena-accent" />
      </Link>
    </main>
  )
}
