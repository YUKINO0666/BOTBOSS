import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'

import { expect, test, type APIRequestContext } from '@playwright/test'

import { LOCAL_PERSON_ID } from '../src/domain/people/account'
import { publicItem } from '../src/domain/rogue/item/public-item'

/**
 * The **level's report** (M9-T12).
 *
 * The plan's own acceptance criterion is one sentence: *"a reader with the
 * database open finds the same thing the page found."* This file is that
 * sentence, end to end: a real level is drawn, a real browser walks the shop
 * it armed, and the report is read **twice** — once on the page, and once
 * with raw SQL against the database on disk.
 *
 * ## What is compared, and why it is compared
 *
 * - **The seed** — the level the run played is a **row**, and the report reads
 *   that row rather than redrawing the level from its seed (D-072 §7 rule 4).
 *   A report that redrew the level could be about a level that never ran.
 * - **The boss's code** — the public face of the boss (D-072 §5).
 * - **The author** — the `levelMode` label, which is on the page and in the
 *   report's own output (rule 8: a label that can lie is worse than no label).
 * - **The item the run earned** — the inventory's row says which run unlocked
 *   it (M9-T27), and the report says what the run won. Both ways: a row
 *   without a panel is a win the reader cannot see, and a panel without a row
 *   is a reward the run did not win.
 *
 * ## And what is **not** on the page
 *
 * The **family** the boss belongs to is the answer to *"which fault is this?"*,
 * and it stays on the server. The page is read here with its whole body, and
 * the family id is looked for in it — a report that handed the player the
 * answer would have made the level pointless.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** The run opens a browser of its own; a level's walk is a real journey. */
const RUN_TIMEOUT = 180_000

/** Where the arena keeps its records. */
const DATABASE = path.join(process.cwd(), 'storage', 'arena.db')

/** Reset the shop, so a level starts from the state it promises. */
async function resetTheStore(request: APIRequestContext) {
  await request.post(`${DEMO_ORIGIN}/__test__/reset`, {
    headers: ARENA_HEADER,
    failOnStatusCode: false,
  })
}

