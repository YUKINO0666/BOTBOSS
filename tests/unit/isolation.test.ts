import { describe, expect, it } from 'vitest'

import {
  findFreshnessBreaches,
  findPolicyBreaches,
  findSharedState,
  RUN_CONTEXT_POLICY,
  RUN_ISOLATION_REQUIREMENTS,
  type ContextCreationPolicy,
  type IsolationSnapshot,
} from '@/domain/runs/isolation'

/**
 * The rules of run isolation, with nothing else involved.
 *
 * The browser is not needed to test any of this — that is the point of
 * putting the decisions in `src/domain/runs/isolation.ts`. What the browser
 * proves, in `run-context-isolation.test.ts`, is that these rules hold against
 * a real site.
 *
 * Every rule below is fed a context that breaks it. A check that cannot fail
 * is not a check (spec §12 rule 9), so each case here asserts both that the
 * breach is reported *and* that a clean input is not.
 */

/** A snapshot of a context that holds nothing at all. */
const CLEAN: IsolationSnapshot = {
  cookies: [],
  localStorage: [],
  serviceWorkers: 0,
  pages: 0,
}

/** A cookie, identified by a digest of its value rather than by the value. */
function cookie(name: string, domain: string, value: string) {
  return { name, domain, fingerprint: `digest-of-${value}` }
}

describe('the isolation contract', () => {
  it('is not empty, and no rule is listed twice', () => {
    // A vacuity guard: an empty contract would pass every check below and
    // prove nothing.
    expect(RUN_ISOLATION_REQUIREMENTS.length).toBeGreaterThan(0)

    const ids = RUN_ISOLATION_REQUIREMENTS.map((requirement) => requirement.id)
    expect(new Set(ids).size).toBe(ids.length)

    for (const requirement of RUN_ISOLATION_REQUIREMENTS) {
      expect(requirement.rule.length).toBeGreaterThan(0)
    }
  })
})

describe('the creation policy', () => {
  it('breaks no rule as it stands', () => {
    expect(findPolicyBreaches(RUN_CONTEXT_POLICY)).toEqual([])
  })

  const broken: { name: string; policy: ContextCreationPolicy; mentions: string }[] = [
    {
      name: 'a persistent profile directory',
      policy: { ...RUN_CONTEXT_POLICY, profile: 'persistent' },
      mentions: 'persistent profile',
    },
    {
      name: 'restored storage state',
      policy: { ...RUN_CONTEXT_POLICY, storageState: 'restored' },
      mentions: 'storage state',
    },
    {
      name: 'allowed service workers',
      policy: { ...RUN_CONTEXT_POLICY, serviceWorkers: 'allow' },
      mentions: 'service workers',
    },
    {
      name: 'a granted device permission',
      policy: { ...RUN_CONTEXT_POLICY, permissions: ['geolocation'] },
      mentions: 'geolocation',
    },
    {
      name: 'an inherited header',
      policy: { ...RUN_CONTEXT_POLICY, extraHTTPHeaders: { Authorization: 'Bearer x' } },
      mentions: 'Authorization',
    },
    {
      name: 'an inherited proxy',
      policy: { ...RUN_CONTEXT_POLICY, proxy: 'inherited' },
      mentions: 'proxy',
    },
  ]

  for (const { name, policy, mentions } of broken) {
    it(`refuses ${name}`, () => {
      const breaches = findPolicyBreaches(policy)

      expect(breaches.length).toBe(1)
      expect(breaches[0]?.kind).toBe('policy')
      expect(breaches[0]?.detail).toContain(mentions)
    })
  }

  it('never quotes a header value back', () => {
    // A breach message ends up in a run report. A credential in an inherited
    // header must not be echoed into it.
    const breaches = findPolicyBreaches({
      ...RUN_CONTEXT_POLICY,
      extraHTTPHeaders: { Authorization: 'Bearer super-secret-value' },
    })

    expect(JSON.stringify(breaches)).not.toContain('super-secret-value')
  })
})

describe('a fresh context', () => {
  it('has no breaches when it holds nothing', () => {
    expect(findFreshnessBreaches(CLEAN)).toEqual([])
  })

  it('is not fresh when it holds a cookie', () => {
    const breaches = findFreshnessBreaches({
      ...CLEAN,
      cookies: [cookie('session', '127.0.0.1', 'abc')],
    })

    expect(breaches.length).toBe(1)
    expect(breaches[0]?.kind).toBe('cookie')
    expect(breaches[0]?.detail).toContain('session')
  })

  it('is not fresh when it holds localStorage', () => {
    const breaches = findFreshnessBreaches({
      ...CLEAN,
      localStorage: [{ origin: 'http://127.0.0.1:3101', entries: [{ name: 'cart', fingerprint: 'x' }] }],
    })

    expect(breaches.length).toBe(1)
    expect(breaches[0]?.kind).toBe('local_storage')
  })

  it('is not fresh when it holds a service worker', () => {
    const breaches = findFreshnessBreaches({ ...CLEAN, serviceWorkers: 1 })

    expect(breaches.length).toBe(1)
    expect(breaches[0]?.kind).toBe('service_worker')
  })

  it('is not fresh when a page is already open', () => {
    const breaches = findFreshnessBreaches({ ...CLEAN, pages: 1 })

    expect(breaches.length).toBe(1)
    expect(breaches[0]?.kind).toBe('page')
  })
})

