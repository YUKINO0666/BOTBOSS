import { readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import { HELPDESK_APP } from '../../demo/apps.mjs'
import { HELPDESK_DEFECT_IDS } from '../../demo/helpdesk-defects.mjs'
import { HELPDESK_RULES, HELPDESK_TICKETS } from '../../demo/helpdesk.mjs'
import { HELPDESK_PAGE_CONTENT } from '../../demo/helpdesk-pages.mjs'
import { server as demoServer, reset } from '../../demo/server.mjs'
import { defaultHelpdeskScenario, validateScenario } from '../../demo/scenario.mjs'
import { HELPDESK_ID, HELPDESK_SURFACES } from '@/domain/rogue/apps/helpdesk'
import { levelTarget } from '@/domain/rogue/level-allowlist'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { verifyPlan } from '@/domain/verification/verifier'
import { RunBrowser } from '@/runner/browser/run-context'
import { ActionExecutor } from '@/runner/executor/executor'
import { createDemoSession } from './helpers/demo-probes'
import {
  HELPDESK_FAMILIES,
  HELPDESK_FAULT_CASES,
  type HelpdeskFaultCase,
} from './helpers/helpdesk-faults'

/**
 * The **helpdesk** — the demo's fourth app (M9-T19).
 *
 * The PM's answer — *"แต่ละด่านไม่จำเป็นต้องเป็นเว็ปร้านค้า จะเป็นเว็บ หรือ โปรแกรมอะไรก็ได้"* —
 * says the thing under test is a **parameter** (D-085). The shop was the first
 * kind of project the arena knew, the task board the second (M9-T18), the
 * booking desk the third, and the helpdesk the **fourth** — and it is here to
 * prove the same thing about a project of a different shape again: a desk of
 * **people** has no basket, no points, no sprint and no day of appointments, so
 * everything it needs — its pages, its numbers, its words and its faults — has
 * to be its own.
 *
 * ## What this file proves
 *
 * 1. **One world is one app.** A helpdesk's world serves the desk and answers
 *    "not found" for the shop's pages; a shop's world does the opposite. The
 *    dispatch is in the store's router, and this is where it is proved.
 * 2. **The scenario names the app.** The desk's scenario is taken, the shop's
 *    shape under the desk's name is refused, and an app kind that is **named
 *    but not built** is refused — a name the store does not host is refused by
 *    name, and the **terminal** is such a name: the program is built, but under
 *    the name **ledger** (M9-T20, D-107).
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
 * paths (M9-T5): the desk's table, and the desk's own ticket ids.
 */
function helpdeskTarget(): TargetDeclaration {
  const target = levelTarget(demoTarget(), {
    app: HELPDESK_ID,
    route: [...HELPDESK_SURFACES],
    items: HELPDESK_TICKETS,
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
async function arm(
  body: Record<string, unknown>,
): Promise<{ status: number; answer: Record<string, unknown> }> {
  const response = await fetch(`http://127.0.0.1:${demoPort}/__test__/scenario`, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8', 'X-Demo-Reset': '1' },
    body: JSON.stringify(body),
  })
  const answer = (await response.json().catch(() => ({}))) as Record<string, unknown>
  return { status: response.status, answer }
}

/** The desk's scenario, with the faults it is given. */
function helpdeskScenario(armedFaults: string[]) {
  return { ...defaultHelpdeskScenario(), armedFaults }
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
    const armed = await arm({ scenario: helpdeskScenario([]) })
    expect(armed.status, 'the desk was refused').toBe(200)

    const desk = visitor()
    const tickets = await desk.text('/tickets')
    expect(tickets).toContain('Support Desk')
    expect(tickets).toContain('Cannot sign in')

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

    for (const path of ['/tickets', '/ticket/t-1024', '/queue', '/report']) {
      const response = await shop.fetch(path)
      expect(response.status, `${path} is the shop's page`).toBe(404)
    }
  })

  it('says which app each world is', async () => {
    await arm({ scenario: helpdeskScenario([]) })
    await visitor().text('/tickets')

    const found = await worlds()
    expect(found.length).toBeGreaterThan(0)
    for (const world of found) {
      expect(world.app).toBe(HELPDESK_APP)
      expect(world.armedFaults).toEqual([])
    }
  })

  it('a ticket the desk does not have is “not found”, not some other ticket', async () => {
    await arm({ scenario: helpdeskScenario([]) })
    const desk = visitor()

    const response = await desk.fetch('/ticket/no-such-ticket')
    expect(response.status).toBe(404)

    const known = await desk.fetch('/ticket/t-1024')
    expect(known.status).toBe(200)
  })
})

