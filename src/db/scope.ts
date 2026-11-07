import type { PersonScope } from '@/domain/people/scope'

/**
 * The SQL that narrows a query to one person's rows.
 *
 * **One place builds the predicate.** The repositories do not each decide what
 * "this person's rows" means — they ask here. Two repositories that built
 * their own would eventually disagree, and the one that disagreed in the
 * permissive direction would be a leak nobody could see.
 *
 * ## Two shapes, and why
 *
 * - **The room** — `person_id = ?`. A person sees their own rows and nothing
 *   else. A row that belongs to nobody belongs to nobody.
 * - **Loopback** — `(person_id = ? OR person_id IS NULL)`. The machine is the
 *   perimeter, so the rows written before the room existed were the
 *   operator's, and the operator still sees them.
 *
 * The column is a parameter so that the same predicate can be used for a
 * table that names its owner differently — and so that a caller cannot
 * accidentally apply it to the wrong column by writing the SQL by hand.
 */

/** The `WHERE` fragment, and the values it binds. */
export type PersonPredicate = {
  /** The SQL, with `?` where a value goes. */
  sql: string
  /** The values, in the order the `?`s appear. */
  params: readonly string[]
}

/**
 * The predicate that narrows a query to the scope's rows.
 *
 * `column` names the column that holds the owner. It is not validated against
 * a list of tables — it is a constant in this codebase, written by a person
 * reading the query it goes into, and the queries that use it are the only
 * ones that could leak.
 */
export function personPredicate(
  scope: PersonScope,
  column: string = 'person_id',
): PersonPredicate {
  if (scope.includesUnowned) {
    return {
      sql: `(${column} = ? OR ${column} IS NULL)`,
      params: [scope.personId],
    }
  }
  return { sql: `${column} = ?`, params: [scope.personId] }
}
