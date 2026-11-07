/**
 * What "isolated" means for a run's browser context.
 *
 * The navigation guard (spec §9 rule 5) keeps a run *inside* the allowlist.
 * This module is about the other half of the sandbox: two runs must not see
 * each other.
 *
 * The threat is mundane, which is exactly why it gets underestimated. A
 * context that carries a cookie from the previous run turns the next run's
 * findings into a story about the previous run: "the site was signed in" when
 * the agent never signed in, "the cart had three items" when the agent
 * bought nothing. A finding that cannot be reproduced from a clean browser is
 * not a finding — it is a ghost. And the report has to be defensible, so the
 * evidence has to come from a browser whose state the runner can account for.
 *
 * So the rules are written twice, deliberately:
 *
 *  - as a contract (`RUN_ISOLATION_REQUIREMENTS`), saying what must be true,
 *    in words the report and the UI can quote;
 *  - as checks (`findPolicyBreaches`, `findFreshnessBreaches`,
 *    `findSharedState`), which look at what a context actually holds and say
 *    whether the contract holds.
 *
 * A contract with no check is a comment. Every check here is written so that
 * it can fail — the tests feed each rule a context that breaks it and insist
 * on the breach being reported.
 *
 * Deliberately framework-free: no Playwright, no I/O, no framework imports.
 * The runner fills in the observations; this module decides what they mean.
 */

/** One clause of the isolation contract. */
export type IsolationRequirement = {
  /** A short, stable name — quoted in reports and in failure messages. */
  id: IsolationRequirementId
  /** What must be true, in words a player can read. */
  rule: string
}

export type IsolationRequirementId =
  /** The context is ephemeral; no profile directory is shared with anyone. */
  | 'ephemeral_context'
  /** No state is restored: no cookie, no localStorage, no IndexedDB. */
  | 'no_storage_state'
  /** A run owns one context, and no context is ever handed to two runs. */
  | 'one_context_per_run'
  /** No device permission is granted. */
  | 'no_permissions'
  /** A service worker must not serve a later run from its cache. */
  | 'service_workers_blocked'
  /** No credential is inherited from the environment. */
  | 'no_inherited_credentials'
  /**
   * The context holds nothing but the world's cookie (D-079).
   *
   * One exception to "nothing at all", and it is an exception with a name: the
   * run is standing in a particular **shop**, and the world's cookie is what
   * says which one. Every other cookie, every storage entry and every worker
   * is still a breach.
   */
  | 'only_the_world_cookie'

/**
 * The contract, in full.
 *
 * Kept as data rather than as prose in a comment so that it can be counted,
 * quoted and compared: a rule that is not listed here is not enforced by
 * anything.
 */
export const RUN_ISOLATION_REQUIREMENTS: readonly IsolationRequirement[] = [
  {
    id: 'ephemeral_context',
    rule: 'the browser context is ephemeral — no profile directory on disk, shared with nobody',
  },
  {
    id: 'no_storage_state',
    rule: 'no state is restored from anywhere: no cookie, no localStorage, no IndexedDB',
  },
  {
    id: 'one_context_per_run',
    rule: 'a run owns exactly one browser context, and no context is handed to two runs',
  },
  {
    id: 'no_permissions',
    rule: 'no device permission is granted to the context',
  },
  {
    id: 'service_workers_blocked',
    rule: 'service workers are blocked, so a worker cannot answer a later run from its cache',
  },
  {
    id: 'no_inherited_credentials',
    rule: 'no credential is inherited from the environment — no header, no proxy',
  },
  {
    id: 'only_the_world_cookie',
    rule:
      "the context holds nothing but the world's cookie — no credential, no storage, " +
      'no state from anywhere else',
  },
]

/**
 * How a context is allowed to be created.
 *
 * The runner builds one of these, checks it with `findPolicyBreaches`, and
 * only then opens the context. Checking the *intent* before the fact is what
 * makes the failure loud: a policy that says `serviceWorkers: 'allow'` is
 * refused before a browser is even asked.
 */
export type ContextCreationPolicy = {
  /**
   * `ephemeral` is an in-memory profile that belongs to this context alone.
   * `persistent` is a directory on disk — and a directory on disk is shared
   * state by definition: the second run that opens it finds the first run's
   * cookies.
   */
  profile: 'ephemeral' | 'persistent'
  /** `none` means nothing is restored. `restored` means state is carried in. */
  storageState: 'none' | 'restored'
  /** Whether a service worker may register and answer later requests. */
  serviceWorkers: 'block' | 'allow'
  /** Device permissions granted to the context. Empty means none. */
  permissions: readonly string[]
  /** Headers added to every request. Empty means none. */
  extraHTTPHeaders: Readonly<Record<string, string>>
  /** Whether a proxy is inherited from the environment. */
  proxy: 'none' | 'inherited'
}

/**
 * The policy every run's context is created with.
 *
 * Every field is at its strictest setting, and the strictness is the point:
 * a run is a probe of somebody else's site, so it needs nothing that the site
 * did not hand it during the run.
 */
