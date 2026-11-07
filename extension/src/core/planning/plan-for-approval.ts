import type { ProjectProfile } from '../project/detector'

import { validatePlan } from './plan-validator'
import type { TestPlan } from './scripted-planner'

/**
 * The door a plan comes through before a person is asked about it (E3-T4).
 *
 * > a whole plan, validated **before it is shown** and again **before it
 * > runs**; only **omissions** are repaired, and only **upwards**
 *
 * ## What this is for
 *
 * **The arena's rule, transplanted** (D-043): the planner **repairs** and
 * everybody else **refuses**. This is the "everybody else" on the showing
 * side — the plan a person is about to read is checked against the
 * project's **own declarations** first, so what they read is what the runner
 * will run.
 *
 * **And the label is checked too.** The plan says which planner made it, and
 * the path that made it says the same thing. A plan that says `scripted`
 * because the path that produced it is the scripted one — and a plan that
 * says `llm` on the scripted path — are both refused (rule 8: **a label that
 * can lie is worse than no label**).
 *
 * ## What it refuses, and why each one is refused
 *
 * - a plan that is not a plan — the validator's own words;
 * - a plan that is **not whole** — it still needs a repair, and repairing it
 *   here would make this file a second planner. The reason says **what was
 *   missing**, because a person who is told *"the plan is not whole"* and
 *   nothing else cannot fix it;
 * - a plan whose **label lies** about the path that made it.
 *
 * ## One judgement, several callers
 *
 * The same function runs in the factory's two branches — the scripted path
 * and the model path — because **a plan may not be shown on one path and
 * shown differently on the other**.
 */
export function planForApproval(input: {
  /** The plan the planner produced. */
  readonly plan: TestPlan
  /** Which path produced it. */
  readonly mode: 'scripted' | 'llm'
  /** The project the plan is for — its own declarations are the truth. */
  readonly project: ProjectProfile
  /** The root of the workspace. */
  readonly workspaceRoot: string
  /**
   * What the planner had to fill in already.
   *
   * **The planner's own repairs** — the ones the model planner's mapping made
   * while it turned the answer into a plan (E3-T2). They are carried on, so
   * the person is shown what was filled in.
   */
  readonly repaired: readonly string[]
}): { ok: true; plan: TestPlan; repaired: readonly string[] } | { ok: false; reason: string } {
  const validation = validatePlan(input.plan, {
    project: input.project,
    workspaceRoot: input.workspaceRoot,
  })

  if (!validation.ok) {
    return {
      ok: false,
      reason: `the plan is not a plan the runner can run: ${validation.reason}`,
    }
  }

  // **And a plan that is not whole is refused too.**
  //
  // This is the arena's rule, kept in one place (D-043): **the planner
  // repairs, and everybody else refuses.** The model planner's own mapping
  // already filled in what the answer left out (E3-T2) — so a plan that
  // still needs a repair here is a plan that changed after it was made, and
  // repairing it again would make this file a second planner.
  if (validation.repaired.length > 0) {
    return {
      ok: false,
      reason: `the plan is not whole: ${validation.repaired.join('; ')}`,
    }
  }

  if (validation.plan.plannerMode !== input.mode) {
    return {
      ok: false,
      reason: `the plan says it was made by the "${validation.plan.plannerMode}" planner, and this path is the "${input.mode}" one — a label that can lie is worse than no label`,
    }
  }

  return {
    ok: true,
    plan: validation.plan,
    // **Only the planner's own repairs are carried** — the ones the model
    // planner's mapping made while it turned the answer into a plan (E3-T2).
    // The validator made none: a plan that needed one was refused above.
    repaired: [...input.repaired],
  }
}
