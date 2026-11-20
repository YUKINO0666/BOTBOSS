import { expect, test, type BrowserContext, type Page } from '@playwright/test'

/**
 * The **list of runs** — the page the limitation said was missing
 * (`docs/LIMITATIONS.md` §3.5: *"there is no page that lists every run and no
 * way to search the reports"*).
 *
 * ## What this file proves, and why it cannot be a unit test
 *
 * The rows were already scoped by M8-T2, and the unit tests prove that. What
 * only the browser can prove is the **page**: what a person sees on it, and
 * what another person does not.
 *
 * So the journey is **two people, two runs, one list**:
 *
 * 1. two people sign in, in two browser contexts;
 * 2. each runs the price mission — a real browser, a real shop, a real
 *    finding;
 * 3. each opens `/runs` and sees **their own** run and **not** the other's;
 * 4. the search finds a run by its id, and finds a mission's runs — and it
 *    **does not** find the other person's run, even by naming its id;
 * 5. the link in a row opens that run's report.
 *
 * ## The shop is one world per visitor (D-079)
 *
 * Two people's runs are two shops, so one person's run cannot move the
 * other's basket. The store is reset around the runs this file makes, because
 * it is a good citizen and the shop is shared.
 */
const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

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

/** Reset the shop, so a run starts from the state it promises. */
async function resetTheStore(page: Page): Promise<void> {
  await page.request.post(`${DEMO_ORIGIN}/__test__/reset`, {
    headers: ARENA_HEADER,
    failOnStatusCode: false,
  })
}

/**
 * Run the price mission, and give back the run's id.
 *
 * The price probe finds the seeded pricing defect, so a run that died the
 * moment it opened would still publish a run id — the verdict is what says
 * the browser really walked the shop.
 */
async function runThePriceMission(page: Page, name: string): Promise<string> {
  await page.goto('/arena/m1-price-check')

  await page.getByTestId('run-prepare').click()
  await expect(page.getByTestId('run-plan')).toBeVisible()

  await page.getByTestId('run-confirm-name').fill(name)
  await page.getByTestId('run-confirm').click()

  await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })
  await expect(page.getByTestId('run-classification')).toContainText('confirmed_failure')

  const href = await page.getByTestId('run-report-link').getAttribute('href')
  return href?.split('/').pop() ?? ''
}

test.describe('the list of runs', () => {
  test('two people, two runs, and each list holds only its own', async ({ browser, baseURL }) => {
    test.setTimeout(240_000)

    const origin = new URL(baseURL ?? 'http://127.0.0.1:3010').origin

    const ada = await browser.newContext({ baseURL })
    const grace = await browser.newContext({ baseURL })
    try {
      await signIn(ada, aName('ada'), origin)
      await signIn(grace, aName('grace'), origin)

      const pageA = await ada.newPage()
      const pageB = await grace.newPage()

      await resetTheStore(pageA)
      const runA = await runThePriceMission(pageA, 'ada')

      await resetTheStore(pageB)
      const runB = await runThePriceMission(pageB, 'grace')

      expect(runA, 'the first person has no run of their own').not.toBe('')
      expect(runB, 'the second person has no run of their own').not.toBe('')
      expect(runA, 'the two people share one run').not.toBe(runB)

      // --- the list ------------------------------------------------------------
      await pageA.goto('/runs')
      await expect(pageA.getByTestId('runs')).toBeVisible()

      // **Ada's own run is on her list**, with what it found.
      await expect(pageA.getByTestId(`run-link-${runA}`)).toBeVisible()
      await expect(pageA.getByTestId(`run-classification-${runA}`)).toContainText(
        'confirmed_failure',
      )

      // **Grace's run is not.** Not on the list, and not in the count — the
      // count is the scope's own count, so a stranger's run is in neither.
      await expect(pageA.getByTestId(`run-link-${runB}`)).toHaveCount(0)
      await expect(pageA.getByTestId('runs-shown')).toHaveText('1')
      await expect(pageA.getByTestId('runs-total')).toHaveText('1')

      // And the other way round: the same page, the other person.
      await pageB.goto('/runs')
      await expect(pageB.getByTestId(`run-link-${runB}`)).toBeVisible()
      await expect(pageB.getByTestId(`run-link-${runA}`)).toHaveCount(0)
      await expect(pageB.getByTestId('runs-shown')).toHaveText('1')

      // --- the search ----------------------------------------------------------
      // **By the run's id** — Ada finds her own, and the search does not lead
      // her to somebody else's.
      await pageA.goto(`/runs?q=${encodeURIComponent(runA)}`)
      await expect(pageA.getByTestId(`run-link-${runA}`)).toBeVisible()
      await expect(pageA.getByTestId(`run-link-${runB}`)).toHaveCount(0)

      // **By the mission** — the mission both runs were for, and still only
      // Ada's own run answers.
      await pageA.goto('/runs?q=m1-price-check')
      await expect(pageA.getByTestId(`run-link-${runA}`)).toBeVisible()
      await expect(pageA.getByTestId(`run-link-${runB}`)).toHaveCount(0)

      // **By the other person's run id** — the search cannot answer, and it
      // says so rather than showing everything.
      await pageA.goto('/runs')
      await pageA.getByTestId('runs-search').fill(runB)
      await pageA.getByTestId('runs-search-submit').click()
      await expect(pageA.getByTestId('runs-empty')).toBeVisible()
      await expect(pageA.getByTestId(`run-link-${runA}`)).toHaveCount(0)

      // --- the link ------------------------------------------------------------
      // The row opens that run's report, and the report is the run's own.
      await pageA.goto('/runs')
      await pageA.getByTestId(`run-link-${runA}`).click()
      await expect(pageA.getByTestId('report')).toBeVisible()
      await expect(pageA.getByTestId('report-run-id')).toContainText(runA)

      await resetTheStore(pageA)
    } finally {
      await ada.close()
      await grace.close()
    }
  })
})
