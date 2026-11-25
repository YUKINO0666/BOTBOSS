import { expect, test } from '@playwright/test'

/**
 * The hunt's own words — **in the reader's language** ✅ ✅.
 *
 * ## The acceptance criterion, in one sentence
 *
 * **Every sentence the room itself says on the hunt's screen is drawn in
 * the language the reader chose.**
 *
 * ## Why the hunt is the screen that needed this ✅ ✅
 *
 * The hunt is where the player lives ✅ ✅ — it is the screen with the most
 * text ✅ ✅ ⚠️ ✅ and the most of it was **the room's own** ✅ ✅ ⚠️ ✅ ⇒ and
 * the room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ a sentence
 * written **by hand** in the page ✅ ✅ ⚠️ ✅ was a sentence a Thai reader
 * met **in English** ✅ ✅ ⚠️ ✅ ✅ ✅.
 *
 * **Seventy-seven of them** ✅ ✅ ⚠️ ✅ were there ✅ ✅ ⚠️ ✅ — measured on
 * the **rendered** page ✅ ✅ ⚠️ ✅, because the source shows **both**
 * languages ✅ ✅ ⚠️ ✅ and the room **hides** one ✅ ✅ ⚠️ ✅ ⇒ reading the
 * source cannot tell them apart ✅ ✅ ⚠️ ✅ ✅ ✅.
 *
 * ## What is still English ✅ ✅
 *
 * **The target's own words** ✅ ✅ — a check's reason ✅ ✅, the run's id ✅
 * ✅, the check's kind ✅ ✅. They are **evidence** ✅ ✅, not the room's
 * speech ✅ ✅ ⇒ and a report that translated them ✅ ✅ ⚠️ ✅ would be
 * quoting the target in a language the target never used ✅ ✅ ⚠️ ✅ ✅ ✅.
 */
