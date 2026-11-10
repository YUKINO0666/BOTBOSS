import type { ActionOutcome } from '@/domain/actions/action-outcome'
import type { RunBudget } from '@/domain/runs/budget'
import { canTransition, transition, type RunStatus } from '@/domain/runs/run-status'
import { isReportableFailure } from '@/domain/verification/result-classification'
import {
  summariseResults,
  type CheckResult,
  type VerificationReport,
} from '@/domain/verification/verifier'
import { effectRecord, offerEffect, type ItemEffectRecord } from './item/effect-ledger'
import type { EffectKind } from './item/effect'
import { difficultyOf, factsOf } from './item/facts'
import type { PublicItem } from './item/public-item'

/**
 * The run's **after** stage — what the item's effect did, and what the run's
 * outcome is (M9-T15, D-073 §2).
 *
 * ## Why it lives here and not in the item's own directory
 *
 * The item's directory (`src/domain/rogue/item/`) is the item's **vocabulary**:
 * what an item is, what its conditions mean, what its effects are, and the
 * words the report shows about it. The guard in `tests/unit/rogue-item.test.ts`
 * holds that the item's vocabulary **reaches for nothing in the verification
 * layer** — because an item must never change what a check is (D-073 §3).
 *
 * The after-stage is the **seam**, and a seam sees both sides: it asks the
 * item what it may do, and it asks the verification stage what the run's
 * outcome is. So it sits **beside** the item's directory rather than inside
 * it, and the item's own code stays free of the verification layer — which is
 * the rule the guard holds, not a rule about where a file sits.
 *
 * ## Why this is a function of its own
 *
 * The after-stage is where an item does the two things it can only do at the
 * end of a run:
 *
 * - **an extra lead** — the hunt is told about one more place to look;
 * - **a forgiven inconclusive check** — one check nobody could judge does not
 *   hold the run back.
 *
 * And it is where the run's **outcome** is decided. Both of those need the
 * run's own numbers — what it found, what passed, how far it got — and the
 * numbers only exist once the run is over.
 *
 * So the stage is **pure**: it is handed the run's own facts and it returns
 * the run's own verdict. It reads no page, opens no browser and touches no
 * database. That is not tidiness for its own sake: the rule that a check
 * nobody could judge may be forgiven — **and only that rule** — is a rule
 * about what a run says, and a rule that could only be proved by launching a
 * browser is a rule nobody could prove.
 *
 * ## The order of the three things
 *
 * 1. **The checks are judged first** (the caller does that — `judgeChecks`).
 * 2. **Then the item is offered the after-moment** (`offerEffect` with
 *    `moment: 'after'`), because whether the item may forgive a check depends
 *    on how many checks passed, and that is only known now — and because an
 *    effect with nothing to act on does not fire at all.
 * 3. **Then the run's outcome is decided** from the checks' verdicts and from
 *    what the item forgave.
 *
 * The forgiveness changes **the run's outcome only**. The check's own verdict
 * stays `inconclusive`: a forgiven check is still a check nobody could judge,
 * and an item never turns a value into a rule (D-041, D-073 §2).
 */

/** What the after-stage is handed. */
export type AfterRunInput = {
  /** The item the run carried, when it carried one. */
  item: PublicItem | undefined
  /** The mission the run was for — the level's difficulty comes from it. */
  missionId: string | undefined
  /** What the run saw: one outcome per action it performed. */
  outcomes: readonly ActionOutcome[]
  /** How many actions the run performed. */
  actionsUsed: number
  /** The limits the run worked inside. */
  budget: RunBudget
  /**
   * The checks, judged.
   *
   * Absent when the run never got as far as being checked — a run that ran
   * out of budget has nothing to judge, and an item may not forgive a check
   * that was never made.
   */
  checks: readonly CheckResult[] | undefined
  /** Where the run got to. */
  stopped: RunStatus
}

/** What the after-stage came to. */
export type AfterRun = {
  /**
   * What the item's effect did.
   *
   * Absent when the item did not fire: its condition did not hold, its effect
   * is one the arena will not use (the purse's bound change), the effect
   * belongs to the middle of a run and has already had its moment, or the run
   * left nothing for the effect to act on.
   */
  itemEffect?: ItemEffectRecord
  /**
   * What the verification stage found.
   *
   * Absent when there were no checks to judge — a plan that declares no
   * checks verifies nothing.
   */
  verification?: VerificationReport
  /** The run's status. */
  status: RunStatus
}

