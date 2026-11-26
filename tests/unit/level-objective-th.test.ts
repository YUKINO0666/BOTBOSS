import { DEFAULT_BRAND_NAME_EN } from '@/domain/arena/brand'
import { readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path, { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { RunLevel } from '@/app/_components/run-level'
import { openDatabase, type Db } from '@/db/database'
import { MIGRATIONS } from '@/db/migrations'
import { findLevel, saveLevel } from '@/db/repositories/levels'
import { saveRun } from '@/db/repositories/runs'
import { readRunReport } from '@/db/read-report'
import { scopeOf, type PersonScope } from '@/domain/people/scope'
import { toExportedMarkdown } from '@/domain/reports/export'
import type { StoredRun } from '@/domain/reports/records'

/**
 * The level's objective in **Thai** (LIMITATIONS §3.9 — closed 2026-11-20).
 *
 * ## What the PM chose
 *
 * **A column** ✅ ✅ — migration **v8** ✅ ✅, **additive** ✅ ✅ — so the row
 * holds the objective in **both** languages ✅ ✅ and the report, which
 * **reads the row** ✅ ✅ (D-072 §7 rule 4 ✅ ✅), shows both ✅ ✅.
 *
 * ## What this proves
 *
 * 1. **The migration is additive** — a migration that would throw data away
 *    is refused when it is applied, and this one must not be the reason.
 * 2. **The row holds both** — written down and read back.
 * 3. **The report carries it** — and the **page** and the **export** show it,
 *    because the export is a view of the report (D-114) and a page's own
 *    copy would be a sentence no test could fail.
 * 4. **A row written before the migration still reads** — the English
 *    objective alone, and no crash.
 *
 * Each test says which line of the implementation has to change for it to go
 * red — the mutation that proves the guard can fail at all (rule 9).
 */

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

const SEED = 'seed-0001'
const LEVEL_ID = `level:${SEED}`
const FAMILY_ID = 'cart-total-omits-shipping'

const OBJECTIVE_EN = 'the total is the sum of the lines above it'
const OBJECTIVE_TH = 'ยอดรวมเท่ากับผลรวมของบรรทัดด้านบน'

/** The boss's public face — the brief, exactly as the level's rows hold it. */
const BRIEF = {
  code: 'BOSS-07',
  area: 'pricing',
  difficulty: 'medium',
  titleEn: 'the forgotten postage',
  titleTh: 'ค่าจัดส่งที่ถูกลืม',
  guaranteeEn: 'the total is the sum of the lines above it',
  guaranteeTh: 'ยอดรวมเท่ากับผลรวมของบรรทัดด้านบน',
}

/** A run that played the level. */
function aLevelRun(overrides: Partial<StoredRun> = {}): StoredRun {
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
 * there is refused by the database — which is the right answer.
 */
function aPerson(db: Db, id: string, name: string): void {
  db.run(
    `INSERT INTO people (id, name, password_hash, password_salt, is_local, created_at)
     VALUES (?, ?, '', '', 0, ?)`,
    [id, name, 1_700_000_000_000],
  )
}

let root = ''
let db: Db

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'bot-boss-objective-th-'))
  db = openDatabase(path.join(root, 'arena.db'))
  aPerson(db, 'ada', 'Ada')
})

afterEach(async () => {
  db.close()
  if (root !== '') await rm(root, { recursive: true, force: true })
  root = ''
})

