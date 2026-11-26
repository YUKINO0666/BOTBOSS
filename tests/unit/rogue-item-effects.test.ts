import { mkdtemp, rm } from 'node:fs/promises'
import { readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path, { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { saveChecks } from '@/db/repositories/checks'
import { saveMission } from '@/db/repositories/missions'
import { listChildRuns, saveRun, toRun } from '@/db/repositories/runs'
import type { Action } from '@/domain/actions/action-schema'
import type { ActionOutcome } from '@/domain/actions/action-outcome'
import type { ActionLogEntry } from '@/domain/evidence/action-log'
import { MISSIONS } from '@/domain/missions/catalog'
import { localScope, type PersonScope } from '@/domain/people/scope'
import { paidActions, spendAction, spendFreeAction } from '@/domain/runs/budget'
import { afterRun } from '@/domain/rogue/after-run'
import type { RunFacts } from '@/domain/rogue/item/condition'
import { offerEffect } from '@/domain/rogue/item/effect-ledger'
import { difficultyOf, factsOf, type RunState } from '@/domain/rogue/item/facts'
import { publicItem, PublicItemSchema, type PublicItem } from '@/domain/rogue/item/public-item'
import type { StoredCheck } from '@/domain/reports/records'
import type { PlanCheck } from '@/domain/verification/checks'
import type { CheckResult } from '@/domain/verification/verifier'
import { PlanRunner, type ActionRunner } from '@/runner/plan/plan-runner'
import type { PersistRun } from '@/runner/orchestrator/arena-runs'
import { CampaignService } from '@/runner/orchestrator/campaign-service'
import { LeadMarket } from '@/runner/orchestrator/lead-market'
import { persistRun } from '@/runner/orchestrator/persist-run'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { DEMO_TARGET } from '@/runner/target/target-url'
import { confirmedRequest } from './helpers/plan'

/**
 * The item's **effects in the run** (M9-T15, D-073 §2).
 *
 * The plan's own acceptance for this task is one sentence: *"each effect
 * changes the run exactly as it says and no further; the permitted action set
 * is **not widened**."* Both halves are proved here.
 *
 * ## What "exactly as it says" means
 *
 * Each effect in D-073 §2's table has a **boundary**, and the boundary is the
 * half that matters: an item is a rule the run obeys, not a number the run is
 * given. So each test below pins three things at once —
 *
 * - what the effect **did** (the free read, the retry, the clue, the proof,
 *   the forgiven check);
 * - what it **did not** do (the action still counts against the run's own
 *   bound; the check is not turned into a pass; the finding is not made
 *   fileable; the bound is not raised);
 * - and that the **permitted action set** is exactly what it was — every
 *   action the run performed is one of the plan's own, and the item adds
 *   nothing the plan did not already say (D-035).
 *
 * ## Where each effect lives
 *
 * - **During the run** — the source lens and the second attempt are offered by
 *   the **plan runner**, because that is where the action is performed.
 * - **After the run** — the accountant's eye, the receipt and the forgiveness
 *   are offered by the **after-stage** (`src/domain/rogue/after-run.ts`),
 *   which is pure: it is handed the run's own numbers and returns the run's
 *   own verdict, so it can be proved without a browser.
 * - **In the hunt** — the receipt's free re-verification is spent by the
 *   **lead market**, against the hunt's own pool.
 */

/** The scope these tests hunt through (M8-T2). */
const scope: PersonScope = localScope('local')

/** The budget a run works inside in these tests. */
const budget = { maxActions: 30, maxDurationMs: 120_000 }

/** One action the runner was asked to perform. */
type Call = {
  action: Action
  /** The cap the runner was given, if any. */
  capMs: number | undefined
}

/**
 * A runner that records what it was asked to do.
 *
 * The outcomes are **scripted**: the second attempt is about what happens the
 * second time, so the test says what happens rather than the runner deciding.
 */
function fakeRunner(options: { outcomes?: readonly ActionOutcome[] } = {}) {
  const calls: Call[] = []
  let index = 0

  const runner: ActionRunner = {
    execute: async (action, opts): Promise<ActionOutcome> => {
      calls.push({ action, capMs: opts?.timeoutCapMs })
      const next = options.outcomes?.[index]
      index += 1
      if (next !== undefined) return next
      return { status: 'ok', result: { type: 'read_text', selector: 'h1', text: 'Shop' } }
    },
  }

  return { runner, calls }
}

/** An action that failed the way the test says it failed. */
function aFailure(code: 'NOT_FOUND' | 'BLOCKED' | 'BROWSER_CRASHED' | 'TIMED_OUT'): ActionOutcome {
  return { status: 'failed', actionType: 'read_text', code, reason: 'the test said so' }
}

/** An action that worked. */
const worked: ActionOutcome = {
  status: 'ok',
  result: { type: 'read_text', selector: 'h1', text: 'Shop' },
}

/** The item with this id — the catalogue has six, and a test must not guess. */
function theItem(id: string): PublicItem {
  const found = publicItem(id)
  if (found === undefined) throw new Error(`there is no item ${id}`)
  return found
}

/** A read of the page. */
const readText: Action = { type: 'read_text', selector: 'h1' }

/** A read of the document the server sent — already a permitted action (D-035). */
const readSource: Action = { type: 'read_source' }

/**
 * The item that forgives one inconclusive check.
 *
 * **No shipped item grants it** — the six items in the catalogue are the ones
 * the game's bosses drop, and none of them forgives a check. The effect is in
 * the language (D-073 §2), so the item is built here: a test that could only
 * be written with a shipped item would leave the effect unproved.
 */
const forgivingItem: PublicItem = PublicItemSchema.parse({
  id: 'the-forgiving-note',
  nameEn: 'the forgiving note',
  nameTh: 'ใบขอโทษ',
  condition: [{ kind: 'checksPassed', op: '===', n: 0 }],
  effect: { kind: 'forgiveOneInconclusive' },
  boundary: {
    en: 'It forgives one inconclusive check, and it does not turn a check into a pass.',
    th: 'ให้อภัยผลตรวจสอบที่ยังสรุปไม่ได้หนึ่งรายการ แต่ไม่ทำให้ผลตรวจสอบกลายเป็นผ่าน',
  },
})

/**
 * An item that grants **two** reads of the document.
 *
 * **No shipped item grants more than one use** — and the only item whose
 * effect counts more than one is the purse, whose effect is a bound change
 * the PM has not approved and is therefore refused as a kind. So the ledger's
 * *"one of what is left"* branch cannot be reached with any shipped item, and
 * a test written only with shipped items would leave it unproved. The item is
 * built here, for the same reason the forgiving note is.
 */
const twoReadsItem: PublicItem = PublicItemSchema.parse({
  id: 'the-second-lens',
  nameEn: 'the second lens',
  nameTh: 'เลนส์ที่สอง',
  condition: [{ kind: 'actionsUsed', op: '<', n: 5 }],
  effect: { kind: 'freeSourcePeek', count: 2 },
  boundary: {
    en: 'It gives two reads of the document without paying an action.',
    th: 'ให้การอ่านเอกสารสองครั้งโดยไม่ต้องจ่ายค่าแอ็กชัน',
  },
})

/** One check, as the verifier hands it to the after-stage. */
function aCheck(overrides: Partial<CheckResult> = {}): CheckResult {
  const check: PlanCheck = {
    kind: 'amount_is',
    step: 0,
    amount: 420,
    tolerance: 0.01,
  }
  return {
    index: 0,
    check,
    strength: 'value',
    verdict: { verdict: 'inconclusive', reason: 'the page printed no number' },
    evidenceCount: 0,
    ...overrides,
  }
}

describe('the budget and an action nobody paid for', () => {
  it('counts the action the run performed, and says which of them were free', () => {
    const spend = spendFreeAction({ actionsUsed: 2, elapsedMs: 10 })

    // The run really did it: the count is against the run's own bound.
    expect(spend.actionsUsed).toBe(3)
    expect(spend.actionsFree).toBe(1)
    // And the hunt does not pay for it.
    expect(paidActions(spend)).toBe(2)
  })

  it('leaves the free count alone when a paid action is spent', () => {
    const spend = spendAction({ actionsUsed: 3, elapsedMs: 10, actionsFree: 1 })

    expect(spend.actionsUsed).toBe(4)
    expect(spend.actionsFree).toBe(1)
    expect(paidActions(spend)).toBe(3)
  })
})

describe('the source lens — one read of the document for free', () => {
  it('performs the plan\'s own read of the document and does not charge the hunt for it', async () => {
    const { runner, calls } = fakeRunner()
    const plan = new PlanRunner(runner, { budget, item: theItem('source-lens') })

    const result = await plan.run(confirmedRequest([readSource]))

    // The action the plan already had is the action that was performed.
    expect(calls).toHaveLength(1)
    expect(calls[0]?.action).toEqual(readSource)
    // The run did it, so it counts against the run's own bound...
    expect(result.actionsUsed).toBe(1)
    // ...and the hunt does not pay for it.
    expect(result.actionsFree).toBe(1)
    expect(result.itemEffect).toEqual({ kind: 'freeSourcePeek', count: 1 })
  })

  it('counts the free action against the run\'s own bound', async () => {
    // The lens does not give the run more actions: a bound that did not count
    // the free one would be a bound the item had widened (D-035).
    const { runner, calls } = fakeRunner()
    const plan = new PlanRunner(runner, {
      budget: { maxActions: 1, maxDurationMs: 120_000 },
      item: theItem('source-lens'),
    })

    const result = await plan.run(confirmedRequest([readSource, readSource]))

    expect(result.actionsUsed).toBe(1)
    expect(result.actionsFree).toBe(1)
    expect(result.stop.reason).toBe('budget_exhausted')
    expect(calls).toHaveLength(1)
  })

  it('makes only the first read of the document free', async () => {
    const { runner } = fakeRunner()
    const plan = new PlanRunner(runner, { budget, item: theItem('source-lens') })

    const result = await plan.run(confirmedRequest([readSource, readSource]))

    expect(result.actionsUsed).toBe(2)
    expect(result.actionsFree).toBe(1)
    expect(result.itemEffect).toEqual({ kind: 'freeSourcePeek', count: 1 })
  })

  it('does not fire once the run is past its opening', async () => {
    // The lens's condition is that the run is still in its opening — and the
    // opening is over after five actions.
    const { runner } = fakeRunner()
    const plan = new PlanRunner(runner, { budget, item: theItem('source-lens') })

    const result = await plan.run(
      confirmedRequest([readText, readText, readText, readText, readText, readSource]),
    )

    expect(result.actionsFree).toBe(0)
    expect(result.itemEffect).toBeUndefined()
  })

  it('gives a plan with no read of the document nothing', async () => {
    const { runner } = fakeRunner()
    const plan = new PlanRunner(runner, { budget, item: theItem('source-lens') })

    const result = await plan.run(confirmedRequest([readText, readText]))

    expect(result.actionsFree).toBe(0)
    expect(result.itemEffect).toBeUndefined()
  })

  it('widens the permitted action set by nothing at all', async () => {
    // **The boundary that matters.** Every action the run performs is one of
    // the plan's own, and the item adds no action the plan did not say.
    const steps = [readText, readSource, readText]
    const withLens = fakeRunner()
    const without = fakeRunner()

    await new PlanRunner(withLens.runner, { budget, item: theItem('source-lens') }).run(
      confirmedRequest(steps),
    )
    await new PlanRunner(without.runner, { budget }).run(confirmedRequest(steps))

    expect(withLens.calls.map((call) => call.action)).toEqual(steps)
    // And the very same actions, in the very same order, without the item.
    expect(withLens.calls.map((call) => call.action)).toEqual(
      without.calls.map((call) => call.action),
    )
    // The kinds of action are the plan's kinds — the item introduced none.
    expect([...new Set(withLens.calls.map((call) => call.action.type))].sort()).toEqual([
      'read_source',
      'read_text',
    ])
  })
})

describe("the hunt's pool is charged for what the hunt paid for", () => {
  let root = ''
  let db: Db

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'bot-boss-item-pool-'))
    db = openDatabase(path.join(root, 'arena.db'))
  })

  afterEach(async () => {
    db.close()
    if (root !== '') await rm(root, { recursive: true, force: true })
    root = ''
  })

  /** A run, as the market's runner hands it back. */
  function aRun(overrides: Partial<OrchestratedRun> = {}): OrchestratedRun {
    return {
      runId: 'run-wave',
      missionId: 'm1-price-check',
      targetUrl: 'http://127.0.0.1:3101/',
      status: 'verifying',
      startedAt: 1_700_000_000_000,
      elapsedMs: 1_000,
      actionsUsed: 7,
      budget: { maxActions: 30, maxDurationMs: 120_000 },
      stop: { reason: 'plan_complete', detail: 'the plan ran to the end' },
      outcomes: [],
      verification: {
        outcome: 'no_finding',
        summary: 'nothing was found',
        checks: [],
      },
      evidence: {
        plan: { saved: false },
        verification: { saved: false },
        logged: 0,
        refused: 0,
        items: [],
      },
      plannerMode: 'scripted',
      ...overrides,
    } as unknown as OrchestratedRun
  }

  it('does not charge the hunt for a read an item made free', async () => {
    // **The effect has to do what it says.** The lens gives "one read of the
    // document without paying an action" (D-073 §2) — so the hunt's pool
    // must not be charged for that read.
    //
    // The run performed seven actions, two of them free. The run's own bound
    // counted all seven (the run really did them); the pool pays for five.
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      now: () => 1_700_000_000_000,
      execute: async (input) => aRun({ actionsUsed: 7, actionsFree: 2, runId: input.runId }),
    })

    const prepared = market.prepare('price-one-line-total', scope)
    if (!prepared.ok) throw new Error('the probe should have been shown')
    const confirmed = await market.confirm(prepared.prepared.id, 'the player', scope)

    expect(confirmed.ok).toBe(true)
    expect(campaigns.pool(scope, campaign)).toEqual({
      total: 150,
      spent: 5,
      reserved: 0,
      remaining: 145,
    })
  })

  it('charges the hunt for every action when no item made one free', async () => {
    // The other half: a run with no item pays for everything it did, so the
    // fix above is not a discount on every wave in the hunt.
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      now: () => 1_700_000_000_000,
      execute: async (input) => aRun({ actionsUsed: 7, runId: input.runId }),
    })

    const prepared = market.prepare('price-one-line-total', scope)
    if (!prepared.ok) throw new Error('the probe should have been shown')
    const confirmed = await market.confirm(prepared.prepared.id, 'the player', scope)

    expect(confirmed.ok).toBe(true)
    expect(campaigns.pool(scope, campaign)).toEqual({
      total: 150,
      spent: 7,
      reserved: 0,
      remaining: 143,
    })
  })
})

