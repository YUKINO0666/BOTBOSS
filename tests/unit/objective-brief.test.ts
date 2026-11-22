import { describe, expect, it } from 'vitest'

import {
  MAX_EXPECTATIONS,
  MAX_EXPECTATION_CHARS,
  MAX_OBJECTIVE_CHARS,
  ObjectiveBriefSchema,
  briefExpectations,
  parseObjectiveBrief,
} from '@/domain/objectives/brief'

/**
 * The objective a person writes (M11-T1).
 *
 * What this file holds to:
 *
 * - **the question is the person's, and it is one field** — an objective is
 *   read in the language it was written in, and there is no second field to
 *   translate it into;
 * - **an empty objective is refused**, and the reason says what is wrong;
 * - **the bounds are the bounds** — a wall of text is not a question, and the
 *   page that asks for one must not be able to collect a page;
 * - **and the blank expectations are dropped** — an expectation that says
 *   nothing is not an expectation.
 */
describe('the objective a person writes', () => {
  it('takes the question as it was written', () => {
    const parsed = parseObjectiveBrief({
      objective: '  รหัสผ่านของฉันไม่ยังใช้ได้หลังออกจากระบบ  ',
      expectations: [],
    })

    expect(parsed.ok).toBe(true)
    if (!parsed.ok) throw new Error('the objective was refused')
    expect(parsed.brief.objective).toBe('รหัสผ่านของฉันไม่ยังใช้ได้หลังออกจากระบบ')
  })

  it('refuses an objective that says nothing', () => {
    // Mutation: the empty objective being accepted makes this red.
    const parsed = parseObjectiveBrief({ objective: '   ', expectations: [] })

    expect(parsed.ok).toBe(false)
    if (parsed.ok) throw new Error('an empty objective was accepted')
    expect(parsed.reason).toContain('objective')
  })

  it('refuses a brief that carries a field nobody asked for', () => {
    // Mutation: the strict schema being loosened makes this red.
    const parsed = parseObjectiveBrief({
      objective: 'the basket is empty',
      expectations: [],
      targetUrl: 'http://somewhere-else.example',
    })

    expect(parsed.ok).toBe(false)
  })

  it('refuses an objective longer than the bound', () => {
    // Mutation: the bound being lifted makes this red.
    const parsed = parseObjectiveBrief({
      objective: 'x'.repeat(MAX_OBJECTIVE_CHARS + 1),
      expectations: [],
    })

    expect(parsed.ok).toBe(false)
    if (parsed.ok) throw new Error('an endless objective was accepted')
    expect(parsed.reason).toContain('objective')
  })

  it('refuses more expectations than the bound', () => {
    // Mutation: the bound being lifted makes this red.
    const parsed = parseObjectiveBrief({
      objective: 'the coupon does not apply',
      expectations: Array.from({ length: MAX_EXPECTATIONS + 1 }, (_, index) => `rule ${index}`),
    })

    expect(parsed.ok).toBe(false)
  })

  it('refuses an expectation longer than the bound', () => {
    // Mutation: the bound being lifted makes this red.
    const parsed = parseObjectiveBrief({
      objective: 'the coupon does not apply',
      expectations: ['x'.repeat(MAX_EXPECTATION_CHARS + 1)],
    })

    expect(parsed.ok).toBe(false)
  })

  it('drops the expectations that say nothing', () => {
    // Mutation: the blank lines being kept makes this red.
    const brief = {
      objective: 'the coupon does not apply',
      expectations: ['the discount shows on the basket', '   '],
    }

    expect(briefExpectations(brief)).toEqual(['the discount shows on the basket'])
  })

  it('has a schema of its own, and it is strict', () => {
    // Mutation: the schema being loosened makes this red.
    expect(ObjectiveBriefSchema.safeParse({ objective: 'a', expectations: [] }).success).toBe(true)
    expect(
      ObjectiveBriefSchema.safeParse({ objective: 'a', expectations: [], extra: 1 }).success,
    ).toBe(false)
  })
})
