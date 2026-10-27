import type { Db } from '@/db/database'
import { listChecks } from '@/db/repositories/checks'
import { listEvidence } from '@/db/repositories/evidence'
import { findMission as findStoredMission } from '@/db/repositories/missions'
import { findRun } from '@/db/repositories/runs'
import { listSteps } from '@/db/repositories/steps'
import { buildRunReport } from '@/domain/reports/build-report'
import type { RunReport } from '@/domain/reports/report'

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
 */
export function readRunReport(db: Db, runId: string): RunReport | undefined {
  const run = findRun(db, runId)
  if (run === undefined) return undefined

  const mission = run.missionId === undefined ? undefined : findStoredMission(db, run.missionId)

  return buildRunReport({
    run,
    ...(mission === undefined ? {} : { mission }),
    steps: listSteps(db, runId),
    checks: listChecks(db, runId),
    evidence: listEvidence(db, runId),
  })
}
