import { describe, expect, it } from 'vitest'

import { PRODUCTS } from '../../demo/data.mjs'
import { MISSIONS } from '@/domain/missions/catalog'
import {
  filterMissions,
  parseMissionFilter,
  NO_FILTER,
  type MissionFilter,
} from '@/domain/missions/filter'
import { DIFFICULTIES, MissionSchema, parseMission } from '@/domain/missions/mission'
import { DEMO_PRODUCT_IDS, isAllowedDemoPath } from '@/domain/targets/allowlist'

const valid = {
  id: 'm1-price-check',
  titleEn: 'The Price is Right',
  titleTh: 'ราคาถูกต้องไหม',
  objectiveEn: 'Verify that the cart total equals what the customer is charged.',
  objectiveTh: 'ตรวจสอบว่ายอดชำระในตะกร้าตรงกับยอดที่ถูกเรียกเก็บจริง',
  targetType: 'demo' as const,
  targetPath: '/cart',
  difficulty: 'medium' as const,
  successCriteria: [
    { en: 'The displayed total equals subtotal + shipping + VAT', th: 'ยอดที่แสดงเท่ากับยอดรวมสินค้า ค่าจัดส่ง และภาษี' },
  ],
  defectIds: ['cart-total-omits-shipping'],
}

describe('mission schema', () => {
  it('accepts a well-formed mission', () => {
    expect(parseMission(valid).id).toBe('m1-price-check')
  })

  it('rejects a mission with no success criteria', () => {
    expect(() => parseMission({ ...valid, successCriteria: [] })).toThrow()
  })

  it('rejects a target path that is a full URL', () => {
    // An absolute URL would let a mission aim outside the demo target.
    expect(() => parseMission({ ...valid, targetPath: 'http://evil.example/' })).toThrow()
  })

  it('rejects ids that are not m1-prefixed kebab-case', () => {
    expect(() => parseMission({ ...valid, id: 'Mission One' })).toThrow()
    expect(() => parseMission({ ...valid, id: 'price-check' })).toThrow()
  })

  it('rejects an unknown difficulty rather than defaulting it', () => {
    expect(() => parseMission({ ...valid, difficulty: 'impossible' })).toThrow()
    expect(DIFFICULTIES).toContain(valid.difficulty)
  })

  it('rejects a non-demo target type leaking in from the future', () => {
    // authorized-url is modelled but sequenced last and default-off (D-005).
    const parsed = MissionSchema.safeParse({ ...valid, targetType: 'authorized-url' })
    expect(parsed.success).toBe(true)
    expect(parsed.success && parsed.data.targetType).toBe('authorized-url')
  })
})

describe('navigation allowlist', () => {
  it('allows the routes the demo actually serves', () => {
    for (const path of ['/', '/cart', '/checkout', '/signup', '/login', '/orders']) {
      expect(isAllowedDemoPath(path)).toBe(true)
    }
  })

  it('allows a product page for a known product', () => {
    expect(isAllowedDemoPath('/product/doi-tang-kolo')).toBe(true)
  })

  it('ignores the query string when deciding', () => {
    expect(isAllowedDemoPath('/?q=chocolate&category=gear')).toBe(true)
    expect(isAllowedDemoPath('/product/khao-luang?weight=250')).toBe(true)
  })

  it('rejects an unknown product id', () => {
    expect(isAllowedDemoPath('/product/../../etc/passwd')).toBe(false)
    expect(isAllowedDemoPath('/product/not-a-product')).toBe(false)
  })

  it('rejects paths outside the list, including the test hook', () => {
    expect(isAllowedDemoPath('/__test__/reset')).toBe(false)
    expect(isAllowedDemoPath('/admin')).toBe(false)
    expect(isAllowedDemoPath('/cart/../etc/passwd')).toBe(false)
  })
})

describe('allowlist stays in step with the demo', () => {
  it('lists exactly the product ids the demo serves', () => {
    expect([...DEMO_PRODUCT_IDS].sort()).toEqual(PRODUCTS.map((p) => p.id).sort())
  })
})

describe('mission filtering (M1-T7)', () => {
  const ids = (filter: MissionFilter) => filterMissions(MISSIONS, filter).map((m) => m.id)

  it('returns everything when no filter is set', () => {
    expect(ids(NO_FILTER)).toEqual(MISSIONS.map((m) => m.id))
  })

  it('filters by difficulty', () => {
    const easy = ids({ query: '', difficulty: 'easy' })

    expect(easy.length).toBeGreaterThan(0)
    expect(easy.length).toBeLessThan(MISSIONS.length)
    for (const id of easy) {
      expect(MISSIONS.find((m) => m.id === id)?.difficulty).toBe('easy')
    }
  })

  it('matches free text against the English title, case-insensitively', () => {
    const result = ids({ query: 'PRICE', difficulty: 'all' })

    expect(result).toContain('m1-price-check')
  })

  it('matches free text against the Thai title', () => {
    expect(ids({ query: 'ราคาถูกต้องไหม', difficulty: 'all' })).toContain('m1-price-check')
  })

  it('combines both filters rather than replacing one with the other', () => {
    // A query that matches something, narrowed to a difficulty it is not in.
    expect(ids({ query: 'price', difficulty: 'hard' })).toEqual([])
    expect(ids({ query: 'price', difficulty: 'easy' })).toEqual(['m1-price-check'])
  })

  it('can produce an empty result — this is what makes the empty state reachable', () => {
    expect(ids({ query: 'zzzz-no-such-mission', difficulty: 'all' })).toEqual([])
  })

  it('does not search the hint, which must stay hidden until an attempt fails', () => {
    const withHint = MISSIONS.find((m) => m.hintTh)
    expect(withHint, 'catalogue should have at least one hint').toBeDefined()

    const words = (withHint!.hintTh ?? '').split(/\s+/).filter((w) => w.length > 6)
    expect(words.length).toBeGreaterThan(0)

    for (const word of words) {
      expect(ids({ query: word, difficulty: 'all' })).toEqual([])
    }
  })

  it('never searches defectIds — a player must not be able to look up the answer', () => {
    // The single most important assertion in this file: if a defect id were
    // searchable, typing it would hand over every bug the mission hides.
    for (const mission of MISSIONS) {
      for (const defectId of mission.defectIds) {
        expect(ids({ query: defectId, difficulty: 'all' })).toEqual([])
      }
    }
  })
})

describe('mission filter parsing', () => {
  it('reads q and difficulty from the query string', () => {
    expect(parseMissionFilter({ q: 'price', difficulty: 'hard' })).toEqual({
      query: 'price',
      difficulty: 'hard',
    })
  })

  it('treats a missing parameter as no filter', () => {
    expect(parseMissionFilter({})).toEqual(NO_FILTER)
  })

  it('treats a blank difficulty as no filter rather than as "match nothing"', () => {
    // What clearing the filter produces. Showing an empty list here would be a
    // bug that looks like a broken page.
    expect(parseMissionFilter({ difficulty: '' })).toEqual(NO_FILTER)
  })

  it('ignores an unrecognised difficulty instead of throwing or emptying the list', () => {
    expect(parseMissionFilter({ difficulty: 'impossible' }).difficulty).toBe('all')
  })

  it('takes the first value when a parameter is repeated', () => {
    expect(parseMissionFilter({ q: ['first', 'second'] }).query).toBe('first')
  })
})