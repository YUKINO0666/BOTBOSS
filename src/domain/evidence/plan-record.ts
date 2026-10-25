import { summariseAction, type Fingerprint, type LoggedAction } from '@/domain/evidence/action-log'
import {
  effectiveRisk,
  summariseRisk,
  type PlanConfirmation,
  type PlannerMode,
  type RiskClass,
  type RiskSummary,
  type TestPlan,
} from '@/domain/plans/plan'

/**
 * What the run wrote down about its plan.
 *
 * A run that leaves evidence has to say **what it was asked to do** and **who
 * said yes to it**. Without the plan a report cannot show its own working; and
 * without the confirmation a report cannot show that a person agreed to it
 * (D-035).
 *
 * So the record holds four things:
 *
 * - the **plan** — every step, with the risk it really carries and the reason
 *   it is there;
 * - the **target** — where the run was allowed to go, and which of its pages;
 * - the **confirmation** — who approved it, when, and the digest it is bound
 *   to;
 * - the **risk summary** — how many steps only look, how many may change the
 *   target, and how many may destroy something.
 *
 * The one rule it inherits from the action log (D-036): **what the runner typed
 * is never written down.** A `fill` carries the text a plan typed into a
 * field, and the thing a plan types into a login form is a password. So the
 * step's action is described by `summariseAction`, which replaces the text
 * with its length and a digest — enough to tell two runs apart, not enough to
 * log in with.
 *
 * Pure: the caller supplies the digest function, so this module needs no
 * crypto and no I/O.
 */

/** One step of the plan, as it is written down. */
export type LoggedPlanStep = {
  /** What the step does, without the text it typed. */
  action: LoggedAction
  /** The risk the step really carries — never lower than its action allows. */
  risk: RiskClass
  /** Why the step is there, when it says so. */
  why?: string
}

/** The plan, as it is written down. */
export type PlanRecord = {
  /** Which mission the plan was for. */
  missionId: string
  /** Where the run was allowed to go. */
  target: {
    origin: string
    addresses: readonly string[]
    paths: readonly string[]
  }
  /** The steps, in order. */
  steps: readonly LoggedPlanStep[]
  /** How many steps of each risk the plan has. */
  risk: RiskSummary
  /** Whether the plan may change the target at all. */
  readOnly: boolean
  /** Who approved the plan, when, and the digest the approval is bound to. */
  confirmation?: {
    by: string
    at: number
    digest: string
  }
  /** Whether the plan came from a model or from the source (rule 8). */
  plannerMode: PlannerMode
}

/**
 * Describe a plan for the record.
 *
 * The confirmation is optional here for the same reason it is optional in the
 * gate: the record has to be able to say "nobody confirmed this", because a
 * run that was blocked for exactly that reason still writes a record.
 */
export function buildPlanRecord(
  plan: TestPlan,
  options: {
    confirmation?: PlanConfirmation
    fingerprint: Fingerprint
    plannerMode: PlannerMode
  },
): PlanRecord {
  const steps: LoggedPlanStep[] = plan.steps.map((step) => ({
    action: summariseAction(step.action, options.fingerprint),
    risk: effectiveRisk(step),
    ...(step.why === undefined ? {} : { why: step.why }),
  }))

  const risk = summariseRisk(plan)

  return {
    missionId: plan.missionId,
    target: {
      origin: plan.target.origin,
      addresses: [...plan.target.addresses],
      paths: [...(plan.target.paths.allowed ?? [])],
    },
    steps,
    risk,
    readOnly: risk.write === 0 && risk.destructive === 0,
    ...(options.confirmation === undefined
      ? {}
      : {
          confirmation: {
            by: options.confirmation.by,
            at: options.confirmation.at,
            digest: options.confirmation.digest,
          },
        }),
    plannerMode: options.plannerMode,
  }
}

/** The record, as text. */
export function formatPlanRecord(record: PlanRecord): string {
  return `${JSON.stringify(record, null, 2)}\n`
}
