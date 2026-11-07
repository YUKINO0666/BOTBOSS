import { describe, expect, it } from 'vitest'

import {
  buildLevelPolicy,
  isBackDoorPath,
  levelTarget,
  type LevelRoute,
} from '@/domain/rogue/level-allowlist'
import { APP_KINDS } from '@/domain/rogue/app-kinds'
import { PAGE_ARCHETYPES } from '@/domain/rogue/page-archetypes'
import {
  DEMO_ALLOWED_PATHS,
  DEMO_ORIGIN,
  DEMO_PATH_POLICY,
  isAllowedPath,
} from '@/domain/targets/allowlist'
import { checkPath, type TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The **level's own allowlist** (M9-T5) — the paths a level's run may touch.
 *
 * ## What is being held here
 *
 * A run may only touch the paths its target declares (spec §9, rule 5). The
 * demo's declaration is one fixed list, because the missions that ship today
 * all walk the whole shop. A **level** is a different shop, and its run must
 * not reach the pages the level does not have.
 *
 * The promises:
 *
 * - a **path outside the level** is refused — even when the demo's own policy
 *   allows it;
 * - the **arming endpoint is unreachable from a run**, so a plan may never
 *   arm the shop it is testing;
 * - the level's **own product ids** are the only ids of the product
 *   collection a run may reach;
 * - a level that walks **every** kind of page may touch exactly what a demo
 *   mission may touch — no more.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

/** The shop a level's run is against — the demo's, on loopback. */
const SHOP: TargetDeclaration = {
  origin: DEMO_ORIGIN,
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

/** One product, valid in every shape the level accepts. */
const PRODUCT = {
  id: 'house-blend',
  name: 'House Blend',
  nameTh: 'บลนด์บ้าน',
  price: 250,
  stock: 12,
}

/** The app the levels in this file are levels of — the shop (D-085). */
const SHOP_APP = 'shop'

/** A level that walks the given kinds and serves the given content. */
function aLevel(
  route: readonly string[],
  items: readonly { readonly id: string }[] = [PRODUCT],
): LevelRoute {
  return { app: SHOP_APP, route: route as LevelRoute['route'], items }
}

/** The policy a level's run is held to — refusing loudly if it cannot be built. */
function policyOf(level: LevelRoute) {
  const built = buildLevelPolicy(level)
  expect(built.ok, built.ok ? '' : built.reason).toBe(true)
  if (!built.ok) throw new Error(built.reason)
  return built.policy
}

describe('the level’s own allowlist', () => {
  it('allows a path the level walks', () => {
    const policy = policyOf(aLevel(['home', 'basket']))

    expect(isAllowedPath('/', policy)).toBe(true)
    expect(isAllowedPath('/cart', policy)).toBe(true)
    expect(isAllowedPath('/cart/add', policy)).toBe(true)
    expect(isAllowedPath('/cart/update', policy)).toBe(true)
    expect(isAllowedPath('/cart/remove', policy)).toBe(true)
  })

  it('gives the basket’s operations to the basket', () => {
    // The "add to basket" control is printed on every card, but what it does
    // is change **the basket** — and a level that has no basket may not change
    // one.
    const policy = policyOf(aLevel(['home']))

    expect(isAllowedPath('/cart', policy)).toBe(false)
    expect(isAllowedPath('/cart/add', policy)).toBe(false)
    expect(isAllowedPath('/cart/update', policy)).toBe(false)
    expect(isAllowedPath('/cart/remove', policy)).toBe(false)
  })

  it('lets a route that walks the basket change it, wherever the click came from', () => {
    // The search boss's route walks the search page and the basket, and the
    // card it clicks is on the search results — a page of the kind `search`,
    // which reaches `/` and nothing else. If the add belonged to the page,
    // that route could not add anything, and the boss could never be judged.
    const policy = policyOf(aLevel(['search', 'basket', 'checkout', 'orders']))

    expect(isAllowedPath('/', policy)).toBe(true)
    expect(isAllowedPath('/cart/add', policy)).toBe(true)
    expect(isAllowedPath('/cart', policy)).toBe(true)
  })

  it('refuses a path outside the level, even one the demo allows', () => {
    const policy = policyOf(aLevel(['home', 'basket']))

    // The demo's own policy allows all three — this level does not.
    expect(isAllowedPath('/checkout', DEMO_PATH_POLICY)).toBe(true)
    expect(isAllowedPath('/orders', DEMO_PATH_POLICY)).toBe(true)
    expect(isAllowedPath('/login', DEMO_PATH_POLICY)).toBe(true)

    expect(isAllowedPath('/checkout', policy)).toBe(false)
    expect(isAllowedPath('/orders', policy)).toBe(false)
    expect(isAllowedPath('/login', policy)).toBe(false)
  })

  it('refuses a path the shop does not serve at all', () => {
    const policy = policyOf(aLevel(PAGE_ARCHETYPES))

    expect(isAllowedPath('/admin', policy)).toBe(false)
    expect(isAllowedPath('/cart/../etc/passwd', policy)).toBe(false)
  })

  it('reaches the level’s own product ids, and no others', () => {
    const policy = policyOf(aLevel(['home', 'product'], [PRODUCT, { id: 'single-origin' }]))

    expect(isAllowedPath('/product/house-blend', policy)).toBe(true)
    expect(isAllowedPath('/product/single-origin', policy)).toBe(true)
    expect(isAllowedPath('/product/doi-tang-kolo', policy)).toBe(false)
  })

  it('refuses a product page that walks out of the collection', () => {
    const policy = policyOf(aLevel(['home', 'product']))

    expect(isAllowedPath('/product/house-blend/extra', policy)).toBe(false)
    expect(isAllowedPath('/product/../etc/passwd', policy)).toBe(false)
    expect(isAllowedPath('/product/', policy)).toBe(false)
  })

  it('has no product collection when the level walks no product page', () => {
    const policy = policyOf(aLevel(['home', 'basket']))

    expect(isAllowedPath('/product/house-blend', policy)).toBe(false)
  })

  it('is no wider than the demo’s own list', () => {
    // A level that walks **every** kind of page may touch exactly what a demo
    // mission may touch. The table and the demo's list are two names for the
    // shop's own pages, and they are held to each other here.
    const union = new Set<string>()
    for (const reach of Object.values(APP_KINDS.shop.reach)) {
      for (const path of reach.paths) union.add(path)
    }

    expect([...union].sort()).toEqual([...DEMO_ALLOWED_PATHS].sort())
  })
})

describe('the arming endpoint', () => {
  it('is unreachable from a run', () => {
    const policy = policyOf(aLevel(['home', 'basket', 'checkout']))

    expect(isAllowedPath('/__test__/scenario', policy)).toBe(false)
    expect(isAllowedPath('/__test__/reset', policy)).toBe(false)
    expect(isAllowedPath('/__test__/worlds', policy)).toBe(false)
  })

  it('is unreachable from a level that walks every kind of page', () => {
    // The strongest form of the claim: even the widest level — one that walks
    // every kind of page the shop has — cannot reach the back door.
    const policy = policyOf(aLevel(PAGE_ARCHETYPES))

    expect(isAllowedPath('/__test__/scenario', policy)).toBe(false)
    expect(isAllowedPath('/__test__/reset', policy)).toBe(false)
    expect(isAllowedPath('/__test__/worlds', policy)).toBe(false)
    expect(isAllowedPath('/__test__', policy)).toBe(false)
  })

  it('is refused with the guard’s own verdict, not a page of the shop’s', () => {
    const target = levelTarget(SHOP, aLevel(PAGE_ARCHETYPES))
    expect(target.ok).toBe(true)
    if (!target.ok) return

    const verdict = checkPath('/__test__/scenario', target.target)
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('BLOCKED_URL')
    expect(verdict.reason).toContain('allowlist')
  })

  it('is unreachable from the demo’s own policy too', () => {
    expect(isAllowedPath('/__test__/scenario', DEMO_PATH_POLICY)).toBe(false)
  })

  it('names no kind of page that reaches the back door', () => {
    for (const [archetype, reach] of Object.entries(APP_KINDS.shop.reach)) {
      for (const path of reach.paths) {
        expect(isBackDoorPath(path), `${archetype}: ${path}`).toBe(false)
      }
      if (reach.collection !== undefined) {
        expect(isBackDoorPath(reach.collection), archetype).toBe(false)
      }
    }
  })

  it('is the back door whatever is written on it', () => {
    expect(isBackDoorPath('/__test__/scenario')).toBe(true)
    expect(isBackDoorPath('/__test__/reset')).toBe(true)
    expect(isBackDoorPath('/__test__/worlds')).toBe(true)
    expect(isBackDoorPath('/__test__')).toBe(true)
    // The query string is dropped first: a door is a door whatever is written
    // on it, and the navigation guard drops the query string too.
    expect(isBackDoorPath('/__test__/scenario?world=4b1f')).toBe(true)
    // **The namespace itself, with something written on it.** This is the
    // case the split exists for: without it, the path is no longer the
    // namespace and no longer *under* it, so the door would read as an open
    // page.
    expect(isBackDoorPath('/__test__?world=4b1f')).toBe(true)
    expect(isBackDoorPath('/checkout')).toBe(false)
    expect(isBackDoorPath('/shop/__test__/scenario')).toBe(false)
  })

  it('refuses to build a policy from a table that names the back door', () => {
    const built = buildLevelPolicy(aLevel(['home']), {
      ...APP_KINDS.shop.reach,
      home: { paths: ['/', '/__test__/scenario'] },
    })

    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('back door')
  })

  it('refuses a kind of page it does not know', () => {
    const built = buildLevelPolicy({
      app: SHOP_APP,
      route: ['home', 'a-page-nobody-heard-of'] as unknown as LevelRoute['route'],
      items: [PRODUCT],
    })

    expect(built.ok).toBe(false)
    if (built.ok) return
    expect(built.reason).toContain('not a kind of page')
  })
})

describe('the run’s target', () => {
  it('is the shop, with the level’s own paths', () => {
    const target = levelTarget(SHOP, aLevel(['home', 'basket']))
    expect(target.ok).toBe(true)
    if (!target.ok) return

    // The address does not move: a level is a shop, not a place.
    expect(target.target.origin).toBe(SHOP.origin)
    expect(target.target.addresses).toEqual(SHOP.addresses)
    // The paths do.
    expect(target.target.paths).not.toBe(SHOP.paths)
    expect(isAllowedPath('/checkout', target.target.paths)).toBe(false)
    expect(isAllowedPath('/cart', target.target.paths)).toBe(true)
  })

  it('refuses a level it cannot build a policy for', () => {
    const target = levelTarget(SHOP, {
      app: SHOP_APP,
      route: ['a-page-nobody-heard-of'] as unknown as LevelRoute['route'],
      items: [PRODUCT],
    })

    expect(target.ok).toBe(false)
  })
})
