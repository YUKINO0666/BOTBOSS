import { expect, test } from '@playwright/test'

/**
 * The M3 gate: the arena can start a run.
 *
 * Until now nothing in the product could start one — the planner, the gate,
 * the orchestrator, the evidence store and the verifier were all built and
 * reachable from code, and no route under `src/app/` called them, so the arena
 * showed *"Awaiting runner"* and *"Not started"* forever.
 *
 * This file is the proof that the route and the button work, and it is
 * deliberately **end to end**: the real arena, the real route, the real
 * browser, the real demo store, the real evidence on disk. A unit test can
 * prove that the seam refuses a bad confirmation; only this can prove that a
 * person can press a button and watch a shop get tested.
 *
 * ## What is proved, and in what order
 *
 * 1. **Nothing runs before the person says so.** After the plan is prepared
 *    the shop is still empty — checked against the store itself, not against
 *    the screen.
 * 2. **The plan is shown before it is run.** Every step and every check the
 *    plan expects is on the page, and the run's status says it has not been
 *    confirmed.
 * 3. **A confirmed plan really runs.** The store's basket changes, the run
 *    spends actions from its budget, and the evidence panel shows what the run
 *    saw.
 * 4. **The verdict is the seeded defect, and only that.** The price mission's
 *    check is a **rule** — the shop's own total against the shop's own lines —
 *    so a failure is a `confirmed_failure`, and the report says so.
 *
 * ## The store is shared
 *
 * The demo store has one basket for everybody and the reset clears it, so this
 * file starts from an empty shop and leaves an empty shop behind. The store on
 * 3101 may be one a developer started, so the reset goes through the store's
 * own hook — the same hook `e2e/reset-demo.spec.ts` uses.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** The run opens a browser of its own; it is not quick. */
const RUN_TIMEOUT = 120_000

test.describe('starting a run from the arena', () => {
  test.beforeEach(async ({ request }) => {
    // Start from an empty shop. The store on 3101 is shared, and a basket
    // somebody else left would push the total over the free-shipping line —
    // and a basket that ships for free cannot show a total that forgot the
    // shipping. The defect would be invisible, and the test would be
    // measuring somebody else's leftovers.
    await request.post(`${DEMO_ORIGIN}/__test__/reset`, {
      headers: ARENA_HEADER,
      failOnStatusCode: false,
    })
  })

  test.afterAll(async ({ request }) => {
    // Leave the sandbox the way this file found it.
    await request.post(`${DEMO_ORIGIN}/__test__/reset`, {
      headers: ARENA_HEADER,
      failOnStatusCode: false,
    })
  })

  test('prepares a plan, shows it, and runs nothing until it is confirmed', async ({
    page,
    request,
  }) => {
    await page.goto('/arena/m1-price-check')

    // Nothing has run yet, and the arena says so.
    await expect(page.getByTestId('run-status')).toHaveText('Not started')
    await expect(page.getByTestId('run-stage')).toHaveText('Awaiting a plan')

    await page.getByTestId('run-prepare').click()

    // The plan is shown in full: every step, and what it expects to find.
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await expect(page.getByTestId('run-plan-steps')).toContainText('navigate')
    await expect(page.getByTestId('run-plan-steps')).toContainText('click')
    await expect(page.getByTestId('run-plan-checks')).toContainText(
      'the total equals the sum of the lines above it',
    )
    // The check's strength is shown too: this is a **rule** — the shop's own
    // total against the shop's own lines — so a failure of it is the shop
    // contradicting itself, not a guess somebody has to review.
    await expect(page.getByTestId('run-plan-checks')).toContainText('rule')

    // It says where the plan came from (rule 8), and that it may change the
    // shop — the two steps that put things in the basket.
    await expect(page.getByTestId('run-plan')).toContainText('scripted')
    await expect(page.getByTestId('run-plan')).toContainText('may change the target')

    // And it has not been confirmed, so it has not run.
    await expect(page.getByTestId('run-status')).toHaveText('Plan prepared, not confirmed')

    // The shop says the same thing. This is checked against the store, not
    // against the screen: the screen could be showing a picture of a shop.
    const cart = await (await request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Your cart is empty')
    expect(cart).not.toContain('Doi Tang Kolo')
  })

  test('runs a confirmed plan against the demo store and shows the verdict', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()

    await page.getByTestId('run-confirm-name').fill('the tester')
    await page.getByTestId('run-confirm').click()

    // The run happens — a real browser, against the real shop.
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    // The verdict: the seeded defect, and the classification that goes with
    // it. `amounts_match` is a **rule** — the shop's own total against the
    // shop's own lines — so a failure is a confirmed failure, not a guess.
    await expect(page.getByTestId('run-classification')).toContainText('confirmed_failure')
    await expect(page.getByTestId('run-checks')).toContainText('fail')
    await expect(page.getByTestId('run-summary')).toContainText('checks failed')

    // The steps are shown, and the run says how much of its budget it spent.
    await expect(page.getByTestId('run-steps')).toContainText('read_text')
    await expect(page.getByTestId('action-budget')).toContainText('actions')

    // The evidence was written, and the panel says where.
    await expect(page.getByTestId('run-evidence-paths')).toContainText('Plan record')
  })

  test('the shop really changed, and the run really read the summary', async ({
    page,
    request,
  }) => {
    await page.goto('/arena/m1-price-check')

    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    // The two products the plan asked for are in the basket. This is the
    // store's own answer, over HTTP — not a picture of a basket.
    const cart = await (await request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Doi Tang Kolo')
    expect(cart).toContain('Midnight Assembly')

    // And the panel shows what the run read, which is the shop's own words.
    await expect(page.getByTestId('run-steps')).toContainText('฿')
  })

  test('a plan can be discarded without anything running', async ({ page, request }) => {
    await page.goto('/arena/m1-price-check')

    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()

    await page.getByTestId('run-discard').click()

    await expect(page.getByTestId('run-plan')).toHaveCount(0)
    await expect(page.getByTestId('run-status')).toHaveText('Not started')

    const cart = await (await request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Your cart is empty')
  })
})
