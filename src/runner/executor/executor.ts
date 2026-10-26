import { errors } from 'playwright'
import type { BrowserContext, Page, Request, Response } from 'playwright'

import { consoleMatchesLevel } from '@/domain/actions/console-level'
import { parseAction, type Action, type ActionType } from '@/domain/actions/action-schema'
import type {
  ActionFailureCode,
  ActionOutcome,
  ActionResult,
  ScreenshotSaveResult,
} from '@/domain/actions/action-outcome'
import { capTimeout, timeoutForAction } from '@/domain/actions/action-timeouts'
import { cookieMatchesDomain, redactHeaders } from '@/domain/actions/response-evidence'
import { excerptAround } from '@/domain/actions/source-excerpt'
import {
  judgeRedirectChain,
  type ChainVerdict,
  type HopVerdict,
  type TargetDeclaration,
} from '@/domain/targets/target-guard'
import { DEMO_TARGET, validateTargetUrl } from '@/runner/target/target-url'
import { installTargetGuard, type TargetGuard } from '@/runner/target/target-route'
import { fingerprint } from '@/runner/evidence/digest'

/**
 * The half of a run that has to hold a browser.
 *
 * The executor takes an action from the permitted set and performs it, with a
 * timeout of its own, and says plainly what happened. It is the only place in
 * the application that turns a plan into something a browser does.
 *
 * Three properties are load-bearing:
 *
 * 1. **No path to script.** The executor calls Playwright's own APIs with
 *    values the schema allowed — a CSS selector, a string to type, a URL to
 *    visit. It never evaluates anything in the page, so neither a model nor a
 *    user can reach JavaScript or shell through it (spec §9 rule 4). A unit
 *    test reads this file's source and fails if a forbidden call appears.
 * 2. **Every navigation is judged.** A URL is checked before the browser goes
 *    anywhere, and every hop of a redirect chain is checked again. A chain is
 *    allowed only when *all* of it is.
 * 3. **What comes back is smaller than what was read.** A response's
 *    `Set-Cookie` keeps its attributes and loses its value, and a cookie's
 *    value is replaced by a digest. The runner may read a credential; it may
 *    not show one (spec §9 rule 6).
 *
 * Server-only, like everything in `src/runner/`.
 */

/** How many hops a redirect chain may have before it is refused as too long. */
const DEFAULT_MAX_HOPS = 5

/** How long to wait for a page to settle after an action that may navigate. */
const DEFAULT_SETTLE_TIMEOUT_MS = 1_000

/** How much of a document `read_source` returns when no limit is asked for. */
const DEFAULT_SOURCE_LIMIT = 20_000

/**
 * Chromium's network error codes that mean the target never answered.
 *
 * These are Chromium's own names for the failure, and they are the only place
 * a connection failure shows up: Playwright raises a plain `Error` whose
 * message carries the code. The list is deliberately short and deliberate —
 * every name in it means *nothing came back*, which is what makes the run's
 * failure the connection's rather than the product's.
 *
 * `ERR_CONNECTION_RESET` and `ERR_EMPTY_RESPONSE` are **not** in the list: a
 * reset means something answered and then hung up, which is a fact about the
 * target's behaviour, not about a target that was never there.
 */
const UNREACHABLE_NET_ERRORS = [
  'net::ERR_CONNECTION_REFUSED',
  'net::ERR_CONNECTION_TIMED_OUT',
  'net::ERR_NAME_NOT_RESOLVED',
  'net::ERR_NAME_RESOLUTION_FAILED',
  'net::ERR_ADDRESS_UNREACHABLE',
  'net::ERR_INTERNET_DISCONNECTED',
  'net::ERR_NETWORK_CHANGED',
] as const

/** True when the message carries one of Chromium's "nothing came back" codes. */
function hasUnreachableNetError(message: string): boolean {
  return UNREACHABLE_NET_ERRORS.some((code) => message.includes(code))
}

