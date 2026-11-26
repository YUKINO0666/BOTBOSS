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
import { findLevel, saveLevel } from '@/db/repositories/levels'
import { saveRun } from '@/db/repositories/runs'
import { readRunReport } from '@/db/read-report'
import { scopeOf, type PersonScope } from '@/domain/people/scope'
import { buildRunReport } from '@/domain/reports/build-report'
import type { ReportLevel } from '@/domain/reports/report'
import type { StoredLevel, StoredRun } from '@/domain/reports/records'
import {
  LEVEL_MODE_PHRASES,
  UNKNOWN_LEVEL_MODE,
  UNREADABLE_BOSS_NOTE,
} from '@/domain/reports/vocabulary'

/**
 * The level's report (M9-T12).
 *
 * The plan's own acceptance criterion is one sentence: *"the level's seed, its
 * boss family, its author and its item are **rows**, and the report reads
 * them; the `levelMode` label is on the page and in the export."* This file
 * holds that sentence, and the two halves of it that can go wrong:
 *
 * 1. **The report reads the rows.** The level is read, never redrawn from its
 *    seed (D-072 §7 rule 4) — a level redrawn from a seed is a level that may
 *    not be the one that was played.
 * 2. **The report says no more than the rows do.** The boss's **family** is
 *    the answer to *"which fault is this?"* and it stays on the server
 *    (D-072 §5), so the report names the boss by its **code** — and a brief
 *    that carries the family is **refused**, not trimmed.
 *
 * ## Every sentence is looked up
 *
 * The mode sentence and the note about an unreadable brief are **words from a
 * table in the code** (D-041, D-045): a report that assembled its own
 * sentences about the level would be prose about a run, and a reader could not
 * defend it.
 */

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

/** The seed the level was drawn from. */
const SEED = 'seed-0001'

/** The level's id. */
const LEVEL_ID = `level:${SEED}`

/** The family the boss hides — the private face, and the answer. */
const FAMILY_ID = 'cart-total-omits-shipping'

/** The repository's root — where the pages live. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The level, as the report shows it. */
function aReportLevel(overrides: Partial<ReportLevel> = {}): ReportLevel {
  return {
    id: LEVEL_ID,
    seed: SEED,
    app: 'shop',
    objective: 'the total is the sum of the lines above it',
    modeSentence: LEVEL_MODE_PHRASES.procedural?.en ?? '',
    modeSentenceTh: LEVEL_MODE_PHRASES.procedural?.th ?? '',
    boss: {
      code: 'BOSS-07',
      area: 'pricing',
      difficulty: 'medium',
      title: 'the forgotten postage',
      titleTh: 'ค่าจัดส่งที่ถูกลืม',
      guarantee: 'the total is the sum of the lines above it',
      guaranteeTh: 'ยอดรวมเท่ากับผลรวมของบรรทัดด้านบน',
    },
    ...overrides,
  }
}

/** The level, as the report reads it. */
function aLevel(overrides: Partial<StoredLevel> = {}): StoredLevel {
  return {
    id: LEVEL_ID,
    seed: SEED,
    app: 'shop',
    objective: 'the total is the sum of the lines above it',
    brief: BRIEF,
    author: 'procedural',
    ...overrides,
  }
}

/** A level run, as the run's row holds it. */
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
 * there is refused by the database — which is the right answer, and the
 * reason the fixtures make the people first.
 */
function aPerson(db: Db, id: string, name: string): void {
  db.run(
    `INSERT INTO people (id, name, password_hash, password_salt, is_local, created_at)
     VALUES (?, ?, '', '', 0, ?)`,
    [id, name, 1_700_000_000_000],
  )
}

// --- the pure builder --------------------------------------------------------

