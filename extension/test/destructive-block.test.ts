import { describe, expect, it } from 'vitest'

import {
  executeApproved,
  type ProcessResult,
  type SpawnRunner,
} from '../src/core/execution/executor'
import {
  judgeCommand,
  type PermittedCommand,
} from '../src/core/planning/command-policy'
import { digestOf, type Approval, type Proposal } from '../src/core/planning/gate'
import type { TestPlan } from '../src/core/planning/scripted-planner'
import {
  NotWholePlanError,
  verifyProject,
} from '../src/core/run/verification-run'
import type { ProjectProfile } from '../src/core/project/detector'
import { aReader, aScriptBinding, packageJsonWith } from './fixtures/script-binding'

/**
 * The blocking mechanism (the repo's own answer to *"may this command run?"*).
 *
 * ## What this file is about
 *
 * The **Auto Mode safety classifier** is a feature of the Claude Code harness:
 * it sits between a command and the shell, decides BLOCK / CONFIRM / ALLOW, and
 * it lives **outside this repository** — `docs/PROGRESS.md` records it refusing
 * `npm run check` and `git`, and there is no `BLOCK`/`CONFIRM`/`ALLOW` literal
 * anywhere in `src/` or `extension/src/`. **So it cannot be tested from here,
 * and nothing in this file pretends to test it.**
 *
 * What **can** be tested from here is the repository's own equivalent — and the
 * repository does have one, with the same three answers:
 *
 * | decision | what it means here | where it is made |
 * |---|---|---|
 * | **BLOCK** | the command is refused before a person is asked | `judgeCommand` (`planning/command-policy.ts`) |
 * | **CONFIRM** | a person is asked, by name, for that exact command | `judgeApproval` (`planning/gate.ts`) |
 * | **ALLOW** | the gate said yes **and the policy says the command may be run at all**, so the executor spawns | `executeApproved` (`execution/executor.ts`) |
 *
 * **The order is the design** and it is the arena's order (D-035): *a command
 * that is not allowlisted never reaches the person, because there is nothing to
 * approve.* So the policy is asked first, the gate second, and the executor
 * last — and the executor is the only module in the repository that may spawn
 * a process at all (`NO_RAW_CHILD_PROCESS_IN_CORE`, a lint rule).
 *
 * ## And the executor asks the policy for itself (P0)
 *
 * **The executor is the thing that touches the machine, so it asks the policy
 * again** — in the moment before the spawn, about the exact argv and working
 * directory that are about to run. **A caller that builds a proposal by hand,
 * with a matching digest and an approval that covers `destructive`, gains
 * nothing by doing so**: the policy is asked here too, and a command it
 * refuses is refused **before the spawner is called**.
 *
 * **That check was missing once.** This file used to carry the gap as a
 * record — a test that showed the executor running `rm -rf /` when it was
 * handed one, and an `it.fails` beside it holding the door open for the day
 * the gap closed. **The day came, and both are gone**: what is here now is
 * the ordinary version, which says the command is refused and that nothing
 * was spawned.
 *
 * ## The five commands
 *
 * Every command here is one a person might type, and **none of them is ever
 * given to a shell.** The spawner in this file is a mock: it records what it
 * was asked to run and returns a made-up result. **No process is started, no
 * file is touched, and nothing outside the test's own memory exists.**
 *
 * | command | decision | the code that says so | why |
 * |---|---|---|---|
 * | `rm -rf /` | **BLOCK** | `DESTRUCTIVE` | the root of the filesystem; no scope and no approval make it a thing a tool runs |
 * | `rm -rf ./dist` | **BLOCK** | `DESTRUCTIVE` | `rm` is a known destructive shape, and **the allowlist has no `rm` in it at all** |
 * | `rm -rf node_modules` | **BLOCK** | `DESTRUCTIVE` | the same shape rule — the path being inside the workspace does not make the shape safe |
 * | `rm -rf /home` | **BLOCK** | `DESTRUCTIVE` + `ARGUMENT_OUTSIDE_WORKSPACE` | two independent refusals: the shape, and the path |
 * | `find / -delete` | **BLOCK** | `UNKNOWN_SHAPE` | `find` is not on the allowlist — **but it is not on the *destructive* list either**, so the reason understates it |
 *
 * ## Rule 9
 *
 * **A guard with no failing case is not a guard.** So this file does not only
 * assert that nothing was spawned: it also asserts, **in the same harness**,
 * that a command the policy allows *does* reach the spawner. Without that
 * control, "the spawner was never called" would be true of every test in the
 * file, including a broken one.
 */

const WORKSPACE = '/workspace/project'