describe('the scenario names the app', () => {
  it('takes the desk’s own scenario', () => {
    const validated = validateScenario(defaultHelpdeskScenario())
    expect(validated.ok, validated.ok ? '' : validated.reason).toBe(true)
    if (!validated.ok) return

    // The scenario names its app — the desk's, and not the shop's.
    const scenario = validated.scenario
    expect('app' in scenario, 'the desk’s scenario names its app').toBe(true)
    if (!('app' in scenario)) return
    expect(scenario.app).toBe(HELPDESK_APP)
  })

  it('refuses the shop’s shape under the desk’s name', () => {
    // The desk's scenario is not the shop's with another name: it carries
    // tickets and a limit, not a catalogue and a tax rate.
    const validated = validateScenario({
      app: HELPDESK_APP,
      products: [],
      rules: { maxOpenPerAgent: 2 },
      armedFaults: [],
    })

    expect(validated.ok).toBe(false)
    if (validated.ok) return
    expect(validated.reason).toContain('helpdesk')
  })

  it('refuses an app kind that is named but not built', () => {
    // The program is built, but under the name **ledger** (M9-T20, D-107) — the
    // **terminal** is the name of its page, not of the app. So `terminal` is a
    // name the store does not host, and a name that can lie is worse than no
    // name (rule 8).
    const validated = validateScenario({
      app: 'terminal',
      tickets: HELPDESK_TICKETS,
      rules: HELPDESK_RULES,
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
      scenario: helpdeskScenario([]),
      content: { home: { heading: 'The Guild' } },
    })
    expect(refused.status).toBe(400)

    const accepted = await arm({
      scenario: helpdeskScenario([]),
      content: { queue: { heading: 'Level Seven' } },
    })
    expect(accepted.status).toBe(200)
  })
})

describe('rule 9: on → the check fails, off → it passes', () => {
  it('every family of the desk has a check, and the check is the family’s own judge', () => {
    expect(HELPDESK_FAMILIES.length).toBe(5)
    for (const family of HELPDESK_FAMILIES) {
      const test = HELPDESK_FAULT_CASES[family.id]
      expect(test, `${family.id} has no check to see it`).toBeDefined()
      expect(test!.check.kind, `${family.id}'s check is not the kind its judge names`).toBe(
        family.judge.kind,
      )
      expect(HELPDESK_DEFECT_IDS, `${family.id} is not a defect in the desk's registry`).toContain(
        family.id,
      )
    }
  })

  for (const family of HELPDESK_FAMILIES) {
    it(`${family.id}: the check fails with the fault on, and passes with it off`, async () => {
      const test = HELPDESK_FAULT_CASES[family.id]!

      // The fault, armed through the desk's own scenario.
      const armed = await arm({ scenario: helpdeskScenario([family.id]) })
      expect(armed.status, `${family.id}: the desk refused the scenario`).toBe(200)
      const on = await judge(test)
      expect(
        on.verdict,
        `${family.id}: the fault is armed but the check passes — the check cannot fail (${on.reason})`,
      ).toBe('fail')

      // The same fault, off.
      const off_ = await arm({ scenario: helpdeskScenario([]) })
      expect(off_.status).toBe(200)
      const off = await judge(test)
      expect(
        off.verdict,
        `${family.id}: the fault is off but the check still fails — the desk is wrong (${off.reason})`,
      ).toBe('pass')
    })
  }

  it('the queue’s total is a rule, so its failure is a confirmed one', async () => {
    // `amounts_match` compares the desk's **own** numbers — the groups above
    // the total, and the total — so the desk contradicts *itself* and the
    // failure is worth more than a suspicion. The other four families are
    // values: the desk disagrees with something the plan wrote down, and only a
    // person can say which of the two is wrong.
    const rule = HELPDESK_FAULT_CASES['queue-count-misses-the-last-group']!
    await arm({ scenario: helpdeskScenario([rule.fault]) })
    const ruleResult = await judge(rule)
    expect(ruleResult.verdict).toBe('fail')
    expect(ruleResult.classification).toBe('confirmed_failure')

    const value = HELPDESK_FAULT_CASES['a-closed-ticket-is-still-open']!
    await arm({ scenario: helpdeskScenario([value.fault]) })
    const valueResult = await judge(value)
    expect(valueResult.verdict).toBe('fail')
    expect(valueResult.classification).toBe('suspected_defect')
  })
})

describe('the desk nobody armed is the desk of today', () => {
  it('the catalogue’s defaults are the words the desk printed when it first shipped', () => {
    const fixture = JSON.parse(
      readFileSync(new URL('./fixtures/default-helpdesk-words.json', import.meta.url), 'utf8'),
    ) as Record<string, Record<string, string>>

    for (const group of Object.keys(fixture)) {
      const words = HELPDESK_PAGE_CONTENT[group]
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
    // The tickets and the limit are the desk of today, and the rule-9 proofs
    // are read against them: four waiting tickets in three groups, and Grace
    // holding three of them against a limit of two, so the over-limit notice is
    // there to be found.
    const fixture = JSON.parse(
      readFileSync(new URL('./fixtures/default-helpdesk-content.json', import.meta.url), 'utf8'),
    ) as { rules: { maxOpenPerAgent: number }; tickets: unknown[] }

    expect(HELPDESK_RULES).toEqual(fixture.rules)
    expect(HELPDESK_TICKETS).toEqual(fixture.tickets)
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
async function judge(test: HelpdeskFaultCase) {
  const origin = `http://127.0.0.1:${demoPort}`
  const steps = test.steps(origin)

  const plan = {
    missionId: 'm9-helpdesk',
    target: helpdeskTarget(),
    steps,
    checks: [test.check],
  }

  const runId = `helpdesk-rule-9-${Math.random().toString(36).slice(2)}`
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
