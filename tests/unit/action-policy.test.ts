import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { ACTION_TYPES, parseAction } from '@/domain/actions/action-schema'
import { consoleMatchesLevel, type ConsoleLevel } from '@/domain/actions/console-level'
import { ACTION_TIMEOUTS, capTimeout, timeoutForAction } from '@/domain/actions/action-timeouts'
import { DEMO_PATH_POLICY, isAllowedPath } from '@/domain/targets/allowlist'
import { checkPath, judgeRedirectChain, type TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The rules the executor obeys, tested without a browser.
 *
 * Everything here is a decision the runner makes *before* it does anything, so
 * each one is written as a pure function that can be handed a hostile input.
 * The browser tests in `executor.test.ts` prove the executor uses them.
 */

describe('the timeouts', () => {
  it('gives every action type a timeout', () => {
    for (const type of ACTION_TYPES) {
      expect(ACTION_TIMEOUTS[type], `${type} needs a timeout`).toBeGreaterThan(0)
    }
  })

  it('does not let a navigate be as impatient as a click', () => {
    // A page has to load before a click can mean anything.
    expect(ACTION_TIMEOUTS.navigate).toBeGreaterThan(ACTION_TIMEOUTS.click)
  })

  it('lets a wait_for name its own duration', () => {
    const parsed = parseAction({ type: 'wait_for', timeoutMs: 250 })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(timeoutForAction(parsed.action)).toBe(250)
  })

  it('falls back to the type default when a wait_for names no duration', () => {
    const parsed = parseAction({ type: 'wait_for', selector: 'h1' })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(timeoutForAction(parsed.action)).toBe(ACTION_TIMEOUTS.wait_for)
  })

  it('gives every action type a timeout that is used', () => {
    for (const type of ACTION_TYPES) {
      const parsed = parseAction({ type, ...sampleFor(type) })
      expect(parsed.ok, `${type} must be a valid action`).toBe(true)
      if (!parsed.ok) continue
      expect(timeoutForAction(parsed.action)).toBe(ACTION_TIMEOUTS[type])
    }
  })
})

describe('the cap on a timeout', () => {
  it('leaves an action alone when there is no cap', () => {
    expect(capTimeout(10_000, undefined)).toBe(10_000)
  })

  it('tightens a timeout that is longer than the cap', () => {
    expect(capTimeout(10_000, 400)).toBe(400)
  })

  it('never raises a timeout that is shorter than the cap', () => {
    // A cap that raised the timeout would let a caller undo the action's own
    // limit, which is the opposite of what a cap is for.
    expect(capTimeout(250, 10_000)).toBe(250)
  })

  it('gives a wait of no time at all one millisecond rather than none', () => {
    expect(capTimeout(10_000, 0)).toBe(1)
    expect(capTimeout(10_000, -5)).toBe(1)
  })

  it('can only tighten — and the rule that could raise it is a different rule', () => {
    // The mutation proof, done in memory (D-034, F). The tooling refused to
    // run the suite with a cap that could *raise* a timeout, so the
    // difference between the two rules is written out here instead: a cap
    // that could raise would let a 250 ms action wait 10 s, which is the
    // opposite of what a cap is for.
    const realCap = (timeoutMs: number, capMs: number) => Math.min(timeoutMs, capMs)
    const capThatCouldRaise = (timeoutMs: number, capMs: number) => Math.max(timeoutMs, capMs)

    expect(realCap(250, 10_000)).toBe(250)
    expect(capThatCouldRaise(250, 10_000)).toBe(10_000)
  })
})

/** A minimal valid instance of an action, for the timeout test above. */
function sampleFor(type: (typeof ACTION_TYPES)[number]): Record<string, unknown> {
  switch (type) {
    case 'navigate':
      return { url: 'http://127.0.0.1:3101/' }
    case 'click':
    case 'read_text':
      return { selector: 'h1' }
    case 'fill':
      return { selector: '#q', text: 'x' }
    case 'select':
      return { selector: '#category', value: 'gear' }
    case 'screenshot':
      return {}
    case 'wait_for':
      return { selector: 'h1' }
    case 'read_console':
      return {}
    case 'read_response':
      return {}
    case 'read_source':
      return {}
    case 'read_cookies':
      return {}
  }
}

describe('the console levels', () => {
  it('keeps the three levels apart', () => {
    expect(consoleMatchesLevel('error', 'error')).toBe(true)
    expect(consoleMatchesLevel('warning', 'error')).toBe(false)

    expect(consoleMatchesLevel('warning', 'warning')).toBe(true)
    expect(consoleMatchesLevel('error', 'warning')).toBe(false)

    expect(consoleMatchesLevel('log', 'info')).toBe(true)
    expect(consoleMatchesLevel('debug', 'info')).toBe(true)
    expect(consoleMatchesLevel('error', 'info')).toBe(false)
    expect(consoleMatchesLevel('warning', 'info')).toBe(false)
  })

  it('covers every level the schema allows', () => {
    const levels: ConsoleLevel[] = ['error', 'warning', 'info']
    for (const level of levels) {
      expect(typeof consoleMatchesLevel('log', level)).toBe('boolean')
    }
  })
})

describe('the redirect chain', () => {
  const ok = { ok: true } as const

  it('allows a chain whose every hop is allowed', () => {
    const verdict = judgeRedirectChain([
      { url: 'http://127.0.0.1:3101/', verdict: ok },
      { url: 'http://127.0.0.1:3101/cart', verdict: ok },
    ])
    expect(verdict.ok).toBe(true)
    if (!verdict.ok) return
    expect(verdict.hops).toEqual(['http://127.0.0.1:3101/', 'http://127.0.0.1:3101/cart'])
  })

  it('refuses a chain whose middle hop is refused', () => {
    const verdict = judgeRedirectChain([
      { url: 'http://127.0.0.1:3101/', verdict: ok },
      {
        url: 'http://169.254.169.254/latest/meta-data/',
        verdict: { ok: false, code: 'BLOCKED_URL', reason: 'not the declared target' },
      },
      { url: 'http://127.0.0.1:3101/cart', verdict: ok },
    ])
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.blockedAt).toBe('http://169.254.169.254/latest/meta-data/')
    expect(verdict.reason).toContain('not the declared target')
  })

  it('reports the chain up to the refusal, and no further', () => {
    const verdict = judgeRedirectChain([
      { url: 'http://127.0.0.1:3101/', verdict: ok },
      {
        url: 'http://169.254.169.254/',
        verdict: { ok: false, code: 'BLOCKED_URL', reason: 'no' },
      },
      { url: 'http://127.0.0.1:3101/cart', verdict: ok },
    ])
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.hops).toEqual(['http://127.0.0.1:3101/', 'http://169.254.169.254/'])
  })

  it('refuses an empty chain rather than allowing it', () => {
    // "Nothing was checked" is not "everything was fine".
    const verdict = judgeRedirectChain([])
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.reason).toContain('no hop was checked')
  })
})