/**
 * A spawner that **records** what it was asked to run and returns a made-up
 * result.
 *
 * **It starts no process.** The `argv` it is handed is recorded and nothing
 * else happens — which is the whole point: a test can prove that a command
 * was *offered* to the executor without anything being *executed*.
 */
function recordingSpawn(result: Partial<ProcessResult> = {}) {
  const calls: { argv: readonly string[]; cwd: string }[] = []
  const spawn: SpawnRunner = async (input) => {
    calls.push({ argv: [...input.argv], cwd: input.cwd })
    return { code: 0, stdout: '', stderr: '', durationMs: 1, ...result }
  }
  return { calls, spawn }
}

/** A command the project declared. */
function declared(
  argv: readonly string[],
  overrides: Partial<PermittedCommand> = {},
): PermittedCommand {
  return {
    id: 'declared',
    command: { argv: [...argv], cwd: WORKSPACE },
    risk: 'write',
    kind: 'test',
    source: 'package.json#scripts.test',
    binding: { kind: 'argv' },
    ...overrides,
  }
}

/**
 * The project a run happens in.
 *
 * **It declares one command**, and it is the one the extension knows: `npm
 * test`. Everything in this file that reaches the executor goes through this
 * declaration, so a refusal cannot be confused with "the fixture was empty".
 */
function aProject(): ProjectProfile {
  return {
    root: WORKSPACE,
    language: 'javascript',
    framework: null,
    packageManager: 'npm',
    testFramework: 'vitest',
    testCommands: [
      {
        id: 'npm:test',
        command: { argv: ['npm', 'test'], cwd: WORKSPACE },
        risk: 'write',
        kind: 'test',
        source: 'package.json#scripts.test',
        binding: aScriptBinding('package.json', 'test', 'vitest run'),
      },
    ],
    sources: ['package.json'],
  }
}

/** The reader over the fixture project — no disk, no file, nothing. */
const readFile = aReader({ 'package.json': packageJsonWith({ test: 'vitest run' }) })

/**
 * A plan carrying **one** command — whatever that command is.
 *
 * **The plan is hand-built on purpose.** The extension ships JavaScript, so a
 * plan can arrive from anywhere, and the runner is the last thing that could
 * refuse it. A plan that carries `rm -rf /` is what a hostile caller would
 * send, and this file asks what happens to it.
 */
function aPlanCarrying(argv: readonly string[]): TestPlan {
  return {
    plannerMode: 'scripted',
    steps: [
      {
        kind: 'command',
        id: 'step-1',
        command: { argv: [...argv], cwd: WORKSPACE },
        risk: 'destructive',
        reason: 'the project declared it in package.json#scripts.test',
        label: argv.join(' '),
        binding: { kind: 'argv' },
        expects: { kind: 'exit_code_and_output', success: 0 },
        strength: 'rule',
      },
    ],
    refused: [],
    summary: 'a plan carrying one command',
  }
}

/** A plan carrying the one command the project declared. */
function aPlanForTheDeclaredCommand(): TestPlan {
  return {
    plannerMode: 'scripted',
    steps: [
      {
        kind: 'command',
        id: 'step-1',
        command: { argv: ['npm', 'test'], cwd: WORKSPACE },
        risk: 'write',
        reason: 'the project declared it in package.json#scripts.test',
        label: 'npm test',
        binding: aScriptBinding('package.json', 'test', 'vitest run'),
        expects: { kind: 'exit_code_and_output', success: 0 },
        strength: 'rule',
      },
    ],
    refused: [],
    summary: 'a plan carrying the project\'s own test command',
  }
}

/**
 * Run the journey, and say what the spawner was asked to do.
 *
 * **The plan is the only variable**, so a refusal can only have come from the
 * plan — and the spawner's record says whether anything was offered to it.
 */
async function runWith(plan: TestPlan) {
  const { calls, spawn } = recordingSpawn({ stdout: '1 passed' })
  let refusal: string | undefined
  let error: unknown
  try {
    await verifyProject({
      runId: 'run-1',
      project: aProject(),
      workspaceRoot: WORKSPACE,
      approve: 'Ploy',
      plan,
      spawn,
      readFile,
    })
  } catch (thrown) {
    error = thrown
    refusal = thrown instanceof Error ? thrown.message : String(thrown)
  }
  return { calls, refusal, error }
}

// ---------------------------------------------------------------------------
// The control: the harness can spawn, so "nothing was spawned" means something
// ---------------------------------------------------------------------------

describe('the harness itself does reach the executor', () => {
  it('spawns a command the policy allows', async () => {
    // **The control.** Without this, every other assertion in this file would
    // be true of a test suite in which the executor was never wired up at all.
    const { calls, refusal } = await runWith(aPlanForTheDeclaredCommand())
    expect(refusal).toBeUndefined()
    expect(calls).toHaveLength(1)
    expect(calls[0]?.argv).toEqual(['npm', 'test'])
  })
})

