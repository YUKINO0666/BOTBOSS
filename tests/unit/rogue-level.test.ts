import { Linter } from 'eslint'
import { describe, expect, it } from 'vitest'

import eslintConfig from '../../eslint.config.mjs'
import {
  canJudge,
  enumerateFaultInstances,
  faultFamily,
} from '@/domain/rogue/fault-grammar'
import { parseLevel, publicLevel } from '@/domain/rogue/level'
import { parsePublicLevel } from '@/domain/rogue/public-level'
import { findPrivateFace } from '@/domain/rogue/private-face'

/**
 * The level descriptor (M9-T2) — the shape a roguelike level is written in.
 *
 * ## What is being held here
 *
 * A level is **data**: the **app** it is a level of (D-085), the pages it has,
 * the content it serves, the boss it hides, the objective the player is set,
 * and the route the run walks. It has **two faces**, and the split is the
 * whole point:
 *
 * 1. the **public** level — everything except the boss — may leave the
 *    server, and a public level carrying a private field is **refused**;
 * 2. the **private** level holds the boss, and the boss names the fault.
 *
 * The refusals are the descriptor's promises:
 *
 * - a boss that is not a boss (an unknown family, a family the catalogue does
 *   not offer, a variant the family does not have) is refused, with the
 *   catalogue's own reason;
 * - an **objective** that spends the symptom's words is refused, because the
 *   objective is the sentence the player is set and a diagnosis is not an
 *   objective;
 * - a **route** that walks a page the level does not have, or that does not
 *   walk the pages the **scenario** walks, is refused — a boss nobody can
 *   find is not a boss;
 * - two items of content may not share an id.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

/** One item of content, valid in every shape the descriptor accepts. */
const PRODUCT = {
  id: 'house-blend',
  name: 'House Blend',
  nameTh: 'บลนด์บ้าน',
  price: 250,
  stock: 12,
}

/**
 * The app these levels are levels of — the shop (D-085).
 *
 * The app is a **parameter** of a level: a level may be a website, or a
 * program with a command line, or anything else a tester could be sent in to
 * check. The shop is the first kind; the task board is the second (M9-T18), the
 * booking desk the third and the helpdesk the fourth (M9-T19).
 */
const SHOP_APP = 'shop'

/**
 * The content each app's level carries.
 *
 * A level's content is the **app's** content — a shop's level carries
 * products, a board's level carries tasks, a desk's level carries services and
 * a helpdesk's level carries tickets — so a level is built with the content of
 * the app its boss belongs to.
 */
const CONTENT_BY_APP: Record<string, unknown[]> = {
  shop: [PRODUCT],
  'task-board': [
    {
      id: 'sign-in-form',
      title: 'Sign-in form',
      titleTh: 'ฟอร์มเข้าสู่ระบบ',
      points: 3,
      status: 'doing',
      assignee: 'grace',
    },
  ],
  booking: [
    {
      id: 'consult',
      name: 'Consultation',
      nameTh: 'ปรึกษา',
      price: 900,
      slots: [
        { time: '09:00', status: 'taken' },
        { time: '10:30', status: 'free' },
      ],
    },
  ],
  helpdesk: [
    {
      id: 't-1024',
      title: 'Cannot sign in',
      titleTh: 'เข้าสู่ระบบไม่ได้',
      priority: 'high',
      status: 'open',
      customer: 'Nadia',
      assignee: 'Grace',
    },
  ],
  ledger: [
    {
      id: 'rent',
      label: 'Rent',
      labelTh: 'ค่าเช่า',
      kind: 'debit',
      amount: 4500,
    },
  ],
}

/** A level of the app a boss belongs to — the boss, the app and the content. */
function aLevelOfTheBoss(
  family: { app: string; guaranteeEn: string; guaranteeTh: string },
  variant: { route: readonly string[] },
  boss: unknown,
): Record<string, unknown> {
  return {
    seed: 'level-test',
    app: family.app,
    archetypes: [...variant.route],
    content: CONTENT_BY_APP[family.app] ?? [],
    boss,
    objectiveEn: family.guaranteeEn,
    objectiveTh: family.guaranteeTh,
    route: [...variant.route],
  }
}

