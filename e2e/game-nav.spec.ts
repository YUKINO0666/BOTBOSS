import { expect, test, type Page } from '@playwright/test'

/**
 * The arena's **shared navigation bar** (GAME.md §7.9, D-145).
 *
 * The PM's row: *"no screen has a shared navigation bar — every screen has to
 * be reached from its own link."* The bar lives in the root layout, so every
 * screen carries the same four doors — the hunt, the missions, the level and
 * the player's own things.
 *
 * ## Why this cannot be a unit test
 *
 * The rules of the bar are proved in `tests/unit/game-nav.test.ts` — the
 * doors are one list, the hunt's Thai is the vocabulary's word, the layout
 * draws the bar, and the bar follows the design's own rules for a link. What
 * only the browser can show is the **wiring**: that the bar is really on the
 * screen, that its links really walk to their screens, and that the hit area
 * the design asks for is really **24 pixels tall** in the layout the browser
 * computed — a rule written in a class name is not a rule a finger can feel.
 *
 * ## The screens walked here
 *
 * `/missions` and `/inventory` are two screens of different shapes — the
 * catalogue of the game's missions and the player's own things — and the walk
 * from one to another is the bar's own journey.
 *
 * ## The e2e server runs in **local** mode
 *
 * On loopback the machine is the perimeter, so the arena does not demand a
 * sign-in (D-025). The bar is the same either way: it is drawn by the layout,
 * and the layout is the layout.
 */

/** A desk: the width the working screens were drawn for. */
const DESK = { width: 1440, height: 1000 }

/** A phone: narrow enough that a pair stacks. */
const PHONE = { width: 390, height: 844 }

/** The four doors, and the screen each one leads to. */
const DOORS = [
  { id: 'hunt', path: '/campaign' },
  { id: 'missions', path: '/missions' },
  { id: 'level', path: '/level' },
  { id: 'inventory', path: '/inventory' },
] as const

/** The bar's own box, as the browser computed it. */
async function boxOf(page: Page, id: string): Promise<{ width: number; height: number } | null> {
  return page.getByTestId(`game-nav-${id}`).boundingBox()
}

/**
 * **Which** of a door's two halves the browser actually drew.
 *
 * **The rule of the design system** (2026-11-22 ✅ ✅): the room draws **one**
 * language at a time ✅ ✅ — a pair in two columns halved the measure ✅ ✅ and
 * shredded the Thai into one word per line ✅ ✅ — so a door's pair carries
 * **both** languages ✅ ✅ and **one** of them is drawn ✅ ✅.
 *
 * **Only the browser can say which** ✅ ✅ — a language that is not drawn has
 * no height ✅ ✅ — so the guard measures it here ✅ ✅ rather than reading
 * the source ✅ ✅.
 */
async function drawnSide(page: Page, id: string): Promise<'en' | 'th' | 'none'> {
  return page.evaluate((testid) => {
    const link = document.querySelector<HTMLElement>(`[data-testid="game-nav-${testid}"]`)
    const pair = link?.querySelector<HTMLElement>('[data-bilingual="en-th"]')
    if (pair === undefined || pair === null) return 'none'
    const drawn = [...pair.children].filter(
      (child) => (child as HTMLElement).getBoundingClientRect().height > 0,
    )
    if (drawn.length !== 1) return 'none'
    const lang = (drawn[0] as HTMLElement).getAttribute('lang')
    return lang === 'en' || lang === 'th' ? lang : 'none'
  }, id)
}

