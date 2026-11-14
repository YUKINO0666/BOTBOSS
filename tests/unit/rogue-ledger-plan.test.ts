import { describe, expect, it } from 'vitest'

import { faultFamily, offeredFamilies } from '@/domain/rogue/fault-grammar'
import { parseLevel, type Level } from '@/domain/rogue/level'
import { appOf } from '@/domain/rogue/level-app'
import { levelPlan } from '@/domain/rogue/level/plan'
import { levelScenario } from '@/domain/rogue/level/scenario'
import { deriveLedgerScenario, type LedgerScenario } from '@/domain/rogue/apps/ledger'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The **program's own plan** (M9-T25).
 *
 * ## What is being held here
 *
 * The program is the **fifth** app and the **first one that is not a website**
 * ✅ — it is reached through a **terminal** ✅, and the tester **types** a
 * command ✅ and presses **Run** ✅. So the program's walk is the **first walk
 * that may change the target's state** ✅, and that brings three things this
 * file holds:
 *
 * 1. **the click is a write, and it says why** ✅ — a step that changes the
 *    target without a reason is refused by the gate ✅ (D-035);
 * 2. **the typed text never reaches the evidence** ✅ — and so it must not be
 *    in the **reason** either ✅ (D-036) ✅;
 * 3. **the permitted action set did not widen** ✅ — a `fill` and a `click` ✅,
 *    which the arena already had ✅ (spec §9 rule 4) ✅.
 *
 * And the program's own refusals ✅ — a scenario it is not armed with ✅, the
 * transactions that are not the level's own ✅, the transactions that cannot be
 * told apart ✅, and a family it has no walk for ✅.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

/** The program, as a run is allowed to see it. */
const TARGET: TargetDeclaration = {
  origin: 'http://127.0.0.1:3101',
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

/** The program's own first family — the statement's total. */
const LEDGER_FAMILY = 'statement-total-misses-the-last-line'

/** The program's own variant of it. */
const LEDGER_VARIANT = 'a-statement-with-three-entries'

/** The account the door hands the walk — the program has no sign-in. */
const ACCOUNT = { email: 'level@example.com', password: 'level-runner-password' }

/** A level of the program, built the way the grammar's own draw builds it. */
function aLedgerLevel(familyId = LEDGER_FAMILY, variantId = LEDGER_VARIANT): Level {
  const family = faultFamily(familyId)
  if (family === undefined) throw new Error('the program has no such family')
  const variant = family.variants.find((candidate) => candidate.id === variantId)
  if (variant === undefined) throw new Error('the family has no such variant')

  const drawn = appOf(family.app).drawContent({ seed: 'ledger-guard', shape: variant.shape })
  if (!drawn.ok) throw new Error(drawn.reason)

  const built = parseLevel({
    seed: 'ledger-guard',
    app: family.app,
    archetypes: [...variant.route],
    content: drawn.content,
    boss: { familyId: family.id, variant: variant.id },
    objectiveEn: family.guaranteeEn,
    objectiveTh: family.guaranteeTh,
    route: [...variant.route],
  })
  if (!built.ok) throw new Error(built.reason)
  return built.level
}

/** The scenario the program is armed with, for this level. */
function theScenario(level: Level): LedgerScenario {
  const derived = levelScenario(level)
  if (!derived.ok) throw new Error(derived.reason)
  if (!('transactions' in derived.scenario)) {
    throw new Error('the program did not answer with its own scenario')
  }
  return derived.scenario
}

describe('the program is an app the game can play', () => {
  it('offers families, and every one of them has a variant', () => {
    const families = offeredFamilies().filter((family) => family.app === 'ledger')
    expect(families.length).toBeGreaterThan(0)
    for (const family of families) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
    }
  })

  it('has a plan, and the plan walks the program', () => {
    const level = aLedgerLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
    })
    expect(built.ok, built.ok ? '' : built.reason).toBe(true)
    if (!built.ok) return

    // **The walk is the program's** ✅ — the terminal ✅, and nothing the shop
    // owns ✅.
    const urls = built.plan.steps
      .map((step) => (step.action.type === 'navigate' ? step.action.url : undefined))
      .filter((url): url is string => url !== undefined)
    expect(urls.some((url) => url.endsWith('/terminal'))).toBe(true)
    expect(urls.some((url) => url.includes('/cart'))).toBe(false)
    expect(urls.some((url) => url.includes('/product'))).toBe(false)
  })

  it('has a plan for every family and every variant it offers', () => {
    const families = offeredFamilies().filter((family) => family.app === 'ledger')
    expect(families.length).toBeGreaterThan(0)

    for (const family of families) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
      for (const variant of family.variants) {
        const level = aLedgerLevel(family.id, variant.id)
        const built = levelPlan(level, TARGET, {
          scenario: theScenario(level),
          account: ACCOUNT,
        })
        expect(built.ok, `${family.id} (${variant.id}): ${built.ok ? '' : built.reason}`).toBe(true)
      }
    }
  })

  it('judges the boss with the kind the catalogue names', () => {
    const family = faultFamily(LEDGER_FAMILY)
    expect(family?.judge.kind).toBe('amounts_match')

    const level = aLedgerLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
    })
    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.plan.checks[0]?.kind).toBe('amounts_match')
  })
})

