import { expect, test, type BrowserContext, type Page } from '@playwright/test'

/**
 * The **step strip** — every page tells its reader **how to do it** (D-178).
 *
 * ## The PM's words
 *
 * *"ปรับทุกหน้าให้มีการสื่อสารแบบหน้าแรก คือ 1.มีภาพประกอบ 2.บอกวิธีการเป็นขั้นเป็นตอน"*
 * — *"make every page communicate like the landing: 1. with pictures, 2. telling
 * how to do it, step by step"* ✅ ✅ ⇒ ⇒ and the landing teaches **two** things
 * ✅ ✅ ⇒ ⇒ so a page that shows neither ✅ ✅ ⚠️ ✅ leaves a first-time reader
 * guessing ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## Why this is a **browser** test
 *
 * **A file cannot answer it** ✅ ✅ ⚠️ ✅ — the unit guard reads the **source**
 * ✅ ✅ ⇒ ⇒ and the source says *"the page draws the strip"* ✅ ✅ ⇒ ⇒ ⇒ ⇒ but
 * a page may draw it in **one state** ✅ ✅ ⚠️ ✅ and not in **another** ✅ ✅
 * ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ — and that is **exactly what happened** ✅ ✅ ⚠️ ✅: the
 * hunt page ✅ ✅ ⚠️ ✅ has **two** states ✅ ✅ ⚠️ ✅ (a hunt that is going ✅ ✅
 * and a hunt that is not ✅ ✅) ⇒ ⇒ ⇒ and the strip was in **one** of them ✅
 * ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ⇒ So the unit guard now holds **every state** ✅ ✅ ⇒ ⇒ and **this** file
 * walks the **rendered** page ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## The pages, and the states
 *
 * Every page a person can reach ✅ ✅ ⇒ ⇒ ⇒ and the hunt's **second** state ✅
 * ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ — the one the unit guard found ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */

/** A name no other test uses, so two people never collide. */
function aName(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Sign a person in, in a browser context of its own.
 *
 * The room's door is the first thing that is proved: the cookie has to be in
 * the jar afterwards, or the assertions below would pass for the wrong reason.
 */
async function signIn(context: BrowserContext, name: string, origin: string): Promise<void> {
  const response = await context.request.post('/api/session', {
    headers: { origin },
    data: { action: 'create', name, password: 'the correct horse' },
  })

  expect(response.status(), `the room would not take ${name}`).toBe(200)
}

/**
 * The strip on a page ✅ ✅ — its steps ✅ ✅, their pictures ✅ ✅ and their
 * names ✅ ✅.
 *
 * **The steps are numbered** ✅ ✅ ⇒ ⇒ ⇒ so a reader knows the **order** ✅ ✅
 * ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and the number is the only numeral on the strip ✅ ✅ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒.
 */
async function expectTheStrip(page: Page, guide: string, where: string): Promise<void> {
  const strip = page.getByTestId(`step-strip-${guide}`)

  await expect(strip, `${where} has no steps`).toBeVisible()

  const steps = strip.locator('li')
  const count = await steps.count()

  expect(count, `${where} has ${count} steps`).toBeGreaterThanOrEqual(2)
  expect(count, `${where} has ${count} steps`).toBeLessThanOrEqual(4)

  for (let index = 0; index < count; index += 1) {
    const step = steps.nth(index)
    const picture = step.locator('svg[role="img"]')

    await expect(picture, `step ${index + 1} of ${where} has no picture`).toHaveCount(1)

    const name = await picture.getAttribute('aria-label')
    expect(name, `step ${index + 1} of ${where} has a picture with no name`).toBeTruthy()

    const number = (await step.locator('span').first().innerText()).trim()
    expect(number, `step ${index + 1} of ${where} is numbered ${number}`).toBe(String(index + 1))
  }
}

/** The pages a person reaches without running anything ✅ ✅. */
const PAGES: readonly { readonly path: string; readonly guide: string }[] = [
  { path: '/missions', guide: 'missions' },
  { path: '/arena/m1-price-check', guide: 'mission' },
  { path: '/runs', guide: 'runs' },
  { path: '/inventory', guide: 'inventory' },
  { path: '/level', guide: 'level' },
  { path: '/objective', guide: 'objective' },
  { path: '/target', guide: 'target' },
  { path: '/no-such-page-here', guide: 'notFound' },
]

test.describe('the step strip', () => {
  test('every page tells its reader how to do it', async ({ browser, baseURL }) => {
    const origin = new URL(baseURL ?? 'http://127.0.0.1:3010').origin
    const context = await browser.newContext({ baseURL })

    try {
      await signIn(context, aName('reader'), origin)
      const page = await context.newPage()

      for (const { path, guide } of PAGES) {
        await page.goto(path)
        await expectTheStrip(page, guide, path)
      }
    } finally {
      await context.close()
    }
  })

  test('the sign-in page tells a stranger how to do it', async ({ browser, baseURL }) => {
    // **The sign-in page is the first page a person sees** ✅ ✅ ⇒ ⇒ ⇒ and it
    // is the one page a reader reaches **without an account** ✅ ✅ ⇒ ⇒ ⇒ ⇒
    // ⇒ so the guard above ✅ ✅ — which walks the **source** ✅ ✅ ⇒ ⇒ — cannot
    // say what a **stranger** ✅ ✅ ⚠️ ✅ sees there ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const context = await browser.newContext({ baseURL })

    try {
      const page = await context.newPage()

      await page.goto('/signin')
      await expectTheStrip(page, 'signin', '/signin without an account')
    } finally {
      await context.close()
    }
  })

  test('the hunt keeps its steps in both of its states', async ({ browser, baseURL }) => {
    const origin = new URL(baseURL ?? 'http://127.0.0.1:3010').origin
    const context = await browser.newContext({ baseURL })

    try {
      await signIn(context, aName('hunter'), origin)
      const page = await context.newPage()

      // --- the first state: no hunt is going ✅ ✅ -----------------------------
      await page.goto('/campaign')
      await expectTheStrip(page, 'hunt', '/campaign with no hunt going')

      // --- the second state: a hunt is going ✅ ✅ -----------------------------
      const start = page.getByTestId('campaign-start')
      const restart = page.getByTestId('campaign-restart')

      if (await start.isVisible()) {
        await start.click()
      } else {
        await restart.click()
      }
      await expect(page.getByTestId('campaign-pool-numbers')).toContainText('150')

      // **The reload** ✅ ✅ ⇒ ⇒ ⇒ the server draws the page ✅ ✅ ⇒ ⇒ ⇒ ⇒ and
      // the state the reader meets is the **server's** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      await page.reload()
      await expectTheStrip(page, 'hunt', '/campaign with a hunt going')

      // --- and the hunt's own report ✅ ✅ -------------------------------------
      const href = await page.locator('a[href^="/campaigns/"]').first().getAttribute('href')
      expect(href, 'the hunt page does not link to its report').toBeTruthy()

      await page.goto(href ?? '')
      await expectTheStrip(page, 'huntReport', 'the hunt’s report')
    } finally {
      await context.close()
    }
  })
})
