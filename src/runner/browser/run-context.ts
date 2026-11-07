import type { Browser, BrowserContext } from 'playwright'

import {
  findFreshnessBreaches,
  findPolicyBreaches,
  findSeedBreaches,
  RUN_CONTEXT_POLICY,
  type ContextCreationPolicy,
  type IsolationBreach,
  type IsolationSnapshot,
} from '@/domain/runs/isolation'
import { fingerprint } from '@/runner/evidence/digest'

/**
 * The half of run isolation that has to hold a browser.
 *
 * `src/domain/runs/isolation.ts` decides what isolation means; this module
 * makes it true. A run gets an ephemeral context that is created empty, checked
 * for emptiness, and thrown away when the run ends — never a profile directory,
 * never a restored storage state, never a context another run has touched.
 *
 * Server-only, like everything in `src/runner/`. It is the only place in the
 * application that may import Playwright (spec §8).
 */

/**
 * A short, non-reversible digest of a value.
 *
 * Isolation has to compare values, and a cookie value can be a session
 * credential (the demo store issues `session=<uuid>`). Comparing digests tells
 * two values apart without the value ever leaving the browser, and a digest
 * cannot be replayed, so it is safe to log or to put in a report.
 *
 * The digest itself lives in `@/runner/evidence/digest`, because the evidence
 * store needs the same one.
 */
export { fingerprint }

/**
 * What a context holds right now.
 *
 * Read through `context.storageState()`, which is exactly the surface that
 * could carry state into a later run: cookies and localStorage. Nothing here
 * evaluates script in a page — the runner has no path to execute JavaScript in
 * the browser context (spec §9 rule 4), and an observation method is not a
 * place to open one. The state that cannot be read without evaluating script
 * is `sessionStorage`, and a context with no page cannot have any.
 */
export async function observeContext(context: BrowserContext): Promise<IsolationSnapshot> {
  const state = await context.storageState()

  return {
    cookies: state.cookies.map((cookie) => ({
      name: cookie.name,
      domain: cookie.domain,
      fingerprint: fingerprint(cookie.value),
    })),
    localStorage: state.origins.map((origin) => ({
      origin: origin.origin,
      entries: origin.localStorage.map((entry) => ({
        name: entry.name,
        fingerprint: fingerprint(entry.value),
      })),
    })),
    serviceWorkers: context.serviceWorkers().length,
    pages: context.pages().length,
  }
}

/** A context that was not isolated, or a run that asked for too many. */
export class IsolationError extends Error {
  constructor(
    readonly runId: string,
    readonly breaches: readonly IsolationBreach[],
  ) {
    super(
      `the browser context for run "${runId}" is not isolated: ` +
        breaches.map((breach) => breach.detail).join('; '),
    )
    this.name = 'IsolationError'
  }
}

/** A run's browser context, and the two things that may be done with it. */
export type RunContext = {
  /** The run this context belongs to. */
  readonly runId: string
  /** The Playwright context. The executor's business. */
  readonly context: BrowserContext
  /** What the context holds right now. */
  snapshot(): Promise<IsolationSnapshot>
  /** Close it and forget it. */
  close(): Promise<void>
}

/**
 * The one cookie a run's browser is given (D-079).
 *
 * The **world's name**: which shop this run is standing in. It is not a
 * credential — it says *where* the run is, not *who* it is — and the run never
 * carries the shop's own account cookie: it signs in itself, if the plan says
 * so.
 *
 * The cookie is scoped to the target's origin, so it can only ever be read by
 * the shop the run is testing.
 */
export type ContextSeed = {
  /** The cookie's name. */
  name: string
  /** The world's name — the value of the cookie. */
  value: string
  /** The origin the cookie is scoped to: the target the run is against. */
  origin: string
}

