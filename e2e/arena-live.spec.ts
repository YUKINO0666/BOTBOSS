import { expect, test, type Page } from '@playwright/test'

/**
 * The mission door while it works (M4-T1, M4-T2, M4-T3).
 *
 * The shell spec (`arena.spec.ts`) proves the regions are **there**. This file
 * proves they are **alive**:
 *
 * 1. **The squad** (spec §5 C) says what it is doing, and what it says
 *    changes with the run — a squad that always said *"idle"* would be a
 *    panel that lies about its own state.
 * 2. **The commands** (spec §5 E) are **pressed**, one by one. A command that
 *    is available but does nothing is the failure the spec names, and the
 *    only way to prove there is no dead button is to push every one of them.
 * 3. **The evidence panel** (spec §5 D) follows the run while it happens: the
 *    arena publishes what the browser is doing, and the panel shows it.
 *
 * This is deliberately **end to end**: the real arena, the real browser, the
 * real demo store. The unit tests prove the seams refuse a bad request; only
 * this can prove that a person watching the page sees the truth.
 *
 * **The store has one world per visitor** (D-079), and the reset clears every
 * world, so this file starts from an empty shop and leaves an empty shop
 * behind.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** The run opens a browser of its own; it is not quick. */
const RUN_TIMEOUT = 120_000

/** The panel asks the arena every 400 ms while the run is going. */
const LIVE_TIMEOUT = 15_000

/** Reset the shop, so a run starts from the state it promises. */
async function resetTheStore(page: Page): Promise<void> {
  await page.request.post(`${DEMO_ORIGIN}/__test__/reset`, {
    headers: ARENA_HEADER,
    failOnStatusCode: false,
  })
}

/** Prepare a plan and confirm it, and wait for the run to finish. */
async function runTheMission(page: Page): Promise<void> {
  await page.getByTestId('run-prepare').click()
  await expect(page.getByTestId('run-plan')).toBeVisible()
  await page.getByTestId('run-confirm').click()
  await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })
}

