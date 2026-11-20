import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'

import { expect, test } from '@playwright/test'

/**
 * The **level's door** (M9-T10) — the third door, beside the mission's door and
 * the hunt's door.
 *
 * The acceptance criterion, in one sentence: **a level is created, its plan is
 * shown, a person confirms it, and the run finds the boss.**
 *
 * This file is deliberately **end to end**: the real arena, the real route, the
 * real browser, the real demo store, and the real database on disk. A unit
 * test can prove that the seam refuses a bad confirmation; only this can prove
 * that a person can walk into a door, read a level and a plan, say yes, and
 * watch a shop get tested.
 *
 * ## What is proved, and in what order
 *
 * 1. **The level is created, and it is a level.** A boss's **public** face is
 *    on the screen — its code, its area, its difficulty and the promise the
 *    shop makes — and the family it belongs to is **not**, because that is the
 *    answer to *"which fault is this?"* (D-072 §5).
 * 2. **The plan is shown before it is run.** Every step and every check the
 *    plan expects is on the page, and the shop is still empty — checked
 *    against the store itself, not against the screen.
 * 3. **A person confirms it, and the run happens.** A real browser opens and
 *    walks the shop this level armed, and the run finds the boss: the check
 *    the plan expected to fail **did** fail.
 * 4. **The records say which level it played.** The run's row names the level
 *    and not the boss, and the level's own row is there beside it — read with
 *    raw SQL, so a reader with the database open finds the same thing the
 *    page found.
 *
 * ## The store and its worlds
 *
 * The demo store's mutable state lives in a **world** per visitor (D-079), and
 * the **arena names the world** — so the shop this level armed is a shop of
 * its own, and nobody else's run can be seen from it. The reset clears every
 * world, so this file starts from an empty shop and leaves an empty shop
 * behind.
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

test.describe("the level's door", () => {
  test.beforeEach(async ({ request }) => {
    // Start from an empty shop: the store on 3101 is shared, and a basket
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

  test('draws a level, shows its plan, and runs nothing until a person says so', async ({
    page,
    request,
  }) => {
    await page.goto('/level')

    // The door is here, and it is waiting.
    await expect(page.getByTestId('level-door')).toBeVisible()
    await expect(page.getByTestId('level-idle')).toBeVisible()

    await page.getByTestId('level-prepare').click()

    // The level is on the screen: the boss's **public** face — a code that
    // says nothing, an area, a difficulty, and the promise the shop makes.
    await expect(page.getByTestId('level-brief')).toBeVisible()
    await expect(page.getByTestId('level-brief-code')).toContainText('BOSS-')
    await expect(page.getByTestId('level-brief-title')).not.toBeEmpty()
    await expect(page.getByTestId('level-brief-title-th')).not.toBeEmpty()

    // The plan is shown in full — every step, and every check it expects.
    await expect(page.getByTestId('level-plan')).toBeVisible()
    await expect(page.getByTestId('level-plan-steps')).toContainText('navigate')
    await expect(page.getByTestId('level-plan-checks').locator('li')).not.toHaveCount(0)

    // And where it came from (rule 8): a level drawn by the grammar's own
    // draw gives a plan no model had a hand in.
    await expect(page.getByTestId('level-plan')).toContainText('scripted')

    // **Nothing has run.** The run's own panels are not on the screen.
    await expect(page.getByTestId('level-running')).toHaveCount(0)
    await expect(page.getByTestId('level-done')).toHaveCount(0)

    // And the shop says so — checked against the store, not the screen: the
    // screen could be showing a picture of a shop.
    const worlds = (await (
      await request.get(`${DEMO_ORIGIN}/__test__/worlds`, { headers: ARENA_HEADER })
    ).json()) as Worlds
    for (const world of worlds.worlds) {
      expect(world.cart, `a world had something in its basket`).toHaveLength(0)
      expect(world.orders, `a world had an order in it`).toHaveLength(0)
    }

    // The world the level was armed in carries **the level's own fault** —
    // one fault, and it is armed.
    const armed = worlds.worlds.find((world) => world.armedFaults.length > 0)
    expect(armed, 'no world was armed').toBeDefined()
    expect(armed?.armedFaults).toHaveLength(1)
  })

  test('a person confirms the plan, and the run finds the boss', async ({ page, request }) => {
    await page.goto('/level')

    await page.getByTestId('level-prepare').click()
    await expect(page.getByTestId('level-prepared')).toBeVisible()

    // **The worlds the store holds once the level has armed its own** ✅ ✅ —
    // the count the run is measured against ✅ ✅.
    const worldsAfterPrepare = (
      (await (
        await request.get(`${DEMO_ORIGIN}/__test__/worlds`, { headers: ARENA_HEADER })
      ).json()) as Worlds
    ).worlds.length

    // The confirmation carries a name: a confirmation with nobody on it is
    // not one.
    await page.getByTestId('level-confirm-name').fill('the tester')
    await page.getByTestId('level-confirm').click()

    // The run happens — a real browser, against the real shop this level
    // armed.
    await expect(page.getByTestId('level-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    // **The run found the boss.** The check the plan expected to fail
    // failed, and the finding is one a person may read: a rule is a
    // confirmed failure and a value is a suspected defect (D-041), and the
    // arena says which it is.
    await expect(page.getByTestId('level-checks')).toContainText('fail')
    await expect(page.getByTestId('level-summary')).toContainText('checks failed')
    await expect(page.getByTestId('level-classification')).toHaveText(
      /confirmed_failure|suspected_defect/,
    )

    // **The shop really changed: the run walked the shop the level armed.**
    //
    // The shop's own hook shows the **baskets and the orders** — and
    // deliberately **not** the accounts, because an account is a credential
    // and a credential does not travel to a reader. So the trace cannot be
    // *"the basket is not empty"*: the boss is drawn from a closed
    // catalogue, and a boss about a sign-in leaves an **account** behind,
    // not a basket. A test that waited for a basket would pass on a
    // shopping boss and fail on a sign-in boss — the very defect the
    // product is judged for, written into the test.
    //
    // So the trace is read in the two ways that hold for **every** boss:
    //
    // - the shop holds **no world the run made**: the level armed one, and
    //   a run that had lost the world's name would have walked a shop of its
    //   own, and the shop would be holding one more (D-079);
    // - and the run's own **action log** holds every step the plan said,
    //   each with what the browser answered — read from the disk, not from
    //   the screen.
    //
    // **The count is compared with the count the level left** ✅ ✅ — the
    // store is **one** store ✅ ✅ (every spec in this suite walks the same
    // one ✅ ✅), so a hunt's world ✅ ✅ or an earlier level's world ✅ ✅ is
    // still in it ✅ ✅, and a **fixed** number would be a check that fails
    // for a reason that has nothing to do with the level ✅ ✅ ✅. **What the
    // level adds** ✅ ✅ and **what the run adds** ✅ ✅ are the two facts
    // this is about ✅ ✅.
    const worlds = (await (
      await request.get(`${DEMO_ORIGIN}/__test__/worlds`, { headers: ARENA_HEADER })
    ).json()) as Worlds
    expect(
      worlds.worlds.length - worldsAfterPrepare,
      'the run walked a shop of its own',
    ).toBe(0)
    const armed = worlds.worlds.find((world) => world.armedFaults.length > 0)
    expect(armed, 'the world the level armed is not there').toBeDefined()
    expect(armed?.armedFaults).toHaveLength(1)

    // **The records say which level it played** — and not the boss. Read with
    // raw SQL: a reader with the database open finds the same thing the page
    // found.
    const db = new DatabaseSync(DATABASE)
    try {
      const runs = db
        .prepare(
          `SELECT id, mission_id, level_id, agent_role, confirmed_by, status
             FROM test_runs
            WHERE level_id IS NOT NULL
            ORDER BY started_at DESC`,
        )
        .all() as {
        id: string
        mission_id: string | null
        level_id: string
        agent_role: string | null
        confirmed_by: string | null
        status: string
      }[]

      expect(runs.length, 'the run was not written down against its level').toBeGreaterThan(0)
      const run = runs[0]
      expect(run?.level_id).toMatch(/^level:/)
      // A level is not a mission: the run's row names the **level**, and the
      // catalogue's mission column stays empty.
      expect(run?.mission_id).toBeNull()
      expect(run?.confirmed_by).toBe('the tester')

      const level = db
        .prepare(`SELECT id, person_id, seed, app, author FROM levels WHERE id = ?`)
        .get(run?.level_id ?? '') as
        | { id: string; person_id: string | null; seed: string; app: string; author: string }
        | undefined
      expect(level?.id).toBe(run?.level_id)
      expect(level?.seed.length).toBeGreaterThan(0)
      expect(level?.app).toBe('shop')

      // The boss is in its **own** row (D-072 §5) — the public table has no
      // column that could hold the family id.
      const boss = db
        .prepare(`SELECT level_id, family_id FROM level_bosses WHERE level_id = ?`)
        .get(run?.level_id ?? '') as { level_id: string; family_id: string } | undefined
      expect(boss?.level_id).toBe(run?.level_id)
      expect(boss?.family_id.length).toBeGreaterThan(0)

      // **And the run really walked the shop.** The action log is the run's
      // own record of what the browser did — one line per action, each with
      // the answer the shop gave. It is read from the disk, and not from the
      // screen: a screen could be showing a picture of a run.
      const runDir = path.join(process.cwd(), 'storage', 'runs', run?.id ?? '')
      const plan = JSON.parse(
        fs.readFileSync(path.join(runDir, 'plan.json'), 'utf8'),
      ) as { steps: unknown[] }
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

      expect(actions.length, 'the run did not take every step the plan said').toBeGreaterThanOrEqual(
        plan.steps.length,
      )
      // **Every action is in the log with what the shop answered** — and a
      // step that found nothing is in it too: a boss about a message that is
      // *missing* is judged from a read that found nothing, so "every action
      // succeeded" would be the wrong claim, and a wrong claim in a test is
      // a test that fails on a finding.
      expect(
        actions.every((action) => typeof action.outcome?.status === 'string'),
        'an action of the run has no outcome',
      ).toBe(true)
      expect(
        actions.some(
          (action) =>
            action.action?.type === 'navigate' &&
            String(action.action?.url ?? '').startsWith(DEMO_ORIGIN),
        ),
        'the run never went to the shop',
      ).toBe(true)
    } finally {
      db.close()
    }
  })
})
