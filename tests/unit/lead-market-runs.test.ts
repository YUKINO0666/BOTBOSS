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
import { findLead, type Lead } from '@/domain/campaign/leads'
import { confirmPlan } from '@/domain/plans/plan'
import { RunBrowser } from '@/runner/browser/run-context'
import { EvidenceStore } from '@/runner/evidence/evidence-store'
import { fingerprint } from '@/runner/evidence/digest'
import { RunOrchestrator, type OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'

/**
 * The lead market, walked against the real shop.
 *
 * Every lead the market sells has to pass **the proof that it can fail**
 * (rule 9): the same lead, the same browser and the same shop have to find
 * the defect when it is switched on and **nothing at all** when it is
 * switched off.
 *
 * A lead that cannot fail is not a lead. A lead that always finds something
 * is worse: it is a lead that reports a broken shop that is working, and a
 * player who buys it loses actions they cannot get back.
 *
 * ## The defects that hide each other
 *
 * The shop's pricing defects mask one another (D-022): `vat-includes-shipping`
 * recomputes the total, and so repairs the symptom of
 * `cart-total-omits-shipping`. A lead that switched its own defect on without
 * switching the others off would find nothing and look broken. So each case
 * names the defects that are turned **off** in both halves of the proof — the
 * ones that would hide the symptom — and turns only its own defect on.
 *
 * ## The shop's state is shared, and it is reset
 *
 * The basket, the accounts, the orders and the stock are the shop's, not the
 * run's: a basket is one basket for everybody. Every test starts from a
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

/** One lead, and the defects that hide it. */
type Case = {
  /** The lead's own name. */
  leadId: string
  /** The defect the lead is about. */
  defect: string
  /**
   * The defects that are switched **off** in both halves of the proof,
   * because they would hide the symptom the lead is about.
   */
  maskedOff: readonly string[]
}

const CASES: readonly Case[] = [
  // The price raid.
  {
    leadId: 'price-one-line-total',
    defect: 'cart-total-omits-shipping',
    maskedOff: ['vat-includes-shipping', 'free-shipping-uses-pre-discount-subtotal'],
  },
  {
    leadId: 'price-two-line-total',
    defect: 'cart-total-omits-shipping',
    maskedOff: ['vat-includes-shipping', 'free-shipping-uses-pre-discount-subtotal'],
  },
  {
    leadId: 'price-promo-total',
    defect: 'cart-total-omits-shipping',
    maskedOff: ['vat-includes-shipping', 'free-shipping-uses-pre-discount-subtotal'],
  },
  {
    leadId: 'price-tax-on-goods',
    defect: 'vat-includes-shipping',
    maskedOff: ['cart-total-omits-shipping', 'free-shipping-uses-pre-discount-subtotal'],
  },
  {
    leadId: 'price-tax-after-code',
    defect: 'vat-includes-shipping',
    maskedOff: ['cart-total-omits-shipping', 'free-shipping-uses-pre-discount-subtotal'],
  },
  {
    leadId: 'price-delivery-after-code',
    defect: 'free-shipping-uses-pre-discount-subtotal',
    maskedOff: ['cart-total-omits-shipping', 'vat-includes-shipping'],
  },

  // The gate raid.
  {
    leadId: 'gate-malformed-address-refused',
    defect: 'signup-accepts-invalid-email',
    maskedOff: [],
  },
  {
    leadId: 'gate-malformed-address-no-session',
    defect: 'signup-accepts-invalid-email',
    maskedOff: [],
  },
  {
    leadId: 'gate-wrong-password-no-session',
    defect: 'login-accepts-wrong-password',
    maskedOff: [],
  },
  {
    leadId: 'gate-wrong-password-stays-at-the-door',
    defect: 'login-accepts-wrong-password',
    maskedOff: [],
  },
  {
    leadId: 'gate-same-address-twice',
    defect: 'duplicate-email-overwrites-account',
    maskedOff: [],
  },
  {
    leadId: 'gate-answer-names-the-address',
    defect: 'signup-enumerates-existing-email',
    maskedOff: ['duplicate-email-overwrites-account'],
  },

  // The checkout raid.
  ...[
    'checkout-basket-total-zero',
    'checkout-basket-subtotal-zero',
    'checkout-basket-shipping-zero',
    'checkout-basket-tax-zero',
    'checkout-basket-count-empty',
    'checkout-basket-empty-notice',
  ].map(
    (leadId): Case => ({
      leadId,
      defect: 'checkout-leaves-cart-intact',
      maskedOff: [],
    }),
  ),

  // The inventory raid.
  {
    leadId: 'inventory-oversell-refused-by-add',
    defect: 'oversell-ignores-stock',
    maskedOff: [],
  },
  {
    leadId: 'inventory-oversell-refused-by-quantity',
    defect: 'oversell-ignores-stock',
    maskedOff: [],
  },
  {
    leadId: 'inventory-oversell-refusal-names-the-stock',
    defect: 'oversell-ignores-stock',
    maskedOff: [],
  },
  {
    leadId: 'inventory-stale-search-still-offers',
    defect: 'search-stale-after-add',
    maskedOff: [],
  },
  {
    leadId: 'inventory-stale-search-out-of-stock-card',
    defect: 'search-stale-after-add',
    maskedOff: [],
  },
  {
    leadId: 'inventory-stale-search-count',
    defect: 'search-stale-after-add',
    maskedOff: [],
  },

  // The accessible-names raid.
  ...[
    'a11y-remove-names-the-coffee',
    'a11y-remove-names-the-blend',
    'a11y-remove-names-each-of-three',
    'a11y-named-remove-takes-that-coffee',
    'a11y-named-remove-leaves-the-others',
    'a11y-named-remove-of-the-second-coffee',
  ].map(
    (leadId): Case => ({
      leadId,
      defect: 'remove-buttons-share-accessible-name',
      maskedOff: [],
    }),
  ),
]

/** Run a lead against the shop, the way the arena runs one. */
async function runLead(lead: Lead, runId: string): Promise<OrchestratedRun> {
  const plan = lead.build(demoTarget())

  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-lead-'))
  const store = await EvidenceStore.open({ root })

  const orchestrator = new RunOrchestrator({
    browser: runBrowser,
    evidence: store,
    // The budget is checked before each action, and the longest lead costs
    // seventeen actions — so thirty is room for every lead in the market.
    budget: { maxActions: 30, maxDurationMs: 120_000 },
  })

  return orchestrator.run({
    runId,
    request: {
      plan,
      confirmation: confirmPlan(plan, 'the lead market', Date.now(), fingerprint).confirmation,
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

describe('the lead market — every lead, against a broken shop and a correct one', () => {
  for (const testCase of CASES) {
    const lead = findLead(testCase.leadId)
    expect(lead, `no lead called ${testCase.leadId}`).toBeDefined()
    if (lead === undefined) continue

    describe(lead.titleEn, () => {
      it(
        `finds the shop that breaks "${testCase.defect}"`,
        async () => {
          setDefectEnabled(testCase.defect, true)
          for (const masked of testCase.maskedOff) setDefectEnabled(masked, false)

          const run = await runLead(lead, `${testCase.leadId}-broken`)
          const verification = verdictOf(run)

          expect(run.stop.reason, `${lead.id} did not finish: ${run.stop.detail}`).toBe(
            'plan_complete',
          )
          expect(verification.outcome, `${lead.id} found nothing in a broken shop`).toBe('finding')

          // The finding is one a report may be about: a confirmed failure or
          // a suspected defect, and nothing else.
          expect(['confirmed_failure', 'suspected_defect']).toContain(verification.classification)

          // And the failure is in the evidence, not only in the verdict.
          const failed = verification.checks.filter((check) => check.verdict.verdict === 'fail')
          expect(failed.length, `${lead.id} found a finding with no failed check`).toBeGreaterThan(0)
        },
        180_000,
      )

      it(
        'finds nothing when the shop is not broken',
        async () => {
          setDefectEnabled(testCase.defect, false)
          for (const masked of testCase.maskedOff) setDefectEnabled(masked, false)

          const run = await runLead(lead, `${testCase.leadId}-correct`)
          const verification = verdictOf(run)

          expect(run.stop.reason, `${lead.id} did not finish: ${run.stop.detail}`).toBe(
            'plan_complete',
          )
          expect(verification.outcome, `${lead.id} complained about a shop that is fine`).toBe(
            'no_finding',
          )
          expect(verification.classification).toBeUndefined()
          expect(
            verification.checks.every((check) => check.verdict.verdict === 'pass'),
            `${lead.id} left a check unjudged on a correct shop`,
          ).toBe(true)
        },
        180_000,
      )
    })
  }
})
