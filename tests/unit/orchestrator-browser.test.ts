import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import type { AddressInfo } from 'node:net'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import { server as demoServer, reset } from '../../demo/server.mjs'
import { resetDefectOverrides, setDefectEnabled } from '../../demo/defects.mjs'
import { PRODUCTS } from '../../demo/data.mjs'
import { quote } from '../../demo/pricing.mjs'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { confirmPlan } from '@/domain/plans/plan'
import { missionPlan } from '@/domain/plans/mission-plans'
import { RunBrowser } from '@/runner/browser/run-context'
import { EvidenceStore } from '@/runner/evidence/evidence-store'
import { fingerprint } from '@/runner/evidence/digest'
import { RunOrchestrator } from '@/runner/orchestrator/run-orchestrator'

/**
 * The M2 gate, walked against the real shop.
 *
 * The gate is: *"the runner completes a predefined mission against the demo
 * and records evidence."* So this file does exactly that, end to end — a
 * predefined plan, a real browser, the real demo store, and a directory on
 * the disk afterwards.
 *
 * The mission is `m1-price-check`: *"Add two products to the cart and check
 * whether the total you are shown is the total you would actually pay."* The
 * shop's seeded defect (`cart-total-omits-shipping`) makes the total forget
 * the shipping, so the evidence the run gathers has to show the disagreement
 * — that is what makes the evidence worth keeping, and a runner that gathered
 * nothing useful would pass a weaker test and prove nothing.
 *
 * The expectation is **computed from the shop's own rules** (`demo/pricing.mjs`
 * is the correct behaviour), not written down as a number: the point is that
 * the total can be reproduced by hand from the lines above it.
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

/** A money string, as a number. `฿1,234.50` is 1234.5. */
function amount(text: string): number {
  const cleaned = text.replace(/[฿,\s]/g, '')
  const value = Number(cleaned)
  expect(Number.isFinite(value), `"${text}" is not a number`).toBe(true)
  return value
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

describe('the M2 gate — a predefined mission against the demo', () => {
  it(
    'completes the mission, records the evidence, and shows the disagreement',
    async () => {
      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-m2-gate-'))
      const store = await EvidenceStore.open({ root })

      const plan = missionPlan('m1-price-check', demoTarget())
      expect(plan).toBeDefined()
      if (plan === undefined) return

      const orchestrator = new RunOrchestrator({
        browser: runBrowser,
        evidence: store,
        budget: { maxActions: 30, maxDurationMs: 60_000 },
      })

      const run = await orchestrator.run({
        runId: 'm2-gate',
        request: {
          plan,
          confirmation: confirmPlan(plan, 'the M2 gate', Date.now(), fingerprint).confirmation,
        },
        plannerMode: 'scripted',
      })

      // The run finished the plan.
      expect(run.stop.reason).toBe('plan_complete')
      expect(run.status).toBe('verifying')
      expect(run.actionsUsed).toBe(plan.steps.length)
      expect(run.outcomes.every((outcome) => outcome.status === 'ok')).toBe(true)

      // The evidence is on the disk: the plan, the action log and a picture.
      expect(run.evidence.plan.saved).toBe(true)
      expect(run.evidence.logged).toBe(plan.steps.length)
      expect(run.evidence.refused).toBe(0)

      const record = await store.readPlan('m2-gate')
      expect(record).toContain('m1-price-check')
      expect(record).toContain('the M2 gate')
      expect(record).toContain('"plannerMode": "scripted"')

      const log = await store.readActionLog('m2-gate')
      expect(log).toBeDefined()
      expect(log?.trim().split('\n')).toHaveLength(plan.steps.length)

      const shots = store.list().filter((item) => item.kind === 'screenshot')
      expect(shots).toHaveLength(1)

      // And the evidence shows what the mission was looking for: the total
      // the shop asked for does not add up from the lines above it.
      const reads: string[] = []
      for (const outcome of run.outcomes) {
        if (outcome.status !== 'ok') continue
        if (outcome.result.type !== 'read_text') continue
        reads.push(outcome.result.text)
      }

      expect(reads).toHaveLength(5)

      const subtotal = amount(reads[0] ?? '')
      const discount = amount(reads[1] ?? '')
      const shipping = amount(reads[2] ?? '')
      const vat = amount(reads[3] ?? '')
      const total = amount(reads[4] ?? '')

      // The basket the plan built: the ฿420 coffee and the ฿350 blend.
      expect(subtotal).toBe(770)
      expect(discount).toBe(0)
      // Under ฿2,000, so the shop charges the flat ฿50.
      expect(shipping).toBe(50)

      // What the total *should* be, from the shop's own correct rules.
      const expected = quote(
        [
          { productId: 'doi-tang-kolo', weightGrams: 250, quantity: 1 },
          { productId: 'midnight-assembly', weightGrams: 250, quantity: 1 },
        ],
        (id) => PRODUCTS.find((product) => product.id === id),
        null,
      )
      expect(expected.total).toBe(873.9)
      expect(expected.shipping).toBe(50)

      // What the shop asked for.
      expect(total).toBe(823.9)
      // The lines do not add up to it, and they are short by exactly the
      // shipping — the seeded defect, seen from the evidence the run gathered.
      expect(subtotal - discount + shipping + vat).toBe(873.9)
      expect(total).toBe(subtotal - discount + vat)
      expect(expected.total - total).toBe(shipping)
    },
    120_000,
  )

  it(
    'judges the plan’s check against what it saw, and calls the broken rule a confirmed failure',
    async () => {
      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-m2-gate-'))
      const store = await EvidenceStore.open({ root })

      const plan = missionPlan('m1-price-check', demoTarget())
      expect(plan).toBeDefined()
      if (plan === undefined) return

      const orchestrator = new RunOrchestrator({
        browser: runBrowser,
        evidence: store,
        budget: { maxActions: 30, maxDurationMs: 60_000 },
      })

      const run = await orchestrator.run({
        runId: 'm2-gate-verified',
        request: {
          plan,
          confirmation: confirmPlan(plan, 'the M2 gate', Date.now(), fingerprint).confirmation,
        },
        plannerMode: 'scripted',
      })

      // The verification stage ran, and it found the seeded defect.
      const verification = run.verification
      expect(verification).toBeDefined()
      if (verification === undefined) return

      expect(verification.outcome).toBe('finding')
      expect(verification.classification).toBe('confirmed_failure')
      expect(verification.checks).toHaveLength(1)

      const check = verification.checks[0]
      expect(check?.verdict.verdict).toBe('fail')
      expect(check?.strength).toBe('rule')
      if (check?.verdict.verdict !== 'fail') return
      // The reason quotes the shop's own numbers and names the line the
      // total forgot.
      expect(check.verdict.reason).toContain('฿823.90')
      expect(check.verdict.reason).toContain('฿873.90')

      // And the verdict was kept with the evidence.
      expect(run.evidence.verification.saved).toBe(true)
      const record = await store.readVerification('m2-gate-verified')
      expect(record).toBeDefined()
      expect(record).toContain('confirmed_failure')
      expect(record).toContain('฿823.90')
    },
    120_000,
  )

  it(
    'finds nothing when the shop is not broken — the check can pass',
    async () => {
      // The proof that the check is a check and not a constant (rule 9).
      //
      // Same plan, same browser, same shop, same check — the only thing that
      // changes is whether the shop is broken. With the seeded defect
      // switched off the shop's own lines add up, and the run must say
      // "nothing found" rather than fail a correct shop.
      setDefectEnabled('cart-total-omits-shipping', false)

      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-m2-gate-'))
      const store = await EvidenceStore.open({ root })

      const plan = missionPlan('m1-price-check', demoTarget())
      expect(plan).toBeDefined()
      if (plan === undefined) return

      const orchestrator = new RunOrchestrator({
        browser: runBrowser,
        evidence: store,
        budget: { maxActions: 30, maxDurationMs: 60_000 },
      })

      const run = await orchestrator.run({
        runId: 'm2-gate-correct-shop',
        request: {
          plan,
          confirmation: confirmPlan(plan, 'the M2 gate', Date.now(), fingerprint).confirmation,
        },
        plannerMode: 'scripted',
      })

      const verification = run.verification
      expect(verification).toBeDefined()
      if (verification === undefined) return

      expect(verification.outcome).toBe('no_finding')
      // Nothing was found, so there is nothing to classify.
      expect(verification.classification).toBeUndefined()
      expect(verification.checks[0]?.verdict.verdict).toBe('pass')

      // A run that found nothing is not a failed run: the report stage takes
      // it from there.
      expect(run.status).toBe('verifying')
    },
    120_000,
  )

  it(
    'refuses the same plan when nobody confirmed it, and touches nothing',
    async () => {
      root = await mkdtemp(path.join(tmpdir(), 'bot-boss-m2-gate-'))
      const store = await EvidenceStore.open({ root })

      const plan = missionPlan('m1-price-check', demoTarget())
      expect(plan).toBeDefined()
      if (plan === undefined) return

      const orchestrator = new RunOrchestrator({
        browser: runBrowser,
        evidence: store,
        budget: { maxActions: 30, maxDurationMs: 60_000 },
      })

      const run = await orchestrator.run({
        runId: 'm2-gate-unconfirmed',
        request: { plan },
        plannerMode: 'scripted',
      })

      expect(run.status).toBe('blocked')
      expect(run.actionsUsed).toBe(0)
      expect(run.outcomes).toEqual([])

      // No browser was opened for it, and the shop was never asked anything:
      // the plan's own target is still empty.
      const cart = await fetch(`${demoTarget().origin}/cart`)
      const html = await cart.text()
      expect(html).toContain('Your cart is empty')
    },
    60_000,
  )
})