test.describe("the arena's doors", () => {
  test('are on the screen, and a door walks to its screen', async ({ page }) => {
    // --- the first screen ---------------------------------------------------
    await page.goto('/missions')

    const bar = page.getByTestId('game-nav')
    await expect(bar, 'the bar is not on the screen').toBeVisible()

    for (const door of DOORS) {
      await expect(
        page.getByTestId(`game-nav-${door.id}`),
        `the bar does not carry "${door.id}"`,
      ).toBeVisible()
    }

    // **The hunt is first** ✅ — the bar that starts with the thing the
    // player came for is a bar that says what the game is ✅.
    await expect(bar.locator('a').first()).toHaveAttribute('data-testid', 'game-nav-hunt')

    // **The Thai is marked as Thai** ✅ — a screen reader reads it in Thai,
    // and the browser breaks Thai lines where Thai breaks them ✅.
    await expect(
      page.getByTestId('game-nav-hunt').locator('[lang="th"]'),
    ).toHaveText('การล่าคืน')

    // **The hit area is really 24 pixels** ✅ — the design asks for it, and
    // the browser is the only one who can measure it ✅.
    const hunt = await boxOf(page, 'hunt')
    expect(hunt, 'the bar did not lay the hunt door out').not.toBeNull()
    expect(hunt?.height ?? 0, 'a door is too small for a thumb').toBeGreaterThanOrEqual(24)

    // --- a second screen, and the same bar ---------------------------------
    await page.goto('/inventory')
    await expect(page.getByTestId('game-nav'), 'the second screen has no bar').toBeVisible()
    for (const door of DOORS) {
      await expect(
        page.getByTestId(`game-nav-${door.id}`),
        `the second screen does not carry "${door.id}"`,
      ).toBeVisible()
    }

    // --- and a door walks --------------------------------------------------
    await page.getByTestId('game-nav-hunt').click()
    await expect(page).toHaveURL(/\/campaign$/)
    // **The bar is there on the screen it walked to** ✅ — the bar is not a
    // decoration of one page ✅ ✅.
    await expect(page.getByTestId('game-nav')).toBeVisible()
  })

  test('a door draws one language, and the reader switches it', async ({
    page,
  }) => {
    await page.setViewportSize(DESK)
    await page.goto('/missions')
    await expect(page.getByTestId('game-nav')).toBeVisible()

    // **The room draws ONE language** ✅ ✅ — **the Thai** ✅ ✅ (the room's
    // default ✅ ✅, 2026-11-25 ✅ ✅), and the English ✅ ✅ is in the
    // document ✅ ✅ but **not drawn** ✅ ✅.
    expect(await drawnSide(page, 'hunt'), 'the door does not draw exactly one language').toBe('th')

    // **And the reader switches** ✅ ✅ — the bar is on every screen ✅ ✅, so
    // the switch is on every screen ✅ ✅.
    await page.getByTestId('room-language-toggle').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    expect(await drawnSide(page, 'hunt'), 'the door did not come with the reader').toBe('en')

    await page.setViewportSize(PHONE)
    expect(await drawnSide(page, 'hunt'), 'the phone draws another language').toBe('en')

    // **And the bar is a bar** ✅ — the doors wrap, and the bar does not eat
    // the screen ✅. The number is measured, not asserted to a constant ✅ —
    // a phone's width is not a fact this file gets to decide ✅ ✅.
    const bar = await page.getByTestId('game-nav').boundingBox()
    const screen = page.viewportSize()
    expect(bar, 'the browser did not lay the bar out').not.toBeNull()
    expect(
      (bar?.height ?? 0) / (screen?.height ?? 1),
      'the bar takes more than half of a phone screen',
    ).toBeLessThan(0.35)
  })

  test('the bar says which door you are in', async ({ page }) => {
    await page.goto('/missions')

    const current = page.getByTestId('game-nav-missions')
    const other = page.getByTestId('game-nav-hunt')

    // **The current door says so** ✅ ✅ — and only it ✅ ✅.
    await expect(current).toHaveAttribute('aria-current', 'page')
    await expect(other).not.toHaveAttribute('aria-current', 'page')

    // **And the current door is the one that is lit** ✅ ✅ — the browser's own
    // colours ✅ ✅, not a class name we hoped for ✅ ✅.
    const currentColour = await current.evaluate((element) => getComputedStyle(element).color)
    const otherColour = await other.evaluate((element) => getComputedStyle(element).color)
    expect(currentColour, 'the door you are in is not marked by colour').not.toBe(otherColour)
  })
})
