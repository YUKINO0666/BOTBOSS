import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { toJson, toMarkdown } from '../src/core/reports/export'
import { approvalsForPlan, verifyProject } from '../src/core/run/verification-run'
import type { ProjectProfile } from '../src/core/project/detector'
import { openExtensionDatabase } from '../src/store/database'
import { writeRunRecords } from '../src/store/records'
import { readRunReport } from '../src/store/report'
import { aReader, aScriptBinding, packageJsonWith } from './fixtures/script-binding'

/**
 * E2's exit criterion.
 *
 * > **a check that never ran reads *Not Verified*, never *Passed***; and the
 * > report is a function of the rows — **the same rows produce the same
 * > report in the panel, in the export and in the database.**
 *
 * ## What this file is
 *
 * **The whole journey, end to end**: the project's own commands become a
 * plan, a person approves it, the commands run, the evidence is gathered,
 * every step is judged, the rows are written to the extension's own
 * database, and the report is built again **from the rows that came back
 * out**.
 *
 * ## Rule 9
 *
 * Each of the two sentences is shown failing: a plan with a step that never
 * ran must read *Not Verified*, and the report read out of the database must
 * be **the same report**, not a summary of it.
 */

/** The project the journey runs against. */
const ROOT = '/workspace/project'

/**
 * The project's own scripts.
 *
 * **The file the reader serves and the bindings the plan carries are made
 * from these same strings** — so the re-check at the spawn (E3-T8) has
 * something true to compare against, and the journey runs for the right
 * reason.
 */
const SCRIPTS = { test: 'vitest run', typecheck: 'tsc --noEmit' }

/** The binding of the project's own `test` script. */
const TEST_BINDING = aScriptBinding('package.json', 'test', SCRIPTS.test)

/** The binding of the project's own `typecheck` script. */
const TYPECHECK_BINDING = aScriptBinding('package.json', 'typecheck', SCRIPTS.typecheck)

/** A reader over the fixture project. */
const readFile = aReader({ 'package.json': packageJsonWith(SCRIPTS) })

/**
 * The project the journey runs against — **with the commands the plan runs**
 * among its own declarations.
 *
 * **E3-T4 changed this fixture, and the change is the point.** Before it,
 * these tests handed in a project that declared **nothing** and a plan that
 * ran `npm test` anyway — a plan no runner could ever run, because the
 * project never declared that command. The plan validator refuses such a
 * plan, so the fixture now says what the plan says: the project declares
 * `npm test` and `npm run typecheck`, and the plan runs those two.
 *
 * **The tests were not weakened**: each one still asks the same question and
 * still gets the same answer — the *Not Verified* rule, the report as a
 * function of the rows, the name on the approval, the risk the approval does
 * not cover, and the script read again at the spawn.
 */
function aProject(overrides: Partial<ProjectProfile> = {}): ProjectProfile {
  return {
    root: ROOT,
    language: 'javascript',
    framework: 'next',
    packageManager: 'npm',
    testFramework: 'vitest',
    testCommands: [
      {
        id: 'npm:test',
        command: { argv: ['npm', 'test'], cwd: ROOT },
        risk: 'write',
        kind: 'test',
        source: 'package.json#scripts.test',
        binding: TEST_BINDING,
      },
      {
        id: 'npm:typecheck',
        command: { argv: ['npm', 'run', 'typecheck'], cwd: ROOT },
        risk: 'read',
        kind: 'check',
        source: 'package.json#scripts.typecheck',
        binding: TYPECHECK_BINDING,
      },
    ],
    sources: ['package.json'],
    ...overrides,
  }
}

/** A temporary directory for one test. */
let directory: string

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'bot-boss-extension-e2-'))
})

afterEach(async () => {
  await rm(directory, { recursive: true, force: true })
})

describe('a check that never ran reads Not Verified, never Passed', () => {
  it('says Not Verified for the step the machine never reached', async () => {
    const verification = await verifyProject({
      runId: 'run-1',
      project: aProject(),
      workspaceRoot: ROOT,
      approve: 'Ploy',
      plan: {
        plannerMode: 'scripted',
        steps: [
          {
            kind: 'command',
            id: 'step-1',
            command: { argv: ['npm', 'test'], cwd: ROOT },
            risk: 'write',
            reason: 'the project declared it in package.json#scripts.test',
            label: 'npm test',
            // **What the command runs is part of what the person
            // approves** (E3-T8) — and the reader below serves the very
            // same text, so the re-check has something true to compare
            // against.
            binding: TEST_BINDING,
            expects: { kind: 'exit_code_and_output', success: 0 },
            strength: 'rule',
          },
          {
            kind: 'command',
            id: 'step-2',
            command: { argv: ['npm', 'run', 'typecheck'], cwd: ROOT },
            risk: 'write',
            reason: 'the project declared it in package.json#scripts.typecheck',
            label: 'npm run typecheck',
            // **What the command runs is part of what the person
            // approves** (E3-T8) — and the reader below serves the very
            // same text, so the re-check has something true to compare
            // against.
            binding: TYPECHECK_BINDING,
            expects: { kind: 'exit_code', success: 0 },
            strength: 'rule',
          },
        ],
        refused: [],
        summary: "the project's own commands, declared in package.json, in 2 steps",
      },
      readFile,
      spawn: async () => ({
        // **The first process was killed** — the machine broke, so the plan
        // stopped and the second step never ran.
        code: null,
        stdout: '',
        stderr: '',
        durationMs: 3,
      }),
    })

    expect(verification.steps[0]?.status).toBe('infrastructure_failure')
    expect(verification.steps[1]?.status).toBe('not_verified')
    expect(verification.steps[1]?.status).not.toBe('passed')

    // **And the report says so, in both of the formats that leave.**
    expect(verification.report.status).toBe('infrastructure_failure')
    expect(verification.report.status).not.toBe('passed')
    expect(toMarkdown(verification.report)).toContain('Not Verified')
    expect(statusesIn(toJson(verification.report))).toEqual([
      'infrastructure_failure',
      'not_verified',
    ])
  })
})

