import { describe, expect, it } from 'vitest'

import { inspectSettings } from '../../tools/check-settings.mjs'

/**
 * The settings checker that supports the credential rotation (B3).
 *
 * The property being defended is not "it parses JSON" — it is **"a secret
 * cannot come out of it"**. The PM edits `.claude/settings.json` by hand to
 * rotate the token, and the tool that checks their work must not print the
 * thing they just pasted. So the tests here are mostly about the *absence* of
 * a value, checked against the whole report at once.
 */

const A_TOKEN = 'sk-ant-does-not-exist-0123456789abcdefghijklmnop'

/**
 * The detector the tests below use: does this report contain the secret?
 *
 * Kept as one function so the tests can ask it about a report that *does*
 * leak. A guard that has never been shown to notice a leak is a guard that
 * might not notice one — and a leaky implementation cannot be written into
 * this repository, deliberately, even to prove the point. So the leak is
 * built here, in memory, out of a string that is not a credential.
 */
const leaks = (report: unknown, secret: string): boolean => JSON.stringify(report).includes(secret)

const SOUND = JSON.stringify({
  env: {
    ANTHROPIC_AUTH_TOKEN: A_TOKEN,
    ANTHROPIC_BASE_URL: 'https://nrrai2-model.sit.kmutt.ac.th/v1',
    ANTHROPIC_MODEL: 'claude-opus-5-5',
  },
  theme: 'dark',
})

describe('the settings checker', () => {
  it('reports the shape of a sound file', () => {
    const report = inspectSettings(SOUND)

    expect(report.ok).toBe(true)
    expect(report.error).toBeUndefined()
    expect(report.envKeys).toEqual([
      'ANTHROPIC_AUTH_TOKEN',
      'ANTHROPIC_BASE_URL',
      'ANTHROPIC_MODEL',
    ])
    expect(report.missingKeys).toEqual([])
    expect(report.token).toEqual({ present: true, length: A_TOKEN.length })
    expect(report.model?.present).toBe(true)
    expect(report.baseUrlHost).toBe('nrrai2-model.sit.kmutt.ac.th')
  })

  it('never puts a value in the report', () => {
    const report = inspectSettings(SOUND)

    expect(leaks(report, A_TOKEN)).toBe(false)
    expect(JSON.stringify(report)).not.toContain('sk-ant')
  })

  it('would notice a leak if there were one', () => {
    // The detector is not vacuous: given a report that carries the secret,
    // it says so. Without this, "the report contains no secret" would be a
    // claim nothing checks.
    const leaky = { token: { present: true, length: A_TOKEN.length, value: A_TOKEN } }

    expect(leaks(leaky, A_TOKEN)).toBe(true)
    expect(leaks(inspectSettings(SOUND), A_TOKEN)).toBe(false)
  })

  it('does not leak a secret carried in the base URL path', () => {
    // Some gateways put the key in the path. The checker reports the host,
    // and nothing else.
    const report = inspectSettings(
      JSON.stringify({
        env: {
          ANTHROPIC_AUTH_TOKEN: A_TOKEN,
          ANTHROPIC_BASE_URL: 'https://gateway.example.com/v1/sk-secret-in-the-path',
          ANTHROPIC_MODEL: 'x',
        },
      }),
    )

    expect(leaks(report, 'sk-secret-in-the-path')).toBe(false)
    expect(JSON.stringify(report)).not.toContain('/v1/')
    expect(report.baseUrlHost).toBe('gateway.example.com')
  })

  it('says a file that is not valid JSON', () => {
    const report = inspectSettings('{ "env": { "ANTHROPIC_AUTH_TOKEN": "x" ')

    expect(report.ok).toBe(false)
    expect(report.error).toContain('not valid JSON')
    expect(report.envKeys).toEqual([])
  })

  it('names the key that is missing', () => {
    const report = inspectSettings(JSON.stringify({ env: { ANTHROPIC_MODEL: 'x' } }))

    expect(report.ok).toBe(false)
    expect(report.missingKeys).toContain('ANTHROPIC_AUTH_TOKEN')
    expect(report.token).toEqual({ present: false, length: 0 })
  })

  it('does not fall over on a base URL that is not a URL', () => {
    const report = inspectSettings(
      JSON.stringify({
        env: {
          ANTHROPIC_AUTH_TOKEN: A_TOKEN,
          ANTHROPIC_BASE_URL: 'not a url',
          ANTHROPIC_MODEL: 'x',
        },
      }),
    )

    expect(report.baseUrlHost).toBeNull()
    expect(report.token?.present).toBe(true)
  })

  it('does not fall over on a file with no env block at all', () => {
    const report = inspectSettings(JSON.stringify({ theme: 'dark' }))

    expect(report.ok).toBe(false)
    expect(report.envKeys).toEqual([])
    expect(report.missingKeys).toEqual([
      'ANTHROPIC_AUTH_TOKEN',
      'ANTHROPIC_BASE_URL',
      'ANTHROPIC_MODEL',
    ])
  })
})
