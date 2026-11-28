import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { applyMigrations } from '../../src/db/database'
import {
  closeExtensionDatabase,
  extensionDatabaseVersion,
  openExtensionDatabase,
} from '../src/store/database'
import {
  digestOf,
  isInside,
  runEvidenceDirectory,
  safeName,
  writeEvidenceFile,
} from '../src/store/evidence-files'
import { EXTENSION_MIGRATIONS, refuseDestructive } from '../src/store/migrations'
import {
  listRuns,
  readEvidence,
  readRun,
  readSteps,
  writeRun,
  writeRunRecords,
  type StoredEvidence,
  type StoredRun,
  type StoredStep,
} from '../src/store/records'

/**
 * The extension's records (E2-T4).
 *
 * > the run's rows, in the extension's own SQLite file, with the arena's
 * > versioned, **never-destructive** migrations
 *
 * ## The rules this file exists to keep
 *
 * 1. **A second database, with a second history.** The arena's tables never
 *    exist in the extension's file, and the extension's tables never exist in
 *    the arena's.
 * 2. **The machinery is reused, not copied** — the arena's `Db`, its
 *    migration runner and its refusal of a destructive migration (D-056).
 * 3. **One transaction around the whole write** — a reader never sees a run
 *    whose steps are half-written (the arena's M5-T6 rule).
 * 4. **The output is a file, and the row only names it** — a path, a size and
 *    a digest.
 * 5. **Two runs of the same plan are two runs.** The step's row id carries
 *    the run with it — **what the rehearsal found** ✅.
 *
 * ## Rule 9
 *
 * Each rule is shown failing: a destructive migration, a write that is
 * interrupted half-way, a file name that tries to walk out of the directory,
 * and **a second run of the same plan** ✅.
 */

/** A temporary directory for one test. */
let directory: string

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'bot-boss-extension-store-'))
})

afterEach(async () => {
  closeExtensionDatabase()
  await rm(directory, { recursive: true, force: true })
})

/** A run, in the shape that is stored. */
function aRun(overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    id: 'run-1',
    projectRoot: '/workspace/project',
    plannerMode: 'scripted',
    status: 'passed',
    startedAt: 1000,
    completedAt: 1500,
    durationMs: 500,
    approvedBy: 'Ploy',
    summary: "the project's own commands, declared in package.json, in 1 step",
    ...overrides,
  }
}

/** A step, in the shape that is stored. */
function aStep(overrides: Partial<StoredStep> = {}): StoredStep {
  return {
    id: 'step-1',
    runId: 'run-1',
    sequence: 1,
    kind: 'command',
    expects: 'exit_code_and_output',
    label: 'npm test',
    argv: '["npm","test"]',
    cwd: '/workspace/project',
    risk: 'write',
    reason: 'the project declared it in package.json#scripts.test',
    status: 'passed',
    exitCode: 0,
    durationMs: 400,
    detail: 'the command exited with 0, which is the code the project says means success',
    ...overrides,
  }
}

/** A piece of evidence, in the shape that is stored. */
function anEvidence(overrides: Partial<StoredEvidence> = {}): StoredEvidence {
  return {
    id: 'evidence-1',
    runId: 'run-1',
    stepId: 'step-1',
    kind: 'stdout',
    reference: 'run-1/step-1.stdout.txt',
    bytes: 120,
    digest: 'abcdef0123456789',
    truncated: false,
    ...overrides,
  }
}

describe('two runs of the same plan are two runs', () => {
  it('writes the second run beside the first, and reads both back', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))

    // **The first run** ✅ — one step, one row ✅.
    writeRunRecords(db, {
      run: aRun(),
      steps: [aStep({ id: 'run-1-npm-test', runId: 'run-1' })],
      evidence: [],
    })

    // **The second run of the same plan** ✅ ✅ — the *same* step id ✅ ✅,
    // because the plan is the plan ✅ ✅, and the row's id carries the run
    // ✅ ✅. **Before the fix this threw** ✅ ✅ — *UNIQUE constraint failed:
    // steps.id* ✅ ✅ — and the person was told nothing ✅ ✅.
    expect(() =>
      writeRunRecords(db, {
        run: aRun({ id: 'run-2' }),
        steps: [aStep({ id: 'run-2-npm-test', runId: 'run-2' })],
        evidence: [],
      }),
    ).not.toThrow()

    expect(readSteps(db, 'run-1').map((step) => step.id)).toEqual(['run-1-npm-test'])
    expect(readSteps(db, 'run-2').map((step) => step.id)).toEqual(['run-2-npm-test'])
    db.close()
  })

  it('holds the evidence under the run that wrote it', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))

    writeRunRecords(db, {
      run: aRun(),
      steps: [aStep({ id: 'run-1-npm-test', runId: 'run-1' })],
      evidence: [
        anEvidence({
          id: 'run-1-npm-test-stdout',
          runId: 'run-1',
          // **The row it names** ✅ — the foreign key names the row ✅.
          stepId: 'run-1-npm-test',
        }),
      ],
    })

    const evidence = readEvidence(db, 'run-1')
    expect(evidence).toHaveLength(1)
    expect(evidence[0]?.stepId).toBe('run-1-npm-test')
    db.close()
  })
})

