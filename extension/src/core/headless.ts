import { AnalysisSession } from './analyze'
import type { DiffScope, GitRunner } from './git/diff-reader'
import type { SpawnRunner } from './execution/executor'
import type { FileReader } from './project/detector'
import type { RiskClass } from './planning/command-policy'
import type { RunLogWriter } from './run-log'

/**
 * The headless core (E1-T8).
 *
 * > The **core's headless entry** — the same core runs with no VS Code present
 *
 * **The same core, not a copy of it.** The editor path and this path share
 * the session, the policy, the gate and the executor — what differs is only
 * where the answer goes: a message in the editor, a line of text here. A
 * second implementation of the consent boundary would be a second boundary,
 * and the one nobody audits.
 *
 * **Two modes, and the second one is the point:**
 *
 * - `analyze` — read the change, propose what may be run, and **stop**. This
 *   is what a person runs to *see*; nothing runs, ever.
 * - `run` — the same, and then **only if a person said yes**: `--approve
 *   <name>`. Without it, the answer is a refusal, recorded with its reason.
 *
 * **The exit code says what happened**, and the tool's own codes are small
 * and stated: `1` the analysis failed, `2` the arguments were wrong, `3`
 * nothing ran because the approval did not hold. **When a command ran, its
 * own exit code is passed through** — a failing test suite must fail.
 */
export type HeadlessMode = 'analyze' | 'run'

/** What the person asked for. */
export type HeadlessOptions = {
  /** Which mode. */
  readonly mode: HeadlessMode
  /** The project's root. */
  readonly cwd: string
  /** Which changes to read. */
  readonly scope: DiffScope
  /** The two commits, when the scope is a range. */
  readonly range?: { readonly from: string; readonly to: string }
  /** **The person's name.** Without it, nothing runs. */
  readonly approve?: string
  /** The strongest thing the approval covers. */
  readonly covers?: RiskClass
  /** Which proposal to run — the first one, when this is not given. */
  readonly proposalId?: string
}

/** What happened. */
export type HeadlessOutcome = {
  /** The exit code. */
  readonly exitCode: number
  /** The lines to print. */
  readonly lines: readonly string[]
}

/** The tool's own exit codes — stated, so a caller can tell them from a command's. */
export const HEADLESS_EXIT = {
  /** The analysis could not be made. */
  analysisFailed: 1,
  /** The arguments were wrong. */
  usage: 2,
  /** Nothing ran: the approval did not hold. */
  refused: 3,
} as const

/**
 * Run the core with no editor.
 *
 * **The refusal path is the one that matters here**, so it is written out
 * rather than implied: a refusal prints its reason and exits `3`, and the
 * reason is **in the run log** as well.
 */
export async function runHeadless(input: {
  /** What the person asked for. */
  options: HeadlessOptions
  /** How a file is read. */
  readFile: FileReader
  /** How git is run. */
  git: GitRunner
  /** How a process is spawned. */
  spawn?: SpawnRunner
  /** Where the decisions are recorded. */
  log?: RunLogWriter
}): Promise<HeadlessOutcome> {
  const { options } = input
  const session = new AnalysisSession(input.log === undefined ? {} : { log: input.log })
  const lines: string[] = [
    'BOT BOSS ARENA — the extension\'s core, headless',
    `workspace: ${options.cwd}`,
    `scope: ${options.scope}`,
  ]

  let analysis
  try {
    analysis = await session.analyze({
      cwd: options.cwd,
      scope: options.scope,
      ...(options.range === undefined ? {} : { range: options.range }),
      readFile: input.readFile,
      git: input.git,
    })
  } catch (error) {
    lines.push(`the analysis failed: ${error instanceof Error ? error.message : String(error)}`)
    return { exitCode: HEADLESS_EXIT.analysisFailed, lines }
  }

  lines.push(
    `changes: ${analysis.diff.files.length} file(s), +${analysis.diff.additions} −${analysis.diff.deletions}`,
  )
  for (const file of analysis.diff.files) {
    lines.push(
      `  ${file.kind.padEnd(9)} ${file.path}  (+${file.additions} −${file.deletions})`,
    )
  }

  if (analysis.proposals.length === 0) {
    lines.push('proposed: nothing — the project declared no command the extension may run.')
    for (const entry of analysis.refused) {
      lines.push(`  refused: ${entry.label} — ${entry.reason}`)
    }
    return { exitCode: HEADLESS_EXIT.analysisFailed, lines }
  }

  lines.push('proposed:')
  for (const proposal of analysis.proposals) {
    lines.push(`  [${proposal.id}] ${proposal.label}  (${proposal.risk}) — ${proposal.reason}`)
  }

  if (options.mode === 'analyze') {
    lines.push('nothing ran: this mode only reads and proposes.')
    return { exitCode: 0, lines }
  }

  // --- the run mode: nothing runs without a name --------------------------------
  const chosenId =
    options.proposalId ?? analysis.proposals[0]?.id ?? ''
  const proposal = session.proposal(chosenId)
  if (proposal === undefined) {
    const reason = 'there is no proposal with this id, and nothing runs that was never proposed'
    await session.refuse({ label: chosenId, reason })
    lines.push(`refused: ${reason}`)
    return { exitCode: HEADLESS_EXIT.refused, lines }
  }

  if (options.approve === undefined || options.approve.trim() === '') {
    const reason = 'nobody approved a command, and nothing runs without a yes'
    await session.refuse({ label: proposal.label, reason })
    lines.push(`refused: ${reason}`)
    return { exitCode: HEADLESS_EXIT.refused, lines }
  }

  const approval = await session.approve({
    proposalId: proposal.id,
    name: options.approve,
    covers: options.covers ?? proposal.risk,
  })
  if (!approval.ok) {
    lines.push(`refused: ${approval.reason}`)
    return { exitCode: HEADLESS_EXIT.refused, lines }
  }

  lines.push(`approved by ${options.approve}: ${proposal.label}`)

  const run = await session.run({
    proposalId: proposal.id,
    approval: approval.approval,
    ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
  })
  if (!run.ok) {
    lines.push(`refused: ${run.reason}`)
    return { exitCode: HEADLESS_EXIT.refused, lines }
  }

  lines.push(
    `ran: ${proposal.label} — exit code ${run.exitCode === null ? 'none' : run.exitCode}, ${run.durationMs} ms`,
  )
  lines.push('--- output ---')
  lines.push(run.stdout)
  if (run.stderr !== '') lines.push('--- stderr ---', run.stderr)

  return { exitCode: run.exitCode ?? 0, lines }
}
