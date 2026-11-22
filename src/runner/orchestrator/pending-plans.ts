import type { ObjectiveBrief } from '@/domain/objectives/brief'
import type { PlannerMode, TestPlan } from '@/domain/plans/plan'
import { scopeOwns, unownedScope, type PersonScope } from '@/domain/people/scope'

/**
 * The plans the arena has issued and is waiting for an approval for.
 *
 * D-044's rule is the one this store exists to keep: **the server keeps the
 * plan and the browser names it by id.** The digest is a hash, not a secret,
 * so a client that could send the plan *and* the digest could send a plan of
 * its own making and the approval would be a formality. So the browser says
 * *"I approve plan 7"*, and the plan that runs is the server's own copy of
 * plan 7.
 *
 * ## One store, several doors
 *
 * The mission door (`POST /api/runs`) and the market door
 * (`POST /api/campaigns`) both issue a plan and both wait for an approval of
 * it, so both use **this** store. Two stores would be two sets of rules, and
 * the second set would be the one nobody audited.
 *
 * ## What a pending plan carries besides the plan
 *
 * - **where it came from** — the mission's own plan, or a lead bought from
 *   the market — so the run says so (rule 8);
 * - **the campaign it belongs to**, so the run is filed in the right hunt and
 *   the pool is charged;
 * - **the run it follows**, so the hunt is a chain and not a list;
 * - **the actions it has claimed**, so the pool knows what is already spoken
 *   for before the run has even started.
 *
 * On `globalThis`, so the store survives a module reload: the dev server
 * reloads a route module when its source changes, and a prepared plan that
 * vanished with the reload would be a plan the player approved and could not
 * run.
 */

/** A plan the arena issued, waiting to be approved. */
export type PendingPlan = {
  /** The handle the approval comes back with. */
  id: string
  /**
   * Whose plan this is.
   *
   * Absent means the plan belongs to **nobody**. The room has more than one
   * person in it (D-071), and a plan prepared for one of them must not be
   * approvable by the other — so the plan remembers who it was prepared for.
   */
  ownerId?: string
  /** The mission the plan is for. */
  missionId: string
  /** The plan itself — the server's copy, never the browser's. */
  plan: TestPlan
  /** Where the plan came from (rule 8). */
  plannerMode: PlannerMode
  /** The digest of the plan. */
  digest: string
  /** When the plan was prepared. */
  preparedAt: number
  /**
   * Where the plan was issued: the mission's own door, the market, the
   * level's door (M9-T10), or **the objective door** (M11-T1).
   */
  source: 'mission' | 'lead' | 'look' | 'reverify' | 'level' | 'objective'
  /**
   * The objective a person wrote (M11-T1).
   *
   * Absent for every other door ✅ — a mission's plan has the mission's own
   * objective ✅, a level's plan has the level's ✅, and a market plan has
   * neither ✅. It is here because the run's row needs **the person's own
   * words** ✅ — the report names them ✅, and the run's own **mission**
   * column stays empty ✅ (the catalogue does not have this objective ✅).
   */
  objective?: ObjectiveBrief
  /**
   * The level the plan is for, when it came from the level's door (M9-T10).
   *
   * The level's **id**, not its boss: the id is public (the seed is public, so a
   * record that names a seed means one level), while the boss is the private
   * face and never leaves the server.
   *
   * Absent for a mission's own plan, for a lead bought from the market and for
   * a re-verification.
   */
  levelId?: string
  /**
   * The lead that was bought, when the plan came from the market.
   *
   * Absent for a mission's own plan and for a re-verification.
   */
  leadId?: string
  /**
   * The look that was bought, when the plan came from the market's **quick
   * looks** (D-125).
   *
   * **A look is not a lead** — it claims nothing, it enters no raid, and it
   * has a column of its own in the rows (`test_runs.look_id`). So it is
   * recorded apart, and a row that names one names the other not at all.
   */
  lookId?: string
  /**
   * The **world** the plan is played in (M11-T2).
   *
   * **A capability** ✅ (D-079 ✅) — it is held in memory ✅ ✅, it never
   * reaches the plan ✅ ✅, the evidence ✅ ✅, the report ✅ ✅ or the client
   * ✅ ✅ — and it is here because a mission of **another app** ✅ ✅ is played
   * in a shop that was **armed for it** ✅ ✅, in a world of its own ✅ ✅ ✅.
   *
   * Absent for every other plan ✅ ✅ — those are played in the world the
   * caller already stands in ✅ ✅ ✅.
   */
  worldId?: string
  /** The campaign the run belongs to, when it belongs to one. */
  campaignId?: string
  /** The run this one follows, when it follows one. */
  parentRunId?: string
  /**
   * The actions the plan has claimed from the campaign's pool.
   *
   * Absent when the plan belongs to no campaign. When it is present, the
   * campaign's ledger is holding this many actions until the run finishes —
   * so two approvals cannot spend the same actions.
   */
  claimedActions?: number
}

