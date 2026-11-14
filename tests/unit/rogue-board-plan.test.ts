import { describe, expect, it } from 'vitest'

import { appOf } from '@/domain/rogue/level-app'
import { faultFamily, offeredFamilies } from '@/domain/rogue/fault-grammar'
import { parseLevel, type Level } from '@/domain/rogue/level'
import { levelPlan } from '@/domain/rogue/level/plan'
import { levelScenario } from '@/domain/rogue/level/scenario'
import { deriveBoardScenario } from '@/domain/rogue/apps/task-board'
import type { BoardScenario } from '@/domain/rogue/apps/task-board'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The **board's own plan** (M9-T22).
 *
 * ## What is being held here
 *
 * The board is the **second** app that can be played ✅ — the door arms the
 * app the level is a level of ✅ — and a level that cannot be played must say
 * so **in words** ✅, before a browser is opened ✅.
 *
 * So the board's refusals are the board's own ✅:
 *
 * - a scenario it is **not armed with** ✅;
 * - cards that are **not the level's own** ✅;
 * - titles that **cannot be named** ✅ (a title with a quote would break the
 *   selector that names a control by the name it announces ✅);
 * - a family it has **no walk** for ✅.
 *
 * And the **scenario** it is armed with has its own refusals ✅ — the shape it
 * does not perform ✅ and the content that is not the board's ✅.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

/** The board as a run is allowed to see it. */
const TARGET: TargetDeclaration = {
  origin: 'http://127.0.0.1:3101',
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

/** The board's own first family — the sprint's total. */
const BOARD_FAMILY = 'sprint-total-counts-finished-work'

/** The board's own variant of it. */
const BOARD_VARIANT = 'sprint-with-pending-tasks'

/** The account the door hands the walk — the board has no sign-in. */
const ACCOUNT = { email: 'level@example.com', password: 'level-runner-password' }

/** A level of the board, built the way the grammar's own draw builds it. */
function aBoardLevel(familyId = BOARD_FAMILY, variantId = BOARD_VARIANT): Level {
  const family = faultFamily(familyId)
  if (family === undefined) throw new Error('the board has no such family')
  const variant = family.variants.find((candidate) => candidate.id === variantId)
  if (variant === undefined) throw new Error('the family has no such variant')

  const drawn = appOf(family.app).drawContent({ seed: 'board-guard', shape: variant.shape })
  if (!drawn.ok) throw new Error(drawn.reason)

  const built = parseLevel({
    seed: 'board-guard',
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

/** The scenario the board is armed with, for this level. */
function theScenario(level: Level): BoardScenario {
  const derived = levelScenario(level)
  if (!derived.ok) throw new Error(derived.reason)
  // **The board's own scenario** ✅ — the level is a level of the board ✅, so
  // the scenario it answers with is the board's ✅ and not the shop's ✅.
  if (!('tasks' in derived.scenario)) throw new Error('the board did not answer with a board scenario')
  return derived.scenario
}

describe('the board is an app the game can play', () => {
  it('offers families, and every one of them has a variant', () => {
    const families = offeredFamilies().filter((family) => family.app === 'task-board')
    expect(families.length).toBeGreaterThan(0)
    for (const family of families) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
    }
  })

  it('has a plan, and the plan walks the board', () => {
    const level = aBoardLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
    })
    expect(built.ok, built.ok ? '' : built.reason).toBe(true)
    if (!built.ok) return

    // **The walk is the board's** ✅ — the sprint and the board, and nothing
    // the shop owns ✅.
    const urls = built.plan.steps
      .map((step) => (step.action.type === 'navigate' ? step.action.url : undefined))
      .filter((url): url is string => url !== undefined)
    expect(urls.some((url) => url.endsWith('/sprint'))).toBe(true)
    expect(urls.some((url) => url.endsWith('/board'))).toBe(true)
    expect(urls.some((url) => url.includes('/cart'))).toBe(false)
  })

  it('has a plan for every family and every variant it offers', () => {
    //
    // **Every walk, not one walk.** The board's four families walk four
    // different pages, and a guard that only one of them walked was a guard
    // the other three could not fail — which the rule-9 proof found, and it
    // found it by breaking three walks and watching the suite stay green.
    //
    // The plan is **refused** when a walk reads something other than what its
    // own check names (the plan module binds the check to the step that
    // reads it), so a walk that reads the wrong thing has **no plan** — and
    // that is what this test sees.
    const families = offeredFamilies().filter((family) => family.app === 'task-board')
    expect(families.length).toBeGreaterThan(0)

    for (const family of families) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
      for (const variant of family.variants) {
        const level = aBoardLevel(family.id, variant.id)
        const built = levelPlan(level, TARGET, {
          scenario: theScenario(level),
          account: ACCOUNT,
        })
        expect(built.ok, `${family.id} (${variant.id}): ${built.ok ? '' : built.reason}`).toBe(true)
      }
    }
  })

  it('judges the boss with the kind the catalogue names', () => {
    const family = faultFamily(BOARD_FAMILY)
    expect(family?.judge.kind).toBe('amounts_match')

    const level = aBoardLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
    })
    expect(built.ok).toBe(true)
    if (!built.ok) return
    expect(built.plan.checks[0]?.kind).toBe('amounts_match')
  })
})

