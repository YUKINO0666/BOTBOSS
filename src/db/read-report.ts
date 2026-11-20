import type { Db } from '@/db/database'
import { listChecks } from '@/db/repositories/checks'
import { listEvidence } from '@/db/repositories/evidence'
import { findLevel } from '@/db/repositories/levels'
import { findMission as findStoredMission } from '@/db/repositories/missions'
import { findBugReport } from '@/db/repositories/reports'
import { findRun } from '@/db/repositories/runs'
import { findItemUnlockedByRun } from '@/db/repositories/items'
import { listSteps } from '@/db/repositories/steps'
import { findCardProof } from '@/db/read-campaign'
import { buildRunReport, strongestFailure } from '@/domain/reports/build-report'
import type { PersonScope } from '@/domain/people/scope'
import type { RunReport } from '@/domain/reports/report'
import type { StoredCheck, StoredRun } from '@/domain/reports/records'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { watchedSecrets } from '@/runner/evidence/secret-scan'
import {
  classifyStoredCheck,
  verificationStatusFor,
} from '@/domain/verification/result-classification'

/**
 * Reading a run's report back.
 *
 * The report is **built from the stored rows**, every time it is read — the
 * same builder the writer used, fed with what the database actually holds.
 * So the page cannot show something the records do not say, and a reader who
 * opens the database finds the same words on the page (M5-T3, M5-T4).
 *
 * Nothing is cached and nothing is held: the page asks, the database answers,
 * and the answer is the report.
 */

/**
 * The report for a run, when the run is there.
 *
 * `undefined` when there is no such run — the caller decides what that means.
 * A run that finished and found nothing **has** a report (its status is
 * `passed`); it simply has no bug-report row, because the vocabulary of
 * spec §6 stage 5 is a vocabulary of failures.
 *
 * **The scope is required** (M8-T2, D-071). A run that belongs to somebody
 * else reads as *no run at all*: the id is not the question, the owner is,
 * and a person who names another person's run id sees nothing — not a run with
 * somebody else's words on it.
 *
 * `target` is what lets the report name the person who **confirmed** a
 * finding: the proof's plan is rebuilt from the catalogue, so the proof is
 * found by its shape rather than by a column (D-036). Without it the report
 * still says *that* a person decided, and says who rejected it — the run's
 * own row holds that name.
 */
export function readRunReport(
  db: Db,
  runId: string,
  scope: PersonScope,
  target?: TargetDeclaration,
): RunReport | undefined {
  const run = findRun(db, runId, scope)
  if (run === undefined) return undefined

  const mission = run.missionId === undefined ? undefined : findStoredMission(db, run.missionId)
  // **The level, when the run played one** (M9-T12). The run's row names the
  // level; the level's own row holds the seed, the objective, the boss's
  // public face and the author — and the boss's family is not in it (D-072
  // §5), so the report names the boss by its code.
  const level = run.levelId === undefined ? undefined : findLevel(db, run.levelId, scope)
  const checks = listChecks(db, runId)
  const review = readReview(db, run, checks, target, scope)
  // **The item this run earned** (M9-T27, D-115) — the inventory's row says which
  // run unlocked it ✅, and the row is **scoped** ✅, so another person's
  // inventory cannot answer ✅. Absent when the run earned nothing ✅, and
  // absent when an earlier run earned it first ✅.
  const earned = findItemUnlockedByRun(db, scope, run.id)

  return buildRunReport({
    run,
    ...(mission === undefined ? {} : { mission }),
    ...(level === undefined ? {} : { level }),
    steps: listSteps(db, runId),
    checks,
    // **The evidence, read through the caller's scope** ✅ — the owner is in
    // the same statement ✅ (M8-T2 ✅) — and **with the words of the text
    // artefacts read back** ✅, because the report carries the evidence's own
    // words ✅ (LIMITATIONS §3.3 ✅).
    evidence: listEvidence(db, runId, scope),
    // **The credentials the carried words must not hold** ✅ (D-050 ✅). The
    // report is exported ✅, and an export is a file that leaves the machine
    // ✅, so the words are looked for before they are carried ✅.
    watchedSecrets: watchedSecrets(),
    ...(review === undefined ? {} : { review }),
    ...(earned === undefined ? {} : { earnedItem: { id: earned.itemId } }),
  })
}

/**
 * A person's decision about this run's finding, when there is one (M4-T4).
 *
 * The decision lives in the report's own row — the `verification_status` field
 * spec §7 gives a report for — and the **name** lives in the runs the arena
 * already keeps:
 *
 * - A **rejection** is the person who approved the run that raised the
 *   finding: they own the first word about it.
 * - A **confirmation** is the person who approved the proof that reproduced
 *   it: they are the one who watched it happen twice.
 *
 * ## Only a finding that was waiting can have been decided
 *
 * A rule's `verified` comes from the run's own evidence — the target
 * contradicting itself — and no person was asked. So the row is read together
 * with the run's own verdict, and a finding that was not waiting for a person
 * is left alone.
 */
function readReview(
  db: Db,
  run: StoredRun,
  checks: readonly StoredCheck[],
  target: TargetDeclaration | undefined,
  scope: PersonScope,
): { status: 'verified' | 'rejected'; by?: string } | undefined {
  const report = findBugReport(db, run.id)
  if (report === undefined) return undefined

  const status = report.verificationStatus
  if (status !== 'verified' && status !== 'rejected') return undefined

  // The report is about the run's strongest failure, and so is the review.
  const strongest = strongestFailure(checks.filter((check) => check.verdict === 'fail'))
  if (strongest === undefined) return undefined

  // A finding that was not waiting for a person cannot have been decided.
  if (verificationStatusFor(classifyStoredCheck(strongest)) !== 'needs_review') return undefined

  if (status === 'rejected') {
    return run.confirmedBy === undefined ? { status } : { status, by: run.confirmedBy }
  }

  // A confirmation names the person who approved the proof — and the proof is
  // found by its shape, because the arena keeps no plan (D-036).
  if (target === undefined) return { status }

  const proof = findCardProof(
    db,
    {
      runId: run.id,
      checkIndex: strongest.index - 1,
      kind: strongest.kind,
      ...(run.leadId === undefined ? {} : { leadId: run.leadId }),
    },
    target,
    scope,
  )

  return proof?.confirmedBy === undefined ? { status } : { status, by: proof.confirmedBy }
}
