import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { openDatabase, type Db } from '@/db/database'
import { listItemsUnlockedByRuns } from '@/db/repositories/items'
import { saveCampaign } from '@/db/repositories/campaigns'
import { saveMission } from '@/db/repositories/missions'
import { saveRun } from '@/db/repositories/runs'
import { scopeOf, type PersonScope } from '@/domain/people/scope'
import { unlockItemForRun } from '@/runner/orchestrator/item-unlock'
import type { StoredRun } from '@/domain/reports/records'

/**
 * A hunt's wave that filed a finding **earns an item** (the PM's word,
 * 2026-11-20).
 *
 * ## What changed
 *
 * A hunt's wave used to earn **nothing** ✅ ✅ — it is a **mission** run ✅
 * ✅, and a mission run has no boss ✅ ✅ (D-121 ✅ ✅). The **PM's answer**
 * ✅ ✅: a wave that **breaks a shield** ✅ ✅ beats the raid's boss ✅ ✅, so
 * it goes through **the same path** ✅ ✅ — the same function ✅ ✅, the same
 * rule ✅ ✅ and the same write ✅ ✅ — and **not a second one** ✅ ✅.
 *
 * ## The rules proved here
 *
 * 1. **A wave that filed a finding earns the item its defect's family
 *    drops** — the family is the defect the wave's **lead** aimed at ✅ ✅,
 *    and the fault grammar's family ids **are** the shop's own defect ids ✅
 *    ✅ (D-072 §5 ✅ ✅).
 * 2. **A wave that found nothing earns nothing** ✅ ✅ — the same `filed` the
 *    level's run is judged by ✅ ✅ (D-045 ✅ ✅).
 * 3. **A quick look earns nothing** ✅ ✅ (D-125 ✅ ✅) — a peek is not an
 *    attempt ✅ ✅.
 * 4. **A mission run of the player's own earns nothing** ✅ ✅ — it belongs
 *    to no raid ✅ ✅, so it breaks no shield ✅ ✅.
 * 5. **The item is the person's own** ✅ ✅ — the row is read back through
 *    the caller's scope ✅ ✅ (M8-T2 ✅ ✅).
 *
 * Each test says which line of the implementation has to change for it to go
 * red — the mutation that proves the guard can fail at all (rule 9).
 */

let root = ''
let db: Db

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-wave-item-'))
  db = openDatabase(path.join(root, 'arena.db'))
  saveMission(db, {
    id: 'm1-price-check',
    title: 'The price',
    description: "the shop's price",
    objective: 'find the price that is wrong',
    targetType: 'web',
    difficulty: 'easy',
    createdAt: 1_700_000_000_000,
  })
  // **The people come first** ✅ ✅ — the rows point at `people(id)` ✅ ✅,
  // and a row that names a person who is not there is refused by the
  // database ✅ ✅ — which is the right answer ✅ ✅.
  aPerson(db, 'ada', 'Ada')
  aPerson(db, 'grace', 'Grace')
  saveCampaign(db, {
    id: 'campaign-1',
    name: 'the hunt',
    startedAt: 1_700_000_000_000,
    actionBudget: 150,
    actionsUsed: 0,
    actionsReserved: 0,
    status: 'active',
    personId: 'ada',
  })
})

