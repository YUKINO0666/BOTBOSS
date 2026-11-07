import type { Db } from '@/db/database'
import { findRun } from '@/db/repositories/runs'
import { scopeOwns, type PersonScope } from '@/domain/people/scope'
import { ownerOfRun } from './run-progress'

/**
 * Does this person own this run? (M8-T5, D-071)
 *
 * ## The question the room makes everybody ask
 *
 * A run's evidence is the run's own — its picture, its actions, its console.
 * In the room two people may run at the same time, so "is this run mine?" is a
 * question with a real answer, and the answer has to be the **same** answer
 * everywhere it is asked: on the live panel, on the finished run's report, and
 * on the picture route.
 *
 * ## Two authorities, and which one speaks
 *
 * - **The live registry** (`src/runner/orchestrator/run-progress.ts`) knows
 *   whose run is happening **right now**. The run's row is written when the
 *   run is over, so a picture taken while the browser is working has no row to
 *   be checked against — the registry is the only thing that can say whose it
 *   is.
 * - **The rows** know whose run **has been**. The row is read through the
 *   caller's own scope, so the question asked is the same question the report
 *   page asks, and the answer is the same answer.
 *
 * The registry speaks **while** the run is in flight and the rows speak
 * **after** it. They never both answer, because the run's row is written
 * before the live entry is released (the orchestrators do it in that order),
 * so there is no instant in which neither knows.
 *
 * ## Why the answer is a value and not a string
 *
 * The two authorities speak in different words: the registry in an owner id,
 * the rows in a row. Both are turned into the **same question** —
 * `scopeOwns(scope, ownerId)` — which is the question the SQL asks, so a
 * person who may read the row may read the picture, and a person who may not
 * may read neither.
 *
 * ## It fails closed
 *
 * A run nobody claims — a run id that was never in flight and has no row — is
 * owned by nobody the caller can prove, so it is refused. A route that served
 * it "just in case" would be a route that serves everybody's evidence.
 */
export async function scopeOwnsRun(
  db: () => Db,
  runId: string,
  scope: PersonScope,
): Promise<boolean> {
  const live = ownerOfRun(runId)
  if (live !== undefined) {
    // The run is happening now: the registry is the authority.
    return scopeOwns(scope, live)
  }

  // The run is over (or never was): the rows are the authority.
  return findRun(db(), runId, scope) !== undefined
}
