import { beforeEach, describe, expect, it } from 'vitest'

import { createLevelsHandler } from '../../src/app/api/levels/route'
import { DEFAULT_RUN_BUDGET } from '@/domain/runs/budget'
import type { PersonScope } from '@/domain/people/scope'
import { DEMO_ORIGIN, DEMO_PATH_POLICY } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { faultFamily, type FaultFamily } from '@/domain/rogue/fault-grammar'
import { parseLevel, type Level } from '@/domain/rogue/level'
import { appOf } from '@/domain/rogue/level-app'
import type { LevelAuthor } from '@/domain/rogue/level/author'
import { LevelRuns } from '@/runner/orchestrator/level-runs'
import { clearPendingPlans } from '@/runner/orchestrator/pending-plans'
import { clearRuns } from '@/runner/orchestrator/run-progress'
import { clearWorlds } from '@/runner/orchestrator/shop-worlds'
import type { ExecutePlan } from '@/runner/orchestrator/arena-runs'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import type { Scenario } from '@/domain/rogue/scenario'

/**
 * The **level's door**, as the route serves it (M9-T10).
 *
 * ## What is being held here
 *
 * The door itself is held in `tests/unit/rogue-level-runs.test.ts`. This file
 * holds the **route** — the seam between the browser and the door — and the
 * route has three jobs of its own:
 *
 * 1. **Who may call it.** The shared guard (`src/runner/http/same-origin.ts`)
 *    for a request that changes something, and the room's door (D-071) for a
 *    request with no session: in the room, a request with no session belongs
 *    to nobody, and nobody drives a browser.
 * 2. **What it accepts.** The body is **strict**: nothing rides along with an
 *    otherwise-valid request, and a `confirm` must name both the plan and the
 *    person approving it.
 * 3. **What it refuses.** A refusal from the door comes back with its **code**
 *    and its **reason**, so the page can say what happened in the door's own
 *    words instead of inventing one.
 *
 * ## Why this file exists at all
 *
 * Because the e2e cannot check the refusals: it walks in from the arena's own
 * page, which is by definition a same-origin request from a signed-in person.
 * The refusals are the half of the route nobody would otherwise walk.
 *
 * ## The browser never sends a plan
 *
 * The route names a plan by its **id** and the server runs its own copy
 * (D-044): the digest is a hash and not a secret, so a client that could send
 * a plan with a matching digest could send a plan of its own making and the
 * approval would be a formality. A body that carries a plan is refused.
 */

const ARENA_ORIGIN = 'http://127.0.0.1:3025'

/** The shop, as a run is allowed to see it. */
const BASE_TARGET: TargetDeclaration = {
  origin: DEMO_ORIGIN,
  addresses: ['127.0.0.1'],
  paths: DEMO_PATH_POLICY,
}

/** The world's name the door uses in these tests. */
const WORLD_ID = '11111111-1111-4111-8111-111111111111'

/** The seed the door uses in these tests. */
const SEED = 'seed-0001'

/** The clock these tests keep. */
const NOW = 1_700_000_000_000

/**
 * A request shaped the way a browser sends it.
 *
 * The URL is the shape Next.js builds from the path alone — no host, no port.
 * The route compares the `Origin` header with the `Host` header, never
 * `request.url`; see `src/runner/http/same-origin.ts` for why that
 * distinction is load-bearing.
 */
function browserRequest(
  body: unknown,
  options: { origin?: string | null; host?: string; secFetchSite?: string; raw?: string } = {},
): Request {
  const headers = new Headers()
  if (options.origin !== null) headers.set('origin', options.origin ?? ARENA_ORIGIN)
  headers.set('host', options.host ?? '127.0.0.1:3025')
  if (options.secFetchSite) headers.set('sec-fetch-site', options.secFetchSite)

  return new Request('http://localhost/api/levels', {
    method: 'POST',
    headers: { ...Object.fromEntries(headers.entries()), 'content-type': 'application/json' },
    body: options.raw ?? (typeof body === 'string' ? body : JSON.stringify(body)),
  })
}

/** The family these tests play: the shop's forgotten postage. */
function theFamily(): FaultFamily {
  const family = faultFamily('cart-total-omits-shipping')
  if (family === undefined) throw new Error('the family is not in the catalogue')
  return family
}

