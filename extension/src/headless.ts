import { appendFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

import {
  runHeadless,
  HEADLESS_EXIT,
  type HeadlessMode,
  type HeadlessOptions,
  type ReportFormat,
} from './core/headless'
import { gitRunner } from './core/git/git-runner'
import { fileReader, secretFileReader } from './core/project/file-reader'
import type { DiffScope } from './core/git/diff-reader'
import type { RiskClass } from './core/planning/command-policy'
import type { RunLogEntry, RunLogWriter } from './core/run-log'
import { openExtensionDatabase } from './store/database'
import { writeRunRecords } from './store/records'
import { fileProbe } from './store/file-probe'
import { writeEvidenceFile } from './store/evidence-files'
import { EXTENSION_EVIDENCE_ROOT } from './store/evidence-files'

/**
 * The headless entry (E1-T8's door, E2-T7's).
 *
 * ```
 * node dist/headless.js analyze --cwd <dir> [--scope working-tree|staged|range] [--from a --to b]
 * node dist/headless.js run     --cwd <dir> --approve <name> [--covers read|write|destructive] [--proposal <id>]
 * node dist/headless.js verify  --cwd <dir> --approve <name> [--covers ...] [--format markdown|json]
 * ```
 *
 * **It imports no editor.** This file is the proof of goal G6 — *"the core
 * answers to callers outside the editor"* — and a proof that imported the
 * editor's API would be no proof at all. The lint rule
 * (`extension/headless-has-no-editor`) says so in the toolchain, not only in
 * this comment.
 *
 * **Nothing is written to disk unless `--log` names a file.** The run log
 * holds the decisions — what was proposed, what was approved, what was
 * refused and why — and a refusal that was recorded nowhere is a refusal
 * nobody can read.
 *
 * **The `verify` mode writes the run's records to the extension's own
 * database**, and the report it prints is built from the rows that were
 * written — so the report on the screen and the report in the database are
 * the same report, and the exit code says what came of it.
 *
 * **This module has no side effect when it is imported.** The program lives
 * in `headless-cli.ts`, so a test can import this file and call `main()`
 * without running it.
 */
export { HEADLESS_EXIT }

/** The usage, in words. */
const USAGE = [
  'usage:',
  '  headless.js analyze --cwd <dir> [--scope working-tree|staged|range] [--from <a> --to <b>] [--log <file>]',
  '  headless.js run --cwd <dir> --approve <name> [--covers read|write|destructive] [--proposal <id>] [--log <file>]',
  '  headless.js verify --cwd <dir> --approve <name> [--covers read|write|destructive] [--format markdown|json] [--log <file>]',
  '',
  '  analyze   read the change and propose what may be run — nothing runs',
  '  run       the same, and then run the approved command — without --approve nothing runs',
  '  verify    the whole journey — the plan, the run, the evidence and the report',
].join('\n')

/** The arguments, as the parser leaves them. */
export type HeadlessArgs = {
  /** Which mode. */
  readonly mode: HeadlessMode
  /** The project's root. */
  readonly cwd: string
  /** Which changes to read. */
  readonly scope: DiffScope
  /** The first commit of a range. */
  readonly from: string | undefined
  /** The second commit of a range. */
  readonly to: string | undefined
  /** **The person's name.** Without it, nothing runs. */
  readonly approve: string | undefined
  /** The strongest thing the approval covers. */
  readonly covers: RiskClass | undefined
  /** Which proposal to run — the first one, when this is not given. */
  readonly proposal: string | undefined
  /** Where the decisions are recorded. */
  readonly log: string | undefined
  /** The format the report is printed in. */
  readonly format: ReportFormat
}

/** Is this a risk class? */
function isRiskClass(value: string): value is RiskClass {
  return value === 'read' || value === 'write' || value === 'destructive'
}

/** Is this a scope? */
function isScope(value: string): value is DiffScope {
  return value === 'working-tree' || value === 'staged' || value === 'range'
}

/** Is this a report format? */
function isReportFormat(value: string): value is ReportFormat {
  return value === 'markdown' || value === 'json'
}

/**
 * Parse the arguments.
 *
 * **A hand-written parser, on purpose.** The extension has no argument
 * parser — that would be a dependency the PM did not approve — and the
 * argument list here is five flags long.
 */
export function parseArgs(argv: readonly string[]): HeadlessArgs | { readonly error: string } {
  const args = argv.slice()
  const mode = args.shift()

  if (mode !== 'analyze' && mode !== 'run' && mode !== 'verify') {
    return {
      error: `the first argument must be "analyze", "run" or "verify", not "${mode ?? ''}"`,
    }
  }

  const read = {
    cwd: process.cwd(),
    scope: 'working-tree' as DiffScope,
    from: undefined as string | undefined,
    to: undefined as string | undefined,
    approve: undefined as string | undefined,
    covers: undefined as RiskClass | undefined,
    proposal: undefined as string | undefined,
    log: undefined as string | undefined,
    format: 'markdown' as ReportFormat,
  }

  while (args.length > 0) {
    const flag = args.shift()
    const value = args.shift()
    if (flag === undefined || value === undefined) {
      return { error: `the flag ${flag ?? ''} has no value` }
    }
    switch (flag) {
      case '--cwd':
        read.cwd = value
        break
      case '--scope':
        if (!isScope(value)) {
          return { error: 'the scope must be working-tree, staged or range' }
        }
        read.scope = value
        break
      case '--from':
        read.from = value
        break
      case '--to':
        read.to = value
        break
      case '--approve':
        read.approve = value
        break
      case '--covers':
        if (!isRiskClass(value)) {
          return { error: 'the risk must be read, write or destructive' }
        }
        read.covers = value
        break
      case '--proposal':
        read.proposal = value
        break
      case '--log':
        read.log = value
        break
      case '--format':
        if (!isReportFormat(value)) {
          return { error: 'the format must be markdown or json' }
        }
        read.format = value
        break
      default:
        return { error: `the flag ${flag} is not one this command knows` }
    }
  }

  if (read.scope === 'range' && (read.from === undefined || read.to === undefined)) {
    return { error: 'a range needs two commits — --from and --to' }
  }

  return {
    mode,
    cwd: read.cwd,
    scope: read.scope,
    from: read.from,
    to: read.to,
    approve: read.approve,
    covers: read.covers,
    proposal: read.proposal,
    log: read.log,
    format: read.format,
  }
}

/**
 * A writer that appends to a file.
 *
 * **It writes the decision, not the output** — the same rule the run log
 * itself follows.
 */
function fileWriter(file: string): RunLogWriter {
  return async (entry: RunLogEntry) => {
    await mkdir(path.dirname(file), { recursive: true })
    await appendFile(file, `${JSON.stringify(entry)}\n`, 'utf8')
  }
}

/**
 * The entry point.
 *
 * **It prints the answer and it exits with a code that says what happened.**
 */
export async function main(
  argv: readonly string[],
  options: { write?: (text: string) => void } = {},
): Promise<number> {
  const write = options.write ?? ((text: string) => void process.stdout.write(text))

  const parsed = parseArgs(argv)
  if ('error' in parsed) {
    write(`${parsed.error}\n\n${USAGE}\n`)
    return HEADLESS_EXIT.usage
  }

  const headlessOptions: HeadlessOptions = {
    mode: parsed.mode,
    cwd: parsed.cwd,
    scope: parsed.scope,
    ...(parsed.scope === 'range' && parsed.from !== undefined && parsed.to !== undefined
      ? { range: { from: parsed.from, to: parsed.to } }
      : {}),
    ...(parsed.approve === undefined ? {} : { approve: parsed.approve }),
    ...(parsed.covers === undefined ? {} : { covers: parsed.covers }),
    ...(parsed.proposal === undefined ? {} : { proposalId: parsed.proposal }),
    format: parsed.format,
    ...(parsed.mode === 'verify'
      ? {
          probe: fileProbe,
          writeOutput: async (input) => {
            const written = await writeEvidenceFile({
              root: path.join(process.cwd(), EXTENSION_EVIDENCE_ROOT),
              runId: input.runId,
              name: input.name,
              text: input.text,
            })
            return written
          },
          records: async (rows) => {
            const db = openExtensionDatabase()
            try {
              writeRunRecords(db, rows)
            } finally {
              db.close()
            }
          },
        }
      : {}),
  }

  const outcome = await runHeadless({
    options: headlessOptions,
    readFile: fileReader(parsed.cwd),
    // **The project's own secret files** — read so the prompt can be checked
    // against them before it is sent (D-090). The reader is given even in
    // the modes that never send a prompt: it costs nothing, and a mode that
    // grows a prompt later will not grow a hole with it.
    readSecretFile: secretFileReader(parsed.cwd),
    git: gitRunner(),
    ...(parsed.log === undefined ? {} : { log: fileWriter(parsed.log) }),
  })

  write(`${outcome.lines.join('\n')}\n`)
  return outcome.exitCode
}
