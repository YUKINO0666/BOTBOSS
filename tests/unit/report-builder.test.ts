import { describe, expect, it } from 'vitest'

import { buildBugReport, buildRunReport } from '@/domain/reports/build-report'
import type { StoredCheck, StoredMission, StoredRun, StoredStep } from '@/domain/reports/records'

/**
 * The report, built from the records (M5-T3).
 *
 * The rule under test is the PM's: **a report is generated from structured
 * records only.** So these tests do two things:
 *
 * 1. They show that every field of the report comes from a record or from a
 *    table in the code — by changing a record and watching the report change
 *    with it, and by checking the report's sentences against the vocabulary
 *    the code holds.
 * 2. They show that the report **cannot say more than the run knows**: a
 *    clean run has no finding, a suspected defect stays a suspected defect,
 *    and a blocked run says the target was never touched.
 */

const mission: StoredMission = {
  id: 'm1-price-check',
  title: 'The Price is Right',
  description: 'the price mission',
  objective: 'check whether the total shown is the total paid',
  targetType: 'demo',
  difficulty: 'easy',
  createdAt: 1_700_000_000_000,
}

const run: StoredRun = {
  id: 'run-1',
  missionId: 'm1-price-check',
  targetUrl: 'http://127.0.0.1:3101/cart',
  status: 'verifying',
  startedAt: 1_700_000_000_000,
  completedAt: 1_700_000_001_000,
  actionCount: 7,
  resultSummary: "the page's total was ฿823.90 but the lines above it add up to ฿873.90",
  plannerMode: 'scripted',
  stopReason: 'plan_complete',
  stopDetail: 'the plan ran out of actions after 7',
  maxActions: 30,
  elapsedMs: 1_000,
  confirmedBy: 'the project',
}

const steps: StoredStep[] = [
  {
    id: 'step-1',
    runId: 'run-1',
    sequence: 1,
    agentRole: 'runner',
    actionType: 'navigate',
    sanitizedActionInput: '{"type":"navigate","url":"http://127.0.0.1:3101/cart"}',
    status: 'ok',
    actualOutcome: 'ended at http://127.0.0.1:3101/cart',
    durationMs: 40,
  },
  {
    id: 'step-2',
    runId: 'run-1',
    sequence: 2,
    agentRole: 'runner',
    actionType: 'read_text',
    sanitizedActionInput: '{"type":"read_text","selector":"#total"}',
    status: 'ok',
    actualOutcome: 'read "823.90"',
    durationMs: 12,
  },
  {
    id: 'step-3',
    runId: 'run-1',
    sequence: 3,
    agentRole: 'runner',
    actionType: 'fill',
    sanitizedActionInput:
      '{"type":"fill","selector":"#password","typed":{"length":18,"fingerprint":"a1b2c3d4e5f60718"}}',
    status: 'ok',
  },
]

const ruleCheck: StoredCheck = {
  id: 'check-1',
  runId: 'run-1',
  index: 1,
  kind: 'amounts_match',
  strength: 'rule',
  verdict: 'fail',
  reason: "the page's total was ฿823.90 but the lines above it add up to ฿873.90",
  evidenceCount: 3,
}

const valueCheck: StoredCheck = {
  id: 'check-2',
  runId: 'run-1',
  index: 2,
  kind: 'text_is',
  strength: 'value',
  verdict: 'fail',
  reason: 'step 2 read "wrong", which is not the text the plan expected',
  evidenceCount: 1,
}

const passingCheck: StoredCheck = {
  id: 'check-3',
  runId: 'run-1',
  index: 3,
  kind: 'element_present',
  strength: 'value',
  verdict: 'pass',
  reason: 'step 1 found the element it named',
  evidenceCount: 1,
}

