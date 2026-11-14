import { describe, expect, it } from 'vitest'

import { faultFamily, offeredFamilies } from '@/domain/rogue/fault-grammar'
import { parseLevel, type Level } from '@/domain/rogue/level'
import { appOf } from '@/domain/rogue/level-app'
import { levelPlan } from '@/domain/rogue/level/plan'
import { levelScenario } from '@/domain/rogue/level/scenario'
import { deriveHelpdeskScenario, type HelpdeskScenario } from '@/domain/rogue/apps/helpdesk'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The **helpdesk's own plan** (M9-T24).
 *
 * ## What is being held here
 *
 * The helpdesk is the **fourth** app that can be played ✅ — the door arms
 * **the app the level is a level of** ✅ — and a level that cannot be played
 * must say so **in words** ✅, before a browser is opened ✅.
 *
 * So the helpdesk's refusals are the helpdesk's own ✅:
 *
 * - a scenario it is **not armed with** ✅;
 * - tickets that are **not the level's own** ✅;
 * - tickets that **cannot be told apart** ✅ (two tickets with one id are two
 *   rows with one id, and a selector that names one of them would name two ✅);
 * - a family it has **no walk** for ✅.
 *
 * And the **scenario** it is armed with has its own refusals ✅ — the shape it
 * does not perform ✅ and the content that is not the helpdesk's ✅.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

/** The helpdesk, as a run is allowed to see it. */
const TARGET: TargetDeclaration = {
  origin: 'http://127.0.0.1:3101',
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

/** The helpdesk's own first family — the queue's total. */
const HELPDESK_FAMILY = 'queue-count-misses-the-last-group'

/** The helpdesk's own variant of it. */
const HELPDESK_VARIANT = 'queue-with-three-groups'

/** The account the door hands the walk — the helpdesk has no sign-in. */
const ACCOUNT = { email: 'level@example.com', password: 'level-runner-password' }

/** A level of the helpdesk, built the way the grammar's own draw builds it. */
function aHelpdeskLevel(familyId = HELPDESK_FAMILY, variantId = HELPDESK_VARIANT): Level {
  const family = faultFamily(familyId)
  if (family === undefined) throw new Error('the helpdesk has no such family')
  const variant = family.variants.find((candidate) => candidate.id === variantId)
  if (variant === undefined) throw new Error('the family has no such variant')

  const drawn = appOf(family.app).drawContent({ seed: 'helpdesk-guard', shape: variant.shape })
  if (!drawn.ok) throw new Error(drawn.reason)

  const built = parseLevel({
    seed: 'helpdesk-guard',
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

/** The scenario the helpdesk is armed with, for this level. */
function theScenario(level: Level): HelpdeskScenario {
  const derived = levelScenario(level)
  if (!derived.ok) throw new Error(derived.reason)
  // **The helpdesk's own scenario** ✅ — the level is a level of the helpdesk ✅,
  // so the scenario it answers with is the helpdesk's ✅ and not the shop's ✅.
  if (!('tickets' in derived.scenario)) throw new Error('the helpdesk did not answer with its own scenario')
  return derived.scenario
}

describe('the helpdesk is an app the game can play', () => {
  it('offers families, and every one of them has a variant', () => {
    const families = offeredFamilies().filter((family) => family.app === 'helpdesk')
    expect(families.length).toBeGreaterThan(0)
    for (const family of families) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
    }
  })

  it('has a plan, and the plan walks the helpdesk', () => {
    const level = aHelpdeskLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
    })
    expect(built.ok, built.ok ? '' : built.reason).toBe(true)
    if (!built.ok) return

    // **The walk is the helpdesk's** ✅ — the queue ✅, and nothing the shop
    // owns ✅.
    const urls = built.plan.steps
      .map((step) => (step.action.type === 'navigate' ? step.action.url : undefined))
      .filter((url): url is string => url !== undefined)
    expect(urls.some((url) => url.endsWith('/queue'))).toBe(true)
    expect(urls.some((url) => url.includes('/cart'))).toBe(false)
    expect(urls.some((url) => url.includes('/product'))).toBe(false)
  })

  it('has a plan for every family and every variant it offers', () => {
    //
    // **Every walk, not one walk.** The helpdesk's five families walk five
    // different pages, and a guard that only one of them walked was a guard
    // the other four could not fail — which the rule-9 proof finds by
    // breaking the walks and watching the suite stay green.
    //
    // The plan is **refused** when a walk reads something other than what its
    // own check names (the plan module binds the check to the step that reads
    // it), so a walk that reads the wrong thing has **no plan** — and that is
    // what this test sees.
    const families = offeredFamilies().filter((family) => family.app === 'helpdesk')
    expect(families.length).toBeGreaterThan(0)

    for (const family of families) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
      for (const variant of family.variants) {
        const level = aHelpdeskLevel(family.id, variant.id)
        const built = levelPlan(level, TARGET, {
          scenario: theScenario(level),
          account: ACCOUNT,
        })
        expect(built.ok, `${family.id} (${variant.id}): ${built.ok ? '' : built.reason}`).toBe(true)
      }
    }
  })

  it('judges the boss with the kind the catalogue names', () => {
    const family = faultFamily(HELPDESK_FAMILY)
    expect(family?.judge.kind).toBe('amounts_match')

    const level = aHelpdeskLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
    })
    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.plan.checks[0]?.kind).toBe('amounts_match')
  })
})

