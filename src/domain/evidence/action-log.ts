import type { Action, ActionType } from '@/domain/actions/action-schema'
import type { ActionFailureCode, ActionOutcome } from '@/domain/actions/action-outcome'
import type { RoomCopy } from '@/domain/arena/room-copy'
import { judgeFailure, type FailureAttribution } from '@/domain/runs/failure'

/**
 * What the action log says.
 *
 * The log is the evidence a report is built on: what the plan did, in what
 * order, and what came back. It has to be **complete enough to argue from**
 * and **safe enough to keep**, and those two pull against each other.
 *
 * The line that resolves the pull is the PM's (D-036):
 *
 * > **What the runner typed is never written down.** What the target said is.
 *
 * A `fill` carries whatever the plan chose to type into a field — and the
 * thing a plan types into a login form is a password. Writing that to a file
 * on disk would put a credential in a log (spec §9 rule 6). So the text is
 * replaced by a **digest** and a length: enough to prove that two runs typed
 * the same thing, not enough to use it.
 *
 * The other side of the line: the target's own words — the text on the page,
 * the source it sent, the headers it answered with, the console it printed —
 * are the evidence, and they are kept. They are cut to a limit rather than
 * dropped, and a cut text says so, because a log that quietly dropped half a
 * document would be worse than one that never wrote it.
 *
 * The **needle** a `read_source` looks for is the plan's own words, and it is
 * held to the same line for the same reason: a security scan looks for a
 * leaked credential by its own value, so the needle may *be* the credential.
 * The log keeps its length and a digest, and the outcome still says whether
 * the needle was found.
 *
 * Pure: the caller supplies the digest function, so this module needs no
 * crypto and no I/O.
 */

/**
 * A digest function — a short, non-reversible digest of a value.
 *
 * The caller supplies it (the runner uses SHA-256, truncated to 16 hex
 * characters) so that the domain stays free of `node:crypto`.
 */
export type Fingerprint = (value: string) => string

/** The most characters of the target's own text the log keeps. */
export const MAX_LOGGED_TEXT = 2_000

/** The most characters of a failure message the log keeps. */
export const MAX_LOGGED_REASON = 500

/** The most characters of a URL the log keeps. */
export const MAX_LOGGED_URL = 2_000

/**
 * A piece of the target's own text, cut to a limit.
 *
 * `excerpt` is what a reader sees; `length` and `fingerprint` are what prove
 * that the excerpt is the whole thing and not a fragment of something longer.
 */
export type LoggedText = {
  /** The text, cut to the limit. */
  excerpt: string
  /** How long the whole text was. */
  length: number
  /** A digest of the whole text. */
  fingerprint: string
  /** Whether the excerpt is shorter than the text. */
  truncated: boolean
}

/** Cut a piece of the target's own text to the limit, and describe it. */
export function boundText(
  text: string,
  fingerprint: Fingerprint,
  limit: number = MAX_LOGGED_TEXT,
): LoggedText {
  const capped = Math.max(0, limit)
  return {
    excerpt: text.slice(0, capped),
    length: text.length,
    fingerprint: fingerprint(text),
    truncated: text.length > capped,
  }
}

/**
 * What was done, without the text that was typed.
 *
 * One shape for every action type, because a log that changes shape halfway
 * through is a log that has to be read twice.
 */
export type LoggedAction = {
  /** Which action it was. `unknown` when the plan's action was not permitted. */
  type: ActionType | 'unknown'
  /** The type that was attempted, when the action never parsed. */
  attemptedType?: string
  /** The selector, when the action acted on one. */
  selector?: string
  /** The URL, when the action went to one. */
  url?: string
  /** The label, when the action named itself. */
  label?: string
  /** The chosen option, for a `select`. */
  value?: string
  /**
   * What was typed — **never the text itself**.
   *
   * A length and a digest: enough to tell two runs apart, not enough to log
   * in.
   */
  typed?: { length: number; fingerprint: string }
  /** The needle, for a `read_source` — never the text itself. */
  contains?: { length: number; fingerprint: string }
  /** The level, for a `read_console`. */
  level?: string
  /** Which response, for a `read_response`. */
  of?: 'last' | 'navigation'
  /** The domain filter, for a `read_cookies`. */
  domain?: string
}

