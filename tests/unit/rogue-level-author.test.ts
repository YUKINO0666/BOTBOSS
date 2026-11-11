import { describe, expect, it } from 'vitest'

import { appOf } from '@/domain/rogue/level-app'
import { bossCatalogue, levelFromDraft } from '@/domain/rogue/level/author'
import { LevelDraftSchema } from '@/domain/rogue/level/draft'
import {
  enumerateFaultInstances,
  faultFamily,
  type FaultFamily,
} from '@/domain/rogue/fault-grammar'
import { publicLevel } from '@/domain/rogue/level'

/**
 * The **level mapping** (M9-T8) — the judgement of a model's answer.
 *
 * ## What is being held here
 *
 * A draft becomes a level in **one** place, and that place refuses. Every
 * refusal below is a way an answer could be unusable, and each one is
 * checked **before** anything runs:
 *
 * - a draft that is not a draft (a field it does not have, a field it is
 *   missing);
 * - a boss code that names no family;
 * - a family the catalogue does **not offer** — and the catalogue's own
 *   reason comes with it, because the reason is a property of the family (a
 *   count no check kind can express is why that family is not a boss);
 * - a boss of **another app** — the shop's fault is not a board's;
 * - a scenario the family does not have;
 * - a boss the route **cannot judge**;
 * - content the app **cannot draw**;
 * - and last the **level's own rules**: the archetypes that do not cover the
 *   route, the objective that spends the symptom's words.
 *
 * ## Rule 9
 *
 * The two refusals that the catalogue's own promises make unreachable — the
 * judge and the drawer — are reached by **handing in** a doctored catalogue
 * or a doctored app, so each one can be shown to fail rather than being a
 * branch no test could walk.
 */

/** The shop, and one of its bosses, in the shape a draft takes. */
function aDraft(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    boss: { code: 'BOSS-01', scenario: 'one-light-item' },
    archetypes: ['home', 'basket'],
    objectiveEn: 'The total equals subtotal, minus discount, plus shipping, plus VAT.',
    objectiveTh: 'ยอดรวมต้องเท่ากับยอดรวมสินค้า ลบส่วนลด บวกค่าจัดส่ง แล้วบวกภาษีมูลค่าเพิ่ม',
    ...overrides,
  }
}

/** The mapping, with the shop as the project under test. */
function map(draft: unknown, context: Record<string, unknown> = {}) {
  return levelFromDraft(draft, { seed: 'level-7f3a', app: appOf('shop'), ...context })
}

describe('the level draft', () => {
  it('is strict at both levels', () => {
    // A field the level does not have is refused rather than trimmed: a
    // trimmed answer was still *offered*, and the offer is what has to be
    // refused. The inner object is strict for the same reason — a boss is two
    // things, and a third is a thing the arena would have to guess about.
    expect(LevelDraftSchema.safeParse(aDraft({ hint: 'the total leaves out the postage' })).success).toBe(
      false,
    )
    expect(
      LevelDraftSchema.safeParse(
        aDraft({ boss: { code: 'BOSS-01', scenario: 'one-light-item', familyId: 'cart-total-omits-shipping' } }),
      ).success,
    ).toBe(false)
    expect(LevelDraftSchema.safeParse({ ...aDraft(), objective: 'the old field' }).success).toBe(false)
  })
})