describe("the program's walk is the first one that may change the target", () => {
  it('types a command and presses Run — the actions that already existed', () => {
    const level = aLedgerLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
    })
    expect(built.ok, built.ok ? '' : built.reason).toBe(true)
    if (!built.ok) return

    const kinds = built.plan.steps.map((step) => step.action.type)
    // **The permitted action set did not widen** ✅ — a `fill` ✅ and a `click`
    // ✅ are the actions the arena already had ✅ (spec §9 rule 4) ✅.
    expect(kinds).toContain('fill')
    expect(kinds).toContain('click')
    expect(kinds.every((kind) => ['navigate', 'fill', 'click', 'read_text'].includes(kind))).toBe(
      true,
    )
  })

  it('makes the click a write, and gives it a reason', () => {
    const level = aLedgerLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
    })
    expect(built.ok, built.ok ? '' : built.reason).toBe(true)
    if (!built.ok) return

    const click = built.plan.steps.find((step) => step.action.type === 'click')
    expect(click, 'the walk never presses Run').toBeDefined()
    // **A click is the one step that may change the target's state** ✅, so it
    // is a **write** ✅ and it says **why** ✅ — the gate refuses a step that
    // changes the target without a reason ✅ (D-035) ✅.
    expect(click?.risk).toBe('write')
    expect(click?.why, 'the write step says nothing about why').toBeTruthy()
  })

  it('never puts the typed text into the reason', () => {
    // **The typed text never reaches the evidence** ✅ (D-036) ✅ — the plan
    // record describes it as a **length and a digest** ✅ — and a reason that
    // repeated it would write it down ✅, in the one field the record keeps
    // whole ✅.
    const level = aLedgerLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
    })
    expect(built.ok, built.ok ? '' : built.reason).toBe(true)
    if (!built.ok) return

    const typed = built.plan.steps
      .map((step) => (step.action.type === 'fill' ? step.action.text : undefined))
      .filter((text): text is string => text !== undefined)
    expect(typed.length, 'the walk never types anything').toBeGreaterThan(0)

    for (const step of built.plan.steps) {
      if (step.why === undefined) continue
      for (const text of typed) {
        expect(step.why, `the reason repeats the text that was typed: "${text}"`).not.toContain(text)
      }
    }
  })
})

