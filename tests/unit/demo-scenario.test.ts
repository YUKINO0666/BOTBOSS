import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { DEFAULT_RULES, PRODUCTS } from '../../demo/data.mjs'
import {
  DEFECTS,
  DEFECT_IDS,
  resetDefectOverrides,
  setDefectEnabled,
} from '../../demo/defects.mjs'
import { defaultScenario, validateScenario } from '../../demo/scenario.mjs'
import { server, reset } from '../../demo/server.mjs'
import { FAULT_FAMILIES } from '../../src/domain/rogue/fault-grammar'
import { DEMO_ALLOWED_PATHS, isAllowedDemoPath } from '../../src/domain/targets/allowlist'
import { createDemoProbes, createDemoSession, type DemoProbe } from './helpers/demo-probes'

/**
 * The shop's **active scenario** (M9-T3).
 *
 * A roguelike needs a new shop every run, and a new shop is the same shop with
 * different numbers: a different catalogue, different rules, and **one fault
 * switched on**. So the shop reads those three things from a **scenario**, and
 * this file says what that means:
 *
 * 1. the **default scenario is the shop of today**, byte for byte — the shop
 *    nobody asked to change behaves exactly as it did;
 * 2. the **arming door is the arena's**, guarded like the reset hook, and out
 *    of a run's reach;
 * 3. the shop **really reads** its products, its rules and its armed fault from
 *    the scenario — a scenario that changed nothing would be a scenario that
 *    proved nothing;
 * 4. and the fault that is armed is **caught**, and the fault that is off is
 *    **not** — for every fault the catalogue has, not for the ones that are
 *    easy.
 *
 * The probes are the characterisation suite's own probes
 * (`tests/unit/helpers/demo-probes.ts`): the same journeys, asked of a shop
 * whose fault was armed **through the scenario** instead of through the test's
 * own override map. One copy of a probe, two ways of arming the fault.
 */

/** @type {string} */
let base = ''

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('server did not bind')
  base = `http://127.0.0.1:${address.port}`
})

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())))
})

beforeEach(() => reset())

afterEach(() => reset())

