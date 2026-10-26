import { describe, expect, it } from 'vitest'

import { redactCredentialShaped, redactSecrets } from '@/llm/redact'

/**
 * The credential scrubber.
 *
 * The rule it exists for is M3-T1's: *credentials never logged*. A scrubber
 * that only handles the one secret it was told about is not enough — a key
 * from a proxy, a token in a URL and a bearer header all reach a message
 * from outside, and none of them is known to the adapter.
 *
 * The other half of the rule is that a scrubber must not **mangle** what it
 * leaves behind: a message that says `x-api-key: [redacted]` still says
 * which credential was involved, and a word that is too short to be a secret
 * is left alone.
 */

describe('the scrubber', () => {
  it('replaces a secret it was given', () => {
    const out = redactSecrets('the key sk-ant-abcdefgh was refused', ['sk-ant-abcdefgh'])

    expect(out).not.toContain('sk-ant-abcdefgh')
    expect(out).toContain('[redacted]')
  })

  it('replaces every occurrence', () => {
    const out = redactSecrets('sk-ant-abcdefgh and sk-ant-abcdefgh', ['sk-ant-abcdefgh'])

    expect(out).not.toContain('sk-ant-abcdefgh')
  })

  it('leaves a short string alone', () => {
    // A three-letter "secret" is more likely to be a word than a key, and
    // replacing every occurrence of it would make the message unreadable.
    const out = redactSecrets('the cat sat on the mat', ['cat'])

    expect(out).toBe('the cat sat on the mat')
  })

  it('scrubs a key it has never seen, by its shape', () => {
    const out = redactCredentialShaped('the key was sk-ant-someone-elses-key-0000')

    expect(out).not.toContain('sk-ant-someone-elses-key-0000')
  })

  it('scrubs a header that carries a key, and keeps the header’s name', () => {
    const out = redactCredentialShaped('upstream said x-api-key: sk-ant-abcdefghijkl')

    expect(out).not.toContain('sk-ant-abcdefghijkl')
    expect(out).toContain('x-api-key')
  })

  it('scrubs a bearer token', () => {
    const out = redactCredentialShaped('the proxy said: Authorization: Bearer abcdef0123456789')

    expect(out).not.toContain('abcdef0123456789')
  })

  it('scrubs an authorization header that carries a bearer token', () => {
    const out = redactCredentialShaped('Authorization: Bearer abcdef0123456789')

    expect(out).not.toContain('abcdef0123456789')
  })

  it('leaves an ordinary message alone', () => {
    const message = 'the shop answered 404 and the page said "not found"'

    expect(redactCredentialShaped(message)).toBe(message)
  })
})
