import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'

import { expect, test } from '@playwright/test'

/**
 * The **level's door, and the app the person names** — the **desk** (M9-T23).
 *
 * The acceptance criterion, in one sentence: **a person picks the desk, a
 * level of the desk is drawn, its plan is shown, they confirm it, and the run
 * finds the boss — in a desk, not in a shop.**
 *
 * This file is deliberately **end to end**: the real arena, the real route, the
 * real browser, the real demo store, and the real database on disk. It is the
 * only place where the **choice** is proved — that the app the person named in
 * the room is the app that gets armed, walked and judged.
 *
 * ## What it adds to `level-door.spec.ts`
 *
 * That file proves the door for the **shop**; this one proves the door for the
 * **third app**, and with it the three things that are new:
 *
 * 1. **the person names the app** — the room's choice reaches the door;
 * 2. **the door arms the app the level is a level of** — the world's own app
 *    is the desk's, and the run walks the desk's pages;
 * 3. **the level's own row says so** — `app` is `booking`, read with raw
 *    SQL, so a reader with the database open finds the same thing the page
 *    found.
 *
 * ## The store
 *
 * The demo store's mutable state lives in a **world** per visitor (D-079) and
 * the world's **app** decides which pages answer (D-094) — so the desk's
 * pages answer in the desk's world and 404 in anybody else's. The store on
 * 3101 hosts the desk; the reset clears every world, so this file starts from
 * an empty world and leaves an empty world behind.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** The run opens a browser of its own, and a level's walk is a real journey. */
const RUN_TIMEOUT = 180_000

/** Where the arena keeps its records. */
const DATABASE = path.join(process.cwd(), 'storage', 'arena.db')

/** What the store says about its worlds. */
type Worlds = {
  ok: boolean
  worlds: {
    id: string
    app: string
    armedFaults: string[]
    cart: { productId: string }[]
    orders: { id: string }[]
  }[]
}

