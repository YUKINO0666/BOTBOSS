import { mkdtemp, rm } from 'node:fs/promises'
import { readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'

import { RunItem } from '@/app/_components/run-item'
import { openDatabase, type Db } from '@/db/database'
import { findRun } from '@/db/repositories/runs'
import { gameWordsHeld } from '@/domain/arena/vocabulary'
import { localScope } from '@/domain/people/scope'
import { faultFamily } from '@/domain/rogue/fault-grammar'
import {
  ConditionSchema,
  conditionHolds,
  evaluateConditions,
  judgeConditionList,
  RunFactsSchema,
  type Condition,
  type RunFacts,
} from '@/domain/rogue/item/condition'
import { EffectSchema, effectAvailability, type Effect } from '@/domain/rogue/item/effect'
import { ITEMS, item, itemForFamily, ItemSchema } from '@/domain/rogue/item/catalogue'
// **The judgement is in the public face** (M9-T14): the catalogue holds the
// family, and the judgement of an item's condition is a thing anybody may ask
// for — so it lives where the item's own words are.
import { judgeItem } from '@/domain/rogue/item/public-item'
// **The public face's own shape** — the guard below asks whether a name from
// the private vocabulary is one of the fields a client may read.
import { PublicItemObject } from '@/domain/rogue/item/public-item'
import { findPrivateFace, PRIVATE_FACE_VOCABULARY } from '@/domain/rogue/private-face'
import { buildRunReport } from '@/domain/reports/build-report'
import type { StoredCheck, StoredRun } from '@/domain/reports/records'

/**
 * The item category (M9-T13, D-073).
 *
 * ## What this file holds
 *
 * The plan's own verification for this task is two sentences: *"each item
 * fires on a run that meets its condition and does not fire on one that does
 * not; an item never turns a value into a rule."* Both are proved here.
 *
 * The third thing proved here is the rule D-073 §3 puts first: **an item that
 * does not fire says so.** A report that said nothing about an item would let
 * a reader believe the item had helped, and rule 8 is the reason: a label
 * that can lie is worse than no label.
 *
 * ## Why the purse is in the catalogue and cannot be used
 *
 * The PM's answer on 2026-11-09 was *"ยังไม่อนุมัติ — เก็บไว้แต่เปิดใช้ไม่ได้"*: not
 * approved yet — keep it, but it cannot be used. So the item stays in the
 * catalogue, its effect stays in the language, and the **effect is refused**
 * wherever it appears — the refusal is on the *kind*, because a bound change
 * is a bound change however it is spelled.
 */

const ITEM_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'src',
  'domain',
  'rogue',
  'item',
)

let root = ''
let db: Db

afterEach(async () => {
  db?.close()
  db = undefined as unknown as Db
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

/**
 * The game nouns a text names — **the longest word wins**.
 *
 * **The answer comes from the vocabulary itself** ✅ ✅ (D-150 ✅ ✅): the rule
 * — *the longest word wins* ✅ ✅ — is the vocabulary's own ✅ ✅, because the
 * vocabulary's Thai words **overlap** ✅ ✅ — the clue's word holds the probe's
 * word ✅ ✅ (*"เบาะแสง"* holds *"เบาะ"* ✅ ✅) — so a text that names the
 * **clue** must not also be counted as naming the **probe** ✅ ✅, and the
 * **longer** word is the one the text means ✅ ✅.
 *
 * **One rule, one place** ✅ ✅ — two answers to *"which words does this text
 * name?"* would be two answers to one question ✅ ✅.
 */
function nounsNamed(text: string, language: 'en' | 'th'): string[] {
  return gameWordsHeld(text, language)
}

/** The facts a run holds. */
function facts(overrides: Partial<RunFacts> = {}): RunFacts {  return RunFactsSchema.parse({
    actionsUsed: 0,
    budgetLeft: 30,
    findings: 0,
    checksPassed: 0,
    levelDifficulty: 'easy',
    hasFailedAction: false,
    isBlocked: false,
    ...overrides,
  })
}

/** A run's row. */
function aRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-1',
    targetUrl: 'http://127.0.0.1:3101/',
    status: 'verified',
    startedAt: 0,
    actionCount: 0,
    resultSummary: 'nothing was found',
    plannerMode: 'scripted',
    stopReason: 'the plan finished',
    stopDetail: 'every step ran',
    maxActions: 30,
    elapsedMs: 120,
    ...overrides,
  }
}