describe('the program refuses a level it cannot play', () => {
  it('refuses a scenario it is not armed with', () => {
    const level = aLedgerLevel()
    const built = levelPlan(level, TARGET, {
      // **The shop's scenario** ✅ — the wrong app's shape ✅.
      scenario: {
        products: [],
        rules: {},
        armedFaults: [],
      },
      account: ACCOUNT,
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('the program is not armed with a scenario it can serve')
  })

  it('refuses transactions that are not the level\'s own', () => {
    const level = aLedgerLevel()
    const scenario = theScenario(level)
    const built = levelPlan(level, TARGET, {
      scenario: { ...scenario, transactions: scenario.transactions.slice(1) },
      account: ACCOUNT,
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain(
      "the program is armed with transactions that are not the level's own",
    )
  })

  it('refuses two transactions that cannot be told apart', () => {
    const level = aLedgerLevel()
    const scenario = theScenario(level)
    const first = scenario.transactions[0]
    expect(first).toBeDefined()
    if (first === undefined) return

    const built = levelPlan(level, TARGET, {
      scenario: {
        ...scenario,
        transactions: [...scenario.transactions, { ...first }],
      },
      account: ACCOUNT,
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('so a line that names it would name two')
  })

  it('refuses a level whose credits and balance would hide the fault', () => {
    //
    // **Two walks would fail for the wrong reason** ✅ on such a level ✅:
    //
    // - the walk for the **empty statement** ✅ asks the program about the
    //   credits ✅ — and a level that **has** credits ✅ would get entries
    //   printed ✅, so the check would fail for a reason that is not the fault
    //   ✅;
    // - the walk for the **balance warning** ✅ asks the program for its
    //   balance ✅ — and a level whose balance is **fine** ✅ gets no warning
    //   ✅, so the check would fail for a reason that is not the fault ✅.
    //
    // So both walks **refuse** such a level ✅, in words ✅, before a browser
    // is opened ✅.
    const family = faultFamily('empty-statement-is-not-reported')
    const variant = family?.variants.find((candidate) => candidate.id === 'a-statement-with-no-credits')
    expect(family).toBeDefined()
    expect(variant).toBeDefined()
    if (family === undefined || variant === undefined) return

    const built = parseLevel({
      seed: 'ledger-guard',
      app: family.app,
      archetypes: ['terminal'],
      content: [
        { id: 'salary', label: 'Salary', labelTh: 'เงินเดือน', kind: 'credit', amount: 900 },
        { id: 'refund', label: 'Refund', labelTh: 'เงินคืน', kind: 'credit', amount: 400 },
      ],
      boss: { familyId: family.id, variant: variant.id },
      objectiveEn: family.guaranteeEn,
      objectiveTh: family.guaranteeTh,
      route: ['terminal'],
    })
    expect(built.ok, built.ok ? '' : built.reason).toBe(true)
    if (!built.ok) return

    // **The empty statement** ✅ — the level holds credits ✅, so the program
    // would print entries ✅.
    const emptyStatement = levelPlan(built.level, TARGET, {
      scenario: theScenario(built.level),
      account: ACCOUNT,
    })
    expect(emptyStatement.ok).toBe(false)
    if (!emptyStatement.ok) {
      expect(emptyStatement.reason).toContain('the level holds credits')
    }

    // **The balance** ✅ — the level's balance is **above** the minimum ✅, so
    // the program would print no warning ✅. And this is **another level** ✅:
    // the walk a plan takes is the one its **own boss** names ✅ — so the
    // balance's walk is walked by a level whose boss is the balance ✅.
    const balanceFamily = faultFamily('negative-balance-is-not-warned')
    const balanceVariant = balanceFamily?.variants.find(
      (candidate) => candidate.id === 'a-balance-below-the-minimum',
    )
    expect(balanceFamily).toBeDefined()
    expect(balanceVariant).toBeDefined()
    if (balanceFamily === undefined || balanceVariant === undefined) return

    const balanceLevel = parseLevel({
      seed: 'ledger-guard',
      app: balanceFamily.app,
      archetypes: ['terminal'],
      content: built.level.content,
      boss: { familyId: balanceFamily.id, variant: balanceVariant.id },
      objectiveEn: balanceFamily.guaranteeEn,
      objectiveTh: balanceFamily.guaranteeTh,
      route: ['terminal'],
    })
    expect(balanceLevel.ok, balanceLevel.ok ? '' : balanceLevel.reason).toBe(true)
    if (!balanceLevel.ok) return

    const quietAccount = levelPlan(balanceLevel.level, TARGET, {
      scenario: theScenario(balanceLevel.level),
      account: ACCOUNT,
    })
    expect(quietAccount.ok).toBe(false)
    if (!quietAccount.ok) {
      expect(quietAccount.reason).toContain('the balance is not below the minimum')
    }
  })

  it('refuses a family it has no walk for', () => {
    const level = aLedgerLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
      // **A family the program has no walk for** ✅ — the walk table is the
      // program's own ✅, so the program says so ✅.
      table: { 'a-family-nobody-plays': () => ({ ok: false, reason: 'no walk' }) },
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('there is no walk for the fault family')
  })
})

describe("the program's own scenario", () => {
  it('refuses a shape it does not perform', () => {
    const level = aLedgerLevel()
    const derived = deriveLedgerScenario({
      shape: 'a-shape-the-program-never-performed',
      content: level.content,
      armedFaults: [],
    })
    expect(derived.ok).toBe(false)
    if (derived.ok) return
    expect(derived.reason).toContain('the program does not perform')
  })

  it('refuses content that is not the program\'s', () => {
    const derived = deriveLedgerScenario({
      shape: 'a-ledger-with-three-transactions',
      content: [{ id: 'x', label: 'Not a transaction' }],
      armedFaults: [],
    })
    expect(derived.ok).toBe(false)
    if (derived.ok) return
    expect(derived.reason).toContain("the level's transactions are not the program's")
  })

  it('serves the transactions the level brought, and the program\'s own rules', () => {
    const level = aLedgerLevel()
    const derived = deriveLedgerScenario({
      shape: 'a-ledger-with-three-transactions',
      content: level.content,
      armedFaults: [LEDGER_FAMILY],
    })
    expect(derived.ok, derived.ok ? '' : derived.reason).toBe(true)
    if (!derived.ok) return

    // **The program's own rules** ✅ — a minimum balance ✅, and nothing else
    // ✅: a program has no postage ✅ and no tax ✅.
    expect(derived.scenario.rules.minBalance).toBe(0)
    expect(Object.keys(derived.scenario.rules)).toEqual(['minBalance'])
    expect(derived.scenario.armedFaults).toEqual([LEDGER_FAMILY])
  })
})
