import { describeLoggedOutcome, summariseAction, summariseOutcome, type Fingerprint } from '@/domain/evidence/action-log'
import { findMission } from '@/domain/missions/catalog'
import type { Mission } from '@/domain/missions/mission'
import type { TestPlan } from '@/domain/plans/plan'
import { buildBugReport, buildRunReport } from '@/domain/reports/build-report'
import type { ItemEffectRecord } from '@/domain/rogue/item/effect-ledger'
import { describeCheck } from '@/domain/verification/checks'
import { isReportableFailure } from '@/domain/verification/result-classification'
import type { PersonScope } from '@/domain/people/scope'
import type { RunReport } from '@/domain/reports/report'
import type {
  StoredCheck,
  StoredEvidence,
  StoredMission,
  StoredRun,
  StoredStep,
} from '@/domain/reports/records'
import type { Db } from '@/db/database'
import { saveChecks } from '@/db/repositories/checks'
import { saveEvidence } from '@/db/repositories/evidence'
import { saveMission } from '@/db/repositories/missions'
import { pruneRunsBeyondRetention, type RetentionOutcome } from '@/db/repositories/retention'
import { saveBugReport } from '@/db/repositories/reports'
import { saveRun } from '@/db/repositories/runs'
import { saveSteps } from '@/db/repositories/steps'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import { unlockItemForRun } from '@/runner/orchestrator/item-unlock'
import { fingerprint } from '@/runner/evidence/digest'

/**
 * Writing a run down.
 *
 * Spec §6 stage 5 is the reporting stage, and this is where the run's records
 * become a report a person can read. The order is the point:
 *
 * 1. **The rows are built first**, in memory, from what the run did.
 * 2. **The report is built from those rows** — not from the run's objects.
 *    So the report is literally a function of what is stored, and a reader
 *    can walk from the report back to the rows and find the same words.
 * 3. **Everything is written in one transaction.** A run that died halfway
 *    through writing would leave a report that describes steps nobody can
 *    read, or a run row with no steps. One transaction means the records are
 *    either all there or none of them are (M5-T6).
 *
 * **A run that found nothing gets no report row.** The vocabulary of spec §6
 * stage 5 is a vocabulary of failures, and a clean run has none of them, so
 * the run's own row says what happened and the report table stays empty.
 *
 * **What the runner typed is not here.** A step's input is stored through
 * `summariseAction`, which keeps a length and a digest of the typed text and
 * never the text (D-036). The report quotes the same sanitised shape, so
 * neither the row nor the report can hold a credential.
 *
 * Server-only, like everything in `src/runner/`.
 */

/** What to write down. */
export type PersistRunInput = {
  /** Where the records go. */
  db: Db
  /** The run, as the orchestrator left it. */
  run: OrchestratedRun
  /** The plan that ran — the run does not keep the plan itself. */
  plan: TestPlan
  /** The clock. */
  now?: () => number
  /** The digest that stands in for what the runner typed. */
  fingerprintFn?: Fingerprint
  /**
   * Who approved the plan.
   *
   * The run does not keep the confirmation — the plan's digest does the
   * pinning — so the name is passed in here, from the request that started
   * the run.
   */
  confirmedBy?: string
  /**
   * Whose run this is (D-071, M8-T2).
   *
   * Absent means the row belongs to **nobody** — which on loopback is the
   * operator's own business (the machine is the perimeter, D-025), and in the
   * room means nobody may read it.
   */
  personId?: string
  /**
   * The campaign the run belongs to, when it belongs to one.
   *
   * The run itself does not know: the campaign is the arena's bookkeeping, and
   * it is written onto the run's row here, where the row is built.
   */
  campaignId?: string
  /** The run this one follows, when it follows one. */
  parentRunId?: string
  /**
   * The objective a person wrote (M11-T1).
   *
   * **The person's own words** ✅ — the question the run was for ✅. The run
   * does not know it ✅: the door knows it ✅ (it is the door the person came
   * through ✅), and it is written onto the run's row here ✅, where the row
   * is built ✅.
   */
  objective?: string
  /** The lead the run was bought with, when it was bought with one. */
  leadId?: string
  /**
   * The quick look the run was bought with, when it was bought with one
   * (D-125).
   *
   * **A look is not a lead** — a row that names one names the other not at
   * all, because a column named `lead_id` holding a look's id would be a
   * label that lies about what was bought.
   */
  lookId?: string
  /**
   * Which agent the run belongs to (D-061, M7).
   *
   * The run itself does not know: the agent is the arena's bookkeeping, and
   * it is written onto the run's row here, where the row is built.
   */
  agentRole?: string
  /**
   * Which team the run is in (D-061, M7).
   *
   * The id of the run that started the team — the Explorer's run.
   */
  teamId?: string
  /**
   * The level the run played, when it played one (M9-T14, D-098).
   *
   * The run does not know its level: the level's door does, and the door
   * writes it onto the row here — the same way the campaign and the agent are
   * the arena's bookkeeping rather than the run's own.
   *
   * It is also what the **unlock** needs: the level's boss says which family
   * it hid, and the family says which item the run earned.
   */
  levelId?: string
  /**
   * The effect that happened on this run, when the run's own item did not
   * carry it (M9-T15, D-073 §5).
   *
   * The **re-verification** is the case: a run that was made free carries no
   * item of its own, but the effect that happened on it is the item's — and
   * the row says so, so the hunt can count how many free re-verifications
   * have been used without keeping a counter of its own.
   *
   * The run's own effect wins when it has one: a run that carried an item and
   * used it says what *it* did.
   */
  itemEffect?: ItemEffectRecord
}

