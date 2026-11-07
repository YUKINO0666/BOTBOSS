import { SHOP_PRIVATE_NAMESPACE } from '@/domain/shop/store-paths'
import type { ArchetypeReach } from '@/domain/rogue/app-kind'
import { APP_KINDS, type AppKindId } from '@/domain/rogue/app-kinds'
import type { PathPolicy } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The **level's own allowlist** (M9-T5).
 *
 * ## What this is
 *
 * A run may only touch the paths its **target** declares (spec §9, rule 5).
 * The demo's declaration is one fixed list — every page the demo shop serves —
 * because the missions that ship today all walk the whole shop. A **level** is
 * a different project with different pages (D-085), and its run must not be
 * able to touch the pages the level does not have: a level with no checkout
 * must not be checked out, and a level that walks no product page must not
 * reach one.
 *
 * So a level's run gets its **own** policy, built from the level and from the
 * **app kind** the level names: the app kind's closed table of paths, and the
 * **product ids** of the app's own content.
 *
 * ## Where the paths come from
 *
 * A level's route is a list of **kinds of page** — the app kind's own surfaces
 * — not of paths: the search state and the front page are the same path and
 * different pages, and the promo box is a region of the basket rather than a
 * path at all. So the paths come from the app kind's **table**, and the table
 * is the only place a path is named.
 *
 * The table is **closed**, and it is the *only* place a path is named. So a
 * level cannot smuggle a path in: the level says which kinds it walks, and the
 * table says what those kinds may reach. A level that walks every kind of its
 * app may therefore touch exactly what a demo mission may touch — no more —
 * and the table's own test holds that promise against the demo's list.
 *
 * ## The back door
 *
 * The shop has a back door — `/__test__/…` — where the arena arms the shop's
 * scenario and resets it. A run may never reach it, and two things hold that
 * line, told apart on purpose:
 *
 * 1. **the table names no back-door path** — the table's own test says so;
 * 2. **the builder refuses** a table that does, so a table that grows one
 *    cannot become a policy.
 *
 * The second is the one that can be *proved* to fail, because the table is a
 * **parameter**: a test hands the builder a table that names the back door and
 * watches it refuse (rule 9 — a check that cannot fail is not a check).
 *
 * ## What this module does not do
 *
 * It does not decide **which** level a run walks, and it does not open a
 * browser. It is the policy and nothing else: the arena's door (M9-T10) and
 * the level's plan (M9-T11) are what carry a level into a run.
 */

/**
 * The part of a level the allowlist is built from.
 *
 * Structural on purpose: the **private** level (`level.ts`) and the **public**
 * level (`public-level.ts`) both satisfy it, and neither has to be imported
 * here — so this module holds no boss and no symptom, and a client may import
 * it.
 */
export type LevelRoute = {
  /** Which project under test this is (D-085). */
  readonly app: AppKindId
  /** The kinds of page the run walks. */
  readonly route: readonly string[]
  /** The content the app serves — their ids are the ones a run may reach. */
  readonly items: readonly { readonly id: string }[]
}

export type LevelPolicyResult =
  | { ok: true; policy: PathPolicy }
  | { ok: false; reason: string }

export type LevelTargetResult =
  | { ok: true; target: TargetDeclaration }
  | { ok: false; reason: string }

/**
 * Is this path the shop's back door?
 *
 * The query string is dropped first, exactly as the navigation guard drops it
 * before matching: `/__test__/scenario?world=…` is the same door as
 * `/__test__/scenario`, and a door is a door whatever is written on it.
 */
export function isBackDoorPath(path: string): boolean {
  const pathname = path.split('?')[0] ?? '/'
  return (
    pathname === SHOP_PRIVATE_NAMESPACE || pathname.startsWith(`${SHOP_PRIVATE_NAMESPACE}/`)
  )
}

/**
 * Build the policy a level's run is held to.
 *
 * The level says which **kinds** of page it walks; the app kind's table says
 * what those kinds may reach; the level's own **content** says which ids of
 * the app's collection a run may reach. Nothing else is named, so nothing else
 * can be reached.
 *
 * The table is a parameter so that the **back-door refusal** can be proved to
 * fail: a test hands this function a table that names `/__test__/…` and
 * watches it refuse rather than hand out a policy that reaches the back door.
 */
export function buildLevelPolicy(
  level: LevelRoute,
  table?: Readonly<Record<string, ArchetypeReach>>,
): LevelPolicyResult {
  const app = APP_KINDS[level.app]
  if (app === undefined) {
    return { ok: false, reason: `"${level.app}" is not a kind of app the arena knows` }
  }
  const reach = table ?? app.reach

  const allowed = new Set<string>()
  const collections: { prefix: string; ids: readonly string[] }[] = []
  for (const archetype of level.route) {
    const page = reach[archetype]
    if (page === undefined) {
      return { ok: false, reason: `"${archetype}" is not a kind of page the app knows` }
    }

    for (const path of page.paths) {
      if (isBackDoorPath(path)) {
        return {
          ok: false,
          reason: `the "${archetype}" page reaches the shop's back door`,
        }
      }
      allowed.add(path)
    }

    const prefix = page.collection
    if (prefix === undefined) continue

    const ids = level.items.map((item) => item.id)
    for (const id of ids) {
      if (isBackDoorPath(`${prefix}${id}`)) {
        return {
          ok: false,
          reason: `the "${archetype}" page reaches the shop's back door`,
        }
      }
    }
    collections.push({ prefix, ids })
  }

  return { ok: true, policy: { allowed: [...allowed], collections } }
}

/**
 * The target a level's run is held to: the shop, with the level's own paths.
 *
 * A level is a **shop**, not a place — the origin and the addresses are the
 * shop's, and only the paths change. So the base target is copied and its
 * policy replaced; nothing else about it moves.
 */
export function levelTarget(base: TargetDeclaration, level: LevelRoute): LevelTargetResult {
  const policy = buildLevelPolicy(level)
  if (!policy.ok) return { ok: false, reason: policy.reason }

  return { ok: true, target: { ...base, paths: policy.policy } }
}