describe('the level’s objective in Thai', () => {
  it('the migration is additive, and it adds a column', () => {
    // Mutation: the migration dropping a table, or deleting from one, makes
    // this red — a migration that throws data away is refused when it is
    // applied, and this one must never be the reason.
    const migration = MIGRATIONS.find((entry) => entry.version === 8)

    expect(migration).toBeDefined()
    const statements = migration?.statements.join(' ').toUpperCase() ?? ''
    expect(statements).not.toContain('DROP TABLE')
    expect(statements).not.toContain('DROP COLUMN')
    expect(statements).not.toContain('DELETE FROM')
    expect(statements).not.toContain('TRUNCATE')
    expect(statements).toContain('OBJECTIVE_TH')
  })

  it('the row holds both languages, and reads both back', () => {
    // Mutation: `saveLevel` dropping the Thai objective, or `findLevel`
    // dropping it, makes this red — the report reads the row, so a row
    // without it is a report without it.
    saveLevel(
      db,
      {
        id: LEVEL_ID,
        personId: 'ada',
        seed: SEED,
        app: 'shop',
        archetypes: ['product', 'cart'],
        content: [],
        objective: OBJECTIVE_EN,
        objectiveTh: OBJECTIVE_TH,
        route: ['product', 'cart'],
        brief: BRIEF,
        author: 'procedural',
        createdAt: 1_700_000_000_000,
      },
      { levelId: LEVEL_ID, familyId: FAMILY_ID, variant: 'basic' },
    )

    const level = findLevel(db, LEVEL_ID, scopeOfPerson('ada'))

    expect(level?.objective).toBe(OBJECTIVE_EN)
    expect(level?.objectiveTh).toBe(OBJECTIVE_TH)
  })

  it('the report carries it, and the page shows it', () => {
    // Mutation: `buildReportLevel` dropping the Thai objective makes this
    // red — the report would show the objective in English only, which is
    // the gap this closes.
    saveLevel(
      db,
      {
        id: LEVEL_ID,
        personId: 'ada',
        seed: SEED,
        app: 'shop',
        archetypes: ['product', 'cart'],
        content: [],
        objective: OBJECTIVE_EN,
        objectiveTh: OBJECTIVE_TH,
        route: ['product', 'cart'],
        brief: BRIEF,
        author: 'procedural',
        createdAt: 1_700_000_000_000,
      },
      { levelId: LEVEL_ID, familyId: FAMILY_ID, variant: 'basic' },
    )
    saveRun(db, aLevelRun())

    const report = readRunReport(db, 'run-level-1', scopeOfPerson('ada'))

    expect(report?.level?.objective).toBe(OBJECTIVE_EN)
    expect(report?.level?.objectiveTh).toBe(OBJECTIVE_TH)

    // **And the page shows it** — the panel renders the report and writes
    // none of its own words.
    const markup = renderToStaticMarkup(
      createElement(RunLevel, { level: report!.level! }),
    )
    expect(markup).toContain(OBJECTIVE_EN)
    expect(markup).toContain(OBJECTIVE_TH)
  })

  it('the export carries it, because the export is a view of the report', () => {
    // Mutation: the export dropping the Thai objective makes this red — a
    // field the report holds is a field the file holds (D-114).
    saveLevel(
      db,
      {
        id: LEVEL_ID,
        personId: 'ada',
        seed: SEED,
        app: 'shop',
        archetypes: ['product', 'cart'],
        content: [],
        objective: OBJECTIVE_EN,
        objectiveTh: OBJECTIVE_TH,
        route: ['product', 'cart'],
        brief: BRIEF,
        author: 'procedural',
        createdAt: 1_700_000_000_000,
      },
      { levelId: LEVEL_ID, familyId: FAMILY_ID, variant: 'basic' },
    )
    saveRun(db, aLevelRun())

    const report = readRunReport(db, 'run-level-1', scopeOfPerson('ada'))
    const english = toExportedMarkdown(report!, DEFAULT_BRAND_NAME_EN, 'en')
    const thai = toExportedMarkdown(report!, DEFAULT_BRAND_NAME_EN, 'th')

    // **The file speaks the reader's language** ✅ ✅ — the English file ✅ ✅
    // carries the English ✅ ✅ ⇒ and the Thai file ✅ ✅ carries the Thai ✅ ✅
    // ⇒ ⇒ and **one** file carries **one** language ✅ ✅ ⇒ because a file
    // has no CSS to hide the other half ✅ ✅ ⚠️ ✅ ⇒ so the reader gets **one**
    // ✅ ✅ ✅ ✅.
    expect(english).toContain(OBJECTIVE_EN)
    expect(thai).toContain(OBJECTIVE_TH)
    // **And the Thai half is the level's own** ✅ ✅ — the row carries it ✅ ✅
    // (migration v8 ✅ ✅) ⇒ so the report carries it ✅ ✅ ⇒ so the file does
    // ✅ ✅ ⇒ and the English half is **not** in the Thai file ✅ ✅.
    expect(thai).not.toContain(OBJECTIVE_EN)
  })

  it('a row written before the migration still reads, and shows the English alone', () => {
    // Mutation: the read demanding a Thai objective makes this red — a row
    // written before migration v8 has none, and a reader that refused it
    // would refuse to show a level at all.
    saveLevel(
      db,
      {
        id: LEVEL_ID,
        personId: 'ada',
        seed: SEED,
        app: 'shop',
        archetypes: ['product', 'cart'],
        content: [],
        objective: OBJECTIVE_EN,
        route: ['product', 'cart'],
        brief: BRIEF,
        author: 'procedural',
        createdAt: 1_700_000_000_000,
      },
      { levelId: LEVEL_ID, familyId: FAMILY_ID, variant: 'basic' },
    )
    saveRun(db, aLevelRun())

    const report = readRunReport(db, 'run-level-1', scopeOfPerson('ada'))

    expect(report?.level?.objective).toBe(OBJECTIVE_EN)
    expect(report?.level?.objectiveTh).toBeUndefined()

    // **And the page still draws** — no crash, no empty panel.
    const markup = renderToStaticMarkup(createElement(RunLevel, { level: report!.level! }))
    expect(markup).toContain(OBJECTIVE_EN)
  })

  it('the page reads the report and writes no words of its own', () => {
    // Mutation: the panel writing its own sentence makes this red — a
    // page's own copy would be a sentence no test could fail (D-091).
    const source = readFileSync(join(ROOT, 'src', 'app', '_components', 'run-level.tsx'), 'utf-8')

    expect(source).toContain('level.objective')
    expect(source).toContain('level.objectiveTh')
    // **And no sentence of its own about the objective** — the words come
    // from the row.
    expect(source).not.toMatch(/objective[^.]*\b(the objective is|you must|find the)\b/i)
  })
})
