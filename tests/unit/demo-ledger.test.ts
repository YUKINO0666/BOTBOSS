import { readFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium, type Browser } from 'playwright'

import { LEDGER_APP } from '../../demo/apps.mjs'
import { LEDGER_DEFECT_IDS } from '../../demo/ledger-defects.mjs'
import { LEDGER_RULES, LEDGER_TRANSACTIONS } from '../../demo/ledger.mjs'
import { LEDGER_PAGE_CONTENT } from '../../demo/ledger-pages.mjs'
import { server as demoServer, reset } from '../../demo/server.mjs'
import { defaultLedgerScenario, validateScenario } from '../../demo/scenario.mjs'
import { LEDGER_ID, LEDGER_SURFACES } from '@/domain/rogue/apps/ledger'
import { levelTarget } from '@/domain/rogue/level-allowlist'
import { parseScenario } from '@/domain/rogue/scenario'
import { DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { verifyPlan } from '@/domain/verification/verifier'
import { RunBrowser } from '@/runner/browser/run-context'
import { ActionExecutor } from '@/runner/executor/executor'
import { createDemoSession } from './helpers/demo-probes'
import { LEDGER_FAMILIES, LEDGER_FAULT_CASES, type LedgerFaultCase } from './helpers/ledger-faults'

/**
 * The **ledger** — the demo's fifth app (M9-T20).
 *
 * ## What this file proves
 *
 * 1. **One world is one app.** A ledger's world serves the terminal and answers "not found" for
 *    the shop's pages; a shop's world does the opposite. The dispatch is in the store's router,
 *    and this is where it is proved.
 * 2. **The scenario names the app.** The ledger's scenario is taken, the shop's shape under the
 *    ledger's name is refused, and a name the store does not host is refused **by name** — so a
 *    name that can lie is worse than no name (rule 8).
 * 3. **Rule 9: on → the check fails, off → it passes.** For every family of the ledger, the
 *    **real check** — the real verifier, over the real outcomes of the real executor, reading the
 *    **real pages** of the real store in a real browser — fails when the fault is armed and
 *    passes when it is not.
 * 4. **The permitted action set did not move.** The tester types with a `fill` and presses **Run**
 *    with a `click` — the actions that already existed — so the program is reached without a new
 *    action (spec §9 rule 4).
 * 5. **The ledger nobody armed is the ledger of today** — its words and its numbers are held to a
 *    checked-in copy.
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
 * The program, as a run is allowed to see it.
 *
 * The ledger is a level of another project, so its run is held to **its own** paths (M9-T5): the
 * terminal's page and the operation that runs a command, and nothing else.
 */
function ledgerTarget(): TargetDeclaration {
  const target = levelTarget(demoTarget(), {
    app: LEDGER_ID,
    route: [...LEDGER_SURFACES],
    items: LEDGER_TRANSACTIONS,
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

/** Arm the program the way the arena does: the door, and the header it needs. */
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

/** The ledger's scenario, with the faults it is given. */
function ledgerScenario(armedFaults: string[]) {
  return { ...defaultLedgerScenario(), armedFaults }
}

/** A visitor of a fresh world — the program's own, or the shop's. */
function visitor() {
  return createDemoSession(() => `http://127.0.0.1:${demoPort}`)
}

/** What the store says about its worlds. */
async function worlds(): Promise<
  { id: string; app: string; armedFaults: string[]; transactionIds: string[] }[]
> {
  const response = await fetch(`http://127.0.0.1:${demoPort}/__test__/worlds`, {
    headers: { 'X-Demo-Reset': '1' },
  })
  const answer = (await response.json()) as {
    worlds: { id: string; app: string; armedFaults: string[]; transactionIds: string[] }[]
  }
  return answer.worlds
}

describe('one world is one app', () => {
  it('a program world serves the terminal and answers “not found” for the shop', async () => {
    const armed = await arm({ scenario: ledgerScenario([]) })
    expect(armed.status, 'the program was refused').toBe(200)

    const program = visitor()
    const terminal = await program.text('/terminal')
    expect(terminal).toContain('Ledger Terminal')
    expect(terminal).toContain('terminal-run')

    // The shop's own pages are not the program's pages.
    for (const path of ['/', '/cart', '/product/doi-tang-kolo', '/checkout']) {
      const response = await program.fetch(path)
      expect(response.status, `${path} is the program's page`).toBe(404)
    }
  })

  it('a shop world serves the shop and answers “not found” for the terminal', async () => {
    const shop = visitor()
    const home = await shop.text('/')
    expect(home).toContain('Doi Tang Kolo')

    for (const path of ['/terminal', '/terminal/run']) {
      const response = await shop.fetch(path)
      expect(response.status).toBe(404)
    }
  })

  it('says which app each world is, and what it holds', async () => {
    await arm({ scenario: ledgerScenario([]) })
    await visitor().text('/terminal')

    const found = await worlds()
    expect(found.length).toBeGreaterThan(0)
    for (const world of found) {
      expect(world.app).toBe(LEDGER_APP)
      expect(world.armedFaults).toEqual([])
      expect(world.transactionIds).toEqual(['rent', 'groceries', 'phone-bill'])
    }
  })

  it('the program prints what it holds', async () => {
    await arm({ scenario: ledgerScenario([]) })
    const program = visitor()

    // The statement prints its three entries and their total.
    const statement = await (await program.post('/terminal/run', { command: 'statement' })).text()
    expect(statement).toContain('Rent')
    expect(statement).toContain('Groceries')
    expect(statement).toContain('Phone bill')
    expect(statement).toContain('-6,050')

    // The balance is the same number, and it is below the minimum.
    const balance = await (await program.post('/terminal/run', { command: 'balance' })).text()
    expect(balance).toContain('Balance below the minimum')
  })
})

describe('the scenario names the app', () => {
  it('takes the program’s own scenario', () => {
    const validated = validateScenario(defaultLedgerScenario())
    expect(validated.ok, validated.ok ? '' : validated.reason).toBe(true)
    if (!validated.ok) return

    // The scenario names its app — the program's, and not the shop's.
    const scenario = validated.scenario
    expect('app' in scenario, 'the program’s scenario names its app').toBe(true)
    if (!('app' in scenario)) return
    expect(scenario.app).toBe(LEDGER_APP)
  })

  it('refuses the shop’s shape under the program’s name', () => {
    // The program's scenario is not the shop's with another name: it carries
    // transactions and a minimum balance, not a catalogue and a tax rate.
    const validated = validateScenario({
      app: LEDGER_APP,
      products: [],
      rules: { minBalance: 0 },
      armedFaults: [],
    })

    expect(validated.ok).toBe(false)
    if (validated.ok) return
    expect(validated.reason).toContain('ledger')
  })

  it('refuses an app the store does not host', () => {
    // The app's **id** was refined from `terminal` to `ledger` (D-107), and the
    // old name is still not an app: a name that can lie is worse than no name
    // (rule 8). The **page** is still called `terminal`.
    const validated = validateScenario({
      app: 'terminal',
      transactions: LEDGER_TRANSACTIONS,
      rules: LEDGER_RULES,
      armedFaults: [],
    })

    expect(validated.ok).toBe(false)
    if (validated.ok) return
    expect(validated.reason).toContain('terminal')
  })

  it('checks the words against the app the scenario names', async () => {
    // The program's words are checked against the **program's** catalogue. The
    // shop's catalogue knows nothing about a ledger, so the shop's own words are
    // refused here — and the reason says which app is meant.
    const refused = await arm({
      scenario: ledgerScenario([]),
      content: { home: { heading: 'The Guild' } },
    })
    expect(refused.status).toBe(400)

    const accepted = await arm({
      scenario: ledgerScenario([]),
      content: { terminal: { heading: 'Level Seven' } },
    })
    expect(accepted.status).toBe(200)
  })
})

describe('the permitted action set did not move', () => {
  it('the tester types with a fill and presses Run with a click', () => {
    // The program's own journey — the same actions the shop's search box is
    // typed into. A "run a command" action would be a new action, and a new
    // action is a new boundary (spec §9 rule 4).
    const test = LEDGER_FAULT_CASES['unknown-command-is-not-reported']!
    const actions = test.steps('http://127.0.0.1:0').map((step) => step.action.type)

    expect(actions).toEqual(['navigate', 'fill', 'click', 'read_text'])
    expect(actions).not.toContain('evaluate')
    expect(actions).not.toContain('exec')
  })

  it('the click on Run is a write step, and it says why', () => {
    const test = LEDGER_FAULT_CASES['unknown-command-is-not-reported']!
    const click = test.steps('http://127.0.0.1:0').find((step) => step.action.type === 'click')

    expect(click, 'the program is run by a click').toBeDefined()
    expect(click!.risk, 'a click may change the target, so it is a write').toBe('write')
    expect(click!.why, 'a write step says why it is there').toBeTruthy()
  })
})

describe('the run is held to the program’s own paths', () => {
  it('the terminal’s page and its operation, and nothing else', () => {
    // The level's own allowlist (M9-T5): a run of the program may touch the
    // terminal and the operation that runs a command — and **not** the shop's
    // pages, which are another project's.
    const policy = ledgerTarget().paths

    expect([...policy.allowed].sort()).toEqual(['/terminal', '/terminal/run'])
    expect(policy.collections ?? []).toEqual([])
  })
})

describe('the program’s own shape', () => {
  it('the arena refuses a transaction the program could not count', () => {
    // The amount is a whole number of baht and it is **positive**: the kind
    // carries the sign, so a number that carried its own sign could say
    // "-200 debit" and mean two things at once.
    const refused = parseScenario({
      app: LEDGER_ID,
      transactions: [{ id: 'odd', label: 'Odd', labelTh: 'แปลก', kind: 'debit', amount: 0 }],
      rules: { minBalance: 0 },
      armedFaults: [],
    })

    expect(refused.ok, 'the arena took an amount of nothing').toBe(false)
  })

  it('the program refuses two transactions that share an id', () => {
    // The demo's own checker — the one the arming door uses — refuses it too,
    // and the two answers are one answer.
    const rent = LEDGER_TRANSACTIONS[0]!
    const refused = validateScenario({
      ...defaultLedgerScenario(),
      transactions: [rent, { ...rent }],
    })

    expect(refused.ok, 'the program took two entries with one id').toBe(false)
  })
})

describe('rule 9: on → the check fails, off → it passes', () => {
  it('every family of the program has a check, and the check is the family’s own judge', () => {
    expect(LEDGER_FAMILIES.length).toBe(4)
    for (const family of LEDGER_FAMILIES) {
      const test = LEDGER_FAULT_CASES[family.id]
      expect(test, `${family.id} has no check to see it`).toBeDefined()
      expect(test!.check.kind, `${family.id}'s check is not the kind its judge names`).toBe(
        family.judge.kind,
      )
      expect(LEDGER_DEFECT_IDS, `${family.id} is not a defect in the program's registry`).toContain(
        family.id,
      )
    }
  })

  for (const family of LEDGER_FAMILIES) {
    it(`${family.id}: the check fails with the fault on, and passes with it off`, async () => {
      const test = LEDGER_FAULT_CASES[family.id]!

      // The fault, armed through the program's own scenario.
      const armed = await arm({ scenario: ledgerScenario([family.id]) })
      expect(armed.status, `${family.id}: the program refused the scenario`).toBe(200)
      const on = await judge(test)
      expect(
        on.verdict,
        `${family.id}: the fault is armed but the check passes — the check cannot fail (${on.reason})`,
      ).toBe('fail')

      // The same fault, off.
      const off_ = await arm({ scenario: ledgerScenario([]) })
      expect(off_.status).toBe(200)
      const off = await judge(test)
      expect(
        off.verdict,
        `${family.id}: the fault is off but the check still fails — the program is wrong (${off.reason})`,
      ).toBe('pass')
    })
  }

  it('the statement’s total is a rule, so its failure is a confirmed one', async () => {
    // `amounts_match` compares the program's **own** numbers — the entries above
    // the total, and the total — so the program contradicts *itself* and the
    // failure is worth more than a suspicion. The other three families are
    // values: the program disagrees with something the plan wrote down, and only
    // a person can say which of the two is wrong.
    const rule = LEDGER_FAULT_CASES['statement-total-misses-the-last-line']!
    await arm({ scenario: ledgerScenario([rule.fault]) })
    const ruleResult = await judge(rule)
    expect(ruleResult.verdict).toBe('fail')
    expect(ruleResult.classification).toBe('confirmed_failure')

    const value = LEDGER_FAULT_CASES['unknown-command-is-not-reported']!
    await arm({ scenario: ledgerScenario([value.fault]) })
    const valueResult = await judge(value)
    expect(valueResult.verdict).toBe('fail')
    expect(valueResult.classification).toBe('suspected_defect')
  })
})

describe('the program nobody armed is the program of today', () => {
  it('the catalogue’s defaults are the words the program printed when it first shipped', () => {
    const fixture = JSON.parse(
      readFileSync(new URL('./fixtures/default-ledger-words.json', import.meta.url), 'utf8'),
    ) as Record<string, Record<string, string>>

    for (const group of Object.keys(fixture)) {
      const words = LEDGER_PAGE_CONTENT[group]
      expect(words, `the catalogue has no group called "${group}"`).toBeDefined()
      for (const [slot, value] of Object.entries(fixture[group]!)) {
        expect(
          words![slot]?.value,
          `the catalogue’s "${group}.${slot}" is not the word the program used to print`,
        ).toBe(value)
      }
    }
  })

  it('the program’s numbers are the numbers it first shipped', () => {
    // The transactions and the minimum balance are the program of today, and the
    // rule-9 proofs are read against them: three withdrawals and no credits, so
    // the statement has three lines to add up, the credits have nothing to show,
    // and the balance is below the minimum.
    const fixture = JSON.parse(
      readFileSync(new URL('./fixtures/default-ledger-content.json', import.meta.url), 'utf8'),
    ) as { rules: { minBalance: number }; transactions: unknown[] }

    expect(LEDGER_RULES).toEqual(fixture.rules)
    expect(LEDGER_TRANSACTIONS).toEqual(fixture.transactions)
  })
})

// ---------------------------------------------------------------------------
// Running a check the way a run does
// ---------------------------------------------------------------------------

/**
 * Run one check against the live program and say what the verifier found.
 *
 * The **real** executor, the **real** store and a **real** browser: the outcomes the verifier
 * judges are the ones the runner would have recorded.
 */
async function judge(test: LedgerFaultCase) {
  const origin = `http://127.0.0.1:${demoPort}`
  const steps = test.steps(origin)

  const plan = {
    missionId: 'm9-ledger',
    target: ledgerTarget(),
    steps,
    checks: [test.check],
  }

  const runId = `ledger-rule-9-${Math.random().toString(36).slice(2)}`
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
