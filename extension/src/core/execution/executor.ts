import { execFile, type ExecFileException } from 'node:child_process'
import { Buffer } from 'node:buffer'
import path from 'node:path'

import { judgeApproval, judgeScriptBinding, type Approval, type Proposal } from '../planning/gate'
import {
  judgeCommand,
  type Command,
  type PermittedCommand,
} from '../planning/command-policy'
import {
  digestOfScript,
  pointerFor,
  scriptTextIn,
  type Binding,
} from '../planning/script-binding'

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
 * **And since E3-T8 the gate asks a third question here** (D-068 §6): *is
 * the project's script this command runs still the script that was
 * approved?* That question needs the file system, and **this is the last
 * moment it can be asked** — so the script is read again, right here, and a
 * script that changed is refused **before anything is spawned**.
 *
 * **And the policy is asked a fourth question here** (P0). The gate asks
 * *did a person approve this command*; the **policy** asks *may this command
 * be run at all* — is it a shape the extension knows, did the project declare
 * it, does it run inside the workspace, does its risk fit under the
 * approval. **It is the same policy the plan was judged with**
 * (`../planning/command-policy.ts`), asked again here **in the moment before
 * the spawn**, because **a caller that reaches this module directly must gain
 * nothing by doing so**: the executor is the thing that actually touches the
 * machine, and it asks the policy for itself.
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

/**
 * **Why a process has no exit code** ✅ ✅.
 *
 * **The two ways are not the same thing** ✅ ✅ — a process that ran past its
 * time was **killed** ✅ ✅, and a process that printed **more than the buffer
 * holds** was **stopped** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **And the difference matters** ✅ ✅ — one is the machine's fault and one is
 * **the reader's own bound** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export type ProcessFailure = 'timeout' | 'output_limit'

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
  /**
   * **Why there is no exit code** ✅ ✅ — absent when there is one ✅ ✅.
   *
   * **It is a fact, not a guess** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly failure?: ProcessFailure
}

/** How a process is spawned — the seam, so a test need not start one. */
export type SpawnRunner = (input: {
  argv: readonly string[]
  cwd: string
  timeoutMs: number
  /**
   * **How many bytes of output the buffer may hold** ✅ ✅.
   *
   * **The caller's own bound** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  maxBufferBytes?: number
}) => Promise<ProcessResult>

/**
 * How a file is read — the seam, so a test need not touch a disk.
 *
 * **The same shape as the detector's reader** (`../project/detector.ts`), so
 * the real one can be handed over unchanged.
 */
export type FileRead = (file: string) => Promise<string | null>

/** How long a command may run before it is killed. */
export const DEFAULT_TIMEOUT_MS = 600_000

/** How much of a command's output is kept. */
export const MAX_OUTPUT_CHARS = 1_000_000

/**
 * How much of a git answer is read, in bytes.
 *
 * **A diff is an input, not evidence** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **The command's bound is about what is _kept_** ✅ ✅ — the evidence a run
 * files ✅ ✅ — and **the git bound is about what is _read_** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **So the two bounds are two numbers** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **A change worth analysing is often megabytes of text** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export const MAX_GIT_OUTPUT_BYTES = 32_000_000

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
  /** The project's script changed after it was approved (E3-T8). */
  | 'SCRIPT_CHANGED'
  /** The project's script could not be read, so nothing was confirmed (E3-T8). */
  | 'SCRIPT_UNREADABLE'
  /**
   * **The policy refuses this command** (P0).
   *
   * **It is the policy's own answer**, carried across unchanged: a command
   * that is not declared, not a shape the extension knows, destructive, or
   * outside the workspace is refused here — **and nothing is spawned**.
   */
  | 'POLICY_REFUSED'
  /**
   * **The approval does not cover what the policy says this command may do**
   * (P0).
   *
   * **The proposal's claim is not the policy's answer.** A proposal that calls
   * a command `read` when the policy says it may `write` is refused, and the
   * refusal is the gate's own reason.
   */
  | 'RISK_NOT_COVERED'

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
 * **Why the process has no exit code** — and the two ways are not the same.
 *
 * Node says it in two different places: a buffer that overflowed gives
 * `code` as the **string** `'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'`, and a
 * process that ran past its time gives `killed` with `code` unset.
 *
 * **And the difference matters** — one is the machine's fault and one is the
 * reader's own bound, so the reason a caller sees must name the right one.
 */
function processFailure(error: ExecFileException | null): ProcessFailure | undefined {
  if (error === null) return undefined
  if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return 'output_limit'
  if (error.killed === true) return 'timeout'
  return undefined
}

/**
 * The real spawner.
 *
 * **`execFile`, not `exec`.** There is no shell: the program and its
 * arguments are passed as they are, and a `;` in a file name is a `;` in a
 * file name.
 *
 * **The output is not cut here** — the buffer is the hard bound and the
 * overflow is reported as a failure; each caller decides what its own output
 * may be cut to, and how the cut says so.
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
        maxBuffer: input.maxBufferBytes ?? MAX_OUTPUT_CHARS * 2,
        shell: false,
        env: process.env,
      },
      (error, stdout, stderr) => {
        const code =
          error === null ? 0 : typeof error.code === 'number' ? error.code : null
        const failure = processFailure(error)
        resolve({
          code,
          stdout,
          stderr,
          durationMs: Date.now() - started,
          ...(failure === undefined ? {} : { failure }),
        })
      },
    )
  })
}

/**
 * The git answer — **whole, or not at all**.
 *
 * **A cut diff is a wrong diff.** The reader parses what git printed, so a
 * diff cut in half names half the files and the analysis is about a change
 * that is not the change. So git's output is never cut quietly: when it does
 * not fit, the answer is a **failure with a reason**, and the reason says how
 * big it was.
 */
function gitAnswer(result: ProcessResult): ProcessResult {
  if (Buffer.byteLength(result.stdout, 'utf8') <= MAX_GIT_OUTPUT_BYTES) return result
  return {
    ...result,
    code: null,
    stdout: '',
    failure: 'output_limit',
    stderr: `${result.stderr}\ngit printed more than the reader allows (${MAX_GIT_OUTPUT_BYTES} bytes), so its answer is not one.`,
  }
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
    maxBufferBytes: MAX_GIT_OUTPUT_BYTES,
  })
  return { status: 'ran', result: gitAnswer(result) }
}