/**
 * Where a screenshot goes.
 *
 * The sink answers two things — where the file is, or why there is no file —
 * because a screenshot the store refused is evidence that does not exist, and
 * the run must say so rather than let the report point at a file that was
 * never written.
 */
export type ScreenshotSink = (label: string, bytes: Buffer) => Promise<ScreenshotSaveResult>

/** How the executor is set up. */
export type ExecutorOptions = {
  /** The target the run may touch. */
  target?: TargetDeclaration
  /** Where a screenshot is written. Without one, the shot is taken and kept. */
  saveScreenshot?: ScreenshotSink
  /**
   * Called for every console message, as it arrives.
   *
   * Streaming rather than collecting, so that a run which falls over still
   * leaves the console messages it had seen.
   */
  onConsole?: (message: { type: string; text: string }) => void
  /** How long to wait for a page to settle. */
  settleTimeoutMs?: number
  /** The most hops a redirect chain may have. */
  maxHops?: number
}

/** One navigation the browser made, and the chain that led to it. */
type ObservedNavigation = {
  /** The URL the browser ended at. */
  url: string
  /** The status of the response. */
  status: number
  /** Every URL in the chain, oldest first. */
  chain: readonly string[]
  /** The response itself, so its headers can be read afterwards. */
  response: Response
}

/**
 * Executes the permitted actions against one page.
 *
 * Created with `ActionExecutor.open`, which takes the page it drives and puts
 * the navigation guard on the context behind it.
 */
export class ActionExecutor {
  readonly #context: BrowserContext
  readonly #page: Page
  readonly #target: TargetDeclaration
  readonly #guard: TargetGuard
  readonly #saveScreenshot: ScreenshotSink | undefined
  readonly #settleTimeoutMs: number
  readonly #maxHops: number

  readonly #console: { type: string; text: string }[] = []
  readonly #navigations: ObservedNavigation[] = []
  /** Every response the browser made, newest last. */
  readonly #responses: Response[] = []
  /** What could not be closed, when something could not be closed. */
  readonly #cleanupFailures: string[] = []
  #navigationWaiters: (() => void)[] = []

  private constructor(
    context: BrowserContext,
    page: Page,
    target: TargetDeclaration,
    guard: TargetGuard,
    options: ExecutorOptions,
  ) {
    this.#context = context
    this.#page = page
    this.#target = target
    this.#guard = guard
    this.#saveScreenshot = options.saveScreenshot
    this.#settleTimeoutMs = options.settleTimeoutMs ?? DEFAULT_SETTLE_TIMEOUT_MS
    this.#maxHops = options.maxHops ?? DEFAULT_MAX_HOPS
  }

  /**
   * Open an executor on a context.
   *
   * The guard goes on the context before the page is opened, so the very first
   * request the page makes is already watched.
   */
  static async open(
    context: BrowserContext,
    options: ExecutorOptions = {},
  ): Promise<ActionExecutor> {
    const target = options.target ?? DEMO_TARGET
    const guard = await installTargetGuard(context, target)
    const page = await context.newPage()

    const executor = new ActionExecutor(context, page, target, guard, options)

    page.on('console', (message) => {
      const entry = { type: message.type(), text: message.text() }
      executor.#console.push(entry)
      options.onConsole?.(entry)
    })

    page.on('response', (response) => {
      executor.#observe(response)
    })

    return executor
  }

  /** The requests the navigation guard refused. */
  get refusals(): readonly { url: string; reason: string; navigation: boolean }[] {
    return this.#guard.refusals
  }

  /** The URL the page is at right now. */
  get currentUrl(): string {
    return this.#page.url()
  }

  /** The console messages seen so far. */
  get consoleMessages(): readonly { type: string; text: string }[] {
    return this.#console
  }

  /** What could not be closed, when something could not be closed. */
  get cleanupFailures(): readonly string[] {
    return this.#cleanupFailures
  }

