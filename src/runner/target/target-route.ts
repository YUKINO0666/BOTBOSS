import type { BrowserContext, Route } from 'playwright'

import type { TargetDeclaration, UrlVerdict } from '@/domain/targets/target-guard'
import { DEMO_TARGET, validateTargetUrl } from './target-url'

/**
 * The navigation guard, as the browser sees it.
 *
 * `validateTargetUrl` decides whether one URL may be visited. This module puts
 * that decision in front of every request a page makes, so a link, a form, a
 * script or an image cannot take the run somewhere the guard would have
 * refused. The request is aborted, not followed: `ERR_BLOCKED_BY_CLIENT`.
 *
 * It is deliberately not implemented with `route.fetch()` + `route.fulfill()`.
 * That pair drops the `set-cookie` header on the way through, and the demo
 * store's session cookie is the whole reason a signed-in run can see a
 * signed-in page. `route.continue()` passes the response through untouched.
 *
 * What this guard *cannot* do is check the hops of a redirect chain: Playwright
 * calls a route handler only for the first URL of a chain, and the browser
 * follows the rest itself (D-033). The runner therefore judges every chain it
 * sees, hop by hop, and refuses the navigation it did not approve.
 *
 * Server-only, like everything in `src/runner/`.
 */

/** A request the guard refused. */
export type GuardedRequest = {
  /** The URL that was refused. */
  url: string
  /** Why it was refused. */
  reason: string
}

/** The guard on a context, and what it refused. */
export type TargetGuard = {
  /** The requests the guard refused, in the order it refused them. */
  readonly refusals: readonly GuardedRequest[]
  /** Take the guard off the context. */
  uninstall(): Promise<void>
}

/**
 * Put the navigation guard on a context.
 *
 * The guard is installed on the *context*, not on one page, so a page the run
 * did not ask for — a popup, a second tab — is guarded too.
 */
export async function installTargetGuard(
  context: BrowserContext,
  target: TargetDeclaration = DEMO_TARGET,
): Promise<TargetGuard> {
  const refusals: GuardedRequest[] = []
  const verdicts = new Map<string, UrlVerdict>()

  const handler = async (route: Route): Promise<void> => {
    const url = route.request().url()

    // One verdict per URL: a page that asks for the same stylesheet twenty
    // times should not resolve the host twenty times.
    let verdict = verdicts.get(url)
    if (verdict === undefined) {
      verdict = await validateTargetUrl(url, target)
      verdicts.set(url, verdict)
    }

    if (!verdict.ok) {
      refusals.push({ url, reason: verdict.reason })
      await route.abort('blockedbyclient')
      return
    }

    await route.continue()
  }

  await context.route('**/*', handler)

  return {
    refusals,
    uninstall: async () => {
      await context.unroute('**/*', handler)
    },
  }
}
