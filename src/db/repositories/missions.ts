import type { Db } from '@/db/database'
import type { StoredMission } from '@/domain/reports/records'

/**
 * The Mission repository (spec §7).
 *
 * A mission is the thing a run was *for*: its objective is the first line of
 * the report, and its title is the first thing a reader sees. So the mission
 * is written down **before** the run, not copied into the run afterwards — the
 * report reads the mission as it was when the run happened.
 *
 * The repository is thin on purpose. It writes a row and reads a row; what a
 * row means is the domain's business, and what the report says about it is the
 * report builder's.
 */

/** Write a mission. */
export function saveMission(db: Db, mission: StoredMission): void {
  db.run(
    `INSERT INTO missions (id, title, description, objective, target_type, difficulty, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       title = excluded.title,
       description = excluded.description,
       objective = excluded.objective,
       target_type = excluded.target_type,
       difficulty = excluded.difficulty,
       created_at = excluded.created_at`,
    [
      mission.id,
      mission.title,
      mission.description,
      mission.objective,
      mission.targetType,
      mission.difficulty,
      mission.createdAt,
    ],
  )
}

/** A mission, by its id. */
export function findMission(db: Db, id: string): StoredMission | undefined {
  const row = db.get<MissionRow>('SELECT * FROM missions WHERE id = ?', [id])
  return row === undefined ? undefined : toMission(row)
}

/** Every mission, in the order they were written. */
export function listMissions(db: Db): StoredMission[] {
  return db
    .all<MissionRow>('SELECT * FROM missions ORDER BY created_at, id')
    .map(toMission)
}

type MissionRow = {
  id: string
  title: string
  description: string
  objective: string
  target_type: string
  difficulty: string
  created_at: number
}

function toMission(row: MissionRow): StoredMission {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    objective: row.objective,
    targetType: row.target_type,
    difficulty: row.difficulty,
    createdAt: row.created_at,
  }
}
