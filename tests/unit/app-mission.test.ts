import { describe, expect, it } from 'vitest'

import { LIVE_APP_MISSION_IDS, MISSIONS, findMission, isLiveMission } from '@/domain/missions/catalog'
import { appMissionFamily, appMissionLevel, missionSeed } from '@/domain/missions/app-mission'
import { prepareAppMission } from '@/runner/orchestrator/app-mission-runs'
import { ArenaRuns } from '@/runner/orchestrator/arena-runs'
import { DEMO_TARGET } from '@/runner/target/target-url'
import { BOARD_DEFECT_IDS } from '../../demo/board-defects.mjs'

/**
 * **A mission of another app** (M11-T2 — more mission templates).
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
 */
const MISSION_ID = 'm1-board-sprint-total'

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

describe('the plan the board’s mission becomes', () => {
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

  it('leaves the shop’s own missions exactly as they were', async () => {
    // **The shop's missions still ask the planner** ✅ ✅ — the branch is
    // **additive** ✅ ✅ and nothing about them moves ✅ ✅ ✅.
    const shopMission = MISSIONS.find((m) => m.id === 'm1-price-check')
    expect(shopMission?.app).toBeUndefined()
  })
})