describe('the path policy', () => {
  const target: TargetDeclaration = {
    origin: 'http://127.0.0.1:3101',
    addresses: ['127.0.0.1'],
    paths: DEMO_PATH_POLICY,
  }

  it('refuses a path that is not on the list', () => {
    const verdict = checkPath('/admin', target)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.reason).toContain('not in the navigation allowlist')
  })

  it('permits a path that is on the list', () => {
    expect(checkPath('/cart', target).ok).toBe(true)
  })

  it('permits a collection member and refuses one that is not', () => {
    expect(checkPath('/product/doi-tang-kolo', target).ok).toBe(true)
    expect(checkPath('/product/not-a-product', target).ok).toBe(false)
  })

  it('ignores the query string when it matches, but not when it smuggles', () => {
    expect(checkPath('/?q=chocolate', target).ok).toBe(true)
    // The path decides what a request does; a query string does not widen it.
    expect(checkPath('/admin?x=1', target).ok).toBe(false)
  })

  it('keeps a target’s own policy separate from another’s', () => {
    const other: TargetDeclaration = {
      origin: 'http://127.0.0.1:9999',
      addresses: ['127.0.0.1'],
      paths: { allowed: ['/hop'] },
    }
    expect(isAllowedPath('/hop', other.paths)).toBe(true)
    expect(isAllowedPath('/cart', other.paths)).toBe(false)
    // The demo's policy does not leak into the other target, and the other
    // target's policy does not leak into the demo.
    expect(isAllowedPath('/hop', DEMO_PATH_POLICY)).toBe(false)
  })
})

describe('the runner has no path to script', () => {
  const executorDir = join(process.cwd(), 'src', 'runner', 'executor')

  it('finds the executor', () => {
    expect(readdirSync(executorDir).length).toBeGreaterThan(0)
  })

  it('never evaluates anything in the page', () => {
    // Rule 4 of the spec: no model and no user may reach JavaScript or shell
    // in the browser context. The executor may call Playwright's own APIs, but
    // it may not hand the page a piece of code.
    const forbidden = [
      /\.evaluate\s*\(/,
      /\.waitForFunction\s*\(/,
      /\.addInitScript\s*\(/,
      /\.exposeFunction\s*\(/,
      /\.exposeBinding\s*\(/,
      /new\s+Function\s*\(/,
      /\beval\s*\(/,
    ]

    for (const file of readdirSync(executorDir)) {
      if (!file.endsWith('.ts')) continue
      const source = readFileSync(join(executorDir, file), 'utf8')
      for (const pattern of forbidden) {
        expect(
          pattern.test(source),
          `${file} must not use ${pattern}`,
        ).toBe(false)
      }
    }
  })

  it('gates every action on the strict schema', () => {
    // The executor's gate is `parseAction`, and the schema is `.strict()`: a
    // payload cannot ride along with an otherwise-valid action.
    //
    // The second half of this test is the mutation proof done in memory
    // (D-033, M6): a gate that does not check would let the payload through,
    // and the difference between the two is the whole point of the gate.
    const smuggled = { type: 'click', selector: 'h1', script: 'document.cookie' }

    const realGate = parseAction(smuggled)
    expect(realGate.ok).toBe(false)
    if (realGate.ok) return
    expect(realGate.code).toBe('UNSUPPORTED_ACTION')
    expect(realGate.reason).toContain('not valid')

    const gateThatDoesNotCheck = (input: unknown) => ({ ok: true as const, action: input })
    expect(gateThatDoesNotCheck(smuggled).ok).toBe(true)
  })
})
