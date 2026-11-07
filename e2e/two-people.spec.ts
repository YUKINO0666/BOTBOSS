import { expect, test, type BrowserContext, type Page } from '@playwright/test'

import { NOT_FOUND_COPY } from '../src/domain/arena/not-found'

/**
 * The pages are per person (M8-T5, D-071).
 *
 * The plan's verification for this task is one sentence: *"two signed-in
 * people, two hunts, and neither page shows the other's."* This file is that
 * sentence, against the **running** arena — two real people, two real cookie
 * jars, two real hunts, and a real browser driving the real shop.
 *
 * ## Why this cannot be a unit test
 *
 * The rows were already scoped by M8-T2, and the unit tests prove that. What
 * only the browser can prove is the **page**: the hunt a person sees, the
 * report they may open, and the two read routes the evidence panel polls and
 * points at. A page that rendered somebody else's hunt would be a leak that
 * no repository test can see, because the page is built from rows that were
 * handed to it.
 *
 * ## The e2e server runs in **local** mode
 *
 * On loopback the machine is the perimeter, so the arena does not demand a
 * sign-in. That does not weaken this file: a **signed-in** person is a real
 * person in either mode (`personForCookie` asks the cookie first), so the two
 * people here are two people with two scopes of their own, and the pages they
 * see are the pages the room would show them.
 *
 * ## The shop is one world per visitor (D-079)
 *
 * Two people's hunts are two shops, so one person's wave cannot move the
 * other's basket. The store is still reset around the waves this file runs,
 * because it is a good citizen and the shop is shared.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** The price raid's probe: it finds the seeded pricing defect. */
const PRICE_PROBE = 'price-one-line-total'

/** The run opens a browser of its own; it is not quick. */
const RUN_TIMEOUT = 120_000