export const RUN_CONTEXT_POLICY: ContextCreationPolicy = {
  profile: 'ephemeral',
  storageState: 'none',
  serviceWorkers: 'block',
  permissions: [],
  extraHTTPHeaders: {},
  proxy: 'none',
}

/**
 * A value's fingerprint — a short, non-reversible digest.
 *
 * Isolation has to compare values (two cookies with the same name but
 * different values are *not* shared state), but a cookie value can be a
 * session credential. So the comparison is made on a digest: it can tell two
 * values apart without ever holding the value itself. A digest cannot be
 * replayed, so it is safe to put in a log or a report — and the credential
 * itself never leaves the browser.
 */
export type StateFingerprint = {
  /** The name of the cookie or storage key. */
  name: string
  /** A short digest of the value. Never the value. */
  fingerprint: string
}

/** A cookie, identified well enough to compare it with another. */
export type CookieFingerprint = StateFingerprint & {
  /** The domain the cookie belongs to. */
  domain: string
}

/**
 * What a context holds.
 *
 * This is the observation the checks read. It carries fingerprints rather
 * than values, so it can be stored, compared and logged without carrying a
 * credential.
 */
export type IsolationSnapshot = {
  /** The context's cookies. */
  cookies: readonly CookieFingerprint[]
  /** The context's localStorage, per origin. */
  localStorage: readonly { origin: string; entries: readonly StateFingerprint[] }[]
  /** How many service workers are registered. */
  serviceWorkers: number
  /** How many pages are open. */
  pages: number
}

/**
 * Something that is wrong with a context's isolation.
 *
 * Every breach says what was wrong in words, because these end up in a run
 * report that a player reads.
 */
export type IsolationBreach = {
  kind: 'policy' | 'cookie' | 'local_storage' | 'service_worker' | 'page'
  /** What was wrong, in words. */
  detail: string
}

/**
 * Check a creation policy against the contract.
 *
 * This is the check that fails *before* a browser is involved, so a policy
 * that would create a leaky context never gets the chance.
 */
export function findPolicyBreaches(policy: ContextCreationPolicy): IsolationBreach[] {
  const breaches: IsolationBreach[] = []

  if (policy.profile !== 'ephemeral') {
    breaches.push({
      kind: 'policy',
      detail:
        'the context would use a persistent profile directory, which is shared state by ' +
        'definition — a later run would find this run\'s cookies there',
    })
  }

  if (policy.storageState !== 'none') {
    breaches.push({
      kind: 'policy',
      detail: 'the context would restore storage state, carrying cookies and storage into the run',
    })
  }

  if (policy.serviceWorkers !== 'block') {
    breaches.push({
      kind: 'policy',
      detail: 'the context would allow service workers, so a worker could answer a later run from its cache',
    })
  }

  if (policy.permissions.length > 0) {
    breaches.push({
      kind: 'policy',
      detail: `the context would grant ${policy.permissions.length} device permission(s): ${policy.permissions.join(', ')}`,
    })
  }

  const headerNames = Object.keys(policy.extraHTTPHeaders)
  if (headerNames.length > 0) {
    breaches.push({
      kind: 'policy',
      detail: `the context would add ${headerNames.length} header(s) to every request: ${headerNames.join(', ')}`,
    })
  }

  if (policy.proxy !== 'none') {
    breaches.push({
      kind: 'policy',
      detail: 'the context would inherit a proxy from the environment',
    })
  }

  return breaches
}

/**
 * Check that a context is *fresh* — that it holds nothing at all.
 *
 * Meant to be called on a context that has just been created, before the run
 * has opened a page or done anything. Anything it finds is state that came
 * from somewhere else, which is the whole thing this module exists to
 * prevent.
 */
export function findFreshnessBreaches(snapshot: IsolationSnapshot): IsolationBreach[] {
  const breaches: IsolationBreach[] = []

  for (const cookie of snapshot.cookies) {
    breaches.push({
      kind: 'cookie',
      detail: `the context already held a cookie named "${cookie.name}" for ${cookie.domain}`,
    })
  }

  for (const origin of snapshot.localStorage) {
    if (origin.entries.length > 0) {
      breaches.push({
        kind: 'local_storage',
        detail: `the context already held ${origin.entries.length} localStorage entr(y/ies) at ${origin.origin}`,
      })
    }
  }

  if (snapshot.serviceWorkers > 0) {
    breaches.push({
      kind: 'service_worker',
      detail: `the context already had ${snapshot.serviceWorkers} service worker(s) registered`,
    })
  }

  if (snapshot.pages > 0) {
    breaches.push({
      kind: 'page',
      detail: `the context already had ${snapshot.pages} page(s) open`,
    })
  }

  return breaches
}

/**
 * The one cookie a run's context is given, described well enough to compare.
 *
 * It is the **world's name** (D-079): which shop the run is standing in. It is
 * compared by digest, because a world's name is a capability — whoever holds it
 * can read that shop's basket, its accounts and its orders — and a capability
 * has no business being written down.
 */