/** A level for one family, built by hand. */
function levelFor(family: FaultFamily, seed = SEED): Level {
  const variant = family.variants[0]
  if (variant === undefined) throw new Error(`the family "${family.id}" has no variant`)
  const app = appOf(family.app)
  const drawn = app.drawContent({ seed, shape: variant.shape })
  if (!drawn.ok) throw new Error(drawn.reason)

  const built = parseLevel({
    seed,
    app: family.app,
    archetypes: [...variant.route],
    content: drawn.content,
    boss: { familyId: family.id, variant: variant.id },
    objectiveEn: family.guaranteeEn,
    objectiveTh: family.guaranteeTh,
    route: [...variant.route],
  })
  if (!built.ok) throw new Error(built.reason)
  return built.level
}

/** An author that always writes the shop's forgotten-postage level. */
function authorWritingALevel(): LevelAuthor {
  return {
    mode: 'procedural',
    author: async ({ seed }) => ({ ok: true, mode: 'procedural', level: levelFor(theFamily(), seed) }),
  }
}

/** A run that finished. */
function aRun(runId: string, missionId: string): OrchestratedRun {
  return {
    runId,
    missionId,
    targetUrl: DEMO_ORIGIN,
    startedAt: NOW,
    plannerMode: 'scripted',
    budget: DEFAULT_RUN_BUDGET,
    status: 'verifying',
    stop: { reason: 'plan_complete', detail: 'the plan finished' },
    outcomes: [],
    actionsUsed: 0,
    elapsedMs: 1,
    evidence: {
      plan: { saved: true, path: 'storage/runs/x/plan.json' },
      verification: { saved: true, path: 'storage/runs/x/verification.json' },
      logged: 0,
      refused: 0,
      items: [],
    },
    cleanup: { failures: [] },
  } as unknown as OrchestratedRun
}

/** The route, over a door that never opens a browser. */
function aHandler(options: {
  signedIn?: boolean
  execute?: ExecutePlan
  ownedItems?: (scope: PersonScope) => string[]
} = {}): {
  handle: (request: Request) => Promise<Response>
  executed: Parameters<ExecutePlan>[0][]
  armed: { scenario: Scenario; worldId: string }[]
} {
  const executed: Parameters<ExecutePlan>[0][] = []
  const armed: { scenario: Scenario; worldId: string }[] = []

  const inner: ExecutePlan = options.execute ?? (async (input) => aRun(input.runId, input.plan.missionId))
  const execute: ExecutePlan = async (input) => {
    executed.push(input)
    return inner(input)
  }

  const runs = new LevelRuns({
    target: BASE_TARGET,
    author: authorWritingALevel(),
    execute,
    now: () => NOW,
    runId: () => 'run-level-1',
    seed: () => SEED,
    world: () => WORLD_ID,
    budget: { maxActions: 30, maxDurationMs: 120_000 },
    saveLevel: () => ({ saved: true }),
    arm: async (scenario, worldId) => {
      armed.push({ scenario, worldId })
      return { ok: true }
    },
    open: async () => ({ ok: true }),
    ownedItems: options.ownedItems ?? (() => []),
  })

  const signedIn = options.signedIn ?? true
  const handle = createLevelsHandler(runs, () =>
    signedIn ? { id: 'ada', name: 'Ada', isLocal: false } : null,
  )

  return { handle, executed, armed }
}

/** The body a route answered with. */
async function bodyOf(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>
}

beforeEach(() => {
  clearPendingPlans()
  clearWorlds()
  clearRuns()
})

describe('the level’s door — who may call it', () => {
  it('refuses a request from another site', async () => {
    const { handle } = aHandler()

    const response = await handle(
      browserRequest({ action: 'prepare' }, { origin: 'http://evil.example' }),
    )

    expect(response.status).toBe(403)
    const body = await bodyOf(response)
    expect(body.ok).toBe(false)
  })

  it('refuses a request with no session — in the room, that is nobody', async () => {
    const { handle } = aHandler({ signedIn: false })

    const response = await handle(browserRequest({ action: 'prepare', app: 'shop' }))

    expect(response.status).toBe(401)
    const body = await bodyOf(response)
    expect(body.reason).toBe('sign in first')
  })
})