/** What came back. One shape per action type. */
export type LoggedResult =
  | { type: 'navigate'; finalUrl: string; hops: readonly string[] }
  | { type: 'click'; selector: string }
  | { type: 'fill'; selector: string }
  | { type: 'select'; selector: string; value: string }
  | { type: 'read_text'; selector: string; text: LoggedText }
  | { type: 'screenshot'; label: string; savedAs?: string; saveRefused?: string }
  | { type: 'wait_for'; selector?: string; waitedMs?: number }
  | { type: 'read_console'; count: number }
  | {
      type: 'read_response'
      of: 'last' | 'navigation'
      url: string
      status: number
      statusText: string
      headers: Readonly<Record<string, string>>
    }
  | {
      type: 'read_source'
      length: number
      truncated: boolean
      found?: boolean
      text: LoggedText
    }
  | {
      type: 'read_cookies'
      cookies: readonly {
        name: string
        domain: string
        path: string
        httpOnly: boolean
        secure: boolean
        sameSite?: string
        expires: number
        valueFingerprint: string
      }[]
    }

/** What came back, in words a report can quote. */
export type LoggedOutcome =
  | { status: 'ok'; result: LoggedResult }
  | {
      status: 'failed'
      /** Which action failed. Absent when the action never parsed. */
      type?: ActionType
      code: ActionFailureCode
      /**
       * Whose failure it was.
       *
       * Written into the log because the log is what a report quotes, and a
       * report that lists a failure without saying whose it was invites the
       * reader to assume it was the product's (D-037).
       */
      attribution: FailureAttribution
      reason: string
    }

/** One line of the action log. */
export type ActionLogEntry = {
  /** When it happened, in milliseconds since the epoch. */
  at: number
  /** What was done. */
  action: LoggedAction
  /** What came back. */
  outcome: LoggedOutcome
}

/**
 * Describe an action without the text it typed.
 *
 * The `switch` is exhaustive on purpose: a new action type that nobody
 * thought about must fail the build, not slip into the log as an empty
 * record. The `never` in the default branch is what makes that true.
 */
export function summariseAction(action: Action, fingerprint: Fingerprint): LoggedAction {
  switch (action.type) {
    case 'navigate':
      return {
        type: 'navigate',
        url: action.url.slice(0, MAX_LOGGED_URL),
      }
    case 'click':
      return { type: 'click', selector: action.selector }
    case 'fill':
      return {
        type: 'fill',
        selector: action.selector,
        typed: { length: action.text.length, fingerprint: fingerprint(action.text) },
      }
    case 'select':
      return { type: 'select', selector: action.selector, value: action.value.slice(0, 200) }
    case 'read_text':
      return { type: 'read_text', selector: action.selector }
    case 'screenshot':
      return { type: 'screenshot', ...(action.label === undefined ? {} : { label: action.label }) }
    case 'wait_for':
      return {
        type: 'wait_for',
        ...(action.selector === undefined ? {} : { selector: action.selector }),
      }
    case 'read_console':
      return { type: 'read_console', ...(action.level === undefined ? {} : { level: action.level }) }
    case 'read_response':
      return { type: 'read_response', ...(action.of === undefined ? {} : { of: action.of }) }
    case 'read_source':
      return {
        type: 'read_source',
        // The needle is the **plan's own words**, and it is held to the same
        // line as the text a plan types: a scan that looks for a leaked
        // credential looks for the credential itself, so the needle may be
        // the credential. What the log keeps is its length and a digest —
        // and the outcome still says whether the needle was found.
        ...(action.contains === undefined
          ? {}
          : {
              contains: {
                length: action.contains.length,
                fingerprint: fingerprint(action.contains),
              },
            }),
      }
    case 'read_cookies':
      return {
        type: 'read_cookies',
        ...(action.domain === undefined ? {} : { domain: action.domain }),
      }
    default: {
      const impossible: never = action
      throw new Error(`the action log does not know the action type ${JSON.stringify(impossible)}`)
    }
  }
}

/**
 * Describe an action that was never permitted.
 *
 * The executor refuses an action it does not recognise and says so in the
 * outcome. The log still has a line for it — a plan that asked for something
 * outside the permitted set is worth seeing in the record — but there is no
 * permitted shape to describe it with, so the line says "unknown" and names
 * what was attempted.
 */
export function summariseUnparsedAction(attemptedType?: string): LoggedAction {
  return {
    type: 'unknown',
    ...(attemptedType === undefined ? {} : { attemptedType }),
  }
}

