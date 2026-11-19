import { execFile } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { runPanelBridge } from '../src/commands/panel'
import { runHeadless, HEADLESS_EXIT } from '../src/core/headless'
import { gitRunner } from '../src/core/git/git-runner'
import type { SpawnRunner } from '../src/core/execution/executor'
import { directoryReader, fileReader } from '../src/core/project/file-reader'
import type { ArenaPanel, PanelApproval } from '../src/ui/panel'

/**
 * The exit criterion of E6 (E6-T1).
 *
 * > **the core runs headless and produces byte-identical records to the same
 * > run inside VS Code**
 *
 * ## What this file exists to keep
 *
 * **The two doors leave the same rows** ✅ ✅ — the editor's panel and the
 * headless CLI ✅ ✅ — **byte for byte** ✅ ✅: the run's row ✅, the steps ✅,
 * the evidence ✅ and the hypotheses ✅ ✅ ✅.
 *
 * **Before E6 they did not** ✅ ✅ — the headless knew nothing about the
 * workspace, the packages or the discovery ✅ ✅, so the same project through
 * the two doors produced **different rows** ✅ ✅ ✅. And a hook that called
 * the core would have got the **third** answer ✅ ✅ — a third implementation
 * of the consent boundary ✅ ✅, and the one nobody audits ✅ ✅.
 *
 * ## The comparison is exact
 *
 * **The rows are compared as JSON** ✅ ✅ — every field, in order ✅ ✅ — and
 * not field by field ✅ ✅, because a field-by-field comparison can miss a
 * field that was never compared ✅ ✅ ✅.
 *
 * ## Rule 9
 *
 * **The comparison can fail** ✅ ✅ — and that is proved here ✅ ✅: the same
 * project through the same two doors, with **one run id changed** ✅ ✅ or
 * **one name changed** ✅ ✅, leaves **different rows** ✅ ✅. A parity test
 * that could not go red would be a test that proved nothing ✅ ✅ (rule 9).
 */

const exec = promisify(execFile)

/** Run git in the repository, and fail loudly if it does not work. */
async function git(root: string, args: readonly string[]): Promise<string> {
  const result = await exec('git', ['-c', 'commit.gpgsign=false', ...args], { cwd: root })
  return result.stdout
}

/**
 * A real **monorepo** ✅ ✅ — a checkout with **two packages** ✅ ✅ — with a
 * **declared** test framework ✅ ✅, a real test that reads the changed file
 * ✅ ✅, and an unstaged change ✅ ✅.
 *
 * **Why a monorepo, and not one package** ✅ ✅: in a checkout with **one**
 * package the two doors would agree even if one of them ignored the
 * workspace ✅ ✅ — because there is only one package to choose ✅ ✅. A
 * **monorepo** is where *"the change decides the package"* ✅ ✅ actually
 * decides something ✅ ✅ — so a door that answered for itself would answer
 * **differently** ✅ ✅, and the parity test would see it ✅ ✅ ✅.
 */
async function makeRepository(): Promise<{ root: string; cleanup: () => Promise<void> }> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'bot-boss-arena-e6-'))

  await git(root, ['init', '-q'])
  await git(root, ['config', 'user.email', 'test@example.invalid'])
  await git(root, ['config', 'user.name', 'BOT BOSS ARENA test'])

  await mkdir(path.join(root, 'packages', 'api', 'src'), { recursive: true })
  await mkdir(path.join(root, 'packages', 'api', 'test'), { recursive: true })

  // **The checkout's own package** — and it declares **no** test command ✅
  // ✅, so a door that answered for itself would have **nothing to run** ✅
  // ✅ — and the parity would break ✅ ✅ ✅.
  await writeFile(
    path.join(root, 'package.json'),
    `${JSON.stringify(
      { name: 'monorepo', version: '1.0.0', private: true, workspaces: ['packages/*'] },
      null,
      2,
    )}\n`,
    'utf8',
  )
  await writeFile(
    path.join(root, 'packages', 'api', 'package.json'),
    `${JSON.stringify(
      {
        name: '@sample/api',
        version: '1.0.0',
        private: true,
        scripts: { test: 'vitest run' },
        devDependencies: { vitest: '^1.0.0' },
      },
      null,
      2,
    )}\n`,
    'utf8',
  )
  await writeFile(
    path.join(root, 'packages', 'api', 'src', 'thing.js'),
    "'use strict'\n\nfunction add(a, b) {\n  return a + b\n}\n\nmodule.exports = { add }\n",
    'utf8',
  )
  await writeFile(
    path.join(root, 'packages', 'api', 'test', 'thing.test.js'),
    [
      "const { add } = require('../src/thing.js')",
      '',
      "test('adds two numbers', () => {",
      '  expect(add(1, 2)).toBe(3)',
      '})',
      '',
    ].join('\n'),
    'utf8',
  )

  await git(root, ['add', '-A'])
  await git(root, ['commit', '-q', '-m', 'the first commit'])

  await writeFile(
    path.join(root, 'packages', 'api', 'src', 'thing.js'),
    "'use strict'\n\nfunction add(a, b) {\n  return a + b\n}\n\nfunction subtract(a, b) {\n  return a - b\n}\n\nmodule.exports = { add, subtract }\n",
    'utf8',
  )

  return { root, cleanup: async () => rm(root, { recursive: true, force: true }) }
}

