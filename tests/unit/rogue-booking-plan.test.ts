import { describe, expect, it } from 'vitest'

import { faultFamily, offeredFamilies } from '@/domain/rogue/fault-grammar'
import { parseLevel, type Level } from '@/domain/rogue/level'
import { appOf } from '@/domain/rogue/level-app'
import { levelPlan } from '@/domain/rogue/level/plan'
import { levelScenario } from '@/domain/rogue/level/scenario'
import { deriveBookingScenario, type BookingScenario } from '@/domain/rogue/apps/booking'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The **desk's own plan** (M9-T23).
 *
 * ## What is being held here
 *
 * The desk is the **third** app that can be played ✅ — the door arms **the app
 * the level is a level of** ✅ — and a level that cannot be played must say so
 * **in words** ✅, before a browser is opened ✅.
 *
 * So the desk's refusals are the desk's own ✅:
 *
 * - a scenario it is **not armed with** ✅;
 * - services that are **not the level's own** ✅;
 * - names that **cannot be named** ✅ (a name with a quote would break the
 *   selector that names a control by the name it announces ✅);
 * - a family it has **no walk** for ✅.
 *
 * And the **scenario** it is armed with has its own refusals ✅ — the shape it
 * does not perform ✅ and the content that is not the desk's ✅.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

/** The desk, as a run is allowed to see it. */
const TARGET: TargetDeclaration = {
  origin: 'http://127.0.0.1:3101',
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

/** The desk's own first family — the day's total. */
const DESK_FAMILY = 'schedule-total-skips-the-last-booking'

/** The desk's own variant of it. */
const DESK_VARIANT = 'day-with-three-bookings'

/** The account the door hands the walk — the desk has no sign-in. */
const ACCOUNT = { email: 'level@example.com', password: 'level-runner-password' }

/** A level of the desk, built the way the grammar's own draw builds it. */
function aDeskLevel(familyId = DESK_FAMILY, variantId = DESK_VARIANT): Level {
  const family = faultFamily(familyId)
  if (family === undefined) throw new Error('the desk has no such family')
  const variant = family.variants.find((candidate) => candidate.id === variantId)
  if (variant === undefined) throw new Error('the family has no such variant')

  const drawn = appOf(family.app).drawContent({ seed: 'desk-guard', shape: variant.shape })
  if (!drawn.ok) throw new Error(drawn.reason)

  const built = parseLevel({
    seed: 'desk-guard',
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

/** The scenario the desk is armed with, for this level. */
function theScenario(level: Level): BookingScenario {
  const derived = levelScenario(level)
  if (!derived.ok) throw new Error(derived.reason)
  // **The desk's own scenario** ✅ — the level is a level of the desk ✅, so
  // the scenario it answers with is the desk's ✅ and not the shop's ✅.
  if (!('services' in derived.scenario)) throw new Error('the desk did not answer with a desk scenario')
  return derived.scenario
}

describe('the desk is an app the game can play', () => {
  it('offers families, and every one of them has a variant', () => {
    const families = offeredFamilies().filter((family) => family.app === 'booking')
    expect(families.length).toBeGreaterThan(0)
    for (const family of families) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
    }
  })

  it('has a plan, and the plan walks the desk', () => {
    const level = aDeskLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
    })
    expect(built.ok, built.ok ? '' : built.reason).toBe(true)
    if (!built.ok) return

    // **The walk is the desk's** ✅ — the schedule ✅, and nothing the shop
    // owns ✅.
    const urls = built.plan.steps
      .map((step) => (step.action.type === 'navigate' ? step.action.url : undefined))
      .filter((url): url is string => url !== undefined)
    expect(urls.some((url) => url.endsWith('/schedule'))).toBe(true)
    expect(urls.some((url) => url.includes('/cart'))).toBe(false)
    expect(urls.some((url) => url.includes('/product'))).toBe(false)
  })

  it('has a plan for every family and every variant it offers', () => {
    //
    // **Every walk, not one walk.** The desk's four families walk four
    // different pages, and a guard that only one of them walked was a guard
    // the other three could not fail — which the rule-9 proof finds by
    // breaking the walks and watching the suite stay green.
    //
    // The plan is **refused** when a walk reads something other than what its
    // own check names (the plan module binds the check to the step that reads
    // it), so a walk that reads the wrong thing has **no plan** — and that is
    // what this test sees.
    const families = offeredFamilies().filter((family) => family.app === 'booking')
    expect(families.length).toBeGreaterThan(0)

    for (const family of families) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
      for (const variant of family.variants) {
        const level = aDeskLevel(family.id, variant.id)
        const built = levelPlan(level, TARGET, {
          scenario: theScenario(level),
          account: ACCOUNT,
        })
        expect(built.ok, `${family.id} (${variant.id}): ${built.ok ? '' : built.reason}`).toBe(true)
      }
    }
  })

  it('judges the boss with the kind the catalogue names', () => {
    const family = faultFamily(DESK_FAMILY)
    expect(family?.judge.kind).toBe('amounts_match')

    const level = aDeskLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
    })
    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.plan.checks[0]?.kind).toBe('amounts_match')
  })
})

