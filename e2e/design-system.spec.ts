import { expect, test, type Page } from '@playwright/test'

/**
 * The design system's rules, as the browser computes them.
 *
 * ## What this file is for
 *
 * The design pass of 2026-11-07 closed four deviations — the console's
 * density on a phone, the weight of prose, the fuel gauge and the two
 * languages standing together — and left **no guard** behind. This file is
 * the rendered half of the guard: it measures what the browser actually
 * computes, so a rule that is written down but **not honoured** is caught.
 *
 * The source-level half is `tests/unit/design-system.test.ts`. The two are
 * kept apart on purpose:
 *
 * - The **unit** file says where the rules are written down and who uses
 *   them. It cannot tell a reader that the browser ignored one.
 * - This file says what the browser did. It cannot tell a reader *which*
 *   rule was broken — and a page that looks almost right hides a rule that
 *   stopped working, because the difference is a number of pixels.
 *
 * ## The rules, as they are measured here
 *
 * 1. **The console steps its type up on a phone** — 12 becomes 14 and 14
 *    becomes 16 below the wide breakpoint, and only inside the console.
 * 2. **Prose is regular, a label is semibold, a title is bold** — 400, 600
 *    and 700, and nothing else.
 * 3. **A pair stands beside its translation** — two columns of the same
 *    measure on a desk, one column on a phone.
 *
 * ## Why the pages are the ones this file visits
 *
 * `/missions` and `/arena/m1-price-check` are the two screens the existing
 * suite already opens without signing in, and between them they carry every
 * shape the rules apply to: the console (`data-density="console"`), the
 * component's own pair (`data-bilingual="en-th"`) and the **hand-written**
 * one (a heading cannot live inside the pair's `span`, so the arena's title
 * writes the grid out by hand).
 *
 * ## What this file does not measure
 *
 * **The fuel gauge.** It is drawn in two places, and both need something
 * else to be true first — a run in flight, or a hunt going — so an
 * assertion here would depend on another session's state and would be flaky
 * by construction. The gauge is held by the unit file instead, which renders
 * the component itself and measures what it produces.
 *
 * ## Why this file is a test and not a note
 *
 * Rule 9: *a check that cannot fail is not a check.* The three rendered
 * rules are proved against the real thing by
 * `tools/proofs/design-mutation-proof.py` — **M2017**, **M2018** and
 * **M2019** — each of which breaks one of them on purpose and shows this
 * file going red.
 */

/** A desk: the width the working screens were drawn for. */
const DESK = { width: 1440, height: 1000 }

/** A phone: narrow enough that the console steps its type up. */
const PHONE = { width: 390, height: 844 }

/**
 * The size of the console's two sizes, measured by the browser.
 *
 * **A probe, not a hunt for a real element**: the rule is about the *scale*,
 * not about which elements happen to use it, and an element that is renamed
 * tomorrow would make this file fail for a reason that is not the rule. So
 * the probe is put inside the console the page really has, and it is taken
 * out again in the same turn — nothing is left behind, and no render can
 * land in the middle of the measurement.
 */
async function consoleTypeSizes(page: Page): Promise<{ xs: number; sm: number }> {
  return page.evaluate(() => {
    const host = document.querySelector<HTMLElement>('[data-density="console"]')
    if (host === null) return { xs: 0, sm: 0 }

    const probe = document.createElement('div')
    const xs = document.createElement('span')
    xs.className = 'text-xs'
    const sm = document.createElement('span')
    sm.className = 'text-sm'
    probe.append(xs, sm)
    host.append(probe)

    const size = (element: HTMLElement): number =>
      Math.round(Number.parseFloat(getComputedStyle(element).fontSize))
    const sizes = { xs: size(xs), sm: size(sm) }
    probe.remove()
    return sizes
  })
}

/** Where a pair's two halves sit, and how wide they are. */
type PairGeometry = {
  /** Was there a pair with two halves at all? */
  found: boolean
  /** Do the two halves share a top edge and stand side by side? */
  sideBySide: boolean
  /** Does the second half sit below the first? */
  stacked: boolean
  /** The width of the first half. */
  leftWidth: number
  /** The width of the second half. */
  rightWidth: number
}

/**
 * Measure a pair.
 *
 * **The first pair with two halves** — a pair whose Thai is empty would have
 * no width to compare, and a page that has one is not a page that broke the
 * rule.
 *
 * **The fallback is written inside the callback**: a function handed to
 * `page.evaluate` runs in the browser and cannot see anything the test
 * process holds, so an empty answer has to be built there.
 */
