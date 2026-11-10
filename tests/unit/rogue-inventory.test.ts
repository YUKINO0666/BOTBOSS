import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { afterEach, describe, expect, it } from 'vitest'

import { PlanView } from '@/app/arena/[missionId]/run-panel'
import { openDatabase, type Db } from '@/db/database'
import { listOwnedItemIds, listOwnedItems, unlockItem } from '@/db/repositories/items'
import { findLevelFamily } from '@/db/repositories/levels'
import type { ActionOutcome } from '@/domain/actions/action-outcome'
import { scopeOf } from '@/domain/people/scope'
import { planDigest, type TestPlan } from '@/domain/plans/plan'
import { describePlanForApproval } from '@/domain/plans/plan-view'
import { ITEMS, itemForFamily } from '@/domain/rogue/item/catalogue'
import { equipItem, unlockForBeat } from '@/domain/rogue/item/inventory'
import { PUBLIC_ITEMS, publicItem } from '@/domain/rogue/item/public-item'
import { ArenaRuns } from '@/runner/orchestrator/arena-runs'
import { unlockItemForRun } from '@/runner/orchestrator/item-unlock'
import { persistRun } from '@/runner/orchestrator/persist-run'
import { fingerprint } from '@/runner/evidence/digest'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The inventory (M9-T14, D-073 §3).
 *
 * The row of the plan says three things, and this file is the proof of all
 * three:
 *
 * 1. *"an item is unlocked by a run that filed a finding"* — the unlock chain
 *    is four rows deep (run → level → boss → family → item), and each link is
 *    proved here.
 * 2. *"one item is equipped for a run"* — the plan carries **one** item id,
 *    and the person approves the run **with** it.
 * 3. *"the server keeps it and the browser names it by id (D-044)"* — the
 *    browser sends a **name**, never the item; a request that carries the item
 *    itself is refused, and a person cannot carry what another person earned.
 *
 * And the third thing the row says: *"the equipped item is **inside the
 * plan's digest**"* — a person who approved a run with an item approved *that*
 * run with *that* item.
 *
 * ## Why the tests are in two layers
 *
 * The **rules** are pure (`src/domain/rogue/item/inventory.ts`) and are proved
 * without a database. The **rows** are the disk (`src/db/repositories/items.ts`)
 * and are proved against a real one. And the **seam** is proved through the
 * arena, so the thing a person actually touches is the thing under test.
 */

let root = ''
let db: Db | undefined

