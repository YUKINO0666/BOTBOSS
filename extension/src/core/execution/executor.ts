import { execFile } from 'node:child_process'

import { judgeApproval, type Approval, type Proposal } from '../planning/gate'

/**
 * The executor (E1-T6).
 *
 * > The **executor** — runs only what the gate approved
 *
 * **This is the only module in the extension that may spawn a process**, and
 * the lint rule says so (`NO_RAW_CHILD_PROCESS_IN_CORE`): every other module
 * under `core/**` produces plans and reads files, and none of them can run
 * anything even by accident. That is **G1 expressed as a lint rule** — the
 * consent boundary is not a convention, it is a boundary the toolchain
 * enforces.
 *
 * **The gate is asked twice.** The caller is expected to have asked it
 * already, and the executor asks it again before it spawns, because the
 * executor is the thing that actually touches the machine: a caller that
 * skips the gate gains nothing by reaching this module directly.
 *
 * **Two things are spawned, and they are not the same thing:**
 *
 * 1. **Read-only git plumbing** (`runGit`) — the diff reader's own source of
 *    truth. `git diff`, `git status`, `git rev-parse`: nothing that writes,
 *    nothing that talks to a remote, and **any other subcommand is refused**.
 * 2. **The approved project command** (`executeApproved`) — and only after
 *    the gate has said yes to *that* command.
 *
 * **Nothing is run through a shell.** `execFile` takes the program and an
 * **array of arguments**, so a file name with a space, a quote or a `;` in
 * it is a file name and nothing else.
 */

/** What a spawned process produced. */
export type ProcessResult = {
  /** The exit code; `null` when the process was killed. */
  readonly code: number | null
  /** What it printed on stdout. */
  readonly stdout: string
  /** What it printed on stderr. */
  readonly stderr: string
  /** How long it took, in milliseconds. */
  readonly durationMs: number
}

/** How a process is spawned — the seam, so a test need not start one. */
export type SpawnRunner = (input: {
  argv: readonly string[]
  cwd: string
  timeoutMs: number
}) => Promise<ProcessResult>

/** How long a command may run before it is killed. */
export const DEFAULT_TIMEOUT_MS = 600_000

/** How much of a command's output is kept. */
export const MAX_OUTPUT_CHARS = 1_000_000

/**
 * The git subcommands the extension may run.
 *
 * **All of them read.** `diff` shows the changes, `status` shows the state,
 * `rev-parse` resolves a name to an id. There is no `clone`, no `fetch`, no
 * `push`, no `clean` — a remote is not the extension's business, and a
 * change to the repository is not something a diff reader does.
 */
export const READ_ONLY_GIT: readonly string[] = ['diff', 'status', 'rev-parse']

/** Why a command was refused. */
export type ExecutorCode =
  /** The approval did not hold. */
  | 'NOT_APPROVED'
  /** The git subcommand is not one the extension may run. */
  | 'GIT_NOT_READ_ONLY'

/** What the executor did. */
export type ExecutorOutcome =
  | { readonly status: 'ran'; readonly result: ProcessResult }
  | { readonly status: 'refused'; readonly code: ExecutorCode; readonly reason: string }

/**
 * Cut the output down and say so.
 *
 * A command that printed ten megabytes is a command whose evidence is too
 * big to keep, and **the cut says so** — the same rule the arena's evidence
 * store follows (D-036).
 *
 * **The cut is the executor's, not the spawner's.** A spawner is a seam, and
 * a seam that could hand back an unbounded output would let the bound be
 * bypassed by using a different one — so the bound is applied here, to
 * whatever came back.
 */
export function bound(text: string): string {
  if (text.length <= MAX_OUTPUT_CHARS) return text
  return `${text.slice(0, MAX_OUTPUT_CHARS)}\n… the output was cut here (${text.length} characters in all)`
}

/** The result, with its output bounded. */
function bounded(result: ProcessResult): ProcessResult {
  return {
    ...result,
    stdout: bound(result.stdout),
    stderr: bound(result.stderr),
  }
}

/**
 * The real spawner.
 *
 * **`execFile`, not `exec`.** There is no shell: the program and its
 * arguments are passed as they are, and a `;` in a file name is a `;` in a
 * file name.
 */
export const spawnWithExecFile: SpawnRunner = async (input) => {
  const started = Date.now()
  return new Promise<ProcessResult>((resolve) => {
    execFile(
      input.argv[0] ?? '',
      input.argv.slice(1),
      {
        cwd: input.cwd,
        timeout: input.timeoutMs,
        maxBuffer: MAX_OUTPUT_CHARS * 2,
        shell: false,
        env: process.env,
      },
      (error, stdout, stderr) => {
        const code =
          error === null ? 0 : typeof error.code === 'number' ? error.code : null
        resolve({
          code,
          stdout: bound(stdout),
          stderr: bound(stderr),
          durationMs: Date.now() - started,
        })
      },
    )
  })
}

/**
 * Run read-only git.
 *
 * **The subcommand is checked before anything is spawned**, and the check is
 * an exact match against a list of three.
 *
 * **The program is `git`, and the arguments are git's own.** The seam's
 * arguments start with the subcommand (`diff`, `status`, `rev-parse`), so
 * the program is prepended here — a runner that ran the subcommand *as* the
 * program would run `/usr/bin/diff` and answer with GNU diff's complaints.
 */
export async function runGit(input: {
  args: readonly string[]
  cwd: string
  spawn?: SpawnRunner
  timeoutMs?: number
}): Promise<ExecutorOutcome> {
  const subcommand = input.args[0]
  if (subcommand === undefined || !READ_ONLY_GIT.includes(subcommand)) {
    return {
      status: 'refused',
      code: 'GIT_NOT_READ_ONLY',
      reason: `git ${subcommand ?? ''} is not a read-only command, and the extension runs only the ones that read`,
    }
  }
  const spawn = input.spawn ?? spawnWithExecFile
  const result = await spawn({
    argv: ['git', ...input.args],
    cwd: input.cwd,
    timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  })
  return { status: 'ran', result: bounded(result) }
}

/**
 * Run the command **the gate approved**.
 *
 * The approval is judged here, again, and a refusal is returned rather than
 * thrown: **a refusal is a normal outcome**, and it is recorded with its
 * reason.
 */
export async function executeApproved(input: {
  /** What the person was shown. */
  proposal: Proposal
  /** What the person said. */
  approval: Approval | undefined
  /** How the process is spawned. */
  spawn?: SpawnRunner
  /** How long the command may run. */
  timeoutMs?: number
}): Promise<ExecutorOutcome> {
  const verdict = judgeApproval(input.proposal, input.approval)
  if (!verdict.ok) {
    return { status: 'refused', code: 'NOT_APPROVED', reason: verdict.reason }
  }

  const spawn = input.spawn ?? spawnWithExecFile
  const result = await spawn({
    argv: input.proposal.command.argv,
    cwd: input.proposal.command.cwd,
    timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  })
  return { status: 'ran', result: bounded(result) }
}