describe('the second attempt — one failed action may be tried again', () => {
  it('tries the same action again, and the retry\'s outcome replaces the failed one', async () => {
    const { runner, calls } = fakeRunner({ outcomes: [aFailure('NOT_FOUND'), worked] })
    const plan = new PlanRunner(runner, { budget, item: theItem('second-attempt') })

    const result = await plan.run(confirmedRequest([readText]))

    // The same action, twice.
    expect(calls).toHaveLength(2)
    expect(calls[0]?.action).toEqual(calls[1]?.action)
    // One outcome per step — the retry is the step's last word, so a check
    // still reads the step it is about.
    expect(result.outcomes).toHaveLength(1)
    expect(result.outcomes[0]?.status).toBe('ok')
  })

  it('keeps both attempts in the action log', async () => {
    // The log is the truth about what happened: it holds the failure **and**
    // the retry.
    const { runner } = fakeRunner({ outcomes: [aFailure('NOT_FOUND'), worked] })
    const lines: ActionLogEntry[] = []
    const plan = new PlanRunner(runner, {
      budget,
      item: theItem('second-attempt'),
      actionLog: {
        write: async (entry) => {
          lines.push(entry)
          return true
        },
      },
    })

    await plan.run(confirmedRequest([readText]))

    expect(lines).toHaveLength(2)
    expect(lines[0]?.outcome.status).toBe('failed')
    expect(lines[1]?.outcome.status).toBe('ok')
  })

  it('spends an action for the retry — the item does not refund what was spent', async () => {
    const { runner } = fakeRunner({ outcomes: [aFailure('NOT_FOUND'), worked] })
    const plan = new PlanRunner(runner, { budget, item: theItem('second-attempt') })

    const result = await plan.run(confirmedRequest([readText]))

    expect(result.actionsUsed).toBe(2)
    expect(result.actionsFree).toBe(0)
    expect(result.itemEffect).toEqual({ kind: 'retryFailedAction', count: 1 })
  })

  it('tries a failed action again once, and no more', async () => {
    const { runner, calls } = fakeRunner({
      outcomes: [aFailure('NOT_FOUND'), aFailure('NOT_FOUND'), aFailure('NOT_FOUND')],
    })
    const plan = new PlanRunner(runner, { budget, item: theItem('second-attempt') })

    const result = await plan.run(confirmedRequest([readText, readText]))

    // The first failure was retried; the second was not — the item granted
    // one try, and the ledger is what says so.
    expect(calls).toHaveLength(3)
    expect(result.outcomes).toHaveLength(2)
    expect(result.actionsUsed).toBe(3)
  })

  it('does not try again a failure of the machinery', async () => {
    // The browser is gone. A second attempt would fail the same way, and the
    // run stops on the first one whatever it carried.
    const { runner, calls } = fakeRunner({ outcomes: [aFailure('BROWSER_CRASHED')] })
    const plan = new PlanRunner(runner, { budget, item: theItem('second-attempt') })

    const result = await plan.run(confirmedRequest([readText]))

    expect(calls).toHaveLength(1)
    expect(result.stop.reason).toBe('infra_failure')
    expect(result.itemEffect).toBeUndefined()
  })

  it('opens a blocked path again with the compass, and nothing else', async () => {
    const { runner, calls } = fakeRunner({
      outcomes: [
        { status: 'failed', actionType: 'navigate', code: 'BLOCKED', reason: 'the guard said no' },
        worked,
      ],
    })
    const plan = new PlanRunner(runner, { budget, item: theItem('compass') })

    const result = await plan.run(confirmedRequest([readText]))

    expect(calls).toHaveLength(2)
    expect(result.itemEffect).toEqual({ kind: 'retryFailedAction', count: 1 })
  })

  it('does not open anything with the compass when the run was never blocked', async () => {
    const { runner, calls } = fakeRunner({ outcomes: [aFailure('NOT_FOUND'), worked] })
    const plan = new PlanRunner(runner, { budget, item: theItem('compass') })

    const result = await plan.run(confirmedRequest([readText]))

    expect(calls).toHaveLength(1)
    expect(result.itemEffect).toBeUndefined()
  })
})

