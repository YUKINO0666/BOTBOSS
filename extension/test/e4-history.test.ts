import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { SpawnRunner } from '../src/core/execution/executor'
import { digestOf, type Approval } from '../src/core/planning/gate'
import type { TestPlan, CommandStep } from '../src/core/planning/plan'
import type { ProjectProfile } from '../src/core/project/detector'
import { runPlan } from '../src/core/run/plan-runner'
import { closeExtensionDatabase, openExtensionDatabase } from '../src/store/database'
import { listRunsForProject, writeRun, type StoredRun } from '../src/store/records'
import { aReader, aScriptBinding, packageJsonWith } from './fixtures/script-binding'

/**
 * The history (E4-T3).
 *
 * > **History** — per project, keyed by the workspace root (Q4).
 *
 * ## The rules this file exists to keep
 *
 * 1. **The key is the workspace root** — so **two checkouts of one
 *    repository have separate histories** (the spec's Q4 ✅), and a
 *    comparison across two checkouts cannot be ambiguous ✅.
 * 2. **The read is scoped** — the project is in the statement's `WHERE` ✅,
 *    not filtered afterwards ✅.
 * 3. **Newest first** — the history is read in the order it happened ✅.
 */

/** A temporary directory for one test. */
let directory: string

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'bot-boss-extension-history-'))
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
    durationMs: 500,
    summary: "the project's own commands, declared in package.json, in 1 step",
    ...overrides,
  }
}

describe('the history is per project, keyed by the workspace root', () => {
  it('holds the runs of that workspace, and no others', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    writeRun(db, aRun({ id: 'run-1', projectRoot: '/workspace/one' }))
    writeRun(db, aRun({ id: 'run-2', projectRoot: '/workspace/two' }))

    const history = listRunsForProject(db, '/workspace/one')

    expect(history.length).toBe(1)
    expect(history[0]?.id).toBe('run-1')
    db.close()
  })

  it('gives two checkouts of one repository separate histories', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    // **Two clones of one repository** — the same project, two places.
    writeRun(db, aRun({ id: 'run-1', projectRoot: '/home/one/repo' }))
    writeRun(db, aRun({ id: 'run-2', projectRoot: '/home/two/repo' }))

    expect(listRunsForProject(db, '/home/one/repo').length).toBe(1)
    expect(listRunsForProject(db, '/home/two/repo').length).toBe(1)
    db.close()
  })

  it('is newest first', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    writeRun(db, aRun({ id: 'run-1', startedAt: 1000 }))
    writeRun(db, aRun({ id: 'run-2', startedAt: 3000 }))
    writeRun(db, aRun({ id: 'run-3', startedAt: 2000 }))

    const history = listRunsForProject(db, '/workspace/project')

    expect(history.map((run) => run.id)).toEqual(['run-2', 'run-3', 'run-1'])
    db.close()
  })

  it('is empty for a workspace that has never run', () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))

    expect(listRunsForProject(db, '/workspace/never')).toEqual([])
    db.close()
  })
})

describe('the run is filed under the workspace, not the package', () => {
  /** The checkout. */
  const ROOT = '/workspace/project'
  /** The package inside it — a monorepo's package has its own commands. */
  const PACKAGE = '/workspace/project/packages/api'

  /** The text of the package's own `test` script. */
  const TEST_SCRIPT = 'vitest run'
  /** The binding of that script. */
  const TEST_BINDING = aScriptBinding('package.json', 'test', TEST_SCRIPT)

  /** A reader over the package's own files. */
  const readFile = aReader({ 'package.json': packageJsonWith({ test: TEST_SCRIPT }) })

  /** The package's own project — its own commands. */
  function aProject(): ProjectProfile {
    return {
      root: PACKAGE,
      language: 'javascript',
      framework: 'next',
      packageManager: 'npm',
      testFramework: 'vitest',
      testCommands: [
        {
          id: 'npm-test',
          command: { argv: ['npm', 'test'], cwd: PACKAGE },
          risk: 'write',
          kind: 'test',
          source: 'package.json#scripts.test',
          binding: TEST_BINDING,
        },
      ],
      sources: ['package.json'],
    }
  }

  /** The one step of the plan. */
  function aStep(): CommandStep {
    return {
      kind: 'command',
      id: 'step-1',
      command: { argv: ['npm', 'test'], cwd: PACKAGE },
      risk: 'write',
      reason: 'the project declared it in package.json#scripts.test',
      label: 'npm test',
      binding: TEST_BINDING,
      expects: { kind: 'exit_code_and_output', success: 0 },
      strength: 'rule',
    }
  }

  /** The plan of that one step. */
  function aPlan(): TestPlan {
    return {
      plannerMode: 'scripted',
      steps: [aStep()],
      refused: [],
      summary: "the project's own commands, declared in package.json, in 1 step",
    }
  }

  /** The approval for that step. */
  function anApproval(): Approval {
    return {
      digest: digestOf({ argv: ['npm', 'test'], cwd: PACKAGE }),
      name: 'Ploy',
      covers: 'write',
      scriptDigest: TEST_BINDING.digest,
    }
  }

  it('is filed under the workspace root', async () => {
    const spawn: SpawnRunner = async () => ({
      code: 0,
      stdout: '5 tests passed',
      stderr: '',
      durationMs: 5,
    })

    const result = await runPlan({
      runId: 'run-1',
      plan: aPlan(),
      project: aProject(),
      workspaceRoot: ROOT,
      approvals: new Map([['step-1', anApproval()]]),
      spawn,
      readFile,
    })

    // **The checkout, not the package** — so the history is the checkout's
    // ✅, and the package is said by the step's own working directory ✅.
    expect(result.run.projectRoot).toBe(ROOT)
    expect(result.steps[0]?.cwd).toBe(PACKAGE)
  })
})
