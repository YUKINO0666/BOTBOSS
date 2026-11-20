import type { Db } from '@/db/database'
import { personPredicate } from '@/db/scope'
import { unownedScope, type PersonScope } from '@/domain/people/scope'
import { planRetention, RETAINED_RUNS_PER_OWNER, type RetentionOutcome } from '@/domain/runs/retention'

/**
 * The bound, carried out on the disk (D-143).
 *
 * **This is the only place that removes a run's rows.** The judgement — *which*
 * runs fall beyond the bound — is pure and lives in
 * `src/domain/runs/retention.ts`; this module does the deleting and nothing
 * else decides anything.
 *
 * ## One owner's rows, and no other's
 *
 * The prune is asked for **one owner** and reaches only that owner's rows.
 * The scope is built here and never taken from the caller, so a prune cannot
 * be aimed at somebody else's rows by accident: a person's bucket is
 * `person_id = ?`, and the rows that belong to **nobody** are a bucket of
 * their own (M8-T5's three spellings).
 *
 * ## What goes with a run
 *
 * A run's own rows — its steps, its checks, its report and its evidence index
 * — go with it, **in the order the foreign keys ask for**: the evidence
 * first (it points at a step), then the report, the checks and the steps,
 * and the run last.
 *
 * ## The two things that point **at** a run
 *
 * - **A run that follows it** (`parent_run_id`). The link is **cleared**, not
 *   left dangling: the hunt's page prints the name of the run a wave follows
 *   (`· follows <id>`), and a link to a run that is no longer stored would be
 *   a dead link on the screen. A wave whose parent is not here sits at the
 *   top of the chain — which is what the wave tree already does with a wave
 *   whose parent was pruned (`src/domain/campaign/wave-tree.ts`).
 * - **An item it unlocked** (`person_items.unlocked_by_run_id`). This one is
 *   **not** cleared: the fact "this item was unlocked by that run" is worth
 *   keeping, so the run is **protected** instead and stays. There are a
 *   handful of items, so the bound moves by a handful of runs.
 *
 * ## A team's root is protected too
 *
 * A member of a team names its **root** (`team_id`), and the team's report is
 * built from the rows of every member. A root that was pruned would leave the
 * report showing half a team — and half a team is not a team. So a run named
 * by a **kept** run as its team's root is protected.
 *
 * The protection is read from the rows in the **same bucket** and in the same
 * order the bound keeps them, so the protection and the bound cannot disagree
 * about which runs are kept.
 */

/** What the prune did. */
export type { RetentionOutcome }

/**
 * Remove the runs that fall beyond the bound — one owner's runs, and only
 * that owner's.
 *
 * The caller's own write is what triggers it, so the bound holds from the
 * moment a person starts running more than the bound keeps.
 *
 * @param db The database.
 * @param owner Whose runs to prune. Absent (or the empty id) means the rows
 *   that belong to **nobody**.
 * @param cap How many runs to keep.
 */
export function pruneRunsBeyondRetention(
  db: Db,
  owner: { readonly personId?: string },
  cap: number = RETAINED_RUNS_PER_OWNER,
): RetentionOutcome {
  const scope = bucketScope(owner)
  const where = personPredicate(scope)

  const rows = db.all<{ id: string; started_at: number }>(
    `SELECT id, started_at FROM test_runs WHERE ${where.sql}`,
    where.params,
  )

  const plan = planRetention(
    rows.map((row) => ({ id: row.id, startedAt: row.started_at })),
    cap,
  )
  if (plan.refusal !== undefined) return { pruned: 0, reason: plan.refusal }

  const protectedIds = protectedRunIds(db, scope, cap)
  const doomed = plan.prune.filter((id) => !protectedIds.has(id))
  if (doomed.length === 0) return { pruned: 0 }

  db.transaction(() => {
    // **Every link into the doomed set is cleared first** — from the kept
    // runs that follow one of them, and from the doomed runs themselves (a
    // doomed run may follow another doomed run, and the older one goes
    // first). After this statement no row points at a doomed run, so the
    // deletes below cannot break a foreign key.
    for (const id of doomed) {
      db.run('UPDATE test_runs SET parent_run_id = NULL WHERE parent_run_id = ?', [id])
    }

    for (const id of doomed) {
      db.run('DELETE FROM evidence WHERE run_id = ?', [id])
      db.run('DELETE FROM bug_reports WHERE run_id = ?', [id])
      db.run('DELETE FROM verification_checks WHERE run_id = ?', [id])
      db.run('DELETE FROM test_steps WHERE run_id = ?', [id])
      db.run('DELETE FROM test_runs WHERE id = ?', [id])
    }
  })

  return { pruned: doomed.length }
}

/**
 * The bucket one owner owns.
 *
 * A person's own rows, or — when there is no person — the rows that belong to
 * **nobody**: a `NULL` owner and the empty id are the same thing (M8-T5).
 */
function bucketScope(owner: { readonly personId?: string }): PersonScope {
  if (owner.personId === undefined || owner.personId === '') return unownedScope()
  return { personId: owner.personId, includesUnowned: false }
}

/**
 * The runs that are **not** pruned, whatever the bound says.
 *
 * Two kinds, and both are facts that would otherwise be broken:
 *
 * - the **root of a team** that a kept run belongs to — so a team's report is
 *   never half a team;
 * - a run an **item** was unlocked by — so the inventory keeps saying which
 *   run earned it.
 *
 * The item's own rows are read **without** a scope on purpose: the foreign
 * key that names the run is the database's, not a person's, and a row in
 * another person's inventory still points at this run. Protecting it leaks
 * nothing — the answer is a count.
 */
function protectedRunIds(db: Db, scope: PersonScope, cap: number): Set<string> {
  const where = personPredicate(scope)

  // The team's roots, named by a run that the bound **keeps**. The kept runs
  // are the newest ones of the bucket — the same order the bound keeps them
  // in, so the two cannot disagree.
  const roots = db.all<{ team_id: string }>(
    `SELECT DISTINCT t.team_id AS team_id FROM test_runs t
      WHERE t.team_id IS NOT NULL
        AND t.id IN (
          SELECT id FROM test_runs WHERE ${where.sql} ORDER BY started_at DESC, id DESC LIMIT ?
        )`,
    [...where.params, cap],
  )

  // The runs an item was unlocked by.
  const unlocked = db.all<{ unlocked_by_run_id: string }>(
    'SELECT DISTINCT unlocked_by_run_id FROM person_items WHERE unlocked_by_run_id IS NOT NULL',
  )

  const protectedIds = new Set<string>()
  for (const row of roots) protectedIds.add(row.team_id)
  for (const row of unlocked) protectedIds.add(row.unlocked_by_run_id)
  return protectedIds
}