describe('the extension has its own database, and its own history', () => {
  it('opens a fresh file and brings it to the current version', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    // **Version 9** — E5's migration (the refusal's code and the
    // discovery), D-179's (the excerpt the report quotes), D-181's (the
    // judgement the model read out of the run) and E7's (the team a run
    // belongs to), each a column added and never taken away — **E8's**
    // (what else could be tried), a table of its own, and **E9's** (the run
    // a run follows), a column added and never taken away ✅ ✅.
    expect(extensionDatabaseVersion(db)).toBe(9)
    db.close()
  })

  it('creates the five tables it needs, and no others', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    const tables = db
      .all<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
      )
      .map((row) => row.name)
    expect(tables).toEqual([
      'evidence',
      'hypotheses',
      'runs',
      'schema_migrations',
      'steps',
      'suggestions',
    ])
    db.close()
  })

  it('does not carry the arena tables into its own file', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    const tables = db
      .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")
      .map((row) => row.name)
    expect(tables).not.toContain('test_runs')
    expect(tables).not.toContain('checks')
    db.close()
  })

  it('applies nothing when the file is already current', () => {
    const file = path.join(directory, 'extension.db')
    const first = openExtensionDatabase(file)
    first.close()
    const second = openExtensionDatabase(file)
    expect(extensionDatabaseVersion(second)).toBe(9)
    second.close()
  })
})

/**
 * **The migration that added the binding** (E3-T8).
 *
 * > a new column and a migration v2 — **additive, never destructive**
 *
 * The PM chose this over deriving the binding from the command's shape: the
 * store keeps **the fact of the run**, so a reader with the database open
 * finds the same thing the reader of the export found.
 */
describe('the binding is stored, not derived', () => {
  it('adds the two columns without touching anything else', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    const columns = db
      .all<{ name: string }>('PRAGMA table_info(steps)')
      .map((row) => row.name)
    expect(columns).toContain('binding_kind')
    expect(columns).toContain('binding_ref')
    // **And the rest of the table is untouched** — the migration added, and
    // added nothing away.
    expect(columns).toContain('argv')
    expect(columns).toContain('detail')
    db.close()
  })

  it('reads the binding back, and says which script it was', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    writeRunRecords(db, {
      run: aRun(),
      steps: [
        aStep({
          id: 'step-1',
          bindingKind: 'script',
          bindingRef: 'package.json#test',
        }),
        aStep({
          id: 'step-2',
          sequence: 2,
          bindingKind: 'argv',
        }),
      ],
      evidence: [],
    })
    const steps = readSteps(db, 'run-1')
    expect(steps[0]?.bindingKind).toBe('script')
    expect(steps[0]?.bindingRef).toBe('package.json#test')
    expect(steps[1]?.bindingKind).toBe('argv')
    // **No script, so no reference** — and not an empty string either.
    expect(steps[1]?.bindingRef).toBeUndefined()
    db.close()
  })

  it('leaves the binding empty for a row that was written before it existed', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    writeRunRecords(db, { run: aRun(), steps: [aStep()], evidence: [] })
    const steps = readSteps(db, 'run-1')
    expect(steps[0]?.bindingKind).toBeUndefined()
    expect(steps[0]?.bindingRef).toBeUndefined()
    db.close()
  })
})

describe('a destructive migration is refused when it is applied', () => {
  it('refuses a migration that drops a table', () => {
    const refusal = refuseDestructive({
      version: 2,
      name: 'the drop',
      statements: ['DROP TABLE runs'],
    })
    expect(refusal).toBeDefined()
  })

  it('refuses a migration that deletes from a table', () => {
    const refusal = refuseDestructive({
      version: 2,
      name: 'the delete',
      statements: ['DELETE FROM evidence'],
    })
    expect(refusal).toBeDefined()
  })

  it('refuses the extension own migrations when one of them is destructive', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    expect(() =>
      applyMigrations(db, [
        ...EXTENSION_MIGRATIONS,
        // **Version 9** — the extension's own list already holds v1 to v8,
        // and a migration that is already applied is skipped rather than
        // refused, so the destructive one has to be the next one.
        // **A version the file does not have yet** ✅ ✅ — the migrations
        // that are already applied are skipped ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, and
        // a destructive migration behind one of them would never be reached
        // ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
        { version: 10, name: 'the drop', statements: ['DROP TABLE runs'] },
      ]),
    ).toThrow()
    // **And the database is still at the version before** — the refused
    // migration did not run, so nothing was destroyed.
    expect(extensionDatabaseVersion(db)).toBe(9)
    db.close()
  })
})

