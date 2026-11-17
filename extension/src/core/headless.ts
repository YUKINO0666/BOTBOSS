import { AnalysisSession } from './analyze'
import { readDiff, type DiffScope, type GitRunner } from './git/diff-reader'
import { analyzeImpact } from './impact/radius'
import type { SpawnRunner } from './execution/executor'
import type { FileProbe } from './evidence/collector'
import type { SecretFileReader } from './project/env-secrets'
import type { FileReader } from './project/detector'
import { detectProject } from './project/detector'
import type { RiskClass } from './planning/command-policy'
import { ceilingFor, prepareJourney } from './run/journey'
import { toJson, toMarkdown } from './reports/export'
import type { RunReport } from './reports/build-report'
import { verifyProject, NotWholePlanError, type VerificationRun } from './run/verification-run'
import { hypothesisRows } from './run/hypothesis-rows'
import type { OutputWriter } from './run/plan-runner'
import type {
  StoredEvidence,
  StoredHypothesis,
  StoredRun,
  StoredStep,
} from '../store/records'
import type { RunLogWriter } from './run-log'

/**
 * The headless core (E1-T8, E2-T7).
 *
 * > The **core's headless entry** — the same core runs with no VS Code present
 *
 * **The same core, not a copy of it.** The editor path and this path share
 * the session, the policy, the gate and the executor — what differs is only
 * where the answer goes: a message in the editor, a line of text here. A
 * second implementation of the consent boundary would be a second boundary,
 * and the one nobody audits.
 *
 * **Three modes, and the third one is E2's journey:**
 *
 * - `analyze` — read the change, propose what may be run, and **stop**. This
 *   is what a person runs to *see*; nothing runs, ever.
 * - `run` — the same, and then **only if a person said yes**: `--approve
 *   <name>`. Without it, the answer is a refusal, recorded with its reason.
 * - `verify` — **the whole journey**: read the project's own commands, build
 *   the plan, ask, run what was approved, gather the evidence, judge every
 *   step and **report**. The report is the thing that leaves, so it is
 *   printed in a format a person can paste into a ticket.
 *
 * **The exit code says what happened**, and the tool's own codes are small
 * and stated: `1` the analysis failed **or the run did not pass**, `2` the
 * arguments were wrong, `3` nothing ran because the approval did not hold.
 * **When a command ran, its own exit code is passed through** — a failing
 * test suite must fail.
 */
export type HeadlessMode = 'analyze' | 'run' | 'verify'

/** The formats the report can be printed in. */
export type ReportFormat = 'markdown' | 'json'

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
  /** The format the report is printed in. */
  readonly format?: ReportFormat
  /** Where the run's records are written. */
  readonly records?: (rows: {
    readonly run: StoredRun
    readonly steps: readonly StoredStep[]
    readonly evidence: readonly StoredEvidence[]
    /** The risk hypotheses (E3-T3) — none on a run that asked nobody. */
    readonly hypotheses: readonly StoredHypothesis[]
  }) => Promise<void>
  /**
   * The environment to read, when it is not this process's.
   *
   * **Given rather than read**, so a test can hand the journey an
   * environment with a model in it — or without one — without a key
   * existing on this machine (E3-T1).
   */
  readonly env?: Record<string, string | undefined>
  /** How a path is measured. */
  readonly probe?: FileProbe
  /** How the output is written down. */
  readonly writeOutput?: OutputWriter
}