/**
 * How long a prepared plan waits for an approval.
 *
 * Long enough for a person to read the plan and decide, short enough that the
 * store does not accumulate plans nobody will ever approve. An expired plan is
 * refused, not run: the person approved a plan they saw minutes ago, and
 * nothing here has changed since — but a plan that sits for an hour is a plan
 * the world has moved on from.
 */
export const PENDING_PLAN_TTL_MS = 15 * 60 * 1000

const PENDING_KEY = '__botBossPendingPlans'

type PendingStore = Map<string, PendingPlan>

function pendingStore(): PendingStore {
  const holder = globalThis as Record<string, unknown>
  const existing = holder[PENDING_KEY]
  if (existing instanceof Map) return existing as PendingStore

  const store: PendingStore = new Map()
  holder[PENDING_KEY] = store
  return store
}

/** Forget every prepared plan. For tests. */
export function clearPendingPlans(): void {
  pendingStore().clear()
}

/** Keep a plan, waiting for its approval. */
export function storePendingPlan(pending: PendingPlan): void {
  pendingStore().set(pending.id, pending)
}

/**
 * The plan with that id, when it is still there and still fresh.
 *
 * An expired plan is **removed** and refused. It is not run: the person
 * approved a plan they saw a while ago, and the shop may have changed since.
 *
 * **The scope says whose plan it is** (M8-T2, D-071). A plan prepared for
 * somebody else is not found — the plan's id is not the question, the owner is.
 * A caller that names no scope gets the narrowest reading: only the plans
 * that belong to nobody.
 */
export function findPendingPlan(
  id: string,
  now: number,
  scope: PersonScope = unownedScope(),
  ttlMs: number = PENDING_PLAN_TTL_MS,
): PendingPlan | undefined {
  const store = pendingStore()
  const pending = store.get(id)
  if (pending === undefined) return undefined

  if (now - pending.preparedAt > ttlMs) {
    store.delete(id)
    return undefined
  }

  if (!scopeOwns(scope, pending.ownerId)) return undefined

  return pending
}

/**
 * Take a plan out of the store, so it cannot be approved twice.
 *
 * **The scope is checked before the plan is taken.** A plan that is not the
 * caller's is left where it is — the caller has no business consuming it, and
 * taking it would take it away from the person who may.
 */
export function takePendingPlan(
  id: string,
  scope: PersonScope = unownedScope(),
): PendingPlan | undefined {
  const store = pendingStore()
  const pending = store.get(id)
  if (pending === undefined) return undefined
  if (!scopeOwns(scope, pending.ownerId)) return undefined
  store.delete(id)
  return pending
}

/** A plan's id. */
export function newPlanId(at: number): string {
  return `plan-${at.toString(36)}-${randomSuffix()}`
}

/** A few characters that make an id unique. */
export function randomSuffix(): string {
  const bytes = new Uint8Array(3)
  globalThis.crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
