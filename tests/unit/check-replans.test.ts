import { describe, expect, it } from 'vitest'

import { missionPlan } from '@/domain/plans/mission-plans'
import { replanForCheck, stepsForCheck } from '@/domain/plans/check-replans'
import type { TestPlan } from '@/domain/plans/plan'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { PlanCheck } from '@/domain/verification/checks'

/**
 * The re-plan (M4-T7).
 *
 * The re-verify asks the arena to prove a failed check **again**, from a clean
 * shop. That cannot mean "read that one element again": a check is judged out
 * of what a step read, and what a step read depends on what came before it.
 * So the re-plan is the **prefix** of the original plan, carrying that one
 * check.
 *
 * The tests here are about three things:
 *
 * - the re-plan runs **only as far as the check needs**, and no further;
 * - the **indices do not move**, so a check that said "step 7" still says
 *   step 7 — a re-plan that had to be renumbered would have to be trusted to
 *   have been translated correctly;
 * - a check that **cannot be proved again** is refused with a reason, rather
 *   than turned into a plan that proves nothing.
 *
 * The plans used are the **real shipped plans**, not a made-up one: a
 * re-plan that only works on a toy plan is a re-plan that does not work.
 */

const TARGET: TargetDeclaration = {
  origin: 'http://127.0.0.1:3101',
  addresses: ['127.0.0.1'],
  paths: {
    allowed: ['/'],
  },
}

/** The plan of a mission, or a failure if the mission has none. */
function planOf(missionId: string): TestPlan {
  const plan = missionPlan(missionId, TARGET)
  if (plan === undefined) throw new Error(`no plan for ${missionId}`)
  return plan
}

describe('the re-plan', () => {
  it('runs only as far as the check needs', () => {
    const plan = planOf('m1-price-check')
    // The price plan's check is about the summary lines and the total, which
    // it reads at the end.
    const outcome = replanForCheck(plan, 0)

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    // The screenshot was the last step of the plan and the check does not
    // need it: the re-plan stops before it.
    expect(outcome.plan.steps.length).toBeLessThan(plan.steps.length)
    expect(outcome.steps).toBe(outcome.plan.steps.length)
    expect(outcome.plan.steps.every((step) => step.action.type !== 'screenshot')).toBe(true)
  })

  it('keeps the indices where they were', () => {
    const plan = planOf('m1-price-check')
    const outcome = replanForCheck(plan, 0)

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    // Step for step: the re-plan's step 3 is the original plan's step 3.
    outcome.plan.steps.forEach((step, index) => {
      expect(step).toEqual(plan.steps[index])
    })
  })

  it('carries the one check it is about, and no other', () => {
    const plan = planOf('m1-guard-the-gate')
    expect(plan.checks.length).toBeGreaterThan(1)

    const outcome = replanForCheck(plan, 1)

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    expect(outcome.plan.checks).toHaveLength(1)
    expect(outcome.plan.checks[0]).toEqual(plan.checks[1])
  })

  it('keeps the rest of the plan as it was', () => {
    const plan = planOf('m1-double-charge')
    const outcome = replanForCheck(plan, 0)

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    expect(outcome.plan.missionId).toBe(plan.missionId)
    expect(outcome.plan.target).toEqual(plan.target)
    expect(outcome.plan.authorisesDestructive).toBe(plan.authorisesDestructive)
  })

  it('runs at least as many steps as the check needs', () => {
    // For every check of every shipped plan, the re-plan has to contain every
    // step the check names. A re-plan that dropped one would produce an
    // inconclusive result and look like "not reproduced".
    const missions = [
      'm1-price-check',
      'm1-guard-the-gate',
      'm1-double-charge',
      'm1-invisible-inventory',
      'm1-indistinguishable-buttons',
    ]

    for (const missionId of missions) {
      const plan = planOf(missionId)

      plan.checks.forEach((check, index) => {
        const outcome = replanForCheck(plan, index)
        expect(outcome.ok, `${missionId} check ${index + 1}`).toBe(true)
        if (!outcome.ok) return

        const needed = stepsForCheck(check)
        expect(outcome.plan.steps.length).toBeGreaterThan(Math.max(...needed))
      })
    }
  })

  it('never runs more than the original plan did', () => {
    const plan = planOf('m1-indistinguishable-buttons')
    const outcome = replanForCheck(plan, 0)

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    expect(outcome.plan.steps.length).toBeLessThanOrEqual(plan.steps.length)
  })

  it('refuses a check the plan does not have', () => {
    const plan = planOf('m1-price-check')

    const outcome = replanForCheck(plan, 7)

    expect(outcome.ok).toBe(false)
    expect(outcome.ok === false && outcome.reason).toMatch(/no check number 8/)
  })

  it('refuses a check that names a step the plan does not have', () => {
    const plan = planOf('m1-price-check')
    const broken: TestPlan = {
      ...plan,
      checks: [{ kind: 'text_is', step: 99, text: 'a number' }],
    }

    const outcome = replanForCheck(broken, 0)

    expect(outcome.ok).toBe(false)
    expect(outcome.ok === false && outcome.reason).toMatch(/step 100/)
  })

  it('refuses a check that names no step at all', () => {
    // The re-plan is built out of the steps a check names, so a check with no
    // step is a check that cannot be proved again.
    const plan = planOf('m1-price-check')
    const nameless = { kind: 'text_is', step: 0, text: 'x' } as PlanCheck
    const broken = { ...plan, checks: [{ ...nameless, step: undefined } as unknown as PlanCheck] }

    const outcome = replanForCheck(broken, 0)

    expect(outcome.ok).toBe(false)
    expect(outcome.ok === false && outcome.reason).toMatch(/does not name a step/)
  })
})