describe('the run\'s after-stage', () => {
  it('forgives one inconclusive check, and the run is no longer held back', () => {
    const finished = afterRun({
      item: forgivingItem,
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 3,
      budget,
      checks: [aCheck()],
      stopped: 'verifying',
    })

    expect(finished.itemEffect).toEqual({ kind: 'forgiveOneInconclusive', count: 1 })
    expect(finished.verification?.outcome).toBe('no_finding')
    expect(finished.status).toBe('verifying')
  })

  it('does not turn the forgiven check into a pass', () => {
    // The check is still a check nobody could judge. An item never turns a
    // value into a rule, and never makes a check into something it was not
    // (D-041, D-073 §2).
    const finished = afterRun({
      item: forgivingItem,
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 3,
      budget,
      checks: [aCheck()],
      stopped: 'verifying',
    })

    expect(finished.verification?.checks[0]?.verdict.verdict).toBe('inconclusive')
    expect(finished.verification?.checks[0]?.strength).toBe('value')
  })

  it('holds the run back without the item', () => {
    const finished = afterRun({
      item: undefined,
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 3,
      budget,
      checks: [aCheck()],
      stopped: 'verifying',
    })

    expect(finished.itemEffect).toBeUndefined()
    expect(finished.verification?.outcome).toBe('inconclusive')
    expect(finished.status).toBe('inconclusive')
  })

  it('forgives one check and no more', () => {
    const finished = afterRun({
      item: forgivingItem,
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 3,
      budget,
      checks: [aCheck({ index: 0 }), aCheck({ index: 1 })],
      stopped: 'verifying',
    })

    expect(finished.verification?.outcome).toBe('inconclusive')
    expect(finished.status).toBe('inconclusive')
  })

  it('does not forgive a failed check', () => {
    // A check that failed is a finding, and the item forgives nothing that
    // was established.
    const finished = afterRun({
      item: forgivingItem,
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 3,
      budget,
      checks: [
        aCheck({
          verdict: { verdict: 'fail', reason: 'the page said 100 and the plan wrote 420' },
          evidenceCount: 2,
          classification: 'suspected_defect',
        }),
      ],
      stopped: 'verifying',
    })

    expect(finished.verification?.outcome).toBe('finding')
    expect(finished.verification?.classification).toBe('suspected_defect')
    expect(finished.status).toBe('verifying')
  })

  it('keeps the status a run already reached', () => {
    // A run whose machinery fell over is `infra_failure` whatever its checks
    // say, and a transition that is not legal is not forced.
    const finished = afterRun({
      item: forgivingItem,
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 3,
      budget,
      checks: [aCheck()],
      stopped: 'infra_failure',
    })

    expect(finished.status).toBe('infra_failure')
  })

  it('does not forgive a check that was never made', () => {
    // A run that ran out of budget has nothing to judge, and an item may not
    // forgive a check that does not exist.
    const finished = afterRun({
      item: forgivingItem,
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 30,
      budget,
      checks: undefined,
      stopped: 'inconclusive',
    })

    expect(finished.verification).toBeUndefined()
    expect(finished.itemEffect).toBeUndefined()
    expect(finished.status).toBe('inconclusive')
  })
})