/** The rows a door leaves. */
type Rows = {
  readonly run: unknown
  readonly steps: readonly unknown[]
  readonly evidence: readonly unknown[]
  readonly hypotheses: readonly unknown[]
}

/** The rows, as the bytes the comparison reads. */
function rowsAsBytes(rows: Rows): string {
  return JSON.stringify({
    run: rows.run,
    steps: rows.steps,
    evidence: rows.evidence,
    hypotheses: rows.hypotheses,
  })
}

/** A spawner that answers the same thing every time. */
function recordingSpawn() {
  const calls: { argv: readonly string[]; cwd: string }[] = []
  const spawn: SpawnRunner = async (input) => {
    calls.push({ argv: [...input.argv], cwd: input.cwd })
    return {
      code: 0,
      stdout: 'TAP version 13\nok 1 - adds two numbers\n# pass 1\n# fail 0\n',
      stderr: '',
      durationMs: 7,
    }
  }
  return { calls, spawn }
}

/** The spawner the parity runs share. */
const spawn: SpawnRunner = recordingSpawn().spawn

/** A writer that answers the same thing every time. */
const writeOutput = async (input: {
  readonly runId: string
  readonly name: string
  readonly text: string
}) => ({
  reference: `${input.runId}/${input.name}`,
  bytes: input.text.length,
  digest: 'digest-of-the-output',
})

/**
 * A panel that approves straight away.
 *
 * **The ceiling it approves under is the plan's own** ✅ ✅ — read out of the
 * plan message the bridge posted ✅ ✅ — so the panel and the headless agree
 * about the ceiling without either of them being told ✅ ✅.
 */
function anApprovingPanel(): { readonly panel: ArenaPanel; readonly messages: unknown[] } {
  const messages: unknown[] = []
  return {
    messages,
    panel: {
      reveal() {},
      post(message: unknown) {
        messages.push(message)
      },
      onApprove(handler: (approval: PanelApproval) => void) {
        const plan = messages.find(
          (message) => (message as { type?: unknown }).type === 'plan',
        ) as { defaultCeiling?: string } | undefined
        handler({
          type: 'approve',
          name: 'Ploy',
          ceiling: plan?.defaultCeiling ?? 'read',
        })
      },
      dispose() {},
    },
  }
}

