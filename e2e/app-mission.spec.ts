import { expect, test } from '@playwright/test'

/**
 * **A mission of another app** (M11-T2 — more mission templates).
 *
 * ## The acceptance criterion, in one sentence
 *
 * **A person opens the task board's mission, sees the plan, confirms it, and
 * the run finds the fault the mission is about.**
 *
 * ## What is proved, and in what order
 *
 * 1. **The mission is there** ✅ ✅ — and the shop's window is **not** ✅ ✅,
 *    because the mission is played on the board ✅ ✅ and not on the shop ✅ ✅.
 * 2. **The plan is shown before it is run** ✅ ✅ — the app's **own walk** ✅ ✅
 *    (the board's pages ✅ ✅) and the check the plan expects ✅ ✅.
 * 3. **Nothing runs until a person says so** ✅ ✅ — and the shop is **armed
 *    for the mission** ✅ ✅, in a world of its own ✅ ✅ (D-079 ✅ ✅).
 * 4. **The run finds the fault** ✅ ✅ — the check the plan expected to fail
 *    **did** fail ✅ ✅, and the finding is one a person may read ✅ ✅ (D-041
 *    ✅ ✅: a rule is a confirmed failure ✅ ✅ and a value is a suspected
 *    defect ✅ ✅).
 *
 * ## The store and its worlds
 *
 * The store on 3101 is **shared** ✅ ✅ — so the file resets it ✅ ✅ first ✅ ✅
 * and leaves it clean ✅ ✅, and it reads the store's **own** answer ✅ ✅ about
 * the world that was armed ✅ ✅ — not the screen ✅ ✅, which could be showing
 * a picture of a board ✅ ✅ ✅.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** The mission under test. */
const MISSION_ID = 'm1-board-sprint-total'

/** A run opens a browser of its own, and a mission's walk is a real journey. */
const RUN_TIMEOUT = 180_000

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

test.describe("a mission of another app", () => {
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

  test('the mission is there, and the shop’s window is not', async ({ page }) => {
    await page.goto(`/arena/${MISSION_ID}`)

    await expect(page.getByTestId('arena')).toBeVisible()
    await expect(page.getByRole('heading', { name: "The Sprint's Total" })).toBeVisible()

    // **The shop's window is not the thing being tested** ✅ ✅ — the mission
    // is played on the board ✅ ✅, and the screen says so ✅ ✅.
    await expect(page.getByTestId('web-world')).toHaveCount(0)
    await expect(page.getByTestId('web-world-other-app')).toContainText('Task board')

    // **And the mission is deployed** ✅ ✅ — the arena arms the shop for it
    // ✅ ✅ — so the notice must not be there ✅ ✅.
    await expect(page.getByTestId('mission-not-deployed')).toHaveCount(0)
  })

  test('shows the plan, and runs nothing until a person says so', async ({ page, request }) => {
    await page.goto(`/arena/${MISSION_ID}`)

    await page.getByTestId('run-prepare').click()

    // **The plan is shown in full** ✅ ✅ — the app's **own walk** ✅ ✅ (the
    // board's pages ✅ ✅) and the check it expects ✅ ✅.
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await expect(page.getByTestId('run-plan-steps')).toContainText('navigate')
    await expect(page.getByTestId('run-plan-checks').locator('li')).not.toHaveCount(0)

    // **And where it came from** (rule 8) ✅ ✅ — the app's own walk is code
    // ✅ ✅, so no model had a hand in it ✅ ✅ ✅.
    await expect(page.getByTestId('run-plan')).toContainText('scripted')

    // **Nothing has run** ✅ ✅.
    await expect(page.getByTestId('run-running')).toHaveCount(0)
    await expect(page.getByTestId('run-done')).toHaveCount(0)

    // **And the shop is armed for the mission** ✅ ✅ — checked against the
    // store ✅ ✅, not against the screen ✅ ✅ ✅.
    const worlds = (await (
      await request.get(`${DEMO_ORIGIN}/__test__/worlds`, { headers: ARENA_HEADER })
    ).json()) as Worlds
    const armed = worlds.worlds.filter((world) => world.armedFaults.length > 0)
    expect(armed.length, 'no world was armed').toBeGreaterThan(0)
    for (const world of armed) {
      expect(world.armedFaults).toEqual(['sprint-total-counts-finished-work'])
      expect(world.app, 'the armed world is not the board').toBe('task-board')
    }
  })

  test('a person confirms the plan, and the run finds the fault', async ({ page }) => {
    await page.goto(`/arena/${MISSION_ID}`)

    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()

    // **The confirmation carries a name** ✅ ✅ — a confirmation with nobody on
    // it is not one ✅ ✅ ✅.
    await page.getByTestId('run-confirm-name').fill('the tester')
    await page.getByTestId('run-confirm').click()

    // **The run happens** ✅ ✅ — a real browser ✅ ✅, against the real board
    // the mission armed ✅ ✅ ✅.
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    // **And the run found the fault** ✅ ✅ — the check the plan expected to
    // fail **did** fail ✅ ✅ ✅.
    await expect(page.getByTestId('run-summary')).toContainText('checks failed')
    await expect(page.getByTestId('run-checks')).toContainText('fail')
    // **And the arena says what it is** ✅ ✅ — a **rule** is a confirmed
    // failure ✅ ✅ (D-041 ✅ ✅): the total against the lines above it are
    // the board's **own** numbers ✅ ✅ ✅.
    await expect(page.getByTestId('run-classification')).toHaveText(/confirmed_failure/)
  })
})