describe('an effect with nothing to act on', () => {
  it('does not forgive a check when the run found something instead', () => {
    // The forgiveness forgives an **inconclusive** check. A run that found
    // something has no inconclusive check to forgive, so the item did not
    // fire — and the report says the item did nothing rather than claiming a
    // forgiveness that never happened (rule 8: a label that can lie is worse
    // than no label).
    const finished = afterRun({
      item: forgivingItem,
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 3,
      budget,
      checks: [
        aCheck({
          verdict: { verdict: 'fail', reason: 'the page said 100 and the plan wrote 420' },
          evidenceCount: 2,
          classification: 'suspected_defect',
        }),
      ],
      stopped: 'verifying',
    })

    expect(finished.itemEffect).toBeUndefined()
    expect(finished.verification?.outcome).toBe('finding')
  })

  it('does not give a re-verification when there is nothing to prove again', () => {
    // The receipt's re-verification is of a **failed check** — a card. A run
    // whose only check could not be judged has no card, so there is nothing
    // to prove again, and the item did not fire.
    const finished = afterRun({
      item: theItem('receipt'),
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 3,
      budget,
      checks: [aCheck()],
      stopped: 'verifying',
    })

    expect(finished.itemEffect).toBeUndefined()
  })

  it('gives a re-verification when there is a card to prove again', () => {
    const finished = afterRun({
      item: theItem('receipt'),
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 3,
      budget,
      checks: [
        aCheck({
          verdict: { verdict: 'fail', reason: 'the page said 100 and the plan wrote 420' },
          evidenceCount: 2,
          classification: 'suspected_defect',
        }),
      ],
      stopped: 'verifying',
    })

    expect(finished.itemEffect).toEqual({ kind: 'freeReverify', count: 1 })
  })

  it('still gives a lead when the run was never checked', () => {
    // A run that ran out of budget found nothing, and the lead is about
    // **where to look next** — the hunt is where it is used, and the run it
    // came from needs it most.
    const finished = afterRun({
      item: theItem('accountants-eye'),
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 12,
      budget,
      checks: undefined,
      stopped: 'inconclusive',
    })

    expect(finished.itemEffect).toEqual({ kind: 'extraLeads', count: 1 })
  })
})

