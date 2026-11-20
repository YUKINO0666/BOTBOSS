import { expect, test, type Page } from '@playwright/test'

/**
 * The command area asks before it spends (M10-T3 — GAME.md §8 ข้อ 0.3).
 *
 * The hunt's *"Investigate this element"* buys a probe from the market, and
 * pressing it used to start the buy **straight away**: the player never saw
 * what they were about to get, and the pool was already smaller by the time
 * they understood what they had pressed.
 *
 * This file is the browser's own proof of the step:
 *
 * 1. pressing the command shows the **panel** and buys **nothing**;
 * 2. the panel names the probe the player chose and what it costs;
 * 3. **cancelling** buys nothing — the player changed their mind and the
 *    pool is untouched;
 * 4. **accepting** buys the probe the player chose — and the plan still
 *    waits for a person to approve it (D-035).
 *
 * The demo store has one basket for everybody and the reset clears it, so
 * this file starts from an empty shop and leaves an empty shop behind.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/**
 * The price raid's **second** probe.
 *
 * The command used to buy the first probe on sale whatever the player was
 * looking at (M10-T2), so this is the probe that proves the command buys
 * **the one the player picked**.
 */
const SECOND_PROBE = 'price-two-line-total'

/** The probe's own name, as the market holds it. */
const SECOND_PROBE_TITLE = 'Two coffees, every line'

/** Reset the shop, so a wave starts from the state it promises. */
async function resetTheStore(page: Page): Promise<void> {
  await page.request.post(`${DEMO_ORIGIN}/__test__/reset`, {
    headers: ARENA_HEADER,
    failOnStatusCode: false,
  })
}

/** Open a hunt. */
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
}

/** Choose a probe for the command — choosing is not buying. */
async function chooseProbe(page: Page, leadId: string): Promise<void> {
  await page.getByTestId(`lead-choose-${leadId}`).check()
  await expect(page.getByTestId(`lead-chosen-${leadId}`)).toBeVisible()
}

test.describe('the command area asks before it spends (M10-T3)', () => {
  test.beforeEach(async ({ page }) => {
    await resetTheStore(page)
  })

  test.afterEach(async ({ page }) => {
    await resetTheStore(page)
  })

  test('the hunt buys nothing until the player says so', async ({ page }) => {
    await openTheHunt(page)
    await chooseProbe(page, SECOND_PROBE)

    // **The command says what it will do** — the hunt names the probe the
    // command will buy (M10-T2), so the command is never a surprise.
    await expect(page.getByTestId('campaign-chosen-probe')).toContainText(SECOND_PROBE_TITLE)

    // **The price the market shows**, read from the market's own card.
    const cost = (await page.getByTestId(`lead-cost-${SECOND_PROBE}`).textContent()) ?? ''
    const actions = /(\d+)\s+action/.exec(cost)?.[1] ?? ''
    expect(actions).not.toBe('')

    // **The command is pressed — and nothing is bought.** The panel appears,
    // and no plan has been prepared.
    await page.getByTestId('command-investigate').click()
    await expect(page.getByTestId('command-confirm')).toBeVisible()
    await expect(page.getByTestId('campaign-prepared')).toHaveCount(0)

    // **The panel names the probe and says what it costs** — in both
    // languages, because the room has two.
    await expect(page.getByTestId('command-confirm')).toContainText(SECOND_PROBE_TITLE)
    await expect(page.getByTestId('command-confirm')).toContainText(actions)
    await expect(page.getByTestId('command-confirm')).toContainText('กาแฟสองแก้ว ทุกบรรทัด')

    // **Cancelling buys nothing.** The player changed their mind, and the
    // pool is exactly as it was.
    await page.getByTestId('command-confirm-cancel').click()
    await expect(page.getByTestId('command-confirm')).toHaveCount(0)
    await expect(page.getByTestId('campaign-prepared')).toHaveCount(0)
    await expect(page.getByTestId('campaign-pool-numbers')).toContainText('150 left of 150')

    // **Accepting buys the probe the player chose** — and the plan still
    // waits for a person to approve it (D-035): the panel comes back, and
    // nothing has run.
    await page.getByTestId('command-investigate').click()
    await expect(page.getByTestId('command-confirm')).toBeVisible()
    await page.getByTestId('command-confirm-accept').click()

    await expect(page.getByTestId('campaign-prepared')).toBeVisible()
    await expect(page.getByTestId('campaign-pool-numbers')).toContainText('150 left of 150')

    // **Nothing has run.** The shop is checked over HTTP, not on the screen:
    // the screen could be showing a picture of a shop.
    const cart = await (await page.request.get(`${DEMO_ORIGIN}/cart`)).text()
    expect(cart).toContain('Your cart is empty')
  })

  test('a command that does not spend does not ask', async ({ page }) => {
    await openTheHunt(page)

    // **A wave, so there is a last run to read** ✅ — the command is dark
    // without one ✅, and a dark command is not what this test is about ✅.
    await page.getByTestId(`lead-buy-${SECOND_PROBE}`).click()
    await expect(page.getByTestId('campaign-prepared')).toBeVisible()
    await page.getByTestId('campaign-confirm').click()
    await expect(page.getByTestId('campaign-run-result')).toBeVisible({ timeout: 90_000 })

    // **Reading the last run spends nothing**, so it asks nothing.
    await page.getByTestId('command-inspect-previous').click()
    await expect(page.getByTestId('command-confirm')).toHaveCount(0)
  })
})