afterEach(async () => {
  db?.close()
  db = undefined
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

async function aDatabase(): Promise<Db> {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-arena-inventory-'))
  db = openDatabase(path.join(root, 'arena.db'))
  return db
}

/** Two people, because the question "whose item is this?" needs two. */
function twoPeople(database: Db): { ada: string; grace: string } {
  for (const id of ['ada', 'grace']) {
    database.run(
      `INSERT INTO people (id, name, password_hash, password_salt, is_local, created_at)
       VALUES (?, ?, '', '', 0, 0)`,
      [id, id],
    )
  }
  return { ada: 'ada', grace: 'grace' }
}

/**
 * A level with a boss.
 *
 * **The boss is the private half** (D-072 §5): it names the family, and the
 * family names the item the run earns. So the level and its boss are two
 * rows, and only the server joins them.
 */
function aLevelWithBoss(
  database: Db,
  levelId: string,
  personId: string,
  familyId: string,
): void {
  database.run(
    `INSERT INTO levels (id, person_id, seed, app, archetypes, content, objective, route, brief, author, created_at)
     VALUES (?, ?, ?, 'shop', '[]', '[]', 'find the fault', '[]', 'find the fault', 'scripted', 0)`,
    [levelId, personId, `seed-${levelId}`],
  )
  database.run(
    `INSERT INTO level_bosses (level_id, family_id, variant) VALUES (?, ?, 'one-light-item')`,
    [levelId, familyId],
  )
}

/**
 * A run's row, written by hand.
 *
 * **The inventory's row names the run that earned it** — a foreign key to
 * `test_runs(id)` — so a fixture that says "this run earned it" has to have
 * that run there. A constraint that is not enforced is not a constraint, and
 * this row is what makes the foreign key bite.
 */
function aRunRow(database: Db, runId: string, personId: string): void {
  database.run(
    `INSERT INTO test_runs (
       id, person_id, target_url, status, started_at, action_count, result_summary,
       planner_mode, stop_reason, stop_detail, max_actions, elapsed_ms
     ) VALUES (?, ?, ?, 'verifying', 0, 0, 'the run finished', 'scripted', 'plan_complete', 'the plan finished', 30, 1)`,
    [runId, personId, DEMO_TARGET.origin],
  )
}

/** The plan a run walks. */
const plan: TestPlan = {
  missionId: 'm1-price-check',
  target: DEMO_TARGET,
  steps: [
    { action: { type: 'navigate', url: `${DEMO_TARGET.origin}/basket` }, risk: 'read' },
    { action: { type: 'read_text', selector: '#total' }, risk: 'read' },
  ],
  checks: [{ kind: 'text_contains', step: 1, text: '฿' }],
}

const outcomes: ActionOutcome[] = [
  {
    status: 'ok',
    result: {
      type: 'navigate',
      url: `${DEMO_TARGET.origin}/basket`,
      finalUrl: `${DEMO_TARGET.origin}/basket`,
      hops: [`${DEMO_TARGET.origin}/basket`],
    },
  },
  { status: 'ok', result: { type: 'read_text', selector: '#total', text: '823.90' } },
]

/** A run that filed a finding — and one that did not. */
function aRun(
  runId: string,
  filed: boolean,
): Parameters<typeof persistRun>[0]['run'] {
  return {
    runId,
    missionId: 'm1-price-check',
    targetUrl: DEMO_TARGET.origin,
    startedAt: 1_700_000_000_000,
    plannerMode: 'scripted',
    budget: { maxActions: 30, maxDurationMs: 120_000 },
    status: 'verifying',
    stop: { reason: 'plan_complete', detail: 'the plan finished' },
    outcomes,
    actionsUsed: outcomes.length,
    elapsedMs: 10,
    ...(filed
      ? {
          verification: {
            checks: [
              {
                index: 0,
                check: plan.checks[0]!,
                strength: 'value',
                verdict: { verdict: 'fail', reason: 'the total did not say what the plan expected' },
                evidenceCount: 1,
              },
            ],
            outcome: 'finding' as const,
            classification: 'suspected_defect' as const,
            summary: 'one check failed',
          },
        }
      : {
          verification: {
            checks: [
              {
                index: 0,
                check: plan.checks[0]!,
                strength: 'value',
                verdict: { verdict: 'pass', reason: 'the total said what the plan expected' },
                evidenceCount: 1,
              },
            ],
            outcome: 'no_finding' as const,
            summary: 'every check passed',
          },
        }),
    evidence: {
      plan: { saved: true, path: `storage/runs/${runId}/plan.json` },
      verification: { saved: true, path: `storage/runs/${runId}/verification.json` },
      logged: outcomes.length,
      refused: 0,
      items: [],
    },
    cleanup: { failures: [] },
  }
}

describe('the inventory rules', () => {
  it('refuses an item nobody wrote, in words', () => {
    const outcome = equipItem('no-such-item', ['no-such-item'])
    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNKNOWN_ITEM')
    expect(outcome.reason).toContain('no-such-item')
  })

  it('refuses an item the person has not earned', () => {
    const outcome = equipItem('compass', [])
    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NOT_OWNED')
    expect(outcome.reason).toContain('compass')
  })

  it('equips an item the person holds', () => {
    expect(equipItem('compass', ['compass'])).toEqual({ ok: true, itemId: 'compass' })
  })

  it('a run that filed nothing earns nothing', () => {
    const outcome = unlockForBeat({ familyId: 'cart-total-omits-shipping', filed: false })
    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NOTHING_FILED')
  })

  it('a run that filed a finding earns the item its family drops', () => {
    const outcome = unlockForBeat({ familyId: 'cart-total-omits-shipping', filed: true })
    expect(outcome).toEqual({ ok: true, itemId: 'accountants-eye' })
  })

  it('a family that drops no item says so', () => {
    const outcome = unlockForBeat({ familyId: 'no-such-family', filed: true })
    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_ITEM')
  })

  it('one family drops one item, and every item has a family', () => {
    // The catalogue's own shape: a family id is the **private** half, and the
    // inventory's key is `(person_id, item_id)` — so two families dropping the
    // same item would make that key mean something else.
    const families = ITEMS.map((entry) => entry.familyId)
    expect(new Set(families).size).toBe(families.length)
    expect(itemForFamily('cart-total-omits-shipping')?.id).toBe('accountants-eye')
    expect(PUBLIC_ITEMS.length).toBe(ITEMS.length)
  })
})

describe('the two faces of an item', () => {
  it('the public face says what the item does and not which fault it came from', () => {
    const publicShape = Object.keys(PUBLIC_ITEMS[0]!).sort()
    expect(publicShape).toEqual(['boundary', 'condition', 'effect', 'id', 'nameEn', 'nameTh'])
    expect(publicShape).not.toContain('familyId')
  })

  it('the private catalogue is the only place the family is written down', () => {
    expect(publicItem('accountants-eye')).toBeDefined()
    expect(publicItem('accountants-eye')).not.toHaveProperty('familyId')
    expect(itemForFamily('cart-total-omits-shipping')?.familyId).toBe('cart-total-omits-shipping')
  })
})

describe('whose inventory it is', () => {
  it('person B cannot see person A’s item', async () => {
    const database = await aDatabase()
    const people = twoPeople(database)
    aRunRow(database, 'run-1', people.ada)

    unlockItem(database, {
      scope: scopeOf({ id: people.ada, isLocal: false }),
      itemId: 'compass',
      unlockedByRunId: 'run-1',
      now: 1_700_000_000_000,
    })

    // Ada's own rows.
    expect(listOwnedItemIds(database, scopeOf({ id: people.ada, isLocal: false }))).toEqual([
      'compass',
    ])
    // And Grace's — which is nothing. The id is not the question; the owner
    // is (D-071).
    expect(listOwnedItemIds(database, scopeOf({ id: people.grace, isLocal: false }))).toEqual([])
  })

  it('nobody has an inventory', async () => {
    const database = await aDatabase()

    const written = unlockItem(database, {
      scope: { personId: '', includesUnowned: true },
      itemId: 'compass',
      now: 1_700_000_000_000,
    })

    expect(written.saved).toBe(false)
    expect(written.reason).toContain('nobody')
    expect(listOwnedItems(database, { personId: '', includesUnowned: true })).toEqual([])
  })
})

describe('equipping an item for a run', () => {
  it('person B cannot equip person A’s item', async () => {
    const database = await aDatabase()
    const people = twoPeople(database)
    aRunRow(database, 'run-1', people.ada)

    unlockItem(database, {
      scope: scopeOf({ id: people.ada, isLocal: false }),
      itemId: 'compass',
      unlockedByRunId: 'run-1',
      now: 1_700_000_000_000,
    })

    // **The real resolver** — the same one the route uses: the ids are read
    // with the caller's own scope, so B's inventory is B's inventory.
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      planner: {
        mode: 'scripted',
        plan: async () => ({ ok: true, mode: 'scripted', plan, repaired: [] }),
      },
      equip: ({ scope, itemId }) => equipItem(itemId, listOwnedItemIds(database, scope)),
    })

    const prepared = await arena.prepare(
      'm1-price-check',
      scopeOf({ id: people.grace, isLocal: false }),
      'compass',
    )

    expect(prepared.ok).toBe(false)
    if (prepared.ok) return
    expect(prepared.code).toBe('NOT_OWNED')
    expect(prepared.reason).toContain('compass')
  })

  it('the person who earned the item may carry it', async () => {
    const database = await aDatabase()
    const people = twoPeople(database)
    aRunRow(database, 'run-1', people.ada)

    unlockItem(database, {
      scope: scopeOf({ id: people.ada, isLocal: false }),
      itemId: 'compass',
      unlockedByRunId: 'run-1',
      now: 1_700_000_000_000,
    })

    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      planner: {
        mode: 'scripted',
        plan: async () => ({ ok: true, mode: 'scripted', plan, repaired: [] }),
      },
      equip: ({ scope, itemId }) => equipItem(itemId, listOwnedItemIds(database, scope)),
    })

    const prepared = await arena.prepare(
      'm1-price-check',
      scopeOf({ id: people.ada, isLocal: false }),
      'compass',
    )

    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return
    // The person is shown **what they are carrying** before they approve it.
    expect(prepared.prepared.item).toEqual({
      id: 'compass',
      name: 'the compass',
      gives: 'one failed action may be tried again',
      boundary: 'It lets one blocked path be opened again, and only a path the level already declared.',
    })
  })

  it('a plan that arrived with an item of its own making is replaced', async () => {
    // The planner does not choose the item — the person does, from their own
    // inventory. So a plan that arrived carrying an item is a plan the arena
    // would not run as it stands.
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      planner: {
        mode: 'scripted',
        plan: async () => ({
          ok: true,
          mode: 'scripted',
          plan: { ...plan, itemId: 'receipt' },
          repaired: [],
        }),
      },
      equip: () => ({ ok: true, itemId: 'compass' }),
    })

    const prepared = await arena.prepare('m1-price-check', undefined, 'compass')
    expect(prepared.ok).toBe(true)
    if (!prepared.ok) return
    expect(prepared.prepared.item?.id).toBe('compass')
  })

  it('an arena with no inventory refuses an item rather than pretending', async () => {
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      planner: {
        mode: 'scripted',
        plan: async () => ({ ok: true, mode: 'scripted', plan, repaired: [] }),
      },
    })

    const prepared = await arena.prepare('m1-price-check', undefined, 'compass')
    expect(prepared.ok).toBe(false)
    if (prepared.ok) return
    expect(prepared.code).toBe('NO_INVENTORY')
  })

  it('an item nobody wrote is refused before a plan is shown', async () => {
    const arena = new ArenaRuns({
      target: DEMO_TARGET,
      planner: {
        mode: 'scripted',
        plan: async () => ({ ok: true, mode: 'scripted', plan, repaired: [] }),
      },
      equip: () => ({ ok: false, code: 'UNKNOWN_ITEM', reason: 'there is no item called "x"' }),
    })

    const prepared = await arena.prepare('m1-price-check', undefined, 'x')
    expect(prepared.ok).toBe(false)
    if (prepared.ok) return
    expect(prepared.code).toBe('UNKNOWN_ITEM')
  })
})

