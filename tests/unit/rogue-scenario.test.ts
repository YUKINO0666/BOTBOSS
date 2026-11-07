import { describe, expect, it } from 'vitest'

import { DEFAULT_RULES } from '../../demo/data.mjs'
import { defaultScenario, validateScenario } from '../../demo/scenario.mjs'
import {
  DEFAULT_SCENARIO_RULES,
  ScenarioSchema,
  parseScenario,
  type ShopScenario,
} from '@/domain/rogue/scenario'

/**
 * The arena's copy of the **scenario** (M9-T3).
 *
 * The shop checks what arrives (`demo/scenario.mjs`) and this module checks
 * what the arena is about to send. **Two checkers, one shape** — and this file
 * is where the two are held to each other, because a shape that drifts in one
 * place is a scenario the arena thinks it may send and the shop refuses.
 *
 * The one difference is written down rather than papered over: the **shop**
 * knows which faults it has, and the **arena** knows only the shape of a
 * fault's name. So an armed fault the shop has never heard of is refused by
 * the shop and not by the arena — and the test below says so, exactly.
 */

const VALID: ShopScenario = {
  products: [
    {
      id: 'level-blend',
      name: 'Level Blend',
      nameTh: 'เบลนด์ด่านนี้',
      category: 'blend',
      origin: 'Chiang Mai, Thailand',
      originTh: 'เชียงใหม่ ประเทศไทย',
      notes: 'Cocoa, hazelnut.',
      notesTh: 'โกโก้ วอลนัต',
      roastDate: '2026-03-10',
      prices: { 250: 420 },
      stock: 4,
    },
  ],
  rules: DEFAULT_SCENARIO_RULES,
  armedFaults: ['cart-total-omits-shipping'],
}

/** A copy of the valid scenario with one thing changed. */
function withChange(change: (scenario: ShopScenario) => void): unknown {
  const scenario = structuredClone(VALID) as ShopScenario
  change(scenario)
  return scenario
}