/** Arm a scenario the way the arena does: the door, and the header it needs. */
async function arm(
  scenario: unknown,
  init: { header?: boolean; worldId?: string } = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers: Record<string, string> = { 'content-type': 'application/json; charset=utf-8' }
  if (init.header !== false) headers['X-Demo-Reset'] = '1'
  const body: Record<string, unknown> = { scenario }
  if (init.worldId !== undefined) body.worldId = init.worldId

  const response = await fetch(`${base}/__test__/scenario`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
  const answer = (await response.json().catch(() => ({}))) as Record<string, unknown>
  return { status: response.status, body: answer }
}

/** What the store says about its worlds — the door's own look inside. */
async function worlds(): Promise<
  { id: string; armedFaults: string[]; productIds: string[] }[]
> {
  const response = await fetch(`${base}/__test__/worlds`, { headers: { 'X-Demo-Reset': '1' } })
  const answer = (await response.json()) as { worlds: { id: string; armedFaults: string[]; productIds: string[] }[] }
  return answer.worlds
}

/** The scenario of today, with a different set of armed faults. */
function withArmedFaults(armedFaults: string[]) {
  return { ...defaultScenario(), armedFaults }
}

describe('the default scenario is the shop of today', () => {
  it('carries the catalogue, the rules and the shipped faults, and nothing else', () => {
    const scenario = defaultScenario()

    // The catalogue is the shop's own catalogue — the same objects, so the
    // default scenario cannot drift from the code it came from.
    expect(scenario.products).toBe(PRODUCTS)
    expect(scenario.rules).toBe(DEFAULT_RULES)

    // The armed faults are the registry's **shipped** flags: a defect that is
    // switched on in the registry is on in the default scenario, and one that
    // is off is off.
    const shipped = DEFECT_IDS.filter((id) => DEFECTS[id]?.enabled === true)
    expect(scenario.armedFaults).toEqual(shipped)
  })

  it('is a scenario the shop accepts', () => {
    const validated = validateScenario(defaultScenario())
    expect(validated.ok, 'the default scenario must be one the shop takes').toBe(true)
  })

  it('leaves a fresh world selling today’s catalogue with today’s faults', async () => {
    // A visitor with no cookie gets a new world — and that world is the shop of
    // today: the same six products and the same nine faults.
    await fetch(`${base}/`)
    const [world] = await worlds()
    expect(world, 'the shop has no world to look at').toBeDefined()
    expect(world!.productIds).toEqual(PRODUCTS.map((product) => product.id))
    expect(world!.armedFaults).toEqual(
      DEFECT_IDS.filter((id) => DEFECTS[id]?.enabled === true),
    )
  })
})

describe('the scenario names the app it arms', () => {
  it('refuses a scenario that names another app', () => {
    // The shop knows what it is: a scenario written for a task board is not a
    // shop's scenario, and the shop says so rather than arming half of it.
    const validated = validateScenario({ ...defaultScenario(), app: 'task-board' })

    expect(validated.ok).toBe(false)
    if (validated.ok) return
    expect(validated.reason).toContain('task-board')
  })

  it('accepts a scenario that names this app, and keeps the shape it has always read', () => {
    // The name is **stripped** before the scenario is kept, so the world's
    // scenario is the three fields the shop has always read — and nothing else
    // rides along with it.
    const validated = validateScenario({ ...defaultScenario(), app: 'shop' })

    expect(validated.ok, validated.ok ? '' : validated.reason).toBe(true)
    if (!validated.ok) return
    expect(Object.keys(validated.scenario).sort()).toEqual(['armedFaults', 'products', 'rules'])
  })
})

describe('the arming door', () => {
  it('is closed to anything that is not the arena', async () => {
    const answer = await arm(withArmedFaults([]), { header: false })
    expect(answer.status).toBe(403)
    expect(answer.body.ok).toBe(false)
  })

  it('refuses a body it cannot read', async () => {
    const response = await fetch(`${base}/__test__/scenario`, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8', 'X-Demo-Reset': '1' },
      body: 'not json at all',
    })
    expect(response.status).toBe(400)
  })

  it('refuses a body carrying a field it does not name', async () => {
    const response = await fetch(`${base}/__test__/scenario`, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8', 'X-Demo-Reset': '1' },
      body: JSON.stringify({ scenario: defaultScenario(), surprise: true }),
    })
    expect(response.status).toBe(400)
  })

  it('refuses a scenario that does not check out, and keeps the one it had', async () => {
    // Arm something real first, so "keeps the one it had" means something.
    await arm(withArmedFaults(['cart-total-omits-shipping']))
    await fetch(`${base}/`)

    const broken = await arm({ ...defaultScenario(), armedFaults: ['not-a-fault-this-shop-has'] })
    expect(broken.status).toBe(400)

    const [world] = await worlds()
    expect(world!.armedFaults).toEqual(['cart-total-omits-shipping'])
  })

  it('refuses a world it has never heard of', async () => {
    const answer = await arm(defaultScenario(), { worldId: 'a-world-that-does-not-exist' })
    expect(answer.status).toBe(404)
  })

  it('arms the world it is given, and that world takes the scenario', async () => {
    // The arena arms **the world the run will walk in** (D-079): the world's
    // name is a capability, and the run follows the world's own session. So
    // the door must be able to change a world that **already exists** — and
    // the world must take the scenario it is given, not keep what it had.
    //
    // This is the **one** path that goes through `applyScenario`. A visitor
    // who arrives fresh walks into a world built from the scenario (the
    // store's own `freshWorld`); a world the arena **names** is changed where
    // it stands. Without this test that second path has no guard at all, and
    // a world could keep its old catalogue after it was armed a new one.
    const visitor = createDemoSession(() => base)
    await visitor.text('/')
    const worldId = visitor.cookie('world')
    expect(worldId, 'the visitor did not get a world of its own').toBeTruthy()

    const levelProduct = {
      ...PRODUCTS[0]!,
      id: 'level-blend',
      name: 'Level Blend',
      nameTh: 'เบลนด์ด่านนี้',
      prices: { 250: 999 },
      stock: 3,
    }
    const armed = await arm({ ...defaultScenario(), products: [levelProduct] }, { worldId: worldId! })
    expect(armed.status, 'the world was refused').toBe(200)

    // **The same visitor** — the same cookie, so the same world. The world
    // took the scenario it was armed with, and the shop of today is gone.
    const home = await visitor.text('/')
    expect(home).toContain('Level Blend')
    expect(home).not.toContain('Doi Tang Kolo')
  })

  it('is not in the runner’s allowlist', () => {
    // D-024: a run may never re-arm the shop it is testing. A plan that could
    // arm the shop could turn it into whatever it liked and then report on it.
    expect(DEMO_ALLOWED_PATHS as readonly string[]).not.toContain('/__test__/scenario')
    expect(isAllowedDemoPath('/__test__/scenario')).toBe(false)
  })
})