/**
 * The browser a run drives, and the contexts it has opened.
 *
 * The class exists for one rule: **a run gets one context, and a context
 * belongs to one run.** Without a registry, "give me a context for this run"
 * is a question with two answers — hand back the existing one, and the second
 * run inherits the first run's session; or open a new one, and the first run
 * keeps a context nobody will ever close. Refusing the second request is the
 * only answer that is not a bug.
 */
export class RunBrowser {
  readonly #browser: Browser
  readonly #policy: ContextCreationPolicy
  readonly #contexts = new Map<string, BrowserContext>()

  constructor(browser: Browser, policy: ContextCreationPolicy = RUN_CONTEXT_POLICY) {
    this.#browser = browser
    this.#policy = policy
  }

  /** The runs that currently hold a context. */
  get liveRunIds(): string[] {
    return [...this.#contexts.keys()]
  }

  /**
   * Open a fresh, isolated context for a run.
   *
   * Four refusals, in this order, because each one is cheaper than the next:
   * the policy is checked before a browser is asked; the run must not already
   * hold a context; the context that comes back must actually be empty; and a
   * context that was **seeded** must hold the seed and nothing else.
   *
   * The emptiness check is the one that cannot be skipped on trust. A policy is
   * a promise about how the context was created; the snapshot is the proof that
   * it was.
   *
   * **The seed comes after the emptiness check, and that order is the point.**
   * The check says *nothing came from anywhere else*; the seed is the one
   * thing that is put there on purpose, by the arena, and it is put there
   * afterwards. The check that follows it says the context holds exactly that
   * cookie and nothing else — so a seed that was applied to the wrong domain,
   * or a cookie that came in from somewhere the seed did not account for, is a
   * refusal rather than a run that quietly stands in the wrong shop.
   */
  async openContext(runId: string, seed?: ContextSeed): Promise<RunContext> {
    if (this.#contexts.has(runId)) {
      throw new Error(
        `run "${runId}" already holds a browser context — a run gets one context, not two`,
      )
    }

    const policyBreaches = findPolicyBreaches(this.#policy)
    if (policyBreaches.length > 0) {
      throw new IsolationError(runId, policyBreaches)
    }

    const context = await this.#browser.newContext({
      // Nothing is restored: no cookie, no localStorage, no IndexedDB.
      storageState: undefined,
      // A service worker can outlive the page that registered it and answer a
      // later run from its cache. Blocked, so it cannot.
      serviceWorkers: this.#policy.serviceWorkers,
      // No device permission is granted.
      permissions: [...this.#policy.permissions],
      // No header is added to any request — in particular, no Authorization.
      extraHTTPHeaders: { ...this.#policy.extraHTTPHeaders },
      // No proxy is inherited from the environment.
      proxy: undefined,
    })

    const snapshot = await observeContext(context)
    const freshnessBreaches = findFreshnessBreaches(snapshot)
    if (freshnessBreaches.length > 0) {
      await context.close()
      throw new IsolationError(runId, freshnessBreaches)
    }

    // The seed, and the proof that it landed and nothing else did.
    if (seed !== undefined) {
      const url = new URL(seed.origin)
      // `url` alone: Playwright refuses a cookie that carries both a url and
      // a path, and the url's own path is the root anyway.
      await context.addCookies([{ name: seed.name, value: seed.value, url: seed.origin }])

      const seedBreaches = findSeedBreaches(await observeContext(context), {
        name: seed.name,
        domain: url.hostname,
        path: '/',
        fingerprint: fingerprint(seed.value),
      })
      if (seedBreaches.length > 0) {
        await context.close()
        throw new IsolationError(runId, seedBreaches)
      }
    }

    this.#contexts.set(runId, context)

    return {
      runId,
      context,
      snapshot: () => observeContext(context),
      close: async () => {
        this.#contexts.delete(runId)
        await context.close()
      },
    }
  }

  /** Close every context this browser opened. */
  async closeAll(): Promise<void> {
    const contexts = [...this.#contexts.values()]
    this.#contexts.clear()
    await Promise.all(contexts.map((context) => context.close()))
  }
}