describe('the scenario shape', () => {
  it('accepts a scenario and hands it back unchanged', () => {
    const parsed = parseScenario(VALID)
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.scenario).toEqual(VALID)
  })

  it('is strict — a field it does not name is refused', () => {
    const parsed = parseScenario({ ...VALID, surprise: true })
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('scenario')
  })

  it('is strict at every level', () => {
    expect(parseScenario(withChange((s) => delete (s as { extra?: unknown }).extra)).ok).toBe(true)

    const withExtraProductField = withChange((s) => {
      ;(s.products[0] as unknown as { extra?: unknown }).extra = true
    })
    expect(parseScenario(withExtraProductField).ok).toBe(false)

    const withExtraRuleField = withChange((s) => {
      ;(s.rules as unknown as { extra?: unknown }).extra = true
    })
    expect(parseScenario(withExtraRuleField).ok).toBe(false)
  })

  it('refuses a product the shop could not sell', () => {
    // No id.
    expect(parseScenario(withChange((s) => void (s.products[0]!.id = ''))).ok).toBe(false)
    // An id that is not a product's name.
    expect(parseScenario(withChange((s) => void (s.products[0]!.id = 'Level Blend'))).ok).toBe(false)
    // An id longer than the shop will print.
    expect(parseScenario(withChange((s) => void (s.products[0]!.id = 'a'.repeat(41)))).ok).toBe(false)
    // Text that is not text.
    expect(parseScenario(withChange((s) => void (s.products[0]!.name = ''))).ok).toBe(false)
    // Text that is a paragraph.
    expect(parseScenario(withChange((s) => void (s.products[0]!.name = 'x'.repeat(201)))).ok).toBe(false)
    // A price that is not a whole number of baht.
    expect(parseScenario(withChange((s) => void (s.products[0]!.prices['250'] = 42.5))).ok).toBe(false)
    // A price nobody can pay.
    expect(parseScenario(withChange((s) => void (s.products[0]!.prices['250'] = 1_000_001))).ok).toBe(false)
    // A price for a weight that is not a weight.
    expect(parseScenario(withChange((s) => void (s.products[0]!.prices['one'] = 420))).ok).toBe(false)
    // A product with no price at all.
    expect(parseScenario(withChange((s) => void (s.products[0]!.prices = {}))).ok).toBe(false)
    // A stock that is not a number of items.
    expect(parseScenario(withChange((s) => void (s.products[0]!.stock = -1))).ok).toBe(false)
    expect(parseScenario(withChange((s) => void (s.products[0]!.stock = 1.5))).ok).toBe(false)
  })

  it('refuses a shop that sells nothing, or too much', () => {
    expect(parseScenario(withChange((s) => void (s.products.length = 0))).ok).toBe(false)
    expect(
      parseScenario(
        withChange((s) => {
          s.products = Array.from({ length: 13 }, (_, index) => ({
            ...s.products[0]!,
            id: `level-blend-${index}`,
          }))
        }),
      ).ok,
    ).toBe(false)
  })

  it('refuses rules a quote could not be computed from', () => {
    expect(parseScenario(withChange((s) => void (s.rules.shippingFlat = -1))).ok).toBe(false)
    expect(parseScenario(withChange((s) => void (s.rules.shippingFlat = 12.5))).ok).toBe(false)
    expect(parseScenario(withChange((s) => void (s.rules.freeShippingThreshold = -1))).ok).toBe(false)
    // A tax rate of one is not a rate.
    expect(parseScenario(withChange((s) => void (s.rules.vatRate = 1))).ok).toBe(false)
    expect(parseScenario(withChange((s) => void (s.rules.vatRate = -0.1))).ok).toBe(false)
    expect(parseScenario(withChange((s) => void (s.rules.vatRate = Number.NaN))).ok).toBe(false)
  })

  it('refuses a promotion it could not honour', () => {
    const withBadKind = withChange((s) => {
      s.rules.promoCodes = { BROKEN: { kind: 'half' as 'percent', value: 10, label: 'Half off' } }
    })
    expect(parseScenario(withBadKind).ok).toBe(false)

    const withExtraField = withChange((s) => {
      s.rules.promoCodes = {
        BROKEN: { kind: 'percent', value: 10, label: 'Ten off', extra: true } as never,
      }
    })
    expect(parseScenario(withExtraField).ok).toBe(false)

    const withNegativeValue = withChange((s) => {
      s.rules.promoCodes = { BROKEN: { kind: 'percent', value: -10, label: 'Ten off' } }
    })
    expect(parseScenario(withNegativeValue).ok).toBe(false)

    const withLowercaseCode = withChange((s) => {
      s.rules.promoCodes = { broken: { kind: 'percent', value: 10, label: 'Ten off' } }
    })
    expect(parseScenario(withLowercaseCode).ok).toBe(false)

    const withLongCode = withChange((s) => {
      s.rules.promoCodes = { [ 'A'.repeat(41) ]: { kind: 'percent', value: 10, label: 'Ten off' } }
    })
    expect(parseScenario(withLongCode).ok).toBe(false)
  })

  it('refuses an armed fault that is not a fault’s name, or is armed twice', () => {
    expect(parseScenario(withChange((s) => void (s.armedFaults = ['Cart Total']))).ok).toBe(false)
    expect(parseScenario(withChange((s) => void (s.armedFaults = ['']))).ok).toBe(false)
    expect(
      parseScenario(
        withChange((s) => void (s.armedFaults = ['cart-total-omits-shipping', 'cart-total-omits-shipping'])),
      ).ok,
    ).toBe(false)
    expect(
      parseScenario(
        withChange((s) =>
          void (s.armedFaults = Array.from({ length: 65 }, (_, index) => `fault-${index}`)),
        ),
      ).ok,
    ).toBe(false)
  })

  it('names the field that is wrong, so a caller can fix it in one go', () => {
    const parsed = parseScenario(withChange((s) => void (s.rules.vatRate = 1)))
    expect(parsed.ok).toBe(false)
    if (parsed.ok) return
    expect(parsed.reason).toContain('vatRate')
  })
})

