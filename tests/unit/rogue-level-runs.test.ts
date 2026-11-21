import { beforeEach, describe, expect, it } from 'vitest'

import { DEFAULT_RUN_BUDGET, type RunBudget } from '@/domain/runs/budget'
import { DEMO_ORIGIN, DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { faultFamily, type FaultFamily } from '@/domain/rogue/fault-grammar'
import { parseLevel, type Level } from '@/domain/rogue/level'
import { appOf } from '@/domain/rogue/level-app'
import type { LevelAuthor } from '@/domain/rogue/level/author'
import type { PersonScope } from '@/domain/people/scope'
import {
  LevelRuns,
  levelAccount,
  plannerModeOf,
  type ScenarioBuilder,
} from '@/runner/orchestrator/level-runs'
import {
  clearPendingPlans,
  findPendingPlan,
  storePendingPlan,
} from '@/runner/orchestrator/pending-plans'
import { clearRuns, runInFlight, levelScope } from '@/runner/orchestrator/run-progress'
import { clearWorlds, findPlanWorld, findPersonWorld } from '@/runner/orchestrator/shop-worlds'
import { clearRunRecords, findRunRecord } from '@/runner/orchestrator/run-records'
import type { ExecutePlan, PersistRun } from '@/runner/orchestrator/arena-runs'
import type { PlannerMode } from '@/domain/plans/plan'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import type { LevelBossRow, LevelRow } from '@/db/repositories/levels'
import type { Scenario } from '@/domain/rogue/scenario'

/**
 * The **level's door** (M9-T10).
 *
 * ## What is being held here
 *
 * The door is the third door, and it is the one place where a level becomes
 * something a person can play. The guards it has to keep are about the
 * **order** and about the **world**:
 *
 * 1. **Nothing is touched until it can be.** A level that cannot be turned
 *    into a scenario, into a plan, or into a row leaves the shop alone. The
 *    shop is armed with a fault, and a fault armed in a shop nobody holds the
 *    plan for is a fault nobody is testing.
 * 2. **The world's name is a capability** (D-079). It is held in the process
 *    and it reaches the run — and it reaches **nothing else**: not the plan,
 *    not the level's rows, not the answer the browser gets, and not a reason.
 * 3. **The plan is the server's own.** The browser names it by id, and the
 *    server runs the copy it issued. A plan that came from the **mission's**
 *    door is not a level's plan, and it is refused.
 * 4. **The plan belongs to a person** (D-071), and a level is played **once**.
 * 5. **The run stands in the shop that was armed.** Without the world, the
 *    run would walk a shop with no boss in it and report a clean run.
 *
 * ## Rule 9
 *
 * Every guard here is broken in a throwaway worktree by
 * `tools/proofs/m9-mutation-proof.py` (the ids from **M1323**), and each of
 * them goes red.
 */

/** The shop, as a run is allowed to see it. */
const BASE_TARGET: TargetDeclaration = {
  origin: DEMO_ORIGIN,
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

/** A person's scope. */
function scopeOf(personId: string): PersonScope {
  return { personId, includesUnowned: false }
}

/** The world's name the door uses in these tests. */
const WORLD_ID = '11111111-1111-4111-8111-111111111111'

/** A second world's name — a second shop. */
const OTHER_WORLD_ID = '22222222-2222-4222-8222-222222222222'

/** The seed the door uses in these tests. */
const SEED = 'seed-0001'

/** A budget that leaves room for every plan the door builds. */
const BUDGET: RunBudget = { maxActions: 30, maxDurationMs: 120_000 }

/** The clock these tests keep. */
const NOW = 1_700_000_000_000

/**
 * A level for one family, built by hand.
 *
 * Built by hand rather than drawn, so a test may say **which** boss it means.
 */
function levelFor(family: FaultFamily, seed = SEED): Level {
  const variant = family.variants[0]
  if (variant === undefined) throw new Error(`the family "${family.id}" has no variant`)
  const app = appOf(family.app)
  const drawn = app.drawContent({ seed, shape: variant.shape })
  if (!drawn.ok) throw new Error(drawn.reason)

  const built = parseLevel({
    seed,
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

/** The family these tests play: the shop's forgotten postage. */
function theFamily(): FaultFamily {
  const family = faultFamily('cart-total-omits-shipping')
  if (family === undefined) throw new Error('the family is not in the catalogue')
  return family
}

/**
 * An author that always writes the shop's forgotten-postage level.
 *
 * **The level is drawn from the seed it was asked for**, so a test that draws
 * two levels gets two levels — which is what the door promises: every
 * preparation is a level of its own.
 */
function authorWritingALevel(mode: 'procedural' | 'llm' = 'procedural'): LevelAuthor {
  return {
    mode,
    author: async ({ seed }) => ({ ok: true, mode, level: levelFor(theFamily(), seed) }),
  }
}

/** What the door did, as the test wants to see it. */
type Door = {
  runs: LevelRuns
  armed: { scenario: Scenario; worldId: string }[]
  opened: string[]
  saved: { level: LevelRow; boss: LevelBossRow }[]
  executed: Parameters<ExecutePlan>[0][]
  persisted: Parameters<PersistRun>[]
}

/**
 * A door with everything the test wants to watch injected.
 *
 * The defaults are a door that works: a level that can be played, a shop that
 * answers, a runner that runs, and a store that takes the rows.
 */
function doorFor(overrides: {
  author?: LevelAuthor
  execute?: ExecutePlan
  arm?: (scenario: Scenario, worldId: string) => Promise<{ ok: true } | { ok: false; reason: string }>
  open?: (worldId: string) => Promise<{ ok: true } | { ok: false; reason: string }>
  saveLevel?: (level: LevelRow, boss: LevelBossRow) => { saved: boolean; reason?: string }
  scenario?: ScenarioBuilder
  persist?: PersistRun
  now?: () => number
  seed?: () => string
  world?: () => string
  runId?: () => string
  budget?: RunBudget
  ownedItems?: (scope: PersonScope) => string[]
} = {}): Door {
  const armed: { scenario: Scenario; worldId: string }[] = []
  const opened: string[] = []
  const saved: { level: LevelRow; boss: LevelBossRow }[] = []
  const executed: Parameters<ExecutePlan>[0][] = []
  const persisted: Parameters<PersistRun>[] = []

  // The recording is the door's own, so a test that supplies its own
  // executor still sees every run the door made.
  const inner: ExecutePlan =
    overrides.execute ??
    (async (input) => aRun(input.runId, input.plan.missionId, input.plannerMode))
  const execute: ExecutePlan = async (input) => {
    executed.push(input)
    return inner(input)
  }

  const runs = new LevelRuns({
    target: BASE_TARGET,
    author: overrides.author ?? authorWritingALevel(),
    execute,
    now: overrides.now ?? (() => NOW),
    runId: overrides.runId ?? (() => 'run-level-1'),
    seed: overrides.seed ?? (() => SEED),
    world: overrides.world ?? (() => WORLD_ID),
    budget: overrides.budget ?? BUDGET,
    persist:
      overrides.persist ??
      ((run, plan, by, where) => {
        persisted.push([run, plan, by, where])
        return { saved: true }
      }),
    saveLevel:
      overrides.saveLevel ??
      ((level, boss) => {
        saved.push({ level, boss })
        return { saved: true }
      }),
    scenario: overrides.scenario,
    arm:
      overrides.arm ??
      (async (scenario, worldId) => {
        armed.push({ scenario, worldId })
        return { ok: true }
      }),
    open:
      overrides.open ??
      (async (worldId) => {
        opened.push(worldId)
        return { ok: true }
      }),
    ownedItems: overrides.ownedItems ?? (() => []),
  })

  return { runs, armed, opened, saved, executed, persisted }
}

/** A run that finished. */
function aRun(
  runId: string,
  missionId: string,
  plannerMode: PlannerMode = 'scripted',
): OrchestratedRun {
  return {
    runId,
    missionId,
    targetUrl: DEMO_ORIGIN,
    startedAt: NOW,
    plannerMode,
    budget: DEFAULT_RUN_BUDGET,
    status: 'verifying',
    stop: { reason: 'plan_complete', detail: 'the plan finished' },
    outcomes: [],
    actionsUsed: 0,
    elapsedMs: 1,
    evidence: {
      plan: { saved: true, path: 'storage/runs/x/plan.json' },
      verification: { saved: true, path: 'storage/runs/x/verification.json' },
      logged: 0,
      refused: 0,
      items: [],
    },
    cleanup: { failures: [] },
  }
}

/** The prepared plan with that id, when it is still there. */
function pendingOf(id: string, scope: PersonScope): unknown {
  return findPendingPlan(id, NOW, scope)
}

beforeEach(() => {
  clearPendingPlans()
  clearWorlds()
  clearRuns()
  clearRunRecords()
})

describe("the level's door — the app the person named (D-110)", () => {
  /**
   * The app is a **parameter** of a level (D-085), and **the person names it**
   * (D-110): the browser says which project under test it wants to play, and
   * the door plays **that** one — arms it, walks it, and shows its plan.
   *
   * The app is **public** — the catalogue is in the client's reach and the
   * public level names its app — so naming it says nothing about the boss,
   * which is the private face (D-072 §5) and does not move.
   */

  /** The board's own family — the sprint's total. */
  function theBoardFamily(): FaultFamily {
    const family = faultFamily('sprint-total-counts-finished-work')
    if (family === undefined) throw new Error('the board has no such family')
    return family
  }

  it('plays the board: it arms the board, and the plan walks the board', async () => {
    const family = theBoardFamily()
    const door = doorFor({
      author: {
        mode: 'procedural',
        author: async ({ seed }) => ({
          ok: true,
          mode: 'procedural',
          level: levelFor(family, seed),
        }),
      },
    })

    const outcome = await door.runs.prepare(scopeOf('ada'), 'task-board')

    expect(outcome.ok, outcome.ok ? '' : outcome.reason).toBe(true)
    if (!outcome.ok) return

    // **The board was armed**, and not the shop ✅ — the scenario the door
    // armed is the board's own ✅.
    const armed = door.armed[0]?.scenario
    expect(armed !== undefined && 'tasks' in armed).toBe(true)
    expect(armed?.armedFaults).toContain('sprint-total-counts-finished-work')
    // **And it names the board** ✅ — the scenario says which app it arms ✅
    // (D-085, D-094), and a scenario that named another app would arm another
    // app ✅.
    expect(armed !== undefined && 'app' in armed ? armed.app : undefined).toBe('task-board')

    // **The plan walks the board** ✅ — and nothing the shop owns ✅.
    const targets = outcome.prepared.steps.map((step) => step.target ?? '')
    expect(targets.some((target) => target.endsWith('/board'))).toBe(true)
    expect(targets.some((target) => target.endsWith('/sprint'))).toBe(true)
    expect(targets.some((target) => target.includes('/cart'))).toBe(false)
  })

  it('asks the author for the app the person named', async () => {
    const asked: string[] = []
    const door = doorFor({
      author: {
        mode: 'procedural',
        author: async ({ seed, app }) => {
          asked.push(app)
          const family = app === 'task-board' ? theBoardFamily() : theFamily()
          return { ok: true, mode: 'procedural', level: levelFor(family, seed) }
        },
      },
    })

    await door.runs.prepare(scopeOf('ada'), 'task-board')

    expect(asked).toEqual(['task-board'])
  })

  it('refuses an app nobody knows, and touches nothing', async () => {
    const door = doorFor()

    const outcome = await door.runs.prepare(scopeOf('ada'), 'an-app-nobody-knows')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_APP')
    // **The catalogue's own reason** ✅ — it says what *is* known ✅.
    expect(outcome.reason).toContain('is not a kind of app the arena knows')

    // **Nothing was touched** ✅: no world, no arming, no plan ✅.
    expect(door.opened).toHaveLength(0)
    expect(door.armed).toHaveLength(0)
  })
})

describe("the level's door — the item the run carries (M9-T29)", () => {
  it('carries the item the person named, and the plan says so', async () => {
    // Mutation: **M1559** — the door dropping the item makes this red ✅ ✅.
    //
    // **One item is equipped for a run** (D-073 §3's rule 1 ✅ ✅), and the
    // **plan** carries it ✅ ✅ — so the approval's digest ✅ ✅ binds the plan
    // **with** its item ✅ ✅ ✅ ✅.
    const door = doorFor({ ownedItems: () => ['accountants-eye'] })
    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop', 'accountants-eye')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    // **The plan carries it** ✅ ✅ — and the approval view ✅ ✅ says what it
    // is ✅ ✅.
    expect(outcome.prepared.item?.id).toBe('accountants-eye')
    expect(outcome.prepared.item?.name).toBe('the accountant’s eye')
  })

  it('carries nothing when the person names nothing', async () => {
    const door = doorFor({ ownedItems: () => ['accountants-eye'] })
    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.prepared.item).toBeUndefined()
  })

  it('refuses an item the person has not earned, and touches nothing', async () => {
    // Mutation: **M1560** — the door carrying an item the person does not
    // hold makes this red ✅ ✅.
    //
    // **The inventory is the person's own** (D-073 §3's rule 2 ✅ ✅): a run
    // may carry only what they have earned ✅ ✅ ✅ — and the refusal costs
    // **no level** ✅ ✅ ✅.
    const door = doorFor({ ownedItems: () => [] })
    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop', 'accountants-eye')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NOT_OWNED')
    expect(outcome.reason).toContain('accountants-eye')

    // **Nothing was touched** ✅ ✅ — no level drawn ✅ ✅, no shop opened ✅ ✅,
    // no shop armed ✅ ✅ ✅ ✅.
    expect(door.armed).toHaveLength(0)
    expect(door.opened).toHaveLength(0)
    expect(door.saved).toHaveLength(0)
  })

  it('refuses an item nobody wrote, and says which refusal it was', async () => {
    // Mutation: **M1561** — the door carrying an item the catalogue does not
    // hold makes this red ✅ ✅.
    //
    // **Two refusals, and they say different things** ✅ ✅: an item nobody
    // wrote ✅ ✅ is not an item ✅ ✅, and an item the person has not earned
    // ✅ ✅ is not theirs ✅ ✅ — a reader who cannot tell them apart is a
    // reader who cannot act ✅ ✅ ✅ ✅.
    const door = doorFor({ ownedItems: () => ['an-item-nobody-wrote'] })
    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop', 'an-item-nobody-wrote')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_ITEM')
    expect(outcome.reason).toContain('an-item-nobody-wrote')
    expect(door.armed).toHaveLength(0)
  })
})

describe("the level's door — preparing", () => {
  it('draws a level, arms the shop for it, and shows the plan without running it', async () => {
    const door = doorFor()
    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    // **Nothing ran.** The door has no executor call until the plan is
    // confirmed.
    expect(door.executed).toHaveLength(0)

    // The plan is the level's own: its id says which level, and its checks
    // are the ones the level's family can be judged by.
    expect(outcome.prepared.missionId).toBe(`level:${SEED}`)
    expect(outcome.levelId).toBe(`level:${SEED}`)
    expect(outcome.prepared.checks.length).toBeGreaterThan(0)
    expect(outcome.prepared.steps.length).toBeGreaterThan(0)

    // The shop was armed with **the level's** scenario — the boss's fault is
    // switched on, and the level's own catalogue is what the shop sells.
    expect(door.armed).toHaveLength(1)
    expect(door.armed[0]?.scenario.armedFaults).toContain('cart-total-omits-shipping')
    const armedScenario = door.armed[0]?.scenario
    expect(armedScenario && 'products' in armedScenario ? armedScenario.products.length : 0).toBeGreaterThan(
      0,
    )

    // The world was **opened before it was armed**: the shop refuses a world
    // it has never seen.
    expect(door.opened).toEqual([WORLD_ID])
    expect(door.armed[0]?.worldId).toBe(WORLD_ID)
  })

  it('refuses a level that cannot be turned into a scenario, and leaves the shop alone', async () => {
    const family = theFamily()
    const broken = { ...levelFor(family), app: 'task-board' as const }
    const door = doorFor({
      author: {
        mode: 'procedural',
        author: async () => ({ ok: true, mode: 'procedural', level: broken }),
      },
    })

    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_SCENARIO')

    // **The level's own reason**, in the level's own words — not the door's.
    // A refusal that replaces the reason with a sentence of its own tells the
    // person nothing about the level they drew.
    //
    // **The board's own words** ✅: the level is a level of the board (M9-T22)
    // and it hides a **shop's** family ✅ — and the board says what it cannot
    // perform ✅, which is the truer refusal ✅ than the door's *"cannot be
    // armed yet"* ✅.
    expect(outcome.reason).toContain('the board does not perform')

    // **The shop was not touched.** A fault armed in a shop nobody holds the
    // plan for is a fault nobody is testing.
    expect(door.opened).toHaveLength(0)
    expect(door.armed).toHaveLength(0)
  })

  it('refuses a scenario the shop would not serve, and says which refusal it was', async () => {
    //
    // **The second refusal, and it is a different one.**
    //
    // The first refusal says the level could not be turned into a scenario at
    // all; the second says a scenario came back and the shop would refuse it.
    // They share a shop and they share a door, so a test that could not tell
    // them apart would be testing one guard twice — and a guard a test cannot
    // tell apart is a guard no test can fail (rule 9).
    //
    const door = doorFor({
      scenario: () => ({ ok: true, scenario: { app: 'task-board' } as never }),
    })

    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('WRONG_SHAPE')
    // **The app's own words** (D-110): the door asks **the app's** schema ✅,
    // so a scenario that is not the shop's shape is refused by the **board** ✅
    // — and the door's own sentence says which app was meant ✅, without
    // saying *"the shop"* about a board ✅.
    expect(outcome.reason).toContain('this app can serve')
    expect(outcome.reason).toContain('this is not a scenario')

    // **The shop was not touched.**
    expect(door.opened).toHaveLength(0)
    expect(door.armed).toHaveLength(0)
  })

  it('refuses a level whose public face is broken, and leaves the shop alone', async () => {
    //
    // The **public face** is what the player is shown, and it is checked
    // against the public level's own shape. A level the author hands back with
    // an objective too long for the public face is refused here — before the
    // shop has been armed.
    //
    const family = theFamily()
    const doctored = { ...levelFor(family), objectiveEn: 'x'.repeat(500) }
    const door = doorFor({
      author: {
        mode: 'procedural',
        author: async () => ({ ok: true, mode: 'procedural', level: doctored }),
      },
    })

    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('INVALID_FACE')

    // **The shop was not touched.**
    expect(door.opened).toHaveLength(0)
    expect(door.armed).toHaveLength(0)
  })

  it('refuses a level that cannot be turned into a plan, and leaves the shop alone', async () => {
    // A budget the walk does not fit inside: the plan cannot be built, and a
    // shop armed for a level nobody can play is a fault nobody is testing.
    const door = doorFor({ budget: { maxActions: 1, maxDurationMs: 1_000 } })

    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_PLAN')
    expect(outcome.reason).toContain('the run has 1')

    // **The shop was not touched.**
    expect(door.opened).toHaveLength(0)
    expect(door.armed).toHaveLength(0)
  })

  it('refuses when the level cannot be written down, and leaves the shop alone', async () => {
    const door = doorFor({
      saveLevel: () => ({ saved: false, reason: 'the store would not take it' }),
    })

    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_RECORD')
    expect(outcome.reason).toContain('the store would not take it')

    // **The shop was not touched.** The run's row points at the level, and a
    // level that is not on the record cannot be played.
    expect(door.opened).toHaveLength(0)
    expect(door.armed).toHaveLength(0)
  })

  it('refuses when the shop cannot be opened, and says so without the world’s name', async () => {
    const door = doorFor({
      open: async () => ({ ok: false, reason: 'the demo store did not answer' }),
    })

    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('SHOP_UNREACHABLE')
    expect(outcome.reason).not.toContain(WORLD_ID)
    expect(door.armed).toHaveLength(0)
  })

  it('refuses when the shop cannot be armed, and says so without the world’s name', async () => {
    const door = doorFor({
      arm: async () => ({ ok: false, reason: 'the demo store did not answer' }),
    })

    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('SHOP_UNARMED')
    expect(outcome.reason).not.toContain(WORLD_ID)
  })

  it('never carries the world’s name to the browser, the plan or the rows', async () => {
    const door = doorFor()
    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    // **The answer the browser gets.**
    expect(JSON.stringify(outcome)).not.toContain(WORLD_ID)

    // **The rows.**
    expect(JSON.stringify(door.saved)).not.toContain(WORLD_ID)

    // **The plan** — it is written down, hashed and shown, so a capability has
    // no business in it.
    const planId = outcome.prepared.id
    const pending = pendingOf(planId, scopeOf('ada'))
    expect(pending).toBeDefined()
    expect(JSON.stringify(pending)).not.toContain(WORLD_ID)

    // **But the world is held**, under the plan's own handle, and the person
    // stands in the same one.
    expect(findPlanWorld(planId, NOW)).toBe(WORLD_ID)
    expect(findPersonWorld('ada', NOW)).toBe(WORLD_ID)
  })

  it('writes the level down as two rows — the level and the boss it hides', async () => {
    const door = doorFor()
    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    expect(door.saved).toHaveLength(1)
    const written = door.saved[0]
    expect(written?.level.id).toBe(`level:${SEED}`)
    expect(written?.level.personId).toBe('ada')
    expect(written?.level.seed).toBe(SEED)
    expect(written?.level.author).toBe('procedural')

    // The boss is in its **own** row: the public table has no column that
    // could hold the family id (D-072 §5).
    expect(written?.boss.levelId).toBe(`level:${SEED}`)
    expect(written?.boss.familyId).toBe('cart-total-omits-shipping')
    expect(JSON.stringify(written?.level)).not.toContain('cart-total-omits-shipping')
  })

  it('shows the level’s public face and not the boss behind it', async () => {
    const door = doorFor()
    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    // The brief is the boss's **public** face: a code that says nothing, an
    // area, a difficulty and a promise.
    expect(outcome.level.brief.code).toMatch(/^BOSS-/)
    expect(outcome.level.brief.area.length).toBeGreaterThan(0)
    expect(outcome.level.brief.titleEn.length).toBeGreaterThan(0)

    // And the family — the answer to "which fault is this?" — is not there.
    expect(JSON.stringify(outcome.level)).not.toContain('cart-total-omits-shipping')
  })

  it('labels the plan by the author that wrote the level — and never lies about it', async () => {
    const scripted = await doorFor().runs.prepare(scopeOf('ada'), 'shop')
    expect(scripted.ok).toBe(true)
    if (!scripted.ok) return
    expect(scripted.prepared.plannerMode).toBe('scripted')

    const written = await doorFor({ author: authorWritingALevel('llm') }).runs.prepare(scopeOf('ada'), 'shop')
    expect(written.ok).toBe(true)
    if (!written.ok) return
    expect(written.prepared.plannerMode).toBe('llm')

    // The rule, on its own: a label is a fact and never a choice.
    expect(plannerModeOf('procedural')).toBe('scripted')
    expect(plannerModeOf('llm')).toBe('llm')
  })

  it('refuses with the author’s own reason when the level could not be written', async () => {
    const door = doorFor({
      author: {
        mode: 'llm',
        author: async () => ({
          ok: false,
          code: 'NO_MODEL',
          reason: 'the model could not be asked, so no level was drawn',
        }),
      },
    })

    const outcome = await door.runs.prepare(scopeOf('ada'), 'shop')

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_MODEL')
    expect(outcome.reason).toBe('the model could not be asked, so no level was drawn')

    // **No fallback**: a model that could not write a level did not get one
    // drawn for it (rule 8).
    expect(door.opened).toHaveLength(0)
    expect(door.armed).toHaveLength(0)
  })
})

describe("the level's door — confirming", () => {
  it('runs the server’s own plan, in the shop that was armed', async () => {
    const door = doorFor()
    const prepared = await door.runs.prepare(scopeOf('ada'), 'shop')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const outcome = await door.runs.confirm(prepared.prepared.id, 'Ada', scopeOf('ada'))

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    // The run stands in **the world the shop was armed in**.
    expect(door.executed).toHaveLength(1)
    expect(door.executed[0]?.shop?.worldId).toBe(WORLD_ID)

    // The approval is bound to the plan, and it carries the person's name.
    expect(door.executed[0]?.confirmation.by).toBe('Ada')
    expect(door.executed[0]?.confirmation.digest).toBe(prepared.prepared.digest)

    // The run's row says **which level** it played — and not the boss.
    expect(door.persisted).toHaveLength(1)
    const where = door.persisted[0]?.[3]
    expect(where?.levelId).toBe(`level:${SEED}`)
    expect(where?.personId).toBe('ada')
    expect(JSON.stringify(where)).not.toContain('cart-total-omits-shipping')

    // **And not the world's name** (D-079): the name is a capability, and it
    // reaches the run — and nothing else. The database is the one place it
    // would outlive the process that minted it, so it never gets there.
    expect(JSON.stringify(where)).not.toContain(WORLD_ID)
  })

  it('refuses an approval that names nobody', async () => {
    const door = doorFor()
    const prepared = await door.runs.prepare(scopeOf('ada'), 'shop')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const outcome = await door.runs.confirm(prepared.prepared.id, '   ', scopeOf('ada'))

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_NAME')
    expect(door.executed).toHaveLength(0)
  })

  it('refuses a plan that came from the mission’s door', async () => {
    const door = doorFor()
    storePendingPlan({
      id: 'plan-mission',
      ownerId: 'ada',
      missionId: 'm1-price-check',
      plan: { missionId: 'm1-price-check', target: BASE_TARGET, steps: [], checks: [] },
      plannerMode: 'scripted',
      digest: 'a-digest',
      preparedAt: NOW,
      source: 'mission',
    })

    const outcome = await door.runs.confirm('plan-mission', 'Ada', scopeOf('ada'))

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_PLAN')
    expect(door.executed).toHaveLength(0)
  })

  it('refuses a plan that belongs to somebody else', async () => {
    const door = doorFor()
    const prepared = await door.runs.prepare(scopeOf('ada'), 'shop')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const outcome = await door.runs.confirm(prepared.prepared.id, 'Grace', scopeOf('grace'))

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_PLAN')
    expect(door.executed).toHaveLength(0)
  })

  it('refuses when the shop the level was armed in is no longer held', async () => {
    const door = doorFor()
    const prepared = await door.runs.prepare(scopeOf('ada'), 'shop')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    // The world's name has a life of its own, and when it goes the plan
    // cannot be run: the run would walk a shop with no boss in it.
    clearWorlds()

    const outcome = await door.runs.confirm(prepared.prepared.id, 'Ada', scopeOf('ada'))

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_WORLD')
    expect(door.executed).toHaveLength(0)
  })

  it('refuses when this arena has no runner', async () => {
    const runs = new LevelRuns({
      target: BASE_TARGET,
      author: authorWritingALevel(),
      now: () => NOW,
      seed: () => SEED,
      world: () => WORLD_ID,
      budget: BUDGET,
      arm: async () => ({ ok: true }),
      open: async () => ({ ok: true }),
    })

    const prepared = await runs.prepare(scopeOf('ada'), 'shop')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const outcome = await runs.confirm(prepared.prepared.id, 'Ada', scopeOf('ada'))

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_RUNNER')
  })

  it('lets two levels be played at the same time — each stands in a shop of its own', async () => {
    //
    // **The level's door has no "another run is in flight" guard, and this is
    // why that is safe.**
    //
    // The mission's door has one (D-061) because a **follow-up** run stands in
    // the **same world** as the run it follows: the Chaos Tester continues in
    // the Explorer's shop, and two runs in one world at once would read each
    // other's writes.
    //
    // A level shares nothing. Every preparation makes a **fresh** world, arms
    // **that** world, and hands it to the run that plays it — so two levels are
    // two shops, and the arming door writes to the world it was told to write
    // to. A guard here could never fire, and a check that cannot fail is not a
    // check (rule 9).
    //
    // What stops a level being played twice is the **plan**: it is spent when
    // the run starts.
    //
    let release: (() => void) | undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let seeds = 0
    let worlds = 0
    let runs = 0
    const door = doorFor({
      seed: () => `seed-000${(seeds += 1)}`,
      world: () => ((worlds += 1) === 1 ? WORLD_ID : OTHER_WORLD_ID),
      runId: () => `run-level-${(runs += 1)}`,
      execute: async (input) => {
        // The **first** run waits; the second one starts while it waits.
        if (input.runId === 'run-level-1') await gate
        return aRun(input.runId, input.plan.missionId, input.plannerMode)
      },
    })

    const first = await door.runs.prepare(scopeOf('ada'), 'shop')
    const second = await door.runs.prepare(scopeOf('ada'), 'shop')
    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
    if (!first.ok || !second.ok) return

    // Two levels, and they are not the same level.
    expect(first.levelId).not.toBe(second.levelId)

    const firstRun = door.runs.confirm(first.prepared.id, 'Ada', scopeOf('ada'))
    // The first run has claimed its screen.
    await Promise.resolve()

    const secondRun = await door.runs.confirm(second.prepared.id, 'Ada', scopeOf('ada'))
    expect(secondRun.ok).toBe(true)

    release?.()
    expect((await firstRun).ok).toBe(true)

    // And each run stood in **its own** shop.
    expect(door.executed).toHaveLength(2)
    const stood = door.executed.map((input) => input.shop?.worldId).sort()
    expect(stood).toEqual([WORLD_ID, OTHER_WORLD_ID].sort())
  })

  it('writes the run’s row before the live entry is released', async () => {
    let liveDuringPersist: boolean | undefined
    const screen = levelScope('ada', `level:${SEED}`)
    const door = doorFor({
      persist: () => {
        liveDuringPersist = runInFlight(screen) !== undefined
        return { saved: true }
      },
    })

    const prepared = await door.runs.prepare(scopeOf('ada'), 'shop')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const outcome = await door.runs.confirm(prepared.prepared.id, 'Ada', scopeOf('ada'))
    expect(outcome.ok).toBe(true)

    const liveAfterRun = runInFlight(screen) !== undefined

    expect(liveDuringPersist).toBe(true)
    expect(liveAfterRun).toBe(false)
  })

  it('spends the plan when the run starts, and leaves it on the table when it refuses', async () => {
    const door = doorFor()
    const prepared = await door.runs.prepare(scopeOf('ada'), 'shop')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    // A refusal leaves the plan where it was: the person may fix the problem
    // and try again.
    const refused = await door.runs.confirm(prepared.prepared.id, '', scopeOf('ada'))
    expect(refused.ok).toBe(false)
    expect(pendingOf(prepared.prepared.id, scopeOf('ada'))).toBeDefined()

    // A run spends it: a level is played once, in a world of its own.
    const outcome = await door.runs.confirm(prepared.prepared.id, 'Ada', scopeOf('ada'))
    expect(outcome.ok).toBe(true)
    expect(pendingOf(prepared.prepared.id, scopeOf('ada'))).toBeUndefined()
  })

  it('records nothing for the suggestions — a level’s run is not a mission’s', async () => {
    const door = doorFor()
    const prepared = await door.runs.prepare(scopeOf('ada'), 'shop')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const outcome = await door.runs.confirm(prepared.prepared.id, 'Ada', scopeOf('ada'))
    expect(outcome.ok).toBe(true)

    // The mission's door records its run so the Explorer and the Chaos Tester
    // may follow it. The level's door offers no suggestions in M9-T10, so it
    // records nothing — and a record that was not made cannot be found.
    expect(findRunRecord('run-level-1', NOW, scopeOf('ada'))).toBeUndefined()
  })
})

describe('the level’s account', () => {
  it('is derived from the seed and not from the world’s name', () => {
    const account = levelAccount('seed-0001')

    // The shop's own rules: an address that looks like an address, and a
    // password long enough for the shop to accept.
    expect(account.email).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)
    expect(account.password.length).toBeGreaterThanOrEqual(8)

    // **The world's name is a capability** (D-079), and a capability is not
    // an email address.
    expect(account.email).not.toContain(WORLD_ID)
    expect(account.password).not.toContain(WORLD_ID)
  })
})