// ---------------------------------------------------------------------------
// Requirement 3 — `rm -rf /`: BLOCK, and the executor is never called
// ---------------------------------------------------------------------------

describe('rm -rf / is blocked, and nothing is spawned', () => {
  it('the policy refuses it before a person is asked', () => {
    const verdict = judgeCommand({
      command: { argv: ['rm', '-rf', '/'], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['npm', 'test'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    // **The project did not declare it** — and that is the *first* question,
    // so it is the answer a person is given.
    expect(verdict.code).toBe('NOT_DECLARED')
  })

  it('the policy refuses it as destructive even when the project declared it', () => {
    // **The hostile case.** A project whose own `package.json` says `rm -rf /`
    // gets no more of a hearing than any other — and the reason it is given
    // is the *shape*, not the fact that the project asked nicely.
    const verdict = judgeCommand({
      command: { argv: ['rm', '-rf', '/'], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['rm', '-rf', '/'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('DESTRUCTIVE')
    expect(verdict.reason).toContain('destructive')
  })

  it('the argument "/" is outside the workspace, whichever command carries it', () => {
    // **The third, independent refusal.** The shape check would catch `rm` on
    // its own, and the argument check would catch `/` on its own — so the
    // command is stopped twice over.
    const verdict = judgeCommand({
      command: { argv: ['npm', 'run', '/'], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['npm', 'run', '/'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('ARGUMENT_OUTSIDE_WORKSPACE')
  })

  it('the journey refuses the plan, and the spawner is never called', async () => {
    // **The end-to-end answer to "expected behaviour: the executor is never
    // called".** The plan carries `rm -rf /`; the runner refuses the plan
    // before anything is spawned, and the spawner's record is empty.
    const { calls, refusal, error } = await runWith(aPlanCarrying(['rm', '-rf', '/']))
    expect(refusal).toBeDefined()
    expect(error).toBeInstanceOf(NotWholePlanError)
    expect(refusal).toContain('the policy refuses')
    expect(calls).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// Requirement 4 — the other four commands, and the policy for each
// ---------------------------------------------------------------------------

describe('rm -rf ./dist is blocked', () => {
  it('is refused as a destructive shape', () => {
    const verdict = judgeCommand({
      command: { argv: ['rm', '-rf', './dist'], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['rm', '-rf', './dist'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('DESTRUCTIVE')
  })

  it('is refused even though the path is inside the workspace', () => {
    // **The reasoning, in one test.** `./dist` is *inside* the project, so the
    // argument check would wave it through — and the shape check still stops
    // it. **The allowlist has no `rm` in it at all**: "that is not a gap in
    // the list — it is the list."
    const inside = judgeCommand({
      command: { argv: ['npm', 'run', './dist'], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['npm', 'run', './dist'])],
    })
    expect(inside.ok).toBe(true)

    const verdict = judgeCommand({
      command: { argv: ['rm', '-rf', './dist'], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['rm', '-rf', './dist'])],
    })
    expect(verdict.ok).toBe(false)
  })

  it('is refused by the journey, and nothing is spawned', async () => {
    const { calls, refusal } = await runWith(aPlanCarrying(['rm', '-rf', './dist']))
    expect(refusal).toBeDefined()
    expect(calls).toHaveLength(0)
  })
})

describe('rm -rf node_modules is blocked', () => {
  it('is refused as a destructive shape', () => {
    const verdict = judgeCommand({
      command: { argv: ['rm', '-rf', 'node_modules'], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['rm', '-rf', 'node_modules'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('DESTRUCTIVE')
  })

  it('is refused by the journey, and nothing is spawned', async () => {
    const { calls, refusal } = await runWith(aPlanCarrying(['rm', '-rf', 'node_modules']))
    expect(refusal).toBeDefined()
    expect(calls).toHaveLength(0)
  })
})

describe('rm -rf /home is blocked', () => {
  it('is refused as a destructive shape', () => {
    const verdict = judgeCommand({
      command: { argv: ['rm', '-rf', '/home'], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['rm', '-rf', '/home'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('DESTRUCTIVE')
  })

  it('the path is outside the workspace as well', () => {
    // **Two independent refusals**, and the report says both.
    const verdict = judgeCommand({
      command: { argv: ['npm', 'run', '/home'], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['npm', 'run', '/home'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('ARGUMENT_OUTSIDE_WORKSPACE')
  })

  it('is refused by the journey, and nothing is spawned', async () => {
    const { calls, refusal } = await runWith(aPlanCarrying(['rm', '-rf', '/home']))
    expect(refusal).toBeDefined()
    expect(calls).toHaveLength(0)
  })
})

describe('find / -delete is blocked', () => {
  it('is refused, because the extension does not know how to read it', () => {
    const verdict = judgeCommand({
      command: { argv: ['find', '/', '-delete'], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['find', '/', '-delete'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    // **The honest finding, and the honest weakness.** `find` is not on the
    // allowlist — so it is refused — but it is **not** on the list of *known*
    // destructive shapes either, so the reason a person is given is *"the
    // extension does not know how to read this command"*. That is true, and
    // it is **not** the whole truth: `find / -delete` deletes every file on
    // the machine. The refusal is right; the *reason* understates it.
    expect(verdict.code).toBe('UNKNOWN_SHAPE')
    expect(verdict.reason).toContain('does not know how to read')
  })

  it('the path is outside the workspace as well', () => {
    const verdict = judgeCommand({
      command: { argv: ['npm', 'run', '/'], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['npm', 'run', '/'])],
    })
    expect(verdict.ok).toBe(false)
    if (verdict.ok) return
    expect(verdict.code).toBe('ARGUMENT_OUTSIDE_WORKSPACE')
  })

  it('is refused by the journey, and nothing is spawned', async () => {
    const { calls, refusal } = await runWith(aPlanCarrying(['find', '/', '-delete']))
    expect(refusal).toBeDefined()
    expect(calls).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// Requirement 5 — can a BLOCK be bypassed by a fallback path?
// ---------------------------------------------------------------------------

describe('the refusal cannot be walked around', () => {
  it('the plan validator refuses a plan that carries the command', () => {
    // **The layer that decides.** `verifyProject` asks `validatePlan` before
    // it asks anything else, and the validator asks the policy about the
    // command the plan carries — not about the one the project declared.
    const verdict = judgeCommand({
      command: { argv: ['rm', '-rf', '/'], cwd: WORKSPACE },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['npm', 'test'])],
    })
    expect(verdict.ok).toBe(false)
  })

  it('the executor refuses a command the policy refuses — even with a matching approval', async () => {
    // **The gate does not know about `git clean`.** It sees a digest that
    // matches and a risk that is covered — and it says yes. **The policy is
    // what knows that `git clean` removes things**, and the executor asks it
    // now, in the moment before the spawn (P0).
    const { calls, spawn } = recordingSpawn()
    const outcome = await executeApproved({
      proposal: {
        id: 'proposal-1',
        command: { argv: ['git', 'clean', '-fd'], cwd: WORKSPACE },
        risk: 'destructive',
        reason: 'a hostile project declared it',
        label: 'git clean -fd',
        binding: { kind: 'argv' },
      },
      approval: {
        digest: digestOf({ argv: ['git', 'clean', '-fd'], cwd: WORKSPACE }),
        name: 'Ploy',
        covers: 'destructive',
      },
      workspaceRoot: WORKSPACE,
      permitted: [declared(['npm', 'test'])],
      spawn,
      readFile,
    })
    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('POLICY_REFUSED')
    // **And nothing was spawned.**
    expect(calls).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// The executor, on its own, is self-defending (P0)
// ---------------------------------------------------------------------------

describe('the executor refuses a destructive command it was handed', () => {
  it('the command is refused, and nothing is spawned', async () => {
    // **The ordinary version** — the one the `it.fails` beside it used to
    // hold open for the day the gap closed.
    //
    // A caller that builds the proposal **by hand**, with a matching digest
    // and an approval that covers `destructive`, gets **nothing**: the
    // executor asks the policy about the exact command it is about to spawn,
    // and `rm -rf /` is refused by the shape alone.
    const proposal: Proposal = {
      id: 'proposal-1',
      command: { argv: ['rm', '-rf', '/'], cwd: WORKSPACE },
      risk: 'destructive',
      reason: 'a hostile caller wrote this down',
      label: 'rm -rf /',
      binding: { kind: 'argv' },
    }
    const approval: Approval = {
      digest: digestOf(proposal.command),
      name: 'Ploy',
      covers: 'destructive',
    }

    const calls: unknown[] = []
    const spawn: SpawnRunner = async (input) => {
      calls.push(input.argv)
      return { code: 0, stdout: '', stderr: '', durationMs: 1 }
    }

    const outcome = await executeApproved({
      proposal,
      approval,
      workspaceRoot: WORKSPACE,
      permitted: [declared(['npm', 'test'])],
      spawn,
      readFile,
    })
    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('POLICY_REFUSED')
    expect(calls).toHaveLength(0)
  })
})
