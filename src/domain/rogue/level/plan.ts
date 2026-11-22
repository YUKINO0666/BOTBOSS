import type { TestPlan } from '@/domain/plans/plan'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import { DEFAULT_RUN_BUDGET, type RunBudget } from '@/domain/runs/budget'
import { faultFamily } from '@/domain/rogue/fault-grammar'
import { appOf, levelRouteOf } from '@/domain/rogue/level-app'
import { appPlanFor } from '@/domain/rogue/level/app-plans'
import { levelTarget } from '@/domain/rogue/level-allowlist'
import type { Level } from '@/domain/rogue/level'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import {
  resolveCheck,
  type LevelAccount,
  type LevelWalkTable,
} from './walk'

/**
 * The **shop's own rules**, re-exported.
 *
 * They are the **shop's** — the names it prints, the account it accepts — and
 * they live with the shop's walks now, because the shop's plan is the shop's.
 * They are re-exported here so that the callers that ask about them by their
 * old name keep asking the same question.
 */
export {
  levelAccountProblems,
  levelNameProblems,
  shopLineLabels,
} from './shop-walks'

/**
 * The **level's plan** (M9-T11).
 *
 * ## What this is
 *
 * A level is **data** (D-072 §3): a family, a variant, a catalogue and a
 * route. A run cannot walk a description — it needs a **plan**: the steps, in
 * order, and the checks that judge what the steps found.
 *
 * So this module is where a level becomes a plan. It is the last step before
 * the gate (D-035), and it is **pure**: no browser, no clock, no socket. The
 * door arms the shop and shows the plan; this module decides what the plan
 * says.
 *
 * ## Where the plan comes from
 *
 * From the **shop's own vocabulary**:
 *
 * - the **steps** come from the walk of the level's family — the pages a
 *   player would go to, in the order they would go to them (`walk.ts`,
 *   `shop-walks.ts`);
 * - the **numbers the checks compare** come from the level's own catalogue and
 *   the level's own rules — the price the level drew, the postage the level's
 *   rules say, the tax the level's own rate gives;
 * - the **check** comes from the family itself: the catalogue says which kind
 *   of check can tell whether the fault is there, and the plan may not use
 *   another kind.
 *
 * ## The three refusals that carry the weight
 *
 * 1. **A check that could never be answered by its own step.** The walk's
 *    check names the selector it reads, and the step is looked up from that
 *    (`resolveCheck`). A walk that does not read what its check names is
 *    **refused** — the check would be about a step that is not there, the
 *    verifier could never judge it, and the run would end `inconclusive` over a
 *    plan nobody can fix by running it again. This is the task's acceptance
 *    criterion, and the walk table is a **parameter**, so a test can hand in a
 *    walk that reads something else and watch the refusal fire (rule 9).
 * 2. **A check of the wrong kind.** The catalogue says which kind judges the
 *    family; a plan that judged it with another kind would be a plan that
 *    promoted its own guess into a finding — the thing D-041 exists to stop.
 * 3. **A level whose own numbers cannot show the boss.** A basket above the
 *    free-postage threshold is charged no postage, so a boss about the postage
 *    has nothing to say; a catalogue whose names are alike cannot be asked for
 *    by name, so a boss about an accessible name has nothing to say. Every one
 *    of those is refused **in words**, because the person who is about to play
 *    the level has to be told why it cannot be played.
 *
 * ## What this module does not do
 *
 * It does not open a browser, it does not arm the shop, and it does not decide
 * **which** level a run walks. The door (M9-T10) does those.
 */

/** What a level's plan needs to be built. */
export type LevelPlanRequest = {
  /**
   * The scenario the shop is armed with.
   *
   * The **scenario** is the source of the numbers, not the level's content:
   * the scenario is what the shop will actually serve — the catalogue and the
   * rules its quotes are computed from — so the amounts a check compares are
   * the amounts the shop will print.
   */
  readonly scenario: unknown
  /**
   * The account the walk signs up with.
   *
   * **Supplied by the door** and never derived from the world's name: the
   * world's name is a capability (D-079), and a capability is not an email
   * address.
   */
  readonly account: LevelAccount
  /**
   * The walks, by family.
   *
   * A **parameter**, so that the refusals can be proved to fail: a test hands
   * in a walk that reads something else, or one that judges the family with
   * the wrong kind of check, and watches the plan be refused (rule 9).
   */
  readonly table?: LevelWalkTable
  /** The budget the run will have. The plan has to fit inside it. */
  readonly budget?: RunBudget
  /**
   * The **mission id** the plan carries (M11-T2).
   *
   * **Absent means the level's own** ✅ — `level:<seed>` ✅ ✅ — because a
   * level is not a mission ✅ ✅. A **mission of another app** ✅ ✅ is
   * played as **itself** ✅ ✅ — its own id ✅ ✅ — so the run's row ✅ ✅ and
   * the report ✅ ✅ name the mission ✅ ✅ ✅.
   */
  readonly missionId?: string
  /**
   * The **item** the run will carry (M9-T29).
   *
   * **Optional** ✅ ✅ — a run may carry no item ✅ ✅ ✅ — and it is the
   * **plan's own field** ✅ ✅, so the approval's digest ✅ ✅ binds the plan
   * **with** its item ✅ ✅ ✅ ✅.
   */
  readonly itemId?: string
}

