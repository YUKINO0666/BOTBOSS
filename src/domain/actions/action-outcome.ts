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
  /**
   * The target did not answer at all.
   *
   * The connection was refused, the name did not resolve, or the target went
   * quiet before it said anything. Nothing was tested, because the thing under
   * test was never reached — so this is never a defect of the product.
   */
  | 'TARGET_UNREACHABLE'
  /**
   * The browser, the page or the context fell over.
   *
   * The run's machinery broke, not the thing under test.
   */
  | 'BROWSER_CRASHED'
  /** The navigation guard refused the URL. The run did not go there. */
  | 'BLOCKED'
  /** The action was not one of the permitted ones. */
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
  | {
      type: 'screenshot'
      label: string
      /** Where it was saved, when it was. */
      savedAs?: string
      /**
       * Why it was not saved, when it was not.
       *
       * A screenshot the store refused — because the quota was full, or
       * because the label was not a name it could use — is evidence that does
       * not exist, and the run has to say so rather than leave the report
       * pointing at a file that was never written.
       */
      saveRefused?: string
    }
  | { type: 'wait_for'; selector?: string; waitedMs?: number }
  | { type: 'read_console'; messages: readonly { type: string; text: string }[] }
  | {
      type: 'read_response'
      /** Which response was read. */
      of: 'last' | 'navigation'
      /** The URL the response was for. */
      url: string
      /** The status code. */
      status: number
      /** The status line's text. */
      statusText: string
      /**
       * The headers, with the credential-bearing ones redacted.
       *
       * A `Set-Cookie` keeps its name and its attributes and loses its value
       * (see `response-evidence.ts`).
       */
      headers: Readonly<Record<string, string>>
    }
  | {
      type: 'read_source'
      /** The document's length, in characters — before any truncation. */
      length: number
      /** Whether what was returned was cut short. */
      truncated: boolean
      /** The text that was returned: the whole document, or the excerpts. */
      text: string
      /** When a needle was asked for: whether the document contained it. */
      found?: boolean
    }
  | {
      type: 'read_cookies'
      cookies: readonly {
        name: string
        domain: string
        path: string
        /** Whether script can read the cookie. */
        httpOnly: boolean
        /** Whether the cookie is only sent over HTTPS. */
        secure: boolean
        sameSite?: string
        /** When it expires; `-1` for a session cookie. */
        expires: number
        /**
         * A digest of the value — enough to tell two cookies apart, not
         * enough to use one.
         */
        valueFingerprint: string
      }[]
    }

/** The outcome of executing one action. */
export type ActionOutcome =
  | { status: 'ok'; result: ActionResult }
  | {
      status: 'failed'
      /**
       * Which action failed, so the log can name it.
       *
       * Absent only when the thing that failed was not a permitted action — an
       * action that never parsed has no type to name.
       */
      actionType?: ActionType
      code: ActionFailureCode
      /** What happened, in words a report can quote. */
      reason: string
      /**
       * The redirect chain the run saw, when it saw one.
       *
       * The last entry is where the browser was going. A chain that was
       * **refused** is the evidence of an open redirect: the target tried to
       * send the browser somewhere the guard would not let it go, and the run
       * never followed it (D-029, D-033). Without this, a security check
       * could only judge the redirects that were allowed — and the interesting
       * one is the one that was refused.
       *
       * A chain of one URL is a request the guard refused outright, not a
       * redirect: the page asked for a place, and the run did not go.
       */
      chain?: readonly string[]
    }

/** True when the action did what it was asked to do. */
export function isOk(outcome: ActionOutcome): outcome is { status: 'ok'; result: ActionResult } {
  return outcome.status === 'ok'
}

/**
 * What happened to a screenshot the runner took.
 *
 * Two answers, not one: the screenshot was written somewhere, or it was not
 * and there is a reason. A sink that answered "it was fine" for a file it
 * never wrote would let the report claim evidence that does not exist
 * (spec §9 rule 7).
 */
export type ScreenshotSaveResult =
  | {
      /** The screenshot was written. */
      saved: true
      /** Where it is. */
      path: string
    }
  | {
      /** The screenshot was not written. */
      saved: false
      /** Why not, in words a report can quote. */
      reason: string
    }