describe('a draft that is not a draft', () => {
  it('is refused', () => {
    const result = map(aDraft({ objectiveEn: undefined }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('this is not a level draft')
  })

  it('is refused before anything is looked up', () => {
    // The draft is the first thing judged: a malformed answer is not an
    // answer about a boss, and the reason says so rather than blaming the
    // boss it never named.
    const result = map(aDraft({ boss: { code: 'BOSS-99', scenario: 'one-light-item' }, extra: 1 }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('this is not a level draft')
  })
})

describe('the boss a draft hides', () => {
  it('refuses a code the catalogue does not have', () => {
    const result = map(aDraft({ boss: { code: 'BOSS-99', scenario: 'one-light-item' } }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('there is no boss called "BOSS-99"')
  })

  it('refuses a family the catalogue does not offer, with the catalogue’s reason', () => {
    // BOSS-06 is not offered because the property that judges it — one basket
    // yields exactly one order — is a **count**, and no check kind can express
    // a count. A model that names it is refused, and the refusal carries the
    // reason rather than a paraphrase of it.
    const result = map(aDraft({ boss: { code: 'BOSS-06', scenario: 'anything' } }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toMatch(/^"BOSS-06" is not offered as a boss: /)
    expect(result.reason).toContain('no check kind can express a count')
  })

  it('refuses a boss of another app', () => {
    const result = map(aDraft({ boss: { code: 'TB-01', scenario: 'sprint-with-pending-tasks' } }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    // The **exact** reason: the level's own rules refuse a boss of another app
    // in almost the same words, and a test that only looked for those words
    // would pass whether the mapping checked or not.
    expect(result.reason).toBe(
      'the boss is a fault of the task-board, and this level is a level of the shop',
    )
  })

  it('refuses a scenario the family does not have', () => {
    const result = map(aDraft({ boss: { code: 'BOSS-01', scenario: 'two-heavy-items' } }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toBe('"BOSS-01" has no scenario called "two-heavy-items"')
  })

  it('refuses a boss the route cannot judge', () => {
    // The catalogue promises every variant's route reaches what its family
    // needs, so this refusal cannot happen with the real catalogue — and a
    // guard that cannot be shown to fail is not a check. So the catalogue is
    // handed in, with a family that needs a page its route never walks.
    const family = faultFamily('cart-total-omits-shipping')
    expect(family).toBeDefined()
    if (family === undefined) return

    const broken: FaultFamily = { ...family, needs: ['checkout'] }
    const result = map(aDraft(), { families: [broken] })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('does not reach checkout')
  })
})

describe('the content a level draws', () => {
  it('refuses content the app cannot draw', () => {
    // The app draws its own content (D-085), so the refusal is the app's
    // own — and the app is handed in, so the refusal can be shown to fail.
    const shop = appOf('shop')
    const result = map(aDraft(), {
      app: { ...shop, drawContent: () => ({ ok: false, reason: 'the shop is closed today' }) },
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('the shop is closed today')
  })

  it('draws the content the scenario needs, from the seed', () => {
    const result = map(aDraft())
    expect(result.ok).toBe(true)
    if (!result.ok) return

    // One light item: the shop's own shape, and the shape is what makes the
    // scenario possible.
    expect(result.level.content).toHaveLength(1)
    const item = result.level.content[0] as { price: number; stock: number }
    expect(item.price).toBeGreaterThanOrEqual(120)
    expect(item.price).toBeLessThanOrEqual(780)
  })
})

describe("the level's own rules", () => {
  it('refuses archetypes that do not cover the route', () => {
    const result = map(aDraft({ archetypes: ['home'] }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('basket')
    expect(result.reason).toContain('the level does not have')
  })

  it('refuses an objective written as the symptom', () => {
    const result = map(
      aDraft({ objectiveEn: 'The total ignores the shipping line that is displayed.' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('the symptom uses')
  })

  it('refuses a Thai objective that contains the symptom', () => {
    const result = map(
      aDraft({ objectiveTh: 'บรรทัดค่าจัดส่งยังแสดงอยู่ แต่ยอดรวมไม่เอาค่าจัดส่งไปคิด' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('contains the symptom')
  })
})

describe('a draft that is good', () => {
  it('becomes a level, with the boss private and the route the scenario’s', () => {
    const result = map(aDraft())
    expect(result.ok).toBe(true)
    if (!result.ok) return

    const level = result.level
    expect(level.app).toBe('shop')
    expect(level.seed).toBe('level-7f3a')
    expect(level.boss).toEqual({ familyId: 'cart-total-omits-shipping', variant: 'one-light-item' })
    expect(level.route).toEqual(['home', 'basket'])
    expect(level.archetypes).toEqual(['home', 'basket'])

    // The boss is private: the public view carries the brief and neither the
    // family id nor the scenario's id.
    const view = publicLevel(level)
    expect(view.ok).toBe(true)
    if (!view.ok) return
    const serialised = JSON.stringify(view.level)
    expect(serialised).not.toContain('cart-total-omits-shipping')
    expect(serialised).not.toContain('one-light-item')
  })

  it('every boss the grammar can make becomes a level', () => {
    // The point of the grammar is that "every boss the game can make" is a
    // **number**, and every one of them has to be a level the game can play.
    for (const instance of enumerateFaultInstances()) {
      const family = faultFamily(instance.familyId)
      expect(family, instance.familyId).toBeDefined()
      if (family === undefined) continue

      const variant = family.variants.find((candidate) => candidate.id === instance.variant)
      expect(variant, `${instance.familyId}/${instance.variant}`).toBeDefined()
      if (variant === undefined) continue

      const result = levelFromDraft(
        {
          boss: { code: family.code, scenario: variant.id },
          archetypes: [...variant.route],
          objectiveEn: family.guaranteeEn,
          objectiveTh: family.guaranteeTh,
        },
        { seed: 'level-7f3a', app: appOf(family.app) },
      )

      expect(
        result.ok,
        `${instance.familyId}/${instance.variant}: ${result.ok ? '' : result.reason}`,
      ).toBe(true)
    }
  })
})

describe('the catalogue of bosses', () => {
  it('holds only the offered families of the app', () => {
    const shop = bossCatalogue('shop')
    expect(shop.length).toBeGreaterThan(0)
    for (const family of shop) {
      expect(family.app).toBe('shop')
      expect(family.offered).toBe(true)
    }
  })

  it('holds a different catalogue for each app', () => {
    // The shop's faults are the shop's, and a level may only hide a boss of
    // its own app — so the catalogue is per app, and the codes do not
    // overlap.
    const shop = bossCatalogue('shop').map((family) => family.code)
    const board = bossCatalogue('task-board').map((family) => family.code)
    expect(shop.length).toBeGreaterThan(0)
    expect(board.length).toBeGreaterThan(0)
    expect(shop.filter((code) => board.includes(code))).toEqual([])
  })
})
