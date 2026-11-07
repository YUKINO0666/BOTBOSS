import { readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import { BOOKING_APP } from '../../demo/apps.mjs'
import { BOOKING_DEFECT_IDS } from '../../demo/booking-defects.mjs'
import { BOOKING_RULES, BOOKING_SERVICES } from '../../demo/booking.mjs'
import { BOOKING_PAGE_CONTENT } from '../../demo/booking-pages.mjs'
import { server as demoServer, reset } from '../../demo/server.mjs'
import { defaultBookingScenario, validateScenario } from '../../demo/scenario.mjs'
import { BOOKING_ID, BOOKING_SURFACES } from '@/domain/rogue/apps/booking'
import { levelTarget } from '@/domain/rogue/level-allowlist'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { verifyPlan } from '@/domain/verification/verifier'
import { RunBrowser } from '@/runner/browser/run-context'
import { ActionExecutor } from '@/runner/executor/executor'
import { createDemoSession } from './helpers/demo-probes'
import {
  BOOKING_FAMILIES,
  BOOKING_FAULT_CASES,
  type BookingFaultCase,
} from './helpers/booking-faults'

/**
 * The **booking desk** — the demo's third app (M9-T19).
 *
 * The PM's answer — *"แต่ละด่านไม่จำเป็นต้องเป็นเว็ปร้านค้า จะเป็นเว็บ หรือ โปรแกรมอะไรก็ได้"* —
 * says the thing under test is a **parameter** (D-085). The board was the
 * second kind of project the arena knew (M9-T18); the desk is the **third**,
 * and it is here to prove the same thing about a project of a different shape
 * again: a desk that takes appointments has no basket, no points and no
 * sprint, so everything it needs — its pages, its numbers, its words and its
 * faults — has to be its own.
 *
 * ## What this file proves
 *
 * 1. **One world is one app.** A desk's world serves the desk and answers "not
 *    found" for the shop's pages; a shop's world does the opposite. The
 *    dispatch is in the store's router, and this is where it is proved.
 * 2. **The scenario names the app.** The desk's scenario is taken, the shop's
 *    shape under the desk's name is refused, and an app kind that is **named
 *    but not built** is refused — the terminal program is one of the PM's five
 *    kinds, and it is M9-T20's to build (D-085).
 * 3. **Rule 9: on → the check fails, off → it passes.** For every family of the
 *    desk, the **real check** — the real verifier, over the real outcomes of
 *    the real executor, reading the **real pages** of the real store in a real
 *    browser — fails when the fault is armed and passes when it is not.
 * 4. **The desk nobody armed is the desk of today** — its words and its
 *    numbers are held to a checked-in copy.
 *
 * ## Why the check and not a probe
 *
 * A probe that "sees the symptom" proves the desk is broken; a **check** that
 * fails proves the desk is broken **in the way the arena reports**. The second
 * is the thing the milestone asks for, and it is the one a player will meet:
 * the same verdict the verifier would hand a run.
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

/**
 * The desk, as a run is allowed to see it.
 *
 * The desk is a level of another project, so its run is held to **its own**
 * paths (M9-T5): the desk's table, and the desk's own service ids.
 */
function bookingTarget(): TargetDeclaration {
  const target = levelTarget(demoTarget(), {
    app: BOOKING_ID,
    route: [...BOOKING_SURFACES],
    items: BOOKING_SERVICES,
  })
  expect(target.ok, target.ok ? '' : target.reason).toBe(true)
  if (!target.ok) throw new Error(target.reason)
  return target.target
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

beforeEach(() => reset())

afterEach(() => reset())

/** Arm the desk the way the arena does: the door, and the header it needs. */
async function arm(body: Record<string, unknown>): Promise<{ status: number; answer: Record<string, unknown> }> {
  const response = await fetch(`http://127.0.0.1:${demoPort}/__test__/scenario`, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8', 'X-Demo-Reset': '1' },
    body: JSON.stringify(body),
  })
  const answer = (await response.json().catch(() => ({}))) as Record<string, unknown>
  return { status: response.status, answer }
}

/** The desk's scenario, with the faults it is given. */
function bookingScenario(armedFaults: string[]) {
  return { ...defaultBookingScenario(), armedFaults }
}

/** A visitor of a fresh world — the desk's own, or the shop's. */
function visitor() {
  return createDemoSession(() => `http://127.0.0.1:${demoPort}`)
}

/** What the store says about its worlds. */
async function worlds(): Promise<{ id: string; app: string; armedFaults: string[] }[]> {
  const response = await fetch(`http://127.0.0.1:${demoPort}/__test__/worlds`, {
    headers: { 'X-Demo-Reset': '1' },
  })
  const answer = (await response.json()) as { worlds: { id: string; app: string; armedFaults: string[] }[] }
  return answer.worlds
}

describe('one world is one app', () => {
  it('a desk world serves the desk and answers “not found” for the shop', async () => {
    const armed = await arm({ scenario: bookingScenario([]) })
    expect(armed.status, 'the desk was refused').toBe(200)

    const desk = visitor()
    const services = await desk.text('/services')
    expect(services).toContain('Booking Desk')
    expect(services).toContain('Consultation')

    // The shop's own pages are not the desk's pages.
    for (const path of ['/', '/cart', '/product/doi-tang-kolo', '/checkout']) {
      const response = await desk.fetch(path)
      expect(response.status, `${path} is the desk's page`).toBe(404)
    }
  })

  it('a shop world serves the shop and answers “not found” for the desk', async () => {
    const shop = visitor()
    const home = await shop.text('/')
    expect(home).toContain('Doi Tang Kolo')

    for (const path of ['/services', '/schedule', '/slots', '/service/consult']) {
      const response = await shop.fetch(path)
      expect(response.status, `${path} is the shop's page`).toBe(404)
    }
  })

  it('says which app each world is', async () => {
    await arm({ scenario: bookingScenario([]) })
    await visitor().text('/services')

    const found = await worlds()
    expect(found.length).toBeGreaterThan(0)
    for (const world of found) {
      expect(world.app).toBe(BOOKING_APP)
      expect(world.armedFaults).toEqual([])
    }
  })

  it('a service the desk does not have is “not found”, not some other service', async () => {
    await arm({ scenario: bookingScenario([]) })
    const desk = visitor()

    const response = await desk.fetch('/service/no-such-service')
    expect(response.status).toBe(404)

    const known = await desk.fetch('/service/consult')
    expect(known.status).toBe(200)
  })
})

describe('the scenario names the app', () => {
  it('takes the desk’s own scenario', () => {
    const validated = validateScenario(defaultBookingScenario())
    expect(validated.ok, validated.ok ? '' : validated.reason).toBe(true)
    if (!validated.ok) return

    // The scenario names its app — the desk's, and not the shop's.
    const scenario = validated.scenario
    expect('app' in scenario, 'the desk’s scenario names its app').toBe(true)
    if (!('app' in scenario)) return
    expect(scenario.app).toBe(BOOKING_APP)
  })

  it('refuses the shop’s shape under the desk’s name', () => {
    // The desk's scenario is not the shop's with another name: it carries
    // services and a day's limit, not a catalogue and a tax rate.
    const validated = validateScenario({
      app: BOOKING_APP,
      products: [],
      rules: { maxPerDay: 2 },
      armedFaults: [],
    })

    expect(validated.ok).toBe(false)
    if (validated.ok) return
    expect(validated.reason).toContain('booking')
  })

  it('refuses an app kind that is named but not built', () => {
    // The terminal program is one of the PM's five kinds (D-085) and it is not
    // built yet (M9-T20): a name that can lie is worse than no name (rule 8).
    const validated = validateScenario({
      app: 'terminal',
      services: BOOKING_SERVICES,
      rules: BOOKING_RULES,
      armedFaults: [],
    })

    expect(validated.ok).toBe(false)
    if (validated.ok) return
    expect(validated.reason).toContain('terminal')
  })

  it('checks the words against the app the scenario names', async () => {
    // The desk's words are checked against the **desk's** catalogue. The shop's
    // catalogue knows nothing about a desk, so the shop's own words are
    // refused here — and the reason says which app is meant.
    const refused = await arm({
      scenario: bookingScenario([]),
      content: { home: { heading: 'The Guild' } },
    })
    expect(refused.status).toBe(400)

    const accepted = await arm({
      scenario: bookingScenario([]),
      content: { schedule: { heading: 'Level Seven' } },
    })
    expect(accepted.status).toBe(200)
  })
})

describe('rule 9: on → the check fails, off → it passes', () => {
  it('every family of the desk has a check, and the check is the family’s own judge', () => {
    expect(BOOKING_FAMILIES.length).toBe(4)
    for (const family of BOOKING_FAMILIES) {
      const test = BOOKING_FAULT_CASES[family.id]
      expect(test, `${family.id} has no check to see it`).toBeDefined()
      expect(test!.check.kind, `${family.id}'s check is not the kind its judge names`).toBe(
        family.judge.kind,
      )
      expect(BOOKING_DEFECT_IDS, `${family.id} is not a defect in the desk's registry`).toContain(
        family.id,
      )
    }
  })

  for (const family of BOOKING_FAMILIES) {
    it(`${family.id}: the check fails with the fault on, and passes with it off`, async () => {
      const test = BOOKING_FAULT_CASES[family.id]!

      // The fault, armed through the desk's own scenario.
      const armed = await arm({ scenario: bookingScenario([family.id]) })
      expect(armed.status, `${family.id}: the desk refused the scenario`).toBe(200)
      const on = await judge(test)
      expect(
        on.verdict,
        `${family.id}: the fault is armed but the check passes — the check cannot fail (${on.reason})`,
      ).toBe('fail')

      // The same fault, off.
      const off_ = await arm({ scenario: bookingScenario([]) })
      expect(off_.status).toBe(200)
      const off = await judge(test)
      expect(
        off.verdict,
        `${family.id}: the fault is off but the check still fails — the desk is wrong (${off.reason})`,
      ).toBe('pass')
    })
  }

  it('the day’s total is a rule, so its failure is a confirmed one', async () => {
    // `amounts_match` compares the desk's **own** numbers — the lines above the
    // total, and the total — so the desk contradicts *itself* and the failure
    // is worth more than a suspicion. The other three families are values: the
    // desk disagrees with something the plan wrote down, and only a person can
    // say which of the two is wrong.
    const rule = BOOKING_FAULT_CASES['schedule-total-skips-the-last-booking']!
    await arm({ scenario: bookingScenario([rule.fault]) })
    const ruleResult = await judge(rule)
    expect(ruleResult.verdict).toBe('fail')
    expect(ruleResult.classification).toBe('confirmed_failure')

    const value = BOOKING_FAULT_CASES['taken-slot-is-still-offered']!
    await arm({ scenario: bookingScenario([value.fault]) })
    const valueResult = await judge(value)
    expect(valueResult.verdict).toBe('fail')
    expect(valueResult.classification).toBe('suspected_defect')
  })
})

describe('the desk nobody armed is the desk of today', () => {
  it('the catalogue’s defaults are the words the desk printed when it first shipped', () => {
    const fixture = JSON.parse(
      readFileSync(new URL('./fixtures/default-booking-words.json', import.meta.url), 'utf8'),
    ) as Record<string, Record<string, string>>

    for (const group of Object.keys(fixture)) {
      const words = BOOKING_PAGE_CONTENT[group]
      expect(words, `the catalogue has no group called "${group}"`).toBeDefined()
      for (const [slot, value] of Object.entries(fixture[group]!)) {
        expect(
          words![slot]?.value,
          `the catalogue’s "${group}.${slot}" is not the word the desk used to print`,
        ).toBe(value)
      }
    }
  })

  it('the desk’s numbers are the numbers it first shipped', () => {
    // The services and the day's limit are the desk of today, and the rule-9
    // proofs are read against them: three bookings against a limit of two, so
    // the over-limit notice is there to be found and the total has three lines
    // above it.
    const fixture = JSON.parse(
      readFileSync(new URL('./fixtures/default-booking-content.json', import.meta.url), 'utf8'),
    ) as { rules: { maxPerDay: number }; services: unknown[] }

    expect(BOOKING_RULES).toEqual(fixture.rules)
    expect(BOOKING_SERVICES).toEqual(fixture.services)
  })
})

// ---------------------------------------------------------------------------
// Running a check the way a run does
// ---------------------------------------------------------------------------

/**
 * Run one check against the live desk and say what the verifier found.
 *
 * The **real** executor, the **real** store and a **real** browser: the
 * outcomes the verifier judges are the ones the runner would have recorded.
 */
async function judge(test: BookingFaultCase) {
  const origin = `http://127.0.0.1:${demoPort}`
  const steps = test.steps(origin)

  const plan = {
    missionId: 'm9-booking-desk',
    target: bookingTarget(),
    steps,
    checks: [test.check],
  }

  const runId = `booking-rule-9-${Math.random().toString(36).slice(2)}`
  const run = await runBrowser.openContext(runId)
  const executor = await ActionExecutor.open(run.context, { target: plan.target })

  try {
    const outcomes = []
    for (const step of steps) {
      outcomes.push(await executor.execute(step.action))
    }
    const report = verifyPlan({ plan, outcomes })
    const result = report.checks[0]
    expect(result, 'the plan produced no check result').toBeDefined()
    return {
      verdict: result!.verdict.verdict,
      classification: report.classification,
      reason: result!.verdict.reason,
    }
  } finally {
    await executor.close()
    await run.close()
  }
}
