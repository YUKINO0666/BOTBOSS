import { arenaDatabase } from '@/db/database'
import { persistRun } from '@/runner/orchestrator/persist-run'
import type { PersistRun } from '@/runner/orchestrator/arena-runs'

/**
 * Where the arena's runs are written down (M5).
 *
 * One place, so the arena's own runs and the follow-up runs a suggestion
 * produced are written the same way: the same database, the same tables, the
 * same rules about what may be written down.
 *
 * **The database is the arena's, and it is on the server.** The browser never
 * names a run to read — it follows a link the arena gave it — and the rows it
 * reads are the rows the run wrote.
 *
 * The writer never throws. A run that has already happened must not be lost
 * because its records could not be written, so a failure is a **reason** and
 * the run is still reported.
 */
export function persistToArenaDatabase(): PersistRun {
  return (run, plan, by, where) => {
    const result = persistRun({
      db: arenaDatabase(),
      run,
      plan,
      confirmedBy: by,
      ...(where ?? {}),
    })

    return {
      saved: result.saved,
      ...(result.reason === undefined ? {} : { reason: result.reason }),
    }
  }
}