describe('the shop reads the scenario', () => {
  it('reads its catalogue', async () => {
    const levelProduct = {
      ...PRODUCTS[0]!,
      id: 'level-blend',
      name: 'Level Blend',
      nameTh: 'เบลนด์ด่านนี้',
      prices: { 250: 999 },
      stock: 3,
    }
    const answer = await arm({ ...defaultScenario(), products: [levelProduct] })
    expect(answer.status).toBe(200)

    // A client with no cookie walks into a **new** world — and that world is
    // the shop the scenario described.
    const shop = createDemoSession(() => base)
    const home = await shop.text('/')
    expect(home).toContain('Level Blend')
    expect(home).not.toContain('Doi Tang Kolo')

    // And the stock is the scenario's stock — the stock belongs to the
    // catalogue, and the catalogue is what the scenario changes.
    await shop.post('/cart/add', { productId: 'level-blend', weightGrams: '250' })
    const cart = await shop.text('/cart')
    expect(cart).toContain('฿999')
  })

  it('reads its rules', async () => {
    const rules = {
      ...DEFAULT_RULES,
      shippingFlat: 120,
      freeShippingThreshold: 1000,
      vatRate: 0.1,
      promoCodes: {},
    }
    // **No fault armed.** The shop of today ships `cart-total-omits-shipping`
    // switched on, and that fault drops the postage out of the total — so a
    // scenario that kept the shipped faults would be reading the *fault* and
    // calling it the rules. The rules are what is under test here, so nothing
    // else may touch the figures.
    const answer = await arm({ ...defaultScenario(), rules, armedFaults: [] })
    expect(answer.status).toBe(200)

    const shop = createDemoSession(() => base)
    await shop.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    const cart = await shop.text('/cart')

    // ฿420 of goods, ฿120 of postage, 10% tax: ฿582. The shop of today
    // would have said ฿509.40 (฿50 of postage, 7% tax).
    expect(cart).toContain('฿120')
    expect(cart).toContain('฿42')
    expect(cart).toContain('฿582')
  })

  it('reads its armed fault', async () => {
    await arm(withArmedFaults(['cart-total-omits-shipping']))

    const brokenShop = createDemoSession(() => base)
    await brokenShop.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    const broken = await brokenShop.text('/cart')
    expect(broken).toContain('฿449.40')

    // The same shop with the fault off says the total the lines add up to. A
    // **new** client walks into a new world — and the scenario it inherits is
    // the one that was armed last.
    await arm(withArmedFaults([]))
    const correctShop = createDemoSession(() => base)
    await correctShop.post('/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    const correct = await correctShop.text('/cart')
    expect(correct).toContain('฿499.40')
  })
})

describe('rule 9: the armed fault is caught, and the fault that is off is not', () => {
  /**
   * Every family **of the shop**, and the probe that sees its fault.
   *
   * The catalogue and the shop's registry agree in both directions (M9-T1), so
   * a family's id **is** the shop's defect id — the two tables can be walked
   * together.
   *
   * The catalogue now holds **two** apps (D-085, M9-T18), and this file is
   * about the shop: the board's families belong to the board's own probes,
   * in the board's own file (`tests/unit/demo-board.test.ts`). A shop's probe
   * walking into a board would be a probe of the wrong app — and the two apps
   * do not even share a page.
   */
  const families = FAULT_FAMILIES.filter((family) => family.app === 'shop').map((family) => ({
    id: family.id,
    kind: family.judge.kind,
    sense: family.judge.sense,
  }))

  const probes: Record<string, DemoProbe> = createDemoProbes(() => base)

  it('every family has a probe, and every probe is a fault the shop knows', () => {
    for (const family of families) {
      expect(probes[family.id], `${family.id} has no probe to see it`).toBeTypeOf('function')
      expect(DEFECT_IDS, `${family.id} is not a defect in the registry`).toContain(family.id)
    }
  })

  it('a fault armed through the scenario is caught, and is not caught when it is off', async () => {
    for (const family of families) {
      const probe = probes[family.id]!

      // The fault, armed through the shop's own scenario. **No reset in
      // between**: the store's reset takes the armed scenario with it, and the
      // probe's own client walks into a new world that inherits the scenario
      // that was armed last.
      const armed = await arm(withArmedFaults([family.id]))
      expect(armed.status, `${family.id}: the shop refused the scenario`).toBe(200)
      const on = await probe()
      expect(
        on,
        `${family.id}: the fault is armed but nothing catches it (judge: ${family.kind}/${family.sense})`,
      ).toBe(true)

      // The same fault, off.
      await arm(withArmedFaults([]))
      const off = await probe()
      expect(
        off,
        `${family.id}: the fault is off but something still catches it — the probe cannot fail`,
      ).toBe(false)
    }
  })

  it('the two ways of arming a fault give the same answer', async () => {
    // The characterisation suite (`tests/unit/demo-defects.test.ts`) keeps its
    // own copy of these probes — M9-T3's acceptance says those tests pass
    // **unchanged**, so that file is not this milestone's to edit. Two copies
    // of a probe are two things to keep in step, and what holds them together
    // is not a promise in a comment: it is this test.
    //
    // Every fault is armed **both ways** — through the test's own override map
    // (the characterisation suite's way) and through the shop's scenario (the
    // way a level is built) — and the two must give the same answer. A copy
    // that drifted would give two answers, and this goes red.
    for (const family of families) {
      const probe = probes[family.id]!

      // The override way: everything off, this one on.
      resetDefectOverrides()
      for (const known of DEFECT_IDS) setDefectEnabled(known, false)
      setDefectEnabled(family.id, true)
      const byOverride = await probe()
      resetDefectOverrides()

      // The scenario way: the shop's armed faults, and **no override at all** —
      // an override wins over the scenario, so one left behind would hide the
      // very thing this test is asking about.
      await arm(withArmedFaults([family.id]))
      const byScenario = await probe()
      resetDefectOverrides()

      expect(
        byOverride,
        `${family.id}: the characterisation suite's own way does not show the fault`,
      ).toBe(true)
      expect(
        byScenario,
        `${family.id}: the scenario and the override disagree — the shop is not the same shop`,
      ).toBe(byOverride)
    }
  })
})
