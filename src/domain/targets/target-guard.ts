import { classifyAddress, isBlockedAddress } from './address-range'
import { isAllowedPath, type PathPolicy } from './allowlist'

/**
 * May a run go to this URL?
 *
 * Spec §9 rule 5, in two halves:
 *
 * 1. **The allowlist half** — the run may only touch the target it was
 *    given. Not "a target like it", not "the same host on another port", not
 *    "the same address written as a name": the *origin* must be the declared
 *    one, compared as a whole.
 * 2. **The SSRF half** — every address the host resolves to must be one the
 *    target declared. A hostname that resolves somewhere private is refused,
 *    and a redirect is re-checked with the same rules (the runner calls this
 *    again after every hop).
 *
 * The demo store lives on `127.0.0.1`, which the general rule blocks. The
 * exemption is a *declaration* — the target says which addresses it is at —
 * and it is narrow on purpose: exactly the addresses named, no more. That is
 * why `127.0.0.2` is refused while `127.0.0.1` is allowed.
 *
 * Pure: it takes addresses as data and never resolves anything itself.
 * `src/runner/` does the lookup and hands the result here.
 */

/** What a run is allowed to touch. */
export type TargetDeclaration = {
  /** The origin, e.g. `http://127.0.0.1:3101`. */
  origin: string
  /**
   * The addresses the target is declared to live at. Anything else is
   * refused, even when it is also loopback.
   */
  addresses: readonly string[]
  /**
   * Which of the target's own paths a run may touch.
   *
   * The target declares this rather than the guard, because "which pages of
   * this shop may the run visit" is a fact about the shop. A route that is
   * not listed is unreachable — that is how the demo's reset endpoint stays
   * out of a run's reach (D-024).
   */
  paths: PathPolicy
}

/** Why a URL was refused. */
export type UrlVerdict =
  | { ok: true }
  | {
      ok: false
      /**
       * Why the URL was refused.
       *
       * The two are not the same thing, and the difference decides what the
       * run may claim afterwards:
       *
       * - `BLOCKED_URL` is a **policy** refusal: the run was not allowed to go
       *   there. Nothing is wrong with the target.
       * - `TARGET_UNREACHABLE` is a **fact about the connection**: the host
       *   could not be resolved. The target could not be reached, so nothing
       *   about it was tested.
       */
      code: 'BLOCKED_URL' | 'TARGET_UNREACHABLE'
      /** The reason, in words a report can quote. */
      reason: string
      /** The class of the address that caused the refusal, when it was one. */
      addressClass?: string
    }

/** Only http and https are schemes a browser may be sent to. */
const ALLOWED_SCHEMES = new Set(['http:', 'https:'])

/**
 * Check a URL's *shape*: is it a URL, is the scheme one a browser may be
 * sent to, and is it the declared target?
 *
 * `file:`, `gopher:`, `data:` and `javascript:` are refused here, before any
 * DNS is touched.
 */
export function checkUrlShape(url: string, target: TargetDeclaration): UrlVerdict {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return { ok: false, code: 'BLOCKED_URL', reason: `"${url}" is not a URL` }
  }

  if (!ALLOWED_SCHEMES.has(parsed.protocol)) {
    return {
      ok: false,
      code: 'BLOCKED_URL',
      reason: `the scheme "${parsed.protocol}" is not one a browser may be sent to`,
    }
  }

  if (parsed.origin !== target.origin) {
    return {
      ok: false,
      code: 'BLOCKED_URL',
      reason: `${parsed.origin} is not the declared target ${target.origin}`,
    }
  }

  return { ok: true }
}

/**
 * Check the addresses a host resolved to.
 *
 * Every one of them must be an address the target declared. A host that
 * resolves to nothing is refused too — a name that does not resolve today may
 * resolve somewhere else tomorrow, and "fail closed" means refusing it now.
 */
