import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { AnalysisSession } from '../src/core/analyze'
import { gitRunner } from '../src/core/git/git-runner'
import { fileReader } from '../src/core/project/file-reader'
import { memoryRunLog } from '../src/core/run-log'
import { makeRepository, type Fixture } from './fixtures/make-repository'

/**
 * E1's exit criterion, proved against a real repository.
 *
 * > against a **real repository with a real test suite**, the extension
 * > proposes a command; a person approves it **by name**; the command runs and
 * > its output is captured. An unapproved command does not run, and the
 * > refusal is recorded with its reason.
 *
 * **Nothing here is faked.** The repository is a git repository with a commit
 * in it; the test suite is Node's own runner, which really runs and really
 * fails; the command is the project's own `npm test`, spawned for real.
 *
 * **The last case is the one that matters.** An unapproved command must not
 * run — and "must not run" is proved by the *spawner never being called*,
 * not by a message that says so.
 */
describe('E1\'s exit criterion, against a real repository', () => {
  let fixture: Fixture

  beforeAll(async () => {
    fixture = await makeRepository()
  })

  afterAll(async () => {
    await fixture.cleanup()
  })

  it('reads the change the repository really has', async () => {
    const session = new AnalysisSession()
    const analysis = await session.analyze({
      cwd: fixture.root,
      readFile: fileReader(fixture.root),
      git: gitRunner(),
    })

    expect(analysis.diff.files.map((file) => file.path)).toContain('src/thing.js')
    expect(analysis.diff.files[0]?.kind).toBe('modified')
    expect(analysis.diff.additions).toBeGreaterThan(0)
  })

  it('proposes the project\'s own test command', async () => {
    const session = new AnalysisSession()
    const analysis = await session.analyze({
      cwd: fixture.root,
      readFile: fileReader(fixture.root),
      git: gitRunner(),
    })

    const labels = analysis.proposals.map((proposal) => proposal.label)
    expect(labels).toContain('npm test')
    const proposal = analysis.proposals.find((entry) => entry.label === 'npm test')
    expect(proposal?.risk).toBe('write')
    expect(proposal?.reason).toContain('package.json#scripts.test')
  })

  it('runs the command once a person approves it by name, and captures the output', async () => {
    const session = new AnalysisSession()
    const analysis = await session.analyze({
      cwd: fixture.root,
      readFile: fileReader(fixture.root),
      git: gitRunner(),
    })
    const proposal = analysis.proposals.find((entry) => entry.label === 'npm test')
    if (proposal === undefined) throw new Error('the project\'s test command was not proposed')

    const approval = await session.approve({
      proposalId: proposal.id,
      name: 'Ploy',
      covers: 'write',
    })
    expect(approval.ok).toBe(true)
    if (!approval.ok) return

    const run = await session.run({ proposalId: proposal.id, approval: approval.approval })
    expect(run.ok).toBe(true)
    if (!run.ok) return

    expect(run.exitCode).toBe(0)
    expect(run.stdout).toContain('# pass 1')
    expect(run.stdout).toContain('adds two numbers')
    expect(run.durationMs).toBeGreaterThan(0)
  })

  it('runs nothing when nobody approves, and records the refusal with its reason', async () => {
    const { writer, entries } = memoryRunLog()
    const session = new AnalysisSession({ log: writer })
    const analysis = await session.analyze({
      cwd: fixture.root,
      readFile: fileReader(fixture.root),
      git: gitRunner(),
    })
    const proposal = analysis.proposals.find((entry) => entry.label === 'npm test')
    if (proposal === undefined) throw new Error('the project\'s test command was not proposed')

    // The spawner would throw if it were called — so a refusal that ran the
    // command anyway could not pass this test.
    const spawn = async (): Promise<never> => {
      throw new Error('the command ran without an approval')
    }

    const run = await session.run({ proposalId: proposal.id, approval: undefined, spawn })
    expect(run.ok).toBe(false)

    const refusal = entries.find((entry) => entry.kind === 'refused')
    expect(refusal).toBeDefined()
    expect(refusal?.reason).toContain('nobody approved')
    expect(entries.some((entry) => entry.kind === 'ran')).toBe(false)
  })

  it('writes the refusal down, with its reason, in the run log', async () => {
    const { writer, entries } = memoryRunLog()
    const session = new AnalysisSession({ log: writer })
    await session.analyze({
      cwd: fixture.root,
      readFile: fileReader(fixture.root),
      git: gitRunner(),
    })
    await session.refuse({ label: 'npm test', reason: 'nobody approved a command' })

    const refusal = entries.find((entry) => entry.kind === 'refused')
    expect(refusal?.reason).toBe('nobody approved a command')
    expect(refusal?.label).toBe('npm test')
  })

  it('shows the project\'s own package.json as the source of the command', async () => {
    const packageJson = JSON.parse(
      await readFile(path.join(fixture.root, 'package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> }
    expect(packageJson.scripts?.test).toBe('node --test')
  })

  /**
   * **The log holds the decision, not the output.**
   *
   * The command really ran, and its output really was captured — and the log
   * must not carry it. A log that copied a test suite's output would be a log
   * that could carry a secret.
   */
  it('writes down the decision, and not the command\'s output', async () => {
    const { writer, entries } = memoryRunLog()
    const session = new AnalysisSession({ log: writer })
    const analysis = await session.analyze({
      cwd: fixture.root,
      readFile: fileReader(fixture.root),
      git: gitRunner(),
    })
    const proposal = analysis.proposals.find((entry) => entry.label === 'npm test')
    if (proposal === undefined) throw new Error('the project\'s test command was not proposed')

    const approval = await session.approve({
      proposalId: proposal.id,
      name: 'Ploy',
      covers: 'write',
    })
    expect(approval.ok).toBe(true)
    if (!approval.ok) return

    const run = await session.run({ proposalId: proposal.id, approval: approval.approval })
    expect(run.ok).toBe(true)

    // The run happened…
    expect(entries.some((entry) => entry.kind === 'ran')).toBe(true)
    // …and what it printed is not in the log.
    expect(JSON.stringify(entries)).not.toContain('# pass 1')
  })
})
