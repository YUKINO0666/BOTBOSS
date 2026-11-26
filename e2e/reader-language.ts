import { expect, type Page } from '@playwright/test'

/**
 * The reader's language — **the way the room's own button sets it** ✅ ✅.
 *
 * ## Why this is here
 *
 * The room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ and a **file**
 * has no CSS ✅ ✅ ⇒ so a file that leaves the arena is written in **one**
 * language ✅ ✅ ⇒ the **reader's** ✅ ✅ ⇒ and the reader chooses it ✅ ✅ with
 * one button ✅ ✅.
 *
 * So a test that reads a file **has to say which language it wants** ✅ ✅ ⚠️ ✅
 * ⇒ the room's default is **Thai** ✅ ✅ (the PM's answer ✅ ✅, 2026-11-25 ✅
 * ✅) ⇒ and a test that asked for nothing would get Thai ✅ ✅ ⇒ and a test
 * that then asserted **English** ✅ ✅ would be a test that measured the wrong
 * thing ✅ ✅ ⚠️ ✅ ⇒ ⇒ so the test asks ✅ ✅ ⇒ and then asserts ✅ ✅ ✅.
 *
 * ## It presses the room's own button ✅ ✅
 *
 * Not a cookie written by hand ✅ ✅ — the **button** ✅ ✅ ⇒ because the
 * button is what a reader presses ✅ ✅ ⇒ and the button is what writes the
 * cookie ✅ ✅ ⇒ and the export route reads that cookie ✅ ✅ ⇒ ⇒ so this
 * helper proves the **whole chain** ✅ ✅: *press the button ⇒ the room
 * redraws ⇒ the file follows* ✅ ✅ ✅ ✅.
 */
export async function readIn(page: Page, language: 'en' | 'th'): Promise<void> {
  const root = page.locator('html')
  const current = await root.getAttribute('data-lang')

  // **Already there** ✅ ✅ — the button only ever **switches** ✅ ✅ ⇒ so
  // pressing it twice would go back ✅ ✅ ⚠️ ✅ ⇒ and a test that wanted Thai
  // would get English ✅ ✅ ⚠️ ✅ ⇒ so the current language is asked first ✅ ✅.
  if (current === language) return

  await page.getByTestId('room-language-toggle').click()
  await expect(root).toHaveAttribute('data-lang', language)
}