/** What was written. */
export type PersistRunResult = {
  /** The report, as the page shows it. */
  report: RunReport
  /** The report's own name, when there is a report row. */
  reportId?: string
  /** Whether the records were written. */
  saved: boolean
  /** Why they were not, when they were not. */
  reason?: string
  /** How many rows were written. */
  counts: {
    steps: number
    checks: number
    evidence: number
    /** 1 when there is a report row, 0 when there is not. */
    reports: number
  }
  /**
   * What the **bound** did (D-143).
   *
   * The arena keeps the newest runs of each person and prunes the rest, so
   * the database cannot grow without end. The prune is a **separate step**
   * from the write: a run that has already happened must not be lost because
   * the housekeeping failed, and a prune that failed must say so rather than
   * leave the bound unmentioned.
   */
  retention?: RetentionOutcome
}

/**
 * Write a run's records down, and say what was written.
 *
 * The function never throws for anything the run could meet: a database that
 * will not open is a **reason**, not a crash. The run has already happened,
 * and a run that threw while writing itself down would lose the result it
 * had.
 */
export function persistRun(input: PersistRunInput): PersistRunResult {
  const now = input.now ?? Date.now
  const fingerprintFn = input.fingerprintFn ?? fingerprint
  const run = input.run

  const mission = missionRow(run.missionId, now())
  // **What the item's effect did** (M9-T15, D-073 §5). The effect is recorded
  // **when it fires** — never inferred afterwards from the rows — and a run
  // whose effect is absent says so: the item did not fire (D-073 §3).
  const itemEffect = input.itemEffect ?? run.itemEffect
  const runRow = buildRunRow(run, mission === undefined ? undefined : run.missionId, input.confirmedBy, {
    ...(input.personId === undefined ? {} : { personId: input.personId }),
    ...(input.campaignId === undefined ? {} : { campaignId: input.campaignId }),
    ...(input.parentRunId === undefined ? {} : { parentRunId: input.parentRunId }),
    ...(input.leadId === undefined ? {} : { leadId: input.leadId }),
    // **The objective a person wrote** (M11-T1) — the row keeps the question
    // ✅, and the report reads it back from there ✅.
    ...(input.objective === undefined ? {} : { objective: input.objective }),
    ...(input.lookId === undefined ? {} : { lookId: input.lookId }),
    ...(input.agentRole === undefined ? {} : { agentRole: input.agentRole }),
    ...(input.teamId === undefined ? {} : { teamId: input.teamId }),
    ...(input.levelId === undefined ? {} : { levelId: input.levelId }),
    // **The item the run carried** (M9-T14, D-073 §3). The plan is where the
    // item lives — the server put it there, and it is inside the plan's
    // digest — so the row says which item it was, and not the item itself.
    ...(input.plan.itemId === undefined ? {} : { itemId: input.plan.itemId }),
    ...(itemEffect === undefined ? {} : { itemEffect }),
  })
  const stepRows = buildStepRows(run, input.plan, fingerprintFn)
  const checkRows = buildCheckRows(run)
  const evidenceRows = buildEvidenceRows(run)

  // The report is built from the rows, not from the run's objects.
  const report = buildRunReport({
    run: runRow,
    ...(mission === undefined ? {} : { mission }),
    steps: stepRows,
    checks: checkRows,
    evidence: evidenceRows,
  })

  const reportRow = buildBugReport({
    id: `report-${run.runId}`,
    report,
    createdAt: now(),
  })

  // **What the run earned** (M9-T14, D-073 §3). Two facts, both asked of the
  // layers that hold them:
  //
  // - *did the run file a finding?* — the run's own classification says, and
  //   only a classification that may be filed counts (D-045: a finding that
  //   was never established is not a finding);
  // - *whose inventory?* — the run's owner. The inventory is **somebody's
  //   own**, and a row that belongs to nobody belongs to nobody (M8-T5), so
  //   the scope is the owner's and not the deployment's.
  const filed =
    run.verification?.classification !== undefined &&
    isReportableFailure(run.verification.classification)
  const scope: PersonScope = {
    personId: input.personId ?? '',
    includesUnowned: false,
  }

  try {
    input.db.transaction(() => {
      if (mission !== undefined) saveMission(input.db, mission)
      saveRun(input.db, runRow)
      saveSteps(input.db, stepRows)
      saveChecks(input.db, checkRows)
      saveEvidence(input.db, evidenceRows)
      if (reportRow !== undefined) saveBugReport(input.db, reportRow)
      // **The unlock comes last**, because the inventory's row names the run
      // that earned it — a foreign key to the row written above. It is in the
      // **same transaction**, so a run that earned an item and a row that says
      // so cannot come apart (M5-T6).
      unlockItemForRun({
        db: input.db,
        scope,
        runId: run.runId,
        ...(input.levelId === undefined ? {} : { levelId: input.levelId }),
        filed,
        now: now(),
      })
    })
  } catch (error) {
    return {
      report,
      saved: false,
      reason: `the records could not be written: ${describeError(error)}`,
      counts: { steps: 0, checks: 0, evidence: 0, reports: 0 },
    }
  }

  // **The bound on what is kept** (D-143). The prune runs **after** the
  // write and in its **own** transaction: the run's records are the part that
  // matters, and a prune that cannot run must not take them with it.
  const retention = pruneSafely(input.db, input.personId)

  return {
    report,
    ...(reportRow === undefined ? {} : { reportId: reportRow.id }),
    saved: true,
    counts: {
      steps: stepRows.length,
      checks: checkRows.length,
      evidence: evidenceRows.length,
      reports: reportRow === undefined ? 0 : 1,
    },
    retention,
  }
}