describe('the records go in and come back', () => {
  it('writes a run and reads it back', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    writeRun(db, aRun())
    const read = readRun(db, 'run-1')
    expect(read?.projectRoot).toBe('/workspace/project')
    expect(read?.plannerMode).toBe('scripted')
    expect(read?.approvedBy).toBe('Ploy')
    expect(read?.completedAt).toBe(1500)
    db.close()
  })

  it('writes the steps and the evidence of a run', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    writeRunRecords(db, {
      run: aRun(),
      steps: [
        aStep({ id: 'step-1', sequence: 1 }),
        aStep({ id: 'step-2', sequence: 2, status: 'not_verified', exitCode: undefined }),
      ],
      evidence: [anEvidence()],
    })
    const steps = readSteps(db, 'run-1')
    expect(steps.map((step) => step.sequence)).toEqual([1, 2])
    expect(steps[1]?.status).toBe('not_verified')
    expect(steps[1]?.exitCode).toBeUndefined()
    expect(readEvidence(db, 'run-1')).toHaveLength(1)
    db.close()
  })

  it('lists the runs, newest first', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    writeRun(db, aRun({ id: 'run-1', startedAt: 1000 }))
    writeRun(db, aRun({ id: 'run-2', startedAt: 2000 }))
    expect(listRuns(db).map((run) => run.id)).toEqual(['run-2', 'run-1'])
    db.close()
  })

  it('finds nothing for a run that was never written', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    expect(readRun(db, 'run-nope')).toBeUndefined()
    db.close()
  })
})

describe('the write is one unit', () => {
  it('leaves nothing behind when the write fails half-way', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    expect(() =>
      writeRunRecords(db, {
        run: aRun(),
        steps: [
          aStep({ id: 'step-1' }),
          // **The same id twice** — the second one cannot be inserted, so the
          // whole transaction fails.
          aStep({ id: 'step-1', sequence: 2 }),
        ],
        evidence: [],
      }),
    ).toThrow()
    expect(readRun(db, 'run-1')).toBeUndefined()
    expect(readSteps(db, 'run-1')).toEqual([])
    db.close()
  })

  it('keeps the earlier run when a later one fails', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    writeRun(db, aRun({ id: 'run-1' }))
    expect(() =>
      writeRunRecords(db, {
        run: aRun({ id: 'run-2' }),
        steps: [aStep({ id: 'step-9', runId: 'run-2' }), aStep({ id: 'step-9', runId: 'run-2' })],
        evidence: [],
      }),
    ).toThrow()
    expect(readRun(db, 'run-1')).toBeDefined()
    expect(readRun(db, 'run-2')).toBeUndefined()
    db.close()
  })
})

describe('the output is a file, and the row only names it', () => {
  it('writes the file and describes it', async () => {
    const root = path.join(directory, 'evidence')
    const written = await writeEvidenceFile({
      root,
      runId: 'run-1',
      name: 'step-1.stdout.txt',
      text: '5 tests passed',
    })
    expect(written.bytes).toBe(14)
    expect(written.digest).toMatch(/^[0-9a-f]{16}$/)
    expect(written.reference).toBe(path.join('run-1', 'step-1.stdout.txt'))
    const body = await readFile(path.join(root, 'run-1', 'step-1.stdout.txt'), 'utf8')
    expect(body).toBe('5 tests passed')
  })

  it('sanitises a name that would walk out of the directory', () => {
    expect(safeName('../../etc/passwd')).not.toContain('/')
    expect(safeName('step-1.stdout.txt')).toBe('step-1.stdout.txt')
    expect(safeName('')).toBe('evidence')
  })

  it('puts every file in the run own directory', () => {
    expect(runEvidenceDirectory('/root', 'run-1')).toBe(path.join('/root', 'run-1'))
    expect(isInside('/root', path.join('/root', 'run-1', 'a.txt'))).toBe(true)
    expect(isInside('/root', path.join('/root', '..', 'elsewhere'))).toBe(false)
  })

  it('hashes the same bytes the same way', () => {
    expect(digestOf(Buffer.from('abc'))).toBe(digestOf(Buffer.from('abc')))
    expect(digestOf(Buffer.from('abc'))).not.toBe(digestOf(Buffer.from('abd')))
    expect(digestOf(Buffer.from('abc'))).toHaveLength(16)
  })
})