/**
 * What an action was, in a sentence a report can quote.
 *
 * The sentence is built from the **logged** action — the shape that holds no
 * typed text — so a report can never print a password by describing a step.
 * A `fill` says how many characters went in and nothing else, because that is
 * all the log kept (D-036).
 *
 * ## It speaks **both** languages ✅ ✅
 *
 * **The sentence is the room's own** ✅ ✅ — the room draws **one** language
 * at a time ✅ ✅ (D-159 ✅ ✅) ⇒ so a sentence with only English ✅ ✅ ⚠️ ✅
 * would be one a Thai reader met in English ✅ ✅ ⚠️ ✅.
 *
 * **And the selector and the address stay as they are** ✅ ✅ — they are the
 * **target's** own words ✅ ✅ ✅ ✅ ⇒ so the two halves name the same thing
 * ✅ ✅ ✅ ✅ and the Thai never **translates** a path ✅ ✅ ⚠️ ✅.
 */
export function describeLoggedAction(action: LoggedAction): RoomCopy {
  switch (action.type) {
    case 'navigate':
      return {
        en: `navigate to ${action.url}`,
        th: `ไปที่ ${action.url}`,
      }
    case 'click':
      return { en: `click ${action.selector}`, th: `คลิก ${action.selector}` }
    case 'fill':
      return {
        en: `fill ${action.selector} with ${action.typed?.length ?? 0} characters (not shown)`,
        th: `กรอก ${action.selector} ด้วย ${action.typed?.length ?? 0} ตัวอักษร (ไม่แสดง)`,
      }
    case 'select':
      return {
        en: `choose "${action.value}" in ${action.selector}`,
        th: `เลือก "${action.value}" ใน ${action.selector}`,
      }
    case 'read_text':
      return {
        en: `read the text of ${action.selector}`,
        th: `อ่านข้อความของ ${action.selector}`,
      }
    case 'screenshot':
      return action.label === undefined
        ? { en: 'take a screenshot', th: 'ถ่ายภาพหน้าจอ' }
        : {
            en: `take a screenshot named "${action.label}"`,
            th: `ถ่ายภาพหน้าจอชื่อ "${action.label}"`,
          }
    case 'wait_for':
      return action.selector === undefined
        ? { en: 'wait', th: 'รอ' }
        : { en: `wait for ${action.selector}`, th: `รอ ${action.selector}` }
    case 'read_console':
      return action.level === undefined
        ? { en: 'read the console', th: 'อ่านคอนโซล' }
        : {
            en: `read the ${action.level} console messages`,
            th: `อ่านข้อความคอนโซลระดับ ${action.level}`,
          }
    case 'read_response':
      return action.of === undefined
        ? { en: 'read the response', th: 'อ่านคำตอบ' }
        : { en: `read the ${action.of} response`, th: `อ่านคำตอบของ ${action.of}` }
    case 'read_source':
      return action.contains === undefined
        ? { en: 'read the document', th: 'อ่านเอกสาร' }
        : { en: 'read the document around a needle', th: 'อ่านเอกสารรอบคำที่ต้องการ' }
    case 'read_cookies':
      return action.domain === undefined
        ? { en: 'read the cookies', th: 'อ่านคุกกี้' }
        : { en: `read the cookies of ${action.domain}`, th: `อ่านคุกกี้ของ ${action.domain}` }
    case 'unknown':
      return action.attemptedType === undefined
        ? { en: 'do something the log does not name', th: 'ทำสิ่งที่บันทึกไม่ได้บอกชื่อ' }
        : {
            en: `do "${action.attemptedType}", which is not a permitted action`,
            th: `ทำ "${action.attemptedType}" ซึ่งไม่ใช่การกระทำที่อนุญาต`,
          }
  }
}

/**
 * What came back, in a sentence a report can quote.
 *
 * The target's own words are the evidence, so they are kept — a text that was
 * cut says so, because a report that showed half a document without saying
 * so would let a reader argue from a fragment (D-036).
 */