describe('the desk refuses a level it cannot play', () => {
  it('refuses a scenario it is not armed with', () => {
    const level = aDeskLevel()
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
    expect(built.reason).toContain('the desk is not armed with a scenario it can serve')
  })

  it('refuses services that are not the level\'s own', () => {
    const level = aDeskLevel()
    const scenario = theScenario(level)
    const built = levelPlan(level, TARGET, {
      scenario: { ...scenario, services: scenario.services.slice(1) },
      account: ACCOUNT,
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain("the desk is armed with services that are not the level's own")
  })

  it('refuses a name that cannot be named', () => {
    const level = aDeskLevel()
    const scenario = theScenario(level)
    const first = scenario.services[0]
    expect(first).toBeDefined()
    if (first === undefined) return

    // **A name with a quote** ✅ — the selector that names a control by the
    // name it announces ✅ would not parse ✅.
    const built = levelPlan(level, TARGET, {
      scenario: {
        ...scenario,
        services: scenario.services.map((service, index) =>
          index === 0 ? { ...service, name: `He said "yes"` } : service,
        ),
      },
      account: ACCOUNT,
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('carries a quote or a backslash')
  })

  it('refuses a family it has no walk for', () => {
    const level = aDeskLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
      // **A family the desk has no walk for** ✅ — the walk table is the
      // desk's own ✅, so the desk says so ✅.
      table: { 'a-family-nobody-plays': () => ({ ok: false, reason: 'no walk' }) },
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('there is no walk for the fault family')
  })
})

describe('the desk\'s own scenario', () => {
  it('refuses a shape it does not perform', () => {
    const level = aDeskLevel()
    const derived = deriveBookingScenario({
      shape: 'a-shape-the-desk-never-performed',
      content: level.content,
      armedFaults: [],
    })
    expect(derived.ok).toBe(false)
    if (derived.ok) return
    expect(derived.reason).toContain('the desk does not perform')
  })

  it('refuses content that is not the desk\'s', () => {
    const derived = deriveBookingScenario({
      shape: 'day-with-three-bookings',
      content: [{ id: 'x', name: 'Not a service' }],
      armedFaults: [],
    })
    expect(derived.ok).toBe(false)
    if (derived.ok) return
    expect(derived.reason).toContain("the level's services are not the desk's")
  })

  it('serves the services the level brought, and the desk\'s own rules', () => {
    const level = aDeskLevel()
    const derived = deriveBookingScenario({
      shape: 'day-with-three-bookings',
      content: level.content,
      armedFaults: [DESK_FAMILY],
    })
    expect(derived.ok, derived.ok ? '' : derived.reason).toBe(true)
    if (!derived.ok) return

    // **The desk's own rules** ✅ — a limit ✅, and nothing else ✅: a desk
    // has no postage ✅ and no tax ✅.
    expect(derived.scenario.rules.maxPerDay).toBeGreaterThan(0)
    expect(Object.keys(derived.scenario.rules)).toEqual(['maxPerDay'])
    expect(derived.scenario.armedFaults).toEqual([DESK_FAMILY])
  })
})