describe('the report, built from a level’s rows', () => {
  it('carries the level: its seed, its app, its objective and its boss', () => {
    // Mutation: `buildRunReport` dropping the level makes this red — the
    // report would say nothing about the level that was played.
    const report = buildRunReport({
      run: aLevelRun(),
      level: aLevel(),
      steps: [],
      checks: [],
      evidence: [],
    })

    expect(report.level?.id).toBe(LEVEL_ID)
    expect(report.level?.seed).toBe(SEED)
    expect(report.level?.app).toBe('shop')
    expect(report.level?.objective).toBe('the total is the sum of the lines above it')
    expect(report.level?.boss?.code).toBe('BOSS-07')
    expect(report.level?.boss?.area).toBe('pricing')
    expect(report.level?.boss?.difficulty).toBe('medium')
    expect(report.level?.boss?.title).toBe('the forgotten postage')
    expect(report.level?.boss?.titleTh).toBe('ค่าจัดส่งที่ถูกลืม')
    expect(report.level?.boss?.guarantee).toBe('the total is the sum of the lines above it')
  })

  it('carries the levelMode label, and only for a run that played a level', () => {
    // Mutation: `levelMode` reading the planner’s mode instead of the
    // level’s author makes this red — two different facts under one label.
    const report = buildRunReport({
      run: aLevelRun(),
      level: aLevel({ author: 'llm' }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(report.levelMode).toBe('llm')
    expect(report.plannerMode).toBe('scripted')

    // A mission run has no level, so it has no level mode either.
    const missionRun = buildRunReport({
      run: aLevelRun({ levelId: undefined, missionId: 'm1-price-check' }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(missionRun.levelMode).toBeUndefined()
    expect(missionRun.level).toBeUndefined()
  })

  it('takes the objective from the level, because a level run names no mission', () => {
    // Mutation: the objective falling back to `NO_OBJECTIVE` makes this red —
    // the report would say a mission was never named, which is true of
    // nothing: the level named the objective.
    const report = buildRunReport({
      run: aLevelRun(),
      level: aLevel(),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(report.objective).toBe('the total is the sum of the lines above it')
    expect(report.objective).not.toContain('refused')
  })

  it('never names the family the boss belongs to', () => {
    // Mutation: the report carrying the family id makes this red — the
    // family is the answer to "which fault is this?" (D-072 §5).
    const report = buildRunReport({
      run: aLevelRun(),
      level: aLevel(),
      steps: [],
      checks: [],
      evidence: [],
    })

    const written = JSON.stringify(report)
    expect(written).not.toContain(FAMILY_ID)
    expect(written).not.toContain('familyId')
  })

  it('refuses a brief that carries the family, rather than trimming it', () => {
    // Mutation: the brief being trimmed instead of refused makes this red —
    // a trimmed brief was *offered* to the parser, and the offer is the thing
    // to refuse (D-072 §5).
    const report = buildRunReport({
      run: aLevelRun(),
      level: aLevel({ brief: { ...BRIEF, familyId: FAMILY_ID } }),
      steps: [],
      checks: [],
      evidence: [],
    })

    expect(report.level?.boss).toBeUndefined()
    expect(report.level?.bossNote).toBe(UNREADABLE_BOSS_NOTE.en)
    // **And the Thai is there** ✅ ✅ — the room draws **one** language at a
    // time ✅ ✅ (D-159 ✅ ✅) ⇒ and the two halves must say the **same**
    // thing ✅ ✅ ⇒ so the Thai is checked too ✅ ✅.
    expect(report.level?.bossNoteTh).toBe(UNREADABLE_BOSS_NOTE.th)
    expect(JSON.stringify(report)).not.toContain(FAMILY_ID)
  })

  it('says so when the brief cannot be read, and keeps the rest of the level', () => {
    // Mutation: the report hiding the boss without saying why makes this red
    // — a hole in the page reads as "there was nothing there".
    const report = buildRunReport({
      run: aLevelRun(),
      level: aLevel({ brief: { code: 'BOSS-07' } }),
      steps: [],
      checks: [],
      evidence: [],
    })

    expect(report.level?.boss).toBeUndefined()
    expect(report.level?.bossNote).toBe(UNREADABLE_BOSS_NOTE.en)
    // **And the Thai is there** ✅ ✅ — the room draws **one** language at a
    // time ✅ ✅ (D-159 ✅ ✅) ⇒ and the two halves must say the **same**
    // thing ✅ ✅ ⇒ so the Thai is checked too ✅ ✅.
    expect(report.level?.bossNoteTh).toBe(UNREADABLE_BOSS_NOTE.th)
    expect(report.level?.seed).toBe(SEED)
    expect(report.level?.app).toBe('shop')
  })

  it('says who wrote the level, in looked-up words', () => {
    // Mutation: the mode sentence being assembled by hand makes this red —
    // the words are looked up, like every other sentence in the report.
    const procedural = buildRunReport({
      run: aLevelRun(),
      level: aLevel({ author: 'procedural' }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(procedural.level?.modeSentence).toBe(LEVEL_MODE_PHRASES.procedural?.en)
    expect(procedural.level?.modeSentenceTh).toBe(LEVEL_MODE_PHRASES.procedural?.th)

    // **And the sentence is a sentence** ✅ ✅ — the assertions above compare
    // against the **table** ✅ ✅ ⇒ ⇒ so a table that lost a half ✅ ✅ ⚠️ ✅
    // would compare **undefined** with **undefined** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and
    // that would **pass** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ and the label would say
    // **nothing** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ so the half is **held to be a word**
    // ✅ ✅ ⇒ ⇒ and it is **not** a copy of the table's own ✅ ✅ ⇒ ⇒ because
    // a copy would drift ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ (M1414 ✅ ✅ — the table's own
    // `llm` entry replaced by a bare string ✅ ✅ ⚠️ ✅ ⇒ ⇒ **red** ✅ ✅ ⇒
    // ⇒ ⇒ ⇒ and it can fail ✅ ✅ ✅ ✅).
    expect(procedural.level?.modeSentence, 'the procedural author has no words').toEqual(
      expect.any(String),
    )
    expect(procedural.level?.modeSentenceTh, 'the procedural author has no Thai').toEqual(
      expect.any(String),
    )
    expect(procedural.level?.modeSentence?.length ?? 0, 'the procedural author says nothing').toBeGreaterThan(0)

    const modelled = buildRunReport({
      run: aLevelRun(),
      level: aLevel({ author: 'llm' }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(modelled.level?.modeSentence).toBe(LEVEL_MODE_PHRASES.llm?.en)
    expect(modelled.level?.modeSentenceTh).toBe(LEVEL_MODE_PHRASES.llm?.th)
    expect(modelled.level?.modeSentence, 'the model author has no words').toEqual(
      expect.any(String),
    )
    expect(modelled.level?.modeSentenceTh, 'the model author has no Thai').toEqual(
      expect.any(String),
    )

    // **And the two sentences are not the same words.** The assertions above
    // compare against the table, so a table that said the same thing twice
    // would pass them; this one cannot see the table change, and it is the
    // difference that carries the label.
    expect(
      procedural.level?.modeSentence,
      'the two authors are given the same words, so the label says nothing',
    ).not.toBe(modelled.level?.modeSentence)

    // An author this build does not know is **not** called the generator and
    // **not** called a model: rule 8 — a label that can lie is worse than no
    // label.
    const unknown = buildRunReport({
      run: aLevelRun(),
      level: aLevel({ author: 'somebody-else' }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(unknown.level?.modeSentence).toBe(UNKNOWN_LEVEL_MODE.en)
    expect(unknown.level?.modeSentenceTh).toBe(UNKNOWN_LEVEL_MODE.th)
    expect(unknown.level?.modeSentence).not.toBe(LEVEL_MODE_PHRASES.procedural?.en)
    expect(unknown.level?.modeSentence).not.toBe(LEVEL_MODE_PHRASES.llm?.en)
  })

  it('carries no finding when the run found nothing', () => {
    // The vocabulary of §6 stage 5 is a vocabulary of failures: a clean run
    // has none of them, and the report says `passed`.
    const report = buildRunReport({
      run: aLevelRun(),
      level: aLevel(),
      steps: [],
      checks: [],
      evidence: [],
    })

    expect(report.finding).toBeUndefined()
    expect(report.status).toBe('passed')
    expect(report.nextStep).not.toContain('file')
  })
})

// --- the panel the reader sees -----------------------------------------------

/**
 * The panel, rendered.
 *
 * **Rendered, not described.** The builder's block is not the page: a panel
 * that dropped the boss's code would still leave a correct block in the
 * report, and the reader is the one who sees the panel. So the panel is
 * rendered here and the words are looked for in the markup.
 */
describe('the panel the reader sees', () => {
  it('draws the level, the boss, and the boss’s two languages', () => {
    const markup = renderToStaticMarkup(createElement(RunLevel, { level: aReportLevel() }))

    expect(markup).toContain(SEED)
    expect(markup).toContain('shop')
    expect(markup).toContain('BOSS-07')
    expect(markup).toContain('the forgotten postage')
    expect(markup).toContain('ค่าจัดส่งที่ถูกลืม')
    expect(markup).toContain('the total is the sum of the lines above it')
    expect(markup).toContain('ยอดรวมเท่ากับผลรวมของบรรทัดด้านบน')
    expect(markup).toContain(LEVEL_MODE_PHRASES.procedural?.en ?? '')
    expect(markup).toContain(LEVEL_MODE_PHRASES.procedural?.th ?? '')
  })

  it('says why the boss is not named, rather than leaving a hole', () => {
    // A panel with nothing where the boss was reads as "there was nothing
    // there" — so the note has to be drawn, and it has to be the looked-up
    // sentence and not a word of the panel's own.
    const markup = renderToStaticMarkup(
      createElement(RunLevel, {
        level: aReportLevel({
          boss: undefined,
          bossNote: UNREADABLE_BOSS_NOTE.en,
          bossNoteTh: UNREADABLE_BOSS_NOTE.th,
        }),
      }),
    )

    expect(markup).toContain(UNREADABLE_BOSS_NOTE.en)
    expect(markup).toContain(UNREADABLE_BOSS_NOTE.th)
  })
})

// --- the two pages, at the source level --------------------------------------

/**
 * The pages, as their **source** says.
 *
 * **Two layers, and this is the first.** A rendered page cannot tell a reader
 * *which* rule was broken; the source can. So this file says where the level
 * is drawn and where the door offers it — and `e2e/level-report.spec.ts` is
 * the second layer, the one that proves the same facts **in the browser**:
 * a real level is drawn, a real run plays it, and the page is read against
 * the database with raw SQL.
 */
describe('the pages that draw it', () => {
  it('draws the level’s panel and shows the levelMode label', () => {
    const source = readFileSync(join(ROOT, 'src', 'app', 'runs', '[runId]', 'page.tsx'), 'utf-8')

    expect(source).toContain("from '../../_components/run-level'")
    expect(source).toMatch(/<RunLevel\s+level=\{report\.level\}/)
    expect(source).toContain('data-testid="report-level-mode"')
  })

  it('offers the report from the level’s door', () => {
    const source = readFileSync(join(ROOT, 'src', 'app', 'level', 'level-panel.tsx'), 'utf-8')

    expect(source).toContain('data-testid="level-report-link"')
    expect(source).toContain('href={`/runs/${phase.run.runId}`}')
  })
})

// --- the rows ----------------------------------------------------------------

describe('the level’s rows, read back', () => {
  let root = ''
  let db: Db

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'bot-boss-m9-t12-'))
    db = openDatabase(path.join(root, 'arena.db'))
    aPerson(db, 'ada', 'Ada')
    aPerson(db, 'grace', 'Grace')
  })

  afterEach(async () => {
    db.close()
    if (root !== '') await rm(root, { recursive: true, force: true })
    root = ''
  })

  it('gives the report the level the run played', () => {
    // Mutation: `readRunReport` dropping the level makes this red — the
    // report would carry no level at all.
    saveLevel(
      db,
      {
        id: LEVEL_ID,
        personId: 'ada',
        seed: SEED,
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
    saveRun(db, aLevelRun())

    const report = readRunReport(db, 'run-level-1', scopeOfPerson('ada'))

    expect(report?.level?.id).toBe(LEVEL_ID)
    expect(report?.level?.seed).toBe(SEED)
    expect(report?.level?.boss?.code).toBe('BOSS-07')
    expect(report?.levelMode).toBe('procedural')
    expect(report?.objective).toBe('the total is the sum of the lines above it')

    // And the family is still on the server: the row is there, and the
    // report does not carry it.
    const family = db.get<{ family_id: string }>(
      'SELECT family_id FROM level_bosses WHERE level_id = ?',
      [LEVEL_ID],
    )
    expect(family?.family_id).toBe(FAMILY_ID)
    expect(JSON.stringify(report)).not.toContain(FAMILY_ID)
  })

  it('does not let another person read the level', () => {
    // Mutation: `findLevel` dropping the predicate makes this red — naming
    // the level would be enough to read another person’s level.
    saveLevel(
      db,
      {
        id: LEVEL_ID,
        personId: 'ada',
        seed: SEED,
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

    expect(findLevel(db, LEVEL_ID, scopeOfPerson('ada'))?.id).toBe(LEVEL_ID)
    expect(findLevel(db, LEVEL_ID, scopeOfPerson('grace'))).toBeUndefined()

    // And the row is **still there**: it was not read, it was not deleted.
    const rows = db.get<{ count: number }>('SELECT COUNT(*) AS count FROM levels')?.count ?? 0
    expect(rows).toBe(1)
  })

  it('reads a brief that is not JSON as a brief that cannot be read', () => {
    // Mutation: `readBrief` throwing on a broken row makes this red — a page
    // that cannot be drawn is worse than a page that says the boss is not
    // named.
    db.run(
      `INSERT INTO levels (id, person_id, seed, app, archetypes, content, objective, route, brief, author, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'level:broken',
        'ada',
        'seed-broken',
        'shop',
        '[]',
        '[]',
        'the total is the sum of the lines above it',
        '[]',
        'not json at all',
        'procedural',
        1_700_000_000_000,
      ],
    )

    const level = findLevel(db, 'level:broken', scopeOfPerson('ada'))
    expect(level).toBeDefined()

    const report = buildRunReport({
      run: aLevelRun({ id: 'run-broken', levelId: 'level:broken' }),
      ...(level === undefined ? {} : { level }),
      steps: [],
      checks: [],
      evidence: [],
    })
    expect(report.level?.boss).toBeUndefined()
    expect(report.level?.bossNote).toBe(UNREADABLE_BOSS_NOTE.en)
    // **And the Thai is there** ✅ ✅ — the room draws **one** language at a
    // time ✅ ✅ (D-159 ✅ ✅) ⇒ and the two halves must say the **same**
    // thing ✅ ✅ ⇒ so the Thai is checked too ✅ ✅.
    expect(report.level?.bossNoteTh).toBe(UNREADABLE_BOSS_NOTE.th)
  })
})
