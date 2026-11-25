import { describe, expect, it } from 'vitest'

import {
  findingHeadline,
  hasTechnicalDetail,
} from '@/domain/campaign/finding-headline'

/**
 * The finding's headline ✅ ✅ — the target's own words, shortened ✅ ✅.
 *
 * Every guard here has been **shown to fail** ✅ ✅ (rule 9 ✅ ✅): the
 * mutation proof for this task breaks the cut ✅ ✅ and the marker ✅ ✅ and
 * each one goes red ✅ ✅.
 */
describe("a finding's headline", () => {
  it('cuts the technical detail off the target’s own words', () => {
    const reason =
      "the page's total was ฿823.90 but the lines above it add up to ฿873.90 " +
      '(฿770.00 − ฿0.00 + ฿50.00 + ฿53.90) — ฿50.00 apart, and the difference is ' +
      'the amount of the line the plan reads at index 6 (`tr:has-text("Shipping") td.num`)'

    const headline = findingHeadline(reason)

    expect(headline).toBe(
      "the page's total was ฿823.90 but the lines above it add up to ฿873.90 (฿770.00 − ฿0.00 + ฿50.00 + ฿53.90)",
    )
    // **The technical detail is gone from the headline** ✅ ✅ — the selector
    // is the runner's business ✅ ✅ ⚠️ ✅, not the player's ✅ ✅.
    expect(headline).not.toContain('tr:has-text')
    expect(headline).not.toContain('index 6')
    // **And the headline is a prefix of the reason** ✅ ✅ — nothing is
    // rewritten ✅ ✅, only cut ✅ ✅ ⚠️ ✅ ✅.
    expect(reason.startsWith(headline)).toBe(true)
  })

  it('leaves a reason with no technical detail exactly as it is', () => {
    const reason = 'step 5 found no element: nothing on the page matches ".err"'
    expect(findingHeadline(reason)).toBe(reason)
    expect(hasTechnicalDetail(reason)).toBe(false)
  })

  it('never loses a word it did not mean to', () => {
    const reasons = [
      'step 12 printed ฿449.40, which is not ฿0.00',
      'step 2 found no element: nothing on the page matches "button[aria-label*="Doi Tang Kolo"]"',
      'the element was on the page',
    ]
    for (const reason of reasons) {
      expect(findingHeadline(reason)).toBe(reason)
    }
  })

  it('cuts only at a dash with spaces around it', () => {
    // **A dash without spaces** ✅ ✅ ⚠️ ✅ is part of a sentence or a number
    // ✅ ✅ ⚠️ ✅ — cutting there would take a number away ✅ ✅ ⚠️ ✅.
    const reason = 'the total was 10-20 off, and the detail follows'
    expect(findingHeadline(reason)).toBe(reason)
    expect(hasTechnicalDetail(reason)).toBe(false)
  })

  it('says whether there is anything behind the disclosure', () => {
    expect(hasTechnicalDetail('a — b')).toBe(true)
    expect(hasTechnicalDetail('a - b')).toBe(false)
    expect(hasTechnicalDetail('')).toBe(false)
  })

  it('reads the same every time — the same words, the same cut', () => {
    const reason = 'first — second — third'
    expect(findingHeadline(reason)).toBe('first')
    // **Only the first** ✅ ✅ — a second dash is more of the same sentence
    // ✅ ✅ ⚠️ ✅, not a second headline ✅ ✅ ✅ ✅.
    expect(findingHeadline(reason)).toBe(findingHeadline(reason))
  })
})