describe('the report, built from the records', () => {
  it('takes every field from a record', () => {
    const report = buildRunReport({ run, mission, steps, checks: [ruleCheck], evidence: [] })

    expect(report.runId).toBe('run-1')
    expect(report.missionId).toBe('m1-price-check')
    expect(report.objective).toBe('check whether the total shown is the total paid')
    expect(report.runStatus).toBe('verifying')
    expect(report.plannerMode).toBe('scripted')
    expect(report.resultSummary).toBe(run.resultSummary)
    expect(report.stopReason).toBe('plan_complete')
    expect(report.actionCount).toBe(7)
    expect(report.maxActions).toBe(30)
    expect(report.confirmedBy).toBe('the project')
  })

  it('shows the steps as a reader can follow them', () => {
    const report = buildRunReport({ run, mission, steps, checks: [ruleCheck], evidence: [] })

    expect(report.steps).toHaveLength(3)
    expect(report.steps[0]?.action).toBe('navigate to http://127.0.0.1:3101/cart')
    expect(report.steps[1]?.action).toBe('read the text of #total')
    expect(report.steps[1]?.outcome).toBe('read "823.90"')
    // A step that typed something says how much went in and nothing else.
    expect(report.steps[2]?.action).toBe('fill #password with 18 characters (not shown)')
    expect(report.steps[2]?.action).not.toContain('a1b2c3d4e5f60718')
  })

  it('builds a finding out of the check that failed', () => {
    const report = buildRunReport({ run, mission, steps, checks: [ruleCheck], evidence: [] })
    const finding = report.finding

    expect(finding).toBeDefined()
    // The title is the target's own words, and only the first letter changes.
    expect(finding?.title).toBe("The page's total was ฿823.90 but the lines above it add up to ฿873.90")
    expect(finding?.actualBehavior).toBe(ruleCheck.reason)
    // The expectation is the check kind's own words, not the plan's text.
    expect(finding?.expectedBehavior).toBe('the total equals the sum of the lines above it')
    expect(finding?.checkId).toBe('check-1')
    expect(finding?.checkKind).toBe('amounts_match')
  })

  it('calls a failed rule a confirmed failure and a failed value a suspected defect', () => {
    const rule = buildRunReport({ run, mission, steps, checks: [ruleCheck], evidence: [] })
    const value = buildRunReport({ run, mission, steps, checks: [valueCheck], evidence: [] })

    expect(rule.finding?.classification).toBe('confirmed_failure')
    expect(rule.finding?.verificationStatus).toBe('verified')
    expect(rule.finding?.confidence).toBe(1)
    expect(rule.status).toBe('confirmed_failure')

    expect(value.finding?.classification).toBe('suspected_defect')
    expect(value.finding?.verificationStatus).toBe('needs_review')
    expect(value.finding?.confidence).toBeLessThan(0.8)
    expect(value.status).toBe('suspected_defect')
  })

  it('does not call a rule’s own verdict a person’s decision', () => {
    // Mutation: `buildFinding` applying a decision to a finding that was not
    // waiting for a person makes this red — a rule is verified by the target
    // contradicting itself, and no person was asked, so a report that said
    // "a person looked at the evidence" would be claiming something nobody
    // did.
    //
    // The decision is handed to the builder **directly**. The reading layer
    // refuses to attach a decision to a finding that was not waiting for one
    // (`readReview`), so a test that goes through the database cannot tell
    // the two guards apart — the same shape of hole D-047 found in the
    // planner's mapping, where the project schema refused what the mapping
    // also refused. The guard that decides what a report *says* is proved
    // here, where it lives.
    const report = buildRunReport({
      run,
      mission,
      steps,
      checks: [ruleCheck],
      evidence: [],
      review: { status: 'rejected', by: 'the tester' },
    })

    expect(report.finding?.verificationStatus).toBe('verified')
    expect(report.finding?.reviewNote).toBeUndefined()
    expect(report.finding?.reviewedBy).toBeUndefined()
  })

  it('takes the strongest failure, and a rule beats a value', () => {
    const report = buildRunReport({
      run,
      mission,
      steps,
      checks: [valueCheck, ruleCheck, passingCheck],
      evidence: [],
    })

    expect(report.finding?.checkId).toBe('check-1')
    expect(report.finding?.classification).toBe('confirmed_failure')
  })

  it('has no finding for a run that found nothing', () => {
    const report = buildRunReport({ run, mission, steps, checks: [passingCheck], evidence: [] })

    expect(report.finding).toBeUndefined()
    expect(report.status).toBe('passed')
    expect(report.nextStep).toContain('Nothing was found')
    expect(buildBugReport({ id: 'report-1', report, createdAt: 1 })).toBeUndefined()
  })

  it('says the target was never judged when the run never reached it', () => {
    const blocked = buildRunReport({
      run: { ...run, status: 'blocked', stopReason: 'blocked', stopDetail: 'the plan was not confirmed' },
      mission,
      steps: [],
      checks: [],
      evidence: [],
    })

    expect(blocked.status).toBe('blocked')
    expect(blocked.finding).toBeUndefined()
    expect(blocked.nextStep).toContain('refused before it touched the target')
  })

  it('does not blame the target for the run’s own machinery failing', () => {
    const failed = buildRunReport({
      run: { ...run, status: 'infra_failure', stopReason: 'infra_failure' },
      mission,
      steps: [],
      checks: [],
      evidence: [],
    })

    expect(failed.status).toBe('infrastructure_failure')
    expect(failed.finding).toBeUndefined()
    expect(failed.nextStep).toContain('Nothing on this page says anything about the target')
  })

  it('follows the records: change a reason and the report changes with it', () => {
    const before = buildRunReport({ run, mission, steps, checks: [ruleCheck], evidence: [] })
    const after = buildRunReport({
      run,
      mission,
      steps,
      checks: [{ ...ruleCheck, reason: 'the page said something else entirely' }],
      evidence: [],
    })

    expect(before.finding?.title).not.toBe(after.finding?.title)
    expect(after.finding?.title).toBe('The page said something else entirely')
    expect(after.finding?.actualBehavior).toBe('the page said something else entirely')
  })

  it('writes a bug report only when there is a finding', () => {
    const report = buildRunReport({ run, mission, steps, checks: [ruleCheck], evidence: [] })
    const row = buildBugReport({ id: 'report-1', report, createdAt: 1_700_000_002_000 })

    expect(row).toBeDefined()
    expect(row?.title).toBe(report.finding?.title)
    expect(row?.severity).toBe('high')
    expect(row?.confidence).toBe(1)
    expect(row?.verificationStatus).toBe('verified')
    expect(row?.expectedBehavior).toBe('the total equals the sum of the lines above it')
    expect(row?.actualBehavior).toBe(ruleCheck.reason)
    // The reproduction steps are the run's steps, in order.
    expect(row?.reproductionSteps).toEqual([
      '1. navigate to http://127.0.0.1:3101/cart — ended at http://127.0.0.1:3101/cart',
      '2. read the text of #total — read "823.90"',
      '3. fill #password with 18 characters (not shown)',
    ])
  })

  it('never puts the typed text in the report', () => {
    const report = buildRunReport({ run, mission, steps, checks: [ruleCheck], evidence: [] })
    const row = buildBugReport({ id: 'report-1', report, createdAt: 1 })

    const printed = JSON.stringify({ report, row })
    expect(printed).not.toContain('the password')
    // The digest is a digest: it is not the text, and it is not in the report.
    expect(printed).not.toContain('a1b2c3d4e5f60718')
  })

  it('says the severity is an estimate, and never calls anything critical', () => {
    const rule = buildRunReport({ run, mission, steps, checks: [ruleCheck], evidence: [] })
    const value = buildRunReport({ run, mission, steps, checks: [valueCheck], evidence: [] })

    expect(rule.finding?.severity).toBe('high')
    expect(value.finding?.severity).toBe('low')
    expect([rule.finding?.severity, value.finding?.severity]).not.toContain('critical')
  })

  it('has no objective when the run never named a mission', () => {
    const refused = buildRunReport({
      run: { ...run, missionId: undefined, status: 'blocked' },
      steps: [],
      checks: [],
      evidence: [],
    })

    expect(refused.missionId).toBeUndefined()
    expect(refused.objective).toContain('refused before it named a mission')
  })

  it('names the objective a person wrote (M11-T1)', () => {
    // **The objective is on the run's own row** ✅ ✅ — the run named no
    // mission ✅ ✅ (the catalogue does not have this question ✅ ✅), so the
    // report takes the person's own words from there ✅ ✅.
    const objective = buildRunReport({
      run: {
        ...run,
        missionId: undefined,
        objective: 'the discount code is not applied to my basket',
      },
      steps: [],
      checks: [],
      evidence: [],
    })

    expect(objective.objective).toBe('the discount code is not applied to my basket')
  })

  it('does not call a failure with no evidence a confirmed failure', () => {
    // The report **recomputes** the classification through the run's own rule
    // rather than copying the strength, so a check with nothing behind it
    // cannot become a confirmed bug. The strength says how sure the check is;
    // the evidence says whether there is anything to be sure about, and the
    // report honours both.
    const noEvidence: StoredCheck = { ...ruleCheck, evidenceCount: 0 }
    const report = buildRunReport({ run, mission, steps, checks: [noEvidence], evidence: [] })

    expect(report.finding?.classification).toBe('inconclusive')
    expect(report.finding?.verificationStatus).toBe('unverified')
    expect(report.status).toBe('inconclusive')
    // And the finding does not claim the target is wrong.
    expect(report.finding?.confidence).toBe(0)
    expect(report.finding?.description).toContain('nothing has been established')
    expect(report.finding?.description).not.toContain('contradicts itself')
    // And the finding is not filed as a bug.
    expect(buildBugReport({ id: 'report-1', report, createdAt: 1 })).toBeUndefined()
  })

  it('calls a suspected defect on a security check medium, and any other low', () => {
    // A security finding that may be real but is not yet established is worth
    // more attention than an ordinary one — but it is not a confirmed bug, so
    // it is not high either.
    const securityCheck: StoredCheck = { ...valueCheck, kind: 'header_present' }
    const security = buildRunReport({ run, mission, steps, checks: [securityCheck], evidence: [] })
    const ordinary = buildRunReport({ run, mission, steps, checks: [valueCheck], evidence: [] })

    expect(security.finding?.severity).toBe('medium')
    expect(ordinary.finding?.severity).toBe('low')
  })

  it('says a cancelled run was cancelled, and an inconclusive one was not judged', () => {
    const cancelled = buildRunReport({
      run: { ...run, status: 'cancelled', stopReason: 'cancelled' },
      mission,
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(cancelled.status).toBe('cancelled')
    expect(cancelled.finding).toBeUndefined()
    expect(cancelled.nextStep).toContain('cancelled')

    const inconclusive = buildRunReport({
      run: { ...run, status: 'inconclusive', stopReason: 'budget_exhausted' },
      mission,
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(inconclusive.status).toBe('inconclusive')
    expect(inconclusive.finding).toBeUndefined()
    expect(inconclusive.nextStep).toContain('Nobody could judge one of the checks')
  })
})

describe('the hunt the run was part of', () => {
  it('names the hunt, so the report can offer the way back to it', () => {
    // Mutation: the builder dropping the hunt makes this red — the report
    // cannot offer a way back to a hunt it does not know.
    const report = buildRunReport({
      run: { ...run, campaignId: 'camp-1' },
      mission,
      steps: [],
      checks: [],
      evidence: [],
    })

    expect(report.campaignId).toBe('camp-1')
  })

  it('says nothing about a hunt when the run was not part of one', () => {
    // Mutation: the builder naming a hunt the run was not part of makes this
    // red — a mission run on its own has no hunt, and a report that named
    // one would be naming something that never happened.
    const report = buildRunReport({ run, mission, steps: [], checks: [], evidence: [] })

    expect(report.campaignId).toBeUndefined()
  })
})
