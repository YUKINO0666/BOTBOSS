import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { Linter } from 'eslint'
import { describe, expect, it } from 'vitest'

import { DEFECTS } from '../../demo/defects.mjs'
import { BOARD_DEFECTS } from '../../demo/board-defects.mjs'
import { BOOKING_DEFECTS } from '../../demo/booking-defects.mjs'
import { HELPDESK_DEFECTS } from '../../demo/helpdesk-defects.mjs'
import { LEDGER_DEFECTS } from '../../demo/ledger-defects.mjs'
import eslintConfig from '../../eslint.config.mjs'
import {
  FAULT_FAMILIES,
  FaultFamilySchema,
  JUDGE_SENSE_KINDS,
  JUDGE_SENSES,
  canJudge,
  enumerateFaultInstances,
  faultFamily,
  offeredFamilies,
  parseFaultInstance,
  publicBrief,
  type FaultFamily,
} from '@/domain/rogue/fault-grammar'
import { FaultBriefSchema } from '@/domain/rogue/level-brief'
import { PageArchetypeSchema } from '@/domain/rogue/page-archetypes'
import { findPrivateFace, PRIVATE_FACE_VOCABULARY } from '@/domain/rogue/private-face'
import { diagnosticTokens, latinTokens } from '@/domain/rogue/wording'
import { CHECK_NEEDS, PLAN_CHECK_KINDS } from '@/domain/verification/checks'

/**
 * The fault grammar — the catalogue a boss is written in (D-072 §2).
 *
 * ## What is being held here
 *
 * A roguelike needs a new boss every run, and a boss has to come back as a
 * **verdict** — which means a **check**, and there are sixteen kinds of check
 * and no model in the loop. So the model composes the boss out of a closed
 * grammar, and the grammar is what makes every boss **judgeable** rather than
 * merely described.
 *
 * The guards below are the grammar's own promises:
 *
 * 1. every family names a check kind that exists, and a **sense** that kind
 *    can express;
 * 2. every family can be judged along a route that reaches what it needs —
 *    and a route that does not is **refused with a reason**;
 * 3. every instance round-trips, and an unknown family, an unknown variant,
 *    a family that is not offered, or an extra field is refused;
 * 4. the **public brief** carries no symptom and no family id;
 * 5. the catalogue and the shop's registry agree **in both directions**;
 * 6. the private face stays on the server: no client may import the
 *    catalogue or name its vocabulary, and the lint rule says so too.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

/** The registry's own shape, as this test needs to read it. */
type RegistryEntry = {
  area: string
  difficulty: string
  titleEn: string
  titleTh: string
  expected: string
  actual: string
}

/**
 * The registries of the apps the arena knows.
 *
 * The catalogue holds **one family per fault of an app**, and each app has
 * **its own** answer key: the shop's is `demo/defects.mjs` — the table the 34
 * seeded-defect probes and the mission catalogue are held against — the
 * board's is `demo/board-defects.mjs` (M9-T18), the desk's is
 * `demo/booking-defects.mjs` and the helpdesk's is `demo/helpdesk-defects.mjs`
 * (both M9-T19), and the program's is `demo/ledger-defects.mjs` (M9-T20). One
 * table per project: the shop's answer must not be put in two places.
 */
const REGISTRIES: Record<string, Record<string, RegistryEntry>> = {
  shop: DEFECTS as unknown as Record<string, RegistryEntry>,
  'task-board': BOARD_DEFECTS as unknown as Record<string, RegistryEntry>,
  booking: BOOKING_DEFECTS as unknown as Record<string, RegistryEntry>,
  helpdesk: HELPDESK_DEFECTS as unknown as Record<string, RegistryEntry>,
  ledger: LEDGER_DEFECTS as unknown as Record<string, RegistryEntry>,
}

/** The answer key of the app a family belongs to. */
function registryOf(family: FaultFamily): Record<string, RegistryEntry> {
  const found = REGISTRIES[family.app]
  expect(found, `${family.id} belongs to an app with no registry`).toBeDefined()
  return found ?? {}
}