describe('the steps a check is about', () => {
  it('names one step for a check about one thing', () => {
    const check: PlanCheck = { kind: 'text_is', step: 4, text: 'a number' }

    expect(stepsForCheck(check)).toEqual([4])
  })

  it('names no step for a rule whose total is not a step', () => {
    // Mutation: the `isStepIndex(check.total)` guard being dropped makes this
    // red — a rule whose total is not a step names no steps at all, and a
    // re-plan built out of it would slice the plan at a place that does not
    // exist.
    const check = {
      kind: 'amounts_match',
      terms: [{ step: 5, sign: 1 }],
      total: -1,
      tolerance: 0.01,
    } as unknown as PlanCheck

    expect(stepsForCheck(check)).toEqual([])
  })

  it('names no step for a rule whose line is not a whole number', () => {
    // Mutation: the `Number.isInteger` half of `isStepIndex` being dropped
    // makes this red — 1.5 is not an index.
    const check = {
      kind: 'amounts_match',
      terms: [{ step: 5, sign: 1 }, { step: 1.5, sign: -1 }],
      total: 8,
      tolerance: 0.01,
    } as unknown as PlanCheck

    expect(stepsForCheck(check)).toEqual([])
  })

  it('names no step for a rule whose line is not a number', () => {
    // Mutation: the **whole-number** half of `isStepIndex` being dropped
    // makes this red — 'five' is not a step index, and an index that is not
    // one cannot slice a plan.
    //
    // The `typeof value === 'number'` half of `isStepIndex` is **not** proved
    // by this test on its own: `Number.isInteger('five')` is already `false`,
    // so dropping the `typeof` half alone leaves the rule standing. The
    // mutation proof lists only the halves a test can actually make red, and
    // this comment says so rather than claiming more than the test proves.
    const check = {
      kind: 'amounts_match',
      terms: [{ step: 'five', sign: 1 }],
      total: 8,
      tolerance: 0.01,
    } as unknown as PlanCheck

    expect(stepsForCheck(check)).toEqual([])
  })

  it('names every step for a rule between several numbers', () => {
    // A rule is a relation between the target's own numbers, so every one of
    // them has to be there for the relation to be judged.
    const check: PlanCheck = {
      kind: 'amounts_match',
      terms: [
        { step: 5, sign: 1 },
        { step: 6, sign: -1 },
        { step: 7, sign: 1 },
      ],
      total: 8,
      tolerance: 0.01,
    }

    expect(stepsForCheck(check)).toEqual([5, 6, 7, 8])
  })
})
