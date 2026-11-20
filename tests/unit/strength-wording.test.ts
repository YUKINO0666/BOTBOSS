import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import type { Action } from '@/domain/actions/action-schema'
import type { ActionOutcome } from '@/domain/actions/action-outcome'
import { wordingFor } from '@/domain/arena/strength-wording'
import { riskFloor, type TestPlan } from '@/domain/plans/plan'
import {
  checkStrength,
  PlanCheckSchema,
  type PlanCheck,
  type PlanCheckKind,
} from '@/domain/verification/checks'
import { judgeChecks } from '@/domain/verification/verifier'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * What a strength means to a player (M10-T5 — GAME.md §7.6 and §8 C).
 *
 * The hunt's cards used to end with a word that told the player nothing:
 * whether the boss was broken, or whether what was found was still a
 * suspicion. The strength was in the data the whole time, and the **words**
 * were what the game was missing.
 *
 * This file proves three things, and each test names the mutation that would
 * turn it red (rule 9):
 *
 * 1. **The two strengths say two different things**, in English and in Thai.
 * 2. **The wording follows the check's kind, in code** — and the player
 *    cannot choose: a plan cannot name a strength, the check schemas are
 *    strict, and the strength that reaches the row is the kind's.
 * 3. **The screens show the wording** and not the raw strength word.
 */

/** The repository's root, so the screens can be read as text. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The kinds that are **rules** — a relation between the target's own facts.
 *
 * Two of them: the arithmetic rule of the missions (D-041) and the one rule
 * of the security catalogue (D-049). Everything else is a value.
 */
const RULE_KINDS: readonly PlanCheckKind[] = ['amounts_match', 'cookie_secure_on_https']

/**
 * One real check of every kind in the catalogue.
 *
 * The catalogue is closed (`PLAN_CHECK_KINDS`), so this map has an entry for
 * every kind in it — a new kind without one is a compile error, which is the
 * point: the table of what a kind means cannot quietly fall behind the
 * catalogue.
 */
const A_CHECK_OF_EVERY_KIND: Readonly<Record<PlanCheckKind, PlanCheck>> = {
  amounts_match: {
    kind: 'amounts_match',
    terms: [{ step: 0, sign: 1 }],
    total: 1,
    tolerance: 0.01,
  },
  text_is: { kind: 'text_is', step: 0, text: 'Sign in' },
  text_contains: { kind: 'text_contains', step: 0, text: 'Sign in' },
  text_lacks: { kind: 'text_lacks', step: 0, text: 'Sign in' },
  amount_is: { kind: 'amount_is', step: 0, amount: 10, tolerance: 0.01 },
  url_is: { kind: 'url_is', step: 0, url: 'http://127.0.0.1:3101/cart' },
  element_present: { kind: 'element_present', step: 0 },
  header_present: { kind: 'header_present', step: 0, header: 'x-content-type-options' },
  header_absent: { kind: 'header_absent', step: 0, header: 'server' },
  status_is: { kind: 'status_is', step: 0, status: 200 },
  location_within_origin: {
    kind: 'location_within_origin',
    step: 0,
    origin: 'http://127.0.0.1:3101',
  },
  cookie_secure_on_https: { kind: 'cookie_secure_on_https', step: 0 },
  cookie_flagged: { kind: 'cookie_flagged', step: 0, cookie: 'session', flag: 'Secure' },
  cookie_samesite: { kind: 'cookie_samesite', step: 0, cookie: 'session', sameSite: 'Lax' },
  source_lacks: { kind: 'source_lacks', step: 0, text: 'at Object.' },
}

/** A plan whose steps and checks the test chooses. */
function planOf(steps: readonly Action[], checks: readonly PlanCheck[]): TestPlan {
  return {
    missionId: 'test-mission',
    target: DEMO_TARGET,
    steps: steps.map((action) => ({ action, risk: riskFloor(action), why: undefined })),
    checks,
  }
}

/** A step that reads something. */
function read(selector = '#line'): Action {
  return { type: 'read_text', selector }
}

/** The outcome of a step that read something. */
function readOk(text: string, selector = '#line'): ActionOutcome {
  return { status: 'ok', result: { type: 'read_text', selector, text } }
}

// --- the two branches --------------------------------------------------------