/**
 * The words a sentence is made of, and the words that are **only** in the
 * symptom.
 *
 * These live in `src/domain/rogue/wording.ts` — in the **source**, not in the
 * test — because a guard that lives only in a test cannot be broken on
 * purpose: breaking it weakens the test and the test still passes. The
 * module is what the level's objective is checked against as well (M9-T2), so
 * there is one rule and one place to break it.
 */

/**
 * The private vocabulary — the words a client may never speak.
 *
 * The list itself lives in `src/domain/rogue/private-face.ts`, next to the
 * scanner that reads a client's source. It is here so the test can name it;
 * there so the guard can be broken on purpose.
 */
const PRIVATE_VOCABULARY = PRIVATE_FACE_VOCABULARY

describe('the fault grammar', () => {
  it('holds every family of its app’s registry, and nothing else', () => {
    // One family per fault of an app — and each app's families are counted
    // against **that app's** answer key. The board's four families do not
    // make the shop's fourteen into eighteen: a boss belongs to one project.
    // The desk's four (M9-T19) are the third project's, and they do not move
    // the other two either — and the helpdesk's five are the fourth's, and the
    // program's four (M9-T20) the fifth's.
    for (const [app, table] of Object.entries(REGISTRIES)) {
      const families = FAULT_FAMILIES.filter((family) => family.app === app)
      expect(families.length, `${app}'s families`).toBe(Object.keys(table).length)
    }
    expect(FAULT_FAMILIES.length).toBe(31)
  })

  it('gives every family its own id and its own code', () => {
    const ids = FAULT_FAMILIES.map((family) => family.id)
    const codes = FAULT_FAMILIES.map((family) => family.code)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(codes).size).toBe(codes.length)
  })

  it('every family’s judge is a check kind, and the check table answers for it', () => {
    for (const family of FAULT_FAMILIES) {
      expect(PLAN_CHECK_KINDS, family.id).toContain(family.judge.kind)
      expect(CHECK_NEEDS[family.judge.kind], family.id).toBeDefined()
      expect(CHECK_NEEDS[family.judge.kind].action, family.id).toBeTruthy()
    }
  })

  it('every family’s judge sense can be expressed by the kind it is paired with', () => {
    for (const family of FAULT_FAMILIES) {
      expect(JUDGE_SENSE_KINDS[family.judge.sense], family.id).toContain(family.judge.kind)
    }
  })

  it('every sense in the vocabulary is expressible by at least one kind', () => {
    for (const sense of JUDGE_SENSES) {
      expect(JUDGE_SENSE_KINDS[sense].length, sense).toBeGreaterThan(0)
    }
  })

  it('every kind the sense table names is a real check kind', () => {
    for (const sense of JUDGE_SENSES) {
      for (const kind of JUDGE_SENSE_KINDS[sense]) {
        expect(PLAN_CHECK_KINDS, `${sense} / ${kind}`).toContain(kind)
      }
    }
  })

  it('every variant’s route reaches everything the family needs', () => {
    for (const family of FAULT_FAMILIES) {
      for (const variant of family.variants) {
        for (const page of family.needs) {
          expect(
            variant.route.includes(page),
            `${family.id} / ${variant.id} does not reach "${page}"`,
          ).toBe(true)
        }
      }
    }
  })

  it('an offered family needs at least one page', () => {
    for (const family of FAULT_FAMILIES) {
      if (family.offered) {
        expect(family.needs.length, family.id).toBeGreaterThan(0)
      }
    }
  })

  it('a family that is not offered says why, and one that is offered does not', () => {
    for (const family of FAULT_FAMILIES) {
      if (family.offered) {
        expect(family.notOfferedBecause, family.id).toBeUndefined()
      } else {
        expect(family.notOfferedBecause, family.id).toBeTruthy()
        expect(family.notOfferedBecause?.length ?? 0, family.id).toBeGreaterThan(20)
        expect(family.variants.length, family.id).toBe(0)
      }
    }
  })
})