describe("the accountant's eye — one more clue about where the level is", () => {
  it('fires when the run found nothing and has gone far enough', () => {
    const finished = afterRun({
      item: theItem('accountants-eye'),
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 12,
      budget,
      checks: [],
      stopped: 'verifying',
    })

    expect(finished.itemEffect).toEqual({ kind: 'extraLeads', count: 1 })
  })

  it('does not fire before the run has gone far enough', () => {
    const finished = afterRun({
      item: theItem('accountants-eye'),
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 11,
      budget,
      checks: [],
      stopped: 'verifying',
    })

    expect(finished.itemEffect).toBeUndefined()
  })

  it('does not fire when the run already found something', () => {
    const finished = afterRun({
      item: theItem('accountants-eye'),
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 12,
      budget,
      checks: [
        aCheck({
          verdict: { verdict: 'fail', reason: 'the page said 100 and the plan wrote 420' },
          evidenceCount: 2,
          classification: 'suspected_defect',
        }),
      ],
      stopped: 'verifying',
    })

    expect(finished.itemEffect).toBeUndefined()
  })

  it('does not change what the run found', () => {
    // The lead is a clue for the player. It is not a finding, and it does not
    // make the run's own verdict a different one.
    const finished = afterRun({
      item: theItem('accountants-eye'),
      missionId: 'm1-price-check',
      outcomes: [],
      actionsUsed: 12,
      budget,
      checks: [aCheck({ verdict: { verdict: 'pass', reason: 'the page said 420' } })],
      stopped: 'verifying',
    })

    expect(finished.verification?.outcome).toBe('no_finding')
    expect(finished.verification?.classification).toBeUndefined()
  })
})

describe('the purse — six more actions, and the PM has not said yes', () => {
  it('is refused as a kind, whatever the run looked like', () => {
    // The bound change is refused before the condition is judged: a run that
    // met the condition perfectly still did not get the benefit.
    const finished = afterRun({
      item: theItem('purse'),
      missionId: 'm1-double-charge',
      outcomes: [],
      actionsUsed: 3,
      budget,
      checks: [],
      stopped: 'verifying',
    })

    expect(finished.itemEffect).toBeUndefined()
  })

  it('does not raise the run\'s bound', async () => {
    const { runner, calls } = fakeRunner()
    const plan = new PlanRunner(runner, {
      budget: { maxActions: 2, maxDurationMs: 120_000 },
      item: theItem('purse'),
    })

    const result = await plan.run(confirmedRequest([readText, readText, readText]))

    expect(calls).toHaveLength(2)
    expect(result.actionsUsed).toBe(2)
    expect(result.stop.reason).toBe('budget_exhausted')
    expect(result.itemEffect).toBeUndefined()
  })
})