/** A check's row — a value that failed. */
function aFailedCheck(overrides: Partial<StoredCheck> = {}): StoredCheck {
  return {
    id: 'check-1',
    runId: 'run-1',
    index: 1,
    kind: 'amount_is',
    strength: 'value',
    verdict: 'fail',
    reason: 'the page said 100 and the plan wrote 120',
    evidenceCount: 2,
    ...overrides,
  }
}

/** The item with this id — the catalogue has six, and a test must not guess. */
function theItem(id: string) {
  const found = item(id)
  if (found === undefined) throw new Error(`there is no item ${id}`)
  return found
}

describe('the catalogue of items', () => {
  it('holds six items, each with an id, a name in two languages and a boundary in two languages', () => {
    expect(ITEMS.length).toBe(6)
    for (const entry of ITEMS) {
      expect(entry.id.length, 'an item without a name').toBeGreaterThan(0)
      expect(entry.nameEn.length, `${entry.id} has no English name`).toBeGreaterThan(0)
      expect(entry.nameTh.length, `${entry.id} has no Thai name`).toBeGreaterThan(0)
      expect(entry.boundary.en.length, `${entry.id} has no boundary in English`).toBeGreaterThan(0)
      expect(entry.boundary.th.length, `${entry.id} has no boundary in Thai`).toBeGreaterThan(0)
    }
  })

  it('gives every item its own id', () => {
    const ids = ITEMS.map((entry) => entry.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('drops one item per family, and no family drops two', () => {
    const families = ITEMS.map((entry) => entry.familyId)
    expect(new Set(families).size, 'one family drops two items').toBe(families.length)
    for (const entry of ITEMS) {
      expect(itemForFamily(entry.familyId)?.id, `${entry.id} is not the item its family drops`).toBe(
        entry.id,
      )
    }
  })

  it('names a family the grammar knows', () => {
    for (const entry of ITEMS) {
      expect(faultFamily(entry.familyId), `${entry.id} names a family that does not exist`).toBeDefined()
    }
  })

  it('holds only conditions that can be read', () => {
    for (const entry of ITEMS) {
      expect(judgeConditionList(entry.condition), `${entry.id} has an unreadable condition`).toBeUndefined()
    }
  })

  it('speaks two languages — the Thai is not the English', () => {
    for (const entry of ITEMS) {
      expect(entry.nameTh, `${entry.id} names itself in English twice`).not.toBe(entry.nameEn)
      expect(entry.boundary.th, `${entry.id} says its boundary in English twice`).not.toBe(entry.boundary.en)
    }
  })

  it('names the same game noun in both languages', () => {
    // **The two languages must say the same thing** ✅ ✅ — and the item that
    // did not ✅ ✅ is why this guard exists ✅ ✅: the accountant's eye said
    // *"lead"* ✅ ✅ in English ✅ ✅ while its Thai said *"เบาะแส"* ✅ ✅ (a
    // **clue** ✅ ✅) ✅ ✅ — two different things under two names ✅ ✅ ⚠️ ✅,
    // and a player reading the two would not know which one the item gives
    // ✅ ✅ ✅.
    //
    // **The rule is the vocabulary's own** ✅ ✅ (GAME.md §8, item D ✅ ✅): a
    // word the game has a name for is **that** word ✅ ✅ — in both languages
    // ✅ ✅.
    for (const entry of ITEMS) {
      expect(
        nounsNamed(entry.boundary.en, 'en'),
        `${entry.id} names a different game noun in Thai than in English`,
      ).toEqual(nounsNamed(entry.boundary.th, 'th'))
    }
  })
})

describe('the condition language', () => {
  it('asks each form about the run’s own facts', () => {
    const cases: readonly { condition: Condition; holds: RunFacts; fails: RunFacts }[] = [
      {
        condition: { kind: 'actionsUsed', op: '>=', n: 12 },
        holds: facts({ actionsUsed: 12 }),
        fails: facts({ actionsUsed: 11 }),
      },
      {
        condition: { kind: 'budgetLeft', op: '<=', n: 5 },
        holds: facts({ budgetLeft: 5 }),
        fails: facts({ budgetLeft: 6 }),
      },
      {
        condition: { kind: 'findings', op: '===', n: 0 },
        holds: facts({ findings: 0 }),
        fails: facts({ findings: 1 }),
      },
      {
        condition: { kind: 'checksPassed', op: '===', n: 0 },
        holds: facts({ checksPassed: 0 }),
        fails: facts({ checksPassed: 1 }),
      },
      {
        condition: { kind: 'firstNActions', n: 5 },
        holds: facts({ actionsUsed: 4 }),
        fails: facts({ actionsUsed: 5 }),
      },
      {
        condition: { kind: 'afterAFailedAction' },
        holds: facts({ hasFailedAction: true }),
        fails: facts({ hasFailedAction: false }),
      },
      {
        condition: { kind: 'runBlocked' },
        holds: facts({ isBlocked: true }),
        fails: facts({ isBlocked: false }),
      },
      {
        condition: { kind: 'levelDifficulty', atLeast: 'hard' },
        holds: facts({ levelDifficulty: 'hard' }),
        fails: facts({ levelDifficulty: 'medium' }),
      },
    ]

    expect(cases.length).toBe(8)
    for (const entry of cases) {
      expect(conditionHolds(entry.condition, entry.holds), `${entry.condition.kind} did not hold`).toBe(true)
      expect(conditionHolds(entry.condition, entry.fails), `${entry.condition.kind} held when it should not`).toBe(
        false,
      )
    }
  })

  it('reports the first condition that does not hold', () => {
    const conditions = ConditionSchema.array().parse([
      { kind: 'findings', op: '===', n: 0 },
      { kind: 'actionsUsed', op: '>=', n: 12 },
    ])
    const outcome = evaluateConditions(conditions, facts({ findings: 1, actionsUsed: 20 }))
    expect(outcome.holds).toBe(false)
    expect(outcome.holds === false ? outcome.conditionKind : undefined).toBe('findings')
  })

  it('refuses a list with nothing in it', () => {
    expect(judgeConditionList([])).toEqual({ kind: 'empty' })
  })

  it('refuses two conditions of the same kind', () => {
    const problem = judgeConditionList([
      { kind: 'actionsUsed', op: '>=', n: 12 },
      { kind: 'actionsUsed', op: '<', n: 5 },
    ])
    expect(problem).toEqual({ kind: 'duplicateKind', conditionKind: 'actionsUsed' })
  })

  it('refuses the opening and the count together — one fact, two spellings', () => {
    const problem = judgeConditionList([
      { kind: 'firstNActions', n: 5 },
      { kind: 'actionsUsed', op: '>=', n: 12 },
    ])
    expect(problem).toEqual({ kind: 'twoSpellings' })
  })

  it('refuses a condition that always holds — it says nothing', () => {
    expect(judgeConditionList([{ kind: 'actionsUsed', op: '>=', n: 0 }])).toEqual({
      kind: 'trivial',
      conditionKind: 'actionsUsed',
      triviality: 'always',
    })
    expect(judgeConditionList([{ kind: 'levelDifficulty', atLeast: 'easy' }])).toEqual({
      kind: 'trivial',
      conditionKind: 'levelDifficulty',
      triviality: 'always',
    })
  })

  it('refuses a condition that can never hold — the item could never fire', () => {
    expect(judgeConditionList([{ kind: 'actionsUsed', op: '<', n: 0 }])).toEqual({
      kind: 'trivial',
      conditionKind: 'actionsUsed',
      triviality: 'never',
    })
    expect(judgeConditionList([{ kind: 'firstNActions', n: 0 }])).toEqual({
      kind: 'trivial',
      conditionKind: 'firstNActions',
      triviality: 'never',
    })
  })

  it('refuses to build an item whose condition cannot be read', () => {
    const result = ItemSchema.safeParse({
      id: 'a-made-up-item',
      nameEn: 'a made-up item',
      nameTh: 'ของที่ไม่มีจริง',
      familyId: 'cart-total-omits-shipping',
      condition: [
        { kind: 'actionsUsed', op: '>=', n: 12 },
        { kind: 'actionsUsed', op: '<', n: 5 },
      ],
      effect: { kind: 'extraLeads', count: 1 },
      boundary: { en: 'nothing', th: 'ไม่มีอะไร' },
    })
    expect(result.success, 'an item with a contradictory condition was built').toBe(false)
  })

  it('says **which** problem stopped the item — a refusal without a reason is a shrug', () => {
    // The mutation proof found this: the reason inside the refusal message
    // was not held by any test, so the message could be emptied and the
    // guard would still be green. The four reasons are named here, one by one.
    expect(reasonFor([])).toContain('a condition list with nothing in it is not a condition')
    expect(
      reasonFor([
        { kind: 'actionsUsed', op: '>=', n: 12 },
        { kind: 'actionsUsed', op: '<', n: 5 },
      ]),
    ).toContain('two conditions of the kind actionsUsed cannot both hold')
    expect(
      reasonFor([
        { kind: 'firstNActions', n: 5 },
        { kind: 'actionsUsed', op: '>=', n: 12 },
      ]),
    ).toContain('the opening and the count are one fact in two spellings')
    expect(reasonFor([{ kind: 'actionsUsed', op: '>=', n: 0 }])).toContain(
      'the condition actionsUsed always holds, so it says nothing',
    )
    expect(reasonFor([{ kind: 'actionsUsed', op: '<', n: 0 }])).toContain(
      'the condition actionsUsed can never hold, so the item could never fire',
    )
  })
})

/**
 * The reason the item was refused, as the schema's own message says it.
 *
 * An empty string when the item was **accepted** — so a test that wants a
 * reason fails on a message that is not there.
 */
function reasonFor(condition: readonly Condition[]): string {
  const result = ItemSchema.safeParse({
    id: 'a-made-up-item',
    nameEn: 'a made-up item',
    nameTh: 'ของที่ไม่มีจริง',
    familyId: 'cart-total-omits-shipping',
    condition,
    effect: { kind: 'extraLeads', count: 1 },
    boundary: { en: 'nothing', th: 'ไม่มีอะไร' },
  })
  if (result.success) return ''
  return result.error.issues.map((issue) => issue.message).join(' ')
}

describe('the effect language', () => {
  it('refuses an effect with no amount', () => {
    const result = EffectSchema.safeParse({ kind: 'extraLeads', count: 0 })
    expect(result.success, 'an effect that does nothing was accepted').toBe(false)
  })

  it('refuses the effect that changes a bound', () => {
    const availability = effectAvailability({ kind: 'extraActions', count: 6 })
    expect(availability.available, 'the purse’s bound change was allowed').toBe(false)
    expect(availability.available === false ? availability.refusal.kind : undefined).toBe(
      'boundChangeNeedsApproval',
    )
  })

  it('allows every other effect', () => {
    const allowed: readonly Effect[] = [
      { kind: 'extraLeads', count: 1 },
      { kind: 'retryFailedAction', count: 1 },
      { kind: 'freeSourcePeek', count: 1 },
      { kind: 'freeReverify', count: 1 },
      { kind: 'forgiveOneInconclusive' },
    ]
    for (const effect of allowed) {
      expect(effectAvailability(effect).available, `${effect.kind} was refused`).toBe(true)
    }
  })

  it('refuses the bound change wherever it appears — the refusal is on the kind', () => {
    const made = ItemSchema.parse({
      id: 'another-purse',
      nameEn: 'another purse',
      nameTh: 'ถุงเงินอีกใบ',
      familyId: 'cart-total-omits-shipping',
      condition: [{ kind: 'afterAFailedAction' }],
      effect: { kind: 'extraActions', count: 1 },
      boundary: { en: 'nothing', th: 'ไม่มีอะไร' },
    })
    const outcome = judgeItem(made, facts({ hasFailedAction: true }))
    expect(outcome.fired, 'a bound change slipped in under another item’s name').toBe(false)
    expect(outcome.fired === false ? outcome.reason.kind : undefined).toBe('effectRefused')
  })
})

describe('the item fires', () => {
  it('fires the accountant’s eye when nothing was found after twelve actions', () => {
    const outcome = judgeItem(
      theItem('accountants-eye'),
      facts({ actionsUsed: 12, findings: 0 }),
    )
    expect(outcome.fired).toBe(true)
    expect(outcome.fired ? outcome.effect.kind : undefined).toBe('extraLeads')
  })

  it('does not fire the accountant’s eye when something was already found', () => {
    const outcome = judgeItem(
      theItem('accountants-eye'),
      facts({ actionsUsed: 20, findings: 1 }),
    )
    expect(outcome.fired).toBe(false)
    expect(outcome.fired === false ? outcome.reason.kind : undefined).toBe('conditionNotMet')
  })

  it('fires the source lens only in the opening', () => {
    expect(judgeItem(theItem('source-lens'), facts({ actionsUsed: 4 })).fired).toBe(true)
    expect(judgeItem(theItem('source-lens'), facts({ actionsUsed: 5 })).fired).toBe(false)
  })

  it('fires the second attempt after something has gone wrong', () => {
    const outcome = judgeItem(
      theItem('second-attempt'),
      facts({ hasFailedAction: true }),
    )
    expect(outcome.fired).toBe(true)
    expect(outcome.fired ? outcome.effect.kind : undefined).toBe('retryFailedAction')
  })

  it('does not fire the second attempt on a clean run', () => {
    expect(judgeItem(theItem('second-attempt'), facts({ hasFailedAction: false })).fired).toBe(false)
  })

  it('fires the compass when the run is blocked', () => {
    const outcome = judgeItem(theItem('compass'), facts({ isBlocked: true }))
    expect(outcome.fired).toBe(true)
    expect(outcome.fired ? outcome.effect.kind : undefined).toBe('retryFailedAction')
  })

  it('does not fire the compass on a run that was never blocked', () => {
    expect(judgeItem(theItem('compass'), facts({ isBlocked: false })).fired).toBe(false)
  })

  it('fires the receipt when nothing has been established', () => {
    const outcome = judgeItem(theItem('receipt'), facts({ checksPassed: 0 }))
    expect(outcome.fired).toBe(true)
    expect(outcome.fired ? outcome.effect.kind : undefined).toBe('freeReverify')
  })

  it('does not fire the receipt once a check has passed', () => {
    expect(judgeItem(theItem('receipt'), facts({ checksPassed: 1 })).fired).toBe(false)
  })

  it('does not fire the purse even on a hard level — the bound change has no word yet', () => {
    const outcome = judgeItem(theItem('purse'), facts({ levelDifficulty: 'hard' }))
    expect(outcome.fired, 'the purse fired without the PM’s word').toBe(false)
    expect(outcome.fired === false ? outcome.reason.kind : undefined).toBe('effectRefused')
  })

  it('says the refusal before the condition, because the refusal does not depend on the run', () => {
    const outcome = judgeItem(theItem('purse'), facts({ levelDifficulty: 'easy' }))
    expect(outcome.fired === false ? outcome.reason.kind : undefined).toBe('effectRefused')
  })
})

describe('the two faces of an item', () => {
  it('the scanner finds a client that imports the item catalogue’s private half', () => {
    // The **lint rule** refuses the import in the editor; this scanner is the
    // half that can be *proved* to fail (D-047's method). Without it, the
    // family ids could reach the browser and only the editor would say no.
    const found = findPrivateFace(
      "import { itemForFamily } from '@/domain/rogue/item/catalogue'\nexport const value = itemForFamily('x')\n",
    )
    expect(found.join(' ')).toMatch(/imports the item catalogue/)
  })

  it('the scanner finds a client that imports the inventory’s rules', () => {
    const found = findPrivateFace(
      "import { equipItem } from '@/domain/rogue/item/inventory'\nexport const value = equipItem\n",
    )
    expect(found.join(' ')).toMatch(/imports the inventory rules/)
  })

  it('the scanner stays quiet on a client that imports the item’s public face', () => {
    const found = findPrivateFace(
      "import { publicItem } from '@/domain/rogue/item/public-item'\nexport const value = publicItem\n",
    )
    expect(found).toEqual([])
  })

  it('the scanner stays quiet on a client that imports the public brief', () => {
    // The path is matched **with a boundary**: `rogue/level-brief` is not
    // `rogue/level`, and a guard that fires on the wrong thing is a guard
    // people turn off.
    const found = findPrivateFace(
      "import { FaultBriefSchema } from '@/domain/rogue/level-brief'\nexport const value = FaultBriefSchema\n",
    )
    expect(found).toEqual([])
  })

  it('the private vocabulary does not overlap the public item’s fields', () => {
    const publicFields = Object.keys(PublicItemObject.shape)
    for (const name of PRIVATE_FACE_VOCABULARY) {
      expect(publicFields, `${name} is a public field`).not.toContain(name)
    }
  })
})

describe('an item never changes what a check is', () => {
  it('reaches for nothing in the verification layer', () => {
    const forbidden = [
      '@/domain/verification/',
      'checkStrength',
      'classifyOutcome',
      'classifyStoredCheck',
      'isReportableFailure',
      'RULE_CONFIDENCE',
      'VALUE_CONFIDENCE',
    ]
    for (const file of readdirSync(ITEM_DIR)) {
      const text = readFileSync(path.join(ITEM_DIR, file), 'utf8')
      for (const needle of forbidden) {
        expect(text.includes(needle), `${file} reaches for ${needle}`).toBe(false)
      }
    }
  })

  it('classifies a run with an item exactly as the same run without one', () => {
    const checks = [aFailedCheck()]
    const without = buildRunReport({ run: aRun(), steps: [], checks, evidence: [] })
    const with_ = buildRunReport({
      run: aRun({ itemId: 'accountants-eye', itemEffect: 'extraLeads', itemEffectCount: 1 }),
      steps: [],
      checks,
      evidence: [],
    })

    expect(with_.finding?.classification).toBe(without.finding?.classification)
    expect(with_.finding?.confidence).toBe(without.finding?.confidence)
    expect(with_.finding?.strength).toBe(without.finding?.strength)
    expect(with_.finding?.verificationStatus).toBe(without.finding?.verificationStatus)
  })
})

describe('the report says what the item did', () => {
  it('has no item line for a run that carried no item', () => {
    const report = buildRunReport({ run: aRun(), steps: [], checks: [], evidence: [] })
    expect(report.item).toBeUndefined()
  })

  it('names the item, what it did and how much of it', () => {
    const report = buildRunReport({
      run: aRun({ itemId: 'accountants-eye', itemEffect: 'extraLeads', itemEffectCount: 1 }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(report.item?.fired).toBe(true)
    expect(report.item?.sentence).toContain('The accountant’s eye fired')
    expect(report.item?.sentence).toContain('one more clue')
  })

  it('takes the amount from the row, not from the catalogue', () => {
    const report = buildRunReport({
      run: aRun({ itemId: 'accountants-eye', itemEffect: 'extraLeads', itemEffectCount: 3 }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(report.item?.sentence).toContain('3 more clues')
  })

  it('says so when the item did not fire, and why', () => {
    const report = buildRunReport({
      run: aRun({ itemId: 'accountants-eye' }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(report.item?.fired).toBe(false)
    expect(report.item?.sentence).toContain('did not fire')
    expect(report.item?.sentence).toContain('its condition was not met')
  })

  it('says the bound change is the PM’s word, for the purse', () => {
    const report = buildRunReport({
      run: aRun({ itemId: 'purse' }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(report.item?.sentence).toContain('did not fire')
    expect(report.item?.sentence).toContain('the PM’s word')
  })

  it('shows an item this build does not know, rather than hiding it', () => {
    const report = buildRunReport({
      run: aRun({ itemId: 'an-item-from-the-future', itemEffect: 'extraLeads', itemEffectCount: 1 }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(report.item?.sentence).toContain('an item this build does not know')
    expect(report.item?.sentence).toContain('an-item-from-the-future')
  })

  it('shows an effect this build does not know, rather than hiding it', () => {
    const report = buildRunReport({
      run: aRun({ itemId: 'accountants-eye', itemEffect: 'an-effect-from-the-future' }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(report.item?.fired).toBe(true)
    expect(report.item?.sentence).toContain('an effect this build does not know')
    expect(report.item?.sentence).toContain('an-effect-from-the-future')
  })

  it('carries the boundary beside the sentence', () => {
    const report = buildRunReport({
      run: aRun({ itemId: 'accountants-eye', itemEffect: 'extraLeads', itemEffectCount: 1 }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(report.item?.boundary).toContain('never names the boss’s symptom')
  })
})

describe('the row carries the item', () => {
  it('reads the item back out of the run’s row', async () => {
    root = await mkdtemp(path.join(tmpdir(), 'bot-boss-item-'))
    db = openDatabase(path.join(root, 'arena.db'))
    db.run(
      `INSERT INTO test_runs (id, target_url, status, started_at, action_count, result_summary,
         planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms, item_id, item_effect, item_effect_count)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'run-with-an-item',
        'http://127.0.0.1:3101/',
        'verified',
        0,
        0,
        'nothing was found',
        'scripted',
        'the plan finished',
        'every step ran',
        30,
        120,
        'accountants-eye',
        'extraLeads',
        1,
      ],
    )

    const stored = findRun(db, 'run-with-an-item', localScope('local'))
    expect(stored?.itemId).toBe('accountants-eye')
    expect(stored?.itemEffect).toBe('extraLeads')
    expect(stored?.itemEffectCount).toBe(1)
  })

  it('leaves the item absent on a run that carried none', async () => {
    root = await mkdtemp(path.join(tmpdir(), 'bot-boss-item-'))
    db = openDatabase(path.join(root, 'arena.db'))
    db.run(
      `INSERT INTO test_runs (id, target_url, status, started_at, action_count, result_summary,
         planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'run-without-an-item',
        'http://127.0.0.1:3101/',
        'verified',
        0,
        0,
        'nothing was found',
        'scripted',
        'the plan finished',
        'every step ran',
        30,
        120,
      ],
    )

    const stored = findRun(db, 'run-without-an-item', localScope('local'))
    expect(stored?.itemId).toBeUndefined()
    expect(stored?.itemEffect).toBeUndefined()
    expect(stored?.itemEffectCount).toBeUndefined()
  })
})

describe('the panel', () => {
  it('renders the builder’s sentence and the boundary', () => {
    const markup = renderToStaticMarkup(
      createElement(RunItem, {
        item: {
          id: 'accountants-eye',
          name: 'the accountant’s eye',
          nameTh: 'ตาหน้าสมุดนักสืบ',
          fired: false,
          sentence: 'The accountant’s eye did not fire: its condition was not met.',
          sentenceTh: 'ตาหน้าสมุดนักสืบ ไม่ได้ทำงาน: เงื่อนไขของมันไม่ครบ',
          boundary: 'One more lead about where the level is, and never the boss’s symptom.',
          boundaryTh: 'ให้เบาะแสเพิ่มอีกหนึ่งเรื่องว่าอยู่ตรงไหน และไม่บอกอาการของบอสเด็ดขาด',
        },
      }),
    )
    expect(markup).toContain('data-testid="report-item"')
    expect(markup).toContain('did not fire: its condition was not met.')
    expect(markup).toContain('never the boss’s symptom')
  })
})