describe('the level’s door — what it accepts', () => {
  it('shows the plan and the level, and runs nothing', async () => {
    const { handle, executed } = aHandler()

    const response = await handle(browserRequest({ action: 'prepare', app: 'shop' }))

    expect(response.status).toBe(200)
    const body = await bodyOf(response)
    expect(body.ok).toBe(true)
    expect(body.prepared).toBeDefined()
    expect(body.level).toBeDefined()
    expect(body.levelId).toBe(`level:${SEED}`)

    // **Nothing ran.** D-035's order: the plan is shown before anything runs.
    expect(executed).toHaveLength(0)
  })

  it('runs the plan the server kept, when the person names it', async () => {
    const { handle, executed } = aHandler()

    const prepared = await bodyOf(await handle(browserRequest({ action: 'prepare', app: 'shop' })))
    const planId = (prepared.prepared as { id: string }).id

    const response = await handle(browserRequest({ action: 'confirm', planId, by: 'Ada' }))

    expect(response.status).toBe(200)
    const body = await bodyOf(response)
    expect(body.ok).toBe(true)
    expect(body.run).toBeDefined()

    // The server's own copy of the plan is what ran.
    expect(executed).toHaveLength(1)
    expect(executed[0]?.confirmation.by).toBe('Ada')
  })

  it('refuses a body that is not JSON', async () => {
    const { handle } = aHandler()

    const response = await handle(browserRequest(null, { raw: 'not json' }))

    expect(response.status).toBe(400)
    const body = await bodyOf(response)
    expect(body.reason).toBe('the request body was not JSON')
  })

  it('refuses a body that is not an object', async () => {
    const { handle } = aHandler()

    const response = await handle(browserRequest(['prepare']))

    expect(response.status).toBe(400)
    const body = await bodyOf(response)
    expect(body.reason).toBe('the request body is not an object')
  })

  it('refuses an action it does not know', async () => {
    const { handle } = aHandler()

    const response = await handle(browserRequest({ action: 'destroy' }))

    expect(response.status).toBe(400)
    const body = await bodyOf(response)
    expect(body.reason).toContain('this route knows only "prepare" and "confirm"')
  })
})

describe('the level’s door — the app the person named (D-110)', () => {
  it('refuses a prepare that does not say which app to play', async () => {
    // **The app is the one thing a prepare names** ✅ (D-110), and a request
    // that says nothing about it would leave the door to guess which project
    // under test to send a person into ✅ — and a door that guesses is a door
    // with two answers ✅.
    const { handle } = aHandler()

    const response = await handle(browserRequest({ action: 'prepare' }))

    expect(response.status).toBe(400)
    const body = await bodyOf(response)
    expect(body.reason).toContain('does not say which app to play')
  })

  it('refuses an app nobody knows, before anything is drawn', async () => {
    const { handle, armed, executed } = aHandler()

    const response = await handle(
      browserRequest({ action: 'prepare', app: 'an-app-nobody-knows' }),
    )

    expect(response.status).toBe(422)
    const body = await bodyOf(response)
    expect(body.code).toBe('NO_APP')
    expect(body.reason).toContain('is not a kind of app the arena knows')

    // **Nothing was armed and nothing ran** ✅.
    expect(armed).toHaveLength(0)
    expect(executed).toHaveLength(0)
  })

  it('plays the app the person named', async () => {
    const { handle, armed } = aHandler()

    const response = await handle(browserRequest({ action: 'prepare', app: 'shop' }))

    expect(response.status).toBe(200)
    const body = await bodyOf(response)
    expect(body.ok).toBe(true)

    // **The shop was armed** ✅ — the app the request named ✅.
    const armedScenario = armed[0]?.scenario
    expect(armedScenario !== undefined && 'products' in armedScenario).toBe(true)
  })
})