describe('judging a family along a route', () => {
  const family = faultFamily('cart-total-omits-shipping')

  it('a route that does not reach what the family needs is refused, with a reason', () => {
    expect(family).toBeDefined()
    const verdict = canJudge(family!, ['home'])
    expect(verdict.ok).toBe(false)
    if (verdict.ok) throw new Error('unreachable')
    expect(verdict.reason).toMatch(/basket/)
    expect(verdict.reason).toMatch(/cart-total-omits-shipping/)
  })

  it('a route that reaches it is judgeable, and says what would judge it', () => {
    const verdict = canJudge(family!, ['home', 'basket', 'promo'])
    expect(verdict.ok).toBe(true)
    if (!verdict.ok) throw new Error('unreachable')
    expect(verdict.kind).toBe('amounts_match')
    expect(verdict.action).toBe(CHECK_NEEDS.amounts_match.action)
  })

  it('a judge no check kind can express is refused, with a reason', () => {
    const broken: FaultFamily = {
      ...family!,
      judge: { kind: 'element_present', sense: 'must_add_up' },
    }
    const verdict = canJudge(broken, ['home', 'basket', 'promo'])
    expect(verdict.ok).toBe(false)
    if (verdict.ok) throw new Error('unreachable')
    expect(verdict.reason).toMatch(/cannot express/)
  })

  it('every family in the catalogue can be judged along its own route', () => {
    for (const candidate of FAULT_FAMILIES) {
      for (const variant of candidate.variants) {
        const verdict = canJudge(candidate, variant.route)
        expect(verdict.ok, `${candidate.id} / ${variant.id}`).toBe(true)
      }
    }
  })
})

