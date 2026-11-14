import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { AddressInfo } from 'node:net'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import { server as demoServer, reset } from '../../demo/server.mjs'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import { confirmPlan, type TestPlan } from '@/domain/plans/plan'
import { RunBrowser } from '@/runner/browser/run-context'
import { EvidenceStore } from '@/runner/evidence/evidence-store'
import { fingerprint } from '@/runner/evidence/digest'
import { RunOrchestrator } from '@/runner/orchestrator/run-orchestrator'
import { levelAccount } from '@/runner/orchestrator/level-runs'
import { offeredFamilies, type FaultFamily } from '@/domain/rogue/fault-grammar'
import type { Scenario } from '@/domain/rogue/scenario'
import { parseLevel, type Level } from '@/domain/rogue/level'
import { appOf } from '@/domain/rogue/level-app'
import { levelPlan } from '@/domain/rogue/level/plan'
import { levelScenario } from '@/domain/rogue/level/scenario'

import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * **Every boss the shop can offer, found** (M9-T10).
 *
 * ## What this file proves
 *
 * The level's door draws a level from a **random** seed, so the boss it hides
 * is one of the catalogue's, chosen at random. That is the point of a
 * roguelike — and it is also a problem for a test: if the e2e that plays a
 * level can draw a boss nobody can find, then that e2e fails **once every
 * eleven times**, for a reason that has nothing to do with the door.
 *
 * So the claim is made here, in full, over the whole catalogue:
 *
 * > **On → the check fails. Off → it passes.**
 *
 * for **every offered shop family** and **every one of its variants**, through
 * the level's own walk, the level's own plan, the **real** store, a **real**
 * browser and the **real** verifier. On the other side of the coin is the
 * other half: with the fault switched off, the same plan finds nothing —
 * so the check that finds the fault is not a check that always finds it.
 *
 * ## Why this is a check and not a probe
 *
 * A probe that *sees the symptom* proves the shop is broken. A **check** that
 * fails proves the shop is broken **in the way the arena reports** — the same
 * verdict the verifier hands a run, and the same one the player will read on
 * the level's door.
 *
 * ## Why the real store and the real browser
 *
 * Because the thing being proved is a **chain**: the walk's step, the shop's
 * answer, the verifier's reading of that answer, and the classification the
 * report will carry. A unit test that handed the verifier a made-up outcome
 * would prove the verifier and nothing else — and the chain is where the
 * level's families live or die.
 *
 * ## What it does not claim
 *
 * It does not claim that **every** fault in the demo's registry is found — the
 * catalogue's families are the ones the game can draw, and the registry holds
 * more (the seeded defects of the shop of today). It claims that every boss
 * **the game can hand a player** is findable by the plan the door builds.
 */

let demoPort = 0
let browser: Browser
let runBrowser: RunBrowser

/** The shop, as a run is allowed to see it. */
function demoTarget(): TargetDeclaration {
  return {
    origin: `http://127.0.0.1:${demoPort}`,
    addresses: ['127.0.0.1'],
    paths: DEMO_PATH_POLICY,
  }
}

beforeAll(async () => {
  await new Promise<void>((resolve) => demoServer.listen(0, '127.0.0.1', resolve))
  demoPort = (demoServer.address() as AddressInfo).port

  browser = await chromium.launch()
  runBrowser = new RunBrowser(browser)
}, 60_000)

afterAll(async () => {
  await runBrowser?.closeAll()
  await browser?.close()
  await new Promise<void>((resolve, reject) =>
    demoServer.close((err) => (err ? reject(err) : resolve())),
  )
})

/**
 * The level for one family and one variant, built the way the grammar's own
 * draw builds it — the family's guarantee as the objective, the variant's
 * route as the level's pages, and the app's own content drawn from the seed.
 */