describe('the person is shown what they are carrying', () => {
  it('shows the item, what it gives and the line it stays inside', () => {
    // The person approves the run **with** the item, so the item is on the
    // screen before they approve — and the boundary is with it, because an
    // item says what it does *not* do and a reader who saw only the gift
    // would not know the line (D-073 §3).
    const prepared = describePlanForApproval(
      { ...plan, itemId: 'compass' },
      { id: 'plan-1', digest: 'digest', preparedAt: 1, plannerMode: 'scripted' },
    )
    const html = renderToStaticMarkup(createElement(PlanView, { prepared }))

    expect(html).toContain('This run carries the compass')
    expect(html).toContain('one failed action may be tried again')
    expect(html).toContain('It lets one blocked path be opened again')
  })

  it('shows no item for a plan that carries none', () => {
    const prepared = describePlanForApproval(plan, {
      id: 'plan-1',
      digest: 'digest',
      preparedAt: 1,
      plannerMode: 'scripted',
    })
    const html = renderToStaticMarkup(createElement(PlanView, { prepared }))

    expect(html).not.toContain('This run carries')
  })
})

describe('the item is inside the plan’s digest', () => {
  it('two plans that differ only in their item have different digests', () => {
    const withCompass = planDigest({ ...plan, itemId: 'compass' }, fingerprint)
    const withPurse = planDigest({ ...plan, itemId: 'purse' }, fingerprint)
    const withNone = planDigest(plan, fingerprint)

    expect(withCompass).not.toBe(withPurse)
    expect(withCompass).not.toBe(withNone)
  })

  it('the same plan with the same item has the same digest', () => {
    expect(planDigest({ ...plan, itemId: 'compass' }, fingerprint)).toBe(
      planDigest({ ...plan, itemId: 'compass' }, fingerprint),
    )
  })
})

