import fs from 'node:fs'

import { expect, test, type Page } from '@playwright/test'

import {
  CAMPAIGN_EXPORT_WORDS,
  campaignExportTitle,
} from '../src/domain/campaign/campaign-export'
import { ROOM_COPY } from '../src/domain/arena/room-copy'
import { readIn } from './reader-language'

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

/**
 * The price raid's **second** probe (M10-T2).
 *
 * The hunt's *"Investigate this element"* command used to buy the first probe
 * on sale whatever the player was looking at, so this one is the probe that
 * proves the command buys **the one the player picked**.
 */
const TWO_LINE_PROBE = 'price-two-line-total'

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
  await expect(page.getByTestId('campaign-now')).toContainText('0 / 5')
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

/**
 * How full the pool's bar is, in per cent.
 *
 * The bar is the fuel gauge, and it is fed what is **left** of the pool — so
 * it shortens as the hunt spends it. A bar that fills up as the hunt goes on
 * reads backwards, and this is how a browser says which one it is.
 */
async function poolBarWidth(page: Page): Promise<number> {
  const style = (await page.getByTestId('campaign-pool-bar').getAttribute('style')) ?? ''
  const match = /width:\s*([\d.]+)%/.exec(style)
  return match === null ? Number.NaN : Number(match[1])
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
    await expect(page.getByTestId('campaign-now')).toContainText('150 / 150')

    // The boss: five shields, none broken, and each one named.
    await expect(page.getByTestId('campaign-shield-list').locator('li')).toHaveCount(5)
    await expect(page.getByTestId('shield-m1-price-check')).toHaveAttribute('data-status', 'standing')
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
    await expect(page.getByTestId('campaign-now')).toContainText('0 findings are filed')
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
    // lines — so a failure of it is the shop contradicting itself. **And the
    // player is told that, not the label** (M10-T5): the word "rule" says
    // nothing to somebody who does not write the code.
    await expect(page.getByTestId('campaign-plan-checks')).toContainText(
      'the target contradicts itself',
    )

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
    // **And the plain answer** ✅ ✅ — the PDS's own four answers ✅ ✅
    // (PDS §5.3 ✅ ✅): a **rule** that failed is a confirmed bug ✅ ✅ ⇒ ⇒ and
    // the player reads that sentence ✅ ✅ ⇒ ⇒ not the code ✅ ✅ ⇒ ⇒.
    await expect(page.getByTestId('campaign-run-verdict')).toContainText('Confirmed bug')
    expect(runId).toMatch(/^run-/)

    // The shield is broken, and the boss knows it.
    await expect(page.getByTestId('shield-m1-price-check')).toHaveAttribute('data-status', 'broken')
    await expect(page.getByTestId('campaign-now')).toContainText('1 / 5')
    await expect(page.getByTestId('campaign-now')).toContainText('1 finding is filed')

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

  test('the boss has a bar of five cells, and the pool bar drains (M10-T7)', async ({ page }) => {
    await openTheHunt(page)

    // **The bar**: five cells, in the order the raids come.
    await expect(page.getByTestId('campaign-boss-cells').locator('li')).toHaveCount(5)
    // **The room's own numbers** ✅ ✅ — in the room's language ✅ ✅ (the
    // default is **Thai** ✅ ✅, 2026-11-25 ✅ ✅) ⇒ the reader is given the
    // sentence they can read ✅ ✅ ✅ ✅.
    //
    // **The rendered text** ✅ ✅ — not `textContent` ✅ ✅ ⚠️ ✅ ⇒ the room
    // keeps **both** languages in the document ✅ ✅ ⇒ and `toHaveText` ✅ ✅
    // would read the one it **hides** ✅ ✅ ⚠️ ✅ ⇒ so the assertion would be
    // about a language the reader never sees ✅ ✅ ⚠️ ✅ ✅ ✅.
    // **`innerText` is what is drawn** ✅ ✅ ✅ ✅ ⇒ and the English is **not
    // in it** ✅ ✅ ⇒ which is the room's own rule ✅ ✅ (one language at a
    // time ✅ ✅) **proved by the text itself** ✅ ✅ ✅ ✅ ✅ ✅.
    expect(await page.getByTestId('campaign-boss-count').innerText()).toBe('แตกแล้ว 0 จาก 5 เกราะ')

    // The raid the hunt is on is **playing**; the four after it are **not yet
    // reached** — and a reader can tell them apart without reading a number.
    await expect(page.getByTestId('boss-cell-m1-price-check')).toHaveAttribute(
      'data-state',
      'playing',
    )
    await expect(page.getByTestId('boss-cell-m1-guard-the-gate')).toHaveAttribute(
      'data-state',
      'ahead',
    )
    await expect(page.getByTestId('boss-cell-m1-indistinguishable-buttons')).toHaveAttribute(
      'data-state',
      'ahead',
    )

    // The pool bar is full — and it is a bar that **drains**, not one that
    // fills: it is fed what is left of the pool.
    expect(await poolBarWidth(page)).toBe(100)

    await buyProbe(page, PRICE_PROBE)
    await runProbe(page)

    // The shield has fallen, and the cell says **why**: the finding that
    // broke it, in the target's own words.
    await expect(page.getByTestId('boss-cell-m1-price-check')).toHaveAttribute(
      'data-state',
      'broken',
    )
    await expect(page.getByTestId('boss-cell-m1-price-check')).toContainText('แตก')
    await expect(page.getByTestId('boss-finding-m1-price-check')).toContainText('total')

    // And the hunt has moved on: the next raid is the one being fought.
    await expect(page.getByTestId('boss-cell-m1-guard-the-gate')).toHaveAttribute(
      'data-state',
      'playing',
    )
    expect(await page.getByTestId('campaign-boss-count').innerText()).toBe('แตกแล้ว 1 จาก 5 เกราะ')

    // The pool bar has **shortened**, and the hunt's own numbers say so.
    const drained = await poolBarWidth(page)
    expect(drained, 'the pool bar did not drain').toBeLessThan(100)
    expect(drained, 'the pool bar did not drain').toBeGreaterThan(0)
    // **The rendered text** ✅ ✅ — the same reason ✅ ✅ ⇒ the pool's numbers
    // are the ones the reader is shown ✅ ✅ ✅ ✅.
    const poolText = await page.getByTestId('campaign-pool-numbers').innerText()
    expect(poolText).toContain('เหลือ')
    expect(poolText).not.toContain('เหลือ 150 จาก 150')
  })

  test('a suspicion is proved again, and only then may a person confirm it (M4-T4)', async ({
    page,
  }) => {
    await openTheHunt(page)

    // The price raid first: its probe finds a **rule**, so that shield falls
    // and the hunt moves on to the gate.
    await buyProbe(page, PRICE_PROBE)
    await runProbe(page)
    await expect(page.getByTestId('shield-m1-price-check')).toHaveAttribute('data-status', 'broken')

    // Now a probe whose check is a **value**: the shop disagrees with
    // something the probe wrote down, so it is a suspicion, not a confirmed
    // bug.
    await buyProbe(page, GATE_PROBE)
    const runId = await runProbe(page)
    await expect(page.getByTestId('campaign-run-result')).toContainText('suspected_defect')
    // **And the plain answer** ✅ ✅ — a **value** that failed is not a
    // confirmed bug ✅ ✅ ⇒ ⇒ it is a suspicion that has to be proved ✅ ✅ ⇒
    // ⇒ and the two say **different things** ✅ ✅ ⇒ ⇒ (M10-T5 ✅ ✅).
    await expect(page.getByTestId('campaign-run-verdict')).toContainText('Needs verification')

    // The card is there, and it says how it stands: waiting for a person.
    const card = page.getByTestId(`card-${runId}-0`)
    await expect(card).toBeVisible()
    await expect(page.getByTestId(`card-review-status-${runId}-0`)).toContainText('needs_review')

    // **And the shield waits with it** ✅ ✅ — the raid's shield has **not**
    // fallen ✅ ✅ ⇒ ⇒ it is waiting for the person ✅ ✅ ⇒ ⇒ and the screen
    // says so ✅ ✅ ⇒ ⇒ (PDS §5.4 ✅ ✅). **A shield that said *broken* here**
    // ✅ ✅ ⚠️ ✅ **would be the hunt won by a guess** ✅ ✅ ⚠️ ✅ ⇒ ⇒.
    await expect(page.getByTestId('shield-m1-guard-the-gate')).toHaveAttribute(
      'data-status',
      'awaiting-proof',
    )
    // **And the list says it in words** ✅ ✅ — the room's own sentence ✅ ✅ ⇒ ⇒
    // and the boss's bar says the same one ✅ ✅ ⇒ ⇒ (one home ✅ ✅ ⇒ ⇒ and a
    // Thai room reads Thai ✅ ✅).
    await expect(page.getByTestId('shield-m1-guard-the-gate')).toContainText('รอการพิสูจน์')
    // **And the boss's bar waits with it** ✅ ✅ — the cell says the same
    // thing ✅ ✅ ⇒ ⇒ (one answer, asked twice ✅ ✅).
    await expect(page.getByTestId('boss-cell-m1-guard-the-gate')).toHaveAttribute(
      'data-state',
      'awaiting-proof',
    )
    // **And the bar counts only the shields that fell** ✅ ✅ — one ✅ ✅ ⇒ ⇒
    // and the room's own sentence says it ✅ ✅ ⇒ ⇒ (the room's default
    // language is Thai ✅ ✅, so the sentence is the room's ✅ ✅).
    expect(await page.getByTestId('campaign-boss-count').innerText()).toBe(
      ROOM_COPY.shieldsBroken.th.replace('{broken}', '1').replace('{shields}', '5'),
    )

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

    // **And now the shield has fallen** ✅ ✅ — a person proved it ✅ ✅ ⇒ ⇒
    // and the bar says so ✅ ✅ ⇒ ⇒ and the two cannot disagree ✅ ✅.
    await expect(page.getByTestId('shield-m1-guard-the-gate')).toHaveAttribute(
      'data-status',
      'broken',
    )
    await expect(page.getByTestId('shield-m1-guard-the-gate')).toContainText('แตก')
    await expect(page.getByTestId('shield-m1-guard-the-gate')).not.toContainText('รอการพิสูจน์')
    // **And the boss's bar agrees** ✅ ✅ — the cell waits with the shield ✅
    // ✅ ⇒ ⇒ and falls with it ✅ ✅ ⇒ ⇒ (one answer, asked twice ✅ ✅).
    await expect(page.getByTestId('boss-cell-m1-guard-the-gate')).toHaveAttribute(
      'data-state',
      'broken',
    )
    expect(await page.getByTestId('campaign-boss-count').innerText()).toBe(
      ROOM_COPY.shieldsBroken.th.replace('{broken}', '2').replace('{shields}', '5'),
    )

    // And the report of that run says the same thing, because the report is
    // a function of the rows (M5).
    await page.getByTestId('campaign-review-report-link').click()
    await expect(page.getByTestId('report')).toBeVisible()
    await expect(page.getByTestId('report-verification-status')).toHaveText('verified')
    await expect(page.getByTestId('report-classification')).toHaveText('suspected_defect')
  })

  test('rule against value: a rule card and a value card say different things (M10-T5)', async ({
    page,
  }) => {
    await openTheHunt(page)

    // A **rule** — the shop's own total against the shop's own lines — so a
    // failure of it is the shop contradicting itself.
    await buyProbe(page, PRICE_PROBE)
    const ruleRun = await runProbe(page)

    // A **value** — the shop disagrees with something the probe wrote down,
    // so it is a suspicion and not a confirmed bug.
    await buyProbe(page, GATE_PROBE)
    const valueRun = await runProbe(page)

    // Both cards are on the table: the rule's and the value's.
    await expect(page.getByTestId(`card-${ruleRun}-0`)).toBeVisible()
    await expect(page.getByTestId(`card-${valueRun}-0`)).toBeVisible()

    const ruleWords = page.getByTestId(`card-strength-${ruleRun}-0`)
    const valueWords = page.getByTestId(`card-strength-${valueRun}-0`)

    // **The rule card says the target contradicts itself** — the boss is
    // broken, and the evidence is the target's own.
    await expect(ruleWords).toContainText('the target contradicts itself')

    // **And the value card says it is still a suspicion** — the target may be
    // wrong, or the probe may be, and a person has to say which.
    await expect(valueWords).toContainText('still a suspicion')

    // **The two are different words** — the whole point of the task.
    expect(await ruleWords.innerText()).not.toBe(await valueWords.innerText())

    // **And the raw strength word is gone**: "rule" and "value" say nothing
    // to a player, and the game is not about the labels.
    await expect(ruleWords).not.toContainText('rule')
    await expect(valueWords).not.toContainText('value')
  })

  test('the card takes the player to its target (PDS §6.2, M13-T2)', async ({ page }) => {
    await openTheHunt(page)

    // **The card's one button names the region it points at** ✅ ✅ — and the
    // name is the domain's ✅ ✅ (the guard in
    // `tests/unit/next-move-region.test.ts` holds the two lists together ✅ ✅).
    const action = page.getByTestId('next-move-action')
    // **The pointer names the region it points at** ✅ ✅ — under **its own
    // name** ✅ ✅, because the card's query is `[data-region="…"]` ✅ ✅ and
    // the button comes first in the page ✅ ✅ ⇒ ⇒ a button that carried the
    // same name would be what the query found ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the card
    // would scroll to **itself** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the bug this test was
    // written for would come back wearing a new name ✅ ✅.
    await expect(action).toHaveAttribute('data-target-region', 'campaign-market')

    // **And the region itself is one element** ✅ ✅ — the panel ✅ ✅.
    const market = page.locator('[data-region="campaign-market"]')
    await expect(market).toHaveCount(1)

    // **Before the press the market is down the page** ✅ ✅ — measured ✅ ✅:
    // the hunt's right-hand column runs *card → pool → market → the boss's
    // bar* ✅ ✅ ⇒ ⇒ so there is somewhere for the button to take the player
    // ✅ ✅ ⇒ ⇒ a test that only asked *"is the market on the page?"* would
    // pass on a button that does nothing ✅ ✅ (and that is exactly the bug
    // this test was written for ✅ ✅).
    // **The position in the document** ✅ ✅ — not the position in the
    // viewport ✅ ✅ ⚠️ ✅ ⇒ because opening the hunt presses a button ✅ ✅ ⇒
    // ⇒ and the browser scrolls to the button it pressed ✅ ✅ ⇒ ⇒ a
    // viewport-relative number would be a number about **where the page
    // happens to be** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and not about the screen ✅ ✅.
    const before = await market.evaluate((el) =>
      Math.round(el.getBoundingClientRect().top + window.scrollY),
    )
    expect(before, 'the market is already at the top, so the button has nothing to do').toBeGreaterThan(100)

    await action.click()

    // **And after the press it is at the top of the screen** ✅ ✅ — the card
    // did something the player can see ✅ ✅ (PDS §6.2: *"pressing it must do
    // something visible"*) ✅ ✅ ⇒ ⇒ and with the old `getElementById` the
    // page would not have moved at all ✅ ✅ ⇒ ⇒ **this is the assertion that
    // goes red** ✅ ✅.
    await expect
      .poll(async () => Math.round(await market.evaluate((el) => el.getBoundingClientRect().top)))
      .toBeLessThan(100)
  })

  test('the hunt opens with something to do, and it is on the screen (PDS §11, M13-T3)', async ({
    page,
  }) => {
    await openTheHunt(page)

    // **The page is back at the top** ✅ ✅ — opening the hunt presses a
    // button, and the browser scrolls to the button it pressed ✅ ✅ ⇒ ⇒ so
    // the page is left **where the player pressed** ✅ ✅ ⇒ ⇒ and the fold
    // has to be measured **from the top** ✅ ✅ ⇒ ⇒ that is where the player
    // starts ✅ ✅.
    await page.evaluate(() => window.scrollTo(0, 0))

    // **The one thing the screen says to do** ✅ ✅ — the card's button ✅ ✅ —
    // **is on the page** ✅ ✅. (Where it *is* on the screen is the card's own
    // test's business ✅ ✅ — this one is about the **first thing the player
    // can do** ✅ ✅.)
    const action = page.getByTestId('next-move-action')
    await expect(action).toBeInViewport()

    // **And the market's first buy button is on the screen once the card has
    // done its job** ✅ ✅ — the player never **hunts** for the first thing
    // they can do ✅ ✅ (PDS §11: *"there is a primary action that can be
    // pressed immediately when the room opens"*) ✅ ✅.
    //
    // **The market's rows are one probe each** ✅ ✅ — so the first row's
    // button is the first one on the page ✅ ✅.
    const firstBuy = page.locator('[data-testid^="lead-buy-"]').first()
    await expect(firstBuy).toBeVisible()
    await action.click()
    await expect(firstBuy).toBeInViewport()

    // **And it works** ✅ ✅ — a button that is on the screen and does nothing
    // is the same defect the card had ✅ ✅ ⇒ so the test presses it ✅ ✅.
    await firstBuy.click()
    await expect(page.getByTestId('campaign-prepared')).toBeVisible()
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

    // **Investigate** buys **the probe the player chose** (M10-T2). With
    // nothing chosen the command is dark and says why — it does not buy the
    // first probe on sale behind the player's back.
    const investigate = page.getByTestId('command-investigate')
    await expect(investigate).toHaveAttribute('data-available', 'no')
    await expect(investigate).toContainText('Choose a probe in the market first')

    await page.getByTestId(`lead-choose-${PRICE_PROBE}`).click()
    await expect(investigate).toHaveAttribute('data-available', 'yes')
    await investigate.click()
    // **The command asks before it spends** (M10-T3) ✅ — the panel comes up
    // ✅, and the buy happens only when the person says yes ✅.
    await expect(page.getByTestId('command-confirm')).toBeVisible()
    await page.getByTestId('command-confirm-accept').click()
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

  test('the command buys the probe the player chose (M10-T2)', async ({ page }) => {
    await openTheHunt(page)

    // **The market's first probe** — the one the command used to buy every
    // single time, whatever the player was looking at.
    //
    // **And it is a row of the market's table** ✅ ✅ (M12-T2 ✅ ✅) — the
    // market sells goods with prices ✅ ✅, and a price is only a price if the
    // prices line up ✅ ✅, so the market is a table ✅ ✅ and its probes are
    // rows ✅ ✅. The guard moved with its subject ✅ ✅ (D-150 ✅ ✅): it says
    // **the table's first row** ✅ ✅, not *"a div that happens to be there"*
    // ✅ ✅.
    await expect(
      page
        .locator('[data-testid="campaign-market"] tbody tr[data-testid^="lead-"]')
        .first(),
    ).toContainText('One coffee, every line')

    // **Nothing is chosen yet**, so the command is dark — and it says why, in
    // both languages, rather than buying a probe the player never picked.
    const investigate = page.getByTestId('command-investigate')
    await expect(investigate).toHaveAttribute('data-available', 'no')
    await expect(investigate).toContainText('Choose a probe in the market first')
    await expect(investigate).toContainText('เลือกเบาะในตลาดก่อน')

    // The player chooses the **second** probe on sale.
    await page.getByTestId(`lead-choose-${TWO_LINE_PROBE}`).click()
    await expect(page.getByTestId(`lead-chosen-${TWO_LINE_PROBE}`)).toBeVisible()
    await expect(page.getByTestId('campaign-chosen-probe')).toContainText('Two coffees, every line')

    // And now the command can be used.
    await expect(investigate).toHaveAttribute('data-available', 'yes')

    // **The plan that comes back is the chosen probe's plan** — and not the
    // first probe on sale.
    await investigate.click()
    // **The command asks before it spends** (M10-T3) ✅ — the panel names
    // the probe ✅ and the buy waits for the person ✅.
    await expect(page.getByTestId('command-confirm')).toBeVisible()
    await page.getByTestId('command-confirm-accept').click()
    await expect(page.getByTestId('campaign-prepared')).toBeVisible()
    await expect(page.getByTestId('campaign-prepared')).toContainText('Two coffees, every line')
    await expect(page.getByTestId('campaign-prepared')).not.toContainText('One coffee, every line')

    // **And nothing ran** — the command buys the probe, and the plan still
    // waits for a person (D-035).
    const cart = await (await page.request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Your cart is empty')
    await expect(page.getByTestId('campaign-pool-numbers')).toContainText('0 spent')
  })

  test('a quick look is one click, and it claims nothing (M10-T1, D-135)', async ({ page }) => {
    await openTheHunt(page)

    // **The market shows the look with a button** — this is the defect this
    // task fixes: five things with a price and nothing to buy them with.
    await expect(page.getByTestId('campaign-looks')).toBeVisible()
    await expect(page.getByTestId(`look-buy-${PRICE_LOOK}`)).toBeVisible()

    // **One click** ✅ ✅ (GAME.md §8 item G ✅ ✅, D-135 ✅ ✅) — the button
    // says what is going to happen ✅ ✅, and the look runs ✅ ✅: it walks the
    // real shop ✅, so the gate still judges it ✅ (the plan is prepared ✅,
    // checked ✅ and reserved ✅ — the click *is* the approval ✅ ✅).
    await page.getByTestId(`look-buy-${PRICE_LOOK}`).click()
    await expect(page.getByTestId('campaign-run-result')).toBeVisible({ timeout: RUN_TIMEOUT })

    // **A look claims nothing** — so the run says it could not verify
    // anything, and no finding was filed: a peek must never be dressed up as
    // a bug.
    await expect(page.getByTestId('campaign-run-result')).toContainText('inconclusive')
    await expect(page.getByTestId('campaign-run-result')).not.toContainText('confirmed_failure')
    await expect(page.getByTestId('campaign-run-result')).not.toContainText('suspected_defect')
    await expect(page.getByTestId('campaign-now')).toContainText('0 findings are filed')

    // **The shop was only read** — the basket is still empty. The shop is
    // checked over HTTP, not on the screen: the screen could be showing a
    // picture of a shop.
    const cart = await (await page.request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Your cart is empty')

    // **And the pool paid for what the look really cost** — two actions.
    await expect(page.getByTestId('campaign-pool-numbers')).toContainText('148 left of 150')
  })

  test('a quick look enters no raid, and the hunt gives up no clue (M10-T1)', async ({ page }) => {
    await openTheHunt(page)

    // **One click** (D-135) — and the look has run.
    await page.getByTestId(`look-buy-${PRICE_LOOK}`).click()
    await expect(page.getByTestId('campaign-run-result')).toBeVisible({ timeout: RUN_TIMEOUT })

    // **A look claims nothing, so nothing was found** — the run says plainly
    // that it could not verify anything, and no finding was filed: a peek
    // must never be dressed up as a bug.
    await expect(page.getByTestId('campaign-run-result')).toContainText('inconclusive')
    await expect(page.getByTestId('campaign-run-result')).not.toContainText('confirmed_failure')
    await expect(page.getByTestId('campaign-run-result')).not.toContainText('suspected_defect')
    await expect(page.getByTestId('campaign-now')).toContainText('0 findings are filed')
    await expect(page.getByTestId('shield-m1-price-check')).toHaveAttribute('data-status', 'standing')
    await expect(page.getByTestId('campaign-now')).toContainText('0 / 5')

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

    // **The room's own name** ✅ ✅ — read from the page ✅ ✅ ⇒ ⇒ so the
    // assertion holds **no copy** ✅ ✅ ⇒ ⇒ and it is read **before** the
    // switch ✅ ✅ ⇒ ⇒ because a refresh ✅ ✅ ⚠️ ✅ can empty the tab's title
    // for a moment ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and a title read at the wrong moment ✅ ✅
    // ⚠️ ✅ is a name with a hole in it ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒.
    const roomName = await page.title()

    // **The reader's language** ✅ ✅ — the file is written in **one**
    // language ✅ ✅ ⇒ the reader's ✅ ✅ ⇒ and the room's default is **Thai**
    // ✅ ✅ ⇒ so the reader **says** which one they want ✅ ✅ ⇒ the same
    // button a person presses ✅ ✅.
    await readIn(page, 'en')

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
      emptyWavesSentenceTh: string
      earned: unknown[]
      earnedSentence: string
      earnedSentenceTh: string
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

    // **And the Thai reader's file is Thai** ✅ ✅ — the room draws one
    // language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ and a file has no CSS ✅ ✅ ⇒ so
    // the file speaks **the reader's** language ✅ ✅ ⇒ and the same report ✅
    // ✅ ⇒ says the same things ✅ ✅ ⇒ in Thai ✅ ✅.
    //
    // **The words come from the JSON** ✅ ✅ — the machine's copy ✅ ✅ ⇒ which
    // is the same for both readers ✅ ✅ ⇒ ⇒ so the Thai file is checked
    // against **the report's own Thai** ✅ ✅ ⇒ and not against a sentence
    // written here ✅ ✅ ⇒ which would be a second copy that could drift ✅ ✅
    // ⚠️ ✅.
    await readIn(page, 'th')
    const [thaiMarkdown] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('campaign-report-export-markdown').click(),
    ])
    const asThai = fs.readFileSync(await thaiMarkdown.path(), 'utf8')

    expect(asThai).toContain(`# ${campaignExportTitle(roomName, 'th')}`)
    expect(asThai).toContain(asJson.emptyWavesSentenceTh)
    expect(asThai).toContain(asJson.earnedSentenceTh)
    // **And the English is not in it** ✅ ✅ — a file that carries both
    // languages ✅ ✅ ⚠️ ✅ is a file that speaks to nobody ✅ ✅ ⚠️ ✅.
    expect(asThai).not.toContain(asJson.emptyWavesSentence)
    expect(asThai).not.toContain(asJson.earnedSentence)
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

    // **The reader's language** ✅ ✅ — the file follows it ✅ ✅ ⇒ so the
    // reader says which one they want ✅ ✅.
    await readIn(page, 'en')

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

    // **And the Thai reader's file says the same thing in Thai** ✅ ✅ — the
    // **boss line** ✅ ✅ ⇒ *"1 of 5 shields broken"* ✅ ✅ ⇒ in the room's own
    // words ✅ ✅ ⇒ and **in the page's own order** ✅ ✅ ⇒ so no reader can
    // take *"5 shields broken"* off it ✅ ✅ ✅.
    await readIn(page, 'th')
    const [thaiMarkdown] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('campaign-report-export-markdown').click(),
    ])
    const asThai = fs.readFileSync(await thaiMarkdown.path(), 'utf8')

    expect(asThai).toContain(
      `${asJson.boss.broken} ${CAMPAIGN_EXPORT_WORDS.of.th} ${asJson.boss.shields} ${CAMPAIGN_EXPORT_WORDS.shieldsBroken.th}`,
    )
    expect(asThai).not.toContain('shields broken')
  })

  test('the squad and the evidence panel follow the wave (M4-T1, M4-T3)', async ({ page }) => {
    await openTheHunt(page)

    // Nothing has happened yet, and the cards say so.
    await expect(page.getByTestId('agent-planner-state').locator('[lang="en"]')).toHaveText(
      'Idle — waiting for a confirmed plan',
    )
    await expect(page.getByTestId('agent-explorer-state').locator('[lang="en"]')).toHaveText(
      'Idle — no approved plan to walk yet',
    )

    await buyProbe(page, PRICE_PROBE)
    await expect(page.getByTestId('agent-planner-state').locator('[lang="en"]')).toContainText(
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
    await expect(page.getByTestId('agent-explorer-state').locator('[lang="en"]')).toContainText(
      /Performed \d+ actions? in the browser/,
    )
    await expect(page.getByTestId('agent-verifier-state').locator('[lang="en"]')).toContainText('1 failed')
    await expect(page.getByTestId('evidence-history')).toContainText('navigate')
  })
})

