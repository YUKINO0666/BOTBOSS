import type { Action } from './action-schema'

/**
 * How long an action may take before the runner gives up on it.
 *
 * One timeout for the whole run would be the wrong shape: a `navigate` that
 * loads a page and a `read_console` that reads a buffer are not the same
 * amount of work, and a budget that cannot tell them apart either wastes
 * time or gives up too early.
 *
 * The timeouts live in the domain layer because they are a policy, not an
 * implementation detail of Playwright — the same numbers have to appear in the
 * report, and a test has to be able to assert them without a browser.
 */

/** The default timeout for each action type, in milliseconds. */
export const ACTION_TIMEOUTS: Readonly<Record<Action['type'], number>> = {
  /** Loading a page, over a real network, to a real server. */
  navigate: 20_000,
  click: 10_000,
  fill: 10_000,
  select: 10_000,
  read_text: 10_000,
  screenshot: 10_000,
  /** A wait that names its own duration overrides this. */
  wait_for: 10_000,
  /** Reading a buffer of messages is not work that waits. */
  read_console: 5_000,
  /**
   * Reading a response's headers can cost a round trip to the browser, but it
   * is not the same work as loading a page.
   */
  read_response: 5_000,
  /** Reading a whole document out of a live page is work that waits. */
  read_source: 10_000,
  /** The cookie jar is already in the browser. */
  read_cookies: 5_000,
}

/**
 * The timeout for one action.
 *
 * A `wait_for` that says how long to wait says so itself; the runner does not
 * second-guess it. Everything else gets its type's default.
 */
export function timeoutForAction(action: Action): number {
  if (action.type === 'wait_for' && action.timeoutMs !== undefined) {
    return action.timeoutMs
  }
  return ACTION_TIMEOUTS[action.type]
}

/**
 * Apply a cap to an action's own timeout.
 *
 * The cap can only ever *tighten* the timeout. A cap that raised it would let
 * a caller undo the action's own limit, which is the opposite of what a cap
 * is for — the cap exists so that the run's remaining time reaches inside an
 * action that has already started (D-034).
 *
 * A cap of zero or less means "no time at all". One millisecond is used rather
 * than zero, because Playwright reports a timeout for a real wait and rejects
 * a nonsense argument for no wait at all.
 */
export function capTimeout(timeoutMs: number, capMs: number | undefined): number {
  if (capMs === undefined) return timeoutMs
  if (capMs <= 0) return 1
  return Math.min(timeoutMs, capMs)
}
