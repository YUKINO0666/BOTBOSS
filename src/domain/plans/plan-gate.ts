import {
  planDigest,
  riskFloor,
  stateChangingSteps,
  summariseRisk,
  type ConfirmedPlan,
  type Fingerprint,
  type PlanRequest,
  type RiskSummary,
  type TestPlan,
} from '@/domain/plans/plan'
import { judgePlanStep } from '@/domain/plans/step-authorisation'

/**
 * The gate a plan has to pass before it runs.
 *
 * D-035 says it plainly:
 *
 * > The plan is shown to the user before anything is executed, and the run
 * > does not start until the user confirms it. A plan is never confirmed on
 * > the user's behalf.
 *
 * and spec §4 says the same: *"the confirmation is a gate rather than a
 * courtesy"*.
 *
 * So there are four things to check, and they are checked in the order that
 * makes each answer the most useful one:
 *
 * 1. **Was the plan confirmed at all?** No confirmation, or one with nobody's
 *    name on it, means the run does not start.
 * 2. **Is the confirmation of *this* plan?** The confirmation carries a digest
 *    of what was shown. If the plan has changed since — a step added, a reason
 *    reworded, the target swapped — the digest no longer matches and the
 *    approval covers nothing.
 * 3. **Does the plan understate what it does?** A `click` may change the
 *    target's state whatever the plan says, so a plan that calls one `read`
 *    is refused rather than believed. This is what makes "the default plan is
 *    read-only" true rather than decorative.
 * 4. **Is anything above `read` justified, and is anything destructive
 *    allowed?** A step that may change the target has to say why, and a
 *    destructive step needs the plan's own explicit permission.
 *
 * Pure: it takes a fingerprint function and answers with words.
 */

/** Why a plan was refused. */
export type PlanGateCode =
  /** There is no confirmation, or nobody is named on it. */
  | 'NOT_CONFIRMED'
  /** The confirmation is of a different plan. */
  | 'PLAN_CHANGED'
  /** The plan calls a step less risky than the action can be. */
  | 'RISK_TOO_LOW'
  /** A step that may change the target has no reason. */
  | 'MISSING_REASON'
  /** A destructive step, and the plan does not allow destructive steps. */
  | 'DESTRUCTIVE_NOT_AUTHORISED'

/** What the gate decided. */
export type PlanGateVerdict =
  | {
      ok: true
      /** Whether the plan may change the target at all. */
      readOnly: boolean
      /** How many steps of each risk the plan has. */
      risk: RiskSummary
      /** The steps that may change the target. */
      stateChangingSteps: readonly number[]
    }
  | {
      ok: false
      code: PlanGateCode
      reason: string
      /**
       * The same reason, in Thai ✅ ✅.
       *
       * **Added, not replaced** ✅ ✅ — the English ✅ ✅ is what the report ✅
       * ✅ and the tests ✅ ✅ read ✅ ✅ ✅ ✅.
       */
      reasonTh: string
    }

/**
 * Judge a plan.
 *
 * The confirmation is optional in the input on purpose: the gate has to be
 * able to say *"there is no confirmation"* rather than to be handed one it
 * cannot refuse.
 */
export function judgePlan(request: PlanRequest, fingerprint: Fingerprint): PlanGateVerdict {
  const { plan, confirmation } = request

  if (confirmation === undefined) {
    return {
      ok: false,
      code: 'NOT_CONFIRMED',
      reason: 'the plan was never confirmed, and a plan that was not confirmed does not run',
      reasonTh: 'แผนไม่เคยถูกยืนยัน และแผนที่ไม่ถูกยืนยันก็ไม่รัน',
    }
  }

  if (confirmation.by.trim() === '') {
    return {
      ok: false,
      code: 'NOT_CONFIRMED',
      reason: 'the confirmation names nobody, and a confirmation with nobody on it is not one',
      reasonTh: 'การยืนยันไม่ได้ระบุว่าใครเป็นผู้ยืนยัน และการยืนยันที่ไม่มีใครยืนยันก็ไม่ใช่การยืนยัน',
    }
  }

  const digest = planDigest(plan, fingerprint)
  if (confirmation.digest !== digest) {
    return {
      ok: false,
      code: 'PLAN_CHANGED',
      reason:
        'the plan has changed since it was confirmed, so the confirmation covers a different plan',
      reasonTh: 'แผนเปลี่ยนไปตั้งแต่ที่ถูกยืนยัน การยืนยันจึงครอบคลุมแผนอีกแผนหนึ่ง',
    }
  }

  const low = findUnderstatedRisk(plan)
  if (low !== undefined) {
    return {
      ok: false,
      code: 'RISK_TOO_LOW',
      reason: `step ${low.index} is a "${low.action.type}", which may change the target's state, but the plan calls it "${low.declared}"`,
      reasonTh: `ขั้นตอนที่ ${low.index} เป็น "${low.action.type}" ซึ่งอาจเปลี่ยนสถานะของเป้าหมาย แต่แผนเรียกมันว่า "${low.declared}"`,
    }
  }

  // Every step is judged on its own, with the same rule the runner uses
  // (`judgePlanStep`) — so the gate and the runner cannot disagree about what
  // a step needs.
  for (const [index] of plan.steps.entries()) {
    const authorisation = judgePlanStep(plan, index)
    if (!authorisation.ok) {
      return {
        ok: false,
        code: authorisation.code,
        reason: authorisation.reason,
        reasonTh: authorisation.reasonTh,
      }
    }
  }

  const risk = summariseRisk(plan)
  return {
    ok: true,
    readOnly: risk.write === 0 && risk.destructive === 0,
    risk,
    stateChangingSteps: stateChangingSteps(plan),
  }
}

/**
 * The first step whose declared risk is below what its action can carry.
 *
 * The floor is the point: a `click` is a `write` whatever the plan says, so
 * a plan that says otherwise is not describing itself accurately, and a plan
 * that does not describe itself accurately cannot be confirmed.
 */
function findUnderstatedRisk(
  plan: TestPlan,
): { index: number; action: { type: string }; declared: string } | undefined {
  for (const [index, step] of plan.steps.entries()) {
    const floor = riskFloor(step.action)
    if (floor !== 'read' && step.risk === 'read') {
      return { index, action: step.action, declared: step.risk }
    }
  }
  return undefined
}

/**
 * The plan and its confirmation, checked.
 *
 * A convenience for the caller that wants the whole answer at once. It is
 * the same judgement — `judgePlan` is the one that decides.
 */
export function judgeConfirmedPlan(
  confirmed: ConfirmedPlan,
  fingerprint: Fingerprint,
): PlanGateVerdict {
  return judgePlan(confirmed, fingerprint)
}