describe('what a rule says', () => {
  it('says the target contradicts itself', () => {
    // Mutation: the rule branch reaching the value's words makes this red.
    const wording = wordingFor('rule')

    expect(wording.kind).toBe('boss')
    expect(wording.en).toBe('the target contradicts itself')
    expect(wording.th).toBe('เป้าหมายขัดแย้งกับตัวเอง')
  })

  it('does not claim a suspicion', () => {
    // Mutation: the rule branch gaining the value's claim makes this red — a
    // broken boss is not a suspicion, and saying so would make the player
    // doubt a finding that needs no doubt.
    const wording = wordingFor('rule')

    expect(wording.en.toLowerCase()).not.toContain('suspicion')
    expect(wording.th).not.toContain('ข้อสงสัย')
  })
})

describe('what a value says', () => {
  it('says it is still a suspicion that has to be proved', () => {
    // Mutation: the value branch reaching the rule's words makes this red.
    const wording = wordingFor('value')

    expect(wording.kind).toBe('suspicion')
    expect(wording.en).toBe('still a suspicion — it has to be proved')
    expect(wording.th).toBe('ยังเป็นข้อสงสัย — ต้องพิสูจน์')
  })

  it('does not claim the target contradicts itself', () => {
    // Mutation: the value branch gaining the rule's claim makes this red — the
    // whole point of the distinction is that a value has not established
    // anything.
    const wording = wordingFor('value')

    expect(wording.en.toLowerCase()).not.toContain('contradicts itself')
    expect(wording.th).not.toContain('ขัดแย้งกับตัวเอง')
  })
})

describe('the two of them', () => {
  it('say different things in both languages', () => {
    // Mutation: the two branches sharing a wording makes this red — then the
    // card would say the same thing whichever kind of finding it was.
    const rule = wordingFor('rule')
    const value = wordingFor('value')

    expect(rule.en).not.toBe(value.en)
    expect(rule.th).not.toBe(value.th)
    expect(rule.kind).not.toBe(value.kind)
  })

  it('carry the raw strength word nowhere', () => {
    // Mutation: a wording that spells "rule" or "value" makes this red — the
    // word the game is replacing must not come back in the replacement.
    for (const strength of ['rule', 'value']) {
      const wording = wordingFor(strength)

      expect(wording.en.toLowerCase()).not.toContain('rule')
      expect(wording.en.toLowerCase()).not.toContain('value')
    }
  })

  it('say neither "verified" nor anything that says nothing', () => {
    // Mutation: the word the game is replacing coming back makes this red.
    for (const strength of ['rule', 'value']) {
      const wording = wordingFor(strength)

      expect(wording.en.toLowerCase()).not.toContain('verified')
      expect(wording.th).not.toContain('ยืนยันแล้ว')
    }
  })

  it('are not the same sentence twice, in one language or the other', () => {
    // Mutation: the Thai being a copy of the English makes this red — the
    // room's second language is a translation, not a duplicate.
    for (const strength of ['rule', 'value']) {
      const wording = wordingFor(strength)

      expect(wording.th).not.toBe(wording.en)
    }
  })
})

// --- the closed table --------------------------------------------------------

describe('a strength this build does not know', () => {
  it('claims nothing at all', () => {
    // Mutation: an unknown strength reaching the boss's words makes this
    // red — a label that can lie is worse than no label (rule 8), and a row
    // that somehow held a word nobody here knows must never be shown as a
    // broken boss.
    for (const strength of ['RULE', 'Rule', 'rules', ' rule', 'rule ', '', 'unknown']) {
      const wording = wordingFor(strength)

      expect(wording.kind).toBe('unknown')
      expect(wording.en).not.toBe(wordingFor('rule').en)
      expect(wording.en).not.toBe(wordingFor('value').en)
    }
  })

  it('is not a third kind of strength', () => {
    // Mutation: the unknown branch becoming a third meaning makes this red —
    // there are two strengths, and a third word would be a strength nobody
    // here can judge.
    expect(wordingFor('rule').kind).toBe('boss')
    expect(wordingFor('value').kind).toBe('suspicion')
    expect(wordingFor('anything else').kind).toBe('unknown')
  })
})

// --- the wording follows the kind, in code -----------------------------------