test.describe("the level's report", () => {
  test.beforeEach(async ({ request }) => {
    await resetTheStore(request)
  })

  test.afterAll(async ({ request }) => {
    await resetTheStore(request)
  })

  test('carries the level, and the rows say the same thing the page does', async ({
    page,
  }) => {
    // --- the level is drawn and played ------------------------------------
    await page.goto('/level')
    await page.getByTestId('level-prepare').click()
    await expect(page.getByTestId('level-prepared')).toBeVisible()

    await page.getByTestId('level-confirm-name').fill('the tester')
    await page.getByTestId('level-confirm').click()
    await expect(page.getByTestId('level-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    // The report is one click away — a person does not have to know the run's
    // id to reach it.
    await page.getByTestId('level-report-link').click()
    await expect(page.getByTestId('report')).toBeVisible()
    await expect(page).toHaveURL(/\/runs\/run-/)
    const runId = page.url().split('/').pop() ?? ''

    // --- the page ----------------------------------------------------------
    //
    // The level's own panel: who wrote it, what it is, and the boss's public
    // face — its code, its name and the promise the shop makes.
    await expect(page.getByTestId('report-level')).toBeVisible()
    await expect(page.getByTestId('report-level-mode-sentence')).not.toBeEmpty()
    await expect(page.getByTestId('report-level-seed')).not.toBeEmpty()
    await expect(page.getByTestId('report-level-app')).toHaveText('shop')
    await expect(page.getByTestId('report-level-boss-code')).toContainText('BOSS-')
    await expect(page.getByTestId('report-level-boss-title')).not.toBeEmpty()
    await expect(page.getByTestId('report-level-boss-title-th')).not.toBeEmpty()
    await expect(page.getByTestId('report-level-boss-guarantee')).not.toBeEmpty()
    await expect(page.getByTestId('report-level-boss-guarantee-th')).not.toBeEmpty()

    // The `levelMode` label is on the page — beside the plan's own label.
    const label = await page.getByTestId('report-level-mode').textContent()
    expect(label?.trim()).toMatch(/procedural|llm/)

    // And the objective is the level's own sentence, not a mission's.
    await expect(page.getByTestId('report-objective')).not.toBeEmpty()

    // --- the rows ----------------------------------------------------------
    const db = new DatabaseSync(DATABASE)
    try {
      const run = db
        .prepare(`SELECT id, mission_id, level_id FROM test_runs WHERE id = ?`)
        .get(runId) as { id: string; mission_id: string | null; level_id: string } | undefined
      expect(run?.id).toBe(runId)
      // A level is not a mission: the run's row names the level.
      expect(run?.mission_id).toBeNull()
      expect(run?.level_id).toMatch(/^level:/)

      const level = db
        .prepare(`SELECT id, seed, app, author, brief FROM levels WHERE id = ?`)
        .get(run?.level_id ?? '') as
        | { id: string; seed: string; app: string; author: string; brief: string }
        | undefined

      // **The page and the row say the same thing.** Seed by seed, code by
      // code, label by label.
      expect(await page.getByTestId('report-level-seed').textContent()).toBe(level?.seed)
      expect(await page.getByTestId('report-level-app').textContent()).toBe(level?.app)
      expect(label?.trim()).toBe(level?.author)

      const brief = JSON.parse(level?.brief ?? '{}') as { code?: string; titleEn?: string }
      expect(await page.getByTestId('report-level-boss-code').textContent()).toContain(
        brief.code ?? 'BOSS-',
      )
      expect(await page.getByTestId('report-level-boss-title').textContent()).toBe(
        brief.titleEn ?? '',
      )

      // **And the family is not on the page.** It is in the database — it is
      // the server's own answer to "which fault is this?" — and the page does
      // not carry it anywhere (D-072 §5).
      const boss = db
        .prepare(`SELECT family_id FROM level_bosses WHERE level_id = ?`)
        .get(run?.level_id ?? '') as { family_id: string } | undefined
      expect(boss?.family_id.length).toBeGreaterThan(0)
      expect(await page.content()).not.toContain(boss?.family_id ?? 'nothing-at-all')

      // --- the item the run earned --------------------------------------------
      //
      // **The page and the rows must say the same thing** (M9-T27) — and here
      // the rows are the truth, because the inventory is what the run wrote:
      // `person_items.unlocked_by_run_id` says **which run** unlocked the item.
      //
      // **Both ways**, and that is the point:
      //
      // - a row means the panel is drawn — a win the reader cannot see would
      //   be a win the report does not report;
      // - no row means the panel is not drawn — a panel without a row would be
      //   a reward the run did not win, and the report would be claiming
      //   something the records do not support.
      //
      // **A run may well have earned nothing**: the boss's family may drop no
      // item, and the walk may have found nothing it could file. So the
      // assertion follows the rows rather than assuming an outcome.
      //
      // **And the rows are the local operator's** ✅ — the same scope the
      // arena's own read uses ✅ (M8-T2 ✅): the machine is the perimeter
      // (D-025 ✅), so the operator sees its own rows ✅ and the rows that
      // belong to nobody ✅ — and **nobody else's** ✅ ✅. A query without that
      // would read a stranger's inventory ✅ and then ask for a report the
      // operator may not see ✅.
      const earned = db
        .prepare(
          `SELECT item_id FROM person_items
            WHERE unlocked_by_run_id = ? AND (person_id = ? OR person_id IS NULL)`,
        )
        .get(runId, LOCAL_PERSON_ID) as { item_id: string } | undefined

      if (earned === undefined) {
        await expect(page.getByTestId('report-earned-item')).toHaveCount(0)
      } else {
        await expect(page.getByTestId('report-earned-item')).toBeVisible()
        // The item's **name** is the catalogue's — the public face, which a
        // client may hold — and the sentence says the run earned it and that
        // it waits for a later run (it cannot have carried what it earned).
        const name = publicItem(earned.item_id)?.nameEn ?? earned.item_id
        const sentence = page.getByTestId('report-earned-item-sentence')
        await expect(sentence).toContainText(name)
        await expect(sentence).toContainText('earned')
        await expect(sentence).toContainText('later run')
      }

      // --- and the run the inventory names ---------------------------------------
      //
      // The row names **the run that unlocked the item** ✅, so **that** run's
      // report is the one that shows it ✅ — and that is the **earned** half of
      // the journey ✅ ✅.
      //
      // **The run just played may not be that run** ✅, and it is not the
      // browser's to make it so ✅: the level's door draws a **new** level every
      // time ✅ (D-103 ✅ — a `prepare` names no level ✅), the family the boss
      // hides may drop **no item** ✅, and the **first unlock stands** ✅ — so a
      // later run that beats the same boss earns **nothing new** ✅ ✅.
      //
      // So the row is read, and **the page of the run it names** is opened ✅ —
      // which is the one that must carry the panel ✅.
      //
      // **The local operator's rows again** ✅ — the same scope ✅ — so the run
      // opened here is one the operator may read ✅ ✅.
      const first = db
        .prepare(
          `SELECT item_id, unlocked_by_run_id FROM person_items
            WHERE person_id = ? OR person_id IS NULL
            ORDER BY unlocked_at, item_id LIMIT 1`,
        )
        .get(LOCAL_PERSON_ID) as { item_id: string; unlocked_by_run_id: string | null } | undefined

      if (first !== undefined && first.unlocked_by_run_id !== null) {
        await page.goto(`/runs/${first.unlocked_by_run_id}`)
        await expect(page.getByTestId('report')).toBeVisible()
        const name = publicItem(first.item_id)?.nameEn ?? first.item_id
        await expect(page.getByTestId('report-earned-item')).toBeVisible()
        await expect(page.getByTestId('report-earned-item-sentence')).toContainText(name)
      }
    } finally {
      db.close()
    }
  })
})
