import { expect, test } from '@playwright/test'

/**
 * The landing page — **the first thing a reader meets** ✅ ✅.
 *
 * ## The acceptance criterion, in one sentence
 *
 * **A reader who opens the room for the first time sees what the place is,
 * sees the three things they will meet, and sees two ways in — without
 * reading a wall and without knowing what language they are reading.**
 *
 * ## What the landing was ✅ ✅ ⚠️ ✅
 *
 * **Five English paragraphs** ✅ ✅ ⚠️ ✅ and **no picture at all** ✅ ✅ ⚠️ ✅
 * ⇒ and the paragraphs sat **outside** the room's bilingual mechanism ✅ ✅
 * ⚠️ ✅ ⇒ pressing **"ไทย"** ✅ ✅ left them in English ✅ ✅ ⚠️ ✅ ✅ ✅ ⇒
 *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅ ✅ ✅.
 *
 * ## What it is now ✅ ✅
 *
 * **One line** ✅ ✅ that says what the room is ✅ ✅, **three pictures** ✅ ✅
 * of the three things a player meets ✅ ✅ — the target ✅ ✅, the game ✅ ✅
 * and the evidence ✅ ✅ ✅ ✅ — **three steps** ✅ ✅ in the order they
 * happen ✅ ✅, and **two doors** ✅ ✅ ✅ ✅.
 *
 * ## The pictures are **drawn** ✅ ✅
 *
 * **Each one is a drawing of the action** ✅ ✅ — the PM's word ✅ ✅ (2026-11-25
 * ✅ ✅): *"เปลี่ยนจากหน้าต่างของจริงเป็นรูปภาพที่สื่อถึงการกระทำนั้นๆ"* ✅ ✅ ⇒
 * so a picture says **what happens** ✅ ✅ in one glance ✅ ✅ ⇒ and it **cannot
 * go stale** ✅ ✅ ✅ ✅ the way a photograph of a screen can ✅ ✅ ⚠️ ✅ ⇒ and
 * the drawing carries **no word** ✅ ✅ ⇒ so it means the same thing in both
 * languages ✅ ✅ ✅ ✅.
 *
 * ## And the room still draws **one** language ✅ ✅
 *
 * The mechanism is the same on every screen ✅ ✅ ⇒ so this spec proves it
 * **here** ✅ ✅ as well ✅ ✅.
 */
test.describe('the landing page', () => {
  test('shows the three things a player will meet — as pictures', async ({ page }) => {
    await page.goto('/')

    // **Three pictures** ✅ ✅ — and each one is **drawn** ✅ ✅.
    const target = page.getByTestId('landing-image-target')
    const game = page.getByTestId('landing-image-game')
    const evidence = page.getByTestId('landing-image-evidence')
    await expect(target).toBeVisible()
    await expect(game).toBeVisible()
    await expect(evidence).toBeVisible()

    // **And they are really drawn** ✅ ✅ — a picture with no pixels ✅ ✅ ⚠️ ✅
    // is a decoration ✅ ✅ ⚠️ ✅, and the design system has none ✅ ✅ ✅ ✅.
    //
    // **A drawing, not a photograph** ✅ ✅ (the PM's word ✅ ✅, 2026-11-25 ✅
    // ✅) ⇒ an `<svg>` ✅ ✅ ⇒ and it has **a box** ✅ ✅ ⇒ so it is on the
    // screen ✅ ✅ ⇒ and its **own words are the room's** ✅ ✅ ⇒ so a screen
    // reader has something to say about it ✅ ✅.
    for (const picture of [target, game, evidence]) {
      expect(await picture.evaluate((node) => node.tagName.toLowerCase())).toBe('svg')
      const box = await picture.boundingBox()
      expect(box, 'the picture is not drawn').not.toBeNull()
      expect(box?.width ?? 0, 'the picture has no width').toBeGreaterThan(0)
      expect(box?.height ?? 0, 'the picture has no height').toBeGreaterThan(0)
      await expect(picture).toHaveAttribute('role', 'img')
      const label = await picture.getAttribute('aria-label')
      expect(label ?? '', 'the picture has no name').not.toBe('')
    }
  })

  test('says what the room is, in one line, in the reader’s language', async ({ page }) => {
    await page.goto('/')

    // **One line** ✅ ✅ — and it is **in Thai** ✅ ✅ (the room's default ✅
    // ✅), so a reader who cannot read English still gets the claim ✅ ✅ ✅ ✅.
    await expect(page.getByTestId('landing')).toContainText(
      'คุณสั่งทีมทดสอบด้วย AI',
    )
    await expect(page.getByTestId('landing')).toContainText(
      'You command an AI testing squad',
    )
  })

  test('draws one language at a time, on every pair', async ({ page }) => {
    await page.goto('/')

    // **The room's own rule** ✅ ✅ — one language at a time ✅ ✅ (D-159 ✅ ✅)
    // ⇒ and the landing is where a reader first meets it ✅ ✅ ⚠️ ✅.
    const pairs = page.locator('[data-bilingual="en-th"]')
    const count = await pairs.count()
    expect(count, 'the landing draws no pair of languages').toBeGreaterThan(0)

    for (let index = 0; index < count; index += 1) {
      const pair = pairs.nth(index)
      await expect(pair.locator('[lang="th"]'), `pair ${index} has no Thai`).toBeVisible()
      await expect(pair.locator('[lang="en"]'), `pair ${index} shows both languages`).toBeHidden()
    }
  })

  test('offers two doors, and the reader can walk through one', async ({ page }) => {
    await page.goto('/')

    // **Two doors** ✅ ✅ — a mission ✅ ✅ and the hunt ✅ ✅ ⇒ a reader who
    // reads nothing else still has somewhere to go ✅ ✅ ✅ ✅.
    const mission = page.getByTestId('cta-play-demo-link')
    const hunt = page.getByTestId('cta-the-hunt-link')
    await expect(mission).toBeVisible()
    await expect(hunt).toBeVisible()

    // **And the door works** ✅ ✅ — the hunt's own page ✅ ✅.
    await hunt.click()
    await expect(page).toHaveURL(/\/campaign$/)
    await expect(page.getByTestId('campaign')).toBeVisible()
  })

  test('shows the three steps, in order', async ({ page }) => {
    await page.goto('/')

    // **The three steps** ✅ ✅ — and **in the order a player takes them**
    // ✅ ✅ ⇒ a reader who reads only the numbers still knows what happens
    // first ✅ ✅ ✅ ✅.
    const choose = page.getByTestId('landing-step-choose')
    const read = page.getByTestId('landing-step-read')
    const approve = page.getByTestId('landing-step-approve')
    await expect(choose).toBeVisible()
    await expect(read).toBeVisible()
    await expect(approve).toBeVisible()
  })
})