/**
 * The run's after-stage.
 *
 * The run's own effect — the one that fired **during** the run — wins over
 * the one offered here: a run that carried the source lens and used it says
 * what *it* did, and the after-stage has nothing to add to it.
 */
export function afterRun(input: AfterRunInput): AfterRun {
  const itemEffect =
    input.item === undefined ? undefined : effectOf(input)

  // The forgiveness: how many inconclusive checks do not hold the run back.
  const forgivenInconclusive =
    itemEffect?.kind === 'forgiveOneInconclusive' ? itemEffect.count : 0

  const verification =
    input.checks === undefined
      ? undefined
      : summariseResults({ results: input.checks, forgivenInconclusive })

  // **A run whose checks could not be judged is `inconclusive`** — the plan
  // did not check the mission, so the mission was not checked (D-034). A run
  // that has already reached a status of its own keeps it: a run whose
  // machinery fell over is `infra_failure` whatever its checks say, and a
  // transition that is not legal is not forced.
  const status: RunStatus =
    verification?.outcome === 'inconclusive' && canTransition(input.stopped, 'inconclusive')
      ? transition(input.stopped, 'inconclusive')
      : input.stopped

  return {
    ...(itemEffect === undefined ? {} : { itemEffect }),
    ...(verification === undefined ? {} : { verification }),
    status,
  }
}

/**
 * The item's effect, offered at the end of the run.
 *
 * The offer is refused — and nothing is recorded — when the item's condition
 * did not hold, when the effect is one the arena will not use (the purse's
 * bound change), when the effect belongs to the **middle** of a run and has
 * already had its moment (D-073 §2), or when the run left **nothing for the
 * effect to act on** (see `hasSomethingToActOn`).
 */
function effectOf(input: AfterRunInput): ItemEffectRecord | undefined {
  const item = input.item
  if (item === undefined) return undefined

  if (!hasSomethingToActOn(item.effect.kind, input.checks)) return undefined

  const offer = offerEffect({
    item,
    facts: factsOf({
      actionsPerformed: input.actionsUsed,
      budgetLeft: Math.max(0, input.budget.maxActions - input.actionsUsed),
      findings: findingsOf(input.checks),
      checksPassed: passedOf(input.checks),
      levelDifficulty: difficultyOf(input.missionId),
      hasFailedAction: input.outcomes.some((outcome) => outcome.status === 'failed'),
      isBlocked: input.outcomes.some(
        (outcome) => outcome.status === 'failed' && outcome.code === 'BLOCKED',
      ),
    }),
    ledger: undefined,
    kind: item.effect.kind,
    moment: 'after',
  })

  return offer.ok ? effectRecord(offer.ledger) : undefined
}

/**
 * Is there anything for this effect to act on?
 *
 * The **condition** says when an item may fire; this says whether the run
 * left anything for it to do. A forgiveness with no inconclusive check to
 * forgive forgives nothing, and a re-verification with no failed check to
 * prove again proves nothing — so in both cases the item **did not fire**,
 * and the report says so rather than claiming a benefit that never arrived.
 *
 * The extra lead needs nothing: it is about **where to look next**, and the
 * hunt is where it is used. A run that never got as far as being checked
 * still found nothing, so a lead still tells the player where to look.
 *
 * The condition language has no form for this — a form that says *"and there
 * is an inconclusive check"* would be a change to the item language itself
 * (D-073 §2), so the rule lives here, where the run's own checks are.
 */
function hasSomethingToActOn(
  kind: EffectKind,
  checks: readonly CheckResult[] | undefined,
): boolean {
  if (kind === 'extraLeads') return true
  if (checks === undefined) return false
  if (kind === 'forgiveOneInconclusive') {
    return checks.some((check) => check.verdict.verdict === 'inconclusive')
  }
  if (kind === 'freeReverify') {
    return checks.some((check) => check.verdict.verdict === 'fail')
  }
  return true
}

/**
 * The findings the run has — the failures that **could** be filed (D-045).
 *
 * A check that failed with nothing behind it established nothing, and an item
 * that counted it would be counting a failure nobody established.
 */
function findingsOf(checks: readonly CheckResult[] | undefined): number {
  if (checks === undefined) return 0
  return checks.filter(
    (check) =>
      check.verdict.verdict === 'fail' &&
      check.classification !== undefined &&
      isReportableFailure(check.classification),
  ).length
}

/** How many of the plan's checks passed. */
function passedOf(checks: readonly CheckResult[] | undefined): number {
  if (checks === undefined) return 0
  return checks.filter((check) => check.verdict.verdict === 'pass').length
}