/**
 * The prune, and what it came to.
 *
 * **It never throws.** A database that will not take the prune is a
 * **reason**, and the run that has already happened is still reported — the
 * same rule the writer follows for the records themselves.
 */
function pruneSafely(db: Db, personId: string | undefined): RetentionOutcome {
  try {
    return pruneRunsBeyondRetention(db, { ...(personId === undefined ? {} : { personId }) })
  } catch (error) {
    return {
      pruned: 0,
      reason: `the runs beyond the bound could not be pruned: ${describeError(error)}`,
    }
  }
}

/**
 * The mission the run was for, as a row.
 *
 * The mission is **snapshotted**: the report reads the objective as it was
 * when the run happened, not as the catalogue says it is today. A mission the
 * catalogue does not know is not written down at all, and the run is written
 * without one — the database's foreign key says a run cannot point at a
 * mission that was never stored, and a run that named a mission that does
 * not exist has no objective to report.
 */
function missionRow(missionId: string | undefined, now: number): StoredMission | undefined {
  if (missionId === undefined) return undefined
  const mission: Mission | undefined = findMission(missionId)
  if (mission === undefined) return undefined

  return {
    id: mission.id,
    title: mission.titleEn,
    description: mission.successCriteria.map((criterion) => criterion.en).join(' · '),
    objective: mission.objectiveEn,
    targetType: mission.targetType,
    difficulty: mission.difficulty,
    createdAt: now,
  }
}