describe('the two doors leave the same rows', () => {
  /** A real repository, with a real change and a real test suite. */
  let fixture: { root: string; cleanup: () => Promise<void> }

  beforeEach(async () => {
    fixture = await makeRepository()
  })

  afterEach(async () => {
    await fixture.cleanup()
  })

  /** The rows the **panel's** door left. */
  async function panelRows(runId: string): Promise<Rows> {
    let rows: Rows | undefined
    const { panel } = anApprovingPanel()
    await runPanelBridge({
      panel,
      workspaceRoot: fixture.root,
      readFile: fileReader(fixture.root),
      listDirectory: directoryReader(fixture.root),
      git: gitRunner(),
      spawn,
      writeOutput,
      runId,
      now: () => 1_700_000_000_000,
      records: async (written) => {
        rows = written
      },
    })
    if (rows === undefined) throw new Error('the panel door left no rows')
    return rows
  }

  /** The rows the **headless's** door left. */
  async function headlessRows(runId: string, approve = 'Ploy'): Promise<Rows> {
    let rows: Rows | undefined
    await runHeadless({
      options: {
        mode: 'verify',
        cwd: fixture.root,
        scope: 'working-tree',
        approve,
        runId,
        now: () => 1_700_000_000_000,
        // **The same writer the panel's door was given** ✅ ✅ — the evidence
        // rows exist only when the output was actually written down ✅ ✅
        // (rule 7 ✅), so a door with a writer and a door without one would
        // leave **different rows** ✅ ✅ — and the difference would be the
        // caller's wiring, not the core's ✅ ✅.
        writeOutput,
        records: async (written) => {
          rows = written
        },
      },
      readFile: fileReader(fixture.root),
      listDirectory: directoryReader(fixture.root),
      git: gitRunner(),
      spawn,
    })
    if (rows === undefined) throw new Error('the headless door left no rows')
    return rows
  }

  it('leaves byte-identical rows', async () => {
    const panel = await panelRows('run-parity')
    const headless = await headlessRows('run-parity')

    // **The whole of the rows** ✅ ✅ — every field, in order ✅ ✅.
    expect(rowsAsBytes(headless)).toBe(rowsAsBytes(panel))
  })

  it('leaves the same discovery on the run row', async () => {
    // **The discovery is a row now** (E5-T2) ✅ ✅ — and it is found by the
    // **same** journey ✅ ✅, so the two doors find the same tests ✅ ✅.
    const panel = await panelRows('run-parity')
    const headless = await headlessRows('run-parity')

    const found = (headless.run as { discovery?: { tests: string[] } }).discovery?.tests
    expect(found).toEqual(
      (panel.run as { discovery?: { tests: string[] } }).discovery?.tests,
    )
    // **And the discovery found the test that reads the change** ✅ ✅ — a
    // parity test over two empty discoveries would prove nothing ✅ ✅.
    expect(found).toContain('test/thing.test.js')
  })

  it('ran the package the change is in, and not the checkout', async () => {
    // **The change decides the package** ✅ ✅ — and the change is in
    // `packages/api` ✅ ✅ — so the command ran **there** ✅ ✅, and not in
    // the checkout's root ✅ ✅, which declares no command at all ✅ ✅.
    const headless = await headlessRows('run-parity')
    const steps = headless.steps as readonly { cwd: string }[]

    expect(steps[0]?.cwd).toBe(path.join(fixture.root, 'packages', 'api'))
    // **And the run's own row names the checkout** ✅ ✅ — the history is
    // keyed by the checkout ✅ ✅ (the spec's Q4 ✅).
    expect((headless.run as { projectRoot: string }).projectRoot).toBe(fixture.root)
  })

  it('can fail — a different run id leaves different rows', async () => {
    // **Rule 9** ✅ ✅ — the comparison is not vacuous ✅ ✅: the same project,
    // the same two doors, **one run id changed** ✅ ✅, and the rows differ ✅
    // ✅ — because the run id is in the rows ✅ ✅.
    const panel = await panelRows('run-parity')
    const headless = await headlessRows('run-other')

    expect(rowsAsBytes(headless)).not.toBe(rowsAsBytes(panel))
  })

  it('refuses a ceiling nobody can read, and runs nothing', async () => {
    // **A ceiling nobody can read is refused** ✅ ✅ — not quietly replaced by
    // the default ✅ ✅, because the default is what the plan carries ✅ ✅ and
    // a person who asked for something else and got the default approved a
    // plan they did not read ✅ ✅ ✅.
    const { calls, spawn } = recordingSpawn()

    const outcome = await runHeadless({
      options: {
        mode: 'verify',
        cwd: fixture.root,
        scope: 'working-tree',
        approve: 'Ploy',
        covers: 'catastrophic' as never,
        runId: 'run-parity',
      },
      readFile: fileReader(fixture.root),
      listDirectory: directoryReader(fixture.root),
      git: gitRunner(),
      spawn,
    })

    expect(outcome.exitCode).toBe(HEADLESS_EXIT.refused)
    expect(calls).toHaveLength(0)
  })

  it('can fail — a different approval leaves different rows', async () => {
    // **The approval is in the rows** ✅ ✅ — and a run somebody else approved
    // is a different run ✅ ✅.
    const withPloy = rowsAsBytes(await headlessRows('run-parity', 'Ploy'))
    const withGrace = rowsAsBytes(await headlessRows('run-parity', 'Grace'))

    expect(withGrace).not.toBe(withPloy)
  })
})
