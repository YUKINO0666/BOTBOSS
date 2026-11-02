import { appendFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

/**
 * The run log (E1-T6's other half).
 *
 * > A command that was never approved does not run; **the refused command is
 * > recorded with its reason.**
 *
 * **One file, one line per decision.** The log is the extension's own — it
 * lives in the extension's storage directory, never in the workspace, and it
 * never in the project's own repository.
 *
 * **What it holds is the decision, not the output**: what was proposed, what
 * was approved, what was refused and why, and how the run ended. The
 * command's own stdout is **not** in here — that is the evidence collector's
 * business (E2), and a log that copied a test suite's output would be a log
 * that could carry a secret.
 */

/** One line of the log. */
export type RunLogEntry = {
  /** When it happened. */
  readonly at: string
  /** What kind of decision it was. */
  readonly kind: 'proposed' | 'approved' | 'refused' | 'ran'
  /** The proposal's id, when there was one. */
  readonly proposalId?: string
  /** The command, as a person reads it. */
  readonly label?: string
  /** What the command may do to the world. */
  readonly risk?: string
  /** Why — in words, for a refusal or a proposal. */
  readonly reason?: string
  /** The name on the approval. */
  readonly name?: string
  /** The exit code, when a command ran. */
  readonly exitCode?: number | null
  /** How long it took, in milliseconds. */
  readonly durationMs?: number
}

/** How the log is written — the seam, so a test need not touch a disk. */
export type RunLogWriter = (entry: RunLogEntry) => Promise<void>

/**
 * The writer that writes to a directory.
 *
 * **The directory is the extension's own**, and it is created if it is not
 * there. The file is appended to, never rewritten: a refusal that happened
 * is a refusal that happened.
 */
export function fileRunLog(directory: string): RunLogWriter {
  return async (entry) => {
    await mkdir(directory, { recursive: true })
    await appendFile(
      path.join(directory, 'runs.jsonl'),
      `${JSON.stringify(entry)}\n`,
      'utf8',
    )
  }
}

/** A writer that keeps the entries in memory — for a headless run with no storage. */
export function memoryRunLog(): { writer: RunLogWriter; entries: RunLogEntry[] } {
  const entries: RunLogEntry[] = []
  return {
    entries,
    writer: async (entry) => {
      entries.push(entry)
    },
  }
}
