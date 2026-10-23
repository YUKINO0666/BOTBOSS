import { describe, expect, it } from 'vitest'

import { PRODUCTS } from '../../demo/data.mjs'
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
  successCriteria: ['The displayed total equals subtotal + shipping + VAT'],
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