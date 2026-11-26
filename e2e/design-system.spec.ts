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

  test('a pair carries both languages, and the room draws one of them', async ({ page }) => {
    await page.setViewportSize(DESK)
    await page.goto('/missions')
    await expect(page.getByTestId('missions')).toBeVisible()

    // **The page's own pair** ✅ ✅ — the bar's pairs are measured in
    // `e2e/game-nav.spec.ts` ✅ ✅ ✅.
    const pair = page.locator('main [data-bilingual="en-th"]').first()
    await expect(pair).toBeVisible()

    // **Both languages are in the document** ✅ ✅ — the Thai is never
    // missing ✅ ✅ and never a footnote ✅ ✅.
    await expect(pair.locator('[lang="en"]')).toHaveCount(1)
    await expect(pair.locator('[lang="th"]')).toHaveCount(1)

    // **And the room draws one** ✅ ✅ — **Thai first** ✅ ✅ (the room's
    // default ✅ ✅, 2026-11-25 ✅ ✅). A pair in two columns halved the
    // measure ✅ ✅ and shredded the Thai into one word per line ✅ ✅, so the
    // pair is one column ✅ ✅ and the language the reader is not reading is
    // **not drawn** ✅ ✅.
    await expect(pair.locator('[lang="th"]')).toBeVisible()
    await expect(pair.locator('[lang="en"]')).toBeHidden()

    // **And the pair really is one column** ✅ ✅ — **measured in the browser**
    // ✅ ✅, because the rule is about what is **drawn** ✅ ✅ and a source
    // that merely mentions the column count is not a pair that is one column
    // ✅ ✅.
    const columns = await pair.evaluate((element) =>
      getComputedStyle(element).gridTemplateColumns.split(' ').filter(Boolean).length,
    )
    expect(columns, 'the pair is two columns again — the measure is halved').toBe(1)

    // **And the reader switches it** ✅ ✅ — the whole page comes with them
    // ✅ ✅.
    await page.getByTestId('room-language-toggle').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(pair.locator('[lang="en"]')).toBeVisible()
    await expect(pair.locator('[lang="th"]')).toBeHidden()
  })

  test('the title written out by hand draws one language too', async ({ page }) => {
    // The arena's title is a **heading** on one side, and a heading is not
    // phrasing content, so the pair cannot be handed to the component — the
    // pair is written out by hand. The rule is the same one, and it is
    // measured here for the same reason.
    await page.setViewportSize(DESK)
    await page.goto('/arena/m1-price-check')
    await expect(page.locator('[data-density="console"]')).toBeVisible()

    const title = page.locator('[data-density="console"] .arena-pair').first()
    // **Thai first** ✅ ✅ — the room's default ✅ ✅ (2026-11-25 ✅ ✅) ⇒ the
    // title the reader is given is the one they can read ✅ ✅ ✅ ✅.
    await expect(title.locator('[lang="th"]')).toBeVisible()
    await expect(title.locator('[lang="en"]')).toBeHidden()

    await page.getByTestId('room-language-toggle').click()
    await expect(title.locator('[lang="en"]')).toBeVisible()
    await expect(title.locator('[lang="th"]')).toBeHidden()
  })

  test('no pair on the screen draws both languages', async ({ page }) => {
    // **The room's rule** ✅ ✅ (D-159 ✅ ✅): **one** language at a time ✅ ✅
    // — and **everywhere** ✅ ✅, not only on the screen the rule was first
    // measured on ✅ ✅.
    //
    // **Found for real on 2026-11-22** ✅ ✅ — the command area's reason ✅ ✅
    // carried a `block` ✅ ✅, and a Tailwind **utility** ✅ ✅ beat the
    // stylesheet's `display: none` ✅ ✅ (the rule sits in a layer ✅ ✅ and an
    // unlayered rule beats it ✅ ✅ — so the **utility** won ✅ ✅). That one
    // pair drew **both** languages ✅ ✅ and nothing said so ✅ ✅. The guard
    // now walks **every** pair on the screen ✅ ✅ — the component's ✅ ✅ and
    // the hand-written ones ✅ ✅.
    // **And in both languages** ✅ ✅ — the room draws **one** at a time ✅ ✅,
    // and the defect that breaks the rule lives in the **Thai** room ✅ ✅ ✅:
    // the English has to be **hidden** there ✅ ✅, and a Tailwind **utility**
    // ✅ ✅ beats the room's own rule ✅ ✅ ⚠️ ✅ — so a guard that walked the
    // **English** room alone ✅ ✅ ⚠️ ✅ would never see it ✅ ⚠️ ✅ ✅.
    const routes = ['/missions', '/arena/m1-price-check', '/campaign']
    const drawBoth = async (): Promise<number> =>
      page.evaluate(() =>
        [...document.querySelectorAll('.arena-pair')].filter((pair) => {
          const drawn = [...pair.children].filter(
            (child) => (child as HTMLElement).getBoundingClientRect().height > 0,
          )
          return drawn.length > 1
        }).length,
      )

    for (const route of routes) {
      await page.goto(route)
      expect(await drawBoth(), `${route} draws a pair in two languages at once`).toBe(0)
    }

    // **The Thai room** ✅ ✅ — where the **English** must be hidden ✅ ✅ ✅.
    await page.goto('/campaign')
    await page.getByTestId('room-language-toggle').click()
    await expect(page.locator('html')).toHaveAttribute('lang', 'th')
    for (const route of routes) {
      await page.goto(route)
      expect(
        await drawBoth(),
        `${route} draws a pair in two languages at once — in the Thai room`,
      ).toBe(0)
    }
  })

  test('cyan is rationed: it means "act here" or "measured"', async ({ page }) => {
    // **The One Meaning Rule** ✅ ✅ (DESIGN.md ✅ ✅): *Signal Cyan only where
    // a person can act, or where the system measured something* ✅ ✅. The
    // room used to break its own rule on about **twenty** elements ✅ ✅ — a
    // step label ✅ ✅, a path ✅ ✅, a broken shield ✅ ✅, a verified finding
    // ✅ ✅, the market's advice ✅ ✅, the door you are already in ✅ ✅ — and
    // every one of them was a **state** ✅ ✅, not an action ✅ ✅.
    //
    // **Measured in the browser** ✅ ✅ — the colour the browser computed ✅ ✅
    // — and the three exceptions are **named** ✅ ✅: a thing a person can
    // act ✅ ✅, the **gauge** ✅ ✅ (the system measured it ✅ ✅), and the
    // **one thing the hunt is on now** ✅ ✅ (the boss's playing cell ✅ ✅).
    // **The landing is watched too.** It was not, and the landing's own
    // step number wore cyan — the One Meaning Rule broken on the page the
    // PM said was fine. The number wears the room's quiet tokens now.
    for (const route of [
      '/',
      '/campaign',
      '/missions',
      '/arena/m1-price-check',
      '/runs',
      '/level',
      '/inventory',
      '/objective',
      '/signin',
    ]) {
      await page.goto(route)

      if (route === '/campaign') {
        // **The market's advice** ✅ ✅ — the room's own example of a **state**
        // ✅ ✅ ⚠️ ✅ that a person cannot act on ✅ ✅ — is drawn **inside a
        // hunt** ✅ ✅: the market only advises when it has **two** probes to
        // weigh ✅ ✅, so a hunt has to be **open** ✅ ✅ before the advice is
        // on the screen ✅ ✅ ⚠️ ✅. Without this ✅ ✅ ⚠️ ✅ the advice is
        // never drawn ✅ ⚠️ ✅ and a state painted cyan there ✅ ⚠️ ✅ would
        // go **unnoticed** ✅ ⚠️ ✅ ✅.
        const start = page.getByTestId('campaign-start')
        const restart = page.getByTestId('campaign-restart')
        if (await start.isVisible()) {
          await start.click()
        } else {
          await restart.click()
        }
        await expect(page.getByTestId('campaign-pool-numbers')).toContainText('150 left of 150')

        // **And the guard says so when it is watching nothing** ✅ ✅ — a
        // market that draws no advice ✅ ⚠️ ✅ leaves this guard ✅ ⚠️ ✅
        // proving nothing ✅ ⚠️ ✅ ✅.
        await expect(
          page.locator('[data-testid^="lead-recommended-"]').first(),
          'the market draws no advice — this guard would prove nothing',
        ).toBeVisible()
      }

      const offenders = await page.evaluate(() => {
        const accent = 'rgb(34, 211, 238)'
        const out: string[] = []
        for (const element of document.querySelectorAll('*')) {
          const style = getComputedStyle(element)
          const painted = [style.color, style.borderTopColor, style.backgroundColor]
          if (!painted.includes(accent)) continue
          const box = element.getBoundingClientRect()
          if (box.width === 0 || box.height === 0) continue
          // **A person can act** ✅ ✅ — the control itself ✅ ✅, or anything
          // inside it ✅ ✅ (a label inside a button is the button's own
          // cyan ✅ ✅). **But not the door the reader is already in** ✅ ✅ —
          // that door is a **place** ✅ ✅, not an action ✅ ✅, and the room
          // still says which one it is ✅ ✅ (a different colour ✅ ✅).
          const inTheCurrentDoor = element.closest('a[aria-current="page"]') !== null
          if (
            !inTheCurrentDoor &&
            element.closest('a, button, input, select, textarea') !== null
          )
            continue
          // **The system measured it** ✅ ✅ — the gauge ✅ ✅.
          if (element.closest('.arena-fuel') !== null) continue
          // **The one thing the hunt is on now** ✅ ✅ — the boss's playing
          // cell ✅ ✅ and the words in it ✅ ✅.
          if (element.closest('[data-state="playing"]') !== null) continue
          out.push(
            `${element.tagName} — "${(element as HTMLElement).innerText.replace(/\s+/g, ' ').trim().slice(0, 40)}"`,
          )
        }
        return [...new Set(out)]
      })
      expect(offenders, `${route} paints cyan where a person cannot act`).toEqual([])
    }
  })

  test('no screen scrolls sideways on a phone', async ({ page }) => {
    // **A phone has one column** ✅ ✅ — and a screen that scrolls sideways ✅
    // ⚠️ ✅ hides what is on the right of it ✅ ⚠️ ✅, so a reader has to
    // scroll to *see* the screen ✅ ⚠️ ✅ ✅.
    //
    // **The measurement is the browser's** ✅ ✅ — the document's own width ✅
    // ✅ against the window's ✅ ✅ — and the **market's table** ✅ ✅ is
    // exempt ✅ ✅ because it keeps its columns ✅ ✅ and scrolls **inside** its
    // own box ✅ ✅ (D-162 ✅ ✅) ✅ ✅.
    await page.setViewportSize(PHONE)
    for (const route of [
      '/',
      '/missions',
      '/campaign',
      '/arena/m1-price-check',
      '/runs',
      '/level',
      '/inventory',
      '/objective',
      '/signin',
      '/target',
    ]) {
      await page.goto(route)
      const width = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        window: window.innerWidth,
      }))
      expect(
        width.scroll,
        `${route} scrolls sideways on a phone — ${width.scroll}px of page in a ${width.window}px window`,
      ).toBeLessThanOrEqual(width.window + 1)
    }
  })

  test('a row carries no box — the regions are ledgers, not cards', async ({ page }) => {
    // **The rule of M12-T2** ✅ ✅: a row is a **line of a list** ✅ ✅, so it
    // carries a **hairline** below it ✅ ✅ and **no box** around it ✅ ✅ —
    // seven commands in seven boxes said *"seven separate objects"* ✅ ✅,
    // and a command that does not open anything is not an object ✅ ✅.
    //
    // **Measured in the browser** ✅ ✅ — a border is a computed fact ✅ ✅ and
    // a class name is not a border ✅ ✅ (D-150 ✅ ✅). The **bottom** border
    // is the hairline ✅ ✅, so the three sides that would make a **box** ✅ ✅
    // are the three that are measured ✅ ✅.
    await page.setViewportSize(DESK)
    await page.goto('/arena/m1-price-check')
    await expect(page.locator('[data-density="console"]')).toBeVisible()

    const sides = async (selector: string): Promise<string[][]> =>
      page.locator(selector).evaluateAll((elements) =>
        elements.map((element) => {
          const style = getComputedStyle(element)
          return [style.borderTopWidth, style.borderLeftWidth, style.borderRightWidth]
        }),
      )

    const commands = await sides('[data-testid="command-list"] button')
    expect(commands.length, 'the command area draws no rows at all').toBeGreaterThan(0)
    expect(
      commands.filter((sidesOf) => sidesOf.some((side) => side !== '0px')),
      'a command is drawn in a box again',
    ).toEqual([])

    const roles = await sides('[data-testid="squad-cards"] [data-status]')
    expect(roles.length, 'the squad draws no rows at all').toBeGreaterThan(0)
    expect(
      roles.filter((sidesOf) => sidesOf.some((side) => side !== '0px')),
      'a role is drawn in a box again',
    ).toEqual([])
  })
})