describe('two runs', () => {
  it('share nothing when they share nothing', () => {
    const first: IsolationSnapshot = {
      ...CLEAN,
      cookies: [cookie('session', '127.0.0.1', 'run-one')],
    }
    const second: IsolationSnapshot = {
      ...CLEAN,
      cookies: [cookie('session', '127.0.0.1', 'run-two')],
    }

    expect(findSharedState(first, second)).toEqual([])
  })

  it('share a session when they hold the same cookie', () => {
    const first: IsolationSnapshot = {
      ...CLEAN,
      cookies: [cookie('session', '127.0.0.1', 'the-same-session')],
    }
    const second: IsolationSnapshot = {
      ...CLEAN,
      cookies: [cookie('session', '127.0.0.1', 'the-same-session')],
    }

    const breaches = findSharedState(first, second)

    expect(breaches.length).toBe(1)
    expect(breaches[0]?.kind).toBe('cookie')
    expect(breaches[0]?.detail).toContain('inherited')
  })

  it('do not share a cookie that merely has the same name', () => {
    // Two runs that each signed in for themselves have two sessions. That is
    // isolation working, not isolation failing.
    const first: IsolationSnapshot = {
      ...CLEAN,
      cookies: [cookie('session', '127.0.0.1', 'run-one')],
    }
    const second: IsolationSnapshot = {
      ...CLEAN,
      cookies: [cookie('session', '127.0.0.1', 'run-two')],
    }

    expect(findSharedState(first, second)).toEqual([])
  })

  it('do not share a cookie with the same name on another domain', () => {
    const first: IsolationSnapshot = {
      ...CLEAN,
      cookies: [cookie('session', '127.0.0.1', 'the-same-session')],
    }
    const second: IsolationSnapshot = {
      ...CLEAN,
      cookies: [cookie('session', 'example.com', 'the-same-session')],
    }

    expect(findSharedState(first, second)).toEqual([])
  })

  it('share localStorage when they hold the same entry', () => {
    const first: IsolationSnapshot = {
      ...CLEAN,
      localStorage: [
        { origin: 'http://127.0.0.1:3101', entries: [{ name: 'cart', fingerprint: 'same' }] },
      ],
    }
    const second: IsolationSnapshot = {
      ...CLEAN,
      localStorage: [
        { origin: 'http://127.0.0.1:3101', entries: [{ name: 'cart', fingerprint: 'same' }] },
      ],
    }

    const breaches = findSharedState(first, second)

    expect(breaches.length).toBe(1)
    expect(breaches[0]?.kind).toBe('local_storage')
  })

  it('do not share localStorage that holds different values', () => {
    const first: IsolationSnapshot = {
      ...CLEAN,
      localStorage: [
        { origin: 'http://127.0.0.1:3101', entries: [{ name: 'cart', fingerprint: 'one' }] },
      ],
    }
    const second: IsolationSnapshot = {
      ...CLEAN,
      localStorage: [
        { origin: 'http://127.0.0.1:3101', entries: [{ name: 'cart', fingerprint: 'two' }] },
      ],
    }

    expect(findSharedState(first, second)).toEqual([])
  })

  it('would notice a shared session if there were one', () => {
    // The detector is not vacuous: given two runs that do share a session, it
    // says so. Without this, "the two runs share nothing" would be a claim
    // nothing checks.
    const leaky = {
      ...CLEAN,
      cookies: [cookie('session', '127.0.0.1', 'shared')],
    }

    expect(findSharedState(leaky, leaky).length).toBeGreaterThan(0)
    expect(findSharedState(CLEAN, CLEAN)).toEqual([])
  })

  it('compares cookie values, not just their names', () => {
    // Why the comparison is on a fingerprint and not on the name: a run that
    // signs in for itself holds a cookie called "session", and so does the
    // next run. A comparator that looked at names alone would call that a
    // leak and every signed-in run would refuse the next one.
    //
    // The comparator below is the one that would be wrong. It is written out
    // here, in memory, so that the difference is visible without changing the
    // source under test.
    const nameOnly = (first: IsolationSnapshot, second: IsolationSnapshot) =>
      first.cookies.some((a) =>
        second.cookies.some((b) => b.name === a.name && b.domain === a.domain),
      )

    const first: IsolationSnapshot = {
      ...CLEAN,
      cookies: [cookie('session', '127.0.0.1', 'run-one')],
    }
    const second: IsolationSnapshot = {
      ...CLEAN,
      cookies: [cookie('session', '127.0.0.1', 'run-two')],
    }

    expect(nameOnly(first, second)).toBe(true)
    expect(findSharedState(first, second)).toEqual([])
  })
})