  /**
   * Perform one action.
   *
   * The action is validated again here, even though its type says it already
   * was: this is the boundary where a plan becomes a thing a browser does, and
   * a check that only happens somewhere else is a check that can be forgotten.
   *
   * `timeoutCapMs` can only ever make the action *more* impatient — never
   * less. It is how the run's wall clock reaches inside an action that has
   * started: the cap is the time the run has left, and the action may not
   * outlive it.
   */
  async execute(
    action: Action,
    options: { timeoutCapMs?: number } = {},
  ): Promise<ActionOutcome> {
    const parsed = parseAction(action)
    if (!parsed.ok) {
      return {
        status: 'failed',
        code: 'UNSUPPORTED_ACTION',
        reason: parsed.reason,
      }
    }

    const validated = parsed.action
    const timeout = capTimeout(timeoutForAction(validated), options.timeoutCapMs)
    const actionType: ActionType = validated.type

    try {
      switch (validated.type) {
        case 'navigate':
          return await this.#navigate(validated, timeout)
        case 'click':
          return await this.#click(validated, timeout)
        case 'fill':
          return await this.#fill(validated, timeout)
        case 'select':
          return await this.#select(validated, timeout)
        case 'read_text':
          return await this.#readText(validated, timeout)
        case 'screenshot':
          return await this.#screenshot(validated, timeout)
        case 'wait_for':
          return await this.#waitFor(validated, timeout)
        case 'read_console':
          return await this.#readConsole(validated)
        case 'read_response':
          return await this.#readResponse(validated)
        case 'read_source':
          return await this.#readSource(validated)
        case 'read_cookies':
          return await this.#readCookies(validated)
        default:
          // Fail closed. The schema and the executor are written together, so
          // this is unreachable today — but an action type the executor does
          // not implement must be refused, never silently skipped.
          return {
            status: 'failed',
            actionType,
            code: 'UNSUPPORTED_ACTION',
            reason: `the executor does not implement "${actionType}"`,
          }
      }
    } catch (error) {
      return this.#failure(validated, error)
    }
  }

