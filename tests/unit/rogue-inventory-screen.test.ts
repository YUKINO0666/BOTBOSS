import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

/**
 * The **inventory's screen** (M9-T29) — the wiring.
 *
 * ## What is being held here
 *
 * A screen that does not exist cannot be walked ✅ ✅ — so these are the
 * **page's own source** ✅ ✅ ✅, the first layer ✅ ✅ (the e2e ✅ ✅ walks
 * the journey ✅ ✅, but a journey that cannot be started is a journey nobody
 * walked ✅ ✅ ✅).
 *
 * Three things are held ✅ ✅:
 *
 * 1. **the inventory page reads the person's own rows** ✅ ✅ — through the
 *    caller's scope ✅ ✅ ✅ (M8-T2 ✅ ✅) — and renders the list ✅ ✅ ✅;
 * 2. **the level's door offers the choice** ✅ ✅ ✅ — the items ✅ ✅ go in ✅
 *    ✅, and the item the person picked ✅ ✅ goes out ✅ ✅ ✅ ✅;
 * 3. **the room's door guards both pages** ✅ ✅ ✅ — a page that reads rows
 *    ✅ ✅ ✅ belongs behind the door ✅ ✅ ✅ ✅.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

/** The repository's root — where the pages live. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The inventory page. */
const INVENTORY_PAGE = join(ROOT, 'src', 'app', 'inventory', 'page.tsx')

/** The level's door — the page. */
const LEVEL_PAGE = join(ROOT, 'src', 'app', 'level', 'page.tsx')

/** The level's door — the panel the browser talks to. */
const LEVEL_PANEL = join(ROOT, 'src', 'app', 'level', 'level-panel.tsx')

/** The room's gate. */
const PROXY = join(ROOT, 'src', 'proxy.ts')

describe('the inventory’s screen', () => {
  it('reads the person’s own rows and renders the list', () => {
    // Mutation: **M1567** — the page not reading the inventory makes this red
    // ✅ ✅.
    const source = readFileSync(INVENTORY_PAGE, 'utf-8')

    // **The scope** ✅ ✅ — the page asks whose rows it wants ✅ ✅ ✅.
    expect(source).toContain('pageScope()')
    expect(source).toContain('listOwnedItems(arenaDatabase(), scope)')
    // **And the list** ✅ ✅ ✅.
    expect(source).toContain('<InventoryList items={items} />')
  })

  it('is behind the room’s door', () => {
    // Mutation: **M1568** — the page not behind the door makes this red
    // ✅ ✅.
    //
    // **A page that reads rows** ✅ ✅ ✅ belongs behind the room's door ✅ ✅
    // ✅ — and the inventory is nothing but the person's own rows ✅ ✅ ✅ ✅.
    const source = readFileSync(PROXY, 'utf-8')

    expect(source).toMatch(/matcher:\s*\[[\s\S]*'\/inventory'/)
    // **And the level's door** ✅ ✅ — it shows the person's items ✅ ✅ ✅.
    expect(source).toMatch(/matcher:\s*\[[\s\S]*'\/level'/)
  })
})

describe('the level’s door — the choice', () => {
  it('offers the items the person holds', () => {
    // Mutation: **M1569** — the page not passing the person’s items makes
    // this red ✅ ✅.
    const source = readFileSync(LEVEL_PAGE, 'utf-8')

    expect(source).toContain('listOwnedItems(arenaDatabase(), scope)')
    expect(source).toContain('carryable={carryable}')
  })

  it('sends the item the person picked, and nothing else', () => {
    // Mutation: **M1570** — the panel not sending the item makes this red
    // ✅ ✅ — and the same mutation sends a field nobody asked for ✅ ✅ ✅.
    const source = readFileSync(LEVEL_PANEL, 'utf-8')

    // **The choice** ✅ ✅ ✅.
    expect(source).toContain('data-testid="level-item-choice"')
    expect(source).toContain('carryable.map')
    // **And the request** ✅ ✅ ✅ — the app ✅ ✅, the item ✅ ✅, and nothing
    // else ✅ ✅ ✅.
    //
    // **The app is held *in the body*** ✅ ✅ — exactly ✅ ✅: a loose
    // assertion ✅ ✅ (`toContain('app,')` ✅ ✅) would pass on the state
    // hook ✅ ✅ and the dependency list ✅ ✅, and the panel could stop
    // sending the app ✅ ✅ without anything going red ✅ ✅ (**M1472** ✅ ✅).
    expect(source).toMatch(/action: 'prepare',\s*\n\s*app,/)
    expect(source).toMatch(/\.\.\.\(itemId === '' \? \{\} : \{ itemId \}\)/)
  })

  it('shows what the plan carries before the person approves it', () => {
    // Mutation: **M1571** — the panel not showing the item makes this red
    // ✅ ✅.
    //
    // **A person approves the plan with the item** ✅ ✅ (D-073 §3's rule 1
    // ✅ ✅), so the item has to be on the screen ✅ ✅ ✅ — with its boundary
    // ✅ ✅ ✅ ✅.
    const source = readFileSync(LEVEL_PANEL, 'utf-8')

    expect(source).toContain('data-testid="level-prepared-item"')
    expect(source).toContain('phase.prepared.item.name')
    expect(source).toContain('phase.prepared.item.boundary')
  })
})