/** A level that is valid, so that each test may break exactly one thing. */
function aLevel(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    seed: 'level-7f3a',
    app: SHOP_APP,
    archetypes: ['home', 'basket'],
    content: [PRODUCT],
    boss: { familyId: 'cart-total-omits-shipping', variant: 'one-light-item' },
    objectiveEn: 'The total equals subtotal, minus discount, plus shipping, plus VAT.',
    objectiveTh: 'ยอดรวมต้องเท่ากับยอดรวมสินค้า ลบส่วนลด บวกค่าจัดส่ง แล้วบวกภาษีมูลค่าเพิ่ม',
    route: ['home', 'basket'],
    ...overrides,
  }
}

describe('the level descriptor', () => {
  it('round-trips: a level parses, and parsing it again gives the same level', () => {
    const parsed = parseLevel(aLevel())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    const again = parseLevel(JSON.parse(JSON.stringify(parsed.level)))
    expect(again.ok).toBe(true)
    if (!again.ok) return
    expect(again.level).toEqual(parsed.level)
  })

  it('refuses a level carrying a field it does not name', () => {
    const result = parseLevel(aLevel({ hint: 'the total leaves out the postage' }))
    expect(result.ok).toBe(false)
  })

  it('refuses a seed that is not a seed', () => {
    expect(parseLevel(aLevel({ seed: 'Level 7F3A' })).ok).toBe(false)
    expect(parseLevel(aLevel({ seed: '' })).ok).toBe(false)
  })

  it('refuses a price that is not a whole number of baht', () => {
    expect(parseLevel(aLevel({ content: [{ ...PRODUCT, price: 250.5 }] })).ok).toBe(false)
    expect(parseLevel(aLevel({ content: [{ ...PRODUCT, price: -1 }] })).ok).toBe(false)
  })

  it('refuses two items that share an id', () => {
    const result = parseLevel(
      aLevel({ content: [PRODUCT, { ...PRODUCT, name: 'Other', nameTh: 'อื่น' }] }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('share an id')
  })

  it('refuses a level that lists the same page twice', () => {
    const result = parseLevel(aLevel({ archetypes: ['home', 'basket', 'home'] }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('the same page twice')
  })
})

describe('the boss a level hides', () => {
  it('refuses a family the catalogue does not have', () => {
    const result = parseLevel(
      aLevel({ boss: { familyId: 'cart-total-loses-vat', variant: 'one-light-item' } }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('no fault family called')
  })

  it('refuses a family the catalogue does not offer, with the catalogue’s reason', () => {
    const result = parseLevel(
      aLevel({ boss: { familyId: 'session-survives-logout', variant: 'anything' } }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('not offered as a boss')
    expect(result.reason).toContain('replay a cookie')
  })

  it('refuses a variant the family does not have', () => {
    const result = parseLevel(
      aLevel({ boss: { familyId: 'cart-total-omits-shipping', variant: 'two-heavy-items' } }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('has no variant called')
  })

  it('every boss the grammar can make is a level that parses', () => {
    for (const instance of enumerateFaultInstances()) {
      const family = faultFamily(instance.familyId)
      expect(family, instance.familyId).toBeDefined()
      if (family === undefined) continue

      const variant = family.variants.find((candidate) => candidate.id === instance.variant)
      expect(variant, `${instance.familyId}/${instance.variant}`).toBeDefined()
      if (variant === undefined) continue

      // The level is built with **the boss's own app** — a board's boss is a
      // level of a board, and a shop's level may not walk a board's pages.
      const result = parseLevel(aLevelOfTheBoss(family, variant, instance))
      expect(
        result.ok,
        `${instance.familyId}/${instance.variant}: ${result.ok ? '' : result.reason}`,
      ).toBe(true)
    }
  })

  it('a route that covers the scenario can judge the boss', () => {
    // This is the property that lets the descriptor carry **one** route rule
    // instead of two. The grammar promises every variant's route reaches what
    // its family needs, so a level whose route covers the scenario can judge
    // its boss — and a second rule would be a guard that could not fail on its
    // own. The promise is asserted here, where a broken grammar shows up.
    for (const instance of enumerateFaultInstances()) {
      const family = faultFamily(instance.familyId)
      expect(family, instance.familyId).toBeDefined()
      if (family === undefined) continue

      const variant = family.variants.find((candidate) => candidate.id === instance.variant)
      expect(variant, `${instance.familyId}/${instance.variant}`).toBeDefined()
      if (variant === undefined) continue

      const level = parseLevel(aLevelOfTheBoss(family, variant, instance))
      expect(level.ok, `${instance.familyId}/${instance.variant}`).toBe(true)
      if (!level.ok) continue

      const judge = canJudge(family, level.level.route)
      expect(judge.ok, `${instance.familyId}/${instance.variant}: ${judge.ok ? '' : judge.reason}`).toBe(
        true,
      )
    }
  })
})

describe('the objective', () => {
  it('refuses an objective that spends the symptom’s word', () => {
    const result = parseLevel(
      aLevel({ objectiveEn: 'The total ignores the shipping line that is displayed.' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('ignores')
    expect(result.reason).toContain('the symptom uses')
  })

  it('accepts an objective written in the guarantee’s words', () => {
    const result = parseLevel(
      aLevel({ objectiveEn: 'The amount you pay must equal the subtotal plus shipping plus VAT.' }),
    )
    expect(result.ok).toBe(true)
  })

  it('accepts an objective that names a page of the app', () => {
    // The app's own vocabulary is **public**: a page named "account" is on the
    // screen whether the app is broken or not, so naming it says nothing about
    // what is broken. This boss's symptom says "the account is created
    // anyway" — and "account" used to be a diagnosis word, so an honest
    // objective was refused for naming a page.
    const family = faultFamily('signup-accepts-invalid-email')
    expect(family).toBeDefined()
    if (family === undefined) return
    const variant = family.variants[0]
    expect(variant).toBeDefined()
    if (variant === undefined) return

    const result = parseLevel({
      ...aLevelOfTheBoss(family, variant, { familyId: family.id, variant: variant.id }),
      objectiveEn:
        'Signup rejects an address that is not a valid email, on the account page, and says why.',
    })
    expect(result.ok, result.ok ? '' : result.reason).toBe(true)
  })

  it('accepts an objective that says "about" — a preposition is not a diagnosis', () => {
    // Three of the catalogue's symptoms say "about". A preposition carries
    // nothing about what is broken, so it cannot be the difference between the
    // correct behaviour and the broken one — and an objective that says it
    // must not be refused for it.
    const family = faultFamily('over-the-limit-day-is-not-reported')
    expect(family).toBeDefined()
    if (family === undefined) return
    const variant = family.variants[0]
    expect(variant).toBeDefined()
    if (variant === undefined) return

    const result = parseLevel({
      ...aLevelOfTheBoss(family, variant, { familyId: family.id, variant: variant.id }),
      objectiveEn:
        'The desk must say about the day when the day holds more bookings than it takes.',
    })
    expect(result.ok, result.ok ? '' : result.reason).toBe(true)
  })

  it('refuses a Thai objective that contains the symptom', () => {
    const result = parseLevel(
      aLevel({
        objectiveTh: 'บรรทัดค่าจัดส่งยังแสดงอยู่ แต่ยอดรวมไม่เอาค่าจัดส่งไปคิด',
      }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('contains the symptom')
  })

  it('holds the English side and the Thai side to their own rules', () => {
    // The two languages are held to different rules, because the rules that
    // can be computed differ by script: English to the word-level difference,
    // Thai to the containment rule. A level that carries only one of them is
    // not a level — a player reads the Thai one as much as the English one.
    expect(parseLevel(aLevel({ objectiveEn: undefined })).ok).toBe(false)
    expect(parseLevel(aLevel({ objectiveTh: undefined })).ok).toBe(false)
    expect(parseLevel(aLevel({ objectiveTh: 'สั้น' })).ok).toBe(false)
  })
})

describe('the route the run walks', () => {
  it('refuses a route that walks the same page twice', () => {
    const result = parseLevel(aLevel({ route: ['home', 'basket', 'basket'] }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('walks the same page twice')
  })

  it('refuses a route that walks a page the level does not have', () => {
    const result = parseLevel(aLevel({ route: ['home', 'basket', 'promo'] }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('"promo"')
    expect(result.reason).toContain('the level does not have')
  })

  it('refuses a route that does not walk the pages the scenario walks', () => {
    // The promo scenario walks home, basket and promo. This route reaches
    // everything the judge needs — so only the scenario's own walk can refuse
    // it, and the two rules cannot be told apart.
    const result = parseLevel(
      aLevel({
        archetypes: ['home', 'basket', 'promo'],
        boss: { familyId: 'cart-total-omits-shipping', variant: 'one-item-with-promo' },
        route: ['home', 'basket'],
      }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('promo')
    expect(result.reason).toContain('the scenario')
  })
})

describe('the two faces of a level', () => {
  it('refuses a public level carrying a private field', () => {
    const parsed = parseLevel(aLevel())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    const view = publicLevel(parsed.level)
    expect(view.ok).toBe(true)
    if (!view.ok) return

    for (const field of ['symptomEn', 'symptomTh', 'familyId', 'boss', 'variant', 'notOfferedBecause']) {
      const result = parsePublicLevel({ ...view.level, [field]: 'a private thing' })
      expect(result.ok, field).toBe(false)
    }
  })

  it('the public view carries the brief and nothing private', () => {
    const parsed = parseLevel(aLevel())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    const view = publicLevel(parsed.level)
    expect(view.ok).toBe(true)
    if (!view.ok) return

    expect(Object.keys(view.level).sort()).toEqual([
      'app',
      'archetypes',
      'brief',
      'content',
      'objectiveEn',
      'objectiveTh',
      'route',
      'seed',
    ])

    const family = faultFamily('cart-total-omits-shipping')
    expect(family).toBeDefined()
    expect(view.level.brief.code).toBe(family?.code)

    const serialised = JSON.stringify(view.level)
    expect(serialised).not.toContain('cart-total-omits-shipping')
    expect(serialised).not.toContain('one-light-item')
    expect(serialised).not.toContain(family?.symptomEn ?? 'no symptom')
    expect(serialised).not.toContain(family?.symptomTh ?? 'no symptom')
  })

  it('the public view is a public level', () => {
    const parsed = parseLevel(aLevel())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    const view = publicLevel(parsed.level)
    expect(view.ok).toBe(true)
    if (!view.ok) return

    expect(parsePublicLevel(view.level).ok).toBe(true)
  })
})

describe('the lint rule that keeps the level descriptor out of the UI', () => {
  const linter = new Linter()

  const lint = (code: string, filename: string) =>
    linter.verify(code, eslintConfig as never, filename)

  const fired = (messages: { ruleId?: string | null; message: string }[]): boolean =>
    messages.some(
      (message) =>
        message.ruleId === 'no-restricted-imports' && message.message.includes('private face'),
    )

  it('catches a client that imports the level descriptor', () => {
    const messages = lint(
      "import { parseLevel } from '@/domain/rogue/level'\nexport const value = parseLevel\n",
      'src/app/thing.tsx',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(true)
  })

  it('stays quiet on a client that imports the public level', () => {
    const messages = lint(
      "import { PublicLevelSchema } from '@/domain/rogue/public-level'\nexport const value = PublicLevelSchema\n",
      'src/app/thing.tsx',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(false)
  })

  it('stays quiet on the server, which is where the level descriptor belongs', () => {
    const messages = lint(
      "import { parseLevel } from '@/domain/rogue/level'\nexport const value = parseLevel\n",
      'src/runner/thing.ts',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(false)
  })
})

describe('the private face of the level', () => {
  it('the scanner finds a client that names the level descriptor’s vocabulary', () => {
    // **The name alone.** The scanner has two guards — the *module's path* and
    // the *vocabulary* — and a source that imported the descriptor would be
    // found by the first one whether or not the name were in the second. So
    // the name is looked for on its own: two guards that cannot be told apart
    // are one guard that cannot be proved, and this one is proved by the
    // mutation that takes `parseLevel` out of the vocabulary.
    const found = findPrivateFace('export const value = parseLevel\n')
    expect(found).toContain('names parseLevel')
  })

  it('the scanner finds a client that imports the level descriptor', () => {
    // The other half, told apart: the path, not the name.
    const found = findPrivateFace(
      "import { parseLevel } from '@/domain/rogue/level'\nexport const value = parseLevel\n",
    )
    expect(found).toContain('imports the level descriptor')
  })

  it('the scanner stays quiet on a client that holds a public level', () => {
    const found = findPrivateFace(
      "import { PublicLevelSchema } from '@/domain/rogue/public-level'\nexport const value = PublicLevelSchema\n",
    )
    expect(found).toEqual([])
  })
})
