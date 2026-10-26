import { describe, expect, it } from 'vitest'

import {
  boundText,
  formatActionLogEntry,
  MAX_LOGGED_TEXT,
  summariseAction,
  summariseOutcome,
  summariseUnparsedAction,
  type ActionLogEntry,
} from '@/domain/evidence/action-log'
import type { ActionOutcome } from '@/domain/actions/action-outcome'
import { fingerprint } from '@/runner/evidence/digest'

/**
 * What the action log says.
 *
 * The rule the PM set (D-036): **what the runner typed is never written down;
 * what the target said is.** These tests are that rule, stated as assertions
 * — and the mutations at the end are the proofs that the assertions can
 * actually fail.
 */

/** A digest the test can read. */
const fakeFingerprint = (value: string): string => `fp-${value.length}`

describe('the action log', () => {
  it('never writes down the text the runner typed', () => {
    const secret = 'hunter2-the-password'

    const logged = summariseAction({ type: 'fill', selector: '#password', text: secret }, fakeFingerprint)

    expect(logged.type).toBe('fill')
    expect(logged.selector).toBe('#password')
    // The text is gone; what is left is its length and a digest.
    expect(JSON.stringify(logged)).not.toContain(secret)
    expect(logged.typed?.length).toBe(secret.length)
    expect(logged.typed?.fingerprint).toBe(`fp-${secret.length}`)
  })

  it('gives the same digest for the same text and a different one for another', () => {
    const first = summariseAction({ type: 'fill', selector: '#a', text: 'same' }, fingerprint)
    const second = summariseAction({ type: 'fill', selector: '#b', text: 'same' }, fingerprint)
    const other = summariseAction({ type: 'fill', selector: '#a', text: 'different' }, fingerprint)

    expect(first.typed?.fingerprint).toBe(second.typed?.fingerprint)
    expect(first.typed?.fingerprint).not.toBe(other.typed?.fingerprint)
    expect(first.typed?.fingerprint).toMatch(/^[0-9a-f]{16}$/)
  })

  it('keeps the target’s own text, cut to a limit that says so', () => {
    const long = 'x'.repeat(MAX_LOGGED_TEXT + 500)

    const logged = summariseOutcome(
      { status: 'ok', result: { type: 'read_text', selector: '#p', text: long } },
      fakeFingerprint,
    )

    expect(logged.status).toBe('ok')
    if (logged.status !== 'ok' || logged.result.type !== 'read_text') return
    expect(logged.result.text.excerpt.length).toBe(MAX_LOGGED_TEXT)
    expect(logged.result.text.truncated).toBe(true)
    // The length and the digest are what prove the excerpt is the whole thing.
    expect(logged.result.text.length).toBe(long.length)
    expect(logged.result.text.fingerprint).toBe(`fp-${long.length}`)
  })

  it('keeps the response’s headers, which are already redacted', () => {
    const outcome: ActionOutcome = {
      status: 'ok',
      result: {
        type: 'read_response',
        of: 'navigation',
        url: 'http://127.0.0.1:3101/',
        status: 200,
        statusText: 'OK',
        headers: { 'set-cookie': 'session=<redacted>; Path=/; HttpOnly' },
      },
    }

    const logged = summariseOutcome(outcome, fakeFingerprint)

    if (logged.status !== 'ok' || logged.result.type !== 'read_response') return
    expect(logged.result.status).toBe(200)
    expect(logged.result.headers['set-cookie']).toContain('HttpOnly')
  })

  it('counts the console messages rather than copying them into the log', () => {
    const outcome: ActionOutcome = {
      status: 'ok',
      result: {
        type: 'read_console',
        messages: [
          { type: 'error', text: 'the secret is in the console' },
          { type: 'error', text: 'and so is this' },
        ],
      },
    }

    const logged = summariseOutcome(outcome, fakeFingerprint)

    if (logged.status !== 'ok' || logged.result.type !== 'read_console') return
    expect(logged.result.count).toBe(2)
    expect(JSON.stringify(logged)).not.toContain('the secret is in the console')
  })

  it('keeps a failure’s reason, cut to a limit', () => {
    const logged = summariseOutcome(
      { status: 'failed', actionType: 'click', code: 'NOT_FOUND', reason: 'r'.repeat(900) },
      fakeFingerprint,
    )

    expect(logged.status).toBe('failed')
    if (logged.status !== 'failed') return
    expect(logged.code).toBe('NOT_FOUND')
    expect(logged.type).toBe('click')
    expect(logged.reason.length).toBeLessThanOrEqual(500)
  })

  it('names an action that was never permitted', () => {
    const logged = summariseUnparsedAction('delete_everything')

    expect(logged.type).toBe('unknown')
    expect(logged.attemptedType).toBe('delete_everything')
  })

  it('is one line of JSON that can be read back', () => {
    const entry: ActionLogEntry = {
      at: 1_700_000_000_000,
      action: summariseAction({ type: 'click', selector: '#buy' }, fakeFingerprint),
      outcome: summariseOutcome(
        { status: 'ok', result: { type: 'click', selector: '#buy' } },
        fakeFingerprint,
      ),
    }

    const line = formatActionLogEntry(entry)

    expect(line).not.toContain('\n')
    const parsed = JSON.parse(line) as ActionLogEntry
    expect(parsed.at).toBe(1_700_000_000_000)
    expect(parsed.action.selector).toBe('#buy')
    expect(parsed.outcome.status).toBe('ok')
  })

  it('describes every kind of action without throwing', () => {
    const actions = [
      { type: 'navigate', url: 'http://127.0.0.1:3101/' },
      { type: 'click', selector: '#a' },
      { type: 'fill', selector: '#b', text: 'typed' },
      { type: 'select', selector: '#c', value: 'large' },
      { type: 'read_text', selector: '#d' },
      { type: 'screenshot', label: 'the shop' },
      { type: 'wait_for', selector: '#e' },
      { type: 'wait_for', timeoutMs: 100 },
      { type: 'read_console', level: 'error' },
      { type: 'read_response', of: 'last' },
      { type: 'read_source', contains: 'needle' },
      { type: 'read_cookies', domain: '127.0.0.1' },
    ] as const

    for (const action of actions) {
      const logged = summariseAction(action, fakeFingerprint)
      expect(logged.type).toBe(action.type)
    }
  })
})