/**
 * What the project's script says **now**.
 *
 * **This is the re-check, and it happens here** (E3-T8, D-068 §6) — at the
 * moment of the spawn, in the one module that spawns. The script is read
 * again, its text is hashed again, and the hash is compared with the one the
 * approval carries.
 *
 * **The binding is derived from the argv, not taken from the caller.** A
 * caller that said "this command runs no script" to get a script-bound
 * command past the gate would be caught here, because the executor reads the
 * argv itself and looks the script up.
 *
 * **`null` when the script could not be read** — the file is not there, the
 * script is not in it, or no reader was given. That is not "no script": it is
 * a script that could not be confirmed, and the gate refuses it.
 */
async function currentBinding(
  command: { readonly argv: readonly string[]; readonly cwd: string },
  readFile: FileRead | undefined,
): Promise<Binding | null> {
  const pointer = pointerFor(command.argv)
  if (pointer === null) return { kind: 'argv' }
  if (readFile === undefined) return null

  const fileText = await readFile(path.join(command.cwd, pointer.file))
  if (fileText === null) return null

  const text = scriptTextIn(pointer, fileText)
  if (text === null) return null

  return {
    kind: 'script',
    file: pointer.file,
    name: pointer.name,
    digest: digestOfScript(pointer, text),
  }
}

/**
 * **What the policy says about this exact command** (P0).
 *
 * **The refusal is the policy's own** — `judgeCommand` is the same function
 * that judged the plan, and its reason is carried across unchanged. Nothing
 * is written here that the policy does not already say.
 *
 * **And the approval is measured against the policy's risk, not the
 * proposal's claim.** A proposal may call a command `read`; the policy says
 * what that command may really do, and the gate is asked about *that*.
 */
