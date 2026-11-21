import type { Action } from '@/domain/actions/action-schema'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { PlanCheck } from '@/domain/verification/checks'

/**
 * The plan, and what it is allowed to do.
 *
 * A plan is not a list of actions. It is a list of actions **with what each
 * one may do to the target**, and the difference is the whole point of D-035:
 *
 * > The default plan is read-only. Anything that changes state must be named
 * > in the plan the user confirmed, and must be justified by the objective.
 *
 * So the plan carries a **risk class** per step, and the runner refuses any
 * plan that understates one. That refusal is the enforcement: a plan cannot
 * quietly call a click read-only, because a click may submit a form, sign in,
 * add to a basket or log out.
 *
 * The plan also carries the **confirmation**. The confirmation is a fact —
 * *who* approved it and *when* — bound to the exact plan that was shown, by a
 * digest. Change one step, one reason or one target after the approval, and
 * the digest no longer matches and the plan does not run. A confirmation is of
 * a plan, not of an intention.
 *
 * Pure: it takes a fingerprint function rather than reaching for crypto, so
 * the domain stays free of `node:crypto` and of I/O.
 */

/**
 * How much a step may do to the target.
 *
 * - `read` — it looks and it does not change anything.
 * - `write` — it may change the target's state (signing in, adding to a
 *   basket, submitting a form).
 * - `destructive` — it may remove data, spend money, or do something outside
 *   the target's own bounds. Nothing destructive happens without an explicit
 *   authorisation on the plan.
 */
export type RiskClass = 'read' | 'write' | 'destructive'

/**
 * Where a plan came from.
 *
 * Rule 8: **label simulated results.** A plan written down in the source is
 * `scripted`; a plan a model produced is `llm`. Every run says which, in the
 * evidence and in the report, because a reader who is told "a model found this"
 * and a reader who is told "this was scripted" draw different conclusions
 * from the same finding.
 *
 * **And a plan the player asked for** — the click in the shop becomes a plan
 * (D-152, GAME.md §7.7) — is `player`. Its *shape* is written down in the
 * source, but **what it looks at** is the player's own choice, and a reader
 * told *"this was scripted"* would think the arena chose to click that. A
 * label that can lie is worse than no label (rule 8), so the third mode says
 * the truth.
 */
export type PlannerMode = 'llm' | 'scripted' | 'player'

/** The risk classes, least to most. */
export const RISK_CLASSES: readonly RiskClass[] = ['read', 'write', 'destructive']

/**
 * A digest function — a short, non-reversible digest of a value.
 *
 * The caller supplies it (the runner uses SHA-256, truncated to 16 hex
 * characters) so that this module needs no crypto and no I/O.
 */
export type Fingerprint = (value: string) => string

/** One step of a plan. */
export type PlanStep = {
  /** What the step does. */
  action: Action
  /**
   * The risk the step carries.
   *
   * It may not be lower than the action's own floor: a `click` may change the
   * target's state whatever the plan says, so a `click` declared `read` is
   * refused rather than believed.
   */
  risk: RiskClass
  /**
   * Why the step is there.
   *
   * Required for anything above `read`: the justification is what the user
   * reads before approving, and what a report quotes afterwards.
   */
  why?: string
}

/** The plan for one run of one mission. */
export type TestPlan = {
  /** Which mission the plan is for. */
  missionId: string
  /** The target the plan may go to. Part of what is confirmed. */
  target: TargetDeclaration
  /** The steps, in order. */
  steps: readonly PlanStep[]
  /**
   * What the plan expects to find.
   *
   * A plan that says what it will do but not what it expects is only half a
   * plan: the steps say where the run goes, the checks say what the run is
   * for. The checks are **required**, so a plan cannot quietly arrive with
   * nothing to verify — and a plan with nothing to verify would come back as
   * `inconclusive`, which is the honest answer and not a pass.
   *
   * The checks are part of what the confirmation covers (see `planDigest`):
   * the person who approved the plan approved the expectations too, and a
   * plan whose checks changed after the approval does not run.
   */
  checks: readonly PlanCheck[]
  /**
   * Whether the plan may do anything destructive.
   *
   * A separate switch on purpose. "This plan clicks a button" and "this plan
   * is allowed to delete an account" are different permissions, and a plan
   * that asks for the second one should have to say so in its own field
   * rather than in a reason somebody wrote.
   */
  authorisesDestructive?: boolean
  /**
   * The item this run carries (M9-T14, D-073 §3, D-100).
   *
   * **One** item — the plan's own shape says so, rather than a check
   * somewhere that a plan could get past. And it is the item's **id**, so
   * the browser names the item and the server looks it up (D-044); a plan
   * never carries an item of its own making.
   *
   * It is **inside the digest** (see `planDigest`): a person who approved a
   * run with an item approved *that* run with *that* item, so a plan whose
   * item changed after the approval is a different plan and does not run.
   */
  itemId?: string
}

/**
 * The fact that a plan was approved.
 *
 * `by` is a name — a person, or the project for a mission whose plan the
 * project wrote. It is never a credential and never a secret.
 */
export type PlanConfirmation = {
  /** Who approved the plan. */
  by: string
  /** When, in milliseconds since the epoch. */
  at: number
  /** The digest of the plan that was shown. */
  digest: string
}

/** A plan and the approval that says it may run. */
export type ConfirmedPlan = {
  /** The plan. */
  plan: TestPlan
  /** The approval. */
  confirmation: PlanConfirmation
}

/**
 * What a run is asked to do.
 *
 * The confirmation is **optional** here on purpose. The gate has to be able
 * to say *"there is no confirmation"*, so the type that reaches the gate must
 * be able to be missing one — a type that required the confirmation would
 * make the check impossible to write.
 */
