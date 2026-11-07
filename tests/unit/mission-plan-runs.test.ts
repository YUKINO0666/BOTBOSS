import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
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
import { findWorld } from '@/runner/orchestrator/shop-worlds'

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
 * ## The shop has a world per visitor, and it is reset
 *
 * The basket, the accounts, the orders and the stock belong to the **world**
 * the visitor is standing in (D-079), not to the shop at large: one basket per
 * world, so one run cannot inherit another's leftovers and report a defect
 * that is not there. Every test starts from a reset shop, so one test cannot
 * measure another test's leftovers.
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

/**
 * Run a shipped plan against the shop, the way the arena runs one.
 *
 * @param shop the world this run stands in, when the test gives it one
 */
async function runMission(
  runId: string,
  missionId: string,
  shop?: { worldId: string },
): Promise<OrchestratedRun> {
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
    ...(shop === undefined ? {} : { shop }),
  })
}

/** The verdict of a run, or a failure that says which run. */
function verdictOf(run: OrchestratedRun) {
  const verification = run.verification
  expect(verification, `the run produced no verification: ${run.stop.reason}`).toBeDefined()
  if (verification === undefined) throw new Error(`the run produced no verification: ${run.stop.reason}`)
  return verification
}

/**
 * The shop's own basket, as the run left it.
 *
 * The shop has a world per visitor (D-079), so an observer that does not name
 * the run's world is standing in an empty shop of its own — the very
 * isolation the world was built for. The store says which worlds it holds
 * (a hook for the arena, closed to everyone else, and out of a run's
 * allowlist), so the witness can stand in the run's world and read the shop's
 * own **page**. That is what makes this a witness: it reads what the customer
 * would read, not the store's internal state.
 */
async function theShopAsTheRunLeftIt(): Promise<string> {
  const worlds = await theShopWorlds()

  expect(worlds.ok, 'the store would not say what its worlds hold').toBe(true)
  expect(worlds.worlds, 'the run should have left exactly one world behind').toHaveLength(1)
  const world = worlds.worlds[0]!

  const page = await fetch(`${demoTarget().origin}/cart`, {
    headers: { cookie: `world=${world.id}` },
  })
  return page.text()
}

/**
 * What the store's worlds hold, as the arena may ask.
 *
 * The hook answers about the store, not about one visitor's world, so asking
 * it does not make a world of its own.
 */
async function theShopWorlds(): Promise<{
  ok: boolean
  worlds: { id: string; cart: { productId: string }[] }[]
}> {
  return (await (
    await fetch(`${demoTarget().origin}/__test__/worlds`, { headers: { 'x-demo-reset': '1' } })
  ).json()) as { ok: boolean; worlds: { id: string; cart: { productId: string }[] }[] }
}

/**
 * Every file under the evidence root that holds the given text — in its
 * bytes, or in the name it was filed under.
 *
 * @param dir the directory to walk
 * @param needle the text that must not be there
 * @param base the root the names are reported relative to
 */
async function evidenceHolding(
  dir: string,
  needle: string,
  base: string = dir,
): Promise<string[]> {
  const found: string[] = []
  const entries = await readdir(dir, { withFileTypes: true })

  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      found.push(...(await evidenceHolding(full, needle, base)))
      continue
    }

    const relative = path.relative(base, full)
    if (relative.includes(needle)) found.push(`the name of ${relative}`)
    if ((await readFile(full)).includes(Buffer.from(needle, 'utf8'))) found.push(relative)
  }

  return found
}

/**
 * The world a run stands in (D-079).
 *
 * The arena names the world and seeds it into the run's browser as the one
 * cookie the run starts with. So the shop the run walks into is the shop the
 * arena chose — and the world's name is a **capability**: whoever holds it can
 * read that shop's basket, its accounts and its orders.
 *
 * It is therefore held in the arena's memory and nowhere else: not in the
 * run's records, not in the evidence, not in the report, not in the database
 * and not in the client.
 */
describe('the world a run stands in', () => {
  it(
    'is the world the arena gave the run, and it holds what the run left',
    async () => {
      // The shop that keeps the basket after the order is on, so the basket
      // the run left is still there to be seen.
      setDefectEnabled('checkout-leaves-cart-intact', true)
      const world = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'

      const run = await runMission('world-run', 'm1-double-charge', { worldId: world })

      expect(run.stop.reason).toBe('plan_complete')

      // The shop knows that world by that name, and the world holds the
      // basket the run left behind. A run that had walked into a shop of its
      // own making would have left its basket somewhere else entirely.
      const worlds = await theShopWorlds()
      const mine = worlds.worlds.find((w) => w.id === world)
      expect(mine, 'the shop did not know the world the arena named').toBeDefined()
      expect(mine?.cart.length ?? 0).toBeGreaterThan(0)

      // And the arena remembers which world the run stood in, so a follow-up
      // run carries on in the same shop.
      expect(findWorld('world-run', Date.now())).toBe(world)
    },
    120_000,
  )

  it(
    'never reaches the evidence',
    async () => {
      // The world's name is a capability: whoever holds it can read that
      // shop's basket, its accounts and its orders. So it must not be written
      // down anywhere a reader could see — not in the action log, not in the
      // plan record, not in the verification report, and not in a
      // screenshot's bytes or in a file's name.
      const world = 'ffffffff-1111-4222-8333-444444444444'
      setDefectEnabled('checkout-leaves-cart-intact', false)

      await runMission('world-evidence', 'm1-double-charge', { worldId: world })

      expect(await evidenceHolding(root, world)).toEqual([])
    },
    120_000,
  )
})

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
      const cart = await theShopAsTheRunLeftIt()
      expect(cart).not.toContain('Khao Luang')
      expect(cart).toContain('Doi Tang Kolo')
    },
    120_000,
  )
})
