import type { Db } from '@/db/database'

import { buildRunReport, type RunReport } from '../core/reports/build-report'

import { readEvidence, readRun, readSteps } from './records'

/**
 * The report, read back out of the database (E2-T5).
 *
 * > **the same rows produce the same report in the panel, in the export and
 * > in the database**
 *
 * ## What this module exists to prove
 *
 * **The report is a function of the stored rows, and the rows are the same
 * rows.** So the report that a reader builds from the database **is** the
 * report the run produced — not a second report, and not a summary of one.
 *
 * **The builder is called once and from one place.** This module does not
 * build a report of its own: it reads the rows and hands them to the same
 * `buildRunReport` the run used. A second builder would be a second truth,
 * and the two would drift the moment one of them was changed.
 *
 * It lives in the **store** because it is the store's job to answer *"what
 * does the database say about this run?"* — and it imports the pure builder
 * rather than copying it.
 */

/**
 * The report of a run, from the database.
 *
 * **`undefined` when the run is not there** — a reader is told the run does
 * not exist, rather than being handed an empty report that looks like a run
 * that found nothing.
 */
export function readRunReport(db: Db, runId: string): RunReport | undefined {
  const run = readRun(db, runId)
  if (run === undefined) return undefined
  return buildRunReport({
    run,
    steps: readSteps(db, runId),
    evidence: readEvidence(db, runId),
  })
}
