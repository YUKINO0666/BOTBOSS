import { lookup } from 'node:dns/promises'

import { DEMO_ORIGIN, DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import {
  checkPath,
  checkResolvedAddresses,
  checkUrlShape,
  type TargetDeclaration,
  type UrlVerdict,
} from '@/domain/targets/target-guard'

/**
 * The half of the navigation guard that has to do I/O.
 *
 * The domain layer decides; this layer finds out. It resolves the host and
 * hands the addresses to `src/domain/targets/target-guard.ts`, which applies
 * the rules. Splitting it this way is what keeps the rules testable without a
 * network and keeps the domain layer free of I/O.
 *
 * Server-only, like everything in `src/runner/`.
 */

/**
 * The demo store, as a run is allowed to see it.
 *
 * The store binds `127.0.0.1` (D-025), so that is the one address it is
 * declared at. The declaration is narrow on purpose: `127.0.0.2` — the next
 * address on the same loopback interface — is a different target and is
 * refused, even though it is also loopback and would also be a shop.
 */
export const DEMO_TARGET: TargetDeclaration = {
  origin: DEMO_ORIGIN,
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

/**
 * Resolve a host to every address it answers with.
 *
 * `all: true` on purpose: a host with both an IPv4 and an IPv6 answer must
 * be judged on both, because a run that is refused on IPv6 and allowed on
 * IPv4 is not refused.
 */
export async function resolveHost(host: string): Promise<string[]> {
  const results = await lookup(host, { all: true, verbatim: true })
  return results.map((result) => result.address)
}

/**
 * May a run navigate to this URL?
 *
 * Three questions, in order, and each one failing is enough:
 *
 * 1. Is it a URL, with a scheme a browser may be sent to, and is it the
 *    declared target?
 * 2. Does the host resolve to an address the target declared?
 * 3. Is the path inside the navigation allowlist?
 *
 * The third question is why `POST /__test__/reset` is out of reach of a run:
 * the path allowlist in `src/domain/targets/allowlist.ts` does not list it,
 * and a route that is not listed is not reachable (D-024).
 *
 * A DNS failure is a refusal, never a pass — "fail closed".
 */
export async function validateTargetUrl(
  url: string,
  target: TargetDeclaration = DEMO_TARGET,
): Promise<UrlVerdict> {
  const shape = checkUrlShape(url, target)
  if (!shape.ok) return shape

  const host = new URL(url).hostname

  let addresses: string[]
  try {
    addresses = await resolveHost(host)
  } catch (error) {
    // A name that does not resolve is not a policy refusal — it is a fact
    // about the connection. The two are reported apart, because only one of
    // them means the thing under test was never reached (D-037).
    return {
      ok: false,
      code: 'TARGET_UNREACHABLE',
      reason: `the host "${host}" could not be resolved: ${(error as Error).message}`,
    }
  }

  const resolved = checkResolvedAddresses(addresses, target)
  if (!resolved.ok) return resolved

  const parsed = new URL(url)
  const path = `${parsed.pathname}${parsed.search}`
  const permitted = checkPath(path, target)
  if (!permitted.ok) return permitted

  return { ok: true }
}