describe('the unlock', () => {
  it('a run that filed a finding earns the item its boss drops', async () => {
    const database = await aDatabase()
    const people = twoPeople(database)
    aLevelWithBoss(database, 'level-1', people.ada, 'cart-total-omits-shipping')

    const written = persistRun({
      db: database,
      run: aRun('run-1', true),
      plan,
      personId: people.ada,
      levelId: 'level-1',
    })

    expect(written.saved).toBe(true)
    expect(listOwnedItemIds(database, scopeOf({ id: people.ada, isLocal: false }))).toEqual([
      'accountants-eye',
    ])
  })

  it('the item says which run earned it', async () => {
    const database = await aDatabase()
    const people = twoPeople(database)
    aLevelWithBoss(database, 'level-1', people.ada, 'cart-total-omits-shipping')

    persistRun({
      db: database,
      run: aRun('run-1', true),
      plan,
      personId: people.ada,
      levelId: 'level-1',
    })

    const owned = listOwnedItems(database, scopeOf({ id: people.ada, isLocal: false }))
    expect(owned[0]?.unlockedByRunId).toBe('run-1')
  })

  it('a run that filed nothing earns nothing', async () => {
    const database = await aDatabase()
    const people = twoPeople(database)
    aLevelWithBoss(database, 'level-1', people.ada, 'cart-total-omits-shipping')

    persistRun({
      db: database,
      run: aRun('run-1', false),
      plan,
      personId: people.ada,
      levelId: 'level-1',
    })

    expect(listOwnedItems(database, scopeOf({ id: people.ada, isLocal: false }))).toEqual([])
  })

  it('a run that played no level earns nothing', async () => {
    const database = await aDatabase()
    const people = twoPeople(database)

    persistRun({
      db: database,
      run: aRun('run-1', true),
      plan,
      personId: people.ada,
    })

    expect(listOwnedItems(database, scopeOf({ id: people.ada, isLocal: false }))).toEqual([])
  })

  it('the first unlock stands — a second run does not rewrite the story', async () => {
    const database = await aDatabase()
    const people = twoPeople(database)
    aLevelWithBoss(database, 'level-1', people.ada, 'cart-total-omits-shipping')

    persistRun({
      db: database,
      run: aRun('run-1', true),
      plan,
      personId: people.ada,
      levelId: 'level-1',
    })
    persistRun({
      db: database,
      run: aRun('run-2', true),
      plan,
      personId: people.ada,
      levelId: 'level-1',
    })

    const owned = listOwnedItems(database, scopeOf({ id: people.ada, isLocal: false }))
    expect(owned).toHaveLength(1)
    expect(owned[0]?.unlockedByRunId).toBe('run-1')
  })

  it('another person’s level is not another person’s boss', async () => {
    const database = await aDatabase()
    const people = twoPeople(database)
    aLevelWithBoss(database, 'level-1', people.ada, 'cart-total-omits-shipping')

    // Grace looks at Ada's level: she finds nothing, and she earns nothing.
    expect(findLevelFamily(database, 'level-1', scopeOf({ id: people.grace, isLocal: false }))).toBe(
      undefined,
    )

    const outcome = unlockItemForRun({
      db: database,
      scope: scopeOf({ id: people.grace, isLocal: false }),
      runId: 'run-grace',
      levelId: 'level-1',
      filed: true,
      now: 1_700_000_000_000,
    })

    expect(outcome.itemId).toBeUndefined()
    expect(outcome.reason).toBeDefined()
  })

  it('the run’s own row says which item it carried', async () => {
    const database = await aDatabase()
    const people = twoPeople(database)

    persistRun({
      db: database,
      run: aRun('run-1', true),
      plan: { ...plan, itemId: 'compass' },
      personId: people.ada,
    })

    const row = database.get<{ item_id: string | null }>(
      'SELECT item_id FROM test_runs WHERE id = ?',
      ['run-1'],
    )
    expect(row?.item_id).toBe('compass')
  })
})
