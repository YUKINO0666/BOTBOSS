import { expect, test, type Page } from '@playwright/test'

/**
 * **A click in the shop becomes a proposal** (GAME.md §7.7, D-152).
 *
 * The PM's own diagnosis: the shop in the Web World is the target under test,
 * the player is looking at the real thing, and **clicking in it did nothing** —
 * the run happens in the runner's browser, so the player's click never reached
 * the game.
 *
 * The PM's answer: **the click becomes a proposal**. The arena builds a plan
 * from the click, shows it the way it shows every plan, and the person
 * confirms it before anything runs (D-035). **Nothing runs from the click** —
 * the click proposes, and the confirmation is what runs.
 *
 * ## What this cannot be a unit test
 *
 * The unit suite runs in Node, and this journey is the **browser's** half:
 * the frame's document, the click, the selector the browser built, and the
 * run that followed. The plan's own rules — the mode, the checks, the path,
 * the scope — are proved in `tests/unit/click-plan.test.ts`, and the rule that
 * the *click* becomes a plan at all is proved here.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The header the store's own test hooks answer to. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** How long a run against the real shop may take. */
const RUN_TIMEOUT = 90_000

/** The frame, and the shop's own document inside it. */
function shopFrame(page: Page) {
  return page.frameLocator('[data-testid="web-world-frame"]')
}

test.describe('a click in the shop', () => {
  test.beforeEach(async ({ request }) => {
    // The shop is one world per visitor (D-079), and this file's own world is
    // reset so that what it finds is what it caused.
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

  test('offers a plan, and runs nothing until the plan is approved', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    // **The shop's own page is in the frame** — the wait ends when the browser
    // has really seen it, not when the server hoped it had.
    await expect(page.getByTestId('web-world-frame')).toHaveAttribute(
      'data-web-world-state',
      'answered',
      { timeout: 30_000 },
    )

    // **The click.** The shop's own promo field, by the shop's own id — and
    // the shop's own words for it are on the label beside it.
    await shopFrame(page).locator('#promo').click()

    // **The card** — and it says what the player clicked, in the shop's own
    // words. Before it, there is no card: a click that changed nothing would
    // be a promise the arena did not keep.
    const card = page.getByTestId('web-world-click')
    await expect(card).toBeVisible()
    await expect(card).toContainText('You clicked')
    // **The shop's own words for the field** — the label the shop wrote.
    await expect(card).toContainText('Promo code')

    // **Nothing has run.** The card proposes; the confirmation is what runs.
    await expect(page.getByTestId('run-status').locator('[lang="en"]')).toHaveText('Not started')
    await expect(page.getByTestId('run-plan')).toHaveCount(0)
  })

  test('makes a plan the player approves like any other', async ({ page }) => {
    await page.goto('/arena/m1-price-check')
    await expect(page.getByTestId('web-world-frame')).toHaveAttribute(
      'data-web-world-state',
      'answered',
      { timeout: 30_000 },
    )

    await shopFrame(page).locator('#promo').click()
    await page.getByTestId('web-world-click-look').click()

    // **The plan is shown in full** — every step, and what it expects to find.
    const plan = page.getByTestId('run-plan')
    await expect(plan).toBeVisible()
    await expect(page.getByTestId('run-plan-steps')).toContainText('navigate')
    await expect(page.getByTestId('run-plan-steps')).toContainText('click')
    await expect(page.getByTestId('run-plan-steps')).toContainText('screenshot')

    // **It says where the plan came from** (rule 8) — the player asked for it,
    // and a reader told *"this was scripted"* would think the arena chose to
    // click that.
    await expect(plan).toContainText('player')

    // **And it claims nothing.** A peek has no checks, so it can never come
    // back with a finding (the market's look follows the same rule, D-125) —
    // and the plan says so, rather than showing an empty list under a heading
    // that promises findings.
    await expect(page.getByTestId('run-plan-checks-none')).toContainText('claims nothing')

    // **It has not been confirmed, so it has not run.**
    await expect(page.getByTestId('run-status').locator('[lang="en"]')).toHaveText(
      'Plan prepared, not confirmed',
    )

    // The confirmation runs it.
    await page.getByTestId('run-confirm-name').fill('the tester')
    await page.getByTestId('run-confirm').click()

    // **The run happens** — a real browser, against the real shop.
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    // **And it found nothing, because it claimed nothing.** The peek looked at
    // the shop's own field and took the picture; it did not come back with a
    // bug, and the steps say what it did.
    await expect(page.getByTestId('run-steps')).toContainText('screenshot')
    await expect(page.getByTestId('run-checks')).toContainText('declared no checks')
    // **And it says so in its own sentence** — the run's own words, not a
    // label the screen made up.
    await expect(page.getByTestId('run-summary')).toContainText('nothing was verified')
  })
})
