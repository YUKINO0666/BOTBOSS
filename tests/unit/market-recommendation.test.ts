import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  probeFactsFromPlan,
  RECOMMENDATION_WORDS,
  recommendMarketProbe,
  type MarketProbeFacts,
  type RecommendationFact,
} from '@/domain/campaign/market-recommendation'

/**
 * The market's recommendation (M10-T8 — GAME.md §8 ข้อ J).
 *
 * ## What is being proved
 *
 * The market sells six probes with a real price, and the player had **no
 * information to choose with** except the price. So the market recommends
 * one — **on the card of one probe**, and never as a button that is the only
 * one that works.
 *
 * The rules this file holds:
 *
 * - the market recommends **the probe the data points at**, and the reason
 *   names the **fact** the choice was made on;
 * - a probe the market **cannot weigh** — no count, no strength, no price —
 *   is never the one it recommends;
 * - a market with **nothing to compare** says **nothing**: an empty market,
 *   a market of one, a market whose probes do not say what it needs to say;
 * - the reason is **looked up**, never assembled, and it speaks **both
 *   languages**;
 * - the same market always gives the same answer;
 * - and the module **never mentions the answer key** — the defect a probe
 *   hunts for never reaches the browser (D-023 rule 3), so the shape the
 *   recommendation reads has no field for it.
 *
 * Rule 9: every guard here is shown to go red by
 * `tools/proofs/m10-t8-mutation-proof.py`, which breaks one guard at a time
 * and shows the file below going red.
 */

/** The repository's root — where the module under test lives. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The module's own source, read to prove what it does not say. */
const SOURCE = readFileSync(
  join(ROOT, 'src', 'domain', 'campaign', 'market-recommendation.ts'),
  'utf-8',
)

/** One probe on sale, with the facts a market really has. */
function probe(id: string, overrides: Partial<MarketProbeFacts> = {}): MarketProbeFacts {
  return {
    id,
    titleEn: `Probe ${id}`,
    titleTh: `เบาะ ${id}`,
    cost: 10,
    checks: 1,
    strength: 'value',
    ...overrides,
  }
}

/** The reason the market gave, looked up by the fact it was made on. */
function wordsOf(fact: RecommendationFact): { en: string; th: string } {
  return RECOMMENDATION_WORDS[fact]
}

describe('the market recommends one probe, and says why', () => {
  it('recommends the probe that checks the most of the shop', () => {
    const market = [probe('few', { checks: 1 }), probe('many', { checks: 3 }), probe('middle', { checks: 2 })]

    const recommendation = recommendMarketProbe(market)

    expect(recommendation?.leadId).toBe('many')
    expect(recommendation?.reason).toEqual(wordsOf('most_checks'))
  })

  it('recommends the probe that compares the shop with itself when the probes check as much', () => {
    const market = [
      probe('value', { checks: 2, strength: 'value' }),
      probe('rule', { checks: 2, strength: 'rule' }),
    ]

    const recommendation = recommendMarketProbe(market)

    expect(recommendation?.leadId).toBe('rule')
    expect(recommendation?.reason).toEqual(wordsOf('strongest_evidence'))
  })

  it('recommends the probe that verifies the most for what it costs', () => {
    const market = [
      probe('slow', { checks: 2, strength: 'rule', cost: 10 }),
      probe('quick', { checks: 2, strength: 'rule', cost: 4 }),
    ]

    const recommendation = recommendMarketProbe(market)

    expect(recommendation?.leadId).toBe('quick')
    expect(recommendation?.reason).toEqual(wordsOf('best_value'))
  })

  it('breaks a full tie by the market’s own order, and says that is what it did', () => {
    const market = [
      probe('first', { checks: 2, strength: 'rule', cost: 10 }),
      probe('second', { checks: 2, strength: 'rule', cost: 10 }),
    ]

    const recommendation = recommendMarketProbe(market)

    expect(recommendation?.leadId).toBe('first')
    expect(recommendation?.reason).toEqual(wordsOf('first_listed'))
  })

  it('names a probe that is on sale', () => {
    const market = [probe('one', { checks: 1 }), probe('two', { checks: 2 })]

    const recommendation = recommendMarketProbe(market)

    expect(market.map((entry) => entry.id)).toContain(recommendation?.leadId)
  })
})

