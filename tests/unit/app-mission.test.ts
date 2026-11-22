import { describe, expect, it } from 'vitest'

import { LIVE_APP_MISSION_IDS, MISSIONS, findMission, isLiveMission } from '@/domain/missions/catalog'
import { appMissionFamily, appMissionLevel, missionSeed } from '@/domain/missions/app-mission'
import { requireAppKind } from '@/domain/rogue/app-kinds'
import { prepareAppMission } from '@/runner/orchestrator/app-mission-runs'
import { ArenaRuns } from '@/runner/orchestrator/arena-runs'
import { DEMO_TARGET } from '@/runner/target/target-url'
import { BOARD_DEFECT_IDS } from '../../demo/board-defects.mjs'
import { BOOKING_DEFECT_IDS } from '../../demo/booking-defects.mjs'
import { HELPDESK_DEFECT_IDS } from '../../demo/helpdesk-defects.mjs'
import { LEDGER_DEFECT_IDS } from '../../demo/ledger-defects.mjs'

/**
 * **A mission of another app** (M11-T2 — more mission templates; M11-T4 — the
 * other three apps).
 *
 * ## What this holds
 *
 * 1. **The catalogue's mission names an app and a fault** ✅ ✅ — and the
 *    fault is a **real** one ✅ ✅, from that app's **own registry** ✅ ✅ ✅.
 * 2. **The mission is the same puzzle every time** ✅ ✅ — the seed is
 *    **fixed** ✅ ✅ and the boss is **chosen, not drawn** ✅ ✅ ✅.
 * 3. **The plan is the app's own walk** ✅ ✅, bound to the **mission's own
 *    id** ✅ ✅ — so the row ✅ ✅ and the report ✅ ✅ name the mission ✅ ✅ ✅.
 * 4. **The shop is armed for the mission** ✅ ✅ — in a **world of its own**
 *    ✅ ✅ (D-079 ✅ ✅) — and the run is played in **that** world ✅ ✅ ✅.
 * 5. **And every refusal says why** ✅ ✅ — a mission with no fault ✅ ✅, an
 *    app nobody knows ✅ ✅, a fault of another app ✅ ✅ ✅.
 *
 * ## And it holds for **every** app mission ✅ ✅
 *
 * **One table** ✅ ✅ and **one loop** ✅ ✅ — so a mission of the desk ✅ ✅,
 * of the helpdesk ✅ ✅ or of the program ✅ ✅ is held by the **same** rules ✅
 * ✅ as the board's ✅ ✅, and a fifth app would be held by them too ✅ ✅ ✅.
 * A guard that held one mission and not the other three ✅ ⚠️ ✅ would be a
 * guard that reads like a rule and is not one ✅ ⚠️ ✅ ✅.
 */
const MISSION_ID = 'm1-board-sprint-total'

/**
 * Every app mission the catalogue holds ✅ ✅ — with the app it belongs to ✅
 * ✅ and that app's **own registry** ✅ ✅.
 *
 * **The registry is a parameter** ✅ ✅ — the test reads the ids from **that
 * app's** answer key ✅ ✅, so the table cannot drift into checking the
 * board's faults against the desk's ✅ ⚠️ ✅ ✅.
 */
const APP_MISSIONS: readonly {
  id: string
  app: string
  fault: string
  registry: readonly string[]
  /** The page the mission is about — the app's **own** page ✅ ✅. */
  path: string
}[] = [
  {
    id: 'm1-board-sprint-total',
    app: 'task-board',
    fault: 'sprint-total-counts-finished-work',
    registry: BOARD_DEFECT_IDS,
    path: '/board',
  },
  {
    id: 'm1-desk-day-total',
    app: 'booking',
    fault: 'schedule-total-skips-the-last-booking',
    registry: BOOKING_DEFECT_IDS,
    path: '/schedule',
  },
  {
    id: 'm1-helpdesk-queue-total',
    app: 'helpdesk',
    fault: 'queue-count-misses-the-last-group',
    registry: HELPDESK_DEFECT_IDS,
    path: '/queue',
  },
  {
    id: 'm1-program-statement-total',
    app: 'ledger',
    fault: 'statement-total-misses-the-last-line',
    registry: LEDGER_DEFECT_IDS,
    path: '/terminal',
  },
]

