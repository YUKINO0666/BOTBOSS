import { expect, test, type APIRequestContext } from '@playwright/test'

/**
 * The run report (M5-T4, M5-T5).
 *
 * M5-T4 asks for the report's fields to be *shown*: the objective, the steps,
 * the status, the title, the severity, the confidence, the verification
 * status, the reproduction steps, the expected against the actual, the
 * evidence references and the next step. This file is the proof that they are
 * all there — and it is deliberately **end to end**: a real run against the
 * real shop, the real records in the real database, and the page that reads
 * them back.
 *
 * **Every word on the page came out of the database.** The page does not
 * write a sentence about the run; it hands the stored rows to the report
 * builder and draws what comes back. So the assertions below are assertions
 * about the records, seen through the page.
 *
 * M5-T5 is here too: a rerun makes a **new** run, and the old one is left
 * exactly as it was. The demo store has one basket for everybody, so the
 * store is reset between the two runs — otherwise the second run's basket
 * would be the first one's basket plus two more products, the free-shipping
 * threshold would hide the defect, and the test would be measuring the
 * leftovers instead of the rerun.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** The run opens a browser of its own; it is not quick. */
const RUN_TIMEOUT = 120_000

/** Reset the shop, so a run starts from the state it promises. */
async function resetTheStore(request: APIRequestContext) {
  await request.post(`${DEMO_ORIGIN}/__test__/reset`, {
    headers: ARENA_HEADER,
    failOnStatusCode: false,
  })
}

test.describe('the run report', () => {
  test.beforeEach(async ({ request }) => {
    await resetTheStore(request)
  })

  test.afterAll(async ({ request }) => {
    await resetTheStore(request)
  })

  test('every field of the report is on the page', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    // The report is a page of its own, and the run links to it.
    await page.getByTestId('run-report-link').click()
    await expect(page.getByTestId('report')).toBeVisible()
    await expect(page).toHaveURL(/\/runs\/run-/)

    // **The objective** — what the run was for, in the mission's own words.
    await expect(page.getByTestId('report-objective')).toContainText(
      'Add two products to the cart',
    )

    // **The status**, in the spec's vocabulary and in words.
    await expect(page.getByTestId('report-status')).toContainText('confirmed_failure')
    await expect(page.getByTestId('report-status-phrase')).toContainText('contradicts itself')

    // **The title** — the target's own words, taken from the check's reason.
    await expect(page.getByTestId('report-title')).not.toBeEmpty()
    await expect(page.getByTestId('report-finding-description')).toContainText('This is a rule')

    // **The severity**, **the confidence** and **the verification status** —
    // the three numbers a reader takes away, each with the sentence that says
    // what it means.
    await expect(page.getByTestId('report-severity')).toHaveText('high')
    await expect(page.getByTestId('report-confidence')).toHaveText('1')
    await expect(page.getByTestId('report-verification-status')).toHaveText('verified')
    await expect(page.getByTestId('report-classification')).toHaveText('confirmed_failure')
    await expect(page.getByTestId('report-confidence-note')).toContainText('confidence is complete')
    await expect(page.getByTestId('report-severity-note')).toContainText('Severity is an estimate')

    // **The steps**, and **the reproduction steps** — the same steps, written
    // twice: once as what the run did, and once as what a reader follows.
    // The steps are in words, not in action names: a reader follows
    // "read the text of the subtotal line", not "read_text".
    await expect(page.getByTestId('report-steps')).toContainText('read the text of')
    await expect(page.getByTestId('report-steps')).toContainText('Subtotal')
    await expect(page.getByTestId('report-repro-steps')).toContainText('1. ')

    // **Expected against actual** — what the kind of check expects, and what
    // the target actually printed.
    await expect(page.getByTestId('report-expected')).toContainText('total')
    await expect(page.getByTestId('report-actual')).not.toBeEmpty()

    // **The evidence references** — where the artefacts are, relative to the
    // evidence store's root.
    await expect(page.getByTestId('report-evidence')).toContainText('runs/')
    await expect(page.getByTestId('report-evidence')).toContainText('actions.jsonl')

    // **The next step**, and why the run stopped.
    await expect(page.getByTestId('report-next-step')).toContainText('ready to file')
    await expect(page.getByTestId('report-stop')).toContainText('plan_complete')
  })

  test('a rerun makes a new run and leaves the old one intact (M5-T5)', async ({ page, request }) => {
    // The first run.
    await page.goto('/arena/m1-price-check')
    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    await page.getByTestId('run-report-link').click()
    await expect(page.getByTestId('report')).toBeVisible()
    const firstUrl = page.url()
    const firstTitle = await page.getByTestId('report-title').textContent()
    const firstSteps = await page.getByTestId('report-steps').textContent()

    // The shop is reset, so the rerun starts from the state it promises.
    await resetTheStore(request)

    // The rerun: the same mission, a new run.
    await page.goto('/arena/m1-price-check')
    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    await page.getByTestId('run-report-link').click()
    await expect(page.getByTestId('report')).toBeVisible()
    const secondUrl = page.url()

    // Two runs, two records, distinct ids.
    expect(secondUrl).not.toBe(firstUrl)
    expect(secondUrl).toMatch(/\/runs\/run-/)
    await expect(page.getByTestId('report-status')).toContainText('confirmed_failure')

    // And the old run is exactly as it was: it is still there, and it still
    // says what it said.
    await page.goto(firstUrl)
    await expect(page.getByTestId('report')).toBeVisible()
    expect(await page.getByTestId('report-title').textContent()).toBe(firstTitle)
    expect(await page.getByTestId('report-steps').textContent()).toBe(firstSteps)
  })
})
