import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import type { ActionLogEntry } from '@/domain/evidence/action-log'
import { statusForStop } from '@/domain/runs/budget'
import { judgeFailure } from '@/domain/runs/failure'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { RunBrowser } from '@/runner/browser/run-context'
import { ActionExecutor } from '@/runner/executor/executor'
import { PlanRunner, runPlan } from '@/runner/plan/plan-runner'
import { confirmedRequest } from './helpers/plan'

/**
 * What the runner does when things go wrong.
 *
 * Three ways a run can fail, and the difference between them decides what the
 * report may claim:
 *
 * - the **browser fell over** — the machinery broke;
 * - the **target did not answer** — the thing under test was never reached;
 * - the **page did not do what it was asked** — the thing under test answered,
 *   and said no.
 *
 * The first two are the infrastructure's; the third is the target's, and the
 * third is the only one that may ever be reported as a possible defect.
 *
 * These are integration tests on purpose. A fake runner can be told to fail;
 * it cannot fall over.
 */

/** A port nothing listens on. */
const DEAD_PORT = 3999

let browser: Browser
let runBrowser: RunBrowser

/** A target that never answers: the connection is accepted, then silence. */
let silentPort = 0
let silentServer: Server

/** A target that answers, and then never finishes loading. */
let slowPort = 0
let slowServer: Server

function target(port: number): TargetDeclaration {
  return {
    origin: `http://127.0.0.1:${port}`,
    addresses: ['127.0.0.1'],
    paths: { allowed: ['/', '/slow'] },
  }
}

beforeAll(async () => {
  // Accepts the connection and says nothing at all.
  silentServer = createServer(() => {})
  await new Promise<void>((resolve) => silentServer.listen(0, '127.0.0.1', resolve))
  silentPort = (silentServer.address() as AddressInfo).port

  // Answers with the document's head, and never ends the response — so the
  // page's load event never fires.
  slowServer = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.write('<!doctype html><title>Slow</title><h1>Slow</h1>')
  })
  await new Promise<void>((resolve) => slowServer.listen(0, '127.0.0.1', resolve))
  slowPort = (slowServer.address() as AddressInfo).port

  browser = await chromium.launch()
  runBrowser = new RunBrowser(browser)
}, 60_000)

afterAll(async () => {
  await runBrowser?.closeAll()
  await browser?.close()
  await new Promise<void>((resolve) => silentServer.close(() => resolve()))
  await new Promise<void>((resolve) => slowServer.close(() => resolve()))
})

let runCounter = 0

describe('a target that never answers', () => {
  it(
    'is an infrastructure failure, and the run says so',
    async () => {
      // The plan's own requirement: an unreachable target must not become a
      // finding, and the run that could not be carried out must say so.
      runCounter += 1
      const runId = `unreachable-${runCounter}`
      const run = await runBrowser.openContext(runId)

      const result = await runPlan(
        run,
        confirmedRequest([{ type: 'navigate', url: `http://127.0.0.1:${DEAD_PORT}/` }], { target: target(DEAD_PORT) }),
        { executor: { target: target(DEAD_PORT) } },
      )

      expect(result.outcomes).toHaveLength(1)
      expect(result.outcomes[0]?.status).toBe('failed')
      expect(result.outcomes[0]?.status === 'failed' && result.outcomes[0].code).toBe(
        'TARGET_UNREACHABLE',
      )
      expect(statusForStop(result.stop.reason)).toBe('infra_failure')
      expect(result.stop.reason).toBe('infra_failure')
      expect(result.cleanup.failures).toEqual([])
    },
    60_000,
  )

  it(
    'stops the plan, so the actions after it are not failures of the product',
    async () => {
      runCounter += 1
      const run = await runBrowser.openContext(`unreachable-plan-${runCounter}`)

      const result = await runPlan(
        run,
        confirmedRequest([
          { type: 'navigate', url: `http://127.0.0.1:${DEAD_PORT}/` },
          { type: 'read_text', selector: 'h1' },
          { type: 'read_text', selector: 'h1' },
        ], { target: target(DEAD_PORT) }),
        { executor: { target: target(DEAD_PORT) } },
      )

      // Only the first action ran. The other two would have failed for the
      // same reason, and each would have looked like a defect of the shop.
      expect(result.outcomes).toHaveLength(1)
      expect(result.actionsUsed).toBe(1)
      expect(result.stop.reason).toBe('infra_failure')
    },
    60_000,
  )

  it(
    'does not wait thirty seconds for a target that says nothing',
    async () => {
      // The chain resolution used to have no timeout of its own, so it took
      // Playwright's default of thirty seconds: twenty-one times over a
      // 1 500 ms cap, and over the run's wall clock with it. Measured before
      // the fix: 31 524 ms for a run whose cap was 1 500 ms.
      runCounter += 1
      const run = await runBrowser.openContext(`silent-${runCounter}`)

      const startedAt = Date.now()
      const result = await runPlan(
        run,
        confirmedRequest([{ type: 'navigate', url: `http://127.0.0.1:${silentPort}/slow` }], { target: target(silentPort) }),
        {
          budget: { maxActions: 5, maxDurationMs: 5_000 },
          executor: { target: target(silentPort) },
        },
      )
      const elapsed = Date.now() - startedAt

      expect(statusForStop(result.stop.reason)).toBe('infra_failure')
      // Not Playwright's default of thirty seconds.
      expect(elapsed).toBeLessThan(15_000)
      // And not much more than the run's own five seconds — the browser's
      // teardown is the only thing past the budget.
      expect(elapsed).toBeLessThan(8_000)
    },
    60_000,
  )
})