describe('the report is a function of the rows', () => {
  it('is the same report in the database as in the run', async () => {
    const verification = await verifyProject({
      runId: 'run-2',
      project: aProject(),
      workspaceRoot: ROOT,
      approve: 'Ploy',
      plan: {
        plannerMode: 'scripted',
        steps: [
          {
            kind: 'command',
            id: 'step-1',
            command: { argv: ['npm', 'test'], cwd: ROOT },
            risk: 'write',
            reason: 'the project declared it in package.json#scripts.test',
            label: 'npm test',
            // **What the command runs is part of what the person
            // approves** (E3-T8) — and the reader below serves the very
            // same text, so the re-check has something true to compare
            // against.
            binding: TEST_BINDING,
            expects: { kind: 'exit_code_and_output', success: 0 },
            strength: 'rule',
          },
        ],
        refused: [],
        summary: "the project's own commands, declared in package.json, in 1 step",
      },
      readFile,
      spawn: async () => ({
        code: 1,
        stdout: '1 test failed',
        stderr: '',
        durationMs: 7,
      }),
      writeOutput: async (input) => ({
        reference: `run-2/${input.name}`,
        bytes: input.text.length,
        digest: 'abcdef0123456789',
      }),
    })

    expect(verification.report.status).toBe('failed')
    expect(verification.report.finding?.classification).toBe('confirmed_failure')

    // --- the rows go into the database, and come back out ---------------
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    try {
      writeRunRecords(db, {
        run: verification.run,
        steps: verification.steps,
        evidence: verification.evidence,
      })

      const fromDatabase = readRunReport(db, 'run-2')
      expect(fromDatabase).toBeDefined()

      // **The same report** — not a summary of it, and not a second one.
      expect(fromDatabase).toEqual(verification.report)
      expect(toMarkdown(fromDatabase as never)).toBe(toMarkdown(verification.report))
      expect(toJson(fromDatabase as never)).toBe(toJson(verification.report))
    } finally {
      db.close()
    }
  })

  it('finds nothing for a run that was never written', async () => {
    const db = openExtensionDatabase(path.join(directory, 'extension.db'))
    try {
      expect(readRunReport(db, 'run-nope')).toBeUndefined()
    } finally {
      db.close()
    }
  })
})

describe('without a name there are no approvals', () => {
  /**
   * The plan the approvals are built for — one command step, and nothing
   * else, because the question here is about **the name** and not about the
   * plan.
   */
  const aPlan = {
    plannerMode: 'scripted' as const,
    steps: [
      {
        kind: 'command' as const,
        id: 'step-1',
        command: { argv: ['npm', 'test'], cwd: ROOT },
        risk: 'write' as const,
        reason: 'the project declared it in package.json#scripts.test',
        label: 'npm test',
        // **What the command runs is part of what the person approves**
        // (E3-T8).
        binding: TEST_BINDING,
        expects: { kind: 'exit_code_and_output' as const, success: 0 },
        strength: 'rule' as const,
      },
    ],
    refused: [],
    summary: "the project's own commands, declared in package.json, in 1 step",
  }

  it('builds no approval at all when nobody is named', () => {
    // **This is the seam's own promise**: an approval names a person, so
    // without a person there is no approval to build. The gate would refuse
    // one anyway — but the gate is a **different question** ("is this
    // approval good enough?"), and a guard that only the other layer can
    // catch is not a guard this layer has (rule 9).
    expect(approvalsForPlan(aPlan, undefined).size).toBe(0)
  })

  it('builds no approval at all when the name is blank', () => {
    expect(approvalsForPlan(aPlan, '   ').size).toBe(0)
  })

  it('builds one approval per command when a person is named', () => {
    const approvals = approvalsForPlan(aPlan, 'Ploy')
    expect(approvals.size).toBe(1)
    expect(approvals.get('step-1')?.name).toBe('Ploy')
  })
})