function levelFor(family: FaultFamily, variantId: string, seed: string): Level {
  const variant = family.variants.find((candidate) => candidate.id === variantId)
  if (variant === undefined) {
    throw new Error(`the family "${family.id}" has no variant called "${variantId}"`)
  }

  const drawn = appOf(family.app).drawContent({ seed, shape: variant.shape })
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

/**
 * The scenario the shop is armed with — the level's own, with the boss
 * switched on or off.
 *
 * **The fault is the only thing that changes.** The catalogue, the rules and
 * the prices are the level's, so the "off" run walks the same shop the "on"
 * run walked, and the only difference is the boss.
 */
function scenarioFor(level: Level, armed: boolean): Scenario {
  const derived = levelScenario(level)
  if (!derived.ok) throw new Error(derived.reason)

  // **The scenario is the app's own** ✅ — the shop's for a level of the shop
  // ✅ and the board's for a level of the board ✅ (M9-T22) — and the level
  // module has already parsed it with that app's own schema ✅.
  return armed ? derived.scenario : { ...derived.scenario, armedFaults: [] }
}

/** Arm a shop, in a world of its own, the way the arena's door arms it. */
async function armShop(scenario: Scenario): Promise<string> {
  const origin = `http://127.0.0.1:${demoPort}`
  const worldId = randomUUID()

  // **The world first.** The shop's arming door refuses a world it has never
  // seen, so the door opens it before it arms it.
  const opened = await fetch(origin, { headers: { cookie: `world=${worldId}` } })
  if (!opened.ok) {
    throw new Error(`the shop did not open a world: ${opened.status}`)
  }

  const armed = await fetch(`${origin}/__test__/scenario`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-demo-reset': '1' },
    body: JSON.stringify({ scenario, worldId }),
  })
  if (!armed.ok) {
    throw new Error(`the shop refused the scenario: ${armed.status} ${await armed.text()}`)
  }

  return worldId
}

/** What one run found. */
type Found = {
  verdict: string
  strength: string
  classification: string | undefined
  reason: string
}

/**
 * Play a plan in a shop, and say what the verifier found.
 *
 * The **real** orchestrator, the **real** store and a **real** browser: the
 * run stands in the world the shop was armed in, and the outcomes the
 * verifier judges are the ones the runner recorded.
 */
async function play(plan: TestPlan, worldId: string, runId: string): Promise<Found> {
  const root = await mkdtemp(path.join(tmpdir(), 'bot-boss-level-family-'))
  try {
    const evidence = await EvidenceStore.open({ root })
    const orchestrator = new RunOrchestrator({
      browser: runBrowser,
      evidence,
      budget: { maxActions: 30, maxDurationMs: 120_000 },
    })

    const run = await orchestrator.run({
      runId,
      request: {
        plan,
        confirmation: confirmPlan(plan, 'the measurement', Date.now(), fingerprint).confirmation,
      },
      plannerMode: 'scripted',
      shop: { worldId },
    })

    const check = run.verification?.checks?.[0]
    if (check === undefined) {
      throw new Error(`the run verified nothing: ${run.stop.reason}`)
    }

    return {
      verdict: check.verdict.verdict,
      strength: check.strength,
      classification: run.verification?.classification,
      reason: check.verdict.reason,
    }
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}

/** The shop's own families — the ones the game can draw a level of. */
const SHOP_FAMILIES = offeredFamilies().filter((family) => family.app === 'shop')

/**
 * The **board's** own families (M9-T22).
 *
 * The board is the second app that can be played ✅ — the door arms the app the
 * level is a level of ✅ — so its bosses are proved here in the same way ✅:
 * on → the check fails ✅, off → it passes ✅.
 */
const BOARD_FAMILIES = offeredFamilies().filter((family) => family.app === 'task-board')
const BOOKING_FAMILIES = offeredFamilies().filter((family) => family.app === 'booking')
const HELPDESK_FAMILIES = offeredFamilies().filter((family) => family.app === 'helpdesk')
const LEDGER_FAMILIES = offeredFamilies().filter((family) => family.app === 'ledger')

describe('every boss the shop can offer is found', () => {
  it('has families to play', () => {
    // The catalogue is not empty, and the shop is not empty of families — a
    // test that walked nothing would prove nothing.
    expect(SHOP_FAMILIES.length).toBeGreaterThan(0)
    for (const family of SHOP_FAMILIES) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
    }
  })

  for (const family of SHOP_FAMILIES) {
    for (const variant of family.variants) {
      it(`${family.id}/${variant.id}: the check fails with the fault on, and passes with it off`, async () => {
        const seed = `lv-${family.id.slice(0, 14)}-${variant.id.slice(0, 14)}`
        const level = levelFor(family, variant.id, seed)

        // --- the fault on --------------------------------------------------
        reset()
        const onWorld = await armShop(scenarioFor(level, true))
        const built = levelPlan(level, demoTarget(), {
          scenario: scenarioFor(level, true),
          account: levelAccount(seed),
          budget: { maxActions: 30, maxDurationMs: 120_000 },
        })
        expect(built.ok, built.ok ? '' : built.reason).toBe(true)
        if (!built.ok) return

        const on = await play(built.plan, onWorld, `level-on-${family.id}-${variant.id}`)
        expect(
          on.verdict,
          `${family.id}/${variant.id}: the fault is armed but the check passes — the check cannot fail (${on.reason})`,
        ).toBe('fail')

        // **The strength is a property of the kind** (D-041), so the
        // classification follows it: a rule is the target contradicting
        // itself, and a value is the target disagreeing with something the
        // plan wrote down.
        expect(on.strength, `${family.id}/${variant.id}: the check has no strength`).toMatch(
          /^(rule|value)$/,
        )
        expect(
          on.classification,
          `${family.id}/${variant.id}: a ${on.strength} failure was classified wrongly`,
        ).toBe(on.strength === 'rule' ? 'confirmed_failure' : 'suspected_defect')

        // --- the fault off -------------------------------------------------
        reset()
        const offWorld = await armShop(scenarioFor(level, false))
        const off = await play(built.plan, offWorld, `level-off-${family.id}-${variant.id}`)
        expect(
          off.verdict,
          `${family.id}/${variant.id}: the fault is off but the check still fails — the shop is wrong (${off.reason})`,
        ).toBe('pass')
      }, 120_000)
    }
  }
})