describe('the instance', () => {
  it('every instance the grammar can make round-trips', () => {
    const instances = enumerateFaultInstances()
    expect(instances.length).toBeGreaterThan(0)
    for (const instance of instances) {
      const parsed = parseFaultInstance(instance)
      expect(parsed.ok, `${instance.familyId} / ${instance.variant}`).toBe(true)
      if (parsed.ok) expect(parsed.instance).toEqual(instance)
    }
  })

  it('the enumeration is every offered family times its variants — a number, not a hope', () => {
    const expected = offeredFamilies().reduce((sum, family) => sum + family.variants.length, 0)
    expect(enumerateFaultInstances().length).toBe(expected)
    // The number is written down: the shop's fourteen did not move, the
    // board's four were added to them (M9-T18), the desk's four were added
    // to those (M9-T19) and the helpdesk's five to those, and the program's
    // four to those (M9-T20). A boss belongs to one project, so the five sets
    // do not fold into one another.
    expect(enumerateFaultInstances().length).toBe(31)
    const boardIds = new Set(
      FAULT_FAMILIES.filter((family) => family.app === 'task-board').map((family) => family.id),
    )
    const bookingIds = new Set(
      FAULT_FAMILIES.filter((family) => family.app === 'booking').map((family) => family.id),
    )
    const helpdeskIds = new Set(
      FAULT_FAMILIES.filter((family) => family.app === 'helpdesk').map((family) => family.id),
    )
    const ledgerIds = new Set(
      FAULT_FAMILIES.filter((family) => family.app === 'ledger').map((family) => family.id),
    )
    expect(enumerateFaultInstances().filter((instance) => boardIds.has(instance.familyId)).length).toBe(4)
    expect(
      enumerateFaultInstances().filter((instance) => bookingIds.has(instance.familyId)).length,
    ).toBe(4)
    expect(
      enumerateFaultInstances().filter((instance) => helpdeskIds.has(instance.familyId)).length,
    ).toBe(5)
    expect(
      enumerateFaultInstances().filter((instance) => ledgerIds.has(instance.familyId)).length,
    ).toBe(4)
    expect(
      enumerateFaultInstances().filter(
        (instance) =>
          !boardIds.has(instance.familyId) &&
          !bookingIds.has(instance.familyId) &&
          !helpdeskIds.has(instance.familyId) &&
          !ledgerIds.has(instance.familyId),
      ).length,
    ).toBe(14)
  })

  it('no instance is listed twice', () => {
    const keys = enumerateFaultInstances().map((instance) => `${instance.familyId}/${instance.variant}`)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('refuses a family the grammar does not have', () => {
    const parsed = parseFaultInstance({ familyId: 'no-such-family', variant: 'one-light-item' })
    expect(parsed.ok).toBe(false)
    if (parsed.ok) throw new Error('unreachable')
    expect(parsed.reason).toMatch(/no fault family/)
  })

  it('refuses a variant the family does not have', () => {
    const parsed = parseFaultInstance({
      familyId: 'cart-total-omits-shipping',
      variant: 'no-such-variant',
    })
    expect(parsed.ok).toBe(false)
    if (parsed.ok) throw new Error('unreachable')
    expect(parsed.reason).toMatch(/no variant/)
  })

  it('refuses a family that is not offered, and says the catalogue’s own reason', () => {
    const parsed = parseFaultInstance({
      familyId: 'session-survives-logout',
      variant: 'wrong-password',
    })
    expect(parsed.ok).toBe(false)
    if (parsed.ok) throw new Error('unreachable')
    expect(parsed.reason).toMatch(/not offered/)
    expect(parsed.reason).toMatch(/cookie/)
  })

  it('refuses an instance carrying anything else', () => {
    const parsed = parseFaultInstance({
      familyId: 'cart-total-omits-shipping',
      variant: 'one-light-item',
      symptom: 'the total ignores the shipping',
    })
    expect(parsed.ok).toBe(false)
    if (parsed.ok) throw new Error('unreachable')
    expect(parsed.reason).toMatch(/not a fault instance/)
  })

  it('every family that is not offered is outside the enumeration', () => {
    const listed = new Set(enumerateFaultInstances().map((instance) => instance.familyId))
    for (const family of FAULT_FAMILIES) {
      if (family.offered) {
        expect(listed.has(family.id), family.id).toBe(true)
      } else {
        expect(listed.has(family.id), family.id).toBe(false)
      }
    }
  })
})

describe('the public brief', () => {
  it('holds exactly the public fields and nothing else', () => {
    const brief = publicBrief(faultFamily('cart-total-omits-shipping')!)
    expect(Object.keys(brief).sort()).toEqual([
      'area',
      'code',
      'difficulty',
      'guaranteeEn',
      'guaranteeTh',
      'titleEn',
      'titleTh',
    ])
  })

  it('refuses a whole family — it is not trimmed into a brief', () => {
    const family = faultFamily('cart-total-omits-shipping')!
    expect(FaultBriefSchema.safeParse(family).success).toBe(false)
  })

  it('carries no family id', () => {
    for (const family of FAULT_FAMILIES) {
      const brief = publicBrief(family)
      for (const value of Object.values(brief)) {
        expect(value, `${family.id} carries its own id`).not.toContain(family.id)
      }
    }
  })

  it('carries no symptom — neither the wording of it nor the title that gives it away', () => {
    for (const family of FAULT_FAMILIES) {
      const entry = registryOf(family)[family.id]
      expect(entry, family.id).toBeDefined()
      if (!entry) continue
      const brief = publicBrief(family)
      for (const value of Object.values(brief)) {
        expect(value, `${family.id} carries the symptom`).not.toContain(entry.actual)
        expect(value, `${family.id} carries the symptom`).not.toContain(entry.actual)
        expect(value, `${family.id} carries the descriptive title`).not.toContain(entry.titleEn)
        expect(value, `${family.id} carries the descriptive title`).not.toContain(entry.titleTh)
      }
    }
  })

  it('says the guarantee in the shop’s own words, and not in the symptom’s words', () => {
    for (const family of FAULT_FAMILIES) {
      const entry = registryOf(family)[family.id]
      if (!entry) continue
      const diagnostic = diagnosticTokens(entry.actual, entry.expected)
      const brief = publicBrief(family)
      for (const value of Object.values(brief)) {
        for (const token of latinTokens(value)) {
          expect(
            diagnostic.has(token),
            `${family.id} uses the symptom’s word "${token}"`,
          ).toBe(false)
        }
      }
    }
  })

  it('the boss’s public name is a name, not the description of the fault', () => {
    for (const family of FAULT_FAMILIES) {
      const entry = registryOf(family)[family.id]
      if (!entry) continue
      expect(family.titleEn, family.id).not.toBe(entry.titleEn)
      expect(family.titleTh, family.id).not.toBe(entry.titleTh)
    }
  })
})

describe('the catalogue and the app’s registry', () => {
  it('agree, in both directions', () => {
    for (const [app, table] of Object.entries(REGISTRIES)) {
      const registryIds = Object.keys(table)
      const catalogueIds = FAULT_FAMILIES.filter((family) => family.app === app).map(
        (family) => family.id,
      )

      for (const id of registryIds) {
        const family = faultFamily(id)
        expect(family, `the ${app} registry has "${id}" but the catalogue does not`).toBeDefined()
        if (!family) continue
        const entry = table[id]!
        expect(family.app, id).toBe(app)
        expect(family.area, id).toBe(entry.area)
        expect(family.difficulty, id).toBe(entry.difficulty)
        expect(family.guaranteeEn, id).toBe(entry.expected)
        expect(family.symptomEn, id).toBe(entry.actual)
      }

      for (const id of catalogueIds) {
        expect(registryIds, `the catalogue has "${id}" but the ${app} registry does not`).toContain(
          id,
        )
      }
    }
  })

  it('keeps the two apps’ families apart', () => {
    // A boss belongs to **one** project: the shop's fault is not the board's
    // fault, and a family may not be filed under an app it does not belong to.
    for (const family of FAULT_FAMILIES) {
      const entry = registryOf(family)[family.id]
      expect(entry, `${family.id} is not in the registry of "${family.app}"`).toBeDefined()
      expect(family.app, family.id).toBe(
        Object.entries(REGISTRIES).find(([, table]) => table[family.id] !== undefined)?.[0],
      )
    }
  })
})

describe('the catalogue’s own refusals', () => {
  const base = faultFamily('cart-total-omits-shipping')!

  it('refuses a family whose judge no check kind can express', () => {
    const broken = { ...base, judge: { kind: 'element_present', sense: 'must_add_up' } }
    expect(FaultFamilySchema.safeParse(broken).success).toBe(false)
  })

  it('refuses a family that needs a page no variant’s route reaches', () => {
    const broken = { ...base, needs: ['home', 'basket', 'orders'] }
    expect(FaultFamilySchema.safeParse(broken).success).toBe(false)
  })

  it('refuses an offered family that needs nothing', () => {
    const broken = { ...base, needs: [] }
    expect(FaultFamilySchema.safeParse(broken).success).toBe(false)
  })

  it('refuses a family that is not offered without a reason', () => {
    const broken = { ...base, offered: false, notOfferedBecause: undefined, variants: [] }
    expect(FaultFamilySchema.safeParse(broken).success).toBe(false)
  })

  it('refuses an offered family carrying a reason for not being offered', () => {
    const broken = { ...base, notOfferedBecause: 'because' }
    expect(FaultFamilySchema.safeParse(broken).success).toBe(false)
  })

  it('refuses a route that walks a page twice', () => {
    // The route still reaches everything the family needs — so the only thing
    // wrong with it is the repetition. A route that dropped a needed page
    // would be refused by a *different* rule, and the two guards could not be
    // told apart.
    const broken = {
      ...base,
      variants: [{ ...base.variants[0]!, route: ['home', 'basket', 'basket'] }],
    }
    expect(FaultFamilySchema.safeParse(broken).success).toBe(false)
  })

  it('refuses a family that is not offered but carries variants', () => {
    const broken = {
      ...base,
      offered: false,
      notOfferedBecause: 'because it cannot be reached through the shop’s own pages',
    }
    expect(FaultFamilySchema.safeParse(broken).success).toBe(false)
  })

  it('refuses a family carrying a field it does not know', () => {
    const broken = { ...base, hint: 'the total leaves out the postage' }
    expect(FaultFamilySchema.safeParse(broken).success).toBe(false)
  })

  it('refuses a family filed under an area the app does not have', () => {
    // The shop has no "scheduling": the area is the **app's** area, so a fault
    // of another kind of project cannot be filed here. Nothing else is wrong
    // with this family, so the area is the only thing that can refuse it.
    const broken = { ...base, area: 'scheduling' }
    expect(FaultFamilySchema.safeParse(broken).success).toBe(false)
  })

  it('refuses a family that needs a page the app does not have', () => {
    // The family is not offered and has no scenarios, so nothing else is wrong
    // with it: the page it needs is the **only** thing the app has never heard
    // of. (The rule that every scenario's route reaches what the family needs
    // cannot speak here — there are no scenarios.)
    const broken = {
      ...base,
      offered: false,
      notOfferedBecause: 'because it cannot be reached through the shop’s own pages',
      variants: [],
      needs: [...base.needs, 'board'],
    }
    expect(FaultFamilySchema.safeParse(broken).success).toBe(false)
  })

  it('refuses a scenario that walks a page the app does not have', () => {
    // The route still reaches everything the family needs — so the only thing
    // wrong with it is the page it walks. (The rule that every scenario
    // reaches what the family needs cannot speak here: the route still has
    // them all.)
    const broken = {
      ...base,
      variants: base.variants.map((variant) => ({
        ...variant,
        route: [...variant.route, 'board'],
      })),
    }
    expect(FaultFamilySchema.safeParse(broken).success).toBe(false)
  })

  it('refuses a family of the program filed under another project', () => {
    // The program's family is **the program's**: the area it lives in and the
    // pages it needs are the program's, so filed under another app — here the
    // shop's — it is refused.
    //
    // The refusal is asked for at **run time**, and that is the point: the
    // catalogue parses itself when the module is loaded, so a family filed
    // wrongly in the *source* breaks the file rather than failing a test —
    // which is what the first form of this mutation found (M1429). Here the
    // family is filed wrongly **by the test**, so the guard is walked where a
    // test can see it, and a guard that no test can fail is not a guard.
    const ledger = faultFamily('statement-total-misses-the-last-line')!
    expect(ledger.app, 'the family under test is the program’s own').toBe('ledger')

    const filed = { ...ledger, app: 'shop' }
    expect(FaultFamilySchema.safeParse(filed).success).toBe(false)

    // And the same family under **its own** app is fine — so what refused the
    // one above is the filing, and nothing else about the family.
    expect(FaultFamilySchema.safeParse(ledger).success).toBe(true)
  })
})

describe('the page archetypes', () => {
  it('a route may not name a page outside the closed list', () => {
    expect(PageArchetypeSchema.safeParse('dashboard').success).toBe(false)
    expect(PageArchetypeSchema.safeParse('basket').success).toBe(true)
  })

  it('the private vocabulary does not overlap the public brief’s fields', () => {
    const publicFields = Object.keys(FaultBriefSchema.shape)
    for (const name of PRIVATE_VOCABULARY) {
      expect(publicFields, `${name} is a public field`).not.toContain(name)
    }
  })
})

describe('the private face stays private', () => {
  it('the scanner finds the private vocabulary in a source that names it', () => {
    const found = findPrivateFace(
      "import { FAULT_FAMILIES } from '@/domain/rogue/fault-grammar'\nexport const value = FAULT_FAMILIES\n",
    )
    expect(found.length).toBeGreaterThan(0)
    expect(found.join(' ')).toMatch(/imports the catalogue/)
    expect(found.join(' ')).toMatch(/FAULT_FAMILIES/)
  })

  it('the scanner finds a name that was copied in without an import', () => {
    const found = findPrivateFace('const label = "symptomEn"\n')
    expect(found.join(' ')).toMatch(/symptomEn/)
  })

  it('the scanner does not fire on prose that explains the rule', () => {
    const found = findPrivateFace(
      '// The client may not import fault-grammar.ts: it holds symptomEn.\n/* and familyId too */\nexport const value = 1\n',
    )
    expect(found).toEqual([])
  })

  it('the public brief module does not import the catalogue', () => {
    const source = readFileSync(
      new URL('../../src/domain/rogue/level-brief.ts', import.meta.url),
      'utf8',
    )
    // Import **specifiers**, not the text: a comment that explains why the
    // module does not import the catalogue must not fail the guard that says
    // it does not import the catalogue.
    const specifiers = [
      ...source.matchAll(/(?:from|import|require)\s*\(?\s*['"]([^'"]+)['"]/g),
    ].map((match) => match[1] ?? '')
    expect(specifiers.filter((specifier) => specifier.includes('fault-grammar'))).toEqual([])
  })

  it('no client component may import the catalogue or name the private vocabulary', () => {
    const clientFiles = execFileSync(
      'bash',
      ['-c', "grep -rl --include='*.tsx' --include='*.ts' -e \"^'use client'\" -e '^\"use client\"' src"],
      { encoding: 'utf8' },
    )
      .split('\n')
      .filter(Boolean)
    expect(clientFiles.length).toBeGreaterThan(0)

    for (const file of clientFiles) {
      const source = readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
      const found = findPrivateFace(source)
      expect(found, `${file} speaks the private face: ${found.join(', ')}`).toEqual([])
    }
  })
})

describe('the lint rule that keeps the catalogue out of the UI', () => {
  const linter = new Linter()

  const lint = (code: string, filename: string) =>
    linter.verify(code, eslintConfig as never, filename)

  const fired = (messages: { ruleId?: string | null; message: string }[]): boolean =>
    messages.some(
      (message) =>
        message.ruleId === 'no-restricted-imports' && message.message.includes('private face'),
    )

  it('catches a client that imports the catalogue', () => {
    const messages = lint(
      "import { FAULT_FAMILIES } from '@/domain/rogue/fault-grammar'\nexport const value = FAULT_FAMILIES\n",
      'src/app/thing.tsx',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(true)
  })

  it('stays quiet on a client that imports the public brief', () => {
    const messages = lint(
      "import { FaultBriefSchema } from '@/domain/rogue/level-brief'\nexport const value = FaultBriefSchema\n",
      'src/app/thing.tsx',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(false)
  })

  it('stays quiet on the server, which is where the catalogue belongs', () => {
    const messages = lint(
      "import { FAULT_FAMILIES } from '@/domain/rogue/fault-grammar'\nexport const value = FAULT_FAMILIES\n",
      'src/runner/thing.ts',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(false)
  })

  it('catches a client that imports the item catalogue’s private half', () => {
    // The items have a private half of their own (M9-T14): the family each
    // item is dropped by, which is the answer to "which fault is this?".
    const messages = lint(
      "import { itemForFamily } from '@/domain/rogue/item/catalogue'\nexport const value = itemForFamily\n",
      'src/app/thing.tsx',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(true)
  })

  it('catches a client that imports the inventory’s rules', () => {
    const messages = lint(
      "import { equipItem } from '@/domain/rogue/item/inventory'\nexport const value = equipItem\n",
      'src/app/thing.tsx',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(true)
  })

  it('stays quiet on a client that imports the item’s public face', () => {
    const messages = lint(
      "import { publicItem } from '@/domain/rogue/item/public-item'\nexport const value = publicItem\n",
      'src/app/thing.tsx',
    )
    expect(fired(messages), JSON.stringify(messages, null, 2)).toBe(false)
  })
})