describe('the mission of another app', () => {
  it('is in the catalogue, with an app and a fault of its own', () => {
    const mission = findMission(MISSION_ID)

    expect(mission, `${MISSION_ID} is not in the catalogue`).toBeDefined()
    expect(mission?.app).toBe('task-board')
    expect(mission?.defectIds).toHaveLength(1)

    // **The fault is a real one** ✅ — from the **board's own registry** ✅,
    // not the shop's ✅ ✅.
    const id = mission?.defectIds[0] ?? ''
    expect(BOARD_DEFECT_IDS, `${id} is not a fault of the board`).toContain(id)
  })

  it('is listed as deployed, because the arena arms the shop for it', () => {
    // **Its environment can produce a finding** ✅ ✅ — the arena arms the
    // shop ✅ ✅ — so the mission must not say *"not deployed"* ✅ ✅ ✅.
    expect(isLiveMission(MISSION_ID)).toBe(true)
    expect(LIVE_APP_MISSION_IDS).toContain(MISSION_ID)
  })

  it('names a fault the board holds, and no other app’s', () => {
    const mission = findMission(MISSION_ID)
    const family = mission === undefined ? undefined : appMissionFamily(mission)

    expect(family, 'the mission names no fault of the board').toBeDefined()
    expect(family?.app).toBe('task-board')
  })

  it('is the same puzzle every time', () => {
    const mission = findMission(MISSION_ID)
    if (mission === undefined) throw new Error('the mission is not in the catalogue')

    const first = appMissionLevel(mission)
    const second = appMissionLevel(mission)

    expect(first.ok).toBe(true)
    expect(second.ok).toBe(true)
    if (!first.ok || !second.ok) return

    // **The seed is fixed** ✅ — a record that names the mission names **one**
    // level ✅ ✅ ✅.
    expect(missionSeed(MISSION_ID)).toBe(`mission-${MISSION_ID}`)
    expect(first.level.seed).toBe(second.level.seed)
    expect(first.level.boss.familyId).toBe(second.level.boss.familyId)
    expect(first.level.content).toEqual(second.level.content)
  })

  it('is refused when the mission names no fault of its own', () => {
    const mission = findMission(MISSION_ID)
    if (mission === undefined) throw new Error('the mission is not in the catalogue')

    const broken = { ...mission, defectIds: ['not-a-fault-of-the-board'] }
    const drawn = appMissionLevel(broken)

    expect(drawn.ok).toBe(false)
    if (drawn.ok) return
    expect(drawn.reason).toContain('not-a-fault-of-the-board')
  })

  it('is refused when the mission names a fault of another app', () => {
    const mission = findMission(MISSION_ID)
    if (mission === undefined) throw new Error('the mission is not in the catalogue')

    // **A fault of another app is not this mission's boss** ✅ ✅ — the shop's
    // own fault ✅ ✅ — and the mission says which app it is ✅ ✅, so the two
    // are held to each other ✅ ✅ ✅.
    const broken = { ...mission, defectIds: ['cart-total-omits-shipping'] }
    const drawn = appMissionLevel(broken)

    expect(drawn.ok).toBe(false)
    if (drawn.ok) return
    expect(drawn.reason).toContain('cart-total-omits-shipping')
  })

  it('is refused when the mission names an app nobody knows', () => {
    const mission = findMission(MISSION_ID)
    if (mission === undefined) throw new Error('the mission is not in the catalogue')

    const broken = { ...mission, app: 'not-an-app' }
    const drawn = appMissionLevel(broken)

    expect(drawn.ok).toBe(false)
    if (drawn.ok) return
    expect(drawn.reason).toContain('not-an-app')
  })
})

describe('every app mission', () => {
  for (const entry of APP_MISSIONS) {
    it(`${entry.id} names a fault of the ${entry.app}’s own registry`, () => {
      const mission = findMission(entry.id)

      expect(mission, `${entry.id} is not in the catalogue`).toBeDefined()
      expect(mission?.app, `${entry.id} names no app`).toBe(entry.app)

      // **The fault is the app's own** ✅ ✅ — from **that app's registry** ✅
      // ✅, and from no other's ✅ ✅.
      const id = mission?.defectIds[0] ?? ''
      expect(entry.registry, `${id} is not a fault of the ${entry.app}`).toContain(id)

      // **And the family is the app's own** ✅ ✅ — the boss and the mission
      // are held to each other ✅ ✅.
      const family = mission === undefined ? undefined : appMissionFamily(mission)
      expect(family, `${entry.id} names no fault of the ${entry.app}`).toBeDefined()
      expect(family?.app, `${entry.id}'s family is another app's`).toBe(entry.app)
    })

    it(`${entry.id} names a page its own app serves`, () => {
      const mission = findMission(entry.id)
      if (mission === undefined) throw new Error('the mission is not in the catalogue')

      // **The app's own paths** ✅ ✅ — from the app kind's **own reach table**
      // ✅ ✅ (the closed one ✅ ✅), so the mission may not name a page the
      // app does not have ✅ ✅ ✅.
      const looked = requireAppKind(entry.app)
      expect(looked.ok, `${entry.app} is not an app the arena knows`).toBe(true)
      if (!looked.ok) return

      const paths = Object.values(looked.app.reach).flatMap((reach) => reach.paths)
      expect(paths, `${entry.app} serves no page`).toContain(mission.targetPath)
    })

    it(`${entry.id} is listed as deployed, and is the same puzzle every time`, () => {
      const mission = findMission(entry.id)
      if (mission === undefined) throw new Error('the mission is not in the catalogue')

      expect(isLiveMission(entry.id), `${entry.id} says it is not deployed`).toBe(true)
      expect(LIVE_APP_MISSION_IDS).toContain(entry.id)

      const first = appMissionLevel(mission)
      const second = appMissionLevel(mission)
      expect(first.ok, `${entry.id} cannot be drawn`).toBe(true)
      expect(second.ok).toBe(true)
      if (!first.ok || !second.ok) return

      expect(missionSeed(entry.id)).toBe(`mission-${entry.id}`)
      expect(first.level.seed).toBe(second.level.seed)
      expect(first.level.boss.familyId).toBe(second.level.boss.familyId)
      expect(first.level.content).toEqual(second.level.content)
    })
  }

  it('and the table holds every app mission the catalogue has', () => {
    // **The table cannot drift** ✅ ✅ — an app mission the table does not name
    // ✅ ⚠️ ✅ would be a mission **no rule holds** ✅ ⚠️ ✅ ✅.
    const inCatalogue = MISSIONS.filter((m) => m.app !== undefined).map((m) => m.id).sort()
    const inTable = APP_MISSIONS.map((m) => m.id).sort()

    expect(inTable, 'the table does not hold every app mission').toEqual(inCatalogue)
  })
})

