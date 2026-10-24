import { describe, expect, it } from 'vitest'

import {
  ACTION_TYPES,
  parseAction,
  parsePlan,
  type Action,
} from '@/domain/actions/action-schema'

/**
 * The action schema — the only thing a run may execute (spec §9 rule 4).
 *
 * The property being defended is not "bad input is rejected" but "there is no
 * door in the schema". A schema that accepted an `evaluate` action, or an
 * extra `script` key on a `click`, would be a door: a plan would carry code
 * into the browser and the runner would have no way to refuse it.
 *
 * So these tests do not check that one bad action fails. They check that
 * *every* way of smuggling code fails, and that the permitted actions are
 * still permitted — a schema that rejects everything is not a safe schema, it
 * is a broken one.
 */
describe('the action schema', () => {
  it('permits exactly the actions the spec names', () => {
    expect([...ACTION_TYPES]).toEqual([
      'navigate',
      'click',
      'fill',
      'select',
      'read_text',
      'screenshot',
      'wait_for',
      'read_console',
      'read_response',
      'read_source',
      'read_cookies',
    ])
  })

  it('accepts each permitted action with its smallest valid form', () => {
    const minimal: Record<string, unknown>[] = [
      { type: 'navigate', url: 'http://127.0.0.1:3101/cart' },
      { type: 'click', selector: '#add-to-cart' },
      { type: 'fill', selector: '#qty', text: '2' },
      { type: 'select', selector: '#weight', value: '250' },
      { type: 'read_text', selector: '.total' },
      { type: 'screenshot' },
      { type: 'wait_for', selector: '.total' },
      { type: 'wait_for', timeoutMs: 500 },
      { type: 'read_console' },
      { type: 'read_response' },
      { type: 'read_response', of: 'last' },
      { type: 'read_source' },
      { type: 'read_source', contains: 'admin' },
      { type: 'read_cookies' },
    ]

    for (const action of minimal) {
      const parsed = parseAction(action)
      expect(parsed.ok, `${JSON.stringify(action)} should be permitted`).toBe(true)
    }
  })

  it('refuses an action type outside the permitted set', () => {
    const parsed = parseAction({ type: 'evaluate', script: 'alert(1)' })

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.code).toBe('UNSUPPORTED_ACTION')
    expect(parsed.attemptedType).toBe('evaluate')
    expect(parsed.reason).toContain('not one of the permitted actions')
  })

  it('refuses an action that carries code in an extra key', () => {
    // The smuggling case: the action is one of the permitted ones, and the
    // payload is attached to it. A schema that is not strict accepts this.
    const smuggle = [
      { type: 'click', selector: '#x', script: 'process.exit(1)' },
      { type: 'read_text', selector: '#x', evaluate: 'fetch("http://evil")' },
      { type: 'screenshot', js: '1' },
      { type: 'navigate', url: 'http://127.0.0.1:3101/', onLoad: 'steal()' },
      { type: 'wait_for', timeoutMs: 10, code: 'while(true){}' },
      // The three observation actions are doors too: a plan must not be able
      // to attach a payload to a `read_source` and have the runner look at it.
      { type: 'read_response', script: '1' },
      { type: 'read_source', evaluate: '1' },
      { type: 'read_cookies', onRead: 'steal()' },
    ]

    for (const action of smuggle) {
      const parsed = parseAction(action)
      expect(parsed.ok, `${JSON.stringify(action)} must be refused`).toBe(false)
      if (parsed.ok) continue
      expect(parsed.code).toBe('UNSUPPORTED_ACTION')
    }
  })

  it('refuses an action whose arguments are missing or wrong', () => {
    const broken: unknown[] = [
      { type: 'click' },
      { type: 'click', selector: '' },
      { type: 'fill', selector: '#x' },
      { type: 'select', selector: '#x' },
      { type: 'read_text' },
      { type: 'navigate', url: '' },
      { type: 'navigate' },
      { type: 'wait_for' },
      { type: 'read_console', level: 'shout' },
      { type: 'screenshot', label: 'x'.repeat(200) },
      { type: 'read_response', of: 'everything' },
      { type: 'read_source', contains: '' },
      { type: 'read_source', maxLength: 0 },
      { type: 'read_source', maxLength: 200_001 },
      { type: 'read_cookies', domain: 'x'.repeat(256) },
    ]

    for (const action of broken) {
      const parsed = parseAction(action)
      expect(parsed.ok, `${JSON.stringify(action)} must be refused`).toBe(false)
      if (parsed.ok) continue
      expect(parsed.code).toBe('UNSUPPORTED_ACTION')
    }
  })

  it('refuses something that is not an action at all', () => {
    for (const value of [null, undefined, 'click', 42, [], { noType: true }]) {
      const parsed = parseAction(value)
      expect(parsed.ok, `${JSON.stringify(value)} must be refused`).toBe(false)
      if (parsed.ok) continue
      expect(parsed.code).toBe('UNSUPPORTED_ACTION')
    }
  })
})

describe('a plan', () => {
  it('is a list of permitted actions', () => {
    const parsed = parsePlan([
      { type: 'navigate', url: 'http://127.0.0.1:3101/product/doi-tang-kolo' },
      { type: 'click', selector: 'button' },
      { type: 'read_text', selector: '.total' },
    ])

    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.actions).toHaveLength(3)
    expect(parsed.actions[0]?.type).toBe('navigate')
  })

  it('is refused as a whole when one action is not permitted', () => {
    // Not "the first two run and then it stops". A run either executes a plan
    // that was entirely permitted, or executes none of it.
    const parsed = parsePlan([
      { type: 'navigate', url: 'http://127.0.0.1:3101/cart' },
      { type: 'evaluate', script: 'alert(1)' },
    ])

    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.code).toBe('UNSUPPORTED_ACTION')
    expect(parsed.reason).toContain('action 2')
  })

  it('is refused when it is not a list', () => {
    expect(parsePlan({ type: 'click', selector: '#x' }).ok).toBe(false)
    expect(parsePlan('navigate').ok).toBe(false)
  })
})

describe('the action type is what the executor switches on', () => {
  it('every action carries one of the permitted types', () => {
    const actions: Action[] = [
      { type: 'navigate', url: 'http://127.0.0.1:3101/' },
      { type: 'click', selector: '#x' },
      { type: 'fill', selector: '#x', text: '1' },
      { type: 'select', selector: '#x', value: '1' },
      { type: 'read_text', selector: '#x' },
      { type: 'screenshot' },
      { type: 'wait_for', timeoutMs: 1 },
      { type: 'read_console' },
      { type: 'read_response' },
      { type: 'read_source' },
      { type: 'read_cookies' },
    ]

    for (const action of actions) {
      expect(ACTION_TYPES).toContain(action.type)
    }
  })
})
