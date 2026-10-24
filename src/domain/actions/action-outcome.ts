import type { ActionType } from './action-schema'

/**
 * What happened when an action ran.
 *
 * A runner that returns "it worked" or "it didn't" cannot write a report. The
 * difference between *the selector matched nothing*, *the action ran out of
 * time*, *the navigation guard refused it* and *the browser itself fell over*
 * is the difference between a finding and an excuse, so the outcome keeps
 * them apart.
 *
 * Deliberately framework-free: no Playwright, no I/O. The runner produces
 * these; the report and the UI read them.
 */

/** Why an action did not do what it was asked to do. */
export type ActionFailureCode =
  /** The selector matched nothing — the page did not have it. */
  | 'NOT_FOUND'
  /** The action did not finish within its own timeout. */
  | 'TIMED_OUT'
  /** The navigation guard refused the URL. The run did not go there. */
  | 'BLOCKED'
  /** The action was not one of the eight permitted ones. */
  | 'UNSUPPORTED_ACTION'
  /** The browser refused, or the action failed for some other reason. */
  | 'FAILED'

/** What an action produced. */
export type ActionResult =
  | {
      type: 'navigate'
      /** The URL that was asked for. */
      url: string
      /** The URL the browser ended up at. */
      finalUrl: string
      /** Every URL in the redirect chain, in order. */
      hops: readonly string[]
    }
  | { type: 'click'; selector: string }
  | { type: 'fill'; selector: string; text: string }
  | { type: 'select'; selector: string; value: string }
  | { type: 'read_text'; selector: string; text: string }
  | { type: 'screenshot'; label: string; /** Where it was saved, when it was. */ savedAs?: string }
  | { type: 'wait_for'; selector?: string; waitedMs?: number }
  | { type: 'read_console'; messages: readonly { type: string; text: string }[] }

/** The outcome of executing one action. */
export type ActionOutcome =
  | { status: 'ok'; result: ActionResult }
  | {
      status: 'failed'
      /**
       * Which action failed, so the log can name it.
       *
       * Absent only when the thing that failed was not one of the eight — an
       * action that never parsed has no type to name.
       */
      actionType?: ActionType
      code: ActionFailureCode
      /** What happened, in words a report can quote. */
      reason: string
    }

/** True when the action did what it was asked to do. */
export function isOk(outcome: ActionOutcome): outcome is { status: 'ok'; result: ActionResult } {
  return outcome.status === 'ok'
}
