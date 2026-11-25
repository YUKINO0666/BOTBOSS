import { effectiveRisk, type TestPlan } from '@/domain/plans/plan'

/**
 * The read-only default, judged one step at a time.
 *
 * Spec §4 says it:
 *
 * > The default plan is read-only. Anything that changes state … must be
 * > named in the plan the user confirmed, and must be justified by the
 * > objective. Destructive actions … stay out unless the user explicitly
 * > authorizes them and the plan says so.
 *
 * and D-035 makes the confirmation a gate rather than a courtesy. The PM's
 * answer to "where should the read-only default be enforced?" was **both the
 * gate and the runner** — and the two answer different questions:
 *
 * - The **gate** asks *"may this plan run?"*, about the plan as a whole, and
 *   it answers before a browser is opened.
 * - The **runner** asks *"may this step change the target?"*, about the step
 *   in front of it, and it answers before the action is performed.
 *
 * So there are two lines of defence, and they are not the same line twice.
 * The gate refuses a plan whose state-changing step has no reason; the runner
 * refuses to *perform* a state-changing step in a run that was not allowed to
 * change anything.
 *
 * **The runner's line is reachable, and that is the point.** A check that
 * cannot fail is not a check (rule 9). The runner's rule is broken by a
 * caller that runs a plan with a `click` in it and has not said the run may
 * change the target — and the default is that it may not. A run that changes
 * a target's state has to be *allowed* to, out loud.
 *
 * Pure: it takes a plan and a step number, and answers with words.
 */

/**
 * The rules a step of a **plan** has to satisfy.
 *
 * These two are the plan's own words: a step that may change the target says
 * why, and a step that may destroy something needs the plan's permission.
 */
export type PlanStepCode = 'MISSING_REASON' | 'DESTRUCTIVE_NOT_AUTHORISED'

/**
 * The rules a step of a **run** has to satisfy.
 *
 * `READ_ONLY` is the run's own: the run may not change the target at all.
 */
export type StepAuthorisationCode = PlanStepCode | 'READ_ONLY'

/** What the judgement decided. */
export type StepAuthorisation =
  | { ok: true }
  | {
      ok: false
      code: StepAuthorisationCode
      reason: string
      /**
       * The same reason, in Thai ✅ ✅.
       *
       * **Added, not replaced** ✅ ✅ — the English ✅ ✅ is what the report ✅
       * ✅ and the tests ✅ ✅ read ✅ ✅, and a card that quotes this reason ✅
       * ✅ reads it in the reader's own language ✅ ✅ ✅ ✅.
       */
      reasonTh: string
    }

/** What the judgement decided about a step of a plan. */
export type PlanStepAuthorisation =
  | { ok: true }
  | { ok: false; code: PlanStepCode; reason: string; reasonTh: string }

/**
 * May this step of this **plan** be performed at all?
 *
 * The plan's own rules, and nothing about the run. The gate uses this, and
 * the runner uses it too — so the two cannot disagree about what a step
 * needs.
 */
export function judgePlanStep(plan: TestPlan, index: number): PlanStepAuthorisation {
  const step = plan.steps[index]
  if (step === undefined) {
    return {
      ok: false,
      code: 'MISSING_REASON',
      reason: `the plan has no step ${index}`,
      reasonTh: `แผนไม่มีขั้นตอนที่ ${index}`,
    }
  }

  const risk = effectiveRisk(step)
  if (risk === 'read') return { ok: true }

  if (step.why === undefined || step.why.trim() === '') {
    return {
      ok: false,
      code: 'MISSING_REASON',
      reason: `step ${index} may change the target's state, but the plan does not say why`,
      reasonTh: `ขั้นตอนที่ ${index} อาจเปลี่ยนสถานะของเป้าหมาย แต่แผนไม่ได้บอกว่าทำไม`,
    }
  }

  if (risk === 'destructive' && plan.authorisesDestructive !== true) {
    return {
      ok: false,
      code: 'DESTRUCTIVE_NOT_AUTHORISED',
      reason: `step ${index} may destroy something, and the plan does not allow destructive steps`,
      reasonTh: `ขั้นตอนที่ ${index} อาจทำลายสิ่งบางอย่าง และแผนไม่อนุญาตให้ทำขั้นตอนที่ทำลาย`,
    }
  }

  return { ok: true }
}

/**
 * May this step of this **run** be performed?
 *
 * The run's own permission comes first: a run that may not change anything
 * is stopped by the first rule, so a step that is both unjustified *and*
 * unauthorised is refused for the reason that would have stopped it first.
 */
export function judgeStepAuthorisation(
  plan: TestPlan,
  index: number,
  options: { stateChangesAllowed: boolean },
): StepAuthorisation {
  const step = plan.steps[index]
  if (step === undefined) {
    return {
      ok: false,
      code: 'MISSING_REASON',
      reason: `the plan has no step ${index}`,
      reasonTh: `แผนไม่มีขั้นตอนที่ ${index}`,
    }
  }

  if (effectiveRisk(step) !== 'read' && !options.stateChangesAllowed) {
    return {
      ok: false,
      code: 'READ_ONLY',
      reason: `step ${index} may change the target's state, and this run may not change anything`,
      reasonTh: `ขั้นตอนที่ ${index} อาจเปลี่ยนสถานะของเป้าหมาย และรอบนี้ห้ามเปลี่ยนอะไร`,
    }
  }

  return judgePlanStep(plan, index)
}
