import { describe, expect, it } from 'vitest'

import {
  countOccurrences,
  MIN_SECRET_LENGTH,
  scanPlaces,
  scanText,
  type WatchedSecret,
} from '@/domain/evidence/secret-scan'

/**
 * The secret-leak scan, as a policy.
 *
 * Two things this file exists to keep:
 *
 * 1. **A finding never carries the secret.** It carries the label the caller
 *    gave the secret, the place it turned up, and how many times. A report
 *    about a leak that quoted the leak would be a second copy of the
 *    credential — and the reader of the report would be holding it.
 * 2. **A short string is not a secret.** Below four characters a "secret" is
 *    more likely to be a word in a sentence, and looking for every `cat` in
 *    the evidence would drown the signal in noise.
 */

const apiKey: WatchedSecret = {
  label: "the model provider's API key",
  value: 'sk-ant-fake-key-0123456789',
}

describe('the secret-leak scan', () => {
  it('finds a secret and says where, without saying what', () => {
    const findings = scanText(
      'the request was refused: sk-ant-fake-key-0123456789',
      [apiKey],
      'the action log',
    )

    expect(findings).toHaveLength(1)
    const finding = findings[0]
    expect(finding?.place).toBe('the action log')
    expect(finding?.secret).toBe("the model provider's API key")
    expect(finding?.occurrences).toBe(1)
    // The finding is safe to show: it names the secret, it does not carry it.
    expect(JSON.stringify(findings)).not.toContain('sk-ant-fake-key-0123456789')
  })

  it('counts every occurrence, and not one more', () => {
    const findings = scanText(
      'sk-ant-fake-key-0123456789 and sk-ant-fake-key-0123456789',
      [apiKey],
      'the console log',
    )

    expect(findings[0]?.occurrences).toBe(2)
  })

  it('finds a secret hiding inside a longer string', () => {
    // A key in a URL, in a header, in a sentence: the secret is there and the
    // scan does not care what it is surrounded by.
    const findings = scanText(
      'GET http://127.0.0.1:3101/?key=sk-ant-fake-key-0123456789',
      [apiKey],
      'the action log',
    )

    expect(findings).toHaveLength(1)
  })

  it('refuses a secret shorter than four characters', () => {
    const short: WatchedSecret = { label: 'a short secret', value: 'cat' }

    const findings = scanText('the cat sat on the mat', [short], 'the action log')

    expect(findings).toHaveLength(0)
  })

  it('says nothing about a short secret rather than saying it was not found', () => {
    // A short string was never watched for. Reporting it as "not found" would
    // claim a check that was never made.
    const short: WatchedSecret = { label: 'a short secret', value: 'cat' }

    const findings = scanText('the cat sat on the mat', [short], 'the action log')

    expect(findings.filter((finding) => finding.secret === 'a short secret')).toHaveLength(0)
  })

  it('looks for the trimmed secret, because that is the secret', () => {
    const padded: WatchedSecret = { label: 'a padded key', value: '  padded-key-1234  ' }

    const findings = scanText('the padded-key-1234 was refused', [padded], 'the action log')

    expect(findings).toHaveLength(1)
    expect(findings[0]?.occurrences).toBe(1)
  })

  it('finds nothing in clean evidence', () => {
    const findings = scanText('the shop answered 200 and the page said "ok"', [apiKey], 'the action log')

    expect(findings).toHaveLength(0)
  })

  it('scans every place, in the order it was given', () => {
    const findings = scanPlaces(
      [
        { place: 'the action log', text: 'nothing here' },
        { place: 'the console log', text: 'sk-ant-fake-key-0123456789' },
        { place: 'the verification report', text: 'sk-ant-fake-key-0123456789' },
      ],
      [apiKey],
    )

    expect(findings.map((finding) => finding.place)).toEqual([
      'the console log',
      'the verification report',
    ])
  })

  it('counts occurrences without counting overlaps twice', () => {
    // `aaaa` in `aaaaa` is one occurrence, not two: a fact about the evidence
    // that over-counts is as wrong as one that under-counts.
    expect(countOccurrences('aaaaa', 'aaaa')).toBe(1)
    expect(countOccurrences('aaaa', 'aaaa')).toBe(1)
    expect(countOccurrences('aaaaa', 'aa')).toBe(2)
    expect(countOccurrences('nothing here', 'aaaa')).toBe(0)
  })

  it('uses the same four-character floor as the credential scrubber', () => {
    expect(MIN_SECRET_LENGTH).toBe(4)
  })
})
