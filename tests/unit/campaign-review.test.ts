import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { readCampaignView } from '@/db/read-campaign'
import { readRunReport } from '@/db/read-report'
import { saveCampaign } from '@/db/repositories/campaigns'
import { saveChecks } from '@/db/repositories/checks'
import { saveMission } from '@/db/repositories/missions'
import { findBugReport, saveBugReport } from '@/db/repositories/reports'
import { saveRun } from '@/db/repositories/runs'
import {
  confirmEvidence,
  judgeReview,
  rejectEvidence,
  type ReviewSubject,
} from '@/domain/campaign/accept-finding'
import { findLead } from '@/domain/campaign/leads'
import { findProof } from '@/domain/campaign/proof'
import { localScope } from '@/domain/people/scope'
import { replanForCheck } from '@/domain/plans/check-replans'
import type { StoredBugReport, StoredCheck, StoredRun } from '@/domain/reports/records'
import { CampaignService } from '@/runner/orchestrator/campaign-service'
import { LeadMarket } from '@/runner/orchestrator/lead-market'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The review (M4-T4): a person looks at a suspicion and says what it is.
 *
 * Spec §5.F says it in one line — *"never label an issue as confirmed when
 * evidence is insufficient"* — and this file is that line, proved four ways:
 *
 * 1. **The judgement is pure** (`src/domain/campaign/accept-finding.ts`). A
 *    confirmation needs a report, a proof that reproduced, and the person who
 *    approved the proof. A rejection needs the person who approved the run
 *    that raised the finding. Every refusal says why.
 * 2. **The proof is found by its shape** (`src/domain/campaign/proof.ts`) —
 *    a re-verification runs the plan's prefix and makes that one check alone.
 * 3. **The card and the action agree** (`src/db/read-campaign.ts`). The card
 *    asks the same question without a person, so a button that would be
 *    refused is never offered.
 * 4. **The report says what the person decided** — and a rule's own
 *    `verified` is not a person's decision, because no person was asked.
 *
 * Each test says which line of the implementation has to change for it to go
 * red — the mutation that proves the guard can fail at all (rule 9).
 */

/**
 * The scope these fixtures are read through (M8-T2).
 *
 * **The local operator's.** The rows below are written without a person, so
 * they belong to nobody — and on loopback the rows that belong to nobody are
 * the operator's (D-025).
 */
const scope = localScope('local')

/** The probe the review's fixtures use: one value check, at the end. */
const LEAD_ID = 'inventory-oversell-refused-by-quantity'

/** The mission that probe walks. */
const MISSION_ID = 'm1-invisible-inventory'

/**
 * The plan that probe runs, and the length of the prefix that reaches its
 * check.
 *
 * The prefix is the catalogue's own fact — the re-plan runs the steps up to
 * the one the check is about — and `check-replans.test.ts` proves that
 * computation. Here it is the **shape** that matters: a proof's budget is the
 * length of that prefix, and a run with any other budget is a wave.
 */
const PLAN = (() => {
  const lead = findLead(LEAD_ID)
  if (lead === undefined) throw new Error('the catalogue lost a probe the review needs')
  const plan = lead.build(DEMO_TARGET)
  const replanned = replanForCheck(plan, 0)
  if (!replanned.ok) throw new Error('the probe cannot be re-planned')
  return { plan, proofSteps: replanned.steps }
})()

let root = ''
let db: Db

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-review-'))
  db = openDatabase(path.join(root, 'arena.db'))
  saveMission(db, {
    id: MISSION_ID,
    title: 'The invisible inventory',
    description: 'the shop says it has four',
    objective: 'find what the shop hides',
    targetType: 'web',
    difficulty: 'medium',
    createdAt: 1_700_000_000_000,
  })
})