describe('the board refuses a level it cannot play', () => {
  it('refuses a scenario it is not armed with', () => {
    const level = aBoardLevel()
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
    expect(built.reason).toContain('the board is not armed with a scenario it can serve')
  })

  it('refuses cards that are not the level\'s own', () => {
    const level = aBoardLevel()
    const scenario = theScenario(level)
    const built = levelPlan(level, TARGET, {
      scenario: { ...scenario, tasks: scenario.tasks.slice(1) },
      account: ACCOUNT,
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain("the board is armed with cards that are not the level's own")
  })

  it('refuses a title that cannot be named', () => {
    const level = aBoardLevel()
    const scenario = theScenario(level)
    const first = scenario.tasks[0]
    expect(first).toBeDefined()
    if (first === undefined) return

    // **A title with a quote** ✅ — the selector that names a control by the
    // name it announces ✅ would not parse ✅.
    const built = levelPlan(level, TARGET, {
      scenario: {
        ...scenario,
        tasks: scenario.tasks.map((task, index) =>
          index === 0 ? { ...task, title: `He said "yes"` } : task,
        ),
      },
      account: ACCOUNT,
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('carries a quote or a backslash')
  })

  it('refuses a family it has no walk for', () => {
    const level = aBoardLevel()
    const built = levelPlan(level, TARGET, {
      scenario: theScenario(level),
      account: ACCOUNT,
      // **A family the board has no walk for** ✅ — the walk table is the
      // board's own ✅, so the board says so ✅.
      table: { 'a-family-nobody-plays': () => ({ ok: false, reason: 'no walk' }) },
    })
    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('there is no walk for the fault family')
  })
})

describe('the board\'s own scenario', () => {
  it('refuses a shape it does not perform', () => {
    const level = aBoardLevel()
    const derived = deriveBoardScenario({
      shape: 'a-shape-the-board-never-performed',
      content: level.content,
      armedFaults: [],
    })
    expect(derived.ok).toBe(false)
    if (derived.ok) return
    expect(derived.reason).toContain('the board does not perform')
  })

  it('refuses content that is not the board\'s', () => {
    const derived = deriveBoardScenario({
      shape: 'sprint-with-open-work',
      content: [{ id: 'x', name: 'Not a task' }],
      armedFaults: [],
    })
    expect(derived.ok).toBe(false)
    if (derived.ok) return
    expect(derived.reason).toContain("the level's cards are not the board's")
  })

  it('serves the cards the level brought, and the board\'s own rules', () => {
    const level = aBoardLevel()
    const derived = deriveBoardScenario({
      shape: 'sprint-with-open-work',
      content: level.content,
      armedFaults: [BOARD_FAMILY],
    })
    expect(derived.ok, derived.ok ? '' : derived.reason).toBe(true)
    if (!derived.ok) return

    // **The board's own rules** ✅ — a capacity ✅, and nothing else ✅: a
    // board has no postage ✅ and no tax ✅.
    expect(derived.scenario.rules.capacity).toBeGreaterThan(0)
    expect(Object.keys(derived.scenario.rules)).toEqual(['capacity'])
    expect(derived.scenario.armedFaults).toEqual([BOARD_FAMILY])
  })
})