/**
 * The game's sound and motion (M10-T9).
 *
 * The PM's answer was **"เพิ่มแต่มีทางปิดและไม่ทำ e2e เปราะ"** — *add it,
 * but with a way to turn it off, and without making the e2e flaky*. This is
 * that way, walked by hand in a browser:
 *
 * 1. **The switch is there** and it says which state it is in.
 * 2. **A beat is announced** — the words are looked up, not written by hand.
 * 3. **Turning it off is remembered** — the browser keeps it, the way it
 *    keeps the detective's board (D-088).
 * 4. **And the game still works with the cues off** — a cue never decides
 *    anything, so nothing on the page is waiting for a sound. That is the
 *    promise that keeps this suite from becoming flaky.
 */
test.describe("the game's sound and motion", () => {
  test('the switch is there, and turning it off is remembered (M10-T9)', async ({ page }) => {
    await openTheHunt(page)

    // **The switch is on the screen**, and it says which state it is in.
    const toggle = page.getByTestId('sound-toggle')
    await expect(toggle).toBeVisible()
    await expect(toggle).toHaveAttribute('data-sound', 'on')
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')

    // **A beat is announced** — the words are the game's own, looked up in
    // the domain, and the banner is out of the way (it takes no clicks).
    await buyProbe(page, PRICE_PROBE)
    const beat = page.getByTestId('campaign-beat')
    await expect(beat).toBeVisible()
    await expect(beat).toContainText('A probe is on the table')

    // **Turning it off** — and the cue that is on the screen goes with it.
    await toggle.click()
    await expect(toggle).toHaveAttribute('data-sound', 'off')
    await expect(toggle).toHaveAttribute('aria-pressed', 'false')
    expect(await beat.count(), 'the cue was still on the screen with the switch off').toBe(0)

    // **And it is remembered**: the browser keeps the setting, the way it
    // keeps the board — and the page says which state it is in after a
    // reload, not before it.
    await page.reload()
    await expect(page.getByTestId('sound-toggle')).toHaveAttribute('data-sound', 'off')

    // **The game still works with the cues off** — a probe is bought, the
    // plan comes back, and the beat says nothing at all.
    await buyProbe(page, PRICE_PROBE)
    await expect(page.getByTestId('campaign-prepared')).toBeVisible()
    expect(
      await page.getByTestId('campaign-beat').count(),
      'the cue spoke even though the switch was off',
    ).toBe(0)
  })
})
