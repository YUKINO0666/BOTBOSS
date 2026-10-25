import type { ActionFailureCode } from '@/domain/actions/action-outcome'
import type { ResultClassification } from '@/domain/verification/result-classification'
import type { RunStatus } from './run-status'

/**
 * Why a run could not go on, and whose failure it is.
 *
 * The rule this module exists to enforce: **a failure of the machinery is
 * never a defect of the product.** A browser that fell over, a target that did
 * not answer, a guard that refused a URL — none of them is a bug in the thing
 * under test. A report that says otherwise is a fabricated bug, and the spec
 * forbids it (spec §9 rule 12, §6 stage 5: "A failed browser action is not
 * automatically a product bug").
 *
 * The distinction is not a nicety. A player who is told "the shop's checkout
 * is broken" will file a bug against the shop; a player who is told "the raid
 * could not be carried out because the connection never opened" will not. Only
 * one of those is true, and the runner cannot tell which unless something
 * decides it.
 *
 * Pure: it takes what the runner saw and answers two questions — what kind of
 * failure this was, and whose it is. No clock, no filesystem, no network.
 */

/** What kind of failure it was. */
export type FailureKind =
  /** The browser, the page or the context fell over. */
  | 'browser_crashed'
  /** The target did not answer: the connection was refused, the name did not resolve, it went quiet. */
  | 'target_unreachable'
  /** The action ran out of time after the target had answered. */
  | 'page_timeout'
  /** The element the action named was not on the page. */
  | 'element_not_found'
  /** The navigation guard refused the URL. */
  | 'navigation_refused'
  /** The action was not one of the permitted ones. */
  | 'unsupported_action'
  /** The action failed for a reason the runner does not recognise. */
  | 'unknown'

/**
 * Whose failure this is.
 *
 * The first one is the load-bearing distinction. The last one is the honest
 * one: when the runner cannot tell, it says so rather than guessing.
 */
export type FailureAttribution =
  /** The runner's own machinery, or the connection to the target. */
  | 'infrastructure'
  /** The target was reached, and it did not do what the action asked. */
  | 'target'
  /** The navigation guard refused the URL. */
  | 'guard'
  /** The action was not one of the permitted ones. */
  | 'runner'
  /** The runner could not tell. */
  | 'unknown'

/** What the runner concluded about a failure. */
export type FailureVerdict = {
  /** What kind of failure it was. */
  kind: FailureKind
  /** Whose failure it is. */
  attribution: FailureAttribution
  /**
   * Whether the run may go on.
   *
   * An infrastructure failure is fatal: the browser is gone or the target is
   * not answering, so every action after it would fail the same way — and each
   * of those failures would look like a defect of the product in the log. A
   * run that keeps going after the machinery broke is a run that invents
   * findings.
   */
  fatal: boolean
  /** The classification the failure carries. */
  classification: ResultClassification
  /** The run status this failure implies, when it is the one that ended the run. */
  status: RunStatus
  /** A sentence a report can quote. */
  detail: string
}

/** What each kind of failure is, in one table. */
const TABLE: Record<
  ActionFailureCode,
  { kind: FailureKind; attribution: FailureAttribution; classification: ResultClassification; status: RunStatus; detail: string }
> = {
  BROWSER_CRASHED: {
    kind: 'browser_crashed',
    attribution: 'infrastructure',
    classification: 'infrastructure_failure',
    status: 'infra_failure',
    detail: 'the browser fell over before the action could finish',
  },
  TARGET_UNREACHABLE: {
    kind: 'target_unreachable',
    attribution: 'infrastructure',
    classification: 'infrastructure_failure',
    status: 'infra_failure',
    detail: 'the target did not answer',
  },
  TIMED_OUT: {
    kind: 'page_timeout',
    attribution: 'target',
    classification: 'suspected_defect',
    status: 'inconclusive',
    detail: 'the action ran out of time after the target had answered',
  },
  NOT_FOUND: {
    kind: 'element_not_found',
    attribution: 'target',
    classification: 'suspected_defect',
    status: 'inconclusive',
    detail: 'the page did not have the element the action named',
  },
  BLOCKED: {
    kind: 'navigation_refused',
    attribution: 'guard',
    classification: 'blocked',
    status: 'blocked',
    detail: 'the navigation guard refused the URL',
  },
  UNSUPPORTED_ACTION: {
    kind: 'unsupported_action',
    attribution: 'runner',
    classification: 'blocked',
    status: 'blocked',
    detail: 'the action was not one of the permitted ones',
  },
  FAILED: {
    kind: 'unknown',
    attribution: 'unknown',
    classification: 'inconclusive',
    status: 'inconclusive',
    detail: 'the action failed for a reason the runner does not recognise',
  },
}

/**
 * Judge a failure.
 *
 * The code says what happened; the verdict says whose failure it is. The
 * reason is quoted alongside, because a report that names a kind of failure
 * without the runner's own words is a report the reader cannot check.
 */
export function judgeFailure(input: { code: ActionFailureCode; reason?: string }): FailureVerdict {
  const row = TABLE[input.code]
  const reason = input.reason

  return {
    kind: row.kind,
    attribution: row.attribution,
    fatal: row.attribution === 'infrastructure',
    classification: row.classification,
    status: row.status,
    detail: reason === undefined || reason === '' ? row.detail : `${row.detail}: ${reason}`,
  }
}

/**
 * True when the failure is one of the machinery's, and the run cannot go on.
 *
 * The one question the plan runner asks before it performs another action.
 */
export function isFatalFailure(input: { code: ActionFailureCode; reason?: string }): boolean {
  return judgeFailure(input).fatal
}