describe('the wording follows the check’s kind', () => {
  it('is the boss’s words for a rule and a suspicion’s words for a value', () => {
    // Mutation: `checkStrength` answering the other way for any kind makes
    // this red — and that is the guard that keeps the strength a property of
    // the kind and not of a plan (D-041, D-045).
    for (const kind of Object.keys(A_CHECK_OF_EVERY_KIND) as PlanCheckKind[]) {
      const check = A_CHECK_OF_EVERY_KIND[kind]
      const strength = checkStrength(check)

      // The strength is the kind's, in code: exactly two kinds are rules.
      expect(RULE_KINDS.includes(kind)).toBe(strength === 'rule')
      // And the wording follows from the strength alone.
      expect(wordingFor(strength).kind).toBe(strength === 'rule' ? 'boss' : 'suspicion')
    }
  })

  it('holds for every kind in the catalogue, and the catalogue is closed', () => {
    // Mutation: a kind added to the catalogue without a check here makes
    // this red — the map is keyed by the catalogue, so a new kind is a
    // compile error rather than a kind nobody can judge.
    expect(Object.keys(A_CHECK_OF_EVERY_KIND).sort()).toEqual(
      [
        'amount_is',
        'amounts_match',
        'cookie_flagged',
        'cookie_samesite',
        'cookie_secure_on_https',
        'element_present',
        'header_absent',
        'header_present',
        'location_within_origin',
        'source_lacks',
        'status_is',
        'text_contains',
        'text_is',
        'text_lacks',
        'url_is',
      ].sort(),
    )
  })

  it('takes real checks, and not shapes the schema would refuse', () => {
    // Mutation: a fixture the schema refuses makes this red — a check the
    // plan schema would never accept is not a check, and a test built on one
    // proves nothing about the product.
    for (const kind of Object.keys(A_CHECK_OF_EVERY_KIND) as PlanCheckKind[]) {
      expect(PlanCheckSchema.safeParse(A_CHECK_OF_EVERY_KIND[kind]).success).toBe(true)
    }
  })
})

// --- the player cannot choose ------------------------------------------------

describe('the player cannot choose', () => {
  it('cannot put a strength into a check', () => {
    // Mutation: the check schema accepting a strength makes this red — a
    // plan that could name its own strength could promote its own guess into
    // a confirmed bug (D-041).
    expect(() =>
      PlanCheckSchema.parse({
        kind: 'text_is',
        step: 0,
        text: 'Sign in',
        strength: 'rule',
      }),
    ).toThrow()
  })

  it('gets the strength from the kind, through the verifier', () => {
    // Mutation: the verifier answering the other strength makes this red —
    // this is the chain the row holds: the plan names a kind, the verifier
    // looks the strength up in code, and the row carries what the verifier
    // said.
    const rule = judgeChecks({
      plan: planOf([read('#line'), read('#total')], [
        { kind: 'amounts_match', terms: [{ step: 0, sign: 1 }], total: 1, tolerance: 0.01 },
      ]),
      outcomes: [readOk('฿10.00'), readOk('฿20.00', '#total')],
    })

    const value = judgeChecks({
      plan: planOf([read()], [{ kind: 'text_is', step: 0, text: 'Sign in' }]),
      outcomes: [readOk('Sign in')],
    })

    expect(rule[0]?.strength).toBe('rule')
    expect(value[0]?.strength).toBe('value')

    // And the wording a card would show follows from that strength alone.
    expect(wordingFor(rule[0]?.strength ?? '').kind).toBe('boss')
    expect(wordingFor(value[0]?.strength ?? '').kind).toBe('suspicion')
  })
})

// --- the screens -------------------------------------------------------------

describe('the screens', () => {
  const screens = [
    'src/app/campaign/campaign-client.tsx',
    'src/app/runs/[runId]/page.tsx',
  ]

  it('ask the module for the wording', () => {
    // Mutation: a screen going back to printing the strength makes this red.
    for (const screen of screens) {
      const source = readFileSync(join(ROOT, screen), 'utf8')

      expect(source).toMatch(/wordingFor\((check|card|finding)\.strength\)/)
    }
  })

  it('print the raw strength word nowhere', () => {
    // Mutation: a screen printing `{check.strength}` again makes this red —
    // the word the game is replacing must not come back on the screen.
    for (const screen of screens) {
      const source = readFileSync(join(ROOT, screen), 'utf8')

      expect(source).not.toMatch(/\{(check|card|finding)\.strength\}/)
    }
  })

  it('keep the confidence note on the classification, not the strength', () => {
    // Mutation: the note following the strength instead of the
    // classification makes this red — a finding that was never established
    // would borrow the rule's "the evidence is the target's own", and there
    // was no evidence (D-041: the page's own rule, which this task must not
    // break).
    const source = readFileSync(join(ROOT, 'src/app/runs/[runId]/page.tsx'), 'utf8')

    expect(source).toContain("finding.classification === 'confirmed_failure'")
    expect(source).toContain("finding.classification === 'suspected_defect'")
    expect(source).not.toMatch(/finding\.strength\s*===/)
  })
})
