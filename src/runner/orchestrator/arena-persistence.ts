import { arenaDatabase } from '@/db/database'
import { saveLevel, type LevelBossRow, type LevelRow } from '@/db/repositories/levels'
import { describeError, persistRun } from '@/runner/orchestrator/persist-run'
import type { PersistRun } from '@/runner/orchestrator/arena-runs'
import type { SaveLevel } from '@/runner/orchestrator/level-runs'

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
      // **The bound on what is kept** (D-143) rides with the answer: a prune
      // that could not run is carried to the reader rather than forgotten.
      ...(result.retention === undefined ? {} : { retention: result.retention }),
    }
  }
}

/**
 * Where a **level** is written down (M9-T10).
 *
 * The same place the runs go, and for the same reason: the level's rows and
 * the run's rows are the arena's own record, and a run's row points at its
 * level (`test_runs.level_id` is a foreign key), so they have to be written by
 * the same owner into the same store.
 *
 * **The writer never throws.** A store that will not take the level is a
 * **reason**, and the door says so — and it says so **before** the shop is
 * armed, so a level that cannot be recorded leaves the shop alone.
 */
export function saveLevelToArenaDatabase(): SaveLevel {
  return (level: LevelRow, boss: LevelBossRow) => {
    try {
      saveLevel(arenaDatabase(), level, boss)
      return { saved: true }
    } catch (error) {
      return {
        saved: false,
        reason: `the level could not be written down: ${describeError(error)}`,
      }
    }
  }
}
