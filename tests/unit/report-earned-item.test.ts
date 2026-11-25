import { readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path, { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { RunEarnedItem } from '@/app/_components/run-earned-item'
import { openDatabase, type Db } from '@/db/database'
import { unlockItem, findItemUnlockedByRun } from '@/db/repositories/items'
import { saveLevel } from '@/db/repositories/levels'
import { saveRun } from '@/db/repositories/runs'
import { readRunReport } from '@/db/read-report'
import { scopeOf, type PersonScope } from '@/domain/people/scope'
import { buildRunReport } from '@/domain/reports/build-report'
import type { StoredRun } from '@/domain/reports/records'
import { earnedItemSentence, unknownEarnedItemSentence } from '@/domain/rogue/item/wording'

/**
 * The item a run **earned** (M9-T27).
 *
 * ## What is being held here
 *
 * The inventory's row says **which run unlocked the item** ✅
 * (`person_items.unlocked_by_run_id` ✅), and the report now says it ✅ — so a
 * reader of a level's report sees **what the run won** ✅, not only what it
 * carried ✅.
 *
 * Three things are held here ✅:
 *
 * 1. **the report says what the rows say** ✅ — the item's name ✅, the
 *    **looked-up** sentence ✅ and the catalogue's **boundary** ✅, and an item
 *    this build does not know is shown by its id ✅ rather than hidden ✅;
 * 2. **the read is scoped** ✅ — another person's inventory cannot answer ✅,
 *    and the **first** run that earned an item is the one the row names ✅
 *    (the write does not rewrite the story ✅);
 * 3. **the page adds no words of its own** ✅ — the sentence is the builder's
 *    ✅ and the boundary is the catalogue's ✅.
 *
 * ## Rule 9
 *
 * Every guard here must be **shown** to fail when the thing it guards is
 * broken. `tools/proofs/m9-mutation-proof.py` breaks them one at a time, in a
 * throwaway worktree, and the table is in `docs/PROGRESS.md`.
 */

/** The item the shop's boss drops — the catalogue's own id. */
const ITEM_ID = 'accountants-eye'

/** The item's name, as the catalogue holds it. */
const ITEM_NAME = 'the accountant’s eye'
/** The same name, in Thai ✅ ✅ — the catalogue's own ✅ ✅. */
const ITEM_NAME_TH = 'ตาหน้าสมุดนักสืบ'

/** The level the run played — a run's row points at it. */
const LEVEL_ID = 'level:seed-0001'

/** The family the boss hides — the private face, and the answer. */
const FAMILY_ID = 'cart-total-omits-shipping'

/** The repository's root — where the pages live. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The boss's public face. */
const BRIEF = {
  code: 'BOSS-07',
  area: 'pricing',
  difficulty: 'medium',
  titleEn: 'the forgotten postage',
  titleTh: 'ค่าจัดส่งที่ถูกลืม',
  guaranteeEn: 'the total is the sum of the lines above it',
  guaranteeTh: 'ยอดรวมเท่ากับผลรวมของบรรทัดด้านบน',
}

/** A level run, as the run's row holds it. */
function aRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-level-1',
    personId: 'ada',
    levelId: LEVEL_ID,
    targetUrl: 'http://127.0.0.1:3101/cart',
    status: 'verifying',
    startedAt: 1_700_000_000_000,
    completedAt: 1_700_000_001_000,
    actionCount: 9,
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

/** A person and their scope. */
function scopeOfPerson(personId: string): PersonScope {
  return scopeOf({ id: personId, isLocal: false })
}

/**
 * A person in the table.
 *
 * The rows point at `people(id)`, so a row that names a person who is not
 * there is refused by the database.
 */
function aPerson(db: Db, id: string, name: string): void {
  db.run(
    `INSERT INTO people (id, name, password_hash, password_salt, is_local, created_at)
     VALUES (?, ?, '', '', 0, ?)`,
    [id, name, 1_700_000_000_000],
  )
}

/**
 * The level the run played.
 *
 * The run's row points at it ✅, so the row cannot be written without it ✅ —
 * the database says so ✅, and the test writes it ✅.
 */
function saveTheLevel(db: Db): void {
  saveLevel(
    db,
    {
      id: LEVEL_ID,
      personId: 'ada',
      seed: 'seed-0001',
      app: 'shop',
      archetypes: ['product', 'cart'],
      content: [],
      objective: 'the total is the sum of the lines above it',
      route: ['product', 'cart'],
      brief: BRIEF,
      author: 'procedural',
      createdAt: 1_700_000_000_000,
    },
    { levelId: LEVEL_ID, familyId: FAMILY_ID, variant: 'basic' },
  )
}

describe('the item a run earned, in the report', () => {
  it('carries the item: its name, its sentence and its boundary', () => {
    // Mutation: **M1533** — the report dropping the earned item makes this red
    // ✅ — the report would say nothing about what the run won ✅.
    const report = buildRunReport({
      run: aRun(),
      steps: [],
      checks: [],
      evidence: [],
      earnedItem: { id: ITEM_ID },
    })

    expect(report.earnedItem?.id).toBe(ITEM_ID)
    expect(report.earnedItem?.name).toBe(ITEM_NAME)
    expect(report.earnedItem?.sentence).toBe(
      earnedItemSentence({ en: ITEM_NAME, th: ITEM_NAME_TH }).en,
    )
    // **The sentence is looked up** — the builder assembles no words of its
    // own, and the sentence's only word that is not the report's is the item's
    // own name.
    expect(report.earnedItem?.sentence).toContain(ITEM_NAME)
    // **And the Thai is there too** ✅ ✅ — the room draws **one** language at
    // a time ✅ ✅ (D-159 ✅ ✅) ⇒ and the item's **name** is the catalogue's
    // ✅ ✅ ⇒ so the Thai sentence names the item in **Thai** ✅ ✅ ⇒ and
    // neither half **translates** the other ✅ ✅ ✅ ✅.
    expect(report.earnedItem?.sentenceTh).toBe(
      earnedItemSentence({ en: ITEM_NAME, th: ITEM_NAME_TH }).th,
    )
    expect(report.earnedItem?.sentenceTh).toContain(ITEM_NAME_TH)
    expect(report.earnedItem?.sentenceTh).not.toBe(report.earnedItem?.sentence)
    expect(report.earnedItem?.boundary).toBeDefined()
  })

  it('says nothing about an item, when nothing was earned', () => {
    // Mutation: **M1542** — the report inventing an earned item makes this red
    // ✅ — a run that won nothing must not carry a reward it did not win ✅.
    const report = buildRunReport({
      run: aRun(),
      steps: [],
      checks: [],
      evidence: [],
    })

    expect(report.earnedItem).toBeUndefined()
    expect('earnedItem' in report).toBe(false)
  })

  it('says a later run, because this run could not have carried what it earned', () => {
    // Mutation: **M1535** — the sentence saying "a run" instead of "a later
    // run" makes this red ✅.
    //
    // **The sentence's substance** ✅, not its table ✅: the item is unlocked
    // **after** the run that beat the boss ✅, and an item is equipped
    // **before** a run starts ✅ — so this run could not have carried it ✅,
    // and a sentence that said "a run" would be a sentence the rows do not
    // support ✅.
    // **Both languages say it** ✅ ✅ — the room draws **one** language at a
    // time ✅ ✅ ⇒ and the two halves must say the **same** thing ✅ ✅ ⇒ so
    // the Thai is checked too ✅ ✅.
    const sentence = earnedItemSentence({ en: 'the item', th: 'ของชิ้นนั้น' })
    expect(sentence.en).toContain('later run')
    expect(sentence.th).toContain('รอบถัดไป')
  })

  it('says so when the arena will not use the item’s effect', () => {
    // Mutation: **M1546** — the earned item showing the catalogue's own
    // boundary makes this red ✅ — and the catalogue's boundary **promises**
    // what will not happen ✅ ("It gives six more actions" ✅ ✅), and the arena
    // refuses that effect **as a kind** ✅ (D-073 §3's rule 1 ✅ ✅).
    const report = buildRunReport({
      run: aRun(),
      steps: [],
      checks: [],
      evidence: [],
      earnedItem: { id: 'purse' },
    })

    // **The refusal is the boundary** ✅ — the same words the approval view ✅
    // and the carried item's panel ✅ use ✅ ✅ — so a reader is never told
    // that a promise the arena cannot keep is waiting for them ✅ ✅.
    expect(report.earnedItem?.boundary).toContain('the arena will not use this one yet')
    expect(report.earnedItem?.boundary).not.toContain('It gives six more actions')
  })

  it('shows an item this build does not know, rather than hiding it', () => {
    // Mutation: **M1544** — the report hiding an unknown item makes this red
    // ✅ — a reader that hid history would be a reader that lies about the run
    // ✅.
    const report = buildRunReport({
      run: aRun(),
      steps: [],
      checks: [],
      evidence: [],
      earnedItem: { id: 'an-item-this-build-does-not-know' },
    })

    expect(report.earnedItem?.id).toBe('an-item-this-build-does-not-know')
    expect(report.earnedItem?.sentence).toBe(
      unknownEarnedItemSentence('an-item-this-build-does-not-know').en,
    )
    expect(report.earnedItem?.sentenceTh).toBe(
      unknownEarnedItemSentence('an-item-this-build-does-not-know').th,
    )
    expect(report.earnedItem?.boundary).toBeUndefined()
  })
})

describe("the item a run earned, read back from the rows", () => {
  let root = ''
  let db: Db

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'bot-boss-m9-t27-'))
    db = openDatabase(path.join(root, 'arena.db'))
    aPerson(db, 'ada', 'Ada')
    aPerson(db, 'grace', 'Grace')
  })

  afterEach(async () => {
    db.close()
    if (root !== '') await rm(root, { recursive: true, force: true })
    root = ''
  })

  it('gives the report the item the run earned', () => {
    // Mutation: **M1536** — the reader dropping the inventory makes this red
    // ✅ — the report would carry no reward at all ✅.
    saveTheLevel(db)
    saveRun(db, aRun())
    unlockItem(db, {
      scope: scopeOfPerson('ada'),
      itemId: ITEM_ID,
      unlockedByRunId: 'run-level-1',
      now: 1_700_000_001_000,
    })

    const report = readRunReport(db, 'run-level-1', scopeOfPerson('ada'))

    expect(report?.earnedItem?.id).toBe(ITEM_ID)
    expect(report?.earnedItem?.name).toBe(ITEM_NAME)
  })

  it('does not let another person read the item', () => {
    // Mutation: **M1537** — the read letting any run's row answer, whoever
    // owns it ✅, makes this red ✅ — naming the run would be enough to read
    // another person's inventory ✅.
    saveTheLevel(db)
    saveRun(db, aRun())
    unlockItem(db, {
      scope: scopeOfPerson('ada'),
      itemId: ITEM_ID,
      unlockedByRunId: 'run-level-1',
      now: 1_700_000_001_000,
    })

    // The owner finds it ✅.
    expect(
      findItemUnlockedByRun(db, scopeOfPerson('ada'), 'run-level-1')?.itemId,
    ).toBe(ITEM_ID)
    // Another person finds nothing ✅ — and the row is **still there** ✅: it
    // was not read, it was not deleted ✅.
    expect(
      findItemUnlockedByRun(db, scopeOfPerson('grace'), 'run-level-1'),
    ).toBeUndefined()
    const rows = db.get<{ count: number }>('SELECT COUNT(*) AS count FROM person_items')?.count ?? 0
    expect(rows).toBe(1)

    // And the report of another person's run is not there at all ✅.
    const report = readRunReport(db, 'run-level-1', scopeOfPerson('grace'))
    expect(report).toBeUndefined()
  })

  it('says nothing about an item another run earned', () => {
    // Mutation: **M1543** — the read asking for the person's whole inventory
    // ✅, and not for this run's ✅, makes this red ✅ — a run that earned
    // nothing would claim a reward it did not win ✅.
    saveTheLevel(db)
    saveRun(db, aRun())
    saveRun(db, aRun({ id: 'run-level-2' }))
    unlockItem(db, {
      scope: scopeOfPerson('ada'),
      itemId: ITEM_ID,
      unlockedByRunId: 'run-level-2',
      now: 1_700_000_001_000,
    })

    const report = readRunReport(db, 'run-level-1', scopeOfPerson('ada'))

    expect(report?.earnedItem).toBeUndefined()
  })

  it('keeps the first unlock: a second run earns nothing new', () => {
    // Mutation: **M1538** — the write saying it saved a row it did not write
    // ✅ — makes this red ✅.
    //
    // The rule of the inventory: the write does not overwrite, so the row
    // names the **first** run that earned the item — and the second run's
    // report says nothing about a reward it did not win.
    saveTheLevel(db)
    saveRun(db, aRun())
    saveRun(db, aRun({ id: 'run-level-2' }))
    unlockItem(db, {
      scope: scopeOfPerson('ada'),
      itemId: ITEM_ID,
      unlockedByRunId: 'run-level-1',
      now: 1_700_000_001_000,
    })
    const second = unlockItem(db, {
      scope: scopeOfPerson('ada'),
      itemId: ITEM_ID,
      unlockedByRunId: 'run-level-2',
      now: 1_700_000_002_000,
    })

    // **The answer says what happened** ✅ — nothing was written ✅, because the
    // item was already there ✅.
    expect(second.saved).toBe(false)
    expect(second.reason).toContain('already earned')

    // **And the row still names the first run** ✅ — the story is not
    // rewritten ✅.
    const row = db.get<{ unlocked_by_run_id: string | null }>(
      'SELECT unlocked_by_run_id FROM person_items WHERE person_id = ? AND item_id = ?',
      ['ada', ITEM_ID],
    )
    expect(row?.unlocked_by_run_id).toBe('run-level-1')

    const first = readRunReport(db, 'run-level-1', scopeOfPerson('ada'))
    const later = readRunReport(db, 'run-level-2', scopeOfPerson('ada'))

    expect(first?.earnedItem?.id).toBe(ITEM_ID)
    expect(later?.earnedItem).toBeUndefined()
  })
})