describe('nothing runs without a person', () => {
  it('declines every step when nobody approved', async () => {
    const spawned: string[] = []
    const verification = await verifyProject({
      runId: 'run-3',
      project: aProject({ framework: null }),
      workspaceRoot: ROOT,
      plan: {
        plannerMode: 'scripted',
        steps: [
          {
            kind: 'command',
            id: 'step-1',
            command: { argv: ['npm', 'test'], cwd: ROOT },
            risk: 'write',
            reason: 'the project declared it in package.json#scripts.test',
            label: 'npm test',
            // **What the command runs is part of what the person
            // approves** (E3-T8) — and the reader below serves the very
            // same text, so the re-check has something true to compare
            // against.
            binding: TEST_BINDING,
            expects: { kind: 'exit_code_and_output', success: 0 },
            strength: 'rule',
          },
        ],
        refused: [],
        summary: "the project's own commands, declared in package.json, in 1 step",
      },
      readFile,
      spawn: async (input) => {
        spawned.push(input.argv.join(' '))
        return { code: 0, stdout: '', stderr: '', durationMs: 1 }
      },
    })

    expect(verification.approved).toBe(false)
    expect(spawned).toHaveLength(0)
    expect(verification.steps[0]?.status).toBe('skipped')
    expect(verification.report.status).toBe('skipped')
    expect(verification.report.finding).toBeUndefined()
  })

  it('refuses a step the approval does not cover', async () => {
    const spawned: string[] = []
    const verification = await verifyProject({
      runId: 'run-4',
      project: aProject({ framework: null }),
      workspaceRoot: ROOT,
      approve: 'Ploy',
      covers: 'read',
      plan: {
        plannerMode: 'scripted',
        steps: [
          {
            kind: 'command',
            id: 'step-1',
            command: { argv: ['npm', 'test'], cwd: ROOT },
            risk: 'write',
            reason: 'the project declared it in package.json#scripts.test',
            label: 'npm test',
            // **What the command runs is part of what the person
            // approves** (E3-T8) — and the reader below serves the very
            // same text, so the re-check has something true to compare
            // against.
            binding: TEST_BINDING,
            expects: { kind: 'exit_code_and_output', success: 0 },
            strength: 'rule',
          },
        ],
        refused: [],
        summary: "the project's own commands, declared in package.json, in 1 step",
      },
      readFile,
      spawn: async (input) => {
        spawned.push(input.argv.join(' '))
        return { code: 0, stdout: '5 tests passed', stderr: '', durationMs: 1 }
      },
    })

    expect(spawned).toHaveLength(0)
    expect(verification.steps[0]?.status).toBe('skipped')
  })
})

/**
 * **The project's own reader is the default** (E3-T8).
 *
 * The script has to be read **again at the spawn**, and the journey reads it
 * **from the project itself** when the caller wires no reader of its own.
 *
 * **And that is a real path, not a seam.** A reader that the caller has to
 * remember to wire is a reader somebody will forget — and a journey with no
 * reader refuses every command the project declared.
 */
describe('the project own reader is the default', () => {
  it('reads the script from the project on disk, when no reader is given', async () => {
    // **A real project**, with the very script the plan carries.
    await writeFile(path.join(directory, 'package.json'), packageJsonWith(SCRIPTS))

    const spawned: string[] = []
    const verification = await verifyProject({
      runId: 'run-5',
      project: {
        root: directory,
        language: 'javascript',
        framework: null,
        packageManager: 'npm',
        testFramework: 'vitest',
        // **The command is declared, and it is declared for *this*
        // directory** — the plan runs it there, and the policy asks about the
        // working directory the plan carries (E3-T4).
        testCommands: [
          {
            id: 'npm:test',
            command: { argv: ['npm', 'test'], cwd: directory },
            risk: 'write',
            kind: 'test',
            source: 'package.json#scripts.test',
            binding: TEST_BINDING,
          },
        ],
        sources: ['package.json'],
      },
      workspaceRoot: directory,
      approve: 'Ploy',
      plan: {
        plannerMode: 'scripted',
        steps: [
          {
            kind: 'command',
            id: 'step-1',
            command: { argv: ['npm', 'test'], cwd: directory },
            risk: 'write',
            reason: 'the project declared it in package.json#scripts.test',
            label: 'npm test',
            // **The same script, read from the same file** — so the re-check
            // at the spawn has something true to compare against.
            binding: TEST_BINDING,
            expects: { kind: 'exit_code_and_output', success: 0 },
            strength: 'rule',
          },
        ],
        refused: [],
        summary: "the project's own commands, declared in package.json, in 1 step",
      },
      // **No reader at all** — the journey reads the project itself.
      spawn: async (input) => {
        spawned.push(input.argv.join(' '))
        return { code: 0, stdout: '5 tests passed', stderr: '', durationMs: 1 }
      },
    })

    expect(spawned).toEqual(['npm test'])
    expect(verification.steps[0]?.status).toBe('passed')
  })
})

/** The statuses of the steps, out of the exported JSON. */
function statusesIn(json: string): string[] {
  const parsed = JSON.parse(json) as { steps: { status: string }[] }
  return parsed.steps.map((step) => step.status)
}
