import type { AddressInfo } from 'node:net'

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import { server as demoServer, reset } from '../../demo/server.mjs'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { RunBrowser } from '@/runner/browser/run-context'
import { ActionExecutor } from '@/runner/executor/executor'
import { PlanRunner, runPlan, type ActionRunner } from '@/runner/plan/plan-runner'
import { confirmedRequest } from './helpers/plan'

/**
 * The plan runner, against a real browser and a real shop.
 *
 * `plan-runner.test.ts` proves the rules with a runner that is not a browser.
 * This file proves the real executor obeys them: that a budget of three
 * really stops a ten-action plan, that the wall clock really cuts an action
 * short, and that a run gives its browser back when it stops.
 */

let demoPort = 0

let browser: Browser
let runBrowser: RunBrowser

/** The shop, as a run is allowed to see it. */
function demoTarget(): TargetDeclaration {
  return {
    origin: `http://127.0.0.1:${demoPort}`,
    addresses: ['127.0.0.1'],
    paths: DEMO_PATH_POLICY,
  }
}

const demoBase = () => `http://127.0.0.1:${demoPort}`

beforeAll(async () => {
  await new Promise<void>((resolve) => demoServer.listen(0, '127.0.0.1', resolve))
  demoPort = (demoServer.address() as AddressInfo).port

  browser = await chromium.launch()
  runBrowser = new RunBrowser(browser)
}, 60_000)

afterAll(async () => {
  await runBrowser?.closeAll()
  await browser?.close()
  await new Promise<void>((resolve, reject) =>
    demoServer.close((err) => (err ? reject(err) : resolve())),
  )
})

beforeEach(() => {
  reset()
})

let runCounter = 0

/** Open a context and an executor on it. */
async function openExecutor(): Promise<{ executor: ActionExecutor; runId: string }> {
  runCounter += 1
  const runId = `plan-${runCounter}`
  const run = await runBrowser.openContext(runId)
  const executor = await ActionExecutor.open(run.context, { target: demoTarget() })
  return { executor, runId }
}

describe('the plan runner and the budget', () => {
  it(
    'a budget of three stops a ten-action plan',
    async () => {
      const { executor } = await openExecutor()

      const plan = new PlanRunner(executor, {
        budget: { maxActions: 3, maxDurationMs: 30_000 },
      })

      const result = await plan.run(
        confirmedRequest(
          [
            { type: 'navigate', url: `${demoBase()}/` },
            { type: 'read_text', selector: 'h1' },
            { type: 'read_text', selector: 'h1' },
            // The fourth action would have moved the page to the cart. It must
            // not have run at all.
            { type: 'navigate', url: `${demoBase()}/cart` },
            { type: 'read_text', selector: 'h1' },
            { type: 'read_text', selector: 'h1' },
            { type: 'navigate', url: `${demoBase()}/cart` },
            { type: 'read_text', selector: 'h1' },
            { type: 'read_text', selector: 'h1' },
            { type: 'navigate', url: `${demoBase()}/cart` },
          ],
          { target: demoTarget() },
        ),
      )

      expect(result.outcomes).toHaveLength(3)
      expect(result.actionsUsed).toBe(3)
      expect(result.stop.reason).toBe('budget_exhausted')

      // The fourth action did not run — the page never moved to the cart.
      expect(executor.currentUrl).toBe(`${demoBase()}/`)
    },
    60_000,
  )

  it(
    'the wall clock cuts the action that is running short',
    async () => {
      const { executor } = await openExecutor()

      const plan = new PlanRunner(executor, {
        budget: { maxActions: 10, maxDurationMs: 400 },
      })

      const startedAt = Date.now()
      const result = await plan.run(
        confirmedRequest(
          [
            // A wait of two seconds, under a run that has four hundred
            // milliseconds left. The wait may not outlive the run.
            { type: 'wait_for', timeoutMs: 2_000 },
            { type: 'read_text', selector: 'h1' },
          ],
          { target: demoTarget() },
        ),
      )
      const elapsed = Date.now() - startedAt

      expect(result.outcomes).toHaveLength(1)
      expect(result.stop.reason).toBe('wall_clock_exceeded')
      // The wait was cut to what was left of the run, not the two seconds it
      // asked for.
      expect(elapsed).toBeLessThan(2_000)
      expect(result.outcomes[0]?.status).toBe('ok')
    },
    60_000,
  )

  it(
    'gives the browser back when the run stops',
    async () => {
      runCounter += 1
      const runId = `plan-close-${runCounter}`
      const run = await runBrowser.openContext(runId)

      const result = await runPlan(
        run,
        confirmedRequest([{ type: 'navigate', url: `${demoBase()}/` }], { target: demoTarget() }),
        {
          budget: { maxActions: 5, maxDurationMs: 30_000 },
          executor: { target: demoTarget() },
        },
      )

      expect(result.stop.reason).toBe('plan_complete')
      // The run's context is gone: the browser does not hold it any more.
      expect(runBrowser.liveRunIds).not.toContain(runId)
      await expect(run.snapshot()).rejects.toThrow()
    },
    60_000,
  )

  it(
    'gives the browser back even when the plan stops early',
    async () => {
      runCounter += 1
      const runId = `plan-close-early-${runCounter}`
      const run = await runBrowser.openContext(runId)

      const result = await runPlan(
        run,
        confirmedRequest([
          { type: 'navigate', url: `${demoBase()}/` },
          { type: 'read_text', selector: 'h1' },
          { type: 'read_text', selector: 'h1' },
          { type: 'read_text', selector: 'h1' },
        ], { target: demoTarget() }),
        {
          budget: { maxActions: 2, maxDurationMs: 30_000 },
          executor: { target: demoTarget() },
        },
      )

      expect(result.stop.reason).toBe('budget_exhausted')
      expect(runBrowser.liveRunIds).not.toContain(runId)
      await expect(run.snapshot()).rejects.toThrow()
    },
    60_000,
  )
})

describe('the executor is a plan runner’s runner', () => {
  it('satisfies the port the plan runner needs', async () => {
    // The plan runner takes a port, not a class. The real executor has to
    // satisfy it, or the runner is talking to something else than it thinks.
    const { executor } = await openExecutor()
    const asPort: ActionRunner = executor
    expect(asPort).toBe(executor)
  })
})
