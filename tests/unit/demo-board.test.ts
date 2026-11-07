import { readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import { BOARD_APP } from '../../demo/apps.mjs'
import { BOARD_DEFECT_IDS } from '../../demo/board-defects.mjs'
import { BOARD_RULES, BOARD_TASKS } from '../../demo/board.mjs'
import { BOARD_PAGE_CONTENT } from '../../demo/board-pages.mjs'
import { server as demoServer, reset } from '../../demo/server.mjs'
import { defaultBoardScenario, validateScenario } from '../../demo/scenario.mjs'
import { BOARD_ID } from '@/domain/rogue/apps/task-board'
import { levelTarget } from '@/domain/rogue/level-allowlist'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { verifyPlan } from '@/domain/verification/verifier'
import { RunBrowser } from '@/runner/browser/run-context'
import { ActionExecutor } from '@/runner/executor/executor'
import { createDemoSession } from './helpers/demo-probes'
import {
  BOARD_FAMILIES,
  BOARD_FAULT_CASES,
  type BoardFaultCase,
} from './helpers/board-faults'

/**
 * The **task board** — the demo's second app (M9-T18, D-094).
 *
 * The PM's answer — *"แต่ละด่านไม่จำเป็นต้องเป็นเว็ปร้านค้า จะเป็นเว็บ หรือ โปรแกรมอะไรก็ได้"* —
 * says the thing under test is a **parameter** (D-085). The board is the second
 * kind of project the arena knows, and it is here to prove the catalogue is a
 * catalogue and not a name: a level of a task board is a level of a **different
 * project**, with its own pages, its own words, its own numbers and its own
 * faults — and the shop's behaviour does not move.
 *
 * ## What this file proves
 *
 * 1. **One world is one app.** A board's world serves the board and answers
 *    "not found" for the shop's pages; a shop's world does the opposite. The
 *    dispatch is in the store's router, and this is where it is proved.
 * 2. **The scenario names the app.** The board's scenario is taken, the shop's
 *    shape under the board's name is refused, and an app nobody knows is
 *    refused — and the words are checked against **that** app's catalogue.
 * 3. **Rule 9: on → the check fails, off → it passes.** For every family of the
 *    board, the **real check** — the real verifier, over the real outcomes of
 *    the real executor, reading the **real pages** of the real store in a real
 *    browser — fails when the fault is armed and passes when it is not.
 * 4. **The default pages are proved byte for byte** against a checked-in
 *    copy of the board as it first shipped.
 *
 * ## Why the check and not a probe
 *
 * A probe that "sees the symptom" proves the board is broken; a **check** that
 * fails proves the board is broken **in the way the arena reports**. The
 * second is the thing the milestone asks for, and it is the one a player will
 * meet: the same verdict the verifier would hand a run.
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
 * The board, as a run is allowed to see it.
 *
 * The board is a level of another project, so its run is held to **its own**
 * paths (M9-T5): the board's table, and the board's own task ids.
 */
function boardTarget(): TargetDeclaration {
  const target = levelTarget(demoTarget(), {
    app: BOARD_ID,
    route: ['board', 'card', 'sprint', 'filter'],
    items: BOARD_TASKS,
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

/** Arm the board the way the arena does: the door, and the header it needs. */
async function arm(body: Record<string, unknown>): Promise<{ status: number; answer: Record<string, unknown> }> {
  const response = await fetch(`http://127.0.0.1:${demoPort}/__test__/scenario`, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8', 'X-Demo-Reset': '1' },
    body: JSON.stringify(body),
  })
  const answer = (await response.json().catch(() => ({}))) as Record<string, unknown>
  return { status: response.status, answer }
}

/** The board's scenario, with the faults it is given. */
function boardScenario(armedFaults: string[]) {
  return { ...defaultBoardScenario(), armedFaults }
}

/** A visitor of a fresh world — the board's own, or the shop's. */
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
  it('a board world serves the board and answers “not found” for the shop', async () => {
    const armed = await arm({ scenario: boardScenario([]) })
    expect(armed.status, 'the board was refused').toBe(200)

    const board = visitor()
    const home = await board.text('/board')
    expect(home).toContain('Task Board')
    expect(home).toContain('Sign-in form')

    // The shop's own pages are not the board's pages.
    for (const path of ['/', '/cart', '/product/doi-tang-kolo']) {
      const response = await board.fetch(path)
      expect(response.status, `${path} is the board's page`).toBe(404)
    }
  })

  it('a shop world serves the shop and answers “not found” for the board', async () => {
    const shop = visitor()
    const home = await shop.text('/')
    expect(home).toContain('Doi Tang Kolo')

    for (const path of ['/board', '/sprint', '/task/sign-in-form']) {
      const response = await shop.fetch(path)
      expect(response.status, `${path} is the shop's page`).toBe(404)
    }
  })

  it('says which app each world is', async () => {
    await arm({ scenario: boardScenario([]) })
    await visitor().text('/board')

    const found = await worlds()
    expect(found.length).toBeGreaterThan(0)
    for (const world of found) {
      expect(world.app).toBe(BOARD_APP)
      expect(world.armedFaults).toEqual([])
    }
  })

  it('a filter status the board does not have is “not found”, not some other board', async () => {
    await arm({ scenario: boardScenario([]) })
    const board = visitor()

    const response = await board.fetch('/board/filter?status=nope')
    expect(response.status).toBe(404)

    const done = await board.fetch('/board/filter?status=done')
    expect(done.status).toBe(200)
  })
})

describe('the scenario names the app', () => {
  it('takes the board’s own scenario', () => {
    const validated = validateScenario(defaultBoardScenario())
    expect(validated.ok, validated.ok ? '' : validated.reason).toBe(true)
    if (!validated.ok) return

    // The scenario names its app — the board's, and not the shop's.
    const scenario = validated.scenario
    expect('app' in scenario, 'the board’s scenario names its app').toBe(true)
    if (!('app' in scenario)) return
    expect(scenario.app).toBe(BOARD_APP)
  })

  it('refuses the shop’s shape under the board’s name', () => {
    // The board's scenario is not the shop's with another name: it carries
    // tasks and a capacity, not a catalogue and a tax rate.
    const validated = validateScenario({
      app: BOARD_APP,
      products: [],
      rules: { capacity: 4 },
      armedFaults: [],
    })

    expect(validated.ok).toBe(false)
    if (validated.ok) return
    expect(validated.reason).toContain('task-board')
  })

  it('refuses an app nobody knows', () => {
    // The terminal program is one of the PM's five kinds (D-085) and it is not
    // built yet (M9-T20) — so the store does not host it, and a scenario that
    // names it is refused.
    const validated = validateScenario({
      app: 'terminal',
      tasks: BOARD_TASKS,
      rules: BOARD_RULES,
      armedFaults: [],
    })

    expect(validated.ok).toBe(false)
    if (validated.ok) return
    expect(validated.reason).toContain('terminal')
  })

  it('checks the words against the app the scenario names', async () => {
    // A board's words are checked against the **board's** catalogue. The shop's
    // catalogue knows nothing about a board, so the shop's own words are
    // refused here — and the reason says which app is meant.
    const refused = await arm({
      scenario: boardScenario([]),
      content: { home: { heading: 'The Guild' } },
    })
    expect(refused.status).toBe(400)

    const accepted = await arm({
      scenario: boardScenario([]),
      content: { board: { heading: 'Level Seven' } },
    })
    expect(accepted.status).toBe(200)
  })
})

describe('rule 9: on → the check fails, off → it passes', () => {
  it('every family of the board has a check, and the check is the family’s own judge', () => {
    expect(BOARD_FAMILIES.length).toBe(4)
    for (const family of BOARD_FAMILIES) {
      const test = BOARD_FAULT_CASES[family.id]
      expect(test, `${family.id} has no check to see it`).toBeDefined()
      expect(test!.check.kind, `${family.id}'s check is not the kind its judge names`).toBe(
        family.judge.kind,
      )
      expect(BOARD_DEFECT_IDS, `${family.id} is not a defect in the board's registry`).toContain(
        family.id,
      )
    }
  })

  for (const family of BOARD_FAMILIES) {
    it(`${family.id}: the check fails with the fault on, and passes with it off`, async () => {
      const test = BOARD_FAULT_CASES[family.id]!

      // The fault, armed through the board's own scenario.
      const armed = await arm({ scenario: boardScenario([family.id]) })
      expect(armed.status, `${family.id}: the board refused the scenario`).toBe(200)
      const on = await judge(test)
      expect(
        on.verdict,
        `${family.id}: the fault is armed but the check passes — the check cannot fail (${on.reason})`,
      ).toBe('fail')

      // The same fault, off.
      const off_ = await arm({ scenario: boardScenario([]) })
      expect(off_.status).toBe(200)
      const off = await judge(test)
      expect(
        off.verdict,
        `${family.id}: the fault is off but the check still fails — the board is wrong (${off.reason})`,
      ).toBe('pass')
    })
  }

  it('the sprint’s total is a rule, so its failure is a confirmed one', async () => {
    // `amounts_match` compares the board's **own** numbers — the lines above
    // the total, and the total — so the board contradicts *itself* and the
    // failure is worth more than a suspicion. The other three families are
    // values: the board disagrees with something the plan wrote down, and only
    // a person can say which of the two is wrong.
    const rule = BOARD_FAULT_CASES['sprint-total-counts-finished-work']!
    await arm({ scenario: boardScenario([rule.fault]) })
    const ruleResult = await judge(rule)
    expect(ruleResult.verdict).toBe('fail')
    expect(ruleResult.classification).toBe('confirmed_failure')

    const value = BOARD_FAULT_CASES['done-filter-shows-open-tasks']!
    await arm({ scenario: boardScenario([value.fault]) })
    const valueResult = await judge(value)
    expect(valueResult.verdict).toBe('fail')
    expect(valueResult.classification).toBe('suspected_defect')
  })
})

describe('the default pages are unchanged', () => {
  it('the catalogue’s defaults are the words the board printed when it first shipped', () => {
    const fixture = JSON.parse(
      readFileSync(new URL('./fixtures/default-board-words.json', import.meta.url), 'utf8'),
    ) as Record<string, Record<string, string>>

    for (const group of Object.keys(fixture)) {
      const words = BOARD_PAGE_CONTENT[group]
      expect(words, `the catalogue has no group called "${group}"`).toBeDefined()
      for (const [slot, value] of Object.entries(fixture[group]!)) {
        expect(
          words![slot]?.value,
          `the catalogue’s "${group}.${slot}" is not the word the board used to print`,
        ).toBe(value)
      }
    }
  })

  it('the board prints the same pages, byte for byte', async () => {
    const fixture = JSON.parse(
      readFileSync(new URL('./fixtures/default-board-pages.json', import.meta.url), 'utf8'),
    ) as Record<string, string>

    await arm({ scenario: boardScenario([]) })
    const board = visitor()

    for (const [path, expected] of Object.entries(fixture)) {
      const page = await board.text(path)
      expect(page, `the board's "${path}" is not the page it first shipped`).toBe(expected)
    }
  })
})

// ---------------------------------------------------------------------------
// Running a check the way a run does
// ---------------------------------------------------------------------------

/**
 * Run one check against the live board and say what the verifier found.
 *
 * The **real** executor, the **real** store and a **real** browser: the
 * outcomes the verifier judges are the ones the runner would have recorded.
 */
async function judge(test: BoardFaultCase) {
  const origin = `http://127.0.0.1:${demoPort}`
  const steps = test.steps(origin)

  const plan = {
    missionId: 'm9-task-board',
    target: boardTarget(),
    steps,
    checks: [test.check],
  }

  const runId = `board-rule-9-${Math.random().toString(36).slice(2)}`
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