afterEach(async () => {
  db.close()
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

/** A person and their scope. */
function scopeOfPerson(personId: string): PersonScope {
  return scopeOf({ id: personId, isLocal: false })
}

/**
 * A person in the table.
 *
 * The rows point at `people(id)`, so a row that names a person who is not
 * there is refused by the database — which is the right answer.
 */
function aPerson(db: Db, id: string, name: string): void {
  db.run(
    `INSERT INTO people (id, name, password_hash, password_salt, is_local, created_at)
     VALUES (?, ?, '', '', 0, ?)`,
    [id, name, 1_700_000_000_000],
  )
}

/** A run, as the row holds it. */
function aRun(overrides: Partial<StoredRun> & { id: string }): StoredRun {
  return {
    personId: 'ada',
    missionId: 'm1-price-check',
    targetUrl: 'http://127.0.0.1:3101/cart',
    status: 'verifying',
    startedAt: 1_700_000_000_000,
    completedAt: 1_700_000_001_000,
    actionCount: 4,
    resultSummary: 'the total ignored the postage line',
    plannerMode: 'scripted',
    stopReason: 'plan_complete',
    stopDetail: 'the plan ran to the end',
    maxActions: 30,
    elapsedMs: 1_000,
    confirmedBy: 'the tester',
    ...overrides,
  }
}

describe('a hunt’s wave, and the item it earns', () => {
  it('earns the item its defect’s family drops, when it filed a finding', () => {
    // Mutation: the wave's family not being read makes this red — the wave
    // would beat no boss, and the hunt would still never pay out.
    saveRun(
      db,
      aRun({
        id: 'run-wave-1',
        campaignId: 'campaign-1',
        // **The lead the wave was bought with** ✅ ✅ — its aim is the defect
        // ✅ ✅, and the defect is the family ✅ ✅.
        leadId: 'price-one-line-total',
      }),
    )

    const outcome = unlockItemForRun({
      db,
      scope: scopeOfPerson('ada'),
      runId: 'run-wave-1',
      filed: true,
      now: 1_700_000_000_000,
    })

    expect(outcome.itemId).toBe('accountants-eye')
    // **And the row says which wave earned it** ✅ ✅ — the item's own story
    // ✅ ✅ (M9-T27 ✅ ✅).
    expect(listItemsUnlockedByRuns(db, scopeOfPerson('ada'), ['run-wave-1'])).toHaveLength(1)
  })

  it('earns nothing when it found nothing', () => {
    // Mutation: the `filed` being ignored makes this red — a wave that found
    // nothing beat nothing (D-045).
    saveRun(
      db,
      aRun({ id: 'run-wave-2', campaignId: 'campaign-1', leadId: 'price-one-line-total' }),
    )

    const outcome = unlockItemForRun({
      db,
      scope: scopeOfPerson('ada'),
      runId: 'run-wave-2',
      filed: false,
      now: 1_700_000_000_000,
    })

    expect(outcome.itemId).toBeUndefined()
    expect(outcome.reason).toBeDefined()
    expect(listItemsUnlockedByRuns(db, scopeOfPerson('ada'), ['run-wave-2'])).toEqual([])
  })

  it('earns nothing for a quick look', () => {
    // Mutation: the look being counted as a wave makes this red — a peek is
    // not an attempt (D-125), and it claims nothing.
    saveRun(db, aRun({ id: 'run-look-1', campaignId: 'campaign-1', lookId: 'look-price-summary' }))

    const outcome = unlockItemForRun({
      db,
      scope: scopeOfPerson('ada'),
      runId: 'run-look-1',
      filed: true,
      now: 1_700_000_000_000,
    })

    expect(outcome.itemId).toBeUndefined()
  })

  it('earns nothing for a mission run of the player’s own', () => {
    // Mutation: the campaign check being dropped makes this red — a run that
    // belongs to no raid breaks no shield.
    saveRun(db, aRun({ id: 'run-mission-1' }))

    const outcome = unlockItemForRun({
      db,
      scope: scopeOfPerson('ada'),
      runId: 'run-mission-1',
      filed: true,
      now: 1_700_000_000_000,
    })

    expect(outcome.itemId).toBeUndefined()
  })

  it('does not pay out into somebody else’s inventory', () => {
    // Mutation: the scope being dropped from the write makes this red — the
    // item is a person's own (M8-T2), and the id is not the question — the
    // owner is.
    saveRun(
      db,
      aRun({
        id: 'run-wave-3',
        personId: 'grace',
        campaignId: 'campaign-1',
        leadId: 'price-one-line-total',
      }),
    )

    const outcome = unlockItemForRun({
      db,
      scope: scopeOfPerson('ada'),
      runId: 'run-wave-3',
      filed: true,
      now: 1_700_000_000_000,
    })

    // **Grace's wave** ✅ ✅ — Ada's scope does not find it ✅ ✅, so Ada
    // earns nothing ✅ ✅ and Grace's inventory is untouched ✅ ✅.
    expect(outcome.itemId).toBeUndefined()
    expect(listItemsUnlockedByRuns(db, scopeOfPerson('grace'), ['run-wave-3'])).toEqual([])
  })
})
