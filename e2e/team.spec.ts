import { DatabaseSync } from 'node:sqlite'
import path from 'node:path'

import { expect, test, type Page } from '@playwright/test'

/**
 * The team, on the mission door (M7-T3, M7-T4).
 *
 * The PM's answer — *"2 เอเจนต์ 2 runs ตามลำดับ"* — is that the squad becomes
 * **two agents that work**, one after the other. This file proves it does,
 * from the outside:
 *
 * 1. **Two agents, each with its own state.** The Explorer's card says what
 *    the Explorer did and the Chaos Tester's card says what the Chaos Tester
 *    did. They are two runs with two browsers and two sets of evidence, and a
 *    card that showed one run's numbers under both names would be a panel
 *    that lies about its own state.
 * 2. **The second does not overwrite the first.** The follow-up run happens
 *    on the same screen, and the Explorer's own summary must still be there
 *    afterwards.
 * 3. **The team is a function of the stored rows.** A reader who opens the
 *    database finds the same runs, the same agents and the same counts the
 *    page found.
 *
 * This is deliberately **end to end**: the real arena, the real browser, the
 * real demo store, and the real database on disk.
 *
 * **The store has one world per visitor** (D-079), and the reset clears every
 * world, so this file starts from an empty shop and leaves an empty shop
 * behind.
 */

const DEMO_ORIGIN = 'http://127.0.0.1:3101'

/** The store answers a reset only to the arena. */
const ARENA_HEADER = { 'x-demo-reset': '1' }

/** A run opens a browser of its own; it is not quick. */
const RUN_TIMEOUT = 120_000

/** Where the arena keeps its records. */
const DATABASE = path.join(process.cwd(), 'storage', 'arena.db')

/** Reset the shop, so a run starts from the state it promises. */
async function resetTheStore(page: Page): Promise<void> {
  await page.request.post(`${DEMO_ORIGIN}/__test__/reset`, {
    headers: ARENA_HEADER,
    failOnStatusCode: false,
  })
}

/**
 * The team in the database, read by someone who is not the page.
 *
 * Raw SQL on purpose: the promise is that a reader with the database open
 * finds the same thing the page found, and a reader that used the project's
 * own code would only prove that the code agrees with itself.
 */
function readTheTeamFromTheDatabase(): {
  rootId: string
  members: { id: string; agentRole: string | null; actions: number }[]
  checks: number
} {
  const db = new DatabaseSync(DATABASE)
  try {
    const root = db
      .prepare('SELECT team_id FROM test_runs WHERE team_id IS NOT NULL ORDER BY started_at DESC LIMIT 1')
      .get() as { team_id: string } | undefined
    if (root === undefined) throw new Error('no team has been written down')

    const members = db
      .prepare(
        'SELECT id, agent_role, action_count FROM test_runs WHERE id = ? OR team_id = ? ORDER BY started_at, id',
      )
      .all(root.team_id, root.team_id) as {
      id: string
      agent_role: string | null
      action_count: number
    }[]

    const checks = db
      .prepare(
        'SELECT COUNT(*) AS count FROM verification_checks WHERE run_id = ? OR run_id IN (SELECT id FROM test_runs WHERE team_id = ?)',
      )
      .get(root.team_id, root.team_id) as { count: number }

    return {
      rootId: root.team_id,
      members: members.map((member) => ({
        id: member.id,
        agentRole: member.agent_role,
        actions: member.action_count,
      })),
      checks: checks.count,
    }
  } finally {
    db.close()
  }
}