/** What the level's plan turned out to be. */
export type LevelPlanResult =
  | { ok: true; plan: TestPlan }
  | { ok: false; reason: string }

/**
 * The mission id a level's plan carries.
 *
 * A level is not a mission — it is a level, and it has a seed. So the id says
 * both, and the seed is in it because a record that names a seed must mean
 * one level and not several.
 */
export function levelMissionId(level: Level): string {
  return `level:${level.seed}`
}

/**
 * Build the plan for a level — or say why the level cannot be played.
 *
 * Every refusal is a **sentence**, because the reader is a person: the one
 * about to be told "this level cannot be played" is the player, and a code
 * would tell them nothing.
 */
export function levelPlan(
  level: Level,
  baseTarget: TargetDeclaration,
  request: LevelPlanRequest,
): LevelPlanResult {
  // --- the family the level hides ------------------------------------------
  //
  // The **level** is judged before the **scenario**: a level of an app that has
  // no walks is not a plan that could not be built from this scenario, and a
  // boss of another app is not a scenario's fault. So the two refusals that
  // are about the level come first, and the scenario is parsed after them.
  const family = faultFamily(level.boss.familyId)
  if (family === undefined) {
    return { ok: false, reason: `there is no fault family called "${level.boss.familyId}"` }
  }
  if (family.app !== level.app) {
    return {
      ok: false,
      reason: `the boss is a fault of the ${family.app}, and this level is a level of the ${level.app}`,
    }
  }

  const variant = family.variants.find((candidate) => candidate.id === level.boss.variant)
  if (variant === undefined) {
    return { ok: false, reason: `"${family.id}" has no variant called "${level.boss.variant}"` }
  }

  // --- the app's own plan ---------------------------------------------------
  //
  // **The app brings its own walks** (D-085's rule, one step further): the
  // shop's rules are the shop's, the board's are the board's, and this module
  // is the same for every app. So the app is asked, and it answers with the
  // steps and the check — or with the sentence saying why the level cannot be
  // played.
  const app = appOf(level.app)
  const planned = appPlanFor(app.id)({
    origin: baseTarget.origin,
    content: level.content,
    account: request.account,
    scenario: request.scenario,
    variant: variant.id,
    family: family.id,
    ...(request.table === undefined ? {} : { table: request.table }),
  })
  if (!planned.ok) {
    return { ok: false, reason: planned.reason }
  }
  const steps = planned.steps
  const draft = planned.check

  // --- the check, bound to its own step --------------------------------------
  //
  // This is the acceptance criterion. A walk that does not read what its
  // check names is refused here, while the plan can still be fixed.
  const resolved = resolveCheck(draft, steps)
  if (!resolved.ok) {
    return { ok: false, reason: resolved.reason }
  }
  const check = resolved.check

  // --- the check of the right kind --------------------------------------------
  //
  // The catalogue says which kind of check can tell whether this family is
  // there. A plan that judged it with another kind would be judging the boss
  // with a tool the catalogue did not name — and, worse, would be a plan that
  // chose its own way to promote a guess into a finding (D-041).
  if (check.kind !== family.judge.kind) {
    return {
      ok: false,
      reason: `the walk judges "${family.id}" with a ${check.kind}, and the catalogue says a ${family.judge.kind} is what judges it`,
    }
  }

  // --- the target the run is held to ------------------------------------------
  const route = levelRouteOf(app, level.route, level.content)
  const target = levelTarget(baseTarget, route)
  if (!target.ok) {
    return { ok: false, reason: target.reason }
  }

  // --- the budget --------------------------------------------------------------
  const budget = request.budget ?? DEFAULT_RUN_BUDGET
  if (steps.length > budget.maxActions) {
    return {
      ok: false,
      reason: `the walk takes ${steps.length} actions, and the run has ${budget.maxActions}`,
    }
  }

  // --- the plan, validated -------------------------------------------------------
  const validated = parseTestPlan({
    missionId: request.missionId ?? levelMissionId(level),
    target: target.target,
    steps,
    checks: [check],
    authorisesDestructive: false,
    // **The item the run carries** ✅ ✅ — the plan's own field ✅ ✅, and the
    // **digest** ✅ ✅ binds it ✅ ✅ ✅ ✅.
    ...(request.itemId === undefined ? {} : { itemId: request.itemId }),
  })
  if (!validated.ok) {
    return { ok: false, reason: validated.reason }
  }
  if (validated.repaired.length > 0) {
    return {
      ok: false,
      reason: `the plan was not whole: ${validated.repaired.join('; ')}`,
    }
  }

  return { ok: true, plan: validated.plan }
}
