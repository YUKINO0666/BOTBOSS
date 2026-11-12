import { describe, expect, it } from 'vitest'

import {
  executeApproved,
  type FileRead,
  type ProcessResult,
  type SpawnRunner,
} from '../src/core/execution/executor'
import { digestOf, type Approval, type Proposal } from '../src/core/planning/gate'
import { type PermittedCommand } from '../src/core/planning/command-policy'
import { aReader, aScriptBinding, packageJsonWith } from './fixtures/script-binding'

/**
 * The executor's **first gate** — the approval measured against the
 * **proposal's own claim**.
 *
 * ## Why this file exists
 *
 * The executor asks the gate **twice**, and the two questions are not the
 * same:
 *
 * 1. the **first** gate asks *"is this approval an approval of the thing the
 *    person was shown?"* — and it measures the approval against the
 *    **proposal's claim** about the risk;
 * 2. the **policy's** gate asks *"may this command run at all?"* — and it
 *    measures the approval against the **policy's own risk** for the command.
 *
 * So a proposal that **understates** what a command may do is caught by the
 * second, and a proposal that **overstates** it is caught by the **first** —
 * and by nothing else. Break the first gate and the overstating proposal
 * below is spawned.
 *
 * **Rule 9 (D-047's method):** a guard no test can fail is not a guard. And
 * **two guards in one file cannot be told apart** — so this is its **own
 * file**, and the proof that breaks the first gate says so by name.
 *
 * ## What the test does not claim
 *
 * It does not claim that the executor refuses every wrong proposal — the
 * policy's gate does that, and it is proved elsewhere. It claims the one
 * thing that is true only of the first gate.
 */

/** A spawner that records what it was asked to run. */
function recordingSpawn(result: Partial<ProcessResult> = {}) {
  const calls: { argv: readonly string[]; cwd: string }[] = []
  const spawn: SpawnRunner = async (input) => {
    calls.push({ argv: [...input.argv], cwd: input.cwd })
    return { code: 0, stdout: '', stderr: '', durationMs: 1, ...result }
  }
  return { calls, spawn }
}

/** The text of the project's own `test` script. */
const TEST_SCRIPT = 'vitest run'

/** The binding of that script — made from the same text the file holds. */
const TEST_BINDING = aScriptBinding('package.json', 'test', TEST_SCRIPT)

/** The workspace the project lives in. */
const WORKSPACE = '/workspace/project'

/**
 * The project's own list of commands.
 *
 * **The policy's risk for `npm test` is `write`** — the declared risk and the
 * shape's own — and that is what the policy's gate measures the approval
 * against. It matters here: the case below is refused by the **first** gate
 * alone, and it is refused by the first gate alone **because** the policy's
 * risk is `write` and the approval covers `write`.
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
]

/** A reader over the fixture project. */
const readFile = aReader({ 'package.json': packageJsonWith({ test: TEST_SCRIPT }) })

/** A proposal, claiming the risk it is given. */
function aProposal(risk: Proposal['risk']): Proposal {
  return {
    id: 'proposal-1',
    command: { argv: ['npm', 'test'], cwd: WORKSPACE },
    risk,
    reason: 'the project declared it in package.json#scripts.test',
    label: 'npm test',
    binding: TEST_BINDING,
  }
}

/** An approval that covers what it is told to cover. */
function anApproval(covers: Approval['covers']): Approval {
  return {
    digest: digestOf({ argv: ['npm', 'test'], cwd: WORKSPACE }),
    name: 'Ploy',
    covers,
    scriptDigest: TEST_BINDING.digest,
  }
}

/**
 * The executor's input, as **this file** understands it.
 *
 * The executor's own signature has **grown**: the working tree's executor
 * also takes the workspace root and the project's own list of commands (P0),
 * and the committed one does not. A file that had to compile against both
 * would fail the **older** signature's excess-property check — so the input
 * is built as a **value of this type** and handed over, and the two fields
 * the older executor does not know are simply ignored by it.
 *
 * The two fields are **ignored** by the committed executor: it asks the gate
 * once, and the gate is the thing this file is about.
 */
type ExecutorInput = {
  proposal: Proposal
  approval: Approval | undefined
  workspaceRoot: string
  permitted: readonly PermittedCommand[]
  spawn: SpawnRunner
  readFile: FileRead
}

function anInput(
  risk: Proposal['risk'],
  covers: Approval['covers'],
  spawn: SpawnRunner,
): ExecutorInput {
  return {
    proposal: aProposal(risk),
    approval: anApproval(covers),
    workspaceRoot: WORKSPACE,
    permitted: PERMITTED,
    spawn,
    readFile,
  }
}

describe('the executor asks the gate before it spawns', () => {
  it('refuses a proposal that claims more than the person approved', async () => {
    const { calls, spawn } = recordingSpawn()

    // **The proposal claims `destructive`; the person approved `write`.**
    //
    // The policy's own risk for this command is `write`, so the policy's
    // gate — which measures the approval against the *policy's* risk — is
    // content. **Only the first gate refuses**, and it refuses because the
    // approval does not cover what the proposal says the command may do.
    const outcome = await executeApproved(anInput('destructive', 'write', spawn))

    expect(outcome.status).toBe('refused')
    if (outcome.status !== 'refused') return
    expect(outcome.code).toBe('NOT_APPROVED')
    // **Nothing ran.** A refusal that spawned anyway would be a refusal in
    // name only.
    expect(calls).toHaveLength(0)
  })

  it('runs what the person approved, when the claim and the policy agree', async () => {
    const { calls, spawn } = recordingSpawn()

    // **The same command, claimed the way the policy says it behaves.** So
    // the file above is not red for the sake of being red: it goes green
    // when the two answers agree.
    const outcome = await executeApproved(anInput('write', 'write', spawn))

    expect(outcome.status).toBe('ran')
    expect(calls).toHaveLength(1)
  })
})