export function checkResolvedAddresses(
  addresses: readonly string[],
  target: TargetDeclaration,
): UrlVerdict {
  if (addresses.length === 0) {
    return {
      ok: false,
      code: 'BLOCKED_URL',
      reason: 'the host resolved to no address at all',
    }
  }

  const declared = new Set(target.addresses.map((address) => address.toLowerCase()))

  for (const address of addresses) {
    if (declared.has(address.toLowerCase())) continue

    return {
      ok: false,
      code: 'BLOCKED_URL',
      reason: `the host resolves to ${address}, which is not an address the target declared`,
      addressClass: classifyAddress(address),
    }
  }

  return { ok: true }
}

/**
 * The general rule, for a target that is *not* on a declared address.
 *
 * Used by anything that must reach a public host: every address must be
 * public. The demo store does not use this — it uses the declaration above —
 * and that difference is the whole reason the demo can live on loopback
 * without the runner being allowed anywhere near loopback in general.
 */
export function checkPublicAddresses(addresses: readonly string[]): UrlVerdict {
  if (addresses.length === 0) {
    return {
      ok: false,
      code: 'BLOCKED_URL',
      reason: 'the host resolved to no address at all',
    }
  }

  for (const address of addresses) {
    if (isBlockedAddress(address)) {
      return {
        ok: false,
        code: 'BLOCKED_URL',
        reason: `the host resolves to ${address}, which is in a range a run may not reach`,
        addressClass: classifyAddress(address),
      }
    }
  }

  return { ok: true }
}

/**
 * Check a path against the target's own path policy.
 *
 * A path that is not listed is unreachable — not "allowed but uninteresting".
 * That is the rule that keeps `POST /__test__/reset` out of a run's reach
 * (D-024): the route exists, the URL is well formed, the origin is right, and
 * it is still refused.
 */
export function checkPath(path: string, target: TargetDeclaration): UrlVerdict {
  if (isAllowedPath(path, target.paths)) return { ok: true }

  return {
    ok: false,
    code: 'BLOCKED_URL',
    reason: `the path "${path}" is not in the navigation allowlist`,
  }
}

/** One hop of a redirect chain, and what the guard said about it. */
export type HopVerdict = {
  /** The URL of the hop. */
  url: string
  /** The guard's verdict for that URL. */
  verdict: UrlVerdict
}

/**
 * The verdict on a whole redirect chain.
 *
 * `hops` is the chain up to and including the hop that was refused — what
 * came *before* the refusal, which is the part a report needs.
 */
export type ChainVerdict =
  | { ok: true; hops: readonly string[] }
  | {
      ok: false
      hops: readonly string[]
      /** The URL that was refused. */
      blockedAt: string
      /** Why it was refused. */
      reason: string
      /**
       * Whether the chain was refused by policy or because the target could
       * not be reached.
       *
       * Carried through from the hop that was refused, because the two mean
       * different things afterwards: a policy refusal says the run was not
       * allowed to go there, and an unreachable target says the thing under
       * test was never reached.
       */
      code: 'BLOCKED_URL' | 'TARGET_UNREACHABLE'
    }

/**
 * Judge a redirect chain hop by hop.
 *
 * A chain is allowed only when *every* hop is allowed. One bad hop in the
 * middle of a chain is enough to refuse the whole chain: the browser would
 * have followed it, so the runner has to treat the chain as the navigation
 * the run asked for.
 *
 * The first refused hop is the one reported — the later hops are consequences
 * of it, and naming them would hide where the chain went wrong.
 */
export function judgeRedirectChain(hops: readonly HopVerdict[]): ChainVerdict {
  if (hops.length === 0) {
    // "Nothing was checked" is not "everything was fine". A chain with no hops
    // is not a chain, and the runner must not treat it as an approved
    // navigation.
    return {
      ok: false,
      hops: [],
      blockedAt: '',
      reason: 'the redirect chain was empty — no hop was checked',
      code: 'BLOCKED_URL',
    }
  }

  const seen: string[] = []

  for (const hop of hops) {
    seen.push(hop.url)
    if (!hop.verdict.ok) {
      return {
        ok: false,
        hops: seen,
        blockedAt: hop.url,
        reason: hop.verdict.reason,
        code: hop.verdict.code,
      }
    }
  }

  return { ok: true, hops: seen }
}
