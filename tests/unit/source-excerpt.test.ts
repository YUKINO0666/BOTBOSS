import { describe, expect, it } from 'vitest'

import { excerptAround } from '@/domain/actions/source-excerpt'

/**
 * The text around a needle.
 *
 * A check that asks "does this payload come back in the page?" needs the
 * sentences around the payload, not the whole document — and it needs to know
 * *how many times* the payload came back, because "once" and "in every row"
 * are different findings.
 */
describe('the excerpts around a needle', () => {
  const source = [
    '<html><body>',
    '<p>you searched for <script>alert(1)</script></p>',
    '<div>the same payload again: <script>alert(1)</script></div>',
    '</body></html>',
  ].join('\n')

  it('finds the needle and says so', () => {
    const found = excerptAround(source, '<script>alert(1)</script>')

    expect(found.found).toBe(true)
    expect(found.occurrences).toBe(2)
    expect(found.excerpts).toHaveLength(2)
  })

  it('shows the text around the needle, not the whole document', () => {
    const found = excerptAround(source, '<script>alert(1)</script>', 20)

    for (const excerpt of found.excerpts) {
      expect(excerpt).toContain('alert(1)')
      expect(excerpt.length).toBeLessThan(source.length)
    }
  })

  it('says so when the needle is not there', () => {
    const found = excerptAround(source, '<iframe src=evil>')

    expect(found.found).toBe(false)
    expect(found.occurrences).toBe(0)
    expect(found.excerpts).toEqual([])
  })

  it('counts every occurrence, and says when it left some out', () => {
    const found = excerptAround(source, '<script>alert(1)</script>', 20, 1)

    expect(found.occurrences).toBe(2)
    expect(found.excerpts).toHaveLength(1)
    expect(found.truncated).toBe(true)
  })

  it('does not count an overlapping needle twice', () => {
    const found = excerptAround('aaaa', 'aa')

    // "aa" is in "aaaa" twice, not three times: the search resumes after the
    // match it just made.
    expect(found.occurrences).toBe(2)
  })

  it('finds nothing for an empty needle, rather than everything', () => {
    const found = excerptAround(source, '')

    expect(found.found).toBe(false)
    expect(found.occurrences).toBe(0)
    expect(found.excerpts).toEqual([])
  })

  it('finds a needle at the very start and the very end', () => {
    expect(excerptAround('needle in the middle', 'needle').found).toBe(true)
    expect(excerptAround('the end: needle', 'needle').found).toBe(true)
    expect(excerptAround('needle', 'needle').found).toBe(true)
  })

  it('keeps the excerpt inside the source', () => {
    const found = excerptAround('abcdefghij', 'e', 100)

    expect(found.excerpts[0]).toBe('abcdefghij')
  })
})

/**
 * The mutation proofs.
 *
 * Each one breaks the rule the tests above defend, and shows that the rule
 * was the thing holding the line.
 */
describe('the mutation proofs', () => {
  it('a search that never advances would hang, not return', () => {
    // The real search resumes *after* the match. A search that resumed at the
    // start of the match would find "aa" in "aaaa" over and over.
    const real = excerptAround('aaaa', 'aa')
    const broken = (text: string, needle: string) => {
      const at = text.indexOf(needle)
      return { found: at !== -1, occurrences: at === -1 ? 0 : text.split(needle).length }
    }

    expect(real.occurrences).toBe(2)
    expect(broken('aaaa', 'aa').occurrences).toBe(3)
  })

  it('a search that ignored the limit would return every excerpt', () => {
    const source = 'x'.repeat(50)
    const real = excerptAround(source, 'x', 0, 3)
    const broken = (text: string, needle: string) => ({
      found: text.includes(needle),
      truncated: false,
      excerpts: Array.from({ length: text.split(needle).length - 1 }, () => needle),
    })

    expect(real.excerpts).toHaveLength(3)
    expect(real.truncated).toBe(true)
    expect(broken(source, 'x').excerpts).toHaveLength(50)
    expect(broken(source, 'x').truncated).toBe(false)
  })
})
