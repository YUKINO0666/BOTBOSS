import fs from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

/**
 * The hunt, end to end (M4-T2, M4-T4, M4-T5).
 *
 * The campaign is the game's shape (D-052): a pool of 150 actions, five raids,
 * a market of probes with real prices, and a finding that breaks a shield.
 * This file is the proof that the shape is **real**:
 *
 * 1. **The hunt opens** with a pool of 150 actions and five shields, and the
 *    numbers on the page are the numbers the rows hold.
 * 2. **Buying a probe shows its plan and runs nothing** (D-035) — and the
 *       shop is checked, not the screen.
 * 3. **An approved probe runs**, the pool is charged with what it spent, the
 *       wave is written down, and the shield breaks.
 * 4. **A suspicion is proved again**, and **only then** may a person confirm
 *       it (M4-T4, spec §5.F: *"never label an issue as confirmed when
 *       evidence is insufficient"*).
 * 5. **Every command on the hunt does something** (M4-T2) — the commands that
 *       are available are pressed, one by one.
 *
 * The demo store has one basket for everybody and the reset clears it, so this
 * file starts from an empty shop and leaves an empty shop behind.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** The run opens a browser of its own; it is not quick. */
const RUN_TIMEOUT = 120_000

/** The price raid's probe: it finds the seeded pricing defect. */
const PRICE_PROBE = 'price-one-line-total'

/** The gate raid's probe: it finds an authentication defect. */
const GATE_PROBE = 'gate-malformed-address-refused'

/**
 * The price raid's quick look (M10-T1, D-125).
 *
 * A look was on sale with a price and **no way to buy it** — the market
 * showed five things that looked like goods and pressing one did nothing.
 * This is the browser's own proof that it is bought now.
 */
const PRICE_LOOK = 'look-price-summary'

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

/** Reset the shop, so a wave starts from the state it promises. */
async function resetTheStore(page: Page): Promise<void> {
  await page.request.post(`${DEMO_ORIGIN}/__test__/reset`, {
    headers: ARENA_HEADER,
    failOnStatusCode: false,
  })
}

/**
 * Open a hunt.
 *
 * The arena hunts one hunt at a time. When no hunt is going the page offers to
 * open one; when one is going the page offers to begin another, which ends
 * this one and gives a fresh pool. Either way the hunt that answers is a fresh
 * one — and the wave list says so, because a fresh hunt has no waves yet.
 */
async function openTheHunt(page: Page): Promise<void> {
  await page.goto('/campaign')

  const start = page.getByTestId('campaign-start')
  const restart = page.getByTestId('campaign-restart')

  if (await start.isVisible()) {
    await start.click()
  } else {
    await restart.click()
  }

  await expect(page.getByTestId('campaign-pool-numbers')).toContainText('150 left of 150')
  await expect(page.getByTestId('campaign-wave-list')).toContainText('No wave yet.')
  await expect(page.getByTestId('campaign-shields')).toHaveText('0 / 5')
}

/** Buy a probe: the plan comes back, and nothing runs. */
async function buyProbe(page: Page, leadId: string): Promise<void> {
  await page.getByTestId(`lead-buy-${leadId}`).click()
  await expect(page.getByTestId('campaign-prepared')).toBeVisible()
}

/** Approve the probe and let it run. The run's own id comes back. */
async function runProbe(page: Page): Promise<string> {
  await page.getByTestId('campaign-confirm').click()
  await expect(page.getByTestId('campaign-run-result')).toBeVisible({ timeout: RUN_TIMEOUT })
  const href = await page.getByTestId('campaign-run-report-link').getAttribute('href')
  return href?.split('/').pop() ?? ''
}

