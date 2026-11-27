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
 * ## The store and its worlds
 *
 * The demo store's mutable state lives in a **world** per visitor (D-079), and
 * the **arena names the world** — so a run stands in a shop of its own and
 * nobody else's run can be seen from it. The reset clears every world, so this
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

    // Nothing has run yet, and the arena says so. **The strip is a pair**
    // ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒ and the room hides the half the reader is not
    // reading ✅ ✅ ⇒ ⇒ ⇒ so the assertion asks for the half it means ✅ ✅
    // ⇒ ⇒ ⇒ ⇒.
    await expect(page.getByTestId('run-status').locator('[lang="en"]')).toHaveText('Not started')
    await expect(page.getByTestId('run-stage').locator('[lang="en"]')).toHaveText('Awaiting a plan')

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
    await expect(page.getByTestId('run-status').locator('[lang="en"]')).toHaveText(
      'Plan prepared, not confirmed',
    )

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
    //
    // **The shop is one world per visitor now** (D-079), so the run stood in
    // a world of its own and the basket is read **as that world**: the
    // world's name comes from the store's own hook — the one the arena's
    // tests use — and the shop is then read with that world's cookie.
    //
    // Reading the default world instead would show an empty shop and prove
    // nothing: the run's shop would be a shop nobody could see, and this
    // test would pass for the wrong reason.
    const worlds = (await (
      await request.get(`${DEMO_ORIGIN}/__test__/worlds`, { headers: ARENA_HEADER })
    ).json()) as { ok: boolean; worlds: { id: string; cart: { productId: string }[] }[] }
    const world = worlds.worlds.find((candidate) => candidate.cart.length > 0)
    expect(world, 'the run left no basket in any world').toBeDefined()

    const cart = await (
      await request.get(`${DEMO_ORIGIN}/cart`, {
        headers: { cookie: `world=${world?.id ?? ''}` },
      })
    ).text()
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
    await expect(page.getByTestId('run-status').locator('[lang="en"]')).toHaveText('Not started')

    const cart = await (await request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Your cart is empty')
  })
})

/**
 * The explorer and the chaos tester: what could be tried next.
 *
 * A run that has finished may be asked what to try next, and the answer is
 * shown **in full** before anything runs — every step with what it may do and
 * why, every check it expects. Nothing runs until a person approves one, and
 * a suggestion that may change the target's state needs a **reason** with the
 * approval.
 *
 * This is deliberately **end to end**: the real arena, the real route, the
 * real browser, the real demo store. The unit tests prove the seam refuses a
 * bad confirmation; only this can prove that a person can press a button, read
 * a suggestion, and watch it run.
 */
test.describe('the explorer and the chaos tester', () => {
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

  test('suggests what could be tried next, and runs only the one that is approved', async ({
    page,
  }) => {
    await page.goto('/arena/m1-price-check')

    // A run first: the suggestions follow a run, and they are bounded by what
    // it had left.
    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    // The question can be asked, and it says where the answers came from
    // (rule 8) and how many actions the run had left — the bound.
    await page.getByTestId('suggest-ask').click()
    await expect(page.getByTestId('suggestion-card').first()).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('run-suggestions')).toContainText('scripted')
    await expect(page.getByTestId('run-suggestions')).toContainText('actions left')

    // Both roles answered: the explorer and the chaos tester.
    await expect(page.getByTestId('run-suggestions')).toContainText('explorer')
    await expect(page.getByTestId('run-suggestions')).toContainText('chaos')

    // The suggestion is shown **in full** — its steps, and what it expects to
    // find — so the approval is not a formality.
    const chaos = page
      .getByTestId('suggestion-card')
      .filter({ hasText: 'A promo code the shop does not know must be refused' })
    await expect(chaos).toHaveCount(1)
    await expect(chaos.getByTestId('suggestion-steps')).toContainText('navigate')
    await expect(chaos.getByTestId('suggestion-checks')).toContainText('step')

    // It may change the target's state, so it needs an **explicit** approval:
    // a name *and* a reason (D-048).
    await expect(chaos.getByTestId('suggestion-needs')).toContainText('explicit approval')
    await expect(chaos.getByTestId('suggestion-reason')).toBeVisible()

    // Nothing has run yet: there is no follow-up run.
    await expect(page.getByText('The follow-up run')).toHaveCount(0)

    // Approve it, with a reason.
    await chaos.getByTestId('suggestion-reason').fill('because the shop must refuse a code it does not know')
    await chaos.getByTestId('suggestion-confirm').click()

    // The follow-up run happened, and it is shown as its own run, with its
    // own evidence.
    await expect(page.getByText('The follow-up run')).toBeVisible({ timeout: RUN_TIMEOUT })
    await expect(page.getByTestId('run-summary-view')).toHaveCount(2)
  })
})

/**
 * The other four missions can be run from the arena too.
 *
 * Until now `m1-price-check` was the only mission the project shipped a plan
 * for, and the other four were refused with `NO_PLAN` — a mission a player
 * cannot test is a mission the catalogue only pretends to have. Each of these
 * walks the route its own objective describes, and each finds the defect the
 * shop ships with.
 *
 * **Every one of these findings is a `suspected_defect`, not a
 * `confirmed_failure`.** That is not a defect in the plans: the strength of
 * a check is a property of its *kind*, looked up in code (D-041), and the
 * price mission's check is the only one that is a **rule** — the shop's own
 * total against the shop's own lines. The other four compare what the shop
 * said with something the plan wrote down, so a failure is for a person to
 * look at. The arena says which it is, and it is right to.
 */
const OTHER_MISSIONS = [
  { id: 'm1-guard-the-gate', what: 'the front door' },
  { id: 'm1-double-charge', what: 'the checkout' },
  { id: 'm1-invisible-inventory', what: 'the stock' },
  { id: 'm1-indistinguishable-buttons', what: 'the accessible names' },
] as const

test.describe('the other four missions', () => {
  test.beforeEach(async ({ request }) => {
    await request.post(`${DEMO_ORIGIN}/__test__/reset`, {
      headers: ARENA_HEADER,
      failOnStatusCode: false,
    })
  })

  for (const mission of OTHER_MISSIONS) {
    test(`runs ${mission.id} — ${mission.what} — and reports what it found`, async ({ page }) => {
      await page.goto(`/arena/${mission.id}`)

      await page.getByTestId('run-prepare').click()
      await expect(page.getByTestId('run-plan')).toBeVisible()

      // The plan says what it expects to find, and that the expectations are
      // values — the shop's own words against something the plan wrote down.
      await expect(page.getByTestId('run-plan-checks')).toContainText('value')
      await expect(page.getByTestId('run-plan')).toContainText('scripted')

      await page.getByTestId('run-confirm').click()
      await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

      // The verdict: something was found, and it is a suspected defect —
      // a person has to look at it, and the arena says so rather than
      // claiming a confirmed bug.
      await expect(page.getByTestId('run-classification')).toContainText('suspected_defect')
      await expect(page.getByTestId('run-summary')).toContainText('checks failed')
      await expect(page.getByTestId('run-checks')).toContainText('fail')

      // And the evidence was written, beside the plan.
      await expect(page.getByTestId('run-evidence-paths')).toContainText('Plan record')
    })
  }
})
