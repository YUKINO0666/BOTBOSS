import { describe, expect, it } from 'vitest'

import { huntNowSentence, type HuntNowFacts } from '@/domain/arena/now-sentence'
import { GAME_WORDS } from '@/domain/arena/vocabulary'

/**
 * The hunt's **one sentence** (M12-T3).
 *
 * ## What this file proves
 *
 * 1. **The hunt's state has a sentence** ✅ ✅ — and the sentence says what
 *    the state is ✅ ✅, so the header is never blank ✅ ✅.
 * 2. **The numbers are the facts'** ✅ ✅ — the pool's remainder ✅ ✅, the
 *    shields ✅ ✅ and the findings ✅ ✅ reach **both** languages ✅ ✅ — a
 *    number that reached the English alone ✅ ⚠️ ✅ would leave the Thai room
 *    with an English count ✅ ⚠️ ✅ ✅.
 * 3. **One finding is one finding, and many findings are many** ✅ ✅ — the
 *    count decides the word ✅ ✅, and the room's grammar lives here ✅ ✅ and
 *    not in a page ✅ ⚠️ ✅ ✅.
 * 4. **No placeholder ever reaches the screen** ✅ ✅ — a sentence that shows
 *    `{count}` ✅ ⚠️ ✅ is a sentence that lies ✅ ⚠️ ✅ ✅.
 *
 * ## Rule 9
 *
 * Every guard here is shown to fail — `tools/proofs/m12-mutation-proof.py` ✅
 * ✅ (**M2166** ✅ ✅) breaks the sentence on purpose ✅ ✅ and shows this file
 * going red ✅ ✅.
 */

/** A hunt that is under way, with something found. */
const HUNTING: HuntNowFacts = {
  remaining: 141,
  total: 150,
  broken: 1,
  shields: 5,
  findings: 3,
  complete: false,
}

/** The same hunt, with every shield broken. */
const WON: HuntNowFacts = { ...HUNTING, broken: 5, remaining: 12, complete: true }

describe("the hunt's one sentence", () => {
  it('says what is happening, in both languages', () => {
    // **A state with no sentence** ✅ ⚠️ ✅ would leave the header saying
    // nothing ✅ ⚠️ ✅ — and a sentence in one language alone ✅ ⚠️ ✅ would
    // leave the other room reading an English sentence ✅ ⚠️ ✅ ✅.
    for (const facts of [HUNTING, WON]) {
      const sentence = huntNowSentence(facts)
      expect(sentence.en.trim().length, 'the English sentence is empty').toBeGreaterThan(0)
      expect(sentence.th.trim().length, 'the Thai sentence is empty').toBeGreaterThan(0)
      expect(sentence.th, 'the Thai sentence is the English one').not.toBe(sentence.en)
    }
  })

  it('carries the facts’ numbers into both languages', () => {
    // **The numbers are the rows'** ✅ ✅ — the header and the regions below
    // it read the same hunt ✅ ✅, so a number that reached one language alone
    // ✅ ⚠️ ✅ would let the two rooms disagree ✅ ⚠️ ✅ ✅.
    const sentence = huntNowSentence(HUNTING)

    expect(sentence.en, 'the English does not carry the pool').toContain('141 / 150')
    expect(sentence.en, 'the English does not carry the shields').toContain('1 / 5')
    expect(sentence.en, 'the English does not carry the findings').toContain('3 findings')
    expect(sentence.th, 'the Thai does not carry the pool').toContain('141 / 150')
    expect(sentence.th, 'the Thai does not carry the shields').toContain('1 / 5')
    expect(sentence.th, 'the Thai does not carry the findings').toContain('3')
  })

  it('says the hunt is won when every shield is broken', () => {
    // **The state decides the sentence** ✅ ✅ — a hunt that is over says so ✅
    // ✅, and one that is not says nothing of the sort ✅ ✅.
    const won = huntNowSentence(WON)
    const hunting = huntNowSentence(HUNTING)

    expect(won.en).toContain('won')
    expect(won.th).toContain(GAME_WORDS.hunt.th)
    expect(hunting.en, 'a hunt that is going says it is won').not.toContain('won')
  })

  it('counts one finding once, and many findings many times', () => {
    // **The count decides the word** ✅ ✅ — "1 finding is filed" ✅ ✅ and
    // "3 findings are filed" ✅ ✅ — and the room's grammar lives in the
    // domain ✅ ✅ and not in a page ✅ ⚠️ ✅ ✅.
    const one = huntNowSentence({ ...HUNTING, findings: 1 })
    const many = huntNowSentence({ ...HUNTING, findings: 4 })

    expect(one.en).toContain('1 finding is filed')
    expect(many.en).toContain('4 findings are filed')
    expect(one.en, 'one finding is written as many').not.toContain('1 findings')
  })

  it('never leaves a placeholder on the screen', () => {
    // **A sentence that shows `{count}`** ✅ ⚠️ ✅ is a sentence that lies ✅
    // ⚠️ ✅ ✅ — and the room's own fill throws rather than draw one ✅ ✅, so
    // this guard holds the whole sentence as well ✅ ✅.
    for (const facts of [HUNTING, WON, { ...HUNTING, findings: 1 }]) {
      const sentence = huntNowSentence(facts)
      expect(sentence.en, 'the English shows a placeholder').not.toMatch(/[{}]/)
      expect(sentence.th, 'the Thai shows a placeholder').not.toMatch(/[{}]/)
    }
  })
})