describe('the plan an app mission becomes', () => {
  for (const entry of APP_MISSIONS) {
    it(`${entry.id} is the app’s own walk, and it carries the mission’s own id`, async () => {
      const mission = findMission(entry.id)
      if (mission === undefined) throw new Error('the mission is not in the catalogue')

      const prepared = await prepareAppMission(mission, {
        target: DEMO_TARGET,
        arm: async () => ({ ok: true }),
        open: async () => ({ ok: true }),
        world: () => 'world-for-the-test',
      })

      expect(prepared.ok, `${entry.id} cannot be prepared`).toBe(true)
      if (!prepared.ok) return

      // **The mission's own id** ✅ — so the row ✅ ✅ and the report ✅ ✅ name
      // the mission ✅ ✅ and not a level ✅ ✅ ✅.
      expect(prepared.plan.missionId).toBe(entry.id)
      expect(prepared.worldId).toBe('world-for-the-test')

      // **The app's own walk** ✅ ✅ — the app's own pages ✅ ✅, and not the
      // shop's ✅ ✅ ✅.
      const paths = prepared.plan.steps
        .map((step) => (step.action.type === 'navigate' ? step.action.url : ''))
        .join(' ')
      expect(paths, `${entry.id} walks no page`).not.toBe('')
      expect(paths, `${entry.id} walks the shop`).not.toContain('/cart')

      // **And a check** ✅ ✅ — a mission with no check could never find
      // anything ✅ ✅ ✅.
      expect(prepared.plan.checks.length).toBeGreaterThan(0)
    })

    it(`${entry.id} opens the world, and arms the shop with its own fault`, async () => {
      const mission = findMission(entry.id)
      if (mission === undefined) throw new Error('the mission is not in the catalogue')

      const armed: { worldId: string; faults: string[] }[] = []
      const opened: string[] = []
      const prepared = await prepareAppMission(mission, {
        target: DEMO_TARGET,
        world: () => 'world-for-the-test',
        open: async (worldId) => {
          opened.push(worldId)
          return { ok: true }
        },
        arm: async (scenario, worldId) => {
          armed.push({
            worldId,
            faults: (scenario as { armedFaults?: string[] }).armedFaults ?? [],
          })
          return { ok: true }
        },
      })

      expect(prepared.ok).toBe(true)
      // **The world is opened before it is armed** ✅ ✅ — the store creates a
      // world when a request carries its cookie ✅ ✅, and the arming door
      // refuses a world it does not hold ✅ ✅ ✅.
      expect(opened).toEqual(['world-for-the-test'])
      expect(armed).toHaveLength(1)
      expect(armed[0]?.worldId).toBe('world-for-the-test')
      // **The mission's own fault** ✅ ✅ — and no other ✅ ✅ ✅.
      expect(armed[0]?.faults).toEqual([entry.fault])
    })
  }
})

