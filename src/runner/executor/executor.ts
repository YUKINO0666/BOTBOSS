import { errors } from 'playwright'
import type { BrowserContext, Page, Request } from 'playwright'

import { consoleMatchesLevel } from '@/domain/actions/console-level'
import { parseAction, type Action, type ActionType } from '@/domain/actions/action-schema'
import type {
  ActionFailureCode,
  ActionOutcome,
  ActionResult,
} from '@/domain/actions/action-outcome'
import { capTimeout, timeoutForAction } from '@/domain/actions/action-timeouts'
import {
  judgeRedirectChain,
  type ChainVerdict,
  type HopVerdict,
  type TargetDeclaration,
} from '@/domain/targets/target-guard'
import { DEMO_TARGET, validateTargetUrl } from '@/runner/target/target-url'
import { installTargetGuard, type TargetGuard } from '@/runner/target/target-route'

/**
 * The half of a run that has to hold a browser.
 *
 * The executor takes an action from the fixed set of eight and performs it,
 * with a timeout of its own, and says plainly what happened. It is the only
 * place in the application that turns a plan into something a browser does.
 *
 * Two properties are load-bearing:
 *
 * 1. **No path to script.** The executor calls Playwright's own APIs with
 *    values the schema allowed — a CSS selector, a string to type, a URL to
 *    visit. It never evaluates anything in the page, so neither a model nor a
 *    user can reach JavaScript or shell through it (spec §9 rule 4). A unit
 *    test reads this file's source and fails if a forbidden call appears.
 * 2. **Every navigation is judged.** A URL is checked before the browser goes
 *    anywhere, and every hop of a redirect chain is checked again. A chain is
 *    allowed only when *all* of it is.
 *
 * Server-only, like everything in `src/runner/`.
 */

/** How many hops a redirect chain may have before it is refused as too long. */
const DEFAULT_MAX_HOPS = 5

/** How long to wait for a page to settle after an action that may navigate. */
const DEFAULT_SETTLE_TIMEOUT_MS = 1_000

/** Where a screenshot goes. M2-T6 supplies the real evidence store. */
export type ScreenshotSink = (label: string, bytes: Buffer) => Promise<string | undefined>

/** How the executor is set up. */
export type ExecutorOptions = {
  /** The target the run may touch. */
  target?: TargetDeclaration
  /** Where a screenshot is written. Without one, the shot is taken and kept. */
  saveScreenshot?: ScreenshotSink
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
}

/**
 * Executes the eight permitted actions against one page.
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
      executor.#console.push({ type: message.type(), text: message.text() })
    })

    page.on('response', (response) => {
      executor.#observe(response.request(), response.url(), response.status())
    })

    return executor
  }

  /** The requests the navigation guard refused. */
  get refusals(): readonly { url: string; reason: string }[] {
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

  /** Close the page and take the guard off the context. */
  async close(): Promise<void> {
    await this.#guard.uninstall()
    await this.#page.close()
  }

  // --- the eight actions -------------------------------------------------

  /**
   * Go to a URL.
   *
   * The chain is resolved *before* the browser moves: each hop is checked, and
   * only a hop that passed the check is requested. A hop that would leave the
   * target is refused without ever being fetched, so the browser never loads a
   * page from somewhere it was not allowed to go.
   */
  async #navigate(
    action: Extract<Action, { type: 'navigate' }>,
    timeout: number,
  ): Promise<ActionOutcome> {
    const chain = await this.#resolveChain(action.url)
    if (!chain.ok) {
      return this.#blocked('navigate', chain)
    }

    const finalUrl = chain.hops[chain.hops.length - 1] ?? action.url
    const mark = this.#navigationCount

    await this.#page.goto(finalUrl, { timeout, waitUntil: 'load' })
    await this.#settle(mark)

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

  /** Click an element, and judge the navigation it may have caused. */
  async #click(
    action: Extract<Action, { type: 'click' }>,
    timeout: number,
  ): Promise<ActionOutcome> {
    const locator = this.#page.locator(action.selector)
    if ((await locator.count()) === 0) return this.#notFound('click', action.selector)

    const mark = this.#navigationCount
    await locator.click({ timeout })
    await this.#settle(mark)

    const observed = await this.#judgeObservedChain('click')
    if (observed) return observed

    return { status: 'ok', result: { type: 'click', selector: action.selector } }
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

    const savedAs =
      this.#saveScreenshot === undefined ? undefined : await this.#saveScreenshot(label, bytes)

    return {
      status: 'ok',
      result: { type: 'screenshot', label, ...(savedAs === undefined ? {} : { savedAs }) },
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

  // --- navigation --------------------------------------------------------

  /**
   * Resolve a redirect chain, checking each hop before it is requested.
   *
   * The request that reveals the chain is made with `maxRedirects: 0`, so the
   * runner sees the `Location` header instead of the browser following it.
   * A hop that the guard refuses is never requested at all: the runner stops
   * at the refusal rather than at the end of the chain.
   */
  async #resolveChain(url: string): Promise<ChainVerdict> {
    const hops: HopVerdict[] = []
    let current = url

    for (let hop = 0; hop <= this.#maxHops; hop += 1) {
      const verdict = await validateTargetUrl(current, this.#target)
      hops.push({ url: current, verdict })
      if (!verdict.ok) return judgeRedirectChain(hops)

      const location = await this.#locationOf(current)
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
   */
  async #locationOf(url: string): Promise<string | undefined> {
    try {
      const response = await this.#context.request.get(url, { maxRedirects: 0 })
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

  /** Record a navigation the browser made. */
  #observe(request: Request, url: string, status: number): void {
    if (!request.isNavigationRequest()) return

    const chain: string[] = []
    let current: Request | null = request
    while (current !== null) {
      chain.unshift(current.url())
      current = current.redirectedFrom()
    }

    this.#navigations.push({ url, status, chain })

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
    return {
      status: 'failed',
      actionType,
      code: 'BLOCKED',
      reason: `the navigation to ${chain.blockedAt} was refused: ${chain.reason}`,
    }
  }

  /** The browser refused, or the action ran out of time. */
  #failure(action: Action, error: unknown): ActionOutcome {
    const message = error instanceof Error ? error.message : String(error)

    let code: ActionFailureCode = 'FAILED'
    if (error instanceof errors.TimeoutError) {
      code = 'TIMED_OUT'
    } else if (message.includes('ERR_BLOCKED_BY_CLIENT')) {
      code = 'BLOCKED'
    } else if (message.includes('did not find some options')) {
      code = 'NOT_FOUND'
    }

    return { status: 'failed', actionType: action.type, code, reason: message }
  }
}
