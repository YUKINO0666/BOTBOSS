import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { AddressInfo } from 'node:net'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import { server as demoServer, reset } from '../../demo/server.mjs'
import { resetDefectOverrides, setDefectEnabled } from '../../demo/defects.mjs'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { confirmPlan } from '@/domain/plans/plan'
import { missionPlan } from '@/domain/plans/mission-plans'
import { RunBrowser } from '@/runner/browser/run-context'
import { EvidenceStore } from '@/runner/evidence/evidence-store'
import { fingerprint } from '@/runner/evidence/digest'
import { RunOrchestrator, type OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'

/**
 * The other four missions' plans, walked against the real shop.
 *
 * The price plan has its own proof in `orchestrator-browser.test.ts` — the
 * M2 gate. These four are the missions the PM added on 2026-10-26, and each
 * one has to pass **the proof that it can fail** (rule 9): the same plan, the
 * same browser and the same shop have to find the defect when it is switched
 * on and **nothing at all** when it is switched off.
 *
 * A plan that cannot fail is not a check. A plan that always finds something
 * is worse: it is a plan that reports a broken shop that is working.
 *
 * ## Two cases per mission
 *
 * - **The defect is on.** The one defect the mission is about is switched on
 *   and the other defects the plan could see are switched off, so the run
 *   finds **that** defect and not another one. The check that should fail is
 *   named, and the run's answer is checked against it.
 * - **The defect is off.** Every defect the plan can see is switched off, and
 *   the run must find **nothing** — not a warning, not a note. A plan that
 *   still complains about a correct shop is a plan that would send a person
 *   to look at a bug that is not there.
 *
 * ## The shop's state is shared, and it is reset
 *
 * The basket, the accounts, the orders and the stock are all the shop's, not
 * the run's: a basket is one basket for everybody. Every test starts from a
 * reset shop, so one test cannot measure another test's leftovers.
 */

let demoPort = 0
let browser: Browser
let runBrowser: RunBrowser
let root = ''

/** The shop, as a run is allowed to see it. */
function demoTarget(): TargetDeclaration {
  return {
    origin: `http://127.0.0.1:${demoPort}`,
    addresses: ['127.0.0.1'],
    paths: DEMO_PATH_POLICY,
  }
}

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

afterEach(async () => {
  resetDefectOverrides()
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

/** Run a shipped plan against the shop, the way the arena runs one. */
async function runMission(runId: string, missionId: string): Promise<OrchestratedRun> {
  const plan = missionPlan(missionId, demoTarget())
  expect(plan, `no plan for ${missionId}`).toBeDefined()
  if (plan === undefined) throw new Error(`no plan for ${missionId}`)

  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-mission-'))
  const store = await EvidenceStore.open({ root })

  const orchestrator = new RunOrchestrator({
    browser: runBrowser,
    evidence: store,
    // The plan the inventory mission brings has 28 steps, and the budget is
    // checked before each action: a plan longer than the budget runs exactly
    // as far as the budget allows, and the mission is never checked.
    budget: { maxActions: 30, maxDurationMs: 120_000 },
  })

  return orchestrator.run({
    runId,
    request: {
      plan,
      confirmation: confirmPlan(plan, 'the mission plans', Date.now(), fingerprint).confirmation,
    },
    plannerMode: 'scripted',
  })
}

/** The verdict of a run, or a failure that says which run. */
function verdictOf(run: OrchestratedRun) {
  const verification = run.verification
  expect(verification, `the run produced no verification: ${run.stop.reason}`).toBeDefined()
  if (verification === undefined) throw new Error(`the run produced no verification: ${run.stop.reason}`)
  return verification
}

describe('the gate plan — the front door', () => {
  it(
    'finds the shop that signs you in with the wrong password',
    async () => {
      // The defect under test is on; the other two the plan can see are off,
      // so the run finds *this* one.
      setDefectEnabled('login-accepts-wrong-password', true)
      setDefectEnabled('signup-accepts-invalid-email', false)
      setDefectEnabled('signup-enumerates-existing-email', false)

      const run = await runMission('gate-wrong-password', 'm1-guard-the-gate')
      const verification = verdictOf(run)

      expect(run.stop.reason).toBe('plan_complete')
      expect(verification.outcome).toBe('finding')

      // The check that failed is the one about the session the shop issued
      // for a password that is not the account's.
      const failed = verification.checks.filter((check) => check.verdict.verdict === 'fail')
      expect(failed).toHaveLength(1)
      expect(failed[0]?.check.kind).toBe('text_lacks')
      expect(failed[0]?.verdict.reason).toContain('Signed in as')

      // The other three passed, so the run is not complaining about the
      // shop's other manners.
      expect(verification.checks.filter((check) => check.verdict.verdict === 'pass')).toHaveLength(3)

      // Every check of this plan is a value, so the finding is for a person
      // to look at — the shop's rule about what an address may look like is
      // the shop's, and the plan states it.
      expect(verification.classification).toBe('suspected_defect')
    },
    120_000,
  )

  it(
    'finds nothing when the shop is not broken',
    async () => {
      setDefectEnabled('login-accepts-wrong-password', false)
      setDefectEnabled('signup-accepts-invalid-email', false)
      setDefectEnabled('signup-enumerates-existing-email', false)

      const run = await runMission('gate-correct', 'm1-guard-the-gate')
      const verification = verdictOf(run)

      expect(run.stop.reason).toBe('plan_complete')
      expect(verification.outcome).toBe('no_finding')
      expect(verification.classification).toBeUndefined()
      expect(verification.checks.every((check) => check.verdict.verdict === 'pass')).toBe(true)
    },
    120_000,
  )
})

describe('the checkout plan — one basket, one order', () => {
  it(
    'finds the shop that keeps the basket after the order',
    async () => {
      setDefectEnabled('checkout-leaves-cart-intact', true)

      const run = await runMission('checkout-double-charge', 'm1-double-charge')
      const verification = verdictOf(run)

      expect(run.stop.reason).toBe('plan_complete')
      expect(verification.outcome).toBe('finding')

      // The order was placed (the first check passed) and the basket is still
      // worth something (the second check failed) — that is the finding, and
      // the reason quotes the shop's own numbers.
      const failed = verification.checks.filter((check) => check.verdict.verdict === 'fail')
      expect(failed).toHaveLength(1)
      expect(failed[0]?.check.kind).toBe('amount_is')
      expect(failed[0]?.verdict.reason).toContain('฿')

      // The order check passed, so the run is not complaining about a
      // checkout that never happened.
      const passed = verification.checks.filter((check) => check.verdict.verdict === 'pass')
      expect(passed).toHaveLength(1)
      expect(passed[0]?.check.kind).toBe('element_present')

      expect(verification.classification).toBe('suspected_defect')
    },
    120_000,
  )

  it(
    'finds nothing when the shop is not broken',
    async () => {
      setDefectEnabled('checkout-leaves-cart-intact', false)

      const run = await runMission('checkout-correct', 'm1-double-charge')
      const verification = verdictOf(run)

      expect(run.stop.reason).toBe('plan_complete')
      expect(verification.outcome).toBe('no_finding')
      expect(verification.classification).toBeUndefined()
      expect(verification.checks.every((check) => check.verdict.verdict === 'pass')).toBe(true)
    },
    120_000,
  )
})

describe('the inventory plan — selling what is not there', () => {
  it(
    'finds the shop that sells more than it has',
    async () => {
      setDefectEnabled('oversell-ignores-stock', true)
      // The stale search is off, so the run finds the oversell and not the
      // stale results.
      setDefectEnabled('search-stale-after-add', false)

      const run = await runMission('inventory-oversell', 'm1-invisible-inventory')
      const verification = verdictOf(run)

      expect(run.stop.reason).toBe('plan_complete')
      expect(verification.outcome).toBe('finding')

      // The refusal the shop should have made is not there.
      const failed = verification.checks.filter((check) => check.verdict.verdict === 'fail')
      expect(failed).toHaveLength(1)
      expect(failed[0]?.check.kind).toBe('element_present')

      // And the shop does not still offer the product it has run out of.
      expect(verification.checks.filter((check) => check.verdict.verdict === 'pass')).toHaveLength(1)

      expect(verification.classification).toBe('suspected_defect')
    },
    180_000,
  )

  it(
    'finds nothing when the shop is not broken',
    async () => {
      setDefectEnabled('oversell-ignores-stock', false)
      setDefectEnabled('search-stale-after-add', false)

      const run = await runMission('inventory-correct', 'm1-invisible-inventory')
      const verification = verdictOf(run)

      expect(run.stop.reason).toBe('plan_complete')
      expect(verification.outcome).toBe('no_finding')
      expect(verification.classification).toBeUndefined()
      expect(verification.checks.every((check) => check.verdict.verdict === 'pass')).toBe(true)
    },
    180_000,
  )
})

describe('the accessible-names plan — the controls that cannot be told apart', () => {
  it(
    'finds the shop whose Remove controls do not say what they remove',
    async () => {
      setDefectEnabled('remove-buttons-share-accessible-name', true)

      const run = await runMission('a11y-no-name', 'm1-indistinguishable-buttons')
      const verification = verdictOf(run)

      expect(run.stop.reason).toBe('plan_complete')
      expect(verification.outcome).toBe('finding')

      // The control that names the product is not there, and the product that
      // was named is still in the basket.
      const failed = verification.checks.filter((check) => check.verdict.verdict === 'fail')
      expect(failed).toHaveLength(2)
      expect(failed.map((check) => check.check.kind)).toEqual(['element_present', 'text_lacks'])

      // And the failed click is in the evidence: the run asked for a control
      // that was not there, and the shop said so.
      const failedStep = run.outcomes.find((outcome) => outcome.status === 'failed')
      expect(failedStep).toBeDefined()

      expect(verification.classification).toBe('suspected_defect')
    },
    120_000,
  )

  it(
    'finds nothing when the shop is not broken',
    async () => {
      setDefectEnabled('remove-buttons-share-accessible-name', false)

      const run = await runMission('a11y-correct', 'm1-indistinguishable-buttons')
      const verification = verdictOf(run)

      expect(run.stop.reason).toBe('plan_complete')
      expect(verification.outcome).toBe('no_finding')
      expect(verification.classification).toBeUndefined()
      expect(verification.checks.every((check) => check.verdict.verdict === 'pass')).toBe(true)

      // And the run really removed the product it named — the shop's own
      // basket says so.
      const cart = await (await fetch(`${demoTarget().origin}/cart`)).text()
      expect(cart).not.toContain('Khao Luang')
      expect(cart).toContain('Doi Tang Kolo')
    },
    120_000,
  )
})