describe('the mutation proofs', () => {
  it('a log that kept the typed text would write the password to disk', () => {
    const secret = 'hunter2-the-password'

    // The real summary keeps no trace of it.
    const logged = summariseAction({ type: 'fill', selector: '#password', text: secret }, fakeFingerprint)
    expect(JSON.stringify(logged)).not.toContain(secret)

    // A summary that kept the text would put it on the disk, in a file the
    // report can read and the player can open.
    const leaky = { type: 'fill', selector: '#password', text: secret }
    expect(JSON.stringify(leaky)).toContain(secret)
  })

  it('a text that was cut without saying so would make the log a liar', () => {
    const long = 'x'.repeat(MAX_LOGGED_TEXT + 1)

    const bounded = boundText(long, fakeFingerprint)

    expect(bounded.truncated).toBe(true)
    expect(bounded.length).toBe(long.length)

    // A bound that forgot to say it had cut would leave a reader believing
    // the excerpt was the whole document.
    const silent = { excerpt: bounded.excerpt, length: bounded.excerpt.length }
    expect(silent.length).not.toBe(bounded.length)
  })

  it('a log that kept the needle would write the credential to disk', () => {
    // A security scan looks for a leaked credential **by its own value**, so
    // the needle a `read_source` looks for may *be* the credential.
    const credential = 'AKIAIOSFODNN7EXAMPLE'

    const logged = summariseAction(
      { type: 'read_source', contains: credential },
      fakeFingerprint,
    )
    expect(JSON.stringify(logged)).not.toContain(credential)
    expect(logged.contains?.length).toBe(credential.length)

    // A summary that kept the needle would put it on the disk, next to the
    // evidence a report reads.
    const leaky = { type: 'read_source', contains: credential }
    expect(JSON.stringify(leaky)).toContain(credential)
  })
})