test.describe('the squad, the commands and the evidence', () => {
  test.beforeEach(async ({ page }) => {
    await resetTheStore(page)
  })

  // The shop has one basket for everybody, so this file leaves an empty shop
  // behind. (The `page` fixture is a test fixture — it cannot be used in
  // `afterAll`, which is a worker-scoped hook.)
  test.afterEach(async ({ page }) => {
    await resetTheStore(page)
  })

  test('the squad says what it is doing, and it changes (M4-T1)', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    // Nothing has happened yet, and the cards say so — in the squad's own
    // words, not in a generic "idle".
    await expect(page.getByTestId('agent-planner-state').locator('[lang="en"]')).toHaveText(
      'Idle — waiting for a confirmed plan',
    )
    await expect(page.getByTestId('agent-explorer-state').locator('[lang="en"]')).toHaveText(
      'Idle — no approved plan to walk yet',
    )
    await expect(page.getByTestId('agent-verifier-state').locator('[lang="en"]')).toHaveText(
      'Idle — nothing to check yet',
    )
    await expect(page.getByTestId('agent-planner')).toHaveAttribute('data-status', 'idle')

    // A plan on the table is a fact the planner card reports.
    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await expect(page.getByTestId('agent-planner-state').locator('[lang="en"]')).toContainText(
      'waiting for your approval',
    )
    await expect(page.getByTestId('agent-planner')).toHaveAttribute('data-status', 'done')

    // And after the run, the cards carry the run's **own** numbers — the
    // actions it spent and the verdicts it reached. A card that said
    // "working hard" would prove nothing; these are counts.
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    await expect(page.getByTestId('agent-planner-state').locator('[lang="en"]')).toContainText('that ran')
    await expect(page.getByTestId('agent-explorer-state').locator('[lang="en"]')).toContainText(
      /Performed \d+ actions? in the browser/,
    )
    await expect(page.getByTestId('agent-verifier-state').locator('[lang="en"]')).toContainText(
      'Judged 1 check — 1 failed',
    )
    await expect(page.getByTestId('agent-verifier-state').locator('[lang="en"]')).toContainText('confirmed_failure')
    await expect(page.getByTestId('agent-explorer')).toHaveAttribute('data-status', 'done')
  })

  test('the evidence panel follows the run while it happens (M4-T3)', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()

    // **The run publishes itself.** The panel polls this route, so asking it
    // directly proves the publication itself and not only the panel's
    // rendering of it. The window is the run's own: the browser the runner
    // opens takes seconds, and the publication is there for all of it.
    const published = await page.evaluate(async () => {
      for (let attempt = 0; attempt < 150; attempt += 1) {
        const response = await fetch('/api/runs/progress?mission=m1-price-check', {
          cache: 'no-store',
        })
        if (response.status === 200) {
          return { status: 200 as const, body: (await response.json()) as Record<string, unknown> }
        }
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      return { status: 0 as const, body: null }
    })

    expect(published.status).toBe(200)
    expect(published.body?.phase).toBe('running')
    expect(published.body?.maxActions).toBe(30)
    expect(Array.isArray(published.body?.steps)).toBe(true)
    expect(Array.isArray(published.body?.actions)).toBe(true)

    // And the panel shows the action the browser is on — the plan's **next**
    // step, while the run is going.
    await expect(page.getByTestId('evidence-current-action')).toBeVisible({ timeout: LIVE_TIMEOUT })
    await expect(page.getByTestId('evidence-current')).toContainText('Current browser action')

    // When the run is over the panel shows what it did, and what it found.
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })
    await expect(page.getByTestId('evidence-history')).toContainText('navigate')
    await expect(page.getByTestId('evidence-expectation')).toContainText('fail')
  })

  test('every command on the mission door does something (M4-T2)', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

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

    // **Investigate** prepares a plan — the same plan the controls show, and
    // nothing runs.
    await expect(page.getByTestId('command-investigate')).toHaveAttribute('data-available', 'yes')
    await page.getByTestId('command-investigate').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await expect(page.getByTestId('run-status').locator('[lang="en"]')).toHaveText(
      'Plan prepared, not confirmed',
    )

    // **Skip this lead** throws the plan away without running it.
    await expect(page.getByTestId('command-skip-lead')).toHaveAttribute('data-available', 'yes')
    await page.getByTestId('command-skip-lead').click()
    await expect(page.getByTestId('run-plan')).toHaveCount(0)
    // **The strip's own word, in the room's English half** ✅ ✅ — the strip
    // is a **pair** ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒ and the room hides the half the
    // reader is not reading ✅ ✅ ⇒ ⇒ ⇒ so the assertion asks for the half it
    // means ✅ ✅ ⇒ ⇒ ⇒ ⇒.
    await expect(page.getByTestId('run-status').locator('[lang="en"]')).toHaveText('Not started')

    // A run, so the three commands that need one have something to work on.
    await runTheMission(page)

    // **Inspect the previous action** shows the last thing the browser did.
    await expect(page.getByTestId('command-inspect-previous')).toHaveAttribute(
      'data-available',
      'yes',
    )
    await page.getByTestId('command-inspect-previous').click()
    await expect(page.getByTestId('inspected-action')).toBeVisible()
    await expect(page.getByTestId('inspected-action')).toContainText('The last action')

    // **Try an edge case** asks the Explorer and the Chaos Tester, and their
    // answers arrive.
    await expect(page.getByTestId('command-edge-case')).toHaveAttribute('data-available', 'yes')
    await page.getByTestId('command-edge-case').click()
    await expect(page.getByTestId('suggestion-card').first()).toBeVisible({ timeout: 30_000 })
    await expect(page.getByTestId('run-suggestions')).toContainText('explorer')

    // **End the raid and generate the report** opens the report of the run
    // that just happened.
    await expect(page.getByTestId('command-end-raid')).toHaveAttribute('data-available', 'yes')
    await page.getByTestId('command-end-raid').click()
    await expect(page.getByTestId('report')).toBeVisible()
    await expect(page).toHaveURL(/\/runs\/run-/)
  })

  test('a command that cannot be used says why, in both languages (M4-T2)', async ({ page }) => {
    await page.goto('/arena/m1-price-check')

    // The mission door raises no cards, so there is no suspected bug to prove
    // — and the command says exactly that, rather than saying "unavailable".
    const command = page.getByTestId('command-verify-suspected')
    await expect(command).toBeDisabled()
    await expect(command).toHaveAttribute('data-available', 'no')
    await expect(command).toContainText(
      'No check has failed yet, so there is no suspected bug to prove.',
    )
    await expect(command).toContainText(
      'ยังไม่มีการตรวจสอบใดที่ล้มเหลว จึงไม่มีบั๊กที่สงสัยให้ยืนยัน',
    )

    // Every command that is dark says something **specific** — the reason is
    // never the bare word "unavailable".
    const dark = page.locator('[data-testid^="command-"][data-available="no"]')
    const count = await dark.count()
    expect(count).toBeGreaterThan(0)
    for (let index = 0; index < count; index += 1) {
      const text = (await dark.nth(index).innerText()).trim()
      expect(text.length).toBeGreaterThan(20)
      expect(text.toLowerCase()).not.toContain('unavailable')
    }
  })
})