describe('every boss the desk can offer is found', () => {
  it('has families to play', () => {
    expect(BOOKING_FAMILIES.length).toBeGreaterThan(0)
    for (const family of BOOKING_FAMILIES) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
    }
  })

  for (const family of BOOKING_FAMILIES) {
    for (const variant of family.variants) {
      it(`${family.id}/${variant.id}: the check fails with the fault on, and passes with it off`, async () => {
        const seed = `lv-${family.id.slice(0, 14)}-${variant.id.slice(0, 14)}`
        const level = levelFor(family, variant.id, seed)

        // --- the fault on --------------------------------------------------
        reset()
        const onWorld = await armShop(scenarioFor(level, true))
        const built = levelPlan(level, demoTarget(), {
          scenario: scenarioFor(level, true),
          account: levelAccount(seed),
          budget: { maxActions: 30, maxDurationMs: 120_000 },
        })
        expect(built.ok, built.ok ? '' : built.reason).toBe(true)
        if (!built.ok) return

        const on = await play(built.plan, onWorld, `desk-on-${family.id}-${variant.id}`)
        expect(
          on.verdict,
          `${family.id}/${variant.id}: the fault is armed but the check passes — the check cannot fail (${on.reason})`,
        ).toBe('fail')

        expect(on.strength, `${family.id}/${variant.id}: the check has no strength`).toMatch(
          /^(rule|value)$/,
        )
        expect(
          on.classification,
          `${family.id}/${variant.id}: a ${on.strength} failure was classified wrongly`,
        ).toBe(on.strength === 'rule' ? 'confirmed_failure' : 'suspected_defect')

        // --- the fault off -------------------------------------------------
        reset()
        const offWorld = await armShop(scenarioFor(level, false))
        const off = await play(built.plan, offWorld, `desk-off-${family.id}-${variant.id}`)
        expect(
          off.verdict,
          `${family.id}/${variant.id}: the fault is off but the check still fails — the desk is wrong (${off.reason})`,
        ).toBe('pass')
      }, 120_000)
    }
  }
})

describe('every boss the helpdesk can offer is found', () => {
  it('has families to play', () => {
    expect(HELPDESK_FAMILIES.length).toBeGreaterThan(0)
    for (const family of HELPDESK_FAMILIES) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
    }
  })

  for (const family of HELPDESK_FAMILIES) {
    for (const variant of family.variants) {
      it(`${family.id}/${variant.id}: the check fails with the fault on, and passes with it off`, async () => {
        const seed = `lv-${family.id.slice(0, 14)}-${variant.id.slice(0, 14)}`
        const level = levelFor(family, variant.id, seed)

        // --- the fault on --------------------------------------------------
        reset()
        const onWorld = await armShop(scenarioFor(level, true))
        const built = levelPlan(level, demoTarget(), {
          scenario: scenarioFor(level, true),
          account: levelAccount(seed),
          budget: { maxActions: 30, maxDurationMs: 120_000 },
        })
        expect(built.ok, built.ok ? '' : built.reason).toBe(true)
        if (!built.ok) return

        const on = await play(built.plan, onWorld, `helpdesk-on-${family.id}-${variant.id}`)
        expect(
          on.verdict,
          `${family.id}/${variant.id}: the fault is armed but the check passes — the check cannot fail (${on.reason})`,
        ).toBe('fail')

        expect(on.strength, `${family.id}/${variant.id}: the check has no strength`).toMatch(
          /^(rule|value)$/,
        )
        expect(
          on.classification,
          `${family.id}/${variant.id}: a ${on.strength} failure was classified wrongly`,
        ).toBe(on.strength === 'rule' ? 'confirmed_failure' : 'suspected_defect')

        // --- the fault off -------------------------------------------------
        reset()
        const offWorld = await armShop(scenarioFor(level, false))
        const off = await play(built.plan, offWorld, `helpdesk-off-${family.id}-${variant.id}`)
        expect(
          off.verdict,
          `${family.id}/${variant.id}: the fault is off but the check still fails — the helpdesk is wrong (${off.reason})`,
        ).toBe('pass')
      }, 120_000)
    }
  }
})