describe('the item a run earned, on the page', () => {
  it('draws the sentence and the boundary, and no words of its own', () => {
    // Mutation: **M1539** — the panel writing a sentence of its own makes
    // this red ✅ — the page must show what the builder said, not what the
    // panel thinks ✅.
    const report = buildRunReport({
      run: aRun(),
      steps: [],
      checks: [],
      evidence: [],
      earnedItem: { id: ITEM_ID },
    })
    const earned = report.earnedItem
    expect(earned).toBeDefined()
    if (earned === undefined) return

    const html = renderToStaticMarkup(createElement(RunEarnedItem, { earned }))

    expect(html).toContain(earned.sentence)
    expect(html).toContain(earned.boundary ?? '')
    expect(html).toContain('The item this run earned')
  })

  it('is drawn by the report page, and only when the report carries one', () => {
    // Mutation: **M1545** — the page not drawing the panel makes this red ✅.
    //
    // **The page's own source** ✅ — the first layer ✅ — because a rendered
    // panel ✅ is not the page ✅: a panel that is right ✅ and a page that
    // never draws it ✅ look the same to every test but this one ✅ ✅. The
    // sibling panel ✅ (the level's ✅) is held the same way ✅ ✅.
    const source = readFileSync(join(ROOT, 'src', 'app', 'runs', '[runId]', 'page.tsx'), 'utf-8')

    expect(source).toContain("from '../../_components/run-earned-item'")
    expect(source).toMatch(/<RunEarnedItem\s+earned=\{report\.earnedItem\}/)
    // **And only when the report carries one** ✅ — a panel drawn for a run
    // that earned nothing ✅ would be a reward the run did not win ✅ ✅.
    expect(source).toContain('report.earnedItem === undefined ? null')
  })
})