export function describeLoggedOutcome(outcome: LoggedOutcome): string {
  if (outcome.status === 'failed') {
    return `failed (${outcome.code}, ${outcome.attribution}): ${outcome.reason}`
  }

  const result = outcome.result

  switch (result.type) {
    case 'navigate':
      return `ended at ${result.finalUrl}`
    case 'click':
      return `clicked ${result.selector}`
    case 'fill':
      return `filled ${result.selector}`
    case 'select':
      return `chose "${result.value}" in ${result.selector}`
    case 'read_text':
      return result.text.excerpt === ''
        ? 'read nothing'
        : `read "${result.text.excerpt}"${
            result.text.truncated ? ` (cut short at ${result.text.length} characters)` : ''
          }`
    case 'screenshot':
      if (result.savedAs !== undefined) return `saved as ${result.savedAs}`
      if (result.saveRefused !== undefined) return `refused: ${result.saveRefused}`
      return 'taken'
    case 'wait_for':
      return result.waitedMs === undefined ? 'waited' : `waited ${result.waitedMs} ms`
    case 'read_console':
      return `${result.count} messages`
    case 'read_response':
      return `${result.status} ${result.statusText} from ${result.url}`
    case 'read_source':
      return `${result.length} characters${result.truncated ? ', cut short' : ''}`
    case 'read_cookies':
      return `${result.cookies.length} cookies`
  }
}

/**
 * Describe an outcome, keeping what came back and cutting what may be long.
 *
 * The headers of a response are already redacted by the executor (a
 * `Set-Cookie` keeps its flags and loses its value), so they are kept as they
 * are — they are the evidence a hardening check is about.
 */
export function summariseOutcome(
  outcome: ActionOutcome,
  fingerprint: Fingerprint,
): LoggedOutcome {
  if (outcome.status === 'failed') {
    return {
      status: 'failed',
      ...(outcome.actionType === undefined ? {} : { type: outcome.actionType }),
      code: outcome.code,
      attribution: judgeFailure({ code: outcome.code }).attribution,
      reason: outcome.reason.slice(0, MAX_LOGGED_REASON),
    }
  }

  const result = outcome.result

  switch (result.type) {
    case 'navigate':
      return {
        status: 'ok',
        result: {
          type: 'navigate',
          finalUrl: result.finalUrl.slice(0, MAX_LOGGED_URL),
          hops: result.hops.map((hop) => hop.slice(0, MAX_LOGGED_URL)),
        },
      }
    case 'click':
      return { status: 'ok', result: { type: 'click', selector: result.selector } }
    case 'fill':
      return { status: 'ok', result: { type: 'fill', selector: result.selector } }
    case 'select':
      return {
        status: 'ok',
        result: { type: 'select', selector: result.selector, value: result.value.slice(0, 200) },
      }
    case 'read_text':
      return {
        status: 'ok',
        result: {
          type: 'read_text',
          selector: result.selector,
          text: boundText(result.text, fingerprint),
        },
      }
    case 'screenshot':
      return {
        status: 'ok',
        result: {
          type: 'screenshot',
          label: result.label,
          ...(result.savedAs === undefined ? {} : { savedAs: result.savedAs }),
          ...(result.saveRefused === undefined ? {} : { saveRefused: result.saveRefused }),
        },
      }
    case 'wait_for':
      return {
        status: 'ok',
        result: {
          type: 'wait_for',
          ...(result.selector === undefined ? {} : { selector: result.selector }),
          ...(result.waitedMs === undefined ? {} : { waitedMs: result.waitedMs }),
        },
      }
    case 'read_console':
      // The messages themselves are the console artifact, in full and in
      // order; the action log says how many there were.
      return { status: 'ok', result: { type: 'read_console', count: result.messages.length } }
    case 'read_response':
      return {
        status: 'ok',
        result: {
          type: 'read_response',
          of: result.of,
          url: result.url.slice(0, MAX_LOGGED_URL),
          status: result.status,
          statusText: result.statusText,
          headers: result.headers,
        },
      }
    case 'read_source':
      return {
        status: 'ok',
        result: {
          type: 'read_source',
          length: result.length,
          truncated: result.truncated,
          ...(result.found === undefined ? {} : { found: result.found }),
          text: boundText(result.text, fingerprint),
        },
      }
    case 'read_cookies':
      return { status: 'ok', result: { type: 'read_cookies', cookies: result.cookies } }
    default: {
      const impossible: never = result
      throw new Error(`the action log does not know the result type ${JSON.stringify(impossible)}`)
    }
  }
}

/**
 * One line of the log, as text.
 *
 * JSON Lines: one object per line, so a log can be read a line at a time and a
 * line that is broken does not cost the lines around it. The format is pinned
 * by a test, because a log nobody can read is not evidence.
 */
export function formatActionLogEntry(entry: ActionLogEntry): string {
  return JSON.stringify(entry)
}