describe('the hunt and the item\'s rows', () => {
  let root = ''
  let db: Db

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'bot-boss-item-effects-'))
    db = openDatabase(path.join(root, 'arena.db'))
  })

  afterEach(async () => {
    db.close()
    if (root !== '') await rm(root, { recursive: true, force: true })
    root = ''
  })

  /** A run's row. */
  function aRunRow(
    overrides: Partial<Parameters<typeof saveRun>[1]> = {},
  ): Parameters<typeof saveRun>[1] {
    return {
      id: 'run-1',
      targetUrl: 'http://127.0.0.1:3101/',
      status: 'verifying',
      startedAt: 1_700_000_000_000,
      actionCount: 3,
      resultSummary: 'nothing was found',
      plannerMode: 'scripted',
      stopReason: 'plan_complete',
      stopDetail: 'the plan ran to the end',
      maxActions: 30,
      elapsedMs: 1_000,
      ...overrides,
    }
  }

  /** A check's row — a value that failed. */
  function aFailedCheckRow(runId: string, index: number): StoredCheck {
    return {
      id: `${runId}-check-${index}`,
      runId,
      index,
      kind: 'amount_is',
      strength: 'value',
      verdict: 'fail',
      reason: 'the page said 100 and the plan wrote 420',
      evidenceCount: 2,
    }
  }

  it('gives the next raid\'s own hint as the extra lead', () => {
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    saveTheMission(db, 'm1-price-check')
    saveRun(
      db,
      aRunRow({
        id: 'run-price',
        personId: 'local',
        missionId: 'm1-price-check',
        campaignId: campaign.id,
        itemEffect: 'extraLeads',
        itemEffectCount: 1,
      }),
    )

    const state = campaigns.state(scope, campaign.id)
    const clue = state?.clues.find((entry) => entry.raidId === 'm1-guard-the-gate')

    // The clue is the **mission's own words** — a hint the arena had to write
    // would be a hint its author did not agree to.
    expect(clue?.hint).toBe(
      MISSIONS.find((mission) => mission.id === 'm1-guard-the-gate')?.hintTh,
    )
  })

  it('keeps one clue for a raid that already has one', () => {
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    saveTheMission(db, 'm1-price-check')
    saveTheMission(db, 'm1-guard-the-gate')
    saveRun(
      db,
      aRunRow({
        id: 'run-price',
        personId: 'local',
        missionId: 'm1-price-check',
        campaignId: campaign.id,
        itemEffect: 'extraLeads',
        itemEffectCount: 1,
      }),
    )
    // The gate has been walked and found nothing — so it has a clue of its own.
    saveRun(
      db,
      aRunRow({
        id: 'run-gate',
        personId: 'local',
        missionId: 'm1-guard-the-gate',
        campaignId: campaign.id,
      }),
    )

    const state = campaigns.state(scope, campaign.id)

    expect(
      state?.clues.filter((entry) => entry.raidId === 'm1-guard-the-gate'),
    ).toHaveLength(1)
  })

  it('gives the extra lead to a raid that already found something', () => {
    // The hunt does not hand out a clue for a raid that already gave the
    // player a finding — but the extra lead is one more clue, and it is about
    // **where to look**, not about what was found.
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    saveTheMission(db, 'm1-price-check')
    saveTheMission(db, 'm1-guard-the-gate')
    saveRun(
      db,
      aRunRow({
        id: 'run-price',
        personId: 'local',
        missionId: 'm1-price-check',
        campaignId: campaign.id,
        itemEffect: 'extraLeads',
        itemEffectCount: 1,
      }),
    )
    saveRun(
      db,
      aRunRow({
        id: 'run-gate',
        personId: 'local',
        missionId: 'm1-guard-the-gate',
        campaignId: campaign.id,
      }),
    )
    saveChecks(db, [aFailedCheckRow('run-gate', 1)])

    const state = campaigns.state(scope, campaign.id)
    const clue = state?.clues.find((entry) => entry.raidId === 'm1-guard-the-gate')

    expect(clue?.hint).toBe(
      MISSIONS.find((mission) => mission.id === 'm1-guard-the-gate')?.hintTh,
    )
  })
})