async function pairGeometry(page: Page, selector: string): Promise<PairGeometry> {
  return page.evaluate((sel) => {
    const nothing = {
      found: false,
      sideBySide: false,
      stacked: false,
      leftWidth: 0,
      rightWidth: 0,
    }
    const pairs = Array.from(document.querySelectorAll<HTMLElement>(sel))
    const pair = pairs.find((element) => element.children.length === 2)
    if (pair === undefined) return nothing

    const first = pair.children[0]
    const second = pair.children[1]
    if (first === undefined || second === undefined) return nothing

    const a = first.getBoundingClientRect()
    const b = second.getBoundingClientRect()
    return {
      found: true,
      sideBySide: Math.abs(a.top - b.top) < 1 && b.left > a.left,
      stacked: b.top > a.top + 1,
      leftWidth: Math.round(a.width),
      rightWidth: Math.round(b.width),
    }
  }, selector)
}

/** The weights the rule names, measured on the page. */
async function weights(page: Page): Promise<{ body: string; label: string; title: string }> {
  return page.evaluate(() => {
    const label = document.querySelector<HTMLElement>('.font-semibold')
    const title = document.querySelector<HTMLElement>('.font-bold')
    return {
      body: getComputedStyle(document.body).fontWeight,
      label: label === null ? '' : getComputedStyle(label).fontWeight,
      title: title === null ? '' : getComputedStyle(title).fontWeight,
    }
  })
}

test.describe('the design system, rendered', () => {
  test('the console steps its type up on a phone and keeps it on a desk', async ({ page }) => {
    await page.setViewportSize(DESK)
    await page.goto('/arena/m1-price-check')

    // The console is the arena's own `<main>`; the waiting state that stands
    // in for it while the store is fetched is not one.
    await expect(page.locator('[data-density="console"]')).toBeVisible()

    const desk = await consoleTypeSizes(page)
    expect(desk.xs, 'the label is 12 pixels on a desk').toBe(12)
    expect(desk.sm, 'the prose is 14 pixels on a desk').toBe(14)

    await page.setViewportSize(PHONE)
    const phone = await consoleTypeSizes(page)
    expect(phone.xs, 'the label steps up to 14 pixels on a phone').toBe(14)
    expect(phone.sm, 'the prose steps up to 16 pixels on a phone').toBe(16)
  })

  test('prose is regular, a label is semibold and a title is bold', async ({ page }) => {
    await page.goto('/missions')
    await expect(page.getByTestId('missions')).toBeVisible()

    const found = await weights(page)
    expect(found.body, 'prose is regular').toBe('400')
    expect(found.label, 'a label is semibold').toBe('600')
    expect(found.title, 'a title is bold').toBe('700')
  })

  test("a pair stands beside its translation on a desk and stacks on a phone", async ({ page }) => {
    await page.setViewportSize(DESK)
    await page.goto('/missions')
    await expect(page.getByTestId('missions')).toBeVisible()

    // **The page's own pair, not the chrome's** ✅ — the shared navigation
    // bar (D-145 ✅) is drawn by the layout ✅ ✅, so it stands above every
    // page ✅ ✅, and the first pair on the page is now the bar's ✅ ✅. The
    // rule this file measures is the page's ✅ — the bar's own pairs are
    // measured in `e2e/game-nav.spec.ts` ✅ ✅ ✅.
    const desk = await pairGeometry(page, 'main [data-bilingual="en-th"]')
    expect(desk.found, 'the page holds no pair at all').toBe(true)
    expect(desk.sideBySide, 'the two halves do not stand side by side on a desk').toBe(true)
    expect(
      Math.abs(desk.leftWidth - desk.rightWidth),
      'the two halves are not columns of the same measure',
    ).toBeLessThanOrEqual(1)

    await page.setViewportSize(PHONE)
    const phone = await pairGeometry(page, 'main [data-bilingual="en-th"]')
    expect(phone.found).toBe(true)
    expect(phone.stacked, 'the Thai does not sit under the English on a phone').toBe(true)
  })

  test('the title written out by hand stands beside its translation too', async ({ page }) => {
    // The arena's title is a **heading** on one side, and a heading is not
    // phrasing content, so the pair cannot be handed to the component — the
    // grid is written out by hand. The rule is the same one, and it is
    // measured here for the same reason.
    await page.setViewportSize(DESK)
    await page.goto('/arena/m1-price-check')
    await expect(page.locator('[data-density="console"]')).toBeVisible()

    const desk = await pairGeometry(page, '[data-density="console"] .arena-pair')
    expect(desk.found, 'the title holds no pair at all').toBe(true)
    expect(desk.sideBySide, 'the two halves do not stand side by side on a desk').toBe(true)

    await page.setViewportSize(PHONE)
    const phone = await pairGeometry(page, '[data-density="console"] .arena-pair')
    expect(phone.found).toBe(true)
    expect(phone.stacked, 'the Thai does not sit under the English on a phone').toBe(true)
  })
})
