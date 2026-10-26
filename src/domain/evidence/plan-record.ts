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
import type { PlanCheck } from '@/domain/verification/checks'

/**
 * What the run wrote down about its plan.
 *
 * A run that leaves evidence has to say **what it was asked to do** and **who
 * said yes to it**. Without the plan a report cannot show its own working; and
 * without the confirmation a report cannot show that a person agreed to it
 * (D-035).
 *
 * So the record holds five things:
 *
 * - the **plan** — every step, with the risk it really carries and the reason
 *   it is there;
 * - the **target** — where the run was allowed to go, and which of its pages;
 * - the **checks** — what the plan expected to find, which is part of what the
 *   approval covers (D-041);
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
 * The **checks** are held to the same line, for the same reason. A check may
 * name a secret on purpose — *"the page must not contain the password I just
 * typed"* is one of the most valuable checks a security scan can make — so a
 * check's expected text is described by its length and a digest and never by
 * its words. The numbers and the URL are kept: the amount a check expects is
 * an amount, and a URL is a place.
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

/**
 * One check of the plan, as it is written down.
 *
 * The same shape for every kind of check, the way `LoggedAction` is: a log
 * that changes shape halfway through is a log that has to be read twice.
 */
export type LoggedPlanCheck = {
  /** Which kind of check it was. */
  kind: PlanCheck['kind']
  /** The steps the check is about. */
  steps: readonly number[]
  /**
   * The lines an amount is checked against, with their signs.
   *
   * Only for `amounts_match`: the other kinds are about one step.
   */
  terms?: readonly { step: number; sign: 1 | -1 }[]
  /** The amount expected, when the check expects an amount. */
  amount?: number
  /** How far the amount may differ and still be the same. */
  tolerance?: number
  /** The URL expected, when the check expects a URL. */
  url?: string
  /** The header named, when the check is about a header. A name, not a value. */
  header?: string
  /** The status expected, when the check is about a status. */
  status?: number
  /** The origin the redirect has to stay inside, when the check says so. */
  origin?: string
  /** The cookie named, when the check is about a cookie. A name, not a value. */
  cookie?: string
  /** The flag the cookie has to carry, when the check says so. */
  flag?: 'HttpOnly' | 'Secure'
  /** The `SameSite` the cookie has to carry, when the check says so. */
  sameSite?: 'Lax' | 'Strict' | 'None'
  /**
   * The text expected — **never the text itself**.
   *
   * A check may name a secret on purpose, so the words are replaced by a
   * length and a digest, exactly as a typed action's are.
   */
  text?: { length: number; fingerprint: string }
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
  /** What the plan expected to find. */
  checks: readonly LoggedPlanCheck[]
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
    checks: plan.checks.map((check) => summariseCheck(check, options.fingerprint)),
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

/**
 * Describe a check without naming any text it names.
 *
 * The steps and the kind are the shape of the check, and they are kept whole.
 * The expectation is kept as far as it can be: an amount is an amount and a
 * URL is a place, but a piece of text is described by its length and a digest,
 * because a check may name a secret on purpose.
 */
function summariseCheck(check: PlanCheck, fingerprint: Fingerprint): LoggedPlanCheck {
  switch (check.kind) {
    case 'amounts_match':
      return {
        kind: check.kind,
        steps: [...check.terms.map((term) => term.step), check.total],
        terms: check.terms.map((term) => ({ step: term.step, sign: term.sign })),
        tolerance: check.tolerance,
      }
    case 'text_is':
    case 'text_contains':
    case 'text_lacks':
    case 'source_lacks':
      return {
        kind: check.kind,
        steps: [check.step],
        text: { length: check.text.length, fingerprint: fingerprint(check.text) },
      }
    case 'amount_is':
      return {
        kind: check.kind,
        steps: [check.step],
        amount: check.amount,
        tolerance: check.tolerance,
      }
    case 'url_is':
      return { kind: check.kind, steps: [check.step], url: check.url }
    case 'element_present':
      return { kind: check.kind, steps: [check.step] }
    case 'header_present':
    case 'header_absent':
      return { kind: check.kind, steps: [check.step], header: check.header }
    case 'status_is':
      return { kind: check.kind, steps: [check.step], status: check.status }
    case 'location_within_origin':
      return { kind: check.kind, steps: [check.step], origin: check.origin }
    case 'cookie_secure_on_https':
      return { kind: check.kind, steps: [check.step] }
    case 'cookie_flagged':
      return { kind: check.kind, steps: [check.step], cookie: check.cookie, flag: check.flag }
    case 'cookie_samesite':
      return { kind: check.kind, steps: [check.step], cookie: check.cookie, sameSite: check.sameSite }
  }
}

/**
 * A plan that was refused before it could run.
 *
 * D-036 says a run writes its plan down *before* it runs, so that **even a
 * refused run leaves a record**. That promise is kept here too, with a
 * different shape: a plan that was refused because it was **not a plan** has
 * no steps to write down, so the record says that instead of pretending to be
 * a plan.
 *
 * The two shapes live in the same file (`plan.json`), so a reader has to
 * look at `refused` before it reads anything else. That is deliberate: the
 * refusal is the first thing a reader needs to know.
 */
export type RefusedPlanRecord = {
  /** Always `true`: this record is about a refusal. */
  refused: true
  /** Why the plan was refused, in words. */
  reason: string
  /** Which mission the plan was meant for, when it said so. */
  missionId?: string
  /** Where the plan came from (rule 8). */
  plannerMode: PlannerMode
}

/**
 * Describe a refused plan for the record.
 *
 * The reason is the whole record. Nothing else about the plan is written
 * down, because a plan that did not survive validation has no steps worth
 * writing — and the one thing that could have been in it (what the runner
 * would have typed) is exactly what must never be written down (D-036).
 */
export function buildRefusedPlanRecord(options: {
  reason: string
  missionId?: string
  plannerMode: PlannerMode
}): RefusedPlanRecord {
  return {
    refused: true,
    reason: options.reason,
    ...(options.missionId === undefined ? {} : { missionId: options.missionId }),
    plannerMode: options.plannerMode,
  }
}

/** The refused record, as text. */
export function formatRefusedPlanRecord(record: RefusedPlanRecord): string {
  return `${JSON.stringify(record, null, 2)}\n`
}

/** The record, as text. */
export function formatPlanRecord(record: PlanRecord): string {
  return `${JSON.stringify(record, null, 2)}\n`
}
