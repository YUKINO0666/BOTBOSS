import type { PlanCheck } from '@/domain/verification/checks'
import type { TestPlan } from './plan'

/**
 * Rebuilding a plan that runs only as far as one check.
 *
 * This is the machinery behind the **re-verify**: a player who has a failed
 * check in front of them asks the arena to prove it again, from a clean shop,
 * and the answer has to be a real second run rather than a sentence.
 *
 * ## Why the plan is rebuilt rather than the check re-read
 *
 * A check is judged out of what a step read, and what a step read depends on
 * what came before it: the basket in the cart is there because two earlier
 * steps put it there. So "run this check again" cannot mean "read that one
 * element again" — it has to mean **"do the same things again, in the same
 * order, and stop as soon as the thing the check is about has happened."**
 *
 * So the re-plan is the **prefix** of the original plan: every step up to and
 * including the last step the check needs, and that check alone.
 *
 * ## Why the indices do not move
 *
 * A prefix keeps the steps it had, so a step's index in the re-plan is the
 * index it had in the plan. A check that said *"step 7"* still says step 7,
 * and nothing has to be renumbered — which is the difference between a re-plan
 * that is obviously the same run and one that has to be trusted to have been
 * translated correctly.
 *
 * ## What a re-plan may not be
 *
 * - A plan with **no** check verifies nothing, and the arena says so rather
 *   than reporting a pass (spec §6 stage 4). So a re-plan always carries the
 *   one check it is about.
 * - A re-plan that would run **more** than the original did is not a
 *   re-verification, it is a new plan. The prefix can only be shorter.
 * - A check about a step the plan does not have is **refused** — with a
 *   reason, because a player who asked to prove something deserves to be told
 *   that it cannot be proved.
 *
 * Pure: it reads a plan and returns a plan.
 */

/** What a re-plan came to. */
export type ReplanOutcome =
  | { ok: true; plan: TestPlan; /** How many steps the re-plan runs. */ steps: number }
  | { ok: false; reason: string }

/**
 * Rebuild the plan that proves one check.
 *
 * `checkIndex` is the check's place in the plan's list of checks, counted from
 * zero — the same numbering the verifier uses.
 */
export function replanForCheck(plan: TestPlan, checkIndex: number): ReplanOutcome {
  const check = plan.checks[checkIndex]
  if (check === undefined) {
    return {
      ok: false,
      reason: `the plan has no check number ${checkIndex + 1} — there is nothing to prove again`,
    }
  }

  const needed = stepsForCheck(check)
  if (needed.length === 0) {
    return {
      ok: false,
      reason: 'the check does not name a step, so there is nothing to run again',
    }
  }

  const last = Math.max(...needed)
  if (last >= plan.steps.length) {
    return {
      ok: false,
      reason: `the check is about step ${last + 1}, and the plan has only ${plan.steps.length} steps`,
    }
  }

  const steps = plan.steps.slice(0, last + 1)

  return {
    ok: true,
    plan: {
      ...plan,
      steps,
      checks: [check],
    },
    steps: steps.length,
  }
}

/**
 * The steps a check is about.
 *
 * Most checks name one step. `amounts_match` names several — the lines and
 * the total — because a rule is a relation between the target's own numbers,
 * and every one of them has to be there for the relation to be judged.
 *
 * **A check that names no step names no steps.** The list comes back empty
 * rather than holding something that is not a step, because a re-plan is built
 * out of these indices: an index that is not one would slice the plan at a
 * place that does not exist, and the run that followed would be a run of
 * nothing.
 */
export function stepsForCheck(check: PlanCheck): number[] {
  switch (check.kind) {
    case 'amounts_match': {
      const terms = check.terms.map((term) => term.step)
      // The relation needs **every** one of its numbers — a rule missing a
      // line is not a shorter relation, it is no relation at all.
      if (!isStepIndex(check.total)) return []
      if (!terms.every(isStepIndex)) return []
      return [...terms, check.total]
    }
    case 'text_is':
    case 'text_contains':
    case 'text_lacks':
    case 'amount_is':
    case 'url_is':
    case 'element_present':
    case 'header_present':
    case 'header_absent':
    case 'status_is':
    case 'location_within_origin':
    case 'cookie_secure_on_https':
    case 'cookie_flagged':
    case 'cookie_samesite':
    case 'source_lacks':
      return isStepIndex(check.step) ? [check.step] : []
  }
}

/**
 * Is this a step index?
 *
 * A step index is a whole number, counting from zero. Anything else is not
 * an index, and an index that is not one cannot be used to slice a plan.
 */
function isStepIndex(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}