/** The run's own row. */
function buildRunRow(
  run: OrchestratedRun,
  missionId: string | undefined,
  confirmedBy: string | undefined,
  bookkeeping: {
    personId?: string
    campaignId?: string
    parentRunId?: string
    leadId?: string
    /** The objective a person wrote (M11-T1). */
    objective?: string
    /** The quick look the run was bought with (D-125). */
    lookId?: string
    agentRole?: string
    teamId?: string
    levelId?: string
    itemId?: string
    itemEffect?: ItemEffectRecord
  },
): StoredRun {
  // The run knows when it started and how long it took, so it knows when it
  // ended. A run that was cut short ended all the same.
  const completedAt = run.startedAt + run.elapsedMs
  return {
    id: run.runId,
    ...(missionId === undefined ? {} : { missionId }),
    ...(bookkeeping.personId === undefined ? {} : { personId: bookkeeping.personId }),
    ...(bookkeeping.campaignId === undefined ? {} : { campaignId: bookkeeping.campaignId }),
    ...(bookkeeping.parentRunId === undefined ? {} : { parentRunId: bookkeeping.parentRunId }),
    ...(bookkeeping.leadId === undefined ? {} : { leadId: bookkeeping.leadId }),
    // **The objective a person wrote** (M11-T1) — the run's own row keeps the
    // question ✅, and the **mission** column stays empty ✅ ✅.
    ...(bookkeeping.objective === undefined ? {} : { objective: bookkeeping.objective }),
    // **A look is written down apart from a probe** (D-125) — the row names
    // the kind of thing that was bought, and never the other one.
    ...(bookkeeping.lookId === undefined ? {} : { lookId: bookkeeping.lookId }),
    ...(bookkeeping.agentRole === undefined ? {} : { agentRole: bookkeeping.agentRole }),
    ...(bookkeeping.teamId === undefined ? {} : { teamId: bookkeeping.teamId }),
    ...(bookkeeping.levelId === undefined ? {} : { levelId: bookkeeping.levelId }),
    ...(bookkeeping.itemId === undefined ? {} : { itemId: bookkeeping.itemId }),
    // **The effect that fired, and how much of it** (M9-T15, D-073 §5). The
    // row holds the **kind** and the **count** — the two facts the report
    // reads back — and an absent effect means the item did not fire.
    ...(bookkeeping.itemEffect === undefined
      ? {}
      : { itemEffect: bookkeeping.itemEffect.kind }),
    ...(bookkeeping.itemEffect === undefined
      ? {}
      : { itemEffectCount: bookkeeping.itemEffect.count }),
    targetUrl: run.targetUrl,
    status: run.status,
    startedAt: run.startedAt,
    completedAt,
    actionCount: run.actionsUsed,
    // What the run found, in the run's own words. A run that got as far as
    // being checked has the verifier's sentence; a run that did not has the
    // reason it stopped, which is the same kind of sentence.
    resultSummary: run.verification?.summary ?? run.stop.detail,
    plannerMode: run.plannerMode,
    stopReason: run.stop.reason,
    stopDetail: run.stop.detail,
    maxActions: run.budget.maxActions,
    elapsedMs: run.elapsedMs,
    ...(confirmedBy === undefined ? {} : { confirmedBy }),
  }
}

/**
 * The run's steps, as rows.
 *
 * One row per action the run **performed**. A plan step the run never
 * reached is not a row: it did not happen, and a row for it would be
 * evidence of something that did not (rule 7).
 */
function buildStepRows(
  run: OrchestratedRun,
  plan: TestPlan,
  fingerprintFn: Fingerprint,
): StoredStep[] {
  const rows: StoredStep[] = []

  plan.steps.forEach((step, index) => {
    const outcome = run.outcomes[index]
    if (outcome === undefined) return

    const logged = summariseOutcome(outcome, fingerprintFn)
    rows.push({
      id: `${run.runId}-step-${index + 1}`,
      runId: run.runId,
      sequence: index + 1,
      agentRole: 'runner',
      actionType: step.action.type,
      // The sanitised action: what was done, without the text that was typed.
      sanitizedActionInput: JSON.stringify(summariseAction(step.action, fingerprintFn)),
      status: outcome.status,
      ...(step.why === undefined ? {} : { expectedOutcome: step.why }),
      actualOutcome: describeLoggedOutcome(logged),
      ...(outcome.status === 'failed' ? { errorMessage: outcome.reason } : {}),
    })
  })

  return rows
}

/**
 * The checks the run made, as rows.
 *
 * The strength is stored rather than recomputed because the report has to
 * carry the rule/value difference to the reader in words, and the run's
 * decision is the one that counts (D-041, D-045).
 */
function buildCheckRows(run: OrchestratedRun): StoredCheck[] {
  const verification = run.verification
  if (verification === undefined) return []

  return verification.checks.map((result) => ({
    id: `${run.runId}-check-${result.index + 1}`,
    runId: run.runId,
    index: result.index + 1,
    kind: result.check.kind,
    strength: result.strength,
    verdict: result.verdict.verdict,
    reason: result.verdict.reason,
    evidenceCount: result.evidenceCount,
    // What the check was about, in the verifier's own words — so the card a
    // player proves again says what it is proving.
    says: describeCheck(result.check),
  }))
}

/**
 * The run's evidence index, as rows.
 *
 * The artefacts themselves stay in the evidence store on disk, under its
 * quota; the database holds **where they are**, so the report can point at
 * them. The path is relative to the store's root, never absolute (D-036).
 *
 * The index comes from the run itself — the run is what saw the evidence, so
 * the run is what says which files are its own. A run that kept no evidence
 * store has no index, and an empty index is the honest answer.
 */
function buildEvidenceRows(run: OrchestratedRun): StoredEvidence[] {
  return run.evidence.items.map((item) => ({
    id: `${run.runId}-evidence-${item.path}`,
    runId: run.runId,
    type: item.kind,
    relativePath: item.path,
    description: `${item.kind} — ${item.bytes} bytes`,
    createdAt: item.createdAt,
  }))
}

/**
 * What an error says, in one line.
 *
 * Exported, because **two copies of a rule are one rule that cannot be
 * proved**: the level's writer (M9-T10) says the same thing the same way.
 */
export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
