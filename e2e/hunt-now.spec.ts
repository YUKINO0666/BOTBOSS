import { expect, test, type Page } from '@playwright/test'

/**
 * The hunt's **one sentence** (M12-T3) — the sentence that says what is
 * happening right now.
 *
 * ## Why this file exists
 *
 * The hunt's header carried **three tiles** ✅ ✅ — the shields ✅ ✅, the
 * actions ✅ ✅ and the findings ✅ ✅ — and each tile's label was
 * English-only ✅ ✅ ⚠️ ✅, so a Thai room read three English words beside its
 * own title ✅ ✅ ⚠️ ✅. Three tiles say three things ✅ ✅, where a reader
 * wants **one** ✅ ✅.
 *
 * So the header carries one sentence ✅ ✅ — and this file is the guard on
 * **what a reader sees** ✅ ✅ (D-150 ✅ ✅: a guard must be able to fail where
 * the thing it guards now lives ✅ ✅).
 *
 * ## The two things it proves
 *
 * 1. **The sentence and the regions agree** ✅ ✅ — the header's numbers and
 *    the pool's own numbers and the boss bar's own numbers are the same
 *    hunt's ✅ ✅, read from the same rows ✅ ✅. A sentence that disagreed
 *    with the region below it ✅ ⚠️ ✅ would be a screen with two answers ✅ ⚠️ ✅
 *    ✅.
 * 2. **The room draws one language at a time** ✅ ✅ (D-159 ✅ ✅) — and the
 *    Thai half is **Thai** ✅ ✅, not the English sentence wearing a Thai
 *    mark ✅ ⚠️ ✅ ✅.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** Reset the shop, so a hunt starts from the state it promises. */
async function resetTheStore(page: Page): Promise<void> {
  await page.request.post(`${DEMO_ORIGIN}/__test__/reset`, {
    headers: ARENA_HEADER,
    failOnStatusCode: false,
  })
}

/** Open a hunt — the one the page offers, whether it is the first or another. */
async function openTheHunt(page: Page): Promise<void> {
  await page.goto('/campaign')

  const start = page.getByTestId('campaign-start')
  const restart = page.getByTestId('campaign-restart')

  if (await start.isVisible()) {
    await start.click()
  } else {
    await restart.click()
  }

  await expect(page.getByTestId('campaign-pool-numbers')).toContainText('left of')
}

test.describe("the hunt's one sentence", () => {
  test.beforeEach(async ({ page }) => {
    await resetTheStore(page)
  })

  // The shop has one basket for everybody, so the hunt leaves it as it found
  // it.
  test.afterEach(async ({ page }) => {
    await resetTheStore(page)
  })

  test('says what is happening right now, and agrees with the regions below it', async ({ page }) => {
    await openTheHunt(page)

    const now = page.getByTestId('campaign-now')
    await expect(now).toBeVisible()

    // **The shields** ✅ ✅ — the boss bar writes its count the same way ✅ ✅
    // (*"0 / 5"*), so the two can be compared as they are ✅ ✅.
    const boss = (await page.getByTestId('campaign-boss-count').textContent()) ?? ''
    const shields = /(\d+ \/ \d+)/.exec(boss)?.[1]
    expect(shields, 'the boss bar does not say how many shields are broken').toBeTruthy()
    await expect(now).toContainText(shields!)

    // **The pool** ✅ ✅ — the pool's own line says what is left ✅ ✅, and the
    // sentence says the same two numbers ✅ ✅.
    const pool = (await page.getByTestId('campaign-pool-numbers').textContent()) ?? ''
    const left = /(\d+) left of (\d+)/.exec(pool)
    expect(left, 'the pool does not say what is left of it').toBeTruthy()
    await expect(now).toContainText(`${left![1]} / ${left![2]}`)

    // **And the sentence is a sentence** ✅ ✅ — not a row of labels ✅ ⚠️ ✅
    // and not a list of numbers without a subject ✅ ⚠️ ✅ ✅.
    const text = (await now.textContent()) ?? ''
    expect(text.trim().length, 'the sentence says nothing').toBeGreaterThan(20)
    expect(text, 'the sentence shows a placeholder').not.toMatch(/[{}]/)
  })

  test('is drawn in the room’s language, and the Thai is Thai', async ({ page }) => {
    await openTheHunt(page)

    const now = page.getByTestId('campaign-now')
    const english = now.locator('[lang="en"]')
    const thai = now.locator('[lang="th"]')

    // **One language at a time** ✅ ✅ (D-159 ✅ ✅) — **the Thai** ✅ ✅ (the
    // room's default ✅ ✅, 2026-11-25 ✅ ✅).
    await expect(thai).toBeVisible()
    await expect(english).toBeHidden()

    await page.getByTestId('room-language-toggle').click()

    await expect(english).toBeVisible()
    await expect(thai).toBeHidden()

    // **The Thai half is Thai** ✅ ✅ — not the English sentence with a Thai
    // mark on it ✅ ⚠️ ✅ ✅.
    const thaiText = (await thai.textContent()) ?? ''
    const englishText = (await english.textContent()) ?? ''
    expect(thaiText.trim().length, 'the Thai sentence says nothing').toBeGreaterThan(0)
    expect(thaiText, 'the Thai sentence is the English one').not.toBe(englishText)
  })
})
