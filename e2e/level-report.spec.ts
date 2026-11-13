import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'

import { expect, test, type APIRequestContext } from '@playwright/test'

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
    } finally {
      db.close()
    }
  })
})