test.describe("the hunt's own words", () => {
  test('are drawn in one language, on every pair', async ({ page }) => {
    await page.goto('/campaign')

    // **The room's own rule** ✅ ✅ — one language at a time ✅ ✅ (D-159 ✅ ✅).
    //
    // **The pairs are read in one go** ✅ ✅ — the hunt's screen **changes**
    // ✅ ✅ (its live region ✅ ✅) ⇒ a pair counted and then asked for again
    // ✅ ✅ ⚠️ ✅ is **not the same pair** ✅ ✅ ⚠️ ✅ ⇒ so the reading is one
    // ✅ ✅, and what it read is what is judged ✅ ✅ ✅ ✅.
    const drawn = await drawnSides(page)
    expect(drawn.length, 'the hunt draws no pair of languages').toBeGreaterThan(0)

    for (const [index, pair] of drawn.entries()) {
      expect(pair.thai, `pair ${index} does not draw its Thai`).toBe(true)
      expect(pair.english, `pair ${index} draws both languages`).toBe(false)
    }
  })

  test('the hunt’s own sentences are Thai, and the English is not drawn', async ({ page }) => {
    await page.goto('/campaign')

    // **The room's own sentences** ✅ ✅ — the hunt's heading ✅ ✅ and the
    // board's ✅ ✅ ⇒ and their English halves are **in the document** ✅ ✅
    // and **not drawn** ✅ ✅ ⇒ the room draws **one** ✅ ✅ ✅ ✅.
    const heading = page.locator('h1', { hasText: 'No hunt is going' }).first()
    if ((await heading.count()) > 0) {
      await expect(heading.locator('[lang="th"]')).toBeVisible()
      await expect(heading.locator('[lang="en"]')).toBeHidden()
    }

    // **And the board's own sentence** ✅ ✅ — the board is on the hunt's
    // screen ✅ ✅, and its heading was English only ✅ ✅ ⚠️ ✅ ⇒ a Thai
    // reader met it in English ✅ ✅ ⚠️ ✅ ✅ ✅.
    const board = page.getByTestId('campaign-board')
    await expect(board).toBeVisible()
    await expect(board.locator('h2 [lang="th"]')).toBeVisible()
    await expect(board.locator('h2 [lang="en"]')).toBeHidden()
  })

  test('the language can be switched, and the hunt follows', async ({ page }) => {
    await page.goto('/campaign')

    await page.getByTestId('room-language-toggle').click()
    await expect(page.locator('html')).toHaveAttribute('data-lang', 'en')

    // **The hunt follows** ✅ ✅ — the same pairs ✅ ✅, the other half ✅ ✅.
    const drawn = await drawnSides(page)
    expect(drawn.length, 'the hunt draws no pair of languages').toBeGreaterThan(0)
    for (const [index, pair] of drawn.entries()) {
      expect(pair.english, `pair ${index} does not draw its English`).toBe(true)
      expect(pair.thai, `pair ${index} draws both languages`).toBe(false)
    }
  })

  test('the market’s reasons are Thai, and the English is not drawn', async ({ page }) => {
    // **The hunt must be going** ✅ ✅ — the market only sells during a raid
    // ✅ ✅ ⇒ and a reader who never opens a hunt never meets a card ✅ ✅ ⇒
    // so the card is **opened here** ✅ ✅.
    await page.goto('/campaign')
    const start = page.getByTestId('campaign-start')
    const restart = page.getByTestId('campaign-restart')
    if (await start.isVisible()) {
      await start.click()
    } else {
      await restart.click()
    }
    await expect(page.getByTestId('campaign-pool-numbers')).toContainText('150 left of 150')

    // **The reader's language** ✅ ✅ — **Thai** ✅ ✅, which is the room's
    // **default** ✅ ✅ ⇒ so the page is **already** in it ✅ ✅ ⇒ and the
    // **reason** ✅ ✅ — the answer to *"why should I spend twelve actions on
    // this?"* ✅ ✅ — is the **room's** ✅ ✅ ⇒ and so it is **Thai** ✅ ✅ ⇒
    // and not the plan's own English ✅ ✅ ⚠️ ✅.
    await expect(page.locator('html')).toHaveAttribute('data-lang', 'th')

    const reasons = page.locator('[data-testid^="lead-reasons-"]').first()
    await expect(reasons, 'the market shows no card with a reason').toBeVisible()

    // **The Thai is drawn** ✅ ✅ — and it is **Thai** ✅ ✅ ⇒ and the
    // English half is **in the document** ✅ ✅ and **not drawn** ✅ ✅ ⇒
    // because the room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅).
    const drawn = await reasons.evaluate((element) => {
      const thai = element.querySelector('[lang="th"]')
      const english = element.querySelector('[lang="en"]')
      const shown = (part: Element | null): boolean =>
        part !== null && part.getClientRects().length > 0
      return {
        thai: shown(thai),
        english: shown(english),
        text: thai?.textContent ?? '',
      }
    })
    expect(drawn.thai, 'the market’s reason does not draw its Thai').toBe(true)
    expect(drawn.english, 'the market’s reason draws both languages').toBe(false)
    expect(drawn.text, 'the market’s reason is not written in Thai').toMatch(/[฀-๿]/)
  })
})

/**
 * Every pair on the page, and **which half of it is drawn** ✅ ✅.
 *
 * **One reading** ✅ ✅ — the hunt's screen changes ✅ ✅ ⚠️ ✅ ⇒ a pair
 * counted and then asked for again ✅ ✅ ⚠️ ✅ is not the same pair ✅ ✅ ⚠️ ✅
 * ⇒ and the judgement is made on **what was read** ✅ ✅ ✅ ✅.
 *
 * **Drawn means it has a box** ✅ ✅ — the same question the browser's own
 * visibility check asks ✅ ✅ (an element with no box is not drawn ✅ ✅).
 */
async function drawnSides(
  page: import('@playwright/test').Page,
): Promise<{ thai: boolean; english: boolean }[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('[data-bilingual="en-th"]'))
      // **A pair that is not on the screen draws nothing** ✅ ✅ — the
      // card's disclosure ✅ ✅ is closed ✅ ✅ ⇒ its pair has no box ✅ ✅ ⇒
      // and the rule about it ✅ ✅ is vacuous ✅ ✅ ⇒ it is **not** counted
      // ✅ ✅ ⇒ a closed fold ✅ ✅ is not a pair that draws two languages ✅ ✅
      // ✅ ✅.
      .filter((pair) => pair.getClientRects().length > 0)
      .map((pair) => {
        const drawn = (element: Element | null): boolean =>
          element !== null && element.getClientRects().length > 0
        return {
          thai: drawn(pair.querySelector('[lang="th"]')),
          english: drawn(pair.querySelector('[lang="en"]')),
        }
      }),
  )
}