/** What happened. */
export type HeadlessOutcome = {
  /** The exit code. */
  readonly exitCode: number
  /** The lines to print. */
  readonly lines: readonly string[]
  /** The verification run, when the mode was `verify`. */
  readonly verification?: {
    readonly run: StoredRun
    readonly steps: readonly StoredStep[]
    readonly evidence: readonly StoredEvidence[]
    /** The risk hypotheses (E3-T3). */
    readonly hypotheses: readonly StoredHypothesis[]
    readonly report: RunReport
  }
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
 * The exit code of a verification run.
 *
 * **A run that did not pass does not pass.** The only `0` is a run in which
 * every step passed; anything else is `1`, and a run in which nothing ran at
 * all is `3` — the refusal code, because that is what it was.
 */
export function exitCodeForReport(report: RunReport): number {
  if (report.status === 'passed') return 0
  if (report.status === 'skipped') return HEADLESS_EXIT.refused
  return HEADLESS_EXIT.analysisFailed
}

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
  /**
   * How the project's own secret files are read.
   *
   * **The model path's only** — the prompt must be checked against the
   * project's own secrets before it is sent (D-090), and this is the seam
   * that reads them.
   *
   * **Without it the model path refuses** (`PROMPT_UNCHECKED`): the
   * extension cannot say what the project holds, so it cannot say the
   * prompt is free of it.
   */
  readSecretFile?: SecretFileReader
  /** How a process is spawned. */
  spawn?: SpawnRunner
  /** Where the decisions are recorded. */
  log?: RunLogWriter
}): Promise<HeadlessOutcome> {
  const { options } = input

  // --- the verification journey (E2) ---------------------------------------
  //
  // **It comes first, and it does not need git.** The journey reads the
  // project's own files, not the diff — a developer may want to verify a
  // project that is not a repository at all.
  if (options.mode === 'verify') {
    return runVerification({
      options,
      readFile: input.readFile,
      git: input.git,
      ...(input.readSecretFile === undefined ? {} : { readSecretFile: input.readSecretFile }),
      ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
      ...(input.log === undefined ? {} : { log: input.log }),
    })
  }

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

/**
 * The verification journey (E2).
 *
 * ## The order, and it is the order of the product
 *
 * 1. **Connect** — the project's own files are read.
 * 2. **Read the plan** — the project's own commands become the plan, and
 *    every command the policy refuses is **shown with its reason**.
 * 3. **Ask** — the plan is printed, and **without `--approve` nothing
 *    runs**. The refusal is not silent: the exit code says it, and the
 *    report says which steps were declined.
 * 4. **Run** — only the commands the gate allowed.
 * 5. **Verify with evidence** — every step is judged, and a check that never
 *    ran reads *Not Verified*.
 * 6. **Report** — the report, in a format a person can paste into a ticket.
 *
 * ## The records are written through a seam
 *
 * **The core does not touch the database.** The caller hands in a `records`
 * function, so the journey is testable without a disk — and so the store
 * stays the only place that touches one.
 */
async function runVerification(input: {
  readonly options: HeadlessOptions
  readonly readFile: FileReader
  readonly git: GitRunner
  readonly readSecretFile?: SecretFileReader
  readonly spawn?: SpawnRunner
  readonly log?: RunLogWriter
}): Promise<HeadlessOutcome> {
  const { options } = input
  const lines: string[] = [
    "BOT BOSS ARENA — the extension's core, headless",
    `workspace: ${options.cwd}`,
    'mode: verify',
  ]

  const project = await detectProject({ root: options.cwd, readFile: input.readFile })

  lines.push(
    `project: ${project.language ?? 'unknown'}${project.framework === null ? '' : ` / ${project.framework}`}, test framework: ${project.testFramework ?? 'none declared'}`,
  )

  // **The planner is chosen once, from the environment** (E3-T1, E3-T2).
  //
  // A model that is configured meets the **model planner**: it is asked, and
  // its answer is judged by this project's own rules. A model path that
  // cannot produce a plan **refuses** — it never falls back to the scripted
  // plan and calls itself `llm` (rule 8, D-046).
  //
  // **The change is read only for the model path.** The scripted journey
  // does not need git — a developer may want to verify a project that is not
  // a repository at all — and the seam is called by the model planner, not
  // here. A change that cannot be read makes the model path refuse, with the
  // reason, and leaves the scripted path exactly as it was.
  const prepared = await prepareJourney({
    project,
    workspaceRoot: options.cwd,
    ...(options.env === undefined ? {} : { env: options.env }),
    ...(input.readSecretFile === undefined
      ? {}
      : { readSecretFile: input.readSecretFile }),
    readChange: async () => {
      const diff = await readDiff({
        cwd: options.cwd,
        scope: options.scope,
        ...(options.range === undefined ? {} : { range: options.range }),
        runner: input.git,
      })
      const impact = await analyzeImpact({
        root: options.cwd,
        changed: diff.files.map((file) => file.path),
        readFile: input.readFile,
      })
      return { diff, impact }
    },
  })

  if (!prepared.ok) {
    lines.push(`refused: ${prepared.reason}`)
    // **The refusal is recorded with its reason** (E1's promise), so it is
    // not only on the screen: a refusal that was written nowhere is a
    // refusal nobody can read.
    if (input.log !== undefined) {
      await input.log({
        at: new Date().toISOString(),
        kind: 'refused',
        label: 'the plan',
        reason: prepared.reason,
      })
    }
    return { exitCode: HEADLESS_EXIT.refused, lines }
  }

  const plan = prepared.plan

  lines.push(`plan: ${plan.steps.length} step(s), made by the ${plan.plannerMode} planner`)
  // **Which path this is, in the reader's own words** — so a typo in the
  // operator's environment is visible in the output and not only in the
  // refusal nobody saw.
  lines.push(
    prepared.mode === 'scripted'
      ? `the model path is off — ${prepared.reason}`
      : `the model path is on — ${prepared.reason}`,
  )
  // **Every repair is shown.** A repair a person cannot see is a change to
  // the plan that nobody approved.
  for (const repair of prepared.repaired) {
    lines.push(`  repaired: ${repair}`)
  }

  // **The ceiling is shown** (D-068 §7) — the one the plan carries by
  // default, or the one the person stated with `--covers`. **A ceiling a
  // person cannot see is not a ceiling**, and the default can never be
  // raised silently: it is the plan's own strongest risk unless somebody
  // says otherwise.
  const ceiling = ceilingFor(plan, options.covers)
  lines.push(
    ceiling.ok
      ? `risk ceiling: ${ceiling.ceiling}${ceiling.stated ? ' — stated by the person' : ' — the plan\'s own strongest risk'}`
      : `risk ceiling: refused — ${ceiling.reason}`,
  )

  if (plan.steps.length === 0) {
    lines.push('the project declared no command the extension may run, so there is nothing to verify.')
    for (const refused of plan.refused) {
      lines.push(`  refused: ${refused.label} — ${refused.reason}`)
    }
    return { exitCode: HEADLESS_EXIT.analysisFailed, lines }
  }

  lines.push('the plan, and what each step may do:')
  for (const step of plan.steps) {
    if (step.kind === 'command') {
      lines.push(`  [${step.id}] ${step.label}  (${step.risk}) — ${step.reason}`)
    } else {
      lines.push(`  [${step.id}] check for "${step.label}" — ${step.reason}`)
    }
  }
  for (const refused of plan.refused) {
    lines.push(`  refused: ${refused.label} — ${refused.reason}`)
  }

  // --- the risk hypotheses (E3-T3) --------------------------------------------
  //
  // **They are the model's guesses, and they are not findings.** So they are
  // printed as a separate thing, with their own line, and the words *guess*
  // are on the page — a reader who saw them in the table of the steps would
  // read them as steps that failed.
  //
  // **And when there are none, the reason is printed.** A run that asked
  // nobody must never look like a run that asked and was told "nothing is
  // wrong".
  const runId = `run-${Date.now()}`

  const hypotheses: readonly StoredHypothesis[] = prepared.hypotheses.ok
    ? hypothesisRows(runId, prepared.hypotheses.hypotheses)
    : []
  const hypothesesReason = prepared.hypotheses.ok ? undefined : prepared.hypotheses.reason

  if (prepared.hypotheses.ok) {
    lines.push(
      `risk hypotheses: ${prepared.hypotheses.hypotheses.length}, ranked — they are guesses about what could break, and they are not findings`,
    )
    for (const hypothesis of prepared.hypotheses.hypotheses) {
      const where =
        hypothesis.evidenceSymbol === undefined
          ? hypothesis.evidencePath
          : `${hypothesis.evidencePath} — ${hypothesis.evidenceSymbol}`
      lines.push(`  [${hypothesis.rank}] ${hypothesis.reason}`)
      lines.push(`      in ${where}`)
      if (hypothesis.addressesStepId !== undefined) {
        lines.push(`      shown by ${hypothesis.addressesStepId}`)
      }
      for (const unknown of hypothesis.unknowns) {
        lines.push(`      does not know: ${unknown}`)
      }
    }
  } else {
    lines.push(`risk hypotheses: none — ${prepared.hypotheses.reason}`)
  }

  if (options.approve === undefined || options.approve.trim() === '') {
    lines.push('nothing ran: nobody approved the plan, and nothing runs without a yes.')
    return { exitCode: HEADLESS_EXIT.refused, lines }
  }

  lines.push(`approved by ${options.approve}`)

  // **The plan is checked again before it runs** (E3-T4).
  //
  // The factory made the plan whole before it was shown, and the runner
  // checks it again — because a plan that still needs a repair is a plan
  // that **changed after the person said yes**. So the runner refuses it,
  // and the refusal is **printed and recorded**: a refusal nobody can read
  // is a refusal nobody can act on.
  let verification: VerificationRun
  try {
    verification = await verifyProject({
      runId,
      project,
      workspaceRoot: options.cwd,
      approve: options.approve,
      ...(ceiling.ok ? { covers: ceiling.ceiling } : {}),
      plan,
      ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
      // **The reader, so the project's script can be re-checked at the spawn**
      // (E3-T8). Without it a script-bound command would be refused — and the
      // headless journey would refuse every command the project declared.
      readFile: input.readFile,
      ...(options.probe === undefined ? {} : { probe: options.probe }),
      ...(options.writeOutput === undefined ? {} : { writeOutput: options.writeOutput }),
      ...(hypothesesReason === undefined ? {} : { hypothesesReason }),
      hypotheses,
    })
  } catch (error) {
    if (!(error instanceof NotWholePlanError)) throw error
    lines.push(`refused: ${error.message}`)
    if (input.log !== undefined) {
      await input.log({
        at: new Date().toISOString(),
        kind: 'refused',
        label: 'the plan',
        reason: error.message,
      })
    }
    return { exitCode: HEADLESS_EXIT.refused, lines }
  }

  if (options.records !== undefined) {
    await options.records({
      run: verification.run,
      steps: verification.steps,
      evidence: verification.evidence,
      hypotheses: verification.hypotheses,
    })
  }

  const report = verification.report
  lines.push(
    options.format === 'json'
      ? toJson(report)
      : toMarkdown(report),
  )

  return {
    exitCode: exitCodeForReport(report),
    lines,
    verification: {
      run: verification.run,
      steps: verification.steps,
      evidence: verification.evidence,
      hypotheses: verification.hypotheses,
      report,
    },
  }
}
