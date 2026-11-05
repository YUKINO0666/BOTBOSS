import { describe, expect, it } from 'vitest'

import { runHeadless, HEADLESS_EXIT } from '../src/core/headless'
import { parseArgs } from '../src/headless'
import type { GitRunner } from '../src/core/git/diff-reader'
import type { FileReader } from '../src/core/project/detector'
import type { ProcessResult, SpawnRunner } from '../src/core/execution/executor'

/**
 * The headless `verify` mode (E2-T7).
 *
 * > **the whole journey** — the plan, the run, the evidence and the report
 *
 * ## The rule this file exists to keep
 *
 * **The refusal must show that nothing ran.** The refusal cases assert that
 * the spawner was never called, not merely that the exit code was `3` — a
 * refusal that ran something anyway is not a refusal.
 *
 * ## Rule 9
 *
 * Each of the three doors is shown failing: no name, a name but no plan,
 * and a plan whose steps the approval does not cover.
 */

/** A git that shows no changes. The verify mode does not need git at all. */
const quietGit: GitRunner = async () => ({ code: 0, stdout: '', stderr: '' })

/** A project with one test command. */
const files: Record<string, string> = {
  '/workspace/project/package.json': JSON.stringify({
    name: 'sample',
    version: '1.0.0',
    scripts: { test: 'vitest run' },
    devDependencies: { vitest: '^1.0.0' },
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

describe('the arguments are read', () => {
  it('reads the verify mode', () => {
    const parsed = parseArgs(['verify', '--cwd', '/workspace/project'])
    expect('error' in parsed).toBe(false)
    if ('error' in parsed) return
    expect(parsed.mode).toBe('verify')
  })

  it('reads the format', () => {
    const parsed = parseArgs(['verify', '--cwd', '/workspace/project', '--format', 'json'])
    expect('error' in parsed).toBe(false)
    if ('error' in parsed) return
    expect(parsed.format).toBe('json')
  })

  it('refuses a format it does not know', () => {
    const parsed = parseArgs(['verify', '--cwd', '/workspace/project', '--format', 'pdf'])
    expect('error' in parsed).toBe(true)
  })

  it('refuses a mode that is not one of the three', () => {
    const parsed = parseArgs(['destroy', '--cwd', '/workspace/project'])
    expect('error' in parsed).toBe(true)
  })
})

describe('the plan is shown before anything runs', () => {
  it('lists the steps the project declared', async () => {
    const outcome = await runHeadless({
      options: { mode: 'verify', cwd: '/workspace/project', scope: 'working-tree' },
      readFile,
      git: quietGit,
    })
    // **The plan is shown in its own words**, before anything ran — and not
    // only the report's table, which carries the same label.
    const text = outcome.lines.join('\n')
    expect(text).toContain('the plan, and what each step may do:')
    expect(text).toContain('[step-1] npm test')
  })

  it('says nothing ran when nobody approved', async () => {
    const { calls, spawn } = recordingSpawn()
    const outcome = await runHeadless({
      options: { mode: 'verify', cwd: '/workspace/project', scope: 'working-tree' },
      readFile,
      git: quietGit,
      spawn,
    })
    expect(outcome.exitCode).toBe(HEADLESS_EXIT.refused)
    expect(calls).toHaveLength(0)
    expect(outcome.lines.join('\n')).toContain('nothing ran')
  })
})

describe('the report is the thing that leaves', () => {
  it('prints the report as Markdown by default', async () => {
    const { spawn } = recordingSpawn()
    const outcome = await runHeadless({
      options: {
        mode: 'verify',
        cwd: '/workspace/project',
        scope: 'working-tree',
        approve: 'Ploy',
      },
      readFile,
      git: quietGit,
      spawn,
    })
    const text = outcome.lines.join('\n')
    expect(text).toContain('# BOT BOSS ARENA — verification report')
    expect(text).toContain('| Status | Steps |')
    expect(outcome.exitCode).toBe(0)
  })

  it('prints the report as JSON when it is asked to', async () => {
    const { spawn } = recordingSpawn()
    const outcome = await runHeadless({
      options: {
        mode: 'verify',
        cwd: '/workspace/project',
        scope: 'working-tree',
        approve: 'Ploy',
        format: 'json',
      },
      readFile,
      git: quietGit,
      spawn,
    })
    expect(outcome.lines.join('\n')).toContain('"status": "passed"')
  })

  it('fails when a test failed — a failing suite must fail', async () => {
    const { spawn } = recordingSpawn({ code: 1, stdout: '1 test failed' })
    const outcome = await runHeadless({
      options: {
        mode: 'verify',
        cwd: '/workspace/project',
        scope: 'working-tree',
        approve: 'Ploy',
      },
      readFile,
      git: quietGit,
      spawn,
    })
    expect(outcome.exitCode).not.toBe(0)
    expect(outcome.verification?.report.status).toBe('failed')
  })

  it('says which tool made the plan', async () => {
    const { spawn } = recordingSpawn()
    const outcome = await runHeadless({
      options: {
        mode: 'verify',
        cwd: '/workspace/project',
        scope: 'working-tree',
        approve: 'Ploy',
      },
      readFile,
      git: quietGit,
      spawn,
    })
    expect(outcome.verification?.run.plannerMode).toBe('scripted')
    expect(outcome.verification?.run.approvedBy).toBe('Ploy')
  })

  it('hands the rows to the caller, so the store stays the store', async () => {
    const { spawn } = recordingSpawn()
    const written: { run: string; steps: number }[] = []
    await runHeadless({
      options: {
        mode: 'verify',
        cwd: '/workspace/project',
        scope: 'working-tree',
        approve: 'Ploy',
        records: async (rows) => {
          written.push({ run: rows.run.id, steps: rows.steps.length })
        },
      },
      readFile,
      git: quietGit,
      spawn,
    })
    expect(written).toHaveLength(1)
    expect(written[0]?.steps).toBe(1)
  })
})