test.describe('the hunt', () => {
  test.beforeEach(async ({ page }) => {
    await resetTheStore(page)
  })

  // The shop has one basket for everybody, so the hunt leaves it as it found
  // it. (The `page` fixture is a test fixture — it cannot be used in
  // `afterAll`, which is a worker-scoped hook.)
  test.afterEach(async ({ page }) => {
    await resetTheStore(page)
  })

  test('opens with a pool of 150 actions and five shields (M4-T5)', async ({ page }) => {
    await openTheHunt(page)

    // The pool: 150 actions, none spent, none claimed.
    await expect(page.getByTestId('campaign-pool-numbers')).toContainText(
      '150 left of 150 · 0 spent · 0 claimed',
    )
    await expect(page.getByTestId('campaign-remaining')).toHaveText('150 / 150')

    // The boss: five shields, none broken, and each one named.
    await expect(page.getByTestId('campaign-shield-list').locator('li')).toHaveCount(5)
    await expect(page.getByTestId('shield-m1-price-check')).toHaveAttribute('data-broken', 'no')
    await expect(page.getByTestId('shield-m1-guard-the-gate')).toBeVisible()
    await expect(page.getByTestId('shield-m1-invisible-inventory')).toBeVisible()
    await expect(page.getByTestId('shield-m1-double-charge')).toBeVisible()
    await expect(page.getByTestId('shield-m1-indistinguishable-buttons')).toBeVisible()

    // The market: the first raid's probes, each with its real price and its
    // own reasons. The defect a probe is aimed at is **not** on the page
    // (D-023 rule 3) — the market shows what a probe looks at.
    await expect(page.getByTestId(`lead-${PRICE_PROBE}`)).toBeVisible()
    await expect(page.getByTestId(`lead-cost-${PRICE_PROBE}`)).toContainText('action')
    await expect(page.getByTestId(`lead-reasons-${PRICE_PROBE}`)).toContainText('because')
    await expect(page.getByTestId('campaign-market')).not.toContainText('cart-total-omits-shipping')

    // And the hunt is a hunt, not a list: there is a clue to earn and no
    // finding yet.
    await expect(page.getByTestId('campaign-clue-empty')).toBeVisible()
    await expect(page.getByTestId('campaign-findings')).toHaveText('0')
  })

  test('buying a probe shows its plan, and runs nothing (D-035)', async ({ page }) => {
    await openTheHunt(page)
    await buyProbe(page, PRICE_PROBE)

    // The plan is shown in full: every step with what it may do and why, and
    // every check it expects to find.
    await expect(page.getByTestId('campaign-plan-steps')).toContainText('navigate')
    await expect(page.getByTestId('campaign-plan-steps')).toContainText('click')
    await expect(page.getByTestId('campaign-plan-checks')).toContainText(
      'the total equals the sum of the lines above it',
    )
    // The check is a **rule** — the shop's own total against the shop's own
    // lines — so a failure of it is the shop contradicting itself.
    await expect(page.getByTestId('campaign-plan-checks')).toContainText('rule')

    // The price is real, and what is left after it is said out loud.
    await expect(page.getByTestId('campaign-prepared')).toContainText('left after')

    // **Nothing has run.** The shop is checked over HTTP, not on the screen:
    // the screen could be showing a picture of a shop.
    const cart = await (await page.request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Your cart is empty')
    expect(cart).not.toContain('Doi Tang Kolo')

    // And the pool has not been charged for a plan that never ran.
    await expect(page.getByTestId('campaign-pool-numbers')).toContainText('0 spent')
  })

  test('an approved probe runs, the pool is charged, and the shield breaks (M4-T5)', async ({
    page,
  }) => {
    await openTheHunt(page)
    await buyProbe(page, PRICE_PROBE)
    const runId = await runProbe(page)

    // The verdict: the seeded defect, and the classification that goes with
    // it. `amounts_match` is a **rule**, so a failure is a confirmed failure.
    await expect(page.getByTestId('campaign-run-result')).toContainText('confirmed_failure')
    expect(runId).toMatch(/^run-/)

    // The shield is broken, and the boss knows it.
    await expect(page.getByTestId('shield-m1-price-check')).toHaveAttribute('data-broken', 'yes')
    await expect(page.getByTestId('campaign-shields')).toHaveText('1 / 5')
    await expect(page.getByTestId('campaign-findings')).toHaveText('1')

    // The wave is written down, and the pool is charged with what the run
    // **spent** — not with the price of the probe.
    await expect(page.getByTestId('campaign-wave-list')).toContainText('#1')
    await expect(page.getByTestId('campaign-wave-list')).toContainText('1 finding')
    await expect(page.getByTestId('campaign-pool-numbers')).not.toContainText('150 left of 150')

    // The market moves on to the next raid: the price raid's probes are gone
    // and the gate raid's are on sale.
    await expect(page.getByTestId(`lead-${GATE_PROBE}`)).toBeVisible()
    await expect(page.getByTestId(`lead-${PRICE_PROBE}`)).toHaveCount(0)
    await expect(page.getByTestId('campaign-market')).toContainText('m1-guard-the-gate')
  })

  test('a suspicion is proved again, and only then may a person confirm it (M4-T4)', async ({
    page,
  }) => {
    await openTheHunt(page)

    // The price raid first: its probe finds a **rule**, so that shield falls
    // and the hunt moves on to the gate.
    await buyProbe(page, PRICE_PROBE)
    await runProbe(page)
    await expect(page.getByTestId('shield-m1-price-check')).toHaveAttribute('data-broken', 'yes')

    // Now a probe whose check is a **value**: the shop disagrees with
    // something the probe wrote down, so it is a suspicion, not a confirmed
    // bug.
    await buyProbe(page, GATE_PROBE)
    const runId = await runProbe(page)
    await expect(page.getByTestId('campaign-run-result')).toContainText('suspected_defect')

    // The card is there, and it says how it stands: waiting for a person.
    const card = page.getByTestId(`card-${runId}-0`)
    await expect(card).toBeVisible()
    await expect(page.getByTestId(`card-review-status-${runId}-0`)).toContainText('needs_review')

    // **An unverified suspicion cannot be marked confirmed.** The button is
    // not even offered, and the card says why — because the accept action
    // would refuse it, and a button that would be refused is not shown.
    await expect(page.getByTestId(`card-confirm-${runId}-0`)).toHaveCount(0)
    await expect(page.getByTestId(`card-why-not-${runId}-0`)).toContainText(
      'this suspicion has not been proved again yet',
    )

    // Prove it again, from a clean shop.
    await expect(page.getByTestId(`card-prove-${runId}-0`)).toBeVisible()
    await page.getByTestId(`card-prove-${runId}-0`).click()
    await expect(page.getByTestId('campaign-reverify-result')).toBeVisible({ timeout: RUN_TIMEOUT })

    // The two verdicts, side by side.
    await expect(page.getByTestId('campaign-reverify-status')).toContainText('fail')
    await expect(page.getByTestId('campaign-reverify-status')).toContainText('reproduced')

    // Now — and only now — the person who approved the proof may confirm it.
    await expect(page.getByTestId(`card-confirm-${runId}-0`)).toBeVisible()
    await page.getByTestId(`card-confirm-${runId}-0`).click()
    await expect(page.getByTestId('campaign-review-status')).toContainText('verified')
    await expect(page.getByTestId(`card-review-status-${runId}-0`)).toContainText('verified')

    // And the report of that run says the same thing, because the report is
    // a function of the rows (M5).
    await page.getByTestId('campaign-review-report-link').click()
    await expect(page.getByTestId('report')).toBeVisible()
    await expect(page.getByTestId('report-verification-status')).toHaveText('verified')
    await expect(page.getByTestId('report-classification')).toHaveText('suspected_defect')
  })

  test('every command on the hunt does something (M4-T2)', async ({ page }) => {
    await openTheHunt(page)

    // The six commands the spec names, all of them on the page.
    for (const id of [
      'investigate',
      'edge-case',
      'inspect-previous',
      'verify-suspected',
      'skip-lead',
      'end-raid',
    ]) {
      await expect(page.getByTestId(`command-${id}`)).toBeVisible()
    }

    // **The hunt has no Explorer.** The command says where the Explorer lives
    // rather than pretending it is here.
    const edgeCase = page.getByTestId('command-edge-case')
    await expect(edgeCase).toBeDisabled()
    await expect(edgeCase).toContainText('The Explorer and the Chaos Tester speak on the mission door')

    // **Investigate** buys a probe from the market, and the plan comes back.
    await expect(page.getByTestId('command-investigate')).toHaveAttribute('data-available', 'yes')
    await page.getByTestId('command-investigate').click()
    await expect(page.getByTestId('campaign-prepared')).toBeVisible()
    await expect(page.getByTestId('campaign-plan-steps')).toContainText('navigate')

    // **Skip this lead** throws the probe away without running it.
    await expect(page.getByTestId('command-skip-lead')).toHaveAttribute('data-available', 'yes')
    await page.getByTestId('command-skip-lead').click()
    await expect(page.getByTestId('campaign-prepared')).toHaveCount(0)

    // A wave, so the commands that need one have something to work on.
    await buyProbe(page, PRICE_PROBE)
    await runProbe(page)

    // **Inspect the previous action** shows the last thing the browser did.
    await expect(page.getByTestId('command-inspect-previous')).toHaveAttribute(
      'data-available',
      'yes',
    )
    await page.getByTestId('command-inspect-previous').click()
    await expect(page.getByTestId('inspected-action')).toBeVisible()
    await expect(page.getByTestId('inspected-action')).toContainText('The last action')

    // **End the raid and generate the report** opens the hunt's report.
    await expect(page.getByTestId('command-end-raid')).toHaveAttribute('data-available', 'yes')
    await page.getByTestId('command-end-raid').click()
    await expect(page.getByTestId('campaign-report')).toBeVisible()
    await expect(page).toHaveURL(/\/campaigns\/campaign-/)
  })

  test('a quick look can be bought, and nothing runs until a person approves it (M10-T1)', async ({
    page,
  }) => {
    await openTheHunt(page)

    // **The market shows the look with a button** — this is the defect this
    // task fixes: five things with a price and nothing to buy them with.
    await expect(page.getByTestId('campaign-looks')).toBeVisible()
    await expect(page.getByTestId(`look-buy-${PRICE_LOOK}`)).toBeVisible()

    // Pressing it brings the plan back and runs nothing (D-035) — a look
    // walks the real shop, so a person approves it like any other plan.
    await page.getByTestId(`look-buy-${PRICE_LOOK}`).click()
    await expect(page.getByTestId('campaign-prepared')).toBeVisible()
    await expect(page.getByTestId('campaign-plan-steps')).toContainText('navigate')
    // **A look claims nothing** — so the plan says so, in as many words.
    await expect(page.getByTestId('campaign-plan-checks')).toContainText('claims nothing')
    // The price is real, and what is left after it is said out loud.
    await expect(page.getByTestId('campaign-prepared')).toContainText('left after')

    // **Nothing has run.** The shop is checked over HTTP, not on the screen:
    // the screen could be showing a picture of a shop.
    const cart = await (await page.request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Your cart is empty')

    // And the pool has not been charged for a plan that never ran.
    await expect(page.getByTestId('campaign-pool-numbers')).toContainText('0 spent')
  })

  test('a quick look enters no raid, and the hunt gives up no clue (M10-T1)', async ({ page }) => {
    await openTheHunt(page)

    await page.getByTestId(`look-buy-${PRICE_LOOK}`).click()
    await expect(page.getByTestId('campaign-prepared')).toBeVisible()
    await page.getByTestId('campaign-confirm').click()
    await expect(page.getByTestId('campaign-run-result')).toBeVisible({ timeout: RUN_TIMEOUT })

    // **A look claims nothing, so nothing was found** — the run says plainly
    // that it could not verify anything, and no finding was filed: a peek
    // must never be dressed up as a bug.
    await expect(page.getByTestId('campaign-run-result')).toContainText('inconclusive')
    await expect(page.getByTestId('campaign-run-result')).not.toContainText('confirmed_failure')
    await expect(page.getByTestId('campaign-run-result')).not.toContainText('suspected_defect')
    await expect(page.getByTestId('campaign-findings')).toHaveText('0')
    await expect(page.getByTestId('shield-m1-price-check')).toHaveAttribute('data-broken', 'no')
    await expect(page.getByTestId('campaign-shields')).toHaveText('0 / 5')

    // **The raid was never entered** — the wave names the look and names no
    // raid, and the hunt gives up no clue for a raid that was only peeked at.
    await expect(page.getByTestId('campaign-wave-list')).toContainText('a quick look')
    await expect(page.getByTestId('campaign-clue-empty')).toBeVisible()

    // **And the pool paid for what the look really cost** — two actions.
    await expect(page.getByTestId('campaign-pool-numbers')).toContainText('148 left of 150')
  })

  test('a hunt that ran no wave does not claim every wave found something', async ({ page }) => {
    await openTheHunt(page)

    // The hunt's own report, before any wave has run.
    const id = await huntId(page)
    expect(id, 'the hunt has no report of its own').not.toBe('')
    await page.goto(`/campaigns/${id}`)

    // The waves section says the hunt never ran a wave.
    await expect(page.getByTestId('report-wave-list')).toContainText('The hunt never ran a wave.')

    // **And the section below it must not say the opposite.** This defect was
    // found by hand, in the room's own rehearsal (`tools/room-rehearsal.mjs`):
    // the report said "The hunt never ran a wave" and "Every wave found
    // something" on the same screen — the first true, the second not, and a
    // reader would have been told the hunt was thorough when the truth was
    // that it never started.
    await expect(page.getByTestId('report-empty-wave-note')).toContainText(
      'No wave ran, so there was nothing to find.',
    )
    await expect(page.getByTestId('report-empty-wave-note')).not.toContainText(
      'Every wave found something',
    )
  })

  test('the hunt’s report leaves the arena as a file (M9-T28)', async ({ page }) => {
    await openTheHunt(page)

    // The hunt's own report.
    const id = await huntId(page)
    expect(id, 'the hunt has no report of its own').not.toBe('')
    await page.goto(`/campaigns/${id}`)
    await expect(page.getByTestId('campaign-report')).toBeVisible()

    // **The links are on the hunt's report page** ✅ ✅ — the export is a
    // thing a reader can take ✅, not a thing they must ask the server for by
    // hand ✅ ✅.
    await expect(page.getByTestId('campaign-report-export-markdown')).toBeVisible()
    await expect(page.getByTestId('campaign-report-export-json')).toBeVisible()

    // **The Markdown is the report, in words** ✅ ✅ — the reader clicks the
    // link ✅ and the file arrives ✅ ✅.
    const [markdown] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('campaign-report-export-markdown').click(),
    ])
    expect(markdown.suggestedFilename()).toBe(`hunt-${id}-report.md`)
    const asMarkdown = fs.readFileSync(await markdown.path(), 'utf8')
    expect(asMarkdown).toContain('# BOT BOSS ARENA — hunt report')
    expect(asMarkdown).toContain(id)
    // **The hunt's own numbers** ✅ ✅ — five shields ✅ ✅ — and its own
    // sentence about the waves that found nothing ✅ ✅.
    expect(asMarkdown).toContain('## Shields')
    expect(asMarkdown).toContain('No wave ran, so there was nothing to find.')
    // **And what the waves earned** ✅ ✅ ✅ (M9-T30 ✅ ✅) — the section ✅ ✅
    // and the **report's own** sentence ✅ ✅ ✅, because a hunt's wave earns
    // nothing **today** ✅ ✅ ✅ ✅ (only a **level** run earns an item ✅ ✅ ✅
    // ✅) ✅ ✅ ✅.
    expect(asMarkdown).toContain('## What the waves earned')
    expect(asMarkdown).toContain('No wave of this hunt earned an item.')

    // **The JSON is the report, as data** ✅ ✅ — the same fields ✅, the same
    // words ✅ ✅.
    const [json] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('campaign-report-export-json').click(),
    ])
    expect(json.suggestedFilename()).toBe(`hunt-${id}-report.json`)
    const asJson = JSON.parse(fs.readFileSync(await json.path(), 'utf8')) as {
      id: string
      shields: { raidId: string }[]
      findings: unknown[]
      emptyWavesSentence: string
      earned: unknown[]
      earnedSentence: string
      won: boolean
    }
    expect(asJson.id).toBe(id)
    expect(asJson.shields.length).toBe(5)
    // **A hunt that ran no wave found nothing** ✅ ✅ — and the file says so ✅
    // ✅ — it does not carry a finding ✅ ✅.
    expect(asJson.findings).toEqual([])
    expect(asJson.emptyWavesSentence).toBe('No wave ran, so there was nothing to find.')
    // **And it earned nothing** ✅ ✅ ✅ — the list is **empty** ✅ ✅ ✅, not
    // a finding with nothing in it ✅ ✅ ✅.
    expect(asJson.earned).toEqual([])
    expect(asJson.earnedSentence).toBe('No wave of this hunt earned an item.')
    expect(asJson.won).toBe(false)
  })

  test('the hunt’s report says what the waves earned (M9-T30)', async ({ page }) => {
    await openTheHunt(page)

    // The hunt's own report.
    const id = await huntId(page)
    expect(id, 'the hunt has no report of its own').not.toBe('')
    await page.goto(`/campaigns/${id}`)

    // **The section is on the report** ✅ ✅ ✅.
    await expect(page.getByTestId('report-earned-section')).toBeVisible()
    // **And the report's own sentence** ✅ ✅ ✅ — the page adds **none of its
    // own** ✅ ✅ ✅, so a sentence the rows do not support cannot appear here
    // ✅ ✅ ✅ ✅.
    await expect(page.getByTestId('report-earned-note')).toContainText(
      'No wave of this hunt earned an item.',
    )
    // **And it does not claim the hunt earned something** ✅ ✅ ✅ — a hunt's
    // wave earns nothing today ✅ ✅ ✅ ✅, and the report must not dress an
    // empty list up as a reward ✅ ✅ ✅ ✅.
    await expect(page.getByTestId('report-earned-list')).not.toContainText('the compass')
  })

  test('the hunt’s report leaves the arena as a file after a wave found something (M9-T28)', async ({ page }) => {
    await openTheHunt(page)
    await buyProbe(page, PRICE_PROBE)
    await runProbe(page)

    // **The hunt that found something** ✅ ✅ — the case a committee reads ✅
    // ✅, and the one the empty hunt could not show ✅ ✅.
    const id = await huntId(page)
    await page.goto(`/campaigns/${id}`)

    const [markdown] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('campaign-report-export-markdown').click(),
    ])
    const asMarkdown = fs.readFileSync(await markdown.path(), 'utf8')

    // **The finding is in the file** ✅ ✅ — its kind ✅, its strength ✅ and
    // its classification ✅ ✅.
    expect(asMarkdown).toContain('## What was found')
    expect(asMarkdown).toContain('amounts_match')
    expect(asMarkdown).toContain('rule')
    expect(asMarkdown).toContain('confirmed_failure')
    // **And the boss line reads in the page's order** ✅ ✅ — *"1 of 5
    // shields broken"* ✅ ✅ — so no reader can take *"5 shields broken"* off
    // it ✅ ✅ ✅.
    expect(asMarkdown).toContain('1 of 5 shields broken')

    const [json] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('campaign-report-export-json').click(),
    ])
    const asJson = JSON.parse(fs.readFileSync(await json.path(), 'utf8')) as {
      findings: { kind: string; classification: string }[]
      boss: { broken: number; shields: number }
      won: boolean
    }

    expect(asJson.findings.length).toBe(1)
    expect(asJson.findings[0]?.kind).toBe('amounts_match')
    expect(asJson.findings[0]?.classification).toBe('confirmed_failure')
    expect(asJson.boss.broken).toBe(1)
    expect(asJson.boss.shields).toBe(5)
    expect(asJson.won).toBe(false)
  })

  test('the squad and the evidence panel follow the wave (M4-T1, M4-T3)', async ({ page }) => {
    await openTheHunt(page)

    // Nothing has happened yet, and the cards say so.
    await expect(page.getByTestId('agent-planner-state')).toHaveText(
      'Idle — waiting for a confirmed plan',
    )
    await expect(page.getByTestId('agent-explorer-state')).toHaveText(
      'Idle — no approved plan to walk yet',
    )

    await buyProbe(page, PRICE_PROBE)
    await expect(page.getByTestId('agent-planner-state')).toContainText(
      'waiting for your approval',
    )

    // While the wave runs, the hunt publishes it — the same route the panel
    // polls, asked directly so the assertion is about the publication.
    const id = await huntId(page)
    await page.getByTestId('campaign-confirm').click()
    const published = await page.evaluate(async (campaignId) => {
      for (let attempt = 0; attempt < 150; attempt += 1) {
        const response = await fetch(
          `/api/runs/progress?campaign=${encodeURIComponent(campaignId)}`,
          { cache: 'no-store' },
        )
        if (response.status === 200) {
          return { status: 200 as const, body: (await response.json()) as Record<string, unknown> }
        }
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      return { status: 0 as const, body: null }
    }, id)

    expect(published.status).toBe(200)
    expect(published.body?.phase).toBe('running')

    // The panel shows the action the browser is on.
    await expect(page.getByTestId('evidence-current-action')).toBeVisible({ timeout: 15_000 })

    // And when the wave is over, the squad carries the run's own numbers.
    await expect(page.getByTestId('campaign-run-result')).toBeVisible({ timeout: RUN_TIMEOUT })
    await expect(page.getByTestId('agent-explorer-state')).toContainText(
      /Performed \d+ actions? in the browser/,
    )
    await expect(page.getByTestId('agent-verifier-state')).toContainText('1 failed')
    await expect(page.getByTestId('evidence-history')).toContainText('navigate')
  })
})