describe('a market with nothing to compare says nothing', () => {
  it('recommends nothing when the market is empty', () => {
    expect(recommendMarketProbe([])).toBeUndefined()
  })

  it('recommends nothing when the market holds one probe', () => {
    expect(recommendMarketProbe([probe('only', { checks: 3, strength: 'rule' })])).toBeUndefined()
  })

  it('recommends nothing when no probe says how many checks it carries', () => {
    const market = [
      probe('one', { checks: undefined, strength: 'rule' }),
      probe('two', { checks: undefined, strength: 'value' }),
    ]

    expect(recommendMarketProbe(market)).toBeUndefined()
  })

  it('recommends nothing when no probe says how strong its checks are', () => {
    const market = [
      probe('one', { strength: undefined }),
      probe('two', { strength: undefined }),
    ]

    expect(recommendMarketProbe(market)).toBeUndefined()
  })

  it('never recommends a probe it cannot weigh', () => {
    // The first probe checks the most and carries no strength: the market
    // cannot weigh it, so it is not the one the market recommends.
    const market = [
      probe('unweighable', { checks: 5, strength: undefined }),
      probe('plain', { checks: 1, strength: 'value' }),
      probe('rule', { checks: 2, strength: 'rule' }),
    ]

    const recommendation = recommendMarketProbe(market)

    expect(recommendation?.leadId).toBe('rule')
  })

  it('never recommends a probe that has no price', () => {
    const market = [
      probe('free', { checks: 9, strength: 'rule', cost: 0 }),
      probe('plain', { checks: 1, strength: 'value' }),
      probe('rule', { checks: 2, strength: 'rule' }),
    ]

    const recommendation = recommendMarketProbe(market)

    expect(recommendation?.leadId).toBe('rule')
  })
})

describe('the reason is looked up, and speaks both languages', () => {
  it('gives every fact its own words, in English and in Thai', () => {
    const seen = new Set<string>()

    for (const [fact, words] of Object.entries(RECOMMENDATION_WORDS)) {
      expect(words.en.trim(), `${fact} has no English`).not.toBe('')
      expect(words.th.trim(), `${fact} has no Thai`).not.toBe('')
      expect(seen.has(words.en), `${fact} says the same thing as another fact`).toBe(false)
      seen.add(words.en)
    }
  })

  it('says the same thing in both languages — a reason is a pair', () => {
    for (const [fact, words] of Object.entries(RECOMMENDATION_WORDS)) {
      expect(Object.keys(words).sort(), `${fact} is not a pair`).toEqual(['en', 'th'])
    }
  })

  it('never says where the bug is', () => {
    for (const [fact, words] of Object.entries(RECOMMENDATION_WORDS)) {
      expect(words.en.toLowerCase(), `${fact} names a defect`).not.toContain('defect')
      expect(words.en.toLowerCase(), `${fact} names a bug`).not.toContain('bug')
    }
  })
})

describe('the same market always gives the same answer', () => {
  it('gives the same recommendation when it is asked twice', () => {
    const market = [probe('one', { checks: 1 }), probe('two', { checks: 3, strength: 'rule' })]

    expect(recommendMarketProbe(market)).toEqual(recommendMarketProbe(market))
  })

  it('does not depend on the order the market happens to be listed in', () => {
    const market = [probe('one', { checks: 1 }), probe('two', { checks: 3, strength: 'rule' })]

    expect(recommendMarketProbe([...market].reverse())?.leadId).toBe(
      recommendMarketProbe(market)?.leadId,
    )
  })
})

describe('the module never reads the answer key', () => {
  it('does not mention the defect ids', () => {
    expect(SOURCE).not.toContain('defectIds')
    expect(SOURCE).not.toContain('aimsAt')
  })

  it('does not import the answer key', () => {
    expect(SOURCE).not.toContain('@/domain/campaign/leads')
    expect(SOURCE).not.toContain('@/domain/missions')
  })

  it('stays pure — no server, no browser, no framework', () => {
    expect(SOURCE).not.toContain('@/runner/')
    expect(SOURCE).not.toContain('@/app/')
    expect(SOURCE).not.toContain('node:fs')
    expect(SOURCE).not.toContain("from 'react'")
    expect(SOURCE).not.toContain('playwright')
  })
})

describe('the two facts come from the probe’s own plan', () => {
  it('counts the checks the plan expects', () => {
    const facts = probeFactsFromPlan({
      checks: [
        { kind: 'text_is', step: 0, text: 'a' },
        { kind: 'text_is', step: 1, text: 'b' },
      ],
    })

    expect(facts.checks).toBe(2)
  })

  it('calls a probe with a rule stronger than a probe with only values', () => {
    const rule = probeFactsFromPlan({
      checks: [{ kind: 'amounts_match', terms: [{ step: 0, sign: 1 }], total: 1, tolerance: 0.01 }],
    })
    const value = probeFactsFromPlan({ checks: [{ kind: 'text_is', step: 0, text: 'a' }] })

    expect(rule.strength).toBe('rule')
    expect(value.strength).toBe('value')
  })

  it('gives a plan with no checks no strength at all', () => {
    const facts = probeFactsFromPlan({ checks: [] })

    expect(facts.checks).toBe(0)
    expect(facts.strength).toBeUndefined()
  })
})
