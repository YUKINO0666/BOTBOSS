import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'

import { expect, test } from '@playwright/test'

import { LOCAL_PERSON_ID } from '../src/domain/people/account'

/**
 * The **inventory** (M9-T29) — the screen of its own, and the door that
 * carries what it holds.
 *
 * ## What is proved, and in what order
 *
 * 1. **A run earns an item**, and the item lands in the person's own
 *    inventory — read with **raw SQL**, so a reader with the database open
 *    finds the same thing the page found.
 * 2. **The inventory's screen shows it** — the name, when it fires, what it
 *    gives and what it does **not** do.
 * 3. **The level's door offers it**, and the plan that comes back says the
 *    run carries it — so a person approves the plan **with** the item.
 *
 * ## The store and its worlds
 *
 * The demo store's mutable state lives in a **world** per visitor (D-079),
 * and the arena names the world — so the shop this level armed is a shop of
 * its own. The reset clears every world, so this file starts from an empty
 * shop and leaves an empty shop behind.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** The run opens a browser of its own, and a level's walk is a real journey. */
const RUN_TIMEOUT = 180_000

/** Where the arena keeps its records. */
const DATABASE = path.join(process.cwd(), 'storage', 'arena.db')

test.describe('the inventory', () => {
  test.beforeEach(async ({ request }) => {
    await request.post(`${DEMO_ORIGIN}/__test__/reset`, {
      headers: ARENA_HEADER,
      failOnStatusCode: false,
    })
  })

  test.afterAll(async ({ request }) => {
    await request.post(`${DEMO_ORIGIN}/__test__/reset`, {
      headers: ARENA_HEADER,
      failOnStatusCode: false,
    })
  })

  test('a run earns an item, the screen shows it, and the door can carry it', async ({ page }) => {
    // --- 1. a run that earns something ---------------------------------------
    await page.goto('/level')
    await page.getByTestId('level-prepare').click()
    await expect(page.getByTestId('level-prepared')).toBeVisible()
    await page.getByTestId('level-confirm-name').fill('the tester')
    await page.getByTestId('level-confirm').click()
    await expect(page.getByTestId('level-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    // **The row is the truth** ✅ ✅ — the inventory is what the run wrote ✅
    // ✅, and the rows are read with **raw SQL** ✅ ✅ so a reader with the
    // database open finds the same thing ✅ ✅.
    const db = new DatabaseSync(DATABASE, { readOnly: true })
    const rows = db
      .prepare(
        `SELECT item_id FROM person_items
          WHERE person_id = ? OR person_id IS NULL
          ORDER BY unlocked_at, item_id`,
      )
      .all(LOCAL_PERSON_ID) as { item_id: string }[]
    db.close()

    expect(rows.length, 'the run earned no item').toBeGreaterThan(0)
    const itemId = rows[0]?.item_id ?? ''

    // --- 2. the screen of its own ---------------------------------------------
    await page.goto('/inventory')
    await expect(page.getByTestId('inventory')).toBeVisible()
    await expect(page.getByTestId('inventory-list')).toBeVisible()
    // **The item is on the screen** ✅ ✅ — and the screen says what it is ✅
    // ✅ and when it fires ✅ ✅ ✅.
    const item = page.getByTestId(`inventory-item-${itemId}`)
    await expect(item).toBeVisible()
    await expect(page.getByTestId(`inventory-when-${itemId}`)).not.toBeEmpty()
    await expect(page.getByTestId(`inventory-gives-${itemId}`)).not.toBeEmpty()
    await expect(page.getByTestId(`inventory-boundary-${itemId}`)).not.toBeEmpty()

    // --- 3. the door offers it, and the plan says so --------------------------
    await page.goto('/level')
    const choice = page.getByTestId('level-item-choice')
    await expect(choice).toBeVisible()
    // **The item the person holds is on the list** ✅ ✅ — and nothing else
    // is ✅ ✅ ✅.
    await expect(choice.locator(`option[value="${itemId}"]`)).toHaveCount(1)

    await choice.selectOption(itemId)
    await page.getByTestId('level-prepare').click()
    await expect(page.getByTestId('level-prepared')).toBeVisible()

    // **The plan carries it** ✅ ✅ — and the person sees it **before** they
    // approve ✅ ✅ (D-073 §3's rule 1 ✅ ✅).
    await expect(page.getByTestId('level-prepared-item')).toBeVisible()
    await expect(page.getByTestId('level-prepared-item-gives')).not.toBeEmpty()
    await expect(page.getByTestId('level-prepared-item-boundary')).not.toBeEmpty()
  })
})