describe("the receipt — one re-verification without spending the pool", () => {
  let root = ''
  let db: Db

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'bot-boss-item-reverify-'))
    db = openDatabase(path.join(root, 'arena.db'))
  })

  afterEach(async () => {
    db.close()
    if (root !== '') await rm(root, { recursive: true, force: true })
    root = ''
  })

  /** A run, as the market's runner hands it back. */
  function aRun(overrides: Partial<OrchestratedRun> = {}): OrchestratedRun {
    return {
      runId: 'run-child',
      missionId: 'm1-price-check',
      targetUrl: 'http://127.0.0.1:3101/',
      status: 'verifying',
      startedAt: 1_700_000_000_000,
      elapsedMs: 1_000,
      actionsUsed: 3,
      budget: { maxActions: 30, maxDurationMs: 120_000 },
      stop: { reason: 'plan_complete', detail: 'the plan ran to the end' },
      outcomes: [],
      verification: {
        outcome: 'no_finding',
        summary: 'nothing was found',
        checks: [],
      },
      evidence: {
        plan: { saved: false },
        verification: { saved: false },
        logged: 0,
        refused: 0,
        items: [],
      },
      plannerMode: 'scripted',
      ...overrides,
    } as unknown as OrchestratedRun
  }

  it('proves the failed check again without spending the pool', async () => {
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    saveTheMission(db, 'm1-price-check')
    // The original run carried the receipt, and its row says so.
    saveRun(db, {
      id: 'run-original',
      personId: 'local',
      missionId: 'm1-price-check',
      campaignId: campaign.id,
      leadId: 'price-one-line-total',
      itemEffect: 'freeReverify',
      itemEffectCount: 1,
      targetUrl: 'http://127.0.0.1:3101/',
      status: 'verifying',
      startedAt: 1_700_000_000_000,
      actionCount: 5,
      resultSummary: 'nothing was found',
      plannerMode: 'scripted',
      stopReason: 'plan_complete',
      stopDetail: 'the plan ran to the end',
      maxActions: 30,
      elapsedMs: 1_000,
    })

    let child = 0
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      runId: () => `run-child-${(child += 1)}`,
      execute: async ({ plan }) => aRun({ actionsUsed: plan.steps.length }),
      persist: theRealWriter(),
    })

    const outcome = await market.reverify('run-original', 0, 'the player', scope)

    expect(outcome.ok).toBe(true)
    // The pool is whole: the item paid for the proof.
    expect(campaigns.pool(scope, campaign)).toEqual({
      total: 150,
      spent: 0,
      reserved: 0,
      remaining: 150,
    })
  })

  it('writes the effect onto the row of the run that was free', async () => {
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    saveTheMission(db, 'm1-price-check')
    saveRun(db, {
      id: 'run-original',
      personId: 'local',
      missionId: 'm1-price-check',
      campaignId: campaign.id,
      leadId: 'price-one-line-total',
      itemEffect: 'freeReverify',
      itemEffectCount: 1,
      targetUrl: 'http://127.0.0.1:3101/',
      status: 'verifying',
      startedAt: 1_700_000_000_000,
      actionCount: 5,
      resultSummary: 'nothing was found',
      plannerMode: 'scripted',
      stopReason: 'plan_complete',
      stopDetail: 'the plan ran to the end',
      maxActions: 30,
      elapsedMs: 1_000,
    })

    let child = 0
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      runId: () => `run-child-${(child += 1)}`,
      execute: async ({ plan }) => aRun({ actionsUsed: plan.steps.length }),
      persist: theRealWriter(),
    })

    await market.reverify('run-original', 0, 'the player', scope)

    // The count is read from the hunt's **own records** — the row of the run
    // that was free says which effect happened on it.
    const children = listChildRuns(db, 'run-original', scope)
    expect(children).toHaveLength(1)
    expect(children[0]?.itemEffect).toBe('freeReverify')
    expect(children[0]?.itemEffectCount).toBe(1)
  })

  it('charges the pool for the second proof — the item granted one', async () => {
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    saveTheMission(db, 'm1-price-check')
    saveRun(db, {
      id: 'run-original',
      personId: 'local',
      missionId: 'm1-price-check',
      campaignId: campaign.id,
      leadId: 'price-one-line-total',
      itemEffect: 'freeReverify',
      itemEffectCount: 1,
      targetUrl: 'http://127.0.0.1:3101/',
      status: 'verifying',
      startedAt: 1_700_000_000_000,
      actionCount: 5,
      resultSummary: 'nothing was found',
      plannerMode: 'scripted',
      stopReason: 'plan_complete',
      stopDetail: 'the plan ran to the end',
      maxActions: 30,
      elapsedMs: 1_000,
    })

    let child = 0
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      runId: () => `run-child-${(child += 1)}`,
      execute: async ({ plan }) => aRun({ actionsUsed: plan.steps.length }),
      persist: theRealWriter(),
    })

    await market.reverify('run-original', 0, 'the player', scope)
    const afterFree = campaigns.pool(scope, campaign)

    await market.reverify('run-original', 0, 'the player', scope)
    const afterPaid = campaigns.pool(scope, campaign)

    expect(afterFree.spent).toBe(0)
    // The second proof is charged: the item gave one, and the rows say so.
    expect(afterPaid.spent).toBeGreaterThan(0)
    expect(afterPaid.remaining).toBeLessThan(afterFree.remaining)
  })

  it('charges the pool for a proof whose run granted nothing', async () => {
    // A run with no item has no free proofs — the receipt is not a discount
    // on every proof in the hunt.
    const campaigns = new CampaignService({ db })
    const campaign = campaigns.start('the hunt', scope)
    saveTheMission(db, 'm1-price-check')
    saveRun(db, {
      id: 'run-original',
      personId: 'local',
      missionId: 'm1-price-check',
      campaignId: campaign.id,
      leadId: 'price-one-line-total',
      targetUrl: 'http://127.0.0.1:3101/',
      status: 'verifying',
      startedAt: 1_700_000_000_000,
      actionCount: 5,
      resultSummary: 'nothing was found',
      plannerMode: 'scripted',
      stopReason: 'plan_complete',
      stopDetail: 'the plan ran to the end',
      maxActions: 30,
      elapsedMs: 1_000,
    })

    let child = 0
    const market = new LeadMarket({
      target: DEMO_TARGET,
      campaigns,
      runId: () => `run-child-${(child += 1)}`,
      execute: async ({ plan }) => aRun({ actionsUsed: plan.steps.length }),
      persist: theRealWriter(),
    })

    await market.reverify('run-original', 0, 'the player', scope)

    expect(campaigns.pool(scope, campaign).spent).toBeGreaterThan(0)
  })

  /** The real writer, so the row the hunt reads is the row the arena wrote. */
  function theRealWriter(): PersistRun {
    return (run, plan, by, where) => {
      const result = persistRun({
        db,
        run,
        plan,
        confirmedBy: by,
        ...(where?.campaignId === undefined ? {} : { campaignId: where.campaignId }),
        ...(where?.parentRunId === undefined ? {} : { parentRunId: where.parentRunId }),
        ...(where?.leadId === undefined ? {} : { leadId: where.leadId }),
        ...(where?.personId === undefined ? {} : { personId: where.personId }),
        ...(where?.itemEffect === undefined ? {} : { itemEffect: where.itemEffect }),
      })
      return {
        saved: result.saved,
        ...(result.reason === undefined ? {} : { reason: result.reason }),
      }
    }
  }
})