export type SeededCookie = {
  /** The cookie's name. */
  name: string
  /** The domain the cookie belongs to. */
  domain: string
  /** The path the cookie is scoped to. */
  path: string
  /** A digest of the cookie's value. Never the value. */
  fingerprint: string
}

/**
 * Check that a **seeded** context holds the seed and nothing else.
 *
 * This is the second half of the emptiness check, and it is the half that
 * knows about the world's cookie. `findFreshnessBreaches` says a context that
 * has just been created must hold **nothing**; this one says a context that
 * has just been **seeded** must hold **exactly the world's cookie** — the one
 * it was given, for the target it was given for, and nothing else.
 *
 * Both directions matter. A context that never got the cookie is a run that
 * is standing in a shop nobody chose, and the store will name a new one for it
 * — so the run would be in a different world from the one its chain belongs
 * to, and it would find nothing. A context that got a cookie *as well* is a
 * context that is carrying somebody else's state, which is the whole thing
 * this module exists to prevent.
 */
export function findSeedBreaches(
  snapshot: IsolationSnapshot,
  seed: SeededCookie,
): IsolationBreach[] {
  const breaches: IsolationBreach[] = []

  const isSeed = (cookie: CookieFingerprint): boolean =>
    cookie.name === seed.name &&
    cookie.domain === seed.domain &&
    cookie.fingerprint === seed.fingerprint

  if (!snapshot.cookies.some(isSeed)) {
    breaches.push({
      kind: 'cookie',
      detail:
        `the context does not hold the cookie named "${seed.name}" for ${seed.domain} — ` +
        'the run is not standing in the world it was given',
    })
  }

  for (const cookie of snapshot.cookies) {
    if (isSeed(cookie)) continue
    breaches.push({
      kind: 'cookie',
      detail:
        `the context holds a cookie named "${cookie.name}" for ${cookie.domain}, ` +
        'which is not the world\'s cookie',
    })
  }

  for (const origin of snapshot.localStorage) {
    if (origin.entries.length > 0) {
      breaches.push({
        kind: 'local_storage',
        detail: `the context already held ${origin.entries.length} localStorage entr(y/ies) at ${origin.origin}`,
      })
    }
  }

  if (snapshot.serviceWorkers > 0) {
    breaches.push({
      kind: 'service_worker',
      detail: `the context already had ${snapshot.serviceWorkers} service worker(s) registered`,
    })
  }

  if (snapshot.pages > 0) {
    breaches.push({
      kind: 'page',
      detail: `the context already had ${snapshot.pages} page(s) open`,
    })
  }

  return breaches
}

/**
 * Do two runs share any state?
 *
 * Two cookies with the same name but different values are *not* shared state
 * — a session that each run established for itself is exactly what should
 * happen. So the comparison is on the value's fingerprint, not on the name.
 *
 * This is the check that answers the question the isolation test asks: after
 * one run has signed in, does the next run inherit that session?
 */
export function findSharedState(
  first: IsolationSnapshot,
  second: IsolationSnapshot,
): IsolationBreach[] {
  const breaches: IsolationBreach[] = []

  // **The separator is a NUL, written `\0` so that this file stays text.**
  // A cookie's name and the domain it belongs to are joined into one key, and
  // without a separator `"ab" + "c"` and `"a" + "bc"` would be one key and two
  // cookies. NUL is the one character that can be in neither a cookie's name
  // nor a domain — and it is written as an escape, because a **raw NUL byte
  // in a source file makes every tool that reads text skip the file**: `grep`
  // reports it as binary and moves on, and `git diff` shows "binary files
  // differ". A file nobody can read is a file nobody audits, and that is how a
  // stale decision number survived an audit of this very file.
  const secondCookies = new Map(
    second.cookies.map((cookie) => [`${cookie.name}\0${cookie.domain}`, cookie.fingerprint]),
  )
  for (const cookie of first.cookies) {
    const match = secondCookies.get(`${cookie.name}\0${cookie.domain}`)
    if (match !== undefined && match === cookie.fingerprint) {
      breaches.push({
        kind: 'cookie',
        detail: `both runs hold the same cookie "${cookie.name}" for ${cookie.domain} — the second run inherited the first run's session`,
      })
    }
  }

  const secondStorage = new Map<string, Map<string, string>>()
  for (const origin of second.localStorage) {
    secondStorage.set(
      origin.origin,
      new Map(origin.entries.map((entry) => [entry.name, entry.fingerprint])),
    )
  }
  for (const origin of first.localStorage) {
    const entries = secondStorage.get(origin.origin)
    if (!entries) continue
    for (const entry of origin.entries) {
      if (entries.get(entry.name) === entry.fingerprint) {
        breaches.push({
          kind: 'local_storage',
          detail: `both runs hold the same localStorage entry "${entry.name}" at ${origin.origin}`,
        })
      }
    }
  }

  return breaches
}
