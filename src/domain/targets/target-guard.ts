import { classifyAddress, isBlockedAddress } from './address-range'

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
}

/** Why a URL was refused. */
export type UrlVerdict =
  | { ok: true }
  | {
      ok: false
      code: 'BLOCKED_URL'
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