describe('the level’s door — the item the run carries (M9-T29)', () => {
  it('carries the item the person named', async () => {
    // Mutation: **M1559** — the door dropping the item makes this red ✅ ✅.
    //
    // **The item is the second thing a prepare request may name** ✅ ✅ (the
    // app is the first ✅ ✅ ✅) — and it is **public** ✅ ✅: the catalogue's
    // id ✅ ✅, which says *what to carry* ✅ ✅ and not *what is wrong* ✅ ✅
    // ✅ ✅.
    const { handle } = aHandler({ ownedItems: () => ['accountants-eye'] })

    const response = await handle(
      browserRequest({ action: 'prepare', app: 'shop', itemId: 'accountants-eye' }),
    )

    expect(response.status).toBe(200)
    const body = await bodyOf(response)
    expect(body.ok).toBe(true)
    const prepared = body.prepared as { item?: { id: string } }
    expect(prepared.item?.id).toBe('accountants-eye')
  })

  it('refuses an item the person has not earned, and says which refusal it was', async () => {
    // Mutation: **M1560** — the route carrying an item nobody holds makes
    // this red ✅ ✅.
    const { handle } = aHandler({ ownedItems: () => [] })

    const response = await handle(
      browserRequest({ action: 'prepare', app: 'shop', itemId: 'accountants-eye' }),
    )

    expect(response.status).toBe(422)
    const body = await bodyOf(response)
    expect(body.ok).toBe(false)
    expect(body.code).toBe('NOT_OWNED')
  })

  it('refuses an item that is not an item', async () => {
    // Mutation: **M1561** — the route carrying an item the catalogue does not
    // hold makes this red ✅ ✅.
    const { handle } = aHandler({ ownedItems: () => ['an-item-nobody-wrote'] })

    const response = await handle(
      browserRequest({ action: 'prepare', app: 'shop', itemId: 'an-item-nobody-wrote' }),
    )

    expect(response.status).toBe(422)
    const body = await bodyOf(response)
    expect(body.code).toBe('UNKNOWN_ITEM')
  })

  it('refuses an item it cannot read', async () => {
    const { handle } = aHandler()

    const response = await handle(
      browserRequest({ action: 'prepare', app: 'shop', itemId: 42 }),
    )

    expect(response.status).toBe(400)
    const body = await bodyOf(response)
    expect(body.reason).toContain('item')
  })

  it('still refuses a prepare that carries anything else', async () => {
    // **The body is strict** ✅ ✅ — and the item does **not** open the door
    // to anything else ✅ ✅: a body that named a level ✅ ✅ is still refused
    // ✅ ✅ (the boss is the private face ✅ ✅ — D-072 §5 ✅ ✅).
    const { handle } = aHandler()

    const response = await handle(
      browserRequest({ action: 'prepare', app: 'shop', itemId: 'accountants-eye', levelId: 'level:other' }),
    )

    expect(response.status).toBe(400)
    const body = await bodyOf(response)
    expect(body.reason).toContain('levelId')
  })
})

describe('the level’s door — what it refuses', () => {
  it('refuses a prepare that carries anything else', async () => {
    // **The body is strict.** A request that names a level would be a request
    // choosing its own boss — and the boss is the private face (D-072 §5).
    const { handle } = aHandler()

    const response = await handle(browserRequest({ action: 'prepare', levelId: 'level:other' }))

    expect(response.status).toBe(400)
    const body = await bodyOf(response)
    expect(body.reason).toContain('levelId')
  })

  it('refuses a confirm that carries anything else', async () => {
    // **The browser never sends a plan** (D-044): the digest is a hash and not
    // a secret, so a client that could send a plan with a matching digest
    // could send a plan of its own making.
    const { handle } = aHandler()

    const response = await handle(
      browserRequest({ action: 'confirm', planId: 'plan-1', by: 'Ada', plan: { steps: [] } }),
    )

    expect(response.status).toBe(400)
    const body = await bodyOf(response)
    expect(body.reason).toContain('plan')
  })

  it('refuses a confirm that does not say which plan it approves', async () => {
    const { handle } = aHandler()

    const response = await handle(browserRequest({ action: 'confirm', by: 'Ada' }))

    expect(response.status).toBe(400)
    const body = await bodyOf(response)
    expect(body.reason).toBe('the request does not say which plan it approves')
  })

  it('refuses a confirm that does not say who approves the plan', async () => {
    const { handle } = aHandler()

    const response = await handle(browserRequest({ action: 'confirm', planId: 'plan-1' }))

    expect(response.status).toBe(400)
    const body = await bodyOf(response)
    expect(body.reason).toBe('the request does not say who approves the plan')
  })

  it('answers a refusal from the door with its own code and reason', async () => {
    // The door says what happened in the door's own words — the page does not
    // invent one.
    const { handle } = aHandler()

    const response = await handle(
      browserRequest({ action: 'confirm', planId: 'plan-nobody-prepared', by: 'Ada' }),
    )

    expect(response.status).toBe(422)
    const body = await bodyOf(response)
    expect(body.ok).toBe(false)
    expect(body.code).toBe('UNKNOWN_PLAN')
    expect(body.reason).toContain('no prepared plan has that id')
  })
})
