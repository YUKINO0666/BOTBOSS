import { describe, expect, it } from 'vitest'

import {
  executeApproved,
  runGit,
  MAX_OUTPUT_CHARS,
  type ProcessResult,
  type SpawnRunner,
} from '../src/core/execution/executor'
import { digestOf, type Approval, type Proposal } from '../src/core/planning/gate'

/**
 * The executor (E1-T6).
 *
 * > the **executor** — runs only what the gate approved
 *
 * **The gate is asked twice.** The caller is expected to have asked it
 * already, and the executor asks it again before it spawns — because the
 * executor is the thing that actually touches the machine.
 *
 * ## Rule 9
 *
 * **The refusal cases must show that nothing ran.** A test that only checked
 * the returned code would pass even if the spawn had happened first, so every
 * refusal here also asserts that **the spawner was never called**.
 */

/** A spawner that records what it was asked to run. */
function recordingSpawn(result: Partial<ProcessResult> = {}) {
  const calls: { argv: readonly string[]; cwd: string }[] = []
  const spawn: SpawnRunner = async (input) => {
    calls.push({ argv: [...input.argv], cwd: input.cwd })
    return {
      code: 0,
      stdout: '',
      stderr: '',
      durationMs: 1,
      ...result,
    }
  }
  return { calls, spawn }
}

/** A proposal. */
function aProposal(): Proposal {
  return {
    id: 'proposal-1',
    command: { argv: ['npm', 'test'], cwd: '/workspace/project' },
    risk: 'write',
    reason: 'the project declared it in package.json#scripts.test',
    label: 'npm test',
  }
}

/** An approval of that proposal. */
function anApproval(): Approval {
  return {
    digest: digestOf({ argv: ['npm', 'test'], cwd: '/workspace/project' }),
    name: 'Ploy',
    covers: 'write',
  }
}

describe('only read-only git may be run', () => {
  it('refuses a git subcommand that writes', async () => {
    const { calls, spawn } = recordingSpawn()
    const outcome = await runGit({ args: ['push', 'origin', 'main'], cwd: '/workspace/project', spawn })
    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('GIT_NOT_READ_ONLY')
    expect(calls).toHaveLength(0)
  })

  it('refuses a git subcommand that talks to a remote', async () => {
    const { calls, spawn } = recordingSpawn()
    const outcome = await runGit({ args: ['fetch'], cwd: '/workspace/project', spawn })
    expect(outcome.status).toBe('refused')
    expect(calls).toHaveLength(0)
  })

  it('runs a read-only git subcommand', async () => {
    const { calls, spawn } = recordingSpawn({ stdout: 'the diff' })
    const outcome = await runGit({ args: ['diff', '--name-status'], cwd: '/workspace/project', spawn })
    expect(outcome.status).toBe('ran')
    // The program is git; the seam's arguments are git's own.
    expect(calls[0]?.argv).toEqual(['git', 'diff', '--name-status'])
    if (outcome.status !== 'ran') return
    expect(outcome.result.stdout).toBe('the diff')
  })
})

describe('nothing runs without an approval that holds', () => {
  it('refuses when there is no approval', async () => {
    const { calls, spawn } = recordingSpawn()
    const outcome = await executeApproved({ proposal: aProposal(), approval: undefined, spawn })
    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('NOT_APPROVED')
    expect(calls).toHaveLength(0)
  })

  it('refuses an approval of another command', async () => {
    const { calls, spawn } = recordingSpawn()
    const other: Approval = { digest: digestOf({ argv: ['npm', 'run', 'lint'], cwd: '/workspace/project' }), name: 'Ploy', covers: 'write' }
    const outcome = await executeApproved({ proposal: aProposal(), approval: other, spawn })
    expect(outcome.status).toBe('refused')
    expect(calls).toHaveLength(0)
  })

  it('refuses an approval that does not cover the risk', async () => {
    const { calls, spawn } = recordingSpawn()
    const narrow: Approval = { ...anApproval(), covers: 'read' }
    const outcome = await executeApproved({ proposal: aProposal(), approval: narrow, spawn })
    expect(outcome.status).toBe('refused')
    expect(calls).toHaveLength(0)
  })

  it('runs the command the approval was given for', async () => {
    const { calls, spawn } = recordingSpawn({ stdout: '2 passed', code: 0 })
    const outcome = await executeApproved({ proposal: aProposal(), approval: anApproval(), spawn })
    expect(outcome.status).toBe('ran')
    expect(calls).toHaveLength(1)
    expect(calls[0]?.argv).toEqual(['npm', 'test'])
    expect(calls[0]?.cwd).toBe('/workspace/project')
    if (outcome.status !== 'ran') return
    expect(outcome.result.stdout).toBe('2 passed')
  })

  it('passes a failing command\'s exit code through, rather than hiding it', async () => {
    const { spawn } = recordingSpawn({ code: 1, stdout: '1 failed' })
    const outcome = await executeApproved({ proposal: aProposal(), approval: anApproval(), spawn })
    expect(outcome.status).toBe('ran')
    if (outcome.status !== 'ran') return
    expect(outcome.result.code).toBe(1)
  })
})

describe('the output is bounded, and says so', () => {
  it('keeps the whole of a small output', async () => {
    const { spawn } = recordingSpawn({ stdout: 'small' })
    const outcome = await executeApproved({ proposal: aProposal(), approval: anApproval(), spawn })
    if (outcome.status !== 'ran') throw new Error('it did not run')
    expect(outcome.result.stdout).toBe('small')
  })

  it('cuts a huge output and says that it cut it', async () => {
    const huge = 'x'.repeat(MAX_OUTPUT_CHARS + 500)
    const { spawn } = recordingSpawn({ stdout: huge })
    const outcome = await executeApproved({ proposal: aProposal(), approval: anApproval(), spawn })
    if (outcome.status !== 'ran') throw new Error('it did not run')
    expect(outcome.result.stdout.length).toBeLessThan(huge.length)
    expect(outcome.result.stdout).toContain('the output was cut here')
  })
})