describe('the helpdesk\'s own drawer', () => {
  it('never names the handler as the customer', () => {
    //
    // **The desk's own rule** ✅ — the six tickets the demo holds never name
    // the same person twice ✅ — and it matters ✅: the card prints the
    // customer too ✅, so a ticket whose customer carried the handler's name
    // would say the name **whatever the page said** ✅, and the check that
    // asks *whose ticket is this?* could not see the fault ✅.
    //
    // So **every** seed is asked ✅ — a rule that holds for one seed is not a
    // rule ✅. And the sweep has to be **wide enough to see the rule break** ✅:
    // the draw picks the customer and the handler by two **different** salts ✅,
    // and the two picks agree in about **one seed in a hundred** ✅ — the
    // eighty-first ✅ and the two-hundred-and-fifty-eighth ✅ — so a sweep of
    // sixty seeds would have **missed** it ✅, and a test that cannot see the
    // rule break is not a test ✅.
    for (let index = 0; index < 300; index += 1) {
      const drawn = appOf('helpdesk').drawContent({
        seed: `helpdesk-draw-${index}`,
        shape: 'one-ticket-with-an-assignee',
      })
      expect(drawn.ok, drawn.ok ? '' : drawn.reason).toBe(true)
      if (!drawn.ok) continue
      const tickets = drawn.content as unknown as readonly {
        customer: string
        assignee: string
      }[]
      for (const ticket of tickets) {
        expect(
          ticket.customer,
          `seed ${index}: the customer is the handler, so the card would say the name either way`,
        ).not.toBe(ticket.assignee)
      }
    }
  })
})

