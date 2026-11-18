import Link from 'next/link'
import { notFound } from 'next/navigation'

import { InventoryList } from '@/app/_components/inventory-list'
import { arenaDatabase } from '@/db/database'
import { listOwnedItems } from '@/db/repositories/items'
import { describeInventory } from '@/domain/rogue/item/inventory-view'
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
        <p className="text-xs tracking-[0.3em] text-arena-accent uppercase">The roguelike</p>
        <h1 className="text-3xl font-bold">Your inventory</h1>
        <p className="max-w-md text-sm text-slate-400">
          What your runs have earned you. One of them may be carried into the next level — and the
          level&rsquo;s door shows you what it does before you approve the plan.
        </p>
      </header>

      <InventoryList items={items} />

      <footer className="max-w-md border-t border-arena-border pt-6 text-sm text-slate-400">
        <p>
          An item is earned by a run that filed a finding. It changes how the plan&rsquo;s own
          actions are paid for — and nothing else, so the permitted set of actions does not widen.
        </p>
      </footer>

      <Link href="/level" className="text-sm text-arena-accent hover:underline">
        ← Back to the level&rsquo;s door
      </Link>
    </main>
  )
}