describe('the arena’s rules are the shop’s rules', () => {
  it('the default rules are the demo’s default rules', () => {
    // The arena cannot import the demo's own constants, so this is a copy —
    // and a copy is a thing that can drift. The test is what holds it.
    expect(DEFAULT_SCENARIO_RULES).toEqual(DEFAULT_RULES)
  })

  it('the two checkers agree on every shape', () => {
    const cases: { name: string; input: unknown }[] = [
      { name: 'the valid scenario', input: VALID },
      { name: 'the demo’s own default scenario', input: defaultScenario() },
      {
        name: 'a scenario with an extra field',
        input: { ...VALID, surprise: true },
      },
      {
        name: 'a scenario missing a field',
        input: { products: VALID.products, rules: VALID.rules },
      },
      {
        name: 'a product with an extra field',
        input: withChange((s) => {
          ;(s.products[0] as unknown as { extra?: unknown }).extra = true
        }),
      },
      {
        name: 'a product with an unusable id',
        input: withChange((s) => void (s.products[0]!.id = 'Level Blend')),
      },
      {
        name: 'a product with an id that is too long',
        input: withChange((s) => void (s.products[0]!.id = 'a'.repeat(41))),
      },
      {
        name: 'a product with empty text',
        input: withChange((s) => void (s.products[0]!.name = '')),
      },
      {
        name: 'a product with text that is too long',
        input: withChange((s) => void (s.products[0]!.name = 'x'.repeat(201))),
      },
      {
        name: 'a product with a fractional price',
        input: withChange((s) => void (s.products[0]!.prices['250'] = 42.5)),
      },
      {
        name: 'a product with a price nobody can pay',
        input: withChange((s) => void (s.products[0]!.prices['250'] = 1_000_001)),
      },
      {
        name: 'a product with a weight that is not a weight',
        input: withChange((s) => void (s.products[0]!.prices['one'] = 420)),
      },
      {
        name: 'a product with no price',
        input: withChange((s) => void (s.products[0]!.prices = {})),
      },
      {
        name: 'a product with a negative stock',
        input: withChange((s) => void (s.products[0]!.stock = -1)),
      },
      {
        name: 'a shop that sells nothing',
        input: withChange((s) => void (s.products.length = 0)),
      },
      {
        name: 'a shop that sells too much',
        input: withChange((s) => {
          s.products = Array.from({ length: 13 }, (_, index) => ({
            ...s.products[0]!,
            id: `level-blend-${index}`,
          }))
        }),
      },
      {
        name: 'a negative postage',
        input: withChange((s) => void (s.rules.shippingFlat = -1)),
      },
      {
        name: 'a tax rate of one',
        input: withChange((s) => void (s.rules.vatRate = 1)),
      },
      {
        name: 'a negative tax rate',
        input: withChange((s) => void (s.rules.vatRate = -0.1)),
      },
      {
        name: 'a promotion that takes off nothing it can name',
        input: withChange((s) => {
          s.rules.promoCodes = { BROKEN: { kind: 'half' as 'percent', value: 10, label: 'Half off' } }
        }),
      },
      {
        name: 'a promotion with an extra field',
        input: withChange((s) => {
          s.rules.promoCodes = {
            BROKEN: { kind: 'percent', value: 10, label: 'Ten off', extra: true } as never,
          }
        }),
      },
      {
        name: 'a promotion code in the wrong case',
        input: withChange((s) => {
          s.rules.promoCodes = { broken: { kind: 'percent', value: 10, label: 'Ten off' } }
        }),
      },
      {
        name: 'a fault armed twice',
        input: withChange((s) =>
          void (s.armedFaults = ['cart-total-omits-shipping', 'cart-total-omits-shipping']),
        ),
      },
      {
        name: 'too many faults armed',
        input: withChange((s) =>
          void (s.armedFaults = Array.from({ length: 65 }, (_, index) => `fault-${index}`)),
        ),
      },
    ]

    for (const testCase of cases) {
      const arena = parseScenario(testCase.input)
      const shop = validateScenario(testCase.input)
      expect(arena.ok, `${testCase.name}: the arena says ${arena.ok ? 'yes' : arena.reason}`).toBe(
        shop.ok,
      )
    }
  })

  it('the one difference is the one that is written down', () => {
    // The arena knows the **shape** of a fault's name; the shop knows which
    // faults it has. So a well-shaped name the shop has never heard of is the
    // shop's to refuse — and it refuses it before anything is armed.
    const unknown = withChange((s) => void (s.armedFaults = ['a-fault-nobody-has-heard-of']))

    expect(parseScenario(unknown).ok, 'the arena checks the shape, and the shape is fine').toBe(true)
    const shop = validateScenario(unknown)
    expect(shop.ok, 'the shop refuses a fault it does not have').toBe(false)
    if (shop.ok) return
    expect(shop.reason).toContain('not a fault this shop knows')
  })

  it('the schema is the one the parser uses', () => {
    // A shape that is exported but not used by the parser would be a shape
    // nothing checks — a second, weaker gate nobody knows is there.
    expect(ScenarioSchema.safeParse(VALID).success).toBe(true)
    expect(ScenarioSchema.safeParse({ ...VALID, surprise: true }).success).toBe(false)
  })
})