/** A name no other test uses, so two people never collide. */
function aName(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * Sign a person in, in a browser context of its own.
 *
 * The room's door is the first thing that is proved: the cookie has to be in
 * the jar afterwards, or both "people" would be the local operator and every
 * assertion below would pass for the wrong reason.
 */
async function signIn(context: BrowserContext, name: string, origin: string): Promise<void> {
  const response = await context.request.post('/api/session', {
    headers: { origin },
    data: { action: 'create', name, password: 'the correct horse' },
  })

  expect(response.status(), `the room would not take ${name}`).toBe(200)

  const who = await context.request.get('/api/session')
  expect(who.status()).toBe(200)
  const body = (await who.json()) as { person?: { name?: string } | null }
  expect(body.person?.name, `${name} did not really sign in`).toBe(name)
}

/**
 * Ask a route the way the page asks it.
 *
 * The read routes guard themselves with the browser's own words about where
 * the request came from (`Sec-Fetch-Site`), so the request is made **from the
 * page** and not from a test-side HTTP client that would carry none of them.
 */
async function ask(page: Page, path: string): Promise<{ status: number; body: string }> {
  return page.evaluate(async (url) => {
    const response = await fetch(url, { cache: 'no-store' })
    return { status: response.status, body: await response.text() }
  }, path)
}

/**
 * The hunt's own name, as the page knows it.
 *
 * The hunt's live scope is published under its id, and the page's own link to
 * the hunt's report carries that id — so the test reads it from the page
 * rather than inventing one.
 */
async function huntId(page: Page): Promise<string> {
  const href = await page.locator('a[href^="/campaigns/"]').first().getAttribute('href')
  return href?.split('/').pop() ?? ''
}

/** Open a hunt, and wait until the page says the pool is there. */
async function openTheHunt(page: Page): Promise<void> {
  await page.goto('/campaign')

  const start = page.getByTestId('campaign-start')
  const restart = page.getByTestId('campaign-restart')

  await expect(start.or(restart)).toBeVisible()
  if (await start.isVisible()) {
    await start.click()
  } else {
    await restart.click()
  }

  await expect(page.getByTestId('campaign-pool-numbers')).toContainText('150 left of 150')
}

/** Reset the shop, so a wave starts from the state it promises. */
async function resetTheStore(page: Page): Promise<void> {
  await page.request.post(`${DEMO_ORIGIN}/__test__/reset`, {
    headers: ARENA_HEADER,
    failOnStatusCode: false,
  })
}

test.describe('two people, one room', () => {
  test('two hunts, and neither page shows the other’s', async ({ browser, baseURL }) => {
    const origin = new URL(baseURL ?? 'http://127.0.0.1:3010').origin

    const ada = await browser.newContext({ baseURL })
    const grace = await browser.newContext({ baseURL })
    try {
      await signIn(ada, aName('ada'), origin)
      await signIn(grace, aName('grace'), origin)

      const pageA = await ada.newPage()
      const pageB = await grace.newPage()

      await openTheHunt(pageA)
      await openTheHunt(pageB)

      const huntA = await huntId(pageA)
      const huntB = await huntId(pageB)

      expect(huntA, 'the first person has no hunt of their own').not.toBe('')
      expect(huntB, 'the second person has no hunt of their own').not.toBe('')
      expect(huntA, 'the two people share one hunt').not.toBe(huntB)

      // Each page carries **its own** hunt, and only its own.
      await expect(pageA.locator(`a[href="/campaigns/${huntA}"]`)).toHaveCount(1)
      await expect(pageA.locator(`a[href="/campaigns/${huntB}"]`)).toHaveCount(0)
      await expect(pageB.locator(`a[href="/campaigns/${huntB}"]`)).toHaveCount(1)
      await expect(pageB.locator(`a[href="/campaigns/${huntA}"]`)).toHaveCount(0)

      // And the other's hunt **report** is not there at all — the page says
      // "not found" rather than showing somebody else's shields.
      const stranger = await pageA.request.get(`/campaigns/${huntB}`)
      const other = await pageB.request.get(`/campaigns/${huntA}`)
      expect(stranger.status()).toBe(404)
      expect(other.status()).toBe(404)

      // And the answer it gives is the **true** one (D-090): the page used to
      // say *"No mission is registered under that id"*, which is false for a
      // hunt — and a stranger is exactly who asks for one. The words are the
      // module's, so this also proves the page renders them.
      const strangerBody = await stranger.text()
      expect(strangerBody).toContain(NOT_FOUND_COPY.english)
      expect(strangerBody).toContain(NOT_FOUND_COPY.thai)
      expect(strangerBody).not.toContain('No mission is registered under that id')
      expect(strangerBody).not.toContain('ไม่พบภารกิจที่มี id นี้')

      // Their **own** report is there — so the 404 above is about *whose* it
      // is, and not about the page being broken.
      expect((await pageA.request.get(`/campaigns/${huntA}`)).status()).toBe(200)
      expect((await pageB.request.get(`/campaigns/${huntB}`)).status()).toBe(200)
    } finally {
      await ada.close()
      await grace.close()
    }
  })

  test('a run in flight is on its own person’s screen', async ({ browser, baseURL }) => {
    const origin = new URL(baseURL ?? 'http://127.0.0.1:3010').origin

    const ada = await browser.newContext({ baseURL })
    const grace = await browser.newContext({ baseURL })
    try {
      await signIn(ada, aName('ada'), origin)
      await signIn(grace, aName('grace'), origin)

      const pageA = await ada.newPage()
      const pageB = await grace.newPage()

      await openTheHunt(pageA)
      await openTheHunt(pageB)

      const huntA = await huntId(pageA)
      const huntB = await huntId(pageB)

      await resetTheStore(pageB)

      // Grace buys a probe and approves it. Nothing runs until she says so.
      await pageB.getByTestId(`lead-buy-${PRICE_PROBE}`).click()
      await expect(pageB.getByTestId('campaign-prepared')).toBeVisible()
      await pageB.getByTestId('campaign-confirm').click()

      // **While the run is happening, Grace sees it on her own screen.**
      //
      // The poll is what makes this a proof and not a note: it waits until the
      // run is *really* in flight (the route answers 200 for the person who
      // owns it), and only then is the other person asked.
      let runId = ''
      await expect
        .poll(
          async () => {
            const mine = await ask(pageB, `/api/runs/progress?campaign=${encodeURIComponent(huntB)}`)
            if (mine.status !== 200) return ''
            runId = (JSON.parse(mine.body) as { runId?: string }).runId ?? ''
            return runId
          },
          { timeout: RUN_TIMEOUT, intervals: [200] },
        )
        .toMatch(/^run-/)

      // **Ada does not.** The very same question, asked by the other person,
      // answers "there is no run here" — and the body carries nothing of
      // Grace's run.
      const adaLooks = await ask(pageA, `/api/runs/progress?campaign=${encodeURIComponent(huntB)}`)
      expect(adaLooks.status).toBe(404)
      expect(adaLooks.body).not.toContain(runId)

      // And her **own** hunt's screen is honest too: nothing is running in it.
      const adaOwn = await ask(pageA, `/api/runs/progress?campaign=${encodeURIComponent(huntA)}`)
      expect(adaOwn.status).toBe(404)

      // The run finishes, and the hunt's report names it.
      await expect(pageB.getByTestId('campaign-run-result')).toBeVisible({ timeout: RUN_TIMEOUT })
      // **The run really ran.** The price probe finds the seeded defect, and a
      // run that died the moment it opened would still publish a run id — so
      // the verdict is what says the browser really walked the shop.
      await expect(pageB.getByTestId('campaign-run-result')).toContainText('confirmed_failure')
      const href = await pageB.getByTestId('campaign-run-report-link').getAttribute('href')
      expect(href?.split('/').pop(), 'the run has no id of its own').toBe(runId)

      // **The picture of that run is that person's evidence.** Ada asks for it
      // and is refused at the door; Grace asks for the same path and gets
      // past the door — to the store, which does not have that picture (the
      // path was made up), and says so.
      const path = `runs/${runId}/screenshots/not-a-real-picture.png`
      const adaPicture = await ask(
        pageA,
        `/api/evidence/screenshot?run=${runId}&path=${encodeURIComponent(path)}`,
      )
      expect(adaPicture.status).toBe(403)
      expect(adaPicture.body).toContain('not the run of the caller')

      const gracePicture = await ask(
        pageB,
        `/api/evidence/screenshot?run=${runId}&path=${encodeURIComponent(path)}`,
      )
      // **404, not 403**: the ownership let her through, and the picture is
      // simply not in the store. The two answers are the whole proof.
      expect(gracePicture.status).toBe(404)
      expect(gracePicture.body).toContain('not in the store')

      await resetTheStore(pageB)
    } finally {
      await ada.close()
      await grace.close()
    }
  })

  test('the mission door is one screen per person too', async ({ browser, baseURL }) => {
    const origin = new URL(baseURL ?? 'http://127.0.0.1:3010').origin

    const ada = await browser.newContext({ baseURL })
    const grace = await browser.newContext({ baseURL })
    try {
      await signIn(ada, aName('ada'), origin)
      await signIn(grace, aName('grace'), origin)

      const pageA = await ada.newPage()
      const pageB = await grace.newPage()

      await resetTheStore(pageA)

      // Ada opens the **same mission** Grace is about to open. The mission is
      // shared; the screen is not.
      await pageA.goto('/arena/m1-price-check')
      await pageB.goto('/arena/m1-price-check')

      await pageA.getByTestId('run-prepare').click()
      await expect(pageA.getByTestId('run-plan')).toBeVisible()
      await pageA.getByTestId('run-confirm').click()

      // Ada's own screen shows her run while it is happening.
      let runId = ''
      await expect
        .poll(
          async () => {
            const mine = await ask(pageA, '/api/runs/progress?mission=m1-price-check')
            if (mine.status !== 200) return ''
            runId = (JSON.parse(mine.body) as { runId?: string }).runId ?? ''
            return runId
          },
          { timeout: RUN_TIMEOUT, intervals: [200] },
        )
        .toMatch(/^run-/)

      // And Grace's screen — the same mission, the same door — does not.
      const graceLooks = await ask(pageB, '/api/runs/progress?mission=m1-price-check')
      expect(graceLooks.status).toBe(404)
      expect(graceLooks.body).not.toContain(runId)

      await expect(pageA.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })
      // **The run really ran**: the price mission finds the seeded defect, so
      // the browser walked the shop and the check was judged.
      await expect(pageA.getByTestId('run-classification')).toContainText('confirmed_failure')
      const href = await pageA.getByTestId('run-report-link').getAttribute('href')
      expect(href?.split('/').pop(), 'the run has no id of its own').toBe(runId)

      // The picture of that run: refused to the stranger, and the store's own
      // "not there" to the person it belongs to.
      const path = `runs/${runId}/screenshots/not-a-real-picture.png`
      const gracePicture = await ask(
        pageB,
        `/api/evidence/screenshot?run=${runId}&path=${encodeURIComponent(path)}`,
      )
      expect(gracePicture.status).toBe(403)
      expect(gracePicture.body).toContain('not the run of the caller')

      const adaPicture = await ask(
        pageA,
        `/api/evidence/screenshot?run=${runId}&path=${encodeURIComponent(path)}`,
      )
      expect(adaPicture.status).toBe(404)
      expect(adaPicture.body).toContain('not in the store')

      await resetTheStore(pageA)
    } finally {
      await ada.close()
      await grace.close()
    }
  })

  test('a plan is not somebody else’s to confirm', async ({ browser, baseURL }) => {
    const origin = new URL(baseURL ?? 'http://127.0.0.1:3010').origin

    const ada = await browser.newContext({ baseURL })
    const grace = await browser.newContext({ baseURL })
    try {
      await signIn(ada, aName('ada'), origin)
      await signIn(grace, aName('grace'), origin)

      const pageA = await ada.newPage()
      const pageB = await grace.newPage()

      await resetTheStore(pageA)

      await pageA.goto('/arena/m1-price-check')
      await pageB.goto('/arena/m1-price-check')

      // Ada prepares a plan. **The server keeps the plan**; the browser is
      // given its id, and the id is a handle — not a credential.
      const [prepared] = await Promise.all([
        pageA.waitForResponse(
          (response) =>
            response.url().includes('/api/runs') &&
            response.request().method() === 'POST' &&
            response.ok(),
        ),
        pageA.getByTestId('run-prepare').click(),
      ])
      const planId = ((await prepared.json()) as { prepared?: { id?: string } }).prepared?.id ?? ''
      expect(planId, 'the plan was prepared').not.toBe('')

      // **Grace has the id.** The test took it off the wire, which is exactly
      // what a stranger could do — and she names **herself** on the approval,
      // so nothing about the request says it is not hers.
      const stolen = await pageB.evaluate(
        async ({ id }) => {
          const response = await fetch('/api/runs', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action: 'confirm', planId: id, by: 'grace' }),
          })
          return { status: response.status, body: await response.text() }
        },
        { id: planId },
      )

      // **Refused.** The plan belongs to Ada, and the server runs its own copy
      // — so a plan id in the wrong hands is not a plan at all.
      expect(stolen.status).toBe(422)
      expect(stolen.body).toContain('no prepared plan has that id')

      // And **Ada's own** approval still works — so the refusal was about
      // *whose* it was, and not about the plan being broken.
      await pageA.getByTestId('run-confirm').click()
      await expect(pageA.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

      await resetTheStore(pageA)
    } finally {
      await ada.close()
      await grace.close()
    }
  })
})
