import { describe, expect, it } from 'vitest'

import { LEADS, LOOKS, findLead, leadCost, leadsForMission, looksForMission } from '@/domain/campaign/leads'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { RAID_ORDER } from '@/domain/campaign/campaign'

/**
 * The lead market's own shape.
 *
 * A market is a **price list**, so the prices are guarded here: a lead's cost
 * is what a player is asked to pay, and a price that changes silently is a
 * price nobody agreed to. The table is pinned below, measured from the plans
 * themselves — and the browser proof that each lead can fail is
 * `tests/unit/lead-market-runs.test.ts` (rule 9).
 */

/** The shop, as a run is allowed to see it. */
function demoTarget(): TargetDeclaration {
  return {
    origin: 'http://127.0.0.1:3101',
    addresses: ['127.0.0.1'],
    paths: DEMO_PATH_POLICY,
  }
}

const TARGET = demoTarget()

/** The cost of every lead, by its own name. */
const PRICES: Readonly<Record<string, number>> = {
  'price-one-line-total': 7,
  'price-two-line-total': 9,
  'price-promo-total': 9,
  'price-tax-on-goods': 10,
  'price-tax-after-code': 12,
  'price-delivery-after-code': 14,
  'gate-malformed-address-refused': 6,
  'gate-malformed-address-no-session': 6,
  'gate-wrong-password-no-session': 11,
  'gate-wrong-password-stays-at-the-door': 11,
  'gate-same-address-twice': 11,
  'gate-answer-names-the-address': 11,
  'checkout-basket-total-zero': 13,
  'checkout-basket-subtotal-zero': 13,
  'checkout-basket-shipping-zero': 13,
  'checkout-basket-tax-zero': 13,
  'checkout-basket-count-empty': 13,
  'checkout-basket-empty-notice': 13,
  'inventory-oversell-refused-by-add': 12,
  'inventory-oversell-refused-by-quantity': 6,
  'inventory-oversell-refusal-names-the-stock': 6,
  'inventory-stale-search-still-offers': 17,
  'inventory-stale-search-out-of-stock-card': 17,
  'inventory-stale-search-count': 17,
  'a11y-remove-names-the-coffee': 3,
  'a11y-remove-names-the-blend': 3,
  'a11y-remove-names-each-of-three': 9,
  'a11y-named-remove-takes-that-coffee': 9,
  'a11y-named-remove-leaves-the-others': 9,
  'a11y-named-remove-of-the-second-coffee': 7,
}

describe('the lead market', () => {
  it('sells thirty leads, six to each raid', () => {
    expect(LEADS).toHaveLength(30)
    for (const raidId of RAID_ORDER) {
      expect(leadsForMission(raidId)).toHaveLength(6)
    }
  })

  it('gives every lead its own name', () => {
    const ids = LEADS.map((lead) => lead.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('tells the player what each lead does, in both languages', () => {
    for (const lead of LEADS) {
      expect(lead.titleEn.trim()).not.toBe('')
      expect(lead.titleTh.trim()).not.toBe('')
      expect(lead.saysEn.trim()).not.toBe('')
      expect(lead.saysTh.trim()).not.toBe('')
    }
  })

  it('gives every lead a plan the runner would accept', () => {
    for (const lead of LEADS) {
      const validation = parseTestPlan(lead.build(TARGET))
      expect(validation.ok, `${lead.id}: ${validation.ok ? '' : validation.reason}`).toBe(true)
    }
  })

  it('gives every lead something to claim, and every check a step to read', () => {
    for (const lead of LEADS) {
      const plan = lead.build(TARGET)
      expect(plan.checks.length, `${lead.id} claims nothing`).toBeGreaterThan(0)
      for (const check of plan.checks) {
        // A check names the steps it reads. `amounts_match` names several —
        // one per line, and the total — while the rest name one.
        const steps =
          check.kind === 'amounts_match'
            ? [...check.terms.map((term) => term.step), check.total]
            : [check.step]
        for (const step of steps) {
          expect(step, `${lead.id} checks a step that does not exist`).toBeLessThan(
            plan.steps.length,
          )
          expect(step).toBeGreaterThanOrEqual(0)
        }
      }
    }
  })

  it('says why every click is there, and asks for nothing destructive', () => {
    for (const lead of LEADS) {
      const plan = lead.build(TARGET)
      for (const step of plan.steps) {
        if (step.action.type !== 'click') continue
        expect(step.risk, `${lead.id} calls a click read-only`).toBe('write')
        expect(step.why?.trim() ?? '', `${lead.id} clicks without saying why`).not.toBe('')
      }
      expect(plan.authorisesDestructive).toBeUndefined()
      for (const step of plan.steps) {
        expect(step.risk, `${lead.id} asks for something destructive`).not.toBe('destructive')
      }
    }
  })

  it('charges what the price list says', () => {
    for (const lead of LEADS) {
      expect(leadCost(lead, TARGET), `${lead.id} costs something else`).toBe(PRICES[lead.id])
    }
  })

  it('sells a whole hunt for less than the pool', () => {
    // The cheapest way through every raid, lead by lead: the price a player
    // pays when they know exactly where to look. It has to fit in the
    // campaign's 150 actions, or the campaign would be unplayable.
    const cheapest = RAID_ORDER.map((raidId) =>
      Math.min(...leadsForMission(raidId).map((lead) => leadCost(lead, TARGET))),
    )
    expect(cheapest.reduce((sum, cost) => sum + cost, 0)).toBe(35)
  })

  it('is not cheap enough to buy everything', () => {
    // The whole market costs more than the pool, so the pool is a choice and
    // not a formality.
    const total = LEADS.reduce((sum, lead) => sum + leadCost(lead, TARGET), 0)
    expect(total).toBe(310)
    expect(total).toBeGreaterThan(150)
  })

  it('finds a lead by its own name, and nothing else', () => {
    expect(findLead('price-one-line-total')?.missionId).toBe('m1-price-check')
    expect(findLead('no-such-lead')).toBeUndefined()
  })
})

describe('the quick look', () => {
  it('sells one look per raid', () => {
    expect(LOOKS).toHaveLength(5)
    for (const raidId of RAID_ORDER) {
      expect(looksForMission(raidId)).toHaveLength(1)
    }
  })

  it('claims nothing, so it cannot report a shop that is fine', () => {
    for (const look of LOOKS) {
      expect(look.build(TARGET).checks).toEqual([])
    }
  })

  it('gives every look a plan the runner would accept', () => {
    for (const look of LOOKS) {
      const validation = parseTestPlan(look.build(TARGET))
      expect(validation.ok, `${look.id}: ${validation.ok ? '' : validation.reason}`).toBe(true)
    }
  })
})
