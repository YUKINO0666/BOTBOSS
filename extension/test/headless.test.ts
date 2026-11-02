import { describe, expect, it } from 'vitest'

import { runHeadless, HEADLESS_EXIT } from '../src/core/headless'
import { parseArgs } from '../src/headless'
import type { GitRunner } from '../src/core/git/diff-reader'
import type { FileReader } from '../src/core/project/detector'
import type { ProcessResult, SpawnRunner } from '../src/core/execution/executor'
import { memoryRunLog } from '../src/core/run-log'

/**
 * The headless entry (E1-T8).
 *
 * > The **core's headless entry** — the same core runs with no VS Code present
 *
 * **Two modes, and the second is the point.** `analyze` reads and proposes
 * and stops. `run` does the same and then runs — **only if a person said
 * yes**.
 *
 * ## Rule 9
 *
 * **The refusal must show that nothing ran.** The refusal cases assert that
 * the spawner was never called, not merely that the exit code was `3`.
 */

/** A git that shows no changes. */
const quietGit: GitRunner = async () => ({ code: 0, stdout: '', stderr: '' })

/** A project with one test command. */
const files: Record<string, string> = {
  '/workspace/project/package.json': JSON.stringify({
    name: 'sample',
    version: '1.0.0',
    scripts: { test: 'vitest run' },
  }),
}

/** A reader over those files. */
const readFile: FileReader = async (file) => files[file] ?? null

/** A spawner that records what it was asked to run. */
function recordingSpawn(result: Partial<ProcessResult> = {}) {
  const calls: { argv: readonly string[]; cwd: string }[] = []
  const spawn: SpawnRunner = async (input) => {
    calls.push({ argv: [...input.argv], cwd: input.cwd })
    return { code: 0, stdout: '1 passed', stderr: '', durationMs: 3, ...result }
  }
  return { calls, spawn }
}

describe('the arguments are read, and a wrong one is refused', () => {
  it('reads the mode', () => {
    const parsed = parseArgs(['analyze', '--cwd', '/workspace/project'])
    expect('error' in parsed).toBe(false)
    if ('error' in parsed) return
    expect(parsed.mode).toBe('analyze')
    expect(parsed.cwd).toBe('/workspace/project')
  })

  it('refuses a mode that is not one of the two', () => {
    const parsed = parseArgs(['destroy', '--cwd', '/workspace/project'])
    expect('error' in parsed).toBe(true)
  })

  it('refuses a flag it does not know', () => {
    const parsed = parseArgs(['analyze', '--sudo', 'yes'])
    expect('error' in parsed).toBe(true)
  })

  it('refuses a scope that is not one of the three', () => {
    const parsed = parseArgs(['analyze', '--scope', 'everything'])
    expect('error' in parsed).toBe(true)
  })

  it('refuses a risk that is not one of the three', () => {
    const parsed = parseArgs(['run', '--covers', 'catastrophic'])
    expect('error' in parsed).toBe(true)
  })

  it('refuses a range without two commits', () => {
    const parsed = parseArgs(['analyze', '--scope', 'range', '--from', 'a'])
    expect('error' in parsed).toBe(true)
  })
})

describe('the analyze mode only reads', () => {
  it('proposes and stops', async () => {
    const { calls, spawn } = recordingSpawn()
    const outcome = await runHeadless({
      options: { mode: 'analyze', cwd: '/workspace/project', scope: 'working-tree' },
      readFile,
      git: quietGit,
      spawn,
    })

    expect(outcome.exitCode).toBe(0)
    expect(outcome.lines.join('\n')).toContain('npm test')
    expect(outcome.lines.join('\n')).toContain('nothing ran')
    expect(calls).toHaveLength(0)
  })
})

describe('the run mode needs a name', () => {
  it('runs nothing without one, and says why', async () => {
    const { calls, spawn } = recordingSpawn()
    const { writer, entries } = memoryRunLog()
    const outcome = await runHeadless({
      options: { mode: 'run', cwd: '/workspace/project', scope: 'working-tree' },
      readFile,
      git: quietGit,
      spawn,
      log: writer,
    })

    expect(outcome.exitCode).toBe(HEADLESS_EXIT.refused)
    expect(outcome.lines.join('\n')).toContain('nothing runs without a yes')
    expect(calls).toHaveLength(0)

    const refusal = entries.find((entry) => entry.kind === 'refused')
    expect(refusal?.reason).toContain('nothing runs without a yes')
  })

  it('runs the command when a person says yes', async () => {
    const { calls, spawn } = recordingSpawn({ stdout: '1 passed' })
    const outcome = await runHeadless({
      options: {
        mode: 'run',
        cwd: '/workspace/project',
        scope: 'working-tree',
        approve: 'Ploy',
      },
      readFile,
      git: quietGit,
      spawn,
    })

    expect(outcome.exitCode).toBe(0)
    expect(calls[0]?.argv).toEqual(['npm', 'test'])
    expect(outcome.lines.join('\n')).toContain('approved by Ploy')
    expect(outcome.lines.join('\n')).toContain('1 passed')
  })

  it('refuses an approval that does not cover the risk', async () => {
    const { calls, spawn } = recordingSpawn()
    const outcome = await runHeadless({
      options: {
        mode: 'run',
        cwd: '/workspace/project',
        scope: 'working-tree',
        approve: 'Ploy',
        covers: 'read',
      },
      readFile,
      git: quietGit,
      spawn,
    })

    expect(outcome.exitCode).toBe(HEADLESS_EXIT.refused)
    expect(calls).toHaveLength(0)
    expect(outcome.lines.join('\n')).toContain('refused')
  })

  it('passes a failing command\'s exit code through', async () => {
    const { spawn } = recordingSpawn({ code: 1, stdout: '1 failed' })
    const outcome = await runHeadless({
      options: {
        mode: 'run',
        cwd: '/workspace/project',
        scope: 'working-tree',
        approve: 'Ploy',
      },
      readFile,
      git: quietGit,
      spawn,
    })
    expect(outcome.exitCode).toBe(1)
  })

  it('refuses a proposal it never made', async () => {
    const { calls, spawn } = recordingSpawn()
    const outcome = await runHeadless({
      options: {
        mode: 'run',
        cwd: '/workspace/project',
        scope: 'working-tree',
        approve: 'Ploy',
        proposalId: 'proposal-999',
      },
      readFile,
      git: quietGit,
      spawn,
    })
    expect(outcome.exitCode).toBe(HEADLESS_EXIT.refused)
    expect(calls).toHaveLength(0)
  })
})
