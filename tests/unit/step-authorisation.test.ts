import { describe, expect, it } from 'vitest'

import type { Action } from '@/domain/actions/action-schema'
import type { TestPlan } from '@/domain/plans/plan'
import { judgePlanStep, judgeStepAuthorisation } from '@/domain/plans/step-authorisation'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The read-only default, judged one step at a time.
 *
 * Two questions, two entry points:
 *
 * - `judgePlanStep` asks what the **plan** needs of a step: a reason for
 *   anything that may change the target, and the plan's own permission for
 *   anything that may destroy something. The gate uses this.
 * - `judgeStepAuthorisation` asks what the **run** needs of a step: the same
 *   two rules, and the run's own permission to change anything at all. The
 *   runner uses this, and the run's permission is the read-only default.
 *
 * Every rule here is proved to be able to fail (rule 9): a plan that breaks
 * each rule is written out and the rule is shown to catch it.
 */

const read: Action = { type: 'read_text', selector: 'h1' }
const click: Action = { type: 'click', selector: '#add' }

function planWith(steps: TestPlan['steps']): TestPlan {
  return {
    missionId: 'test-mission',
    target: DEMO_TARGET,
    steps,
    checks: [],
  }
}

const readStep = { action: read, risk: 'read' as const }
const writeStep = { action: click, risk: 'write' as const, why: 'put the coffee in the basket' }
const unjustifiedStep = { action: click, risk: 'write' as const }
const destructiveStep = {
  action: click,
  risk: 'destructive' as const,
  why: 'remove the account the mission made',
}

describe('the read-only default, one step at a time', () => {
  it('lets a step that only looks through', () => {
    const plan = planWith([readStep])

    expect(judgePlanStep(plan, 0)).toEqual({ ok: true })
    expect(judgeStepAuthorisation(plan, 0, { stateChangesAllowed: false })).toEqual({ ok: true })
  })

  it('refuses a step that changes the target and does not say why', () => {
    const plan = planWith([unjustifiedStep])

    const verdict = judgePlanStep(plan, 0)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('MISSING_REASON')
    expect(verdict.reason).toContain('the plan does not say why')
  })

  it('refuses a destructive step the plan does not allow', () => {
    const plan = planWith([destructiveStep])

    const verdict = judgePlanStep(plan, 0)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('DESTRUCTIVE_NOT_AUTHORISED')
    expect(verdict.reason).toContain('the plan does not allow destructive steps')
  })

  it('lets a destructive step through when the plan allows it', () => {
    const plan: TestPlan = { ...planWith([destructiveStep]), authorisesDestructive: true }

    expect(judgePlanStep(plan, 0)).toEqual({ ok: true })
  })

  it('refuses a step that changes the target in a run that may not change anything', () => {
    const plan = planWith([writeStep])

    const verdict = judgeStepAuthorisation(plan, 0, { stateChangesAllowed: false })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('READ_ONLY')
    expect(verdict.reason).toContain("this run may not change anything")
  })

  it('lets the same step through in a run that may change the target', () => {
    const plan = planWith([writeStep])

    expect(judgeStepAuthorisation(plan, 0, { stateChangesAllowed: true })).toEqual({ ok: true })
  })

  it('says the run is read-only before it says the plan is unjustified', () => {
    // A step that is both unjustified and unauthorised is refused for the
    // reason that would have stopped it first.
    const plan = planWith([unjustifiedStep])

    const verdict = judgeStepAuthorisation(plan, 0, { stateChangesAllowed: false })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('READ_ONLY')
  })

  it('says so when the plan has no such step', () => {
    const plan = planWith([readStep])

    const verdict = judgePlanStep(plan, 3)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.reason).toContain('the plan has no step 3')
  })
})
