import type { Db } from '@/db/database'
import { personPredicate } from '@/db/scope'
import type { PersonScope } from '@/domain/people/scope'

/**
 * The levels repository (migration v6, D-098) — the little that M9-T14 needs.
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
 * The level itself is written by M9-T10 (the level's door), which is where
 * the rows come from; this module only reads the one fact the inventory
 * needs.
 */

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