afterEach(async () => {
  db.close()
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

// --- the fixtures -----------------------------------------------------------

/** A campaign, so the runs below belong to a hunt. */
function aCampaign(): void {
  saveCampaign(db, {
    id: 'campaign-1',
    name: 'the first hunt',
    startedAt: 1_700_000_000_000,
    actionBudget: 150,
    actionsUsed: 0,
    actionsReserved: 0,
    status: 'active',
  })
}

/** The run that raised the finding. */
function theRaisingRun(overrides: Partial<StoredRun> = {}): StoredRun {
  const run: StoredRun = {
    id: 'run-1',
    missionId: MISSION_ID,
    campaignId: 'campaign-1',
    leadId: LEAD_ID,
    targetUrl: 'http://127.0.0.1:3101/',
    status: 'verifying',
    startedAt: 1_700_000_000_000,
    actionCount: PLAN.plan.steps.length,
    resultSummary: 'the shop refused the fifth coffee',
    plannerMode: 'scripted',
    stopReason: 'plan_complete',
    stopDetail: 'the plan ran to the end',
    maxActions: PLAN.plan.steps.length,
    elapsedMs: 1_000,
    confirmedBy: 'the tester',
    ...overrides,
  }
  saveRun(db, run)
  return run
}

/** The check that failed. */
function theFailedCheck(overrides: Partial<StoredCheck> = {}): StoredCheck {
  const check: StoredCheck = {
    id: 'check-1',
    runId: 'run-1',
    index: 1,
    kind: 'element_present',
    strength: 'value',
    verdict: 'fail',
    reason: 'the page did not say the order was refused',
    evidenceCount: 1,
    ...overrides,
  }
  saveChecks(db, [check])
  return check
}

/** The report the run filed — waiting for a person. */
function theReport(overrides: Partial<StoredBugReport> = {}): StoredBugReport {
  const report: StoredBugReport = {
    id: 'report-1',
    runId: 'run-1',
    title: 'The shop did not refuse the fifth coffee',
    description: 'the page did not say the order was refused',
    severity: 'medium',
    confidence: 0.4,
    verificationStatus: 'needs_review',
    reproductionSteps: [],
    expectedBehavior: 'the page says the order was refused',
    actualBehavior: 'the page did not say the order was refused',
    evidenceIds: [],
    createdAt: 1_700_000_001_000,
    ...overrides,
  }
  saveBugReport(db, report)
  return report
}

/**
 * The proof: a second run of the same check, from a clean shop, that failed
 * again.
 */
function theProof(overrides: Partial<StoredRun> = {}): StoredRun {
  const proof: StoredRun = {
    id: 'run-2',
    missionId: MISSION_ID,
    campaignId: 'campaign-1',
    leadId: LEAD_ID,
    parentRunId: 'run-1',
    targetUrl: 'http://127.0.0.1:3101/',
    status: 'verifying',
    startedAt: 1_700_000_002_000,
    actionCount: PLAN.proofSteps,
    resultSummary: 'the shop refused the fifth coffee again',
    plannerMode: 'scripted',
    stopReason: 'plan_complete',
    stopDetail: 'the plan ran to the end',
    maxActions: PLAN.proofSteps,
    elapsedMs: 900,
    confirmedBy: 'the witness',
    ...overrides,
  }
  saveRun(db, proof)
  saveChecks(db, [
    {
      id: 'check-2',
      runId: 'run-2',
      index: 1,
      kind: 'element_present',
      strength: 'value',
      verdict: 'fail',
      reason: 'the page did not say the order was refused',
      evidenceCount: 1,
    },
  ])
  return proof
}

/** A hunt with a finding, a proof, and nothing decided. */
function aHuntUnderReview(): void {
  aCampaign()
  theRaisingRun()
  theFailedCheck()
  theReport()
  theProof()
}

/** The market, over the temporary database. */
function aMarket(): LeadMarket {
  const campaigns = new CampaignService({ db, now: () => 1_700_000_000_000 })
  return new LeadMarket({ target: DEMO_TARGET, campaigns, now: () => 1_700_000_000_000 })
}

// --- the judgement ----------------------------------------------------------

describe('the judgement', () => {
  it('refuses a confirmation when nothing was filed about the finding', () => {
    // Mutation: `confirmEvidence` returning ok without a report makes this red.
    const evidence = confirmEvidence({ proof: { verdict: 'fail' } })

    expect(evidence.ok).toBe(false)
    if (evidence.ok) return
    expect(evidence.code).toBe('NO_REPORT')
  })

  it('refuses a confirmation when the suspicion has not been proved again', () => {
    // Mutation: `confirmEvidence` dropping the NO_PROOF check makes this red.
    const evidence = confirmEvidence({
      report: { verificationStatus: 'needs_review' },
    })

    expect(evidence.ok).toBe(false)
    if (evidence.ok) return
    expect(evidence.code).toBe('NO_PROOF')
  })

  it('refuses a confirmation when the second run did not reproduce it', () => {
    // Mutation: `confirmEvidence` accepting any proof makes this red — a
    // proof that passed says the shop did not do it again.
    const evidence = confirmEvidence({
      report: { verificationStatus: 'needs_review' },
      proof: { verdict: 'pass' },
    })

    expect(evidence.ok).toBe(false)
    if (evidence.ok) return
    expect(evidence.code).toBe('NOT_REPRODUCED')
  })

  it('refuses a confirmation when the proof could not be judged', () => {
    // Mutation: `confirmEvidence` accepting 'inconclusive' as a reproduction
    // makes this red — "we do not know" is not "it happened again" (D-037).
    const evidence = confirmEvidence({
      report: { verificationStatus: 'needs_review' },
      proof: { verdict: 'inconclusive' },
    })

    expect(evidence.ok).toBe(false)
    if (evidence.ok) return
    expect(evidence.code).toBe('NOT_REPRODUCED')
  })

  it('confirms a suspicion that was proved again', () => {
    const evidence = confirmEvidence({
      report: { verificationStatus: 'needs_review' },
      proof: { verdict: 'fail' },
    })

    expect(evidence.ok).toBe(true)
  })

  it('refuses a second decision on a finding that has already been decided', () => {
    // Mutation: `confirmEvidence` dropping the ALREADY_VERIFIED check makes
    // this red — a decision that could be taken twice is not a decision.
    const evidence = confirmEvidence({
      report: { verificationStatus: 'verified' },
      proof: { verdict: 'fail' },
    })

    expect(evidence.ok).toBe(false)
    if (evidence.ok) return
    expect(evidence.code).toBe('ALREADY_VERIFIED')
  })

  it('refuses a rejection when nobody is recorded as having approved the run', () => {
    // Mutation: `rejectEvidence` dropping the raisedBy check makes this red —
    // the person who owns the first word about a finding is the one who may
    // say it is not a bug.
    const evidence = rejectEvidence({ report: { verificationStatus: 'needs_review' } })

    expect(evidence.ok).toBe(false)
    if (evidence.ok) return
    expect(evidence.code).toBe('NOT_THE_APPROVER')
  })

  it('refuses a decision that names nobody', () => {
    // Mutation: `judgeReview` accepting an empty name makes this red.
    const judged = judgeReview({
      decision: 'reject',
      by: '   ',
      subject: {
        report: { verificationStatus: 'needs_review' },
        raisedBy: 'the tester',
      },
    })

    expect(judged.ok).toBe(false)
    if (judged.ok) return
    expect(judged.code).toBe('NO_NAME')
  })

  it('refuses a rejection from somebody who did not approve the run', () => {
    // Mutation: `judgeReview` dropping the name comparison makes this red.
    const judged = judgeReview({
      decision: 'reject',
      by: 'somebody else',
      subject: {
        report: { verificationStatus: 'needs_review' },
        raisedBy: 'the tester',
      },
    })

    expect(judged.ok).toBe(false)
    if (judged.ok) return
    expect(judged.code).toBe('NOT_THE_APPROVER')
    // And the reason says who may.
    expect(judged.reason).toContain('the tester')
  })

  it('refuses a confirmation from somebody who did not approve the proof', () => {
    // Mutation: `judgeReview` accepting any name for a confirmation makes
    // this red — a person cannot sign for a proof they did not watch.
    const judged = judgeReview({
      decision: 'accept',
      by: 'the tester',
      subject: {
        report: { verificationStatus: 'needs_review' },
        proof: { verdict: 'fail', confirmedBy: 'the witness' },
      },
    })

    expect(judged.ok).toBe(false)
    if (judged.ok) return
    expect(judged.code).toBe('NOT_THE_APPROVER')
    expect(judged.reason).toContain('the witness')
  })

  it('accepts a rejection from the person who approved the run', () => {
    const judged = judgeReview({
      decision: 'reject',
      by: 'the tester',
      subject: {
        report: { verificationStatus: 'needs_review' },
        raisedBy: 'the tester',
      },
    })

    expect(judged).toEqual({ ok: true, status: 'rejected' })
  })

  it('accepts a confirmation from the person who approved the proof', () => {
    const judged = judgeReview({
      decision: 'accept',
      by: 'the witness',
      subject: {
        report: { verificationStatus: 'needs_review' },
        proof: { verdict: 'fail', confirmedBy: 'the witness' },
      },
    })

    expect(judged).toEqual({ ok: true, status: 'verified' })
  })
})

/**
 * The refusals, one by one.
 *
 * Every refusal code this module names is a **decision the arena makes**, and
 * a decision nobody can see being made is a decision that cannot be checked.
 *
 * These tests exist because the codes were written before the tests were: five
 * of the ten refusal codes had no test of their own, so dropping the guard
 * behind any of them left the suite green — a check that cannot fail (rule 9).
 */
describe('the refusals', () => {
  it('refuses a confirmation when a person has already rejected the finding', () => {
    // Mutation: `confirmEvidence` dropping the ALREADY_REJECTED check makes
    // this red — a rejected finding cannot then be confirmed, or a decision
    // could be taken back and forth.
    const evidence = confirmEvidence({
      report: { verificationStatus: 'rejected' },
      proof: { verdict: 'fail' },
    })

    expect(evidence.ok).toBe(false)
    if (evidence.ok) return
    expect(evidence.code).toBe('ALREADY_REJECTED')
  })

  it('refuses a confirmation when the finding is not waiting for a person', () => {
    // Mutation: `confirmEvidence` dropping the NOT_A_SUSPICION check makes
    // this red — only a suspicion is something a person may conclude.
    const evidence = confirmEvidence({
      report: { verificationStatus: 'unverified' },
      proof: { verdict: 'fail' },
    })

    expect(evidence.ok).toBe(false)
    if (evidence.ok) return
    expect(evidence.code).toBe('NOT_A_SUSPICION')
  })

  it('refuses a rejection when nothing was filed about the finding', () => {
    // Mutation: `rejectEvidence` dropping the NO_REPORT check makes this red —
    // there is nothing to reject if nothing was filed.
    const evidence = rejectEvidence({ raisedBy: 'the tester' })

    expect(evidence.ok).toBe(false)
    if (evidence.ok) return
    expect(evidence.code).toBe('NO_REPORT')
  })

  it('refuses a rejection of a finding that is already confirmed', () => {
    // Mutation: `rejectEvidence` dropping the ALREADY_VERIFIED check makes
    // this red — a confirmed finding is not the rejecter's to undo.
    const evidence = rejectEvidence({
      report: { verificationStatus: 'verified' },
      raisedBy: 'the tester',
    })

    expect(evidence.ok).toBe(false)
    if (evidence.ok) return
    expect(evidence.code).toBe('ALREADY_VERIFIED')
  })

  it('refuses a rejection of a finding a person has already rejected', () => {
    // Mutation: `rejectEvidence` dropping the ALREADY_REJECTED check makes
    // this red — a decision that could be taken back and forth is not a
    // decision.
    const evidence = rejectEvidence({
      report: { verificationStatus: 'rejected' },
      raisedBy: 'the tester',
    })

    expect(evidence.ok).toBe(false)
    if (evidence.ok) return
    expect(evidence.code).toBe('ALREADY_REJECTED')
  })

  it('refuses a rejection of a finding that is not waiting for a person', () => {
    // Mutation: `rejectEvidence` dropping the NOT_A_SUSPICION check makes this
    // red — only a suspicion is something a person may say is not a bug.
    const evidence = rejectEvidence({
      report: { verificationStatus: 'unverified' },
      raisedBy: 'the tester',
    })

    expect(evidence.ok).toBe(false)
    if (evidence.ok) return
    expect(evidence.code).toBe('NOT_A_SUSPICION')
  })

  it('refuses a confirmation when nobody approved the proof', () => {
    // Mutation: `judgeReview` accepting a proof with no approver makes this
    // red — a confirmation is a person's word, and an unowned proof has none.
    const judged = judgeReview({
      decision: 'accept',
      by: 'the tester',
      subject: {
        report: { verificationStatus: 'needs_review' },
        proof: { verdict: 'fail' },
      },
    })

    expect(judged.ok).toBe(false)
    if (judged.ok) return
    expect(judged.code).toBe('NOT_THE_APPROVER')
    expect(judged.reason).toContain('nobody did')
  })
})

// --- the proof --------------------------------------------------------------

describe('the proof', () => {
  const subject: ReviewSubject = {
    report: { verificationStatus: 'needs_review' },
    proof: { verdict: 'fail' },
  }

  it('is the child run whose budget is the prefix and whose one check is the same', () => {
    // Mutation: `findProof` dropping the budget rule makes this red — a wave
    // is a child run too, and a wave is not a proof.
    const proof = findProof({
      runId: 'run-1',
      expectedSteps: PLAN.proofSteps,
      expectedKind: 'element_present',
      runs: [
        {
          id: 'run-2',
          parentRunId: 'run-1',
          maxActions: PLAN.proofSteps,
          startedAt: 2,
          confirmedBy: 'the witness',
        },
      ],
      checks: [{ runId: 'run-2', kind: 'element_present', verdict: 'fail' }],
    })

    expect(proof?.runId).toBe('run-2')
    expect(proof?.confirmedBy).toBe('the witness')
    expect(confirmEvidence(subject).ok).toBe(true)
  })

  it('is not a wave — a run with a different budget is not a proof', () => {
    // Mutation: `findProof` dropping the budget comparison makes this red.
    const proof = findProof({
      runId: 'run-1',
      expectedSteps: PLAN.proofSteps,
      expectedKind: 'element_present',
      runs: [
        {
          id: 'run-wave',
          parentRunId: 'run-1',
          maxActions: PLAN.proofSteps + 3,
          startedAt: 2,
          confirmedBy: 'the witness',
        },
      ],
      checks: [{ runId: 'run-wave', kind: 'element_present', verdict: 'fail' }],
    })

    expect(proof).toBeUndefined()
  })

  it('is not a run that made more than one check', () => {
    // Mutation: `findProof` dropping the "one check alone" rule makes this
    // red — a proof carries the check it is about and nothing else.
    const proof = findProof({
      runId: 'run-1',
      expectedSteps: PLAN.proofSteps,
      expectedKind: 'element_present',
      runs: [
        {
          id: 'run-2',
          parentRunId: 'run-1',
          maxActions: PLAN.proofSteps,
          startedAt: 2,
        },
      ],
      checks: [
        { runId: 'run-2', kind: 'element_present', verdict: 'fail' },
        { runId: 'run-2', kind: 'text_is', verdict: 'pass' },
      ],
    })

    expect(proof).toBeUndefined()
  })

  it('is not a run that proved something else', () => {
    // Mutation: `findProof` dropping the kind comparison makes this red — the
    // second run has to be *this* check again, not a check of another kind
    // that happened to have the same budget. A proof of another kind proves
    // nothing about this one.
    const proof = findProof({
      runId: 'run-1',
      expectedSteps: PLAN.proofSteps,
      expectedKind: 'element_present',
      runs: [
        {
          id: 'run-2',
          parentRunId: 'run-1',
          maxActions: PLAN.proofSteps,
          startedAt: 2,
          confirmedBy: 'the witness',
        },
      ],
      checks: [{ runId: 'run-2', kind: 'text_is', verdict: 'fail' }],
    })

    expect(proof).toBeUndefined()
  })

  it('is not a run that follows nothing', () => {
    // Mutation: `findProof` dropping the parent rule makes this red — a run
    // that is not a child of the run being proved is not its proof, however
    // many actions it was allowed and whatever check it made.
    const proof = findProof({
      runId: 'run-1',
      expectedSteps: PLAN.proofSteps,
      expectedKind: 'element_present',
      runs: [
        {
          id: 'run-elsewhere',
          maxActions: PLAN.proofSteps,
          startedAt: 2,
          confirmedBy: 'the witness',
        },
      ],
      checks: [{ runId: 'run-elsewhere', kind: 'element_present', verdict: 'fail' }],
    })

    expect(proof).toBeUndefined()
  })

  it('is the latest one — a finding that stopped reproducing is not a finding', () => {
    // Mutation: `findProof` taking the oldest candidate makes this red.
    const proof = findProof({
      runId: 'run-1',
      expectedSteps: PLAN.proofSteps,
      expectedKind: 'element_present',
      runs: [
        { id: 'run-old', parentRunId: 'run-1', maxActions: PLAN.proofSteps, startedAt: 1 },
        { id: 'run-new', parentRunId: 'run-1', maxActions: PLAN.proofSteps, startedAt: 9 },
      ],
      checks: [
        { runId: 'run-old', kind: 'element_present', verdict: 'fail' },
        { runId: 'run-new', kind: 'element_present', verdict: 'pass' },
      ],
    })

    expect(proof?.runId).toBe('run-new')
    expect(proof?.verdict).toBe('pass')
  })
})

// --- the card ---------------------------------------------------------------

describe('the card', () => {
  it('offers a confirmation only when the evidence is there', () => {
    // Mutation: `describeCard` ignoring the proof makes this red — a button
    // that would be refused is worse than no button.
    aCampaign()
    theRaisingRun()
    theFailedCheck()
    theReport()

    const view = readCampaignView(db, 'campaign-1', scope, DEMO_TARGET)
    const card = view?.cards[0]

    expect(card?.canConfirm).toBe(false)
    // **Both languages** ✅ ✅ — the room draws one language at a time ✅ ✅
    // (D-159 ✅ ✅) ⇒ a reason that carried only the English ✅ ✅ ⚠️ ✅
    // would show a Thai player a sentence they cannot read ✅ ✅ ⚠️ ✅.
    expect(card?.whyNot?.en).toContain('not been proved again')
    expect(card?.whyNot?.th, 'the reason has no Thai').not.toBe('')
  })

  it('offers a confirmation once the suspicion has been proved again', () => {
    // Mutation: `describeCard` dropping the proof makes this red.
    aHuntUnderReview()

    const view = readCampaignView(db, 'campaign-1', scope, DEMO_TARGET)
    const card = view?.cards[0]

    expect(card?.canConfirm).toBe(true)
    expect(card?.whyNot).toBeUndefined()
    expect(card?.proofRunId).toBe('run-2')
    expect(card?.proofApprovedBy).toBe('the witness')
  })

  it('offers a rejection to the person who approved the run', () => {
    // Mutation: `describeCard` dropping `raisedBy` makes this red.
    aHuntUnderReview()

    const view = readCampaignView(db, 'campaign-1', scope, DEMO_TARGET)

    expect(view?.cards[0]?.canReject).toBe(true)
  })

  it('says a card whose probe is not sold any more cannot be proved again', () => {
    // Mutation: `describeCard` always saying a card can be proved makes this
    // red — the plan is rebuilt from the catalogue, and the catalogue has no
    // plan for a probe it no longer sells.
    aCampaign()
    theRaisingRun({ leadId: undefined })
    theFailedCheck()
    theReport()

    const view = readCampaignView(db, 'campaign-1', scope, DEMO_TARGET)

    expect(view?.cards[0]?.canProveAgain).toBe(false)
  })

  it('offers a rejection only to the person who approved the run', () => {
    // Mutation: `describeCard` ignoring the rejection's own judgement makes
    // this red — a button that would be refused is worse than no button, and
    // nobody is recorded as having approved this run.
    aCampaign()
    theRaisingRun({ confirmedBy: undefined })
    theFailedCheck()
    theReport()

    const view = readCampaignView(db, 'campaign-1', scope, DEMO_TARGET)

    expect(view?.cards[0]?.canReject).toBe(false)
  })

  it('says a card about another check cannot change the report', () => {
    // Mutation: `isReportSubject` always true makes this red — a run files
    // one report, and the report is about its strongest failure.
    aCampaign()
    theRaisingRun()
    theFailedCheck({ index: 1 })
    saveChecks(db, [
      {
        id: 'check-2',
        runId: 'run-1',
        index: 2,
        kind: 'amounts_match',
        strength: 'rule',
        verdict: 'fail',
        reason: 'the total does not match the lines',
        evidenceCount: 1,
      },
    ])
    theReport()

    const view = readCampaignView(db, 'campaign-1', scope, DEMO_TARGET)
    const card = view?.cards.find((entry) => entry.checkIndex === 0)

    // The rule is the stronger failure, so the report is about **it** — and
    // the value card cannot change it.
    expect(card?.whyNot?.en).toContain('another check')
    expect(card?.whyNot?.th, 'the reason has no Thai').not.toBe('')
    expect(card?.canConfirm).toBe(false)
  })
})

// --- the action -------------------------------------------------------------

describe('the review action', () => {
  it('refuses a decision about a check the report is not about', async () => {
    // Mutation: `LeadMarket.review` dropping the NOT_THE_FINDING check makes
    // this red — a decision would write to a report about another check.
    aCampaign()
    theRaisingRun()
    theFailedCheck({ index: 1 })
    saveChecks(db, [
      {
        id: 'check-2',
        runId: 'run-1',
        index: 2,
        kind: 'amounts_match',
        strength: 'rule',
        verdict: 'fail',
        reason: 'the total does not match the lines',
        evidenceCount: 1,
      },
    ])
    theReport()

    const outcome = await aMarket().review({
      runId: 'run-1',
      checkIndex: 0,
      decision: 'accept',
      by: 'the witness',
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NOT_THE_FINDING')
  })

  it('refuses a decision about a check that did not fail', async () => {
    // Mutation: `LeadMarket.review` dropping the `verdict !== 'fail'` check
    // makes this red — a check that passed found nothing, so there is
    // nothing for a person to conclude about it.
    aCampaign()
    theRaisingRun()
    theFailedCheck({ verdict: 'pass' })
    theReport()

    const outcome = await aMarket().review({
      runId: 'run-1',
      checkIndex: 0,
      decision: 'accept',
      by: 'the witness',
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_FINDING')
    expect(outcome.reason).toContain('did not fail')
    // And nothing was written.
    expect(findBugReport(db, 'run-1')?.verificationStatus).toBe('needs_review')
  })

  it('refuses a decision about a check the run does not have', async () => {
    // Mutation: `LeadMarket.review` dropping the missing-check check makes
    // this red — a decision about a check that was never made would be a
    // decision about nothing.
    aCampaign()
    theRaisingRun()
    theFailedCheck()
    theReport()

    const outcome = await aMarket().review({
      runId: 'run-1',
      checkIndex: 5,
      decision: 'accept',
      by: 'the witness',
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_FINDING')
    expect(outcome.reason).toContain('no check number 6')
  })

  it('refuses a decision about a run that is not part of a hunt', async () => {
    // Mutation: `LeadMarket.review` dropping the campaign check makes this
    // red — a finding of a lone mission is not a finding of the hunt, and
    // the hunt's report is a different thing.
    aCampaign()
    theRaisingRun({ campaignId: undefined })
    theFailedCheck()
    theReport()

    const outcome = await aMarket().review({
      runId: 'run-1',
      checkIndex: 0,
      decision: 'accept',
      by: 'the witness',
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_FINDING')
    expect(outcome.reason).toContain('no finding of that run')
  })

  it('writes the confirmation into the report', async () => {
    // Mutation: `setReportVerification` not being called makes this red.
    aHuntUnderReview()

    const outcome = await aMarket().review({
      runId: 'run-1',
      checkIndex: 0,
      decision: 'accept',
      by: 'the witness',
    })

    expect(outcome).toEqual({ ok: true, status: 'verified' })
    expect(findBugReport(db, 'run-1')?.verificationStatus).toBe('verified')
  })

  it('writes the rejection into the report', async () => {
    // Mutation: the decision not being written makes this red.
    aHuntUnderReview()

    const outcome = await aMarket().review({
      runId: 'run-1',
      checkIndex: 0,
      decision: 'reject',
      by: 'the tester',
    })

    expect(outcome).toEqual({ ok: true, status: 'rejected' })
    expect(findBugReport(db, 'run-1')?.verificationStatus).toBe('rejected')
  })

  it('refuses a decision from somebody who is not the one who may decide', async () => {
    // Mutation: `LeadMarket.review` not asking the judge makes this red.
    aHuntUnderReview()

    const outcome = await aMarket().review({
      runId: 'run-1',
      checkIndex: 0,
      decision: 'accept',
      by: 'the tester',
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NOT_THE_APPROVER')
    // And nothing was written.
    expect(findBugReport(db, 'run-1')?.verificationStatus).toBe('needs_review')
  })
})

// --- the report -------------------------------------------------------------

describe('the report', () => {
  it('says a person confirmed the finding, and names them', async () => {
    // Mutation: `buildRunReport` ignoring the stored decision makes this red
    // — the page would still read `needs_review` after the person decided.
    aHuntUnderReview()
    await aMarket().review({
      runId: 'run-1',
      checkIndex: 0,
      decision: 'accept',
      by: 'the witness',
    })

    const report = readRunReport(db, 'run-1', scope, DEMO_TARGET)

    expect(report?.finding?.verificationStatus).toBe('verified')
    expect(report?.finding?.reviewNote).toContain('A person looked at the evidence')
    expect(report?.finding?.reviewedBy).toBe('the witness')
  })

  it('says a person rejected the finding, and names them', async () => {
    // Mutation: the rejection being dropped makes this red.
    aHuntUnderReview()
    await aMarket().review({
      runId: 'run-1',
      checkIndex: 0,
      decision: 'reject',
      by: 'the tester',
    })

    const report = readRunReport(db, 'run-1', scope, DEMO_TARGET)

    expect(report?.finding?.verificationStatus).toBe('rejected')
    expect(report?.finding?.reviewNote).toContain('not a bug')
    expect(report?.finding?.reviewedBy).toBe('the tester')
  })

  it('does not call a rule’s own verdict a person’s decision', () => {
    // Mutation: the review being applied to any `verified` makes this red —
    // a rule is verified by the target contradicting itself, and no person
    // was asked.
    aCampaign()
    theRaisingRun()
    theFailedCheck({ kind: 'amounts_match', strength: 'rule' })
    theReport({ verificationStatus: 'verified' })

    const report = readRunReport(db, 'run-1', scope, DEMO_TARGET)

    expect(report?.finding?.verificationStatus).toBe('verified')
    expect(report?.finding?.reviewNote).toBeUndefined()
    expect(report?.finding?.reviewedBy).toBeUndefined()
  })

  it('says nothing about a review while the finding is still waiting', () => {
    // Mutation: a review being invented out of nothing makes this red.
    aHuntUnderReview()

    const report = readRunReport(db, 'run-1', scope, DEMO_TARGET)

    expect(report?.finding?.verificationStatus).toBe('needs_review')
    expect(report?.finding?.reviewNote).toBeUndefined()
  })
})
