import { describe, expect, it } from 'vitest'

import type { Action } from '@/domain/actions/action-schema'
import { confirmPlan, type PlanRequest, type TestPlan } from '@/domain/plans/plan'
import { judgePlan } from '@/domain/plans/plan-gate'
import { DEMO_TARGET } from '@/runner/target/target-url'
import { fingerprint } from '@/runner/evidence/digest'

/**
 * The gate a plan has to pass before it runs.
 *
 * D-035 says the plan is shown to the user before anything is executed, and
 * the run does not start until the user confirms it. These tests are about the
 * ways that sentence can be made true:
 *
 * - a plan that was never confirmed does not run;
 * - a confirmation of a *different* plan does not run either;
 * - a plan that calls a click read-only is refused rather than believed,
 *   because "the default plan is read-only" has to be true rather than
 *   decorative;
 * - a step that changes the target has to say why, and a destructive step
 *   needs the plan's own permission.
 */

/** A plan with one step, and whatever the test wants that step to be. */
function planWith(step: { action: Action; risk: 'read' | 'write' | 'destructive'; why?: string }): TestPlan {
  return {
    missionId: 'test-mission',
    target: DEMO_TARGET,
    steps: [step],
    checks: [],
  }
}

const readAction: Action = { type: 'read_text', selector: 'h1' }
const clickAction: Action = { type: 'click', selector: '#buy' }

function confirmed(plan: TestPlan, by = 'the tester'): PlanRequest {
  return confirmPlan(plan, by, 1_700_000_000_000, fingerprint)
}

describe('the plan gate', () => {
  it('refuses a plan that was never confirmed', () => {
    const verdict = judgePlan({ plan: planWith({ action: readAction, risk: 'read' }) }, fingerprint)

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_CONFIRMED')
    expect(verdict.reason.length).toBeGreaterThan(0)
  })

  it('refuses a confirmation that names nobody', () => {
    const plan = planWith({ action: readAction, risk: 'read' })
    const request = confirmPlan(plan, '   ', 1_700_000_000_000, fingerprint)

    const verdict = judgePlan(request, fingerprint)

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('NOT_CONFIRMED')
  })

  it('refuses a confirmation of a plan that has changed since', () => {
    // The confirmation is of the plan that was *shown*. A step added after the
    // approval is not covered by it.
    const shown = planWith({ action: readAction, risk: 'read' })
    const request = confirmed(shown)

    const changed: TestPlan = {
      ...shown,
      steps: [
        { action: readAction, risk: 'read' },
        { action: clickAction, risk: 'write', why: 'something new' },
      ],
    }

    const verdict = judgePlan({ plan: changed, confirmation: request.confirmation }, fingerprint)

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('PLAN_CHANGED')
  })

  it('refuses a confirmation of a plan whose checks have changed', () => {
    // The checks are part of what the user was shown: "walk the shop and
    // check that the total is the sum of the lines" is not "walk the shop and
    // check something else". A check swapped after the approval is a run
    // doing something nobody said yes to.
    const shown = planWith({ action: readAction, risk: 'read' })
    const request = confirmed(shown)

    const changed: TestPlan = {
      ...shown,
      checks: [{ kind: 'text_is', step: 0, text: 'Order confirmed' }],
    }

    const verdict = judgePlan({ plan: changed, confirmation: request.confirmation }, fingerprint)

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('PLAN_CHANGED')
  })

  it('refuses a confirmation of a plan whose target has changed', () => {
    // The target is part of what the user was shown: "run this against
    // 127.0.0.1:3101" is not "run this against anything".
    const shown = planWith({ action: readAction, risk: 'read' })
    const request = confirmed(shown)

    const moved: TestPlan = {
      ...shown,
      target: { ...DEMO_TARGET, origin: 'http://127.0.0.1:3999' },
    }

    const verdict = judgePlan({ plan: moved, confirmation: request.confirmation }, fingerprint)

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('PLAN_CHANGED')
  })

  it('refuses a plan that calls a click read-only', () => {
    // A click may submit a form, sign in, add to a basket or log out. A plan
    // that says it only looks is not describing itself accurately, and a plan
    // that does not describe itself accurately cannot be confirmed.
    const plan = planWith({ action: clickAction, risk: 'read', why: 'just looking' })

    const verdict = judgePlan(confirmed(plan), fingerprint)

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('RISK_TOO_LOW')
    expect(verdict.reason).toContain('click')
  })

  it('refuses a step that changes the target without saying why', () => {
    const plan = planWith({ action: clickAction, risk: 'write' })

    const verdict = judgePlan(confirmed(plan), fingerprint)

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('MISSING_REASON')
  })

  it('refuses a destructive step the plan does not allow', () => {
    const plan = planWith({
      action: clickAction,
      risk: 'destructive',
      why: 'remove the account',
    })

    const verdict = judgePlan(confirmed(plan), fingerprint)

    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('DESTRUCTIVE_NOT_AUTHORISED')
  })

  it('allows a destructive step the plan does allow', () => {
    const plan: TestPlan = {
      ...planWith({ action: clickAction, risk: 'destructive', why: 'remove the account' }),
      authorisesDestructive: true,
    }

    const verdict = judgePlan(confirmed(plan), fingerprint)

    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.readOnly).toBe(false)
    expect(verdict.risk.destructive).toBe(1)
  })

  it('allows a read-only plan, and says it is read-only', () => {
    const plan = planWith({ action: readAction, risk: 'read' })

    const verdict = judgePlan(confirmed(plan), fingerprint)

    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.readOnly).toBe(true)
    expect(verdict.risk).toEqual({ read: 1, write: 0, destructive: 0 })
    expect(verdict.stateChangingSteps).toEqual([])
  })

  it('names the steps that change the target', () => {
    const plan: TestPlan = {
      missionId: 'test-mission',
      target: DEMO_TARGET,
      steps: [
        { action: readAction, risk: 'read' },
        { action: clickAction, risk: 'write', why: 'add to the basket' },
        { action: readAction, risk: 'read' },
      ],
      checks: [],
    }

    const verdict = judgePlan(confirmed(plan), fingerprint)

    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.readOnly).toBe(false)
    expect(verdict.stateChangingSteps).toEqual([1])
    expect(verdict.risk).toEqual({ read: 2, write: 1, destructive: 0 })
  })

  it('is decided by the plan, not by the clock', () => {
    // The same plan confirmed twice is judged the same way twice: the gate
    // reads the plan, not the moment it was confirmed.
    const plan = planWith({ action: clickAction, risk: 'write', why: 'add to the basket' })

    const first = judgePlan(confirmed(plan), fingerprint)
    const second = judgePlan(confirmed(plan), fingerprint)

    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
  })
})