describe('the helpdesk refuses a level it cannot play', () => {
  it('refuses a scenario it is not armed with', () => {
    const level = aHelpdeskLevel()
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
    expect(built.reason).toContain('the helpdesk is not armed with a scenario it can serve')
  })

  it('refuses tickets that are not the level\'s own', () => {
    const level = aHelpdeskLevel()
    const scenario = theScenario(level)
    const built = levelPlan(level, TARGET, {
      scenario: { ...scenario, tickets: scenario.tickets.slice(1) },
      account: ACCOUNT,
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain("the helpdesk is armed with tickets that are not the level's own")
  })

  it('refuses two tickets that cannot be told apart', () => {
    const level = aHelpdeskLevel()
    const scenario = theScenario(level)
    const first = scenario.tickets[0]
    expect(first).toBeDefined()
    if (first === undefined) return

    const built = levelPlan(level, TARGET, {
      scenario: {
        ...scenario,
        tickets: [...scenario.tickets, { ...first }],
      },
      account: ACCOUNT,
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('so a row that names it would name two')
  })

  it('refuses a level whose only ticket names its handler as the customer', () => {
    //
    // **The customer is on the card too** ✅ — so a ticket whose customer
    // carried the handler's name would **still say the name** with the fault
    // armed ✅, and the check could not fail ✅. So the walk looks for a
    // ticket whose customer is **not** its handler ✅, and a level where every
    // ticket is like that is **refused** ✅ — before a browser is opened ✅.
    const family = faultFamily('the-ticket-page-does-not-say-who-handles-it')
    const variant = family?.variants.find((candidate) => candidate.id === 'one-ticket-with-an-assignee')
    expect(family).toBeDefined()
    expect(variant).toBeDefined()
    if (family === undefined || variant === undefined) return

    const built = parseLevel({
      seed: 'helpdesk-guard',
      app: family.app,
      archetypes: ['ticket'],
      content: [
        {
          id: 't-1',
          title: 'Cannot sign in',
          titleTh: 'เข้าสู่ระบบไม่ได้',
          priority: 'normal',
          status: 'open',
          customer: 'Ada',
          assignee: 'Ada',
        },
      ],
      boss: { familyId: family.id, variant: variant.id },
      objectiveEn: family.guaranteeEn,
      objectiveTh: family.guaranteeTh,
      route: ['ticket'],
    })
    expect(built.ok, built.ok ? '' : built.reason).toBe(true)
    if (!built.ok) return

    const scenario = theScenario(built.level)
    const plan = levelPlan(built.level, TARGET, {
      scenario,
      account: ACCOUNT,
    })
    expect(plan.ok).toBe(false)
    if (plan.ok) return
    expect(plan.reason).toContain(
      'every ticket carries its handler’s name in the customer’s column',
    )
  })

  it('refuses a family it has no walk for', () => {
    const level = aHelpdeskLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
      // **A family the helpdesk has no walk for** ✅ — the walk table is the
      // helpdesk's own ✅, so the helpdesk says so ✅.
      table: { 'a-family-nobody-plays': () => ({ ok: false, reason: 'no walk' }) },
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('there is no walk for the fault family')
  })
})

describe('the helpdesk\'s own scenario', () => {
  it('refuses a shape it does not perform', () => {
    const level = aHelpdeskLevel()
    const derived = deriveHelpdeskScenario({
      shape: 'a-shape-the-helpdesk-never-performed',
      content: level.content,
      armedFaults: [],
    })
    expect(derived.ok).toBe(false)
    if (derived.ok) return
    expect(derived.reason).toContain('the helpdesk does not perform')
  })

  it('refuses content that is not the helpdesk\'s', () => {
    const derived = deriveHelpdeskScenario({
      shape: 'queue-with-three-groups',
      content: [{ id: 'x', title: 'Not a ticket' }],
      armedFaults: [],
    })
    expect(derived.ok).toBe(false)
    if (derived.ok) return
    expect(derived.reason).toContain("the level's tickets are not the helpdesk's")
  })

  it('serves the tickets the level brought, and the helpdesk\'s own rules', () => {
    const level = aHelpdeskLevel()
    const derived = deriveHelpdeskScenario({
      shape: 'queue-with-three-groups',
      content: level.content,
      armedFaults: [HELPDESK_FAMILY],
    })
    expect(derived.ok, derived.ok ? '' : derived.reason).toBe(true)
    if (!derived.ok) return

    // **The helpdesk's own rules** ✅ — a limit ✅, and nothing else ✅: a
    // helpdesk has no postage ✅ and no tax ✅.
    expect(derived.scenario.rules.maxOpenPerAgent).toBeGreaterThan(0)
    expect(Object.keys(derived.scenario.rules)).toEqual(['maxOpenPerAgent'])
    expect(derived.scenario.armedFaults).toEqual([HELPDESK_FAMILY])
  })
})
