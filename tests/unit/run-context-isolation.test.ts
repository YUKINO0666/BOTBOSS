import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright'

import { server, reset } from '../../demo/server.mjs'
import { findFreshnessBreaches, findSharedState } from '@/domain/runs/isolation'
import { RunBrowser } from '@/runner/browser/run-context'

/**
 * Two runs, one browser, one site — and neither can see the other.
 *
 * This is the test M2-T3 is verified by. It uses the real demo store rather
 * than a stub, because the thing that leaks between runs is a **session
 * cookie**: the store issues `session=<uuid>` and shows "Signed in as …"
 * only to a browser that holds it. A fake cookie jar would prove nothing
 * about whether the runner's contexts are really separate.
 *
 * The failure this guards against is not a crash. It is a *lie*: a run that
 * reports "the site was signed in" when it never signed in, because it
 * inherited the previous run's session. A finding that cannot be reproduced
 * from a clean browser is not a finding.
 */

let base = ''
let browser: Browser
let runBrowser: RunBrowser

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('the demo store did not bind')
  base = `http://127.0.0.1:${address.port}`

  browser = await chromium.launch()
  runBrowser = new RunBrowser(browser)
}, 60_000)

afterAll(async () => {
  await runBrowser?.closeAll()
  await browser?.close()
  await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())))
})

beforeEach(() => {
  reset()
})

afterEach(async () => {
  // Each test starts from a browser that holds no contexts, so a run id can
  // be reused across tests without the registry refusing it.
  await runBrowser.closeAll()
})

/**
 * Sign up on the demo store, so the browser holds a session cookie.
 *
 * @param context the run's browser context
 * @param email the address to register
 */
async function signUp(context: BrowserContext, email: string) {
  const page = await context.newPage()
  await page.goto(`${base}/signup`)
  await page.fill('#name', 'Runner')
  await page.fill('#email', email)
  await page.fill('#password', 'a-long-enough-password')
  await page.click('button[type="submit"]')
  await page.waitForLoadState('domcontentloaded')
  return page
}

/**
 * The text of the whole page.
 *
 * @param page the page to read
 */
async function bodyText(page: Page) {
  return page.locator('body').innerText()
}

describe('two runs against one site', () => {
  it(
    'cannot see each other',
    async () => {
      // The first run signs in, so it holds a session cookie.
      const first = await runBrowser.openContext('run-1')
      const firstPage = await signUp(first.context, 'runner-one@example.com')

      expect(await bodyText(firstPage)).toContain('Signed in as')
      const firstCookies = await first.context.cookies()
      expect(firstCookies.some((cookie) => cookie.name === 'session')).toBe(true)

      // The second run starts from nothing.
      const second = await runBrowser.openContext('run-2')
      const secondSnapshot = await second.snapshot()

      expect(findFreshnessBreaches(secondSnapshot)).toEqual([])
      expect(findSharedState(await first.snapshot(), secondSnapshot)).toEqual([])

      // And it is not signed in, at the store itself — not merely missing a
      // cookie in a jar somewhere.
      const secondPage = await second.context.newPage()
      await secondPage.goto(base)
      const text = await bodyText(secondPage)
      expect(text).toContain('Sign in')
      expect(text).not.toContain('Signed in as')

      const secondCookies = await second.context.cookies()
      expect(secondCookies.some((cookie) => cookie.name === 'session')).toBe(false)
    },
    60_000,
  )

  it(
    'do not disturb each other',
    async () => {
      // The first run signs in, the second run opens a page — and the first
      // run's session is untouched. Two contexts, one browser, no shared
      // cookie jar.
      const first = await runBrowser.openContext('run-1')
      const firstPage = await signUp(first.context, 'runner-three@example.com')

      const second = await runBrowser.openContext('run-2')
      const secondPage = await second.context.newPage()
      await secondPage.goto(base)

      expect(await bodyText(firstPage)).toContain('Signed in as')
      expect(await bodyText(secondPage)).not.toContain('Signed in as')
    },
    60_000,
  )

  it(
    'leave nothing behind when they end',
    async () => {
      const first = await runBrowser.openContext('run-1')
      await signUp(first.context, 'runner-four@example.com')
      await first.close()

      const next = await runBrowser.openContext('run-3')
      const snapshot = await next.snapshot()

      expect(findFreshnessBreaches(snapshot)).toEqual([])
      expect((await next.context.cookies()).length).toBe(0)
    },
    60_000,
  )
})
