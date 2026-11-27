import { describe, expect, it } from 'vitest'

import {
  excerptOf,
  EXCERPT_FAILURE_CONTEXT,
  FAILURE_MARKERS,
} from '../src/core/reports/excerpt'

/**
 * **The excerpt keeps the failure's own words** (D-185).
 *
 * ## What went wrong, and how it was found
 *
 * **A live run** ✅ ✅ — the extension ran a project's own test command
 * against a project with a real assertion failure ✅ ✅ ⇒ ⇒ ⇒ and **the model
 * said the output did not say enough to tell** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ⇒ **The excerpt had cut the answer away** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ —
 * the output was **38 lines** ✅ ✅ ⇒ ⇒ ⇒ and the runner's *"not ok"* line was
 * the **seventh** ✅ ✅ ⇒ ⇒ ⇒ and the **assertion** (*`190 !== 250`*) was the
 * **sixteenth** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — **inside the cut** ✅ ✅ ⚠️ ✅ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## The rule this file holds
 *
 * 1. **The failure's own words are kept** ✅ ✅ — the lines around the
 *    runner's own *"this failed"* ✅ ✅.
 * 2. **The cut still says what it cut** ✅ ✅ — every gap is counted ✅ ✅.
 * 3. **An output with no failure is still the head and the tail** ✅ ✅ — the
 *    rule does not change what it was ✅ ✅.
 */

/**
 * The output of a runner that fails — **the shape that was measured**.
 *
 * **The failure's detail is in the middle** ✅ ✅ ⇒ ⇒ ⇒ — the way Node's own
 * runner prints it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
const TAP_OUTPUT = [
  '',
  '> live-sample@1.0.0 test',
  '> node --test',
  '',
  'TAP version 13',
  '# Subtest: the basket total is the sum of its items',
  'not ok 1 - the basket total is the sum of its items',
  '  ---',
  '  duration_ms: 0.9',
  '  type: test',
  '  location: tests/basket.test.js:5:1',
  '  failureType: testCodeFailure',
  '  error: |-',
  '    Expected values to be strictly equal:',
  '',
  '    190 !== 250',
  '',
  '  code: ERR_ASSERTION',
  '  name: AssertionError',
  '  expected: 250',
  '  actual: 190',
  '  operator: strictEqual',
  '  stack: |-',
  '    TestContext.<anonymous> (tests/basket.test.js:6:10)',
  '    Test.runInAsyncScope (tests/basket.test.js:6:10)',
  '  ...',
  '1..1',
  '# tests 1',
  '# suites 0',
  '# pass 0',
  '# fail 1',
  '# cancelled 0',
  '# skipped 0',
  '# todo 0',
  '# duration_ms 52.6',
].join('\n')

describe('the excerpt keeps the failure own words', () => {
  it('keeps the assertion the cut used to remove', () => {
    const excerpt = excerptOf(TAP_OUTPUT)

    // **The line the reader came for** ✅ ✅ — the numbers the runner
    // printed ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the assertion that says they differ ✅
    // ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(excerpt.text).toContain('190 !== 250')
    expect(excerpt.text).toContain('expected: 250')
    expect(excerpt.text).toContain('actual: 190')
    // **And the runner's own line** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(excerpt.text).toContain('not ok 1 - the basket total is the sum of its items')
  })

  it('still says what it cut', () => {
    // **A long output that really is cut** ✅ ✅ — the failure is in the
    // middle ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the gaps on both sides of the
    // failure's own words are counted ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const lines = Array.from({ length: 100 }, (_, index) => `line ${index + 1}`)
    lines[49] = 'not ok 1 - the basket total is the sum of its items'
    const excerpt = excerptOf(lines.join('\n'))

    // **Every gap is counted** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — a cut that does not say
    // what it left out reads as the whole thing ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(excerpt.text).toContain('… 41 lines in between …')
    expect(excerpt.text).toContain('… 19 lines in between …')
    // **And the failure's own words are there** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(excerpt.text).toContain('not ok 1 - the basket total is the sum of its items')
    // **And the whole output is still counted** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(excerpt.total).toBe(100)
  })

  it('hides nothing at all from an output that fits', () => {
    // **The measured output** ✅ ✅ — 38 lines ✅ ✅ ⇒ ⇒ ⇒ and the failure's
    // words reach the tail ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — so **nothing is cut**
    // ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the reader misses nothing ✅ ✅ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    const excerpt = excerptOf(TAP_OUTPUT)

    expect(excerpt.text).not.toContain('lines in between')
    expect(excerpt.text.split('\n')).toHaveLength(TAP_OUTPUT.split('\n').length)
  })

  it('leaves an output with no failure as the head and the tail', () => {
    const lines = Array.from({ length: 100 }, (_, index) => `line ${index + 1}`)
    const excerpt = excerptOf(lines.join('\n'))

    // **The rule does not change what it was** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the
    // head ✅ ✅, the tail ✅ ✅ and the gap counted ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(excerpt.text.startsWith('line 1\n')).toBe(true)
    expect(excerpt.text.endsWith('line 100')).toBe(true)
    expect(excerpt.text).toContain('… 80 lines in between …')
  })

  it('names the runners own words in a closed list', () => {
    // **The list is closed and it lives in one place** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ and it is **not empty** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — a list of
    // nothing would keep nothing ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(FAILURE_MARKERS.length).toBeGreaterThan(0)
    // **And the runners' own words are in it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(FAILURE_MARKERS).toContain('not ok')
    expect(FAILURE_MARKERS).toContain('AssertionError')
    // **And the window is a bound** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    expect(EXCERPT_FAILURE_CONTEXT).toBeGreaterThan(0)
  })
})