test.describe('the team, on the mission door', () => {
  test.beforeEach(async ({ page }) => {
    await resetTheStore(page)
  })

  // The shop has one basket for everybody, so this file leaves an empty shop
  // behind. (The `page` fixture is a test fixture — it cannot be used in
  // `afterAll`, which is a worker-scoped hook.)
  test.afterEach(async ({ page }) => {
    await resetTheStore(page)
  })

  test('two agents, each with its own state, and the second keeps the first (M7-T3)', async ({
    page,
  }) => {
    await page.goto('/arena/m1-price-check')

    // **The Explorer runs first.** It walks the journey and finds the seams.
    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    // The Explorer's card says what the Explorer did.
    await expect(page.getByTestId('agent-explorer-state').locator('[lang="en"]')).toContainText(
      /Performed \d+ actions? in the browser/,
    )
    // And the Chaos Tester's card says it is waiting for something to push
    // at — offering suggestions is not the same as having run.
    await expect(page.getByTestId('agent-chaos-tester-state')).toContainText(
      'Waiting for the Explorer to finish',
    )
    await expect(page.getByTestId('agent-chaos-tester')).toHaveAttribute('data-status', 'idle')

    // **The Chaos Tester runs second**, on a suggestion built from what the
    // Explorer found.
    await page.getByTestId('command-edge-case').click()
    await expect(page.getByTestId('suggestion-card').first()).toBeVisible({ timeout: 30_000 })

    const chaos = page.getByTestId('suggestion-card').filter({ hasText: 'chaos' }).first()
    await expect(chaos).toBeVisible()

    // A suggestion that may change the target needs an explicit approval: a
    // name **and** a reason.
    const reason = chaos.getByTestId('suggestion-reason')
    if (await reason.count() > 0) {
      await reason.fill('because an unknown promo code must be refused')
    }
    await chaos.getByTestId('suggestion-confirm').click()

    // Two runs are on the record now — the second one does not replace the
    // first.
    await expect(page.getByTestId('run-summary-view')).toHaveCount(2, { timeout: RUN_TIMEOUT })

    // **Each agent's card carries its own numbers.**
    await expect(page.getByTestId('agent-explorer-state').locator('[lang="en"]')).toContainText(
      /Performed \d+ actions? in the browser/,
    )
    await expect(page.getByTestId('agent-chaos-tester-state')).toContainText(
      /Tried \d+ actions? against the seams the Explorer found/,
    )
    await expect(page.getByTestId('agent-chaos-tester')).toHaveAttribute('data-status', 'done')

    // And the two runs are two runs, told apart by their own headings.
    await expect(page.getByTestId('run-summary-view').first()).toContainText('The Explorer’s run')
    await expect(page.getByTestId('run-summary-view').last()).toContainText(
      'The follow-up run — the Chaos Tester',
    )

    // The Explorer found a confirmed failure in this mission, and the Chaos
    // Tester's own check is judged separately: the Verifier's card is about
    // **the team's** checks.
    await expect(page.getByTestId('agent-verifier-state').locator('[lang="en"]')).toContainText(
      /Judged \d+ checks? from 2 agents/,
    )
  })

  test('a reader with the database open finds the same thing the page found (M7-T4)', async ({
    page,
  }) => {
    await page.goto('/arena/m1-price-check')

    await page.getByTestId('run-prepare').click()
    await expect(page.getByTestId('run-plan')).toBeVisible()
    await page.getByTestId('run-confirm').click()
    await expect(page.getByTestId('run-done')).toBeVisible({ timeout: RUN_TIMEOUT })

    await page.getByTestId('command-edge-case').click()
    await expect(page.getByTestId('suggestion-card').first()).toBeVisible({ timeout: 30_000 })

    const chaos = page.getByTestId('suggestion-card').filter({ hasText: 'chaos' }).first()
    const reason = chaos.getByTestId('suggestion-reason')
    if (await reason.count() > 0) {
      await reason.fill('because an unknown promo code must be refused')
    }
    await chaos.getByTestId('suggestion-confirm').click()
    await expect(page.getByTestId('run-summary-view')).toHaveCount(2, { timeout: RUN_TIMEOUT })

    // **The database, read by someone else.**
    const team = readTheTeamFromTheDatabase()
    expect(team.members).toHaveLength(2)
    expect(team.members.map((member) => member.agentRole)).toEqual(['explorer', 'chaos'])

    // **The page**, showing the same team.
    await page.goto(`/runs/${team.rootId}`)
    await expect(page.getByTestId('report-team')).toBeVisible()
    await expect(page.getByTestId('report-team-members')).toContainText(team.rootId)
    await expect(page.getByTestId('report-team-member')).toHaveCount(2)

    // The counts the page shows are the counts the rows hold.
    await expect(page.getByTestId('report-team-counts')).toContainText(
      `${team.members.length} runs`,
    )
    await expect(page.getByTestId('report-team-counts')).toContainText(`${team.checks} checks`)

    // And every run the page names is a run the database holds.
    for (const member of team.members) {
      await expect(page.getByTestId('report-team-members')).toContainText(member.id)
    }
  })
})