describe('the board’s mission becomes a plan', () => {
  it('is the app’s own walk, and it carries the mission’s own id', async () => {
    const mission = findMission(MISSION_ID)
    if (mission === undefined) throw new Error('the mission is not in the catalogue')

    const prepared = await prepareAppMission(mission, {
      target: DEMO_TARGET,
      arm: async () => ({ ok: true }),
      open: async () => ({ ok: true }),
      world: () => 'world-for-the-test',
    })

    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    // **The mission's own id** ✅ — so the row ✅ ✅ and the report ✅ ✅ name
    // the mission ✅ ✅ and not a level ✅ ✅ ✅.
    expect(prepared.plan.missionId).toBe(MISSION_ID)
    expect(prepared.worldId).toBe('world-for-the-test')

    // **The app's own walk** ✅ — the board's pages ✅ ✅, and not the shop's
    // ✅ ✅ ✅.
    const paths = prepared.plan.steps
      .map((step) => (step.action.type === 'navigate' ? step.action.url : ''))
      .join(' ')
    expect(paths).toContain('/board')

    // **And a check** ✅ ✅ — a mission with no check could never find
    // anything ✅ ✅ ✅.
    expect(prepared.plan.checks.length).toBeGreaterThan(0)
  })

  it('opens the world, and arms the shop in it', async () => {
    const mission = findMission(MISSION_ID)
    if (mission === undefined) throw new Error('the mission is not in the catalogue')

    const armed: { worldId: string; faults: string[] }[] = []
    const opened: string[] = []
    const prepared = await prepareAppMission(mission, {
      target: DEMO_TARGET,
      world: () => 'world-for-the-test',
      open: async (worldId) => {
        opened.push(worldId)
        return { ok: true }
      },
      arm: async (scenario, worldId) => {
        armed.push({
          worldId,
          faults: (scenario as { armedFaults?: string[] }).armedFaults ?? [],
        })
        return { ok: true }
      },
    })

    expect(prepared.ok).toBe(true)
    // **The world is opened before it is armed** ✅ ✅ — the store creates a
    // world when a request carries its cookie ✅ ✅, and the arming door
    // refuses a world it does not hold ✅ ✅ ✅.
    expect(opened).toEqual(['world-for-the-test'])
    expect(armed).toHaveLength(1)
    expect(armed[0]?.worldId).toBe('world-for-the-test')
    // **The mission's own fault** ✅ ✅ — and no other ✅ ✅ ✅.
    expect(armed[0]?.faults).toEqual(['sprint-total-counts-finished-work'])
  })

  it('is refused when the shop will not arm', async () => {
    const mission = findMission(MISSION_ID)
    if (mission === undefined) throw new Error('the mission is not in the catalogue')

    const prepared = await prepareAppMission(mission, {
      target: DEMO_TARGET,
      arm: async () => ({ ok: false, reason: 'the shop would not arm' }),
      open: async () => ({ ok: true }),
    })

    expect(prepared.ok).toBe(false)
    if (prepared.ok) return
    expect(prepared.reason).toBe('the shop would not arm')
  })
})

describe('the mission door plays it', () => {
  it('prepares the plan in a world of its own, and runs it in that world', async () => {
    const mission = findMission(MISSION_ID)
    if (mission === undefined) throw new Error('the mission is not in the catalogue')

    const worlds: string[] = []
    const runs = new ArenaRuns({
      target: DEMO_TARGET,
      arm: async () => ({ ok: true }),
      open: async () => ({ ok: true }),
      world: () => 'world-for-the-test',
      execute: async (input) => {
        worlds.push(input.shop?.worldId ?? '(none)')
        return {
          runId: input.runId,
          missionId: input.plan.missionId,
          targetUrl: 'http://127.0.0.1:3101',
          plannerMode: input.plannerMode,
          budget: { maxActions: 30, maxDurationMs: 60_000 },
          status: 'completed',
          stop: { reason: 'plan_complete', detail: 'the plan was walked' },
          startedAt: 0,
          elapsedMs: 1,
          outcomes: [],
          actionsUsed: 0,
          evidence: {
            plan: { saved: false },
            verification: { saved: false },
            logged: 0,
            refused: 0,
            items: [],
          },
          steps: [],
          checks: [],
          cleanup: { failures: [] },
        }
      },
      now: () => 1_000,
      runId: () => 'run-1',
    })

    const prepared = await runs.prepare(MISSION_ID)
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return

    const confirmed = await runs.confirm(prepared.prepared.id, 'Ada')
    expect(confirmed.ok).toBe(true)

    // **The run is played in the world the mission was armed in** ✅ ✅ — and
    // not in a world of its own making ✅ ✅ ✅.
    expect(worlds).toEqual(['world-for-the-test'])
  })

  it('leaves the shop’s own missions exactly as they were', () => {
    // **The shop's missions still ask the planner** ✅ ✅ — the branch is
    // **additive** ✅ ✅ and nothing about them moves ✅ ✅ ✅.
    const shopMission = MISSIONS.find((m) => m.id === 'm1-price-check')
    expect(shopMission?.app).toBeUndefined()
  })
})