describe('a browser that falls over', () => {
  it(
    'is an infrastructure failure, not a finding',
    async () => {
      const own = await chromium.launch()
      const ownRunBrowser = new RunBrowser(own)
      const run = await ownRunBrowser.openContext('crashed')
      const executor = await ActionExecutor.open(run.context, { target: target(DEAD_PORT) })

      await own.close()

      const result = await new PlanRunner(executor).run(
        confirmedRequest([{ type: 'navigate', url: `http://127.0.0.1:${DEAD_PORT}/` }], {
          target: target(DEAD_PORT),
        }),
      )

      const outcome = result.outcomes[0]
      expect(outcome?.status).toBe('failed')
      expect(outcome?.status === 'failed' && outcome.code).toBe('BROWSER_CRASHED')
      expect(result.stop.reason).toBe('infra_failure')
      expect(statusForStop(result.stop.reason)).toBe('infra_failure')
    },
    60_000,
  )

  it(
    'leaves the run with a result instead of an exception',
    async () => {
      // Closing a run whose browser has fallen over used to throw from the
      // cleanup, which replaced the run's result and skipped the closing of
      // the context. A broken run must still be a record.
      const own = await chromium.launch()
      const ownRunBrowser = new RunBrowser(own)
      const runId = 'crashed-run'
      const run = await ownRunBrowser.openContext(runId)

      const promise = runPlan(
        run,
        confirmedRequest([{ type: 'navigate', url: `http://127.0.0.1:${DEAD_PORT}/` }], { target: target(DEAD_PORT) }),
        { executor: { target: target(DEAD_PORT) } },
      )
      setTimeout(() => {
        void own.close()
      }, 250)

      const result = await promise

      expect(result.stop.reason).toBe('infra_failure')
      // The context was given back even though the browser had fallen over.
      expect(ownRunBrowser.liveRunIds).not.toContain(runId)
    },
    60_000,
  )
})

describe('a target that answers and then stalls', () => {
  it(
    'is a suspected defect, and not an infrastructure failure',
    async () => {
      // The PM's split: the target answered, so the failure is about the
      // page. Calling it an infrastructure failure would excuse a shop that
      // hangs — which is exactly the defect the arena is built to find.
      runCounter += 1
      const run = await runBrowser.openContext(`slow-${runCounter}`)

      const result = await runPlan(
        run,
        confirmedRequest([{ type: 'navigate', url: `http://127.0.0.1:${slowPort}/slow` }], { target: target(slowPort) }),
        {
          budget: { maxActions: 5, maxDurationMs: 3_000 },
          executor: { target: target(slowPort) },
        },
      )

      const outcome = result.outcomes[0]
      expect(outcome?.status).toBe('failed')
      expect(outcome?.status === 'failed' && outcome.code).toBe('TIMED_OUT')

      // Whose failure it was, as the policy says.
      const verdict = judgeFailure({
        code: 'TIMED_OUT',
        reason: outcome?.status === 'failed' ? outcome.reason : '',
      })
      expect(verdict.attribution).toBe('target')
      expect(verdict.classification).toBe('suspected_defect')
      expect(verdict.fatal).toBe(false)

      // Not the infrastructure's fault: the run did not become infra_failure.
      expect(result.stop.reason).not.toBe('infra_failure')
      expect(statusForStop(result.stop.reason)).not.toBe('infra_failure')
    },
    60_000,
  )

  it(
    'still reaches the navigation, which is how the two are told apart',
    async () => {
      // The chain resolution makes a second request to the target — a
      // duplicate of the one the browser is about to make — and against a
      // target that answers but never finishes, that duplicate waits for the
      // whole body. Left with the entire budget it consumed everything and
      // left the navigation about a millisecond, and the run could not tell a
      // silent target from a slow one.
      //
      // So the check may not use more than half of the action's time. Here
      // the target answers with the document's head and never ends the
      // response: the browser sees the response, and the page never loads.
      runCounter += 1
      const run = await runBrowser.openContext(`slow-nav-${runCounter}`)

      const startedAt = Date.now()
      const result = await runPlan(
        run,
        confirmedRequest([{ type: 'navigate', url: `http://127.0.0.1:${slowPort}/slow` }], { target: target(slowPort) }),
        {
          budget: { maxActions: 5, maxDurationMs: 6_000 },
          executor: { target: target(slowPort) },
        },
      )
      const elapsed = Date.now() - startedAt

      const outcome = result.outcomes[0]
      expect(outcome?.status === 'failed' && outcome.code).toBe('TIMED_OUT')
      // The navigation was given real time: half of the action's six
      // seconds, not the millisecond it used to be left with.
      expect(elapsed).toBeGreaterThan(2_000)
    },
    60_000,
  )
})

describe('the action log of a broken run', () => {
  it(
    'says whose failure it was',
    async () => {
      runCounter += 1
      const run = await runBrowser.openContext(`logged-${runCounter}`)
      const lines: ActionLogEntry[] = []

      await runPlan(
        run,
        confirmedRequest([{ type: 'navigate', url: `http://127.0.0.1:${DEAD_PORT}/` }], { target: target(DEAD_PORT) }),
        {
          executor: { target: target(DEAD_PORT) },
          actionLog: {
            write: async (entry) => {
              lines.push(entry)
              return true
            },
          },
        },
      )

      expect(lines).toHaveLength(1)
      const outcome = lines[0]?.outcome
      expect(outcome?.status).toBe('failed')
      expect(outcome?.status === 'failed' && outcome.attribution).toBe('infrastructure')
    },
    60_000,
  )
})
