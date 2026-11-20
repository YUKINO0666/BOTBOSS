import type { Db } from '@/db/database'
import { personPredicate } from '@/db/scope'
import type { PersonScope } from '@/domain/people/scope'
import type { StoredLevel } from '@/domain/reports/records'

/**
 * The levels repository (migration v6, D-098) — the rows the level's door
 * writes and the one fact the inventory reads.
 *
 * A level is **two rows**: the level itself, which the player may see, and
 * its **boss**, which is private (D-072 §5). The public table has no column
 * that could hold the family id, so the boss lives in its own table and the
 * two are joined only here — on the server.
 *
 * ## What this module answers, and why it is scoped
 *
 * The inventory's unlock rule needs **the family of the boss a run beat**,
 * and the family is the private answer to *"which fault is this?"*. So the
 * lookup is a server-side one, and it takes the scope: a person in the room
 * may only ask about **their own** levels, and the join carries the level's
 * owner into the same statement that asks for its boss.
 *
 * ## And what it writes
 *
 * The **door** writes the level (M9-T10): a level is created when it is
 * prepared, and the run that plays it points at it (`test_runs.level_id` is a
 * foreign key). So the rows have to be there **before** the run is written
 * down — and the level and its boss are written in **one transaction**, so a
 * level cannot come apart from the boss it hides.
 *
 * The repository takes **plain rows**, not the private level: `src/db/**` says
 * nothing about faults, and the private face stays where it is.
 */

/**
 * A level, as a row.
 *
 * ## The objective is in **both** languages ✅ ✅
 *
 * The **PM's word** was given ✅ ✅ (2026-11-20 ✅ ✅): the row carries the
 * Thai objective beside the English one ✅ ✅ — **migration v8** ✅ ✅,
 * **additive** ✅ ✅ — so a report built from the row shows the objective in
 * the language the player reads ✅ ✅ (LIMITATIONS §3.9 ✅ ✅).
 *
 * **A row written before the migration has no Thai objective** ✅ ✅ — and
 * then the report shows the English one alone ✅ ✅, which is **true** ✅ ✅
 * and not a hole ✅ ✅.
 */
export type LevelRow = {
  /** The level's id — `level:<seed>`. */
  id: string
  /** Whose level it is. Absent means nobody's. */
  personId?: string
  /** The seed the level was drawn from. */
  seed: string
  /** Which project under test the level is a level of. */
  app: string
  /** The kinds of page the level has. */
  archetypes: readonly string[]
  /** The content the level supplies. */
  content: readonly unknown[]
  /** The sentence the player was set. */
  objective: string
  /**
   * The same sentence in Thai.
   *
   * **Absent when the row was written before the column existed** ✅ ✅ —
   * migration v8 ✅ ✅ — and then the report shows the English one alone ✅
   * ✅, which is true ✅ ✅ and not a hole ✅ ✅.
   */
  objectiveTh?: string
  /** The kinds of page the run walks. */
  route: readonly string[]
  /** The boss's public face — the guarantee, the area, the difficulty, the name. */
  brief: unknown
  /** Who wrote the level: `procedural` or `llm` (rule 8). */
  author: string
  /** When the level was created. */
  createdAt: number
}

/** The boss a level hides, as a row. */
export type LevelBossRow = {
  /** The level the boss belongs to. */
  levelId: string
  /** The family the boss is of — **the private face**. */
  familyId: string
  /** The scenario the boss shows itself in. */
  variant: string
}

/**
 * Write a level down, and the boss it hides.
 *
 * **One transaction, two tables.** A level without its boss could not be
 * unlocked against (the inventory asks the boss which family it hid), and a
 * boss without its level points at nothing. So they are written together or
 * not at all.
 *
 * The write is an **upsert**: the same level written twice is the same level,
 * and the second write is the level's own newer truth.
 */
export function saveLevel(db: Db, level: LevelRow, boss: LevelBossRow): void {
  db.transaction(() => {
    db.run(
      `INSERT INTO levels (
         id, person_id, seed, app, archetypes, content, objective, objective_th, route, brief, author, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         person_id = excluded.person_id,
         seed = excluded.seed,
         app = excluded.app,
         archetypes = excluded.archetypes,
         content = excluded.content,
         objective = excluded.objective,
         objective_th = excluded.objective_th,
         route = excluded.route,
         brief = excluded.brief,
         author = excluded.author,
         created_at = excluded.created_at`,
      [
        level.id,
        level.personId ?? null,
        level.seed,
        level.app,
        JSON.stringify(level.archetypes),
        JSON.stringify(level.content),
        level.objective,
        level.objectiveTh ?? null,
        JSON.stringify(level.route),
        JSON.stringify(level.brief),
        level.author,
        level.createdAt,
      ],
    )

    db.run(
      `INSERT INTO level_bosses (level_id, family_id, variant) VALUES (?, ?, ?)
       ON CONFLICT(level_id) DO UPDATE SET
         family_id = excluded.family_id,
         variant = excluded.variant`,
      [boss.levelId, boss.familyId, boss.variant],
    )
  })
}

/**
 * The family of the boss a level hides.
 *
 * `undefined` when the level is not there, when it is somebody else's, or
 * when it has no boss — and the caller cannot tell those apart, which is
 * deliberate: the answer must not say whether a level exists (D-091).
 */
export function findLevelFamily(
  db: Db,
  levelId: string,
  scope: PersonScope,
): string | undefined {
  const where = personPredicate(scope, 'l.person_id')
  const row = db.get<{ family_id: string }>(
    `SELECT b.family_id FROM level_bosses b
       JOIN levels l ON l.id = b.level_id
      WHERE b.level_id = ? AND ${where.sql}`,
    [levelId, ...where.params],
  )
  return row?.family_id
}

/**
 * The level, as the report reads it (M9-T12).
 *
 * **The public columns only.** The boss's family is in its own table and this
 * query does not join it: the family is the answer to *"which fault is this?"*
 * and it stays on the server (D-072 §5). A reader that could name the family
 * would hand the player the answer before they walked the level.
 *
 * **The scope is in the same statement** that asks for the row, so a level
 * that belongs to somebody else is not there — the same rule the run's own
 * lookup obeys.
 *
 * The **brief** is read as the row holds it, and is not parsed here: a row is
 * a row, and the report's builder is where a shape is judged.
 */
export function findLevel(db: Db, levelId: string, scope: PersonScope): StoredLevel | undefined {
  const where = personPredicate(scope, 'l.person_id')
  const row = db.get<{
    id: string
    seed: string
    app: string
    objective: string
    objective_th: string | null
    brief: string
    author: string
  }>(
    `SELECT l.id, l.seed, l.app, l.objective, l.objective_th, l.brief, l.author
       FROM levels l
      WHERE l.id = ? AND ${where.sql}`,
    [levelId, ...where.params],
  )
  if (row === undefined) return undefined

  return {
    id: row.id,
    seed: row.seed,
    app: row.app,
    objective: row.objective,
    // **The Thai objective is there when the row has one** ✅ ✅ — and a row
    // written before migration v8 has none ✅ ✅, so the report shows the
    // English one alone ✅ ✅.
    ...(row.objective_th === null ? {} : { objectiveTh: row.objective_th }),
    brief: readBrief(row.brief),
    author: row.author,
  }
}

/**
 * The brief, as the row holds it.
 *
 * A row that holds something that is not JSON is read as **nothing** rather
 * than as a crash: the report then says the brief cannot be read, which is
 * true, rather than the page failing to draw.
 */
function readBrief(value: string): unknown {
  try {
    return JSON.parse(value) as unknown
  } catch {
    return null
  }
}