test.describe("the level's door — the desk", () => {
  test.beforeEach(async ({ request }) => {
    // Start from an empty world: the store on 3101 is shared, and a basket
    // somebody else left would change what the level's own check reads.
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

  test('the room offers the apps that can be played, and the person picks one', async ({ page }) => {
    await page.goto('/level')

    await expect(page.getByTestId('level-door')).toBeVisible()
    await expect(page.getByTestId('level-idle')).toBeVisible()

    // **The choice** (D-110): the shop and the board — the two apps that have
    // walks today. An app with no walks is **not** offered: the door would
    // refuse it, in its own words, and a button that always refuses is a
    // button that lies.
    await expect(page.getByTestId('level-app-shop')).toBeVisible()
    await expect(page.getByTestId('level-app-task-board')).toBeVisible()
    await expect(page.getByTestId('level-app-booking')).toBeVisible()
    await expect(page.getByTestId('level-app-ledger')).toHaveCount(0)
    await expect(page.getByTestId('level-app-helpdesk')).toHaveCount(0)

    // **And the app's own name**, in the room's two languages.
    await expect(page.getByTestId('level-app-booking')).toContainText('Booking desk')
    await expect(page.getByTestId('level-app-booking')).toContainText('ระบบจอง')
  })

  test('a desk level is drawn, armed in a desk, and the run finds the boss', async ({
    page,
    request,
  }) => {
    await page.goto('/level')

    // **The person names the app** — the choice the room offers.
    await page.getByTestId('level-app-booking').click()
    await page.getByTestId('level-prepare').click()

    // The level is on the screen: the boss's **public** face, and the plan
    // that would walk it.
    await expect(page.getByTestId('level-brief')).toBeVisible()
    // **The code is the desk's own series** — `BK-01`, a name that says
    // nothing without the private catalogue ✅ (D-105) — and **not** the
    // shop's: the boss's code is the app's own, like the app's area is.
    await expect(page.getByTestId('level-brief-code')).toContainText('BK-')
    await expect(page.getByTestId('level-plan')).toBeVisible()
    await expect(page.getByTestId('level-plan-steps')).toContainText('navigate')
    await expect(page.getByTestId('level-plan-checks').locator('li')).not.toHaveCount(0)

    // **Nothing has run.**
    await expect(page.getByTestId('level-running')).toHaveCount(0)
    await expect(page.getByTestId('level-done')).toHaveCount(0)

    // **The world the level was armed in is a desk's world** (D-094) — and
    // it carries the level's own fault, one fault, armed. Checked against the
    // store itself, not against the screen.
    const armed0 = (await (
      await request.get(`${DEMO_ORIGIN}/__test__/worlds`, { headers: ARENA_HEADER })
    ).json()) as Worlds
    const desk = armed0.worlds.find((world) => world.app === 'booking')
    expect(desk, 'no desk was armed').toBeDefined()
    expect(desk?.armedFaults).toHaveLength(1)

    // **The code on the screen is not the family's id** (D-072 §5): the family
    // is the answer to *"which fault is this?"* and it stays on the server.
    // The code is read now, and compared with the family **after** the run,
    // when the rows are there to be read with raw SQL.
    const shownCode = (await page.getByTestId('level-brief-code').textContent()) ?? ''

    // The confirmation carries a name: a confirmation with nobody on it is not
    // one.
    await page.getByTestId('level-confirm-name').fill('the tester')
    await page.getByTestId('level-confirm').click()

    // The run happens — a real browser, against the real desk this level
    // armed.
    await expect(page.getByTestId('level-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    // **The run found the boss.** The check the plan expected to fail failed,
    // and the finding is one a person may read: a rule is a confirmed failure
    // and a value is a suspected defect (D-041), and the arena says which.
    await expect(page.getByTestId('level-checks')).toContainText('fail')
    await expect(page.getByTestId('level-summary')).toContainText('checks failed')
    await expect(page.getByTestId('level-classification')).toHaveText(
      /confirmed_failure|suspected_defect/,
    )

    // **The records say which level it played, and of which app** — read with
    // raw SQL: a reader with the database open finds the same thing the page
    // found.
    const db = new DatabaseSync(DATABASE)
    try {
      const runs = db
        .prepare(
          `SELECT id, level_id, confirmed_by, status
             FROM test_runs
            WHERE level_id IS NOT NULL
            ORDER BY started_at DESC`,
        )
        .all() as {
        id: string
        level_id: string
        confirmed_by: string | null
        status: string
      }[]

      expect(runs.length, 'the run was not written down against its level').toBeGreaterThan(0)
      const run = runs[0]
      expect(run?.level_id).toMatch(/^level:/)
      expect(run?.confirmed_by).toBe('the tester')

      const level = db
        .prepare(`SELECT id, seed, app, author FROM levels WHERE id = ?`)
        .get(run?.level_id ?? '') as
        | { id: string; seed: string; app: string; author: string }
        | undefined
      expect(level?.id).toBe(run?.level_id)
      // **The app the person named** — and not the shop's, whatever the boss
      // is.
      expect(level?.app).toBe('booking')

      // The boss is in its **own** row (D-072 §5).
      const boss = db
        .prepare(`SELECT level_id, family_id FROM level_bosses WHERE level_id = ?`)
        .get(run?.level_id ?? '') as { level_id: string; family_id: string } | undefined
      expect(boss?.level_id).toBe(run?.level_id)
      expect(boss?.family_id.length).toBeGreaterThan(0)
      // **And the family never reached the screen** — the code the person was
      // shown is a code, and not the family it hides.
      expect(shownCode).not.toContain(boss?.family_id ?? 'the-family')

      // **And the run really walked the desk.** The action log is the run's
      // own record of what the browser did — read from the disk, and not from
      // the screen: a screen could be showing a picture of a run.
      const runDir = path.join(process.cwd(), 'storage', 'runs', run?.id ?? '')
      const plan = JSON.parse(fs.readFileSync(path.join(runDir, 'plan.json'), 'utf8')) as {
        steps: unknown[]
      }
      const actions = fs
        .readFileSync(path.join(runDir, 'actions.jsonl'), 'utf8')
        .split('\n')
        .filter((line) => line.trim() !== '')
        .map(
          (line) =>
            JSON.parse(line) as {
              action?: { type?: string; url?: string }
              outcome?: { status?: string }
            },
        )

      expect(
        actions.length,
        'the run did not take every step the plan said',
      ).toBeGreaterThanOrEqual(plan.steps.length)
      expect(
        actions.every((action) => typeof action.outcome?.status === 'string'),
        'an action of the run has no outcome',
      ).toBe(true)

      // **The desk's own pages** — and not the shop's. Which page a desk's
      // walk opens depends on the boss it was sent to — the day's schedule,
      // the services, or **one service's** own page — so the assertion names
      // the desk's **pages** and not one of them: a trace that waited for a
      // **schedule** would pass on the day's boss and fail on the slot's.
      const urls = actions
        .map((action) => String(action.action?.url ?? ''))
        .filter((url) => url.startsWith(DEMO_ORIGIN))
      expect(urls.length, 'the run never went to the desk').toBeGreaterThan(0)
      expect(
        urls.some((url) => /\/schedule|\/services|\/service\//.test(url)),
        'the run never opened the desk',
      ).toBe(true)
      expect(
        urls.some((url) => url.includes('/cart')),
        'the run walked the shop, not the desk',
      ).toBe(false)
    } finally {
      db.close()
    }
  })
})