describe('the effect ledger — what may be offered, and when', () => {
  /** The facts an offer is judged over, for the offers these tests make. */
  function theFacts(overrides: Partial<RunState> = {}): RunFacts {
    return factsOf({
      actionsPerformed: 12,
      budgetLeft: 18,
      findings: 0,
      checksPassed: 0,
      levelDifficulty: 'easy',
      hasFailedAction: false,
      isBlocked: false,
      ...overrides,
    })
  }

  it('refuses an effect the item does not grant', () => {
    // An item grants **one** effect. Asking for another is a question about
    // the wrong thing — and it is refused **before** anything is judged, so a
    // question about the wrong effect can never change the answer about the
    // right one.
    const offer = offerEffect({
      item: theItem('accountants-eye'),
      facts: theFacts(),
      ledger: undefined,
      kind: 'freeSourcePeek',
      moment: 'during',
    })

    expect(offer.ok).toBe(false)
    if (offer.ok) throw new Error('the offer should have been refused')
    expect(offer.reason.kind).toBe('wrongKind')
  })

  it('refuses an effect offered at the wrong moment', () => {
    // The accountant's eye is about **where to look next**, and that is known
    // only when the run is over. Offered while the run is still walking its
    // plan, it is refused: the end-of-run numbers can never decide what the
    // run found, and the mid-run numbers can never decide where to look next.
    const offer = offerEffect({
      item: theItem('accountants-eye'),
      facts: theFacts(),
      ledger: undefined,
      kind: 'extraLeads',
      moment: 'during',
    })

    expect(offer.ok).toBe(false)
    if (offer.ok) throw new Error('the offer should have been refused')
    expect(offer.reason.kind).toBe('wrongMoment')
  })

  it('counts each use of the effect, and refuses the one after the last', () => {
    // The ledger is the **only** record of what is left: each grant that is
    // used takes one of what is left, and an effect with nothing left is
    // refused rather than given again.
    const first = offerEffect({
      item: twoReadsItem,
      facts: theFacts({ actionsPerformed: 0 }),
      ledger: undefined,
      kind: 'freeSourcePeek',
      moment: 'during',
    })
    if (!first.ok) throw new Error('the first read should have been offered')
    expect(first.ledger.granted).toBe(2)
    expect(first.ledger.used).toBe(1)

    const second = offerEffect({
      item: twoReadsItem,
      facts: theFacts({ actionsPerformed: 1 }),
      ledger: first.ledger,
      kind: 'freeSourcePeek',
      moment: 'during',
    })
    if (!second.ok) throw new Error('the second read should have been offered')
    expect(second.ledger.used).toBe(2)

    const third = offerEffect({
      item: twoReadsItem,
      facts: theFacts({ actionsPerformed: 2 }),
      ledger: second.ledger,
      kind: 'freeSourcePeek',
      moment: 'during',
    })
    expect(third.ok).toBe(false)
    if (third.ok) throw new Error('the third read should have been refused')
    expect(third.reason.kind).toBe('spent')
  })
})

describe('the facts a run is judged over', () => {
  it("gives a known level the catalogue's own difficulty", () => {
    // The difficulty is the **mission's own word** — not a number anybody
    // made up, and not the item's own reading of it.
    expect(difficultyOf('m1-guard-the-gate')).toBe('medium')
    expect(difficultyOf('m1-double-charge')).toBe('hard')
  })

  it('gives an unknown level the easiest difficulty', () => {
    // The purse's six more actions are a bound change the PM has not
    // approved, and its condition is about a hard level. A level the
    // catalogue does not know must not be able to reach it by accident.
    expect(difficultyOf('not-a-mission')).toBe('easy')
    expect(difficultyOf(undefined)).toBe('easy')
  })
})

/** The mission a run points at — the row's own foreign key. */
function saveTheMission(db: Db, id: string): void {
  const mission = MISSIONS.find((candidate) => candidate.id === id)
  if (mission === undefined) throw new Error(`there is no mission ${id}`)
  saveMission(db, {
    id: mission.id,
    title: mission.titleEn,
    description: mission.successCriteria.map((criterion) => criterion.en).join(' · '),
    objective: mission.objectiveEn,
    targetType: mission.targetType,
    difficulty: mission.difficulty,
    createdAt: 0,
  })
}

describe('one mapper reads a run\'s row', () => {
  it('has exactly one place that turns a run row into a run', () => {
    // **A second mapper is a second answer to "what does this run's row
    // say?"** — and the two answers drifted.
    //
    // The hunt read its runs through its own copy of the mapper, and that
    // copy was thinner: it did not carry `person_id`, `agent_role`,
    // `team_id`, `level_id`, `item_id`, `item_effect` or
    // `item_effect_count`. So the run's item never reached the hunt, the
    // accountant's eye never became a clue, and the run's owner was dropped
    // on the way in.
    //
    // The guard is the source itself: one definition, in one place, and every
    // reader imports it.
    const definitions = sourceFiles(join(ROOT, 'src', 'db')).filter((file) =>
      /(?:^|\n)\s*(?:export\s+)?function toRun\s*\(/.test(file.text),
    )

    expect(definitions.map((file) => file.path)).toEqual(['src/db/repositories/runs.ts'])
  })

  it('gives the hunt a run that carries its item', () => {
    // The reader and the repository must answer the same question: the hunt
    // reads its runs through the one mapper, so a run's item effect is there.
    const row = {
      id: 'run-1',
      person_id: 'local',
      mission_id: 'm1-price-check',
      campaign_id: 'campaign-1',
      parent_run_id: null,
      lead_id: null,
      look_id: null,
      agent_role: null,
      team_id: null,
      level_id: null,
      item_id: 'accountants-eye',
      item_effect: 'extraLeads',
      item_effect_count: 1,
      target_url: 'http://127.0.0.1:3101/',
      status: 'verifying',
      started_at: 1,
      completed_at: null,
      action_count: 3,
      result_summary: 'nothing was found',
      planner_mode: 'scripted',
      stop_reason: 'plan_complete',
      stop_detail: 'the plan ran to the end',
      max_actions: 30,
      elapsed_ms: 1_000,
      confirmed_by: null,
      // **The objective a person wrote** (M11-T1) — null for a run that was
      // not somebody's own question ✅.
      objective: null,
    }

    const run = toRun(row)

    expect(run.itemId).toBe('accountants-eye')
    expect(run.itemEffect).toBe('extraLeads')
    expect(run.itemEffectCount).toBe(1)
    expect(run.personId).toBe('local')
  })
})

/** The root of the repository — every path below is relative to it. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** Every TypeScript file under a directory, read as text. */
function sourceFiles(root: string): { path: string; text: string }[] {
  const found: { path: string; text: string }[] = []

  const walk = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const full = join(directory, entry.name)
      if (entry.isDirectory()) {
        walk(full)
        continue
      }
      if (!entry.name.endsWith('.ts')) continue
      found.push({ path: relative(ROOT, full), text: readFileSync(full, 'utf8') })
    }
  }

  walk(root)
  return found
}
