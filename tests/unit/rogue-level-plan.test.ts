import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { parseTestPlan } from '@/domain/plans/plan-schema'
import { SUBTOTAL_LABEL, TOTAL_LINE, summaryLine } from '@/domain/plans/shop-pages'
import type { PlanStep } from '@/domain/plans/plan'
import { DEMO_ORIGIN, DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import {
  faultFamily,
  offeredFamilies,
  type FaultFamily,
  type FaultVariant,
} from '@/domain/rogue/fault-grammar'
import { parseLevel, type Level } from '@/domain/rogue/level'
import { appOf } from '@/domain/rogue/level-app'
import {
  levelAccountProblems,
  levelMissionId,
  levelNameProblems,
  levelPlan,
  shopLineLabels,
} from '@/domain/rogue/level/plan'
import { levelScenario } from '@/domain/rogue/level/scenario'
import { noWalksYet } from '@/domain/rogue/level/app-plans'
import {
  moneyOf,
  SHOP_EMAIL_SHAPE,
  SHOP_MINIMUM_PASSWORD,
  shopWalkTable,
} from '@/domain/rogue/level/shop-walks'
import { goTo, readOf, type LevelWalkTable } from '@/domain/rogue/level/walk'
import { LEVEL_WEIGHT_GRAMS, type ShopScenario } from '@/domain/rogue/apps/shop'

/**
 * The **level's plan** (M9-T11).
 *
 * ## What is being held here
 *
 * A level is data; a plan is what a run walks. This module is the one that
 * turns the one into the other, and the promise it makes is narrow and
 * load-bearing:
 *
 * 1. **a check that could never be answered by its own step is refused** —
 *    the task's acceptance criterion. A walk that does not read what its check
 *    names would produce a check the verifier can never judge, and the run
 *    would end `inconclusive` over a plan nobody can fix by running it again.
 * 2. **a check of the wrong kind is refused** — the catalogue says which kind
 *    judges a family, and a plan may not choose another (D-041).
 * 3. **a level whose own numbers cannot show its boss is refused**, in words:
 *    a basket above the free-postage threshold cannot show a forgotten
 *    postage, a catalogue whose names are alike cannot be asked for by name,
 *    and an account the shop would refuse cannot show a sign-up that was
 *    refused for the wrong reason.
 * 4. **every offered shop family and variant produces a whole plan** — a plan
 *    with no repairs, whose check is bound to a step that really reads.
 *
 * ## Rule 9
 *
 * The walk table is a **parameter**, so the first two refusals are proved by
 * handing in a walk that reads something else and a walk that judges with the
 * wrong kind — not by reading the code and believing it. The mutation proof
 * (`tools/proofs/m9-mutation-proof.py`) breaks the same guards in a throwaway
 * worktree.
 */

/** The shop, as a run is allowed to see it. */
const BASE_TARGET: TargetDeclaration = {
  origin: DEMO_ORIGIN,
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

/** The account the walks sign up with. */
const ACCOUNT = { email: 'level.runner@example.com', password: 'level-runner-1' }

/**
 * A level for one family and one variant.
 *
 * Built by hand rather than drawn, so a test may say **which** boss it means.
 */
function levelFor(
  family: FaultFamily,
  variant: FaultVariant,
  seed = 'seed-0001',
): { ok: true; level: Level } | { ok: false; reason: string } {
  const app = appOf(family.app)
  const drawn = app.drawContent({ seed, shape: variant.shape })
  if (!drawn.ok) return { ok: false, reason: drawn.reason }

  return parseLevel({
    seed,
    app: family.app,
    archetypes: [...variant.route],
    content: drawn.content,
    boss: { familyId: family.id, variant: variant.id },
    objectiveEn: family.guaranteeEn,
    objectiveTh: family.guaranteeTh,
    route: [...variant.route],
  })
}

/** The scenario the shop is armed with, for one level. */
function scenarioOf(level: Level): ShopScenario {
  const scenario = levelScenario(level)
  if (!scenario.ok) throw new Error(scenario.reason)
  if (scenario.scenario.app !== undefined) throw new Error("the scenario is not the shop's")
  return scenario.scenario
}

/** A scenario the shop could serve — used where the scenario is not the point. */
function anyShopScenario(): ShopScenario {
  return {
    products: [
      {
        id: 'thing',
        name: 'Thing',
        nameTh: 'ของ',
        category: 'single-origin',
        origin: 'Chiang Mai, Thailand',
        originTh: 'เชียงใหม่ ไทย',
        notes: 'A coffee of this shop.',
        notesTh: 'กาแฟของร้านนี้',
        roastDate: null,
        prices: { '1': 100 },
        stock: 1,
      },
    ],
    rules: {
      shippingFlat: 50,
      freeShippingThreshold: 2_000,
      vatRate: 0.07,
      promoCodes: {},
    },
    armedFaults: [],
  }
}

/** Every offered family of the shop, with each of its variants. */
function shopLevels(): { family: FaultFamily; variant: FaultVariant; level: Level }[] {
  const levels: { family: FaultFamily; variant: FaultVariant; level: Level }[] = []
  for (const family of offeredFamilies()) {
    if (family.app !== 'shop') continue
    for (const variant of family.variants) {
      const built = levelFor(family, variant)
      if (!built.ok) throw new Error(`${family.id}/${variant.id}: ${built.reason}`)
      levels.push({ family, variant, level: built.level })
    }
  }
  return levels
}

describe("a level's plan", () => {
  it('refuses a check that could never be answered by its own step', () => {
    const family = faultFamily('cart-total-omits-shipping')
    expect(family).toBeDefined()
    if (family === undefined) return
    const variant = family.variants.find((candidate) => candidate.id === 'one-light-item')
    expect(variant).toBeDefined()
    if (variant === undefined) return

    const built = levelFor(family, variant)
    expect(built.ok).toBe(true)
    if (!built.ok) return

    // A walk whose check names a line the walk never reads.
    const table: LevelWalkTable = {
      ...shopWalkTable(),
      'cart-total-omits-shipping': () => ({
        ok: true,
        walk: {
          steps: [goTo(`${BASE_TARGET.origin}/`), readOf(TOTAL_LINE)],
          check: {
            kind: 'amount_is',
            read: { selector: 'tr:has-text("Shipping") td.num' },
            amount: 50,
            tolerance: 0.01,
          },
        },
      }),
    }

    const result = levelPlan(built.level, BASE_TARGET, {
      scenario: scenarioOf(built.level),
      account: ACCOUNT,
      table,
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('the walk has no step that reads')
    expect(result.reason).toContain('Shipping')
  })

  it('refuses a check of the wrong kind for the family', () => {
    const family = faultFamily('cart-total-omits-shipping')
    expect(family).toBeDefined()
    if (family === undefined) return
    const variant = family.variants.find((candidate) => candidate.id === 'one-light-item')
    expect(variant).toBeDefined()
    if (variant === undefined) return

    const built = levelFor(family, variant)
    expect(built.ok).toBe(true)
    if (!built.ok) return

    // The walk reads what its check names — so the check is answerable — but
    // it judges with a kind the catalogue did not name for this family.
    const table: LevelWalkTable = {
      ...shopWalkTable(),
      'cart-total-omits-shipping': () => ({
        ok: true,
        walk: {
          steps: [goTo(`${BASE_TARGET.origin}/`), readOf(TOTAL_LINE)],
          check: { kind: 'amount_is', read: { selector: TOTAL_LINE }, amount: 0, tolerance: 0.01 },
        },
      }),
    }

    const result = levelPlan(built.level, BASE_TARGET, {
      scenario: scenarioOf(built.level),
      account: ACCOUNT,
      table,
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('the catalogue says a amounts_match is what judges it')
  })

  it('builds a whole plan for every offered shop family and variant', () => {
    const levels = shopLevels()
    expect(levels.length).toBe(14)

    for (const { family, variant, level } of levels) {
      const result = levelPlan(level, BASE_TARGET, {
        scenario: scenarioOf(level),
        account: ACCOUNT,
      })

      expect(result.ok, `${family.id}/${variant.id}: ${result.ok ? '' : result.reason}`).toBe(true)
      if (!result.ok) continue

      // The plan is **whole**: it needed no repair.
      const validated = parseTestPlan(result.plan)
      expect(validated.ok).toBe(true)
      if (!validated.ok) continue
      expect(validated.repaired).toEqual([])

      // The check is the kind the catalogue names, and there is exactly one.
      expect(result.plan.checks).toHaveLength(1)
      expect(result.plan.checks[0]?.kind).toBe(family.judge.kind)

      // And it is bound to a step that really reads.
      const check = result.plan.checks[0]
      if (check === undefined) continue
      const bound =
        check.kind === 'amounts_match'
          ? [check.total, ...check.terms.map((term) => term.step)]
          : [check.step]
      for (const index of bound) {
        expect(result.plan.steps[index]?.action.type, `${family.id}/${variant.id}`).toBe('read_text')
      }

      // The plan names the level, and the level's own route.
      expect(result.plan.missionId).toBe(levelMissionId(level))
      expect(result.plan.missionId).toBe(`level:${level.seed}`)
    }
  })

  it('refuses a plan that does not fit the run\'s budget', () => {
    const family = faultFamily('cart-total-omits-shipping')
    expect(family).toBeDefined()
    if (family === undefined) return
    const variant = family.variants.find((candidate) => candidate.id === 'one-light-item')
    expect(variant).toBeDefined()
    if (variant === undefined) return

    const built = levelFor(family, variant)
    expect(built.ok).toBe(true)
    if (!built.ok) return

    const result = levelPlan(built.level, BASE_TARGET, {
      scenario: scenarioOf(built.level),
      account: ACCOUNT,
      budget: { maxActions: 2, maxDurationMs: 120_000 },
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('the run has 2')
  })

  it('refuses a shop armed with a catalogue that is not the level\'s own', () => {
    const family = faultFamily('cart-total-omits-shipping')
    expect(family).toBeDefined()
    if (family === undefined) return
    const variant = family.variants.find((candidate) => candidate.id === 'one-light-item')
    expect(variant === undefined ? undefined : variant.id).toBe('one-light-item')
    if (variant === undefined) return

    const built = levelFor(family, variant)
    expect(built.ok).toBe(true)
    if (!built.ok) return

    const scenario = scenarioOf(built.level)
    const other: Level = {
      ...built.level,
      content: built.level.content.map((item) => {
        const product = item as { id: string; name: string; nameTh: string; price: number; stock: number }
        return { ...product, id: 'not-the-levels-own' }
      }),
    }

    const result = levelPlan(other, BASE_TARGET, { scenario, account: ACCOUNT })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain("not the level's own")
  })

  it('refuses a level whose boss belongs to another app', () => {
    const family = faultFamily('cart-total-omits-shipping')
    expect(family).toBeDefined()
    if (family === undefined) return
    const variant = family.variants.find((candidate) => candidate.id === 'one-light-item')
    expect(variant).toBeDefined()
    if (variant === undefined) return

    const built = levelFor(family, variant)
    expect(built.ok).toBe(true)
    if (!built.ok) return

    const other: Level = { ...built.level, app: 'task-board' }
    const result = levelPlan(other, BASE_TARGET, {
      scenario: scenarioOf(built.level),
      account: ACCOUNT,
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('the boss is a fault of the shop')
    expect(result.reason).toContain('this level is a level of the task-board')
  })

  it('refuses an app that has no walks yet', () => {
    //
    // **Every app in the catalogue has walks now** ✅ — the program joined the
    // others in M9-T25 ✅ — so the table's *"no walks"* arm is **empty** ✅ and
    // the app this test used to name (the program ✅) is **playable** ✅.
    //
    // So the refusal is **asked for directly** ✅ — a message that cannot be
    // shown to be wrong is not a message ✅ — and it still has to name **the
    // app it is about** ✅, because the person reading it is about to play a
    // level of *that* app ✅.
    const refusal = noWalksYet('an app nobody has built yet')
    const result = refusal({
      origin: 'http://127.0.0.1:3101',
      content: [],
      account: ACCOUNT,
      scenario: anyShopScenario(),
      variant: 'a-variant',
      family: 'a-family',
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('no walks yet')
    expect(result.reason).toContain('an app nobody has built yet')
  })

  it('refuses a scenario the shop could not serve', () => {
    const family = faultFamily('cart-total-omits-shipping')
    expect(family).toBeDefined()
    if (family === undefined) return
    const variant = family.variants.find((candidate) => candidate.id === 'one-light-item')
    expect(variant).toBeDefined()
    if (variant === undefined) return

    const built = levelFor(family, variant)
    expect(built.ok).toBe(true)
    if (!built.ok) return

    const broken = { ...anyShopScenario(), armedFaults: ['a fault with spaces'] }
    const result = levelPlan(built.level, BASE_TARGET, {
      scenario: broken as ShopScenario,
      account: ACCOUNT,
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('not armed with a scenario it can serve')
  })
})

describe('the names a level may give its products', () => {
  it('refuses a name that carries a line of the shop\'s own summary', () => {
    const problems = levelNameProblems(['Subtotal Blend'], 0.07)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('Subtotal')
  })

  it('refuses a name that carries the tax line', () => {
    const problems = levelNameProblems(['VAT 7% Special'], 0.07)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('VAT 7%')
  })

  it('refuses a name that carries a quote or a backslash', () => {
    expect(levelNameProblems(['He said "yes"'], 0.07)).toHaveLength(1)
    expect(levelNameProblems(['back\\slash'], 0.07)).toHaveLength(1)
  })

  it('refuses a name that carries a control character', () => {
    const problems = levelNameProblems(['bell\u0007'], 0.07)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('control character')
  })

  it('refuses two names that are alike', () => {
    const problems = levelNameProblems(['Arabica Reserve', 'Arabica Reserve Dark'], 0.07)
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('alike')
  })

  it('refuses two names that are the same', () => {
    const problems = levelNameProblems(['Typica Bright', 'Typica Bright'], 0.07)
    expect(problems).toHaveLength(1)
    // **The reason says which rule it was.** The two rules end with the same
    // clause — "a control that names one of them would name both" — so a test
    // that held only that clause could not tell the *same* rule from the
    // *alike* rule, and a broken one of the two would still be green.
    expect(problems[0]).toContain('two products are called')
    expect(problems[0]).toContain('a control that names one of them would name both')
  })

  it('accepts the names the shop itself draws', () => {
    expect(levelNameProblems(['Arabica Reserve', 'Robusta Dark'], 0.07)).toEqual([])
  })

  it('names the shop\'s own lines, at the level\'s own rate', () => {
    expect(shopLineLabels(0.07)).toContain('VAT 7%')
    expect(shopLineLabels(0.1)).toContain('VAT 10%')
  })
})

describe('the account a walk signs up with', () => {
  it('refuses an address the shop would refuse', () => {
    const problems = levelAccountProblems({ email: 'not-an-address', password: 'long-enough' })
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain('not an address the shop would accept')
  })

  it('refuses a password shorter than the shop insists on', () => {
    const problems = levelAccountProblems({ email: 'a@b.com', password: 'short' })
    expect(problems).toHaveLength(1)
    expect(problems[0]).toContain(`${SHOP_MINIMUM_PASSWORD} characters`)
  })

  it('accepts an account the shop would accept', () => {
    expect(levelAccountProblems(ACCOUNT)).toEqual([])
  })
})

describe('the refusals the plan makes about the level itself', () => {
  /**
   * The level the refusals are made about: the missing postage, one light
   * item. Built by hand rather than drawn, so a test may say **which** boss
   * it means.
   */
  function theLevel(): Level {
    const family = faultFamily('cart-total-omits-shipping')
    if (family === undefined) throw new Error('the family is gone')
    const variant = family.variants.find((candidate) => candidate.id === 'one-light-item')
    if (variant === undefined) throw new Error('the variant is gone')
    const built = levelFor(family, variant)
    if (!built.ok) throw new Error(built.reason)
    return built.level
  }

  it('refuses a level whose boss names a family that does not exist', () => {
    const level = theLevel()
    const broken: Level = {
      ...level,
      boss: { familyId: 'no-such-family', variant: 'one-light-item' },
    }

    const result = levelPlan(broken, BASE_TARGET, {
      scenario: scenarioOf(level),
      account: ACCOUNT,
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('there is no fault family called "no-such-family"')
  })

  it('refuses a level whose boss names a variant the family does not have', () => {
    const level = theLevel()
    const broken: Level = {
      ...level,
      boss: { familyId: 'cart-total-omits-shipping', variant: 'no-such-variant' },
    }

    const result = levelPlan(broken, BASE_TARGET, {
      scenario: scenarioOf(level),
      account: ACCOUNT,
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('has no variant called "no-such-variant"')
  })

  it('refuses a level no walk covers', () => {
    const level = theLevel()

    // The table is a **parameter**, so a level with no walk at all can be
    // handed in — and the plan says so instead of walking nothing.
    const result = levelPlan(level, BASE_TARGET, {
      scenario: scenarioOf(level),
      account: ACCOUNT,
      table: {},
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('there is no walk for the fault family')
    expect(result.reason).toContain('cart-total-omits-shipping')
  })

  it('refuses an account the shop would refuse', () => {
    const level = theLevel()

    const result = levelPlan(level, BASE_TARGET, {
      scenario: scenarioOf(level),
      account: { email: 'not-an-address', password: 'long-enough-password' },
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('not an address the shop would accept')
  })

  it('refuses a product name the shop could not read', () => {
    const level = theLevel()
    const scenario = scenarioOf(level)

    // The ids are the level's own, so the catalogue is right; the **name** is
    // not, and a name that carries a line of the shop's own summary would
    // break every read of that line.
    const renamed: ShopScenario = {
      ...scenario,
      products: scenario.products.map((product) => ({
        ...product,
        name: `Subtotal ${product.name}`,
      })),
    }

    const result = levelPlan(level, BASE_TARGET, { scenario: renamed, account: ACCOUNT })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('carries the word "Subtotal"')
  })

  it('refuses a level whose own numbers cannot show its boss', () => {
    // The basket is above the free-postage threshold, so the postage is
    // nothing — and a total that forgot the postage would still add up. The
    // level says so before a browser is opened.
    const level = theLevel()
    const scenario = scenarioOf(level)
    const expensive: ShopScenario = {
      ...scenario,
      products: scenario.products.map((product) => ({
        ...product,
        prices: { ...product.prices, '1': scenario.rules.freeShippingThreshold + 1 },
      })),
    }

    const result = levelPlan(level, BASE_TARGET, { scenario: expensive, account: ACCOUNT })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('the basket is above the free-postage threshold')
  })

  it('refuses a plan the schema would have to repair', () => {
    const level = theLevel()

    // A step with **no risk class**: the schema would repair it upwards, and
    // a plan that was repaired is a plan nobody approved.
    const table: LevelWalkTable = {
      ...shopWalkTable(),
      'cart-total-omits-shipping': () => ({
        ok: true,
        walk: {
          steps: [
            goTo(`${BASE_TARGET.origin}/`),
            { action: { type: 'read_text', selector: summaryLine(SUBTOTAL_LABEL) } } as unknown as PlanStep,
            readOf(TOTAL_LINE),
          ],
          check: {
            kind: 'amounts_match',
            terms: [{ selector: summaryLine(SUBTOTAL_LABEL), sign: 1 }],
            total: { selector: TOTAL_LINE },
            tolerance: 0.01,
          },
        },
      }),
    }

    const result = levelPlan(level, BASE_TARGET, {
      scenario: scenarioOf(level),
      account: ACCOUNT,
      table,
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('the plan was not whole')
  })

  it('refuses a plan the schema does not accept', () => {
    const level = theLevel()

    // A step whose action the runner does not know: the schema refuses it,
    // and the plan carries that refusal rather than a plan.
    const table: LevelWalkTable = {
      ...shopWalkTable(),
      'cart-total-omits-shipping': () => ({
        ok: true,
        walk: {
          steps: [
            goTo(`${BASE_TARGET.origin}/`),
            { action: { type: 'run_javascript' }, risk: 'read' } as unknown as PlanStep,
            readOf(TOTAL_LINE),
          ],
          check: {
            kind: 'amounts_match',
            terms: [{ selector: TOTAL_LINE, sign: 1 }],
            total: { selector: TOTAL_LINE },
            tolerance: 0.01,
          },
        },
      }),
    }

    const result = levelPlan(level, BASE_TARGET, {
      scenario: scenarioOf(level),
      account: ACCOUNT,
      table,
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('step 1')
  })

  it('refuses a product the shop sells at no weight the level can buy', () => {
    const level = theLevel()
    const scenario = scenarioOf(level)

    // The ids are the level's own and the names are the level's own; the
    // **price** is not — the shop sells this at no weight the walk can buy,
    // so the walk has nothing to price and the plan says so before a browser
    // is opened.
    const unweighed: ShopScenario = {
      ...scenario,
      products: scenario.products.map((product) => ({
        ...product,
        prices: Object.fromEntries(
          Object.entries({ ...product.prices, '250': 100 }).filter(
            ([weight]) => weight !== LEVEL_WEIGHT_GRAMS,
          ),
        ),
      })),
    }

    const result = levelPlan(level, BASE_TARGET, { scenario: unweighed, account: ACCOUNT })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('at no weight the level can buy')
  })

  it('refuses a check whose term names a line the walk never reads', () => {
    const level = theLevel()

    // The check is of the right kind, and its **total** names a line the walk
    // reads — but one of its **terms** names a line the walk never reads, so
    // the rule could never be judged.
    const table: LevelWalkTable = {
      ...shopWalkTable(),
      'cart-total-omits-shipping': () => ({
        ok: true,
        walk: {
          steps: [goTo(`${BASE_TARGET.origin}/`), readOf(TOTAL_LINE)],
          check: {
            kind: 'amounts_match',
            terms: [{ selector: 'tr:has-text("Shipping") td.num', sign: 1 }],
            total: { selector: TOTAL_LINE },
            tolerance: 0.01,
          },
        },
      }),
    }

    const result = levelPlan(level, BASE_TARGET, {
      scenario: scenarioOf(level),
      account: ACCOUNT,
      table,
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('the walk has no step that reads')
    expect(result.reason).toContain('Shipping')
  })

  it('refuses a check whose total names a line the walk never reads', () => {
    const level = theLevel()

    // The **terms** read a line the walk reads; the **total** does not, so
    // the rule has nothing to compare against.
    const table: LevelWalkTable = {
      ...shopWalkTable(),
      'cart-total-omits-shipping': () => ({
        ok: true,
        walk: {
          steps: [goTo(`${BASE_TARGET.origin}/`), readOf(TOTAL_LINE)],
          check: {
            kind: 'amounts_match',
            terms: [{ selector: TOTAL_LINE, sign: 1 }],
            total: { selector: 'tr:has-text("Shipping") td.num' },
            tolerance: 0.01,
          },
        },
      }),
    }

    const result = levelPlan(level, BASE_TARGET, {
      scenario: scenarioOf(level),
      account: ACCOUNT,
      table,
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('the walk has no step that reads')
    expect(result.reason).toContain('Shipping')
  })

  it('refuses a level that walks a page the app does not have', () => {
    const level = theLevel()

    // The route names a page the shop does not have, so the run's own
    // allowlist cannot be built — and the plan says so rather than handing
    // out a policy that reaches a path nobody declared.
    const broken: Level = { ...level, route: [...level.route, 'no-such-page'] }

    const result = levelPlan(broken, BASE_TARGET, {
      scenario: scenarioOf(level),
      account: ACCOUNT,
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('"no-such-page" is not a kind of page the app knows')
  })
})

describe("the arena's copies of the shop's own rules", () => {
  it('reads the shop\'s own address rule', () => {
    const server = readFileSync(new URL('../../demo/server.mjs', import.meta.url), 'utf8')
    const rule = /const EMAIL_RE = (\/.*\/)/.exec(server)?.[1]
    expect(rule).toBeDefined()
    if (rule === undefined) return

    // The shop's own rule, read out of the shop's own source.
    const shopRule = new RegExp(rule.slice(1, -1))
    for (const good of ['a@b.com', 'level.runner@example.com']) {
      expect(shopRule.test(good)).toBe(true)
      expect(SHOP_EMAIL_SHAPE.test(good)).toBe(true)
    }
    for (const bad of ['not-an-address', 'a@b', 'a b@c.com', '']) {
      expect(shopRule.test(bad)).toBe(false)
      expect(SHOP_EMAIL_SHAPE.test(bad)).toBe(false)
    }
  })

  it('reads the shop\'s own password rule', () => {
    const server = readFileSync(new URL('../../demo/server.mjs', import.meta.url), 'utf8')
    const rule = /password\.length < (\d+)/.exec(server)?.[1]
    expect(rule).toBeDefined()
    expect(Number(rule)).toBe(SHOP_MINIMUM_PASSWORD)
  })

  it('rounds the way the shop rounds', () => {
    const pricing = readFileSync(new URL('../../demo/pricing.mjs', import.meta.url), 'utf8')
    expect(pricing).toContain('Math.round(value * 100) / 100')
    expect(moneyOf(1.005)).toBe(Math.round(1.005 * 100) / 100)
    expect(moneyOf(19.999)).toBe(20)
  })
})