  /**
   * Close the page and take the guard off the context.
   *
   * **The page goes first, and the order is not cosmetic.** Taking the guard
   * off a context that still has a request in flight waits for that request:
   * measured against a target that accepts the connection and then says
   * nothing, `unrouteAll()` never returned within five seconds, and a run with
   * the guard uninstalled first hung for the full minute of its test timeout,
   * holding its browser and never producing a result. Closing the page cancels
   * the request, and the guard comes off in a millisecond.
   *
   * Closing a run whose browser has fallen over is itself a failure:
   * `unroute()` talks to a browser that is not there, and the page cannot be
   * closed by a browser that is not there. Throwing here would replace the
   * run's result with an exception — so the failures are caught and written
   * down instead. A run that could not be cleaned up says so.
   */
  async close(): Promise<void> {
    const steps: readonly (readonly [string, () => Promise<void>])[] = [
      ['the page', () => this.#page.close()],
      ['the navigation guard', () => this.#guard.uninstall()],
    ]

    for (const [what, work] of steps) {
      try {
        await work()
      } catch (error) {
        this.#cleanupFailures.push(
          `${what} could not be closed: ${error instanceof Error ? error.message : String(error)}`,
        )
      }
    }
  }

  // --- the actions -------------------------------------------------------

  /**
   * Go to a URL.
   *
   * The chain is resolved *before* the browser moves: each hop is checked, and
   * only a hop that passed the check is requested. A hop that would leave the
   * target is refused without ever being fetched, so the browser never loads a
   * page from somewhere it was not allowed to go.
   *
   * The whole action — resolving the chain *and* moving the browser — shares
   * one deadline. Resolving the chain used to have no timeout of its own, so a
   * target that accepted the connection and then said nothing held the run for
   * Playwright's default thirty seconds: twenty-one times over a 1 500 ms
   * cap, and over the run's wall clock with it.
   *
   * The **check may not use more than half of the action's time.** The chain
   * resolution makes a second request to the target — a duplicate of the one
   * the browser is about to make — and against a target that answers but never
   * finishes, that duplicate waits for the whole body. Left with the entire
   * budget, it would consume everything and leave the navigation no time at
   * all, and a run that could not load the page could not tell a silent
   * target from a slow one.
   */
  async #navigate(
    action: Extract<Action, { type: 'navigate' }>,
    timeout: number,
  ): Promise<ActionOutcome> {
    const startedAt = Date.now()
    const deadline = startedAt + timeout
    const chain = await this.#resolveChain(action.url, startedAt + Math.floor(timeout / 2))
    if (!chain.ok) {
      return this.#blocked('navigate', chain)
    }

    const finalUrl = chain.hops[chain.hops.length - 1] ?? action.url
    const guardMark = this.#guard.refusals.length
    const mark = this.#navigationCount

    try {
      await this.#page.goto(finalUrl, {
        timeout: this.#remaining(deadline),
        waitUntil: 'load',
      })
    } catch (error) {
      // A timeout before the target said anything is the target's silence, not
      // the page's fault: the document never arrived, so nothing about the
      // page was tested. A timeout *after* the document arrived is about the
      // page, and it stays a timeout.
      if (error instanceof errors.TimeoutError && this.#navigationCount === mark) {
        return {
          status: 'failed',
          actionType: 'navigate',
          code: 'TARGET_UNREACHABLE',
          reason: `the target did not answer within ${timeout} ms: ${error.message}`,
        }
      }
      throw error
    }

    await this.#settle(mark)

    // The chain was approved before the browser moved, so a refusal here is
    // the guard saying no to something the chain did not describe — a page
    // that redirected itself, for instance.
    const refused = this.#refusedNavigation(guardMark)
    if (refused !== undefined) return this.#refusedOutcome('navigate', refused)

    const observed = await this.#judgeObservedChain('navigate')
    if (observed) return observed

    const result: ActionResult = {
      type: 'navigate',
      url: action.url,
      finalUrl: this.#page.url(),
      hops: chain.hops,
    }
    return { status: 'ok', result }
  }

  /**
   * The milliseconds left before a deadline — never less than one.
   *
   * Playwright reads a timeout of zero as "wait forever", so a deadline that
   * has already passed must not be handed over as zero: a run whose time is
   * gone has to stop, not hang.
   */
  #remaining(deadline: number): number {
    return Math.max(1, deadline - Date.now())
  }

  /** Click an element, and judge the navigation it may have caused. */
  async #click(
    action: Extract<Action, { type: 'click' }>,
    timeout: number,
  ): Promise<ActionOutcome> {
    const locator = this.#page.locator(action.selector)
    if ((await locator.count()) === 0) return this.#notFound('click', action.selector)

    const guardMark = this.#guard.refusals.length
    const mark = this.#navigationCount
    await locator.click({ timeout })
    await this.#settle(mark)

    const refused = this.#refusedNavigation(guardMark)
    if (refused !== undefined) return this.#refusedOutcome('click', refused)

    const observed = await this.#judgeObservedChain('click')
    if (observed) return observed

    return { status: 'ok', result: { type: 'click', selector: action.selector } }
  }

  /**
   * The navigation the guard refused during an action, if it refused one.
   *
   * The guard aborts a request the run was not allowed to make, and the
   * browser answers an aborted navigation with an error page — but by then
   * the action has already returned. A click whose form was refused would
   * otherwise be written down as a success, and **a success that did nothing
   * is worse than a failure**: a report built on it would claim the journey
   * worked when the run never made it (spec §9 rule 7).
   *
   * Only a refused *navigation* counts. A refused picture or stylesheet means
   * a decoration is missing, and the page is otherwise there.
   */
  #refusedNavigation(mark: number): { url: string; reason: string } | undefined {
    for (const refusal of this.#guard.refusals.slice(mark)) {
      if (refusal.navigation) return refusal
    }
    return undefined
  }

  /** The outcome for an action whose navigation the guard refused. */
  #refusedOutcome(
    actionType: ActionType,
    refusal: { url: string; reason: string },
  ): ActionOutcome {
    return {
      status: 'failed',
      actionType,
      code: 'BLOCKED',
      reason: `the request to ${refusal.url} was refused: ${refusal.reason}`,
      // The place the page wanted the browser to go. A security check reads it
      // to see whether the page tried to send the browser somewhere else.
      chain: [refusal.url],
    }
  }

  /** Type into a field. */
  async #fill(
    action: Extract<Action, { type: 'fill' }>,
    timeout: number,
  ): Promise<ActionOutcome> {
    const locator = this.#page.locator(action.selector)
    if ((await locator.count()) === 0) return this.#notFound('fill', action.selector)

    await locator.fill(action.text, { timeout })

    return { status: 'ok', result: { type: 'fill', selector: action.selector, text: action.text } }
  }

  /** Choose an option in a select. */
  async #select(
    action: Extract<Action, { type: 'select' }>,
    timeout: number,
  ): Promise<ActionOutcome> {
    const locator = this.#page.locator(action.selector)
    if ((await locator.count()) === 0) return this.#notFound('select', action.selector)

    await locator.selectOption(action.value, { timeout })

    return {
      status: 'ok',
      result: { type: 'select', selector: action.selector, value: action.value },
    }
  }

  /** Read the text of an element. */
  async #readText(
    action: Extract<Action, { type: 'read_text' }>,
    timeout: number,
  ): Promise<ActionOutcome> {
    const locator = this.#page.locator(action.selector)
    if ((await locator.count()) === 0) return this.#notFound('read_text', action.selector)

    const text = await locator.innerText({ timeout })

    return { status: 'ok', result: { type: 'read_text', selector: action.selector, text } }
  }

  /** Take a screenshot. */
  async #screenshot(
    action: Extract<Action, { type: 'screenshot' }>,
    timeout: number,
  ): Promise<ActionOutcome> {
    const bytes = await this.#page.screenshot({ timeout })
    const label = action.label ?? 'screenshot'

    const saved =
      this.#saveScreenshot === undefined ? undefined : await this.#saveScreenshot(label, bytes)

    return {
      status: 'ok',
      result: {
        type: 'screenshot',
        label,
        ...(saved === undefined ? {} : saved.saved ? { savedAs: saved.path } : { saveRefused: saved.reason }),
      },
    }
  }

  /** Wait for an element, or for a fixed time. */
  async #waitFor(
    action: Extract<Action, { type: 'wait_for' }>,
    timeout: number,
  ): Promise<ActionOutcome> {
    if (action.selector !== undefined) {
      await this.#page.locator(action.selector).waitFor({ state: 'visible', timeout })
      return { status: 'ok', result: { type: 'wait_for', selector: action.selector } }
    }

    // The fixed wait uses the same timeout as everything else, which is the
    // action's own duration already capped by the run's remaining time — so a
    // wait cannot outlive the run that asked for it.
    const waitedMs = timeout
    await this.#page.waitForTimeout(waitedMs)
    return { status: 'ok', result: { type: 'wait_for', waitedMs } }
  }

  /** Read the browser console. */
  async #readConsole(
    action: Extract<Action, { type: 'read_console' }>,
  ): Promise<ActionOutcome> {
    const level = action.level ?? 'info'
    const messages = this.#console.filter((message) =>
      consoleMatchesLevel(message.type, level),
    )

    return { status: 'ok', result: { type: 'read_console', messages } }
  }

  /**
   * Read a response: its status and its headers.
   *
   * The headers come from `allHeaders()`, not from `headers()` — Playwright's
   * `headers()` leaves the cookie-related headers out, so a scan that used it
   * could never see the `Set-Cookie` it is looking for. The cookie's *value*
   * is redacted before it leaves the runner; its name and its flags are the
   * evidence, and they stay.
   */
  async #readResponse(
    action: Extract<Action, { type: 'read_response' }>,
  ): Promise<ActionOutcome> {
    const of = action.of ?? 'navigation'
    const response =
      of === 'navigation'
        ? this.#navigations[this.#navigations.length - 1]?.response
        : this.#responses[this.#responses.length - 1]

    if (response === undefined) {
      return {
        status: 'failed',
        actionType: 'read_response',
        code: 'NOT_FOUND',
        reason:
          of === 'navigation'
            ? 'the browser has not navigated anywhere yet, so there is no response to read'
            : 'the browser has not made a request yet, so there is no response to read',
      }
    }

    return {
      status: 'ok',
      result: {
        type: 'read_response',
        of,
        url: response.url(),
        status: response.status(),
        statusText: response.statusText(),
        headers: redactHeaders(await response.allHeaders()),
      },
    }
  }

  /**
   * Read the document's source.
   *
   * A page's *rendered* text cannot say whether the server sent a security
   * header, whether a payload came back unescaped, or whether a token is
   * sitting in a hidden field. Those are facts about the source.
   *
   * With a `contains` needle, the answer is the excerpts around the needle
   * and whether it was there at all — not the whole document, which would be
   * megabytes of markup around three words of evidence.
   */
  async #readSource(
    action: Extract<Action, { type: 'read_source' }>,
  ): Promise<ActionOutcome> {
    const source = await this.#documentSource()
    const limit = action.maxLength ?? DEFAULT_SOURCE_LIMIT

    if (action.contains !== undefined) {
      const found = excerptAround(source, action.contains)
      return {
        status: 'ok',
        result: {
          type: 'read_source',
          length: source.length,
          truncated: found.truncated,
          text: found.excerpts.join('\n---\n'),
          found: found.found,
        },
      }
    }

    return {
      status: 'ok',
      result: {
        type: 'read_source',
        length: source.length,
        truncated: source.length > limit,
        text: source.slice(0, limit),
      },
    }
  }

  /**
   * Read the cookies the browser holds.
   *
   * A cookie's *flags* are the finding: a session cookie without `HttpOnly`
   * can be read by script, one without `Secure` travels over plain HTTP, one
   * without `SameSite` rides along on someone else's request. The value is a
   * credential, so it is replaced by a digest — enough to tell two cookies
   * apart, not enough to use one.
   */
  async #readCookies(
    action: Extract<Action, { type: 'read_cookies' }>,
  ): Promise<ActionOutcome> {
    const jar = await this.#context.cookies()
    const wanted = action.domain

    const cookies = jar
      .filter(
        (cookie) => wanted === undefined || cookieMatchesDomain(cookie.domain, wanted),
      )
      .map((cookie) => ({
        name: cookie.name,
        domain: cookie.domain,
        path: cookie.path,
        httpOnly: cookie.httpOnly,
        secure: cookie.secure,
        sameSite: cookie.sameSite,
        expires: cookie.expires,
        valueFingerprint: fingerprint(cookie.value),
      }))

    return { status: 'ok', result: { type: 'read_cookies', cookies } }
  }

  /**
   * The document's source: the body the server sent, when it can still be
   * read.
   *
   * The server's body is the better source than the live DOM — it is what a
   * reflected payload shows up in, and it is what "view source" would show.
   * When the body is gone (a redirect, a body the browser has already
   * discarded) the live document is the next best thing, and saying so
   * beats failing a check for the wrong reason.
   */
  async #documentSource(): Promise<string> {
    const navigation = this.#navigations[this.#navigations.length - 1]

    if (navigation !== undefined) {
      try {
        const body = await navigation.response.text()
        if (body.length > 0) return body
      } catch {
        // The body is not available; fall through to the live document.
      }
    }

    return this.#page.content()
  }

  // --- navigation --------------------------------------------------------

  /**
   * Resolve a redirect chain, checking each hop before it is requested.
   *
   * The request that reveals the chain is made with `maxRedirects: 0`, so the
   * runner sees the `Location` header instead of the browser following it.
   * A hop that the guard refuses is never requested at all: the runner stops
   * at the refusal rather than at the end of the chain.
   *
   * Every hop shares the action's deadline, so a chain that dangles cannot
   * outlive the action that asked for it.
   */
  async #resolveChain(url: string, deadline: number): Promise<ChainVerdict> {
    const hops: HopVerdict[] = []
    let current = url

    for (let hop = 0; hop <= this.#maxHops; hop += 1) {
      const verdict = await validateTargetUrl(current, this.#target)
      hops.push({ url: current, verdict })
      if (!verdict.ok) return judgeRedirectChain(hops)

      const location = await this.#locationOf(current, this.#remaining(deadline))
      if (location === undefined) return judgeRedirectChain(hops)

      if (hop === this.#maxHops) {
        hops.push({
          url: location,
          verdict: {
            ok: false,
            code: 'BLOCKED_URL',
            reason: `the redirect chain is longer than ${this.#maxHops} hops`,
          },
        })
        return judgeRedirectChain(hops)
      }

      current = location
    }

    return judgeRedirectChain(hops)
  }

  /**
   * The URL a request redirects to, or `undefined` when it does not redirect.
   *
   * A request that fails outright is treated as "does not redirect" — the
   * browser will hit the same wall, and the browser's own error is the honest
   * one to report.
   *
   * The request carries the action's own timeout. Without one, Playwright's
   * default of thirty seconds applied, and a target that answered nothing held
   * the run for thirty seconds — past the run's wall clock, and past the cap
   * the action was given.
   */
  async #locationOf(url: string, timeout: number): Promise<string | undefined> {
    try {
      const response = await this.#context.request.get(url, { maxRedirects: 0, timeout })
      const status = response.status()
      const location = response.headers()['location']
      await response.dispose()

      if (status < 300 || status >= 400 || location === undefined) return undefined
      return new URL(location, url).toString()
    } catch {
      return undefined
    }
  }

  /**
   * Judge the chain of the last navigation the browser made.
   *
   * This is the check that catches a redirect the runner did not ask for: a
   * click on a link that answers with a `302` to somewhere else. Playwright
   * does not call a route handler for the hops of a chain, so the guard never
   * saw them — the chain is judged here, afterwards, and the run is told the
   * navigation was refused.
   */
  async #judgeObservedChain(actionType: ActionType): Promise<ActionOutcome | undefined> {
    const navigation = this.#navigations[this.#navigations.length - 1]
    if (navigation === undefined) return undefined

    const hops: HopVerdict[] = []
    for (const url of navigation.chain) {
      const verdict = await validateTargetUrl(url, this.#target)
      hops.push({ url, verdict })
      if (!verdict.ok) break
    }

    const chain = judgeRedirectChain(hops)
    if (chain.ok) return undefined

    return this.#blocked(actionType, chain)
  }

  /**
   * Wait for the page to settle after an action that may have navigated.
   *
   * A navigation is known to have happened when its *response* arrives, which
   * is what the executor watches. Waiting for the response — rather than
   * looking at the URL — is what closes the race where the browser has not
   * committed the new document yet.
   */
  async #settle(mark: number): Promise<void> {
    if (this.#navigationCount <= mark) {
      await this.#waitForNavigation(mark)
    }

    if (this.#navigationCount > mark) {
      await this.#page.waitForLoadState('load', { timeout: this.#settleTimeoutMs }).catch(
        () => undefined,
      )
    }
  }

  /** Resolve when a navigation response arrives, or when the wait runs out. */
  #waitForNavigation(mark: number): Promise<void> {
    // The navigation may have arrived between the check and this call.
    if (this.#navigationCount > mark) return Promise.resolve()

    return new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        this.#navigationWaiters = this.#navigationWaiters.filter((waiter) => waiter !== release)
        resolve()
      }, this.#settleTimeoutMs)

      const release = () => {
        clearTimeout(timer)
        resolve()
      }

      this.#navigationWaiters.push(release)
    })
  }

  /** Record a response the browser made. */
  #observe(response: Response): void {
    this.#responses.push(response)

    const request = response.request()
    if (!request.isNavigationRequest()) return

    const chain: string[] = []
    let current: Request | null = request
    while (current !== null) {
      chain.unshift(current.url())
      current = current.redirectedFrom()
    }

    this.#navigations.push({
      url: response.url(),
      status: response.status(),
      chain,
      response,
    })

    const waiters = this.#navigationWaiters
    this.#navigationWaiters = []
    for (const waiter of waiters) waiter()
  }

  get #navigationCount(): number {
    return this.#navigations.length
  }

  // --- failures ----------------------------------------------------------

  /** The element the action named is not on the page. */
  #notFound(actionType: ActionType, selector: string): ActionOutcome {
    return {
      status: 'failed',
      actionType,
      code: 'NOT_FOUND',
      reason: `nothing on the page matches "${selector}"`,
    }
  }

  /** The navigation guard refused the URL. */
  #blocked(
    actionType: ActionType,
    chain: Extract<ChainVerdict, { ok: false }>,
  ): ActionOutcome {
    // A chain that was refused by policy and a target that could not be
    // reached are different facts, and the run must not confuse them: the
    // first says the run was not allowed to go there, the second says the
    // thing under test was never reached.
    if (chain.code === 'TARGET_UNREACHABLE') {
      return {
        status: 'failed',
        actionType,
        code: 'TARGET_UNREACHABLE',
        reason: `the target could not be reached: ${chain.reason}`,
        chain: chain.hops,
      }
    }

    return {
      status: 'failed',
      actionType,
      code: 'BLOCKED',
      reason: `the navigation to ${chain.blockedAt} was refused: ${chain.reason}`,
      // The chain is kept: it is where the browser was going, and the last
      // hop is the one the guard refused. A security check reads it to see
      // whether the target tried to send the browser somewhere else.
      chain: chain.hops,
    }
  }

  /**
   * Is the browser still there?
   *
   * Asked of the browser rather than read out of the error's message. A
   * message is a promise about wording, and Playwright's wording varies with
   * why the target closed — "Target page, context or browser has been closed",
   * "Browser closed", "Page crashed" — while the browser's own answer does
   * not vary at all.
   */
  #browserGone(): boolean {
    if (this.#page.isClosed()) return true
    const browser = this.#context.browser()
    return browser !== null && !browser.isConnected()
  }

  /**
   * The browser refused, or the action ran out of time.
   *
   * The order matters. The browser being gone is the strongest signal there
   * is, so it is asked first: a run whose browser fell over must never be
   * reported as a timeout, and a timeout must never be reported as a defect
   * of the product.
   */
  #failure(action: Action, error: unknown): ActionOutcome {
    const message = error instanceof Error ? error.message : String(error)

    let code: ActionFailureCode = 'FAILED'
    if (this.#browserGone()) {
      code = 'BROWSER_CRASHED'
    } else if (error instanceof errors.TimeoutError) {
      code = 'TIMED_OUT'
    } else if (message.includes('ERR_BLOCKED_BY_CLIENT')) {
      code = 'BLOCKED'
    } else if (message.includes('did not find some options')) {
      code = 'NOT_FOUND'
    } else if (hasUnreachableNetError(message)) {
      code = 'TARGET_UNREACHABLE'
    }

    return { status: 'failed', actionType: action.type, code, reason: message }
  }
}