describe('every boss the program can offer is found', () => {
  it('has families to play', () => {
    expect(LEDGER_FAMILIES.length).toBeGreaterThan(0)
    for (const family of LEDGER_FAMILIES) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
    }
  })

  for (const family of LEDGER_FAMILIES) {
    for (const variant of family.variants) {
      it(`${family.id}/${variant.id}: the check fails with the fault on, and passes with it off`, async () => {
        const seed = `lv-${family.id.slice(0, 14)}-${variant.id.slice(0, 14)}`
        const level = levelFor(family, variant.id, seed)

        // --- the fault on --------------------------------------------------
        reset()
        const onWorld = await armShop(scenarioFor(level, true))
        const built = levelPlan(level, demoTarget(), {
          scenario: scenarioFor(level, true),
          account: levelAccount(seed),
          budget: { maxActions: 30, maxDurationMs: 120_000 },
        })
        expect(built.ok, built.ok ? '' : built.reason).toBe(true)
        if (!built.ok) return

        const on = await play(built.plan, onWorld, `ledger-on-${family.id}-${variant.id}`)
        expect(
          on.verdict,
          `${family.id}/${variant.id}: the fault is armed but the check passes — the check cannot fail (${on.reason})`,
        ).toBe('fail')

        expect(on.strength, `${family.id}/${variant.id}: the check has no strength`).toMatch(
          /^(rule|value)$/,
        )
        expect(
          on.classification,
          `${family.id}/${variant.id}: a ${on.strength} failure was classified wrongly`,
        ).toBe(on.strength === 'rule' ? 'confirmed_failure' : 'suspected_defect')

        // --- the fault off -------------------------------------------------
        reset()
        const offWorld = await armShop(scenarioFor(level, false))
        const off = await play(built.plan, offWorld, `ledger-off-${family.id}-${variant.id}`)
        expect(
          off.verdict,
          `${family.id}/${variant.id}: the fault is off but the check still fails — the program is wrong (${off.reason})`,
        ).toBe('pass')
      }, 120_000)
    }
  }
})

describe('every boss the board can offer is found', () => {
  it('has families to play', () => {
    expect(BOARD_FAMILIES.length).toBeGreaterThan(0)
    for (const family of BOARD_FAMILIES) {
      expect(family.variants.length, `${family.id} has no variant`).toBeGreaterThan(0)
    }
  })

  for (const family of BOARD_FAMILIES) {
    for (const variant of family.variants) {
      it(`${family.id}/${variant.id}: the check fails with the fault on, and passes with it off`, async () => {
        const seed = `lv-${family.id.slice(0, 14)}-${variant.id.slice(0, 14)}`
        const level = levelFor(family, variant.id, seed)

        // --- the fault on --------------------------------------------------
        reset()
        const onWorld = await armShop(scenarioFor(level, true))
        const built = levelPlan(level, demoTarget(), {
          scenario: scenarioFor(level, true),
          account: levelAccount(seed),
          budget: { maxActions: 30, maxDurationMs: 120_000 },
        })
        expect(built.ok, built.ok ? '' : built.reason).toBe(true)
        if (!built.ok) return

        const on = await play(built.plan, onWorld, `board-on-${family.id}-${variant.id}`)
        expect(
          on.verdict,
          `${family.id}/${variant.id}: the fault is armed but the check passes — the check cannot fail (${on.reason})`,
        ).toBe('fail')

        expect(on.strength, `${family.id}/${variant.id}: the check has no strength`).toMatch(
          /^(rule|value)$/,
        )
        expect(
          on.classification,
          `${family.id}/${variant.id}: a ${on.strength} failure was classified wrongly`,
        ).toBe(on.strength === 'rule' ? 'confirmed_failure' : 'suspected_defect')

        // --- the fault off -------------------------------------------------
        reset()
        const offWorld = await armShop(scenarioFor(level, false))
        const off = await play(built.plan, offWorld, `board-off-${family.id}-${variant.id}`)
        expect(
          off.verdict,
          `${family.id}/${variant.id}: the fault is off but the check still fails — the board is wrong (${off.reason})`,
        ).toBe('pass')
      }, 120_000)
    }
  }
})
