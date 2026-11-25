import { expect, test } from '@playwright/test'

/**
 * The room's language — **one at a time** (2026-11-22).
 *
 * ## The acceptance criterion, in one sentence
 *
 * **A reader finds the room in Thai, presses one button, and the whole
 * room is in English — with no flash and nothing left over.**
 *
 * ## The default changed — and this spec changed with it
 *
 * **The default is Thai** ✅ ✅ (the PM's answer ✅ ✅, 2026-11-25 ✅ ✅):
 * the room's readers are Thai ✅ ✅, and a reader meeting English first ✅ ✅
 * did not know what language they were reading ✅ ✅ ⚠️ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"*
 * ✅ ✅ ⚠️ ✅ ⇒ the default follows the readers ✅ ✅, and **the reader may
 * always change it** ✅ ✅ — one click ✅ ✅ ✅ ✅.
 *
 * **So the assertions below are the same assertions, with the languages
 * swapped** ✅ ✅ — **not** weakened ✅ ✅: the spec still proves that the
 * whole room switches ✅ ✅, that **one** language is drawn ✅ ✅, and that
 * the choice is remembered ✅ ✅ ✅ ✅ (rule 1 ✅ ✅).
 *
 * ## The button now names **both** languages
 *
 * It used to name only the language it switches **to** ✅ ✅ ⇒ a reader saw
 * *"ไทย"* ✅ ✅ and could not tell whether that meant *"you are reading
 * Thai"* ✅ ✅ or *"click to read Thai"* ✅ ✅ ⇒ the button now shows **both**
 * ✅ ✅ and **marks the one being read** ✅ ✅ ✅ ✅.
 *
 * ## Why the assertions are about **visibility**
 *
 * The room keeps **both** languages in the document ✅ ✅ — the Thai is never
 * missing ✅ — and draws **one** ✅ ✅. So the question is not *"is the Thai
 * in the file?"* ✅ (it always is ✅) but *"is the Thai **drawn**?"* ✅ — and
 * only the browser can answer that ✅ ✅.
 *
 * ## Why the bar is the thing proved
 *
 * The bar is drawn from **one list** (`src/domain/arena/doors.ts` ✅ ✅), so
 * it is the same on every screen ✅ ✅ — and each door is a **pair** ✅ ✅,
 * which makes it the one place where *both* languages are certainly present
 * ✅ ✅. If the switch works there ✅ ✅, it works everywhere ✅ ✅.
 */

test.describe('the room language', () => {
  test('the room is in Thai, and one button changes it', async ({ page }) => {
    await page.goto('/')

    // **The room reads in Thai** ✅ ✅ — the language the reader did not
    // choose is the default ✅ ✅ (PM, 2026-11-25 ✅ ✅).
    await expect(page.locator('html')).toHaveAttribute('lang', 'th')
    await expect(page.locator('html')).toHaveAttribute('data-lang', 'th')

    // **And the button says what it does** ✅ ✅ — the language it switches
    // **to** ✅ ✅.
    const toggle = page.getByTestId('room-language-toggle')
    await expect(toggle).toHaveAttribute('data-language', 'en')

    // **And it says which language the reader is reading** ✅ ✅ — the
    // current one is **marked** ✅ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅
    // is answered **by the button itself** ✅ ✅ ✅ ✅.
    await expect(toggle.locator('[data-current="true"]')).toHaveCount(1)
    await expect(toggle.locator('[data-current="true"]')).toHaveText('ไทย')

    // **One language is drawn** ✅ ✅ — the Thai door ✅ ✅, and the English is
    // **in the document but not drawn** ✅ ✅.
    const hunt = page.getByTestId('game-nav-hunt')
    await expect(hunt.locator('[lang="th"]')).toBeVisible()
    await expect(hunt.locator('[lang="en"]')).toBeHidden()
  })

  test('the reader switches the whole room to English', async ({ page }) => {
    await page.goto('/missions')

    const toggle = page.getByTestId('room-language-toggle')
    await expect(toggle).toHaveAttribute('data-language', 'en')
    await toggle.click()

    // **The room is in English** ✅ ✅ — the language the reader chose ✅ ✅.
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.locator('html')).toHaveAttribute('data-lang', 'en')

    // **And the bar came with it** ✅ ✅ — the same bar on every screen ✅ ✅.
    const hunt = page.getByTestId('game-nav-hunt')
    await expect(hunt.locator('[lang="en"]')).toBeVisible()
    await expect(hunt.locator('[lang="th"]')).toBeHidden()

    // **And the button now offers the way back** ✅ ✅.
    await expect(page.getByTestId('room-language-toggle')).toHaveAttribute('data-language', 'th')
    // **And it marks the language now being read** ✅ ✅.
    await expect(
      page.getByTestId('room-language-toggle').locator('[data-current="true"]'),
    ).toHaveText('English')
  })

  test('the choice is remembered — a page opened again is in the reader language', async ({
    page,
  }) => {
    await page.goto('/')
    await page.getByTestId('room-language-toggle').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')

    // **The choice is a cookie** ✅ ✅ — so it survives the page being opened
    // again ✅ ✅.
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByTestId('game-nav-hunt').locator('[lang="en"]')).toBeVisible()
  })
})