export type PlanRequest = {
  /** The plan. */
  plan: TestPlan
  /** The approval, when there is one. */
  confirmation?: PlanConfirmation
}

/**
 * The least risk an action can carry.
 *
 * `click` is the only action that may change the target's state by itself:
 * it can submit a form, sign in, add to a basket, log out. Everything else
 * either looks (`read_*`, `screenshot`, `wait_for`) or changes the *page*
 * without changing the *target* (`fill` and `select` put a value in a field;
 * what lands on the server is a `click`'s doing, and that click is named).
 *
 * `navigate` is a GET. It reads.
 */
export function riskFloor(action: Action): RiskClass {
  return action.type === 'click' ? 'write' : 'read'
}

/**
 * The risk a step really carries.
 *
 * The higher of what the step declares and what the action cannot avoid. The
 * floor is what makes the default read-only honest: a plan may raise a step's
 * risk, and it may not lower one.
 */
export function effectiveRisk(step: PlanStep): RiskClass {
  const floor = riskFloor(step.action)
  return RISK_CLASSES.indexOf(step.risk) >= RISK_CLASSES.indexOf(floor) ? step.risk : floor
}

/** How many steps of each risk a plan has. */
export type RiskSummary = {
  /** Steps that only look. */
  read: number
  /** Steps that may change the target's state. */
  write: number
  /** Steps that may remove or spend. */
  destructive: number
}

/**
 * Count the plan's steps by the risk they really carry.
 *
 * It takes the steps and nothing else, so a *suggestion* — which is a list of
 * steps before it is a plan — can be counted the same way (M3-T4).
 */
export function summariseRisk(plan: Pick<TestPlan, 'steps'>): RiskSummary {
  const summary: RiskSummary = { read: 0, write: 0, destructive: 0 }
  for (const step of plan.steps) {
    const risk = effectiveRisk(step)
    if (risk === 'destructive') summary.destructive += 1
    else if (risk === 'write') summary.write += 1
    else summary.read += 1
  }
  return summary
}

/**
 * Is the plan read-only?
 *
 * A plan is read-only when nothing in it can change the target's state. This
 * is the *default*: a plan that does not ask to change anything does not
 * change anything.
 */
export function isReadOnly(plan: TestPlan): boolean {
  return summariseRisk(plan).write === 0 && summariseRisk(plan).destructive === 0
}

/** The indices of the steps that may change the target's state. */
export function stateChangingSteps(plan: TestPlan): readonly number[] {
  const indices: number[] = []
  plan.steps.forEach((step, index) => {
    if (effectiveRisk(step) !== 'read') indices.push(index)
  })
  return indices
}

/**
 * The index of the step that **reads** the given selector.
 *
 * **Found, not counted.** A check that names a step by number is a check that
 * silently points at the wrong line the moment a step is added above it — and
 * a check pointing at the wrong line is worse than no check, because it fails
 * for a reason that has nothing to do with the product. So a check names the
 * **selector** its step reads, and the step is looked up.
 *
 * `occurrence` says **which** read of a selector is meant. A plan that reads
 * the same thing twice — the header before and after a sign-in — has to say
 * which of the two a check is about, and counting from the start is the only
 * way to say it without pinning a number that a later step would move.
 *
 * **`undefined` when there is no such read**, and not an exception: the
 * mission's plans treat a missing read as a bug in the plan and throw, while
 * the level's plans treat it as a refusal and say so in words. Both are the
 * same lookup, and the lookup is here so there is only one of it.
 */
export function findReadStep(
  steps: readonly PlanStep[],
  selector: string,
  occurrence = 0,
): number | undefined {
  const indices = steps
    .map((step, index) => ({ step, index }))
    .filter((candidate) => candidate.step.action.type === 'read_text' && candidate.step.action.selector === selector)
    .map((candidate) => candidate.index)

  return indices[occurrence]
}

/**
 * The digest of a plan — what a confirmation is bound to.
 *
 * It covers everything the person approving the plan was shown: the mission,
 * the target, each step's action, its real risk and its reason, **every
 * check the plan expects to make**, and **the item the run carries**. Change
 * any of them and the approval no longer covers the plan.
 *
 * The checks are in the digest because they are part of what was approved: a
 * person who approved "walk the shop and check that the total is the sum of
 * the lines" did not approve a plan that checks something else. Without them
 * in the digest, a check could be swapped between the confirmation and the
 * run, and the run would be doing something nobody said yes to.
 *
 * The **item** is in the digest for the same reason (D-073 §3): an item is
 * what the run carries, so approving the run without the item — or with
 * another one — is approving a different run.
 */
export function planDigest(plan: TestPlan, fingerprint: Fingerprint): string {
  const steps = plan.steps
    .map(
      (step, index) =>
        `${index}|${effectiveRisk(step)}|${step.why ?? ''}|${JSON.stringify(step.action)}`,
    )
    .join('\n')

  const checks = plan.checks.map((check) => JSON.stringify(check)).join('\n')

  const target = `${plan.target.origin}|${plan.target.addresses.join(',')}|${JSON.stringify(plan.target.paths)}`

  return fingerprint(
    `${plan.missionId}\n${target}\n${steps}\n${checks}\n${plan.authorisesDestructive === true}\n${plan.itemId ?? ''}`,
  )
}

/** A plan and the approval that says it may run, made in one step. */
export function confirmPlan(
  plan: TestPlan,
  by: string,
  at: number,
  fingerprint: Fingerprint,
): ConfirmedPlan {
  return {
    plan,
    confirmation: { by, at, digest: planDigest(plan, fingerprint) },
  }
}