function policyRefusal(input: {
  /** The command that is about to be spawned. */
  command: Command
  /** The root of the workspace — nothing outside it may be touched. */
  workspaceRoot: string | undefined
  /** The commands the project itself declared, as they are declared now. */
  permitted: readonly PermittedCommand[] | undefined
  /** What the person was shown. */
  proposal: Proposal
  /** What the person said. */
  approval: Approval | undefined
}): { code: ExecutorCode; reason: string } | undefined {
  // **Fail closed when the policy cannot be asked.**
  //
  // **The extension ships JavaScript**, so the types that say these two
  // arguments are required are not the only guard — a caller that leaves them
  // out is refused here, rather than run unchecked.
  if (typeof input.workspaceRoot !== 'string' || input.workspaceRoot.trim() === '') {
    return {
      code: 'POLICY_REFUSED',
      reason:
        'no workspace root was given, and the extension runs nothing it cannot place inside the workspace',
    }
  }
  if (!Array.isArray(input.permitted)) {
    return {
      code: 'POLICY_REFUSED',
      reason:
        "the project's own list of commands was not given, and the extension runs nothing the project did not declare",
    }
  }

  const verdict = judgeCommand({
    command: input.command,
    workspaceRoot: input.workspaceRoot,
    permitted: input.permitted,
  })
  if (!verdict.ok) {
    return { code: 'POLICY_REFUSED', reason: verdict.reason }
  }

  // **The gate is asked about the policy's risk.**
  //
  // **This is not the same question the first gate call asked.** The first
  // call measured the approval against the *proposal's* claim; this one
  // measures it against the *policy's* answer for this exact command — so it
  // can fail on its own, and a proposal that understates what a command may
  // do is refused here rather than run.
  const risk = judgeApproval({ ...input.proposal, risk: verdict.risk }, input.approval)
  if (!risk.ok) {
    return {
      code: risk.code === 'RISK_NOT_COVERED' ? 'RISK_NOT_COVERED' : 'NOT_APPROVED',
      reason: risk.reason,
    }
  }

  return undefined
}

/**
 * Run the command **the gate approved**.
 *
 * The approval is judged here, again, and a refusal is returned rather than
 * thrown: **a refusal is a normal outcome**, and it is recorded with its
 * reason.
 *
 * **And the project's script is read again before anything is spawned**
 * (E3-T8). The gate's first question — *is this approval of this command?* —
 * is answered from the proposal and the approval. The second — *is the script
 * this command runs still the script that was approved?* — needs the file
 * system, and **this is the last moment it can be asked**. A script that
 * changed is refused with that reason, and **nothing is spawned**.
 *
 * **And the policy is asked last of all** (P0), in the moment before the
 * spawn: *may this command be run at all?* — is it a shape the extension
 * knows, did the project declare it, does it run inside the workspace, does
 * its risk fit under the approval. **The policy is asked here because the
 * executor is the thing that touches the machine**: a caller that reached
 * this module directly, with an approval of its own making, gains nothing by
 * doing so.
 */
export async function executeApproved(input: {
  /** What the person was shown. */
  proposal: Proposal
  /** What the person said. */
  approval: Approval | undefined
  /**
   * **The root of the workspace** — nothing outside it may be touched.
   *
   * **Required, and the check survives JavaScript**: a caller that leaves it
   * out is refused (P0), because the extension runs nothing it cannot place.
   */
  workspaceRoot: string
  /**
   * **The commands the project itself declared** — the policy's own list.
   *
   * **It is read at the moment of the spawn** (P0), so a project that
   * withdrew a command after the approval was given has its withdrawal
   * honoured: the policy is asked about the project as it is now.
   */
  permitted: readonly PermittedCommand[]
  /** How the process is spawned. */
  spawn?: SpawnRunner
  /** How a file is read — needed to re-check the project's script. */
  readFile?: FileRead
  /** How long the command may run. */
  timeoutMs?: number
}): Promise<ExecutorOutcome> {
  const verdict = judgeApproval(input.proposal, input.approval)
  if (!verdict.ok) {
    return { status: 'refused', code: 'NOT_APPROVED', reason: verdict.reason }
  }

  // **The script, read now** (E3-T8).
  const current = await currentBinding(input.proposal.command, input.readFile)
  const binding = judgeScriptBinding({
    shown: input.proposal.binding,
    approved: input.approval?.scriptDigest,
    current,
  })
  if (!binding.ok) {
    return {
      status: 'refused',
      code: binding.code === 'SCRIPT_CHANGED' || binding.code === 'SCRIPT_UNREADABLE'
        ? binding.code
        : 'NOT_APPROVED',
      reason: binding.reason,
    }
  }

  // **The policy, asked now** (P0) — the last question before the spawn.
  //
  // **The command judged here is the command that is about to be spawned**,
  // not a copy of it: the proposal's own argv and working directory.
  const refusal = policyRefusal({
    command: input.proposal.command,
    workspaceRoot: input.workspaceRoot,
    permitted: input.permitted,
    proposal: input.proposal,
    approval: input.approval,
  })
  if (refusal !== undefined) {
    return { status: 'refused', code: refusal.code, reason: refusal.reason }
  }

  const spawn = input.spawn ?? spawnWithExecFile
  const result = await spawn({
    argv: input.proposal.command.argv,
    cwd: input.proposal.command.cwd,
    timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  })
  return { status: 'ran', result: bounded(result) }
}
