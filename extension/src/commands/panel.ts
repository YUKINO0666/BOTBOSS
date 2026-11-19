import path from 'node:path'

import type { DiffScope, GitRunner } from '../core/git/diff-reader'
import { readDiff, readRepositoryRoot } from '../core/git/diff-reader'
import { analyzeImpact } from '../core/impact/radius'
import { describeDiscovery, type Discovery } from '../core/impact/dependents'
import type { FileProbe } from '../core/evidence/collector'
import type { SpawnRunner } from '../core/execution/executor'
import type { RiskClass } from '../core/planning/command-policy'
import type { SecretFileReader } from '../core/project/env-secrets'
import type { FileReader, ProjectProfile } from '../core/project/detector'
import { analyseWorkspace, type PackageChoice } from '../core/project/context'
import {
  detectWorkspace,
  packageForChange,
  type DirectoryReader,
} from '../core/project/workspace'
import type { ChangeShape } from '../core/reports/fix-prompt'
import { LIMITATION_KINDS, LIMITATION_LABELS, NOTHING_WAS_NOT_CHECKED } from '../core/reports/limitations'
import type { RunLogWriter } from '../core/run-log'
import { ceilingFor, prepareJourney } from '../core/run/journey'
import { verifyProject } from '../core/run/verification-run'
import type { OutputWriter } from '../core/run/plan-runner'
import { hypothesisRows } from '../core/run/hypothesis-rows'
import type {
  StoredEvidence,
  StoredHypothesis,
  StoredRun,
  StoredStep,
} from '../store/records'
import type { ArenaPanel, PanelApproval } from '../ui/panel'

/**
 * The bridge (E3-T6).
 *
 * > the **arena panel** — the plan, the approval, the statuses, the evidence.
 *
 * ## What this module is
 *
 * **The bridge between the core and the panel.** The panel is a surface and
 * the core is the brain, and neither may know the other: the panel does not
 * import the core (the lint rule says so), and the core does not import the
 * editor (its own rule says so). So this module sits between them, moves
 * **plain data** across, and asks the core the questions the panel's answers
 * raise.
 *
 * ## The order, and it is the order of the product
 *
 * 1. **Read the project** and the change.
 * 2. **Choose the planner** — once, from the environment, through the
 *    journey (E3-T7). **A refusal stops everything**, and the panel says
 *    why.
 * 3. **Show the plan** — the steps, what each may do and why, the commands
 *    that were refused, the risk hypotheses, and **the ceiling the plan
 *    carries by default**.
 * 4. **Ask** — the person states the ceiling and types their name. **Nothing
 *    runs until they do.**
 * 5. **Run** — what was approved, and nothing else (the executor asks the
 *    gate again before it spawns).
 * 6. **Report** — the report's own words: the statuses, the evidence, the
 *    finding, and the **fix prompt**.
 *
 * ## The ceiling is chosen in one place
 *
 * **The panel's control and the headless's `--covers` are two doors into
 * `ceilingFor`** (D-068 §7) — the same function, so the two cannot drift.
 * The panel **shows** the default before it asks, because a ceiling nobody
 * can see is not a ceiling.
 */

/** What the panel is told about the plan. */
export type PlanMessage = {
  readonly type: 'plan'
  readonly projectRoot: string
  /**
   * **The packages this workspace has** (E4-T1) — each with its own root.
   *
   * **They are listed so a reader can see which one the plan is for** ✅ —
   * and the chosen one is named beside them ✅.
   */
  readonly packages: readonly { readonly root: string; readonly name?: string }[]
  /** The package the plan is for — the change's, unless the person chose. */
  readonly packageRoot?: string
  /**
   * **The tests that read this change** (E4-T2) — and the sentence that says
   * what the discovery found ✅.
   *
   * **Absent when the discovery did not run** ✅ — and then the panel says
   * nothing about tests ✅.
   */
  readonly discovery?: {
    readonly tests: readonly string[]
    readonly complete: boolean
    readonly unknown: boolean
    readonly phrase: string
  }
  readonly plannerMode: string
  readonly reason: string
  readonly repaired: readonly string[]
  readonly steps: readonly {
    readonly label: string
    readonly kind: string
    readonly risk?: string
    readonly reason: string
    readonly binding?: string
  }[]
  readonly refused: readonly { readonly label: string; readonly reason: string }[]
  readonly hypotheses: readonly {
    readonly rank: number
    readonly reason: string
    readonly evidencePath: string
  }[]
  readonly hypothesesReason?: string
  /** The ceilings a person may state. */
  readonly ceilings: readonly string[]
  /** The ceiling the plan carries by default. */
  readonly defaultCeiling: string
}

/** What the panel is told about the result. */
export type ResultMessage = {
  readonly type: 'result'
  readonly statusLabel: string
  readonly statusPhrase: string
  readonly plannerMode: string
  readonly approvedBy?: string
  readonly durationMs: number
  /** Every status, so a zero is visible. */
  readonly countStatuses: readonly string[]
  readonly counts: Readonly<Record<string, number>>
  readonly steps: readonly {
    readonly label: string
    readonly status: string
    readonly statusLabel: string
    readonly reason: string
    readonly detail: string
    /** The directory the command ran in — the package it belongs to (E4-T1). */
    readonly cwd?: string
  }[]
  readonly evidence: readonly {
    readonly kind: string
    readonly reference: string
    readonly bytes: number
    readonly truncated: boolean
  }[]
  readonly finding?: {
    readonly title: string
    readonly detail: string
    readonly expectedBehavior: string
    readonly actualBehavior: string
    readonly classification: string
    readonly confidence: number
  }
  readonly fixPrompts: readonly {
    readonly stepId: string
    readonly label: string
    readonly text: string
  }[]
  readonly fixPromptRefusals: readonly {
    readonly stepId: string
    readonly label: string
    readonly reason: string
  }[]
  /** The tests that read this change, when the discovery ran (E4-T2). */
  readonly discovery?: {
    readonly tests: readonly string[]
    readonly complete: boolean
    readonly unknown: boolean
    readonly phrase: string
  }
  /**
   * **The limitations** (E5-T1) — everything that was **not** checked.
   *
   * **Always there** — an empty list is a fact, and a missing field is not.
   */
  readonly limitations: readonly {
    readonly kind: string
    readonly label: string
    readonly subject: string
    readonly reason: string
    readonly unknowns?: readonly string[]
  }[]
  /** How many limitations of each kind — all six, so a zero is visible. */
  readonly limitationCounts: readonly { readonly kind: string; readonly label: string; readonly count: number }[]
  /**
   * **The sentence for the empty case** (D-122) — the core's own words.
   *
   * **It travels as data**, because the panel may not import the core and
   * **writes no words of its own**: a panel that wrote "nothing was
   * skipped" beside the report's own sentence would be a second answer.
   */
  readonly limitationsNote: string
}

/** What the panel is told when nothing may run. */
export type RefusalMessage = {
  readonly type: 'refusal'
  readonly reason: string
}

/** The bridge's seams — the same ones the headless journey takes. */
export type PanelBridgeInput = {
  /** The panel to talk to. */
  readonly panel: ArenaPanel
  /** The project's root — the checkout's identity, and the history's key. */
  readonly workspaceRoot: string
  /**
   * **The other roots**, when the editor opened several folders (E4-T1).
   *
   * **Each root is a workspace of its own** ✅ — and each may hold packages
   * ✅. The first root is the checkout the run belongs to ✅.
   */
  readonly workspaceRoots?: readonly string[]
  /** How a file is read. */
  readonly readFile: FileReader
  /** How a directory is listed — how the workspace's packages are found. */
  readonly listDirectory?: DirectoryReader
  /**
   * **How the person chooses the package** (E4-T1).
   *
   * **The change decides, and the person may say otherwise** ✅ — so the
   * picker is given the packages and the one the change chose ✅, and
   * choosing nothing keeps the change's answer ✅.
   */
  readonly choosePackage?: (input: {
    readonly packages: readonly PackageChoice[]
    readonly defaultRoot: string | undefined
  }) => Promise<string | undefined>
  /** How git is run. */
  readonly git: GitRunner
  /** How the change is read — the model's and the fix prompt's. */
  readonly scope?: DiffScope
  /** How a process is spawned. */
  readonly spawn?: SpawnRunner
  /** How a path is measured. */
  readonly probe?: FileProbe
  /** How the output is written down. */
  readonly writeOutput?: OutputWriter
  /** Where the run's records are written. */
  readonly records?: (rows: {
    readonly run: StoredRun
    readonly steps: readonly StoredStep[]
    readonly evidence: readonly StoredEvidence[]
    readonly hypotheses: readonly StoredHypothesis[]
  }) => Promise<void>
  /** How the project's own secret files are read — the model path's only. */
  readonly readSecretFile?: SecretFileReader
  /** The environment to read. */
  readonly env?: Record<string, string | undefined>
  /** Where the decisions are recorded. */
  readonly log?: RunLogWriter
}

/**
 * The bridge's journey.
 *
 * **It returns when the panel is closed or the run is over** — the person
 * drives it, and the bridge keeps the plan in its hand until they answer.
 */
export async function runPanelBridge(input: PanelBridgeInput): Promise<void> {
  const roots = input.workspaceRoots ?? [input.workspaceRoot]
  const listDirectory: DirectoryReader = input.listDirectory ?? (async () => [])

  // **The workspace, and the packages in it** (E4-T1) — each package is its
  // own project, with its own commands.
  const workspace = await detectWorkspace({
    roots,
    readFile: input.readFile,
    listDirectory,
  })

  // **The repository's own root** — so the changed paths are right even when
  // the folder the editor opened is a subdirectory of the repository (E4-T1).
  const repositoryRoot = await readRepositoryRoot({
    cwd: input.workspaceRoot,
    runner: input.git,
  })
  const base = repositoryRoot ?? input.workspaceRoot

  // **One reading of the change**, for the model path and for the fix
  // prompt's shape — and a working tree can move between two readings, so
  // two answers to one question would be two answers about two changes.
  let reading: { readonly diff: Awaited<ReturnType<typeof readDiff>>; readonly impact: Awaited<ReturnType<typeof analyzeImpact>> } | undefined
  const readChange = async () => {
    if (reading === undefined) {
      const diff = await readDiff({
        cwd: input.workspaceRoot,
        scope: input.scope ?? 'working-tree',
        runner: input.git,
      })
      const impact = await analyzeImpact({
        root: input.workspaceRoot,
        changed: diff.files.map((file) =>
          path.relative(input.workspaceRoot, path.join(base, file.path)),
        ),
        readFile: input.readFile,
      })
      reading = { diff, impact }
    }
    return reading
  }

  // **The changed files, absolute** — the packages' roots are absolute, and a
  // path that could be two different things cannot be compared.
  //
  // **A change that could not be read is no change, not a wrong one** — the
  // model path asks again later and refuses in its own words ✅.
  const changedFilesOf = async (): Promise<readonly string[]> => {
    try {
      const { diff } = await readChange()
      return diff.files.map((file) => path.join(base, file.path))
    } catch {
      return []
    }
  }
  const changedFiles = await changedFilesOf()

  // **The change decides the package** (E4-T1) — the nearest package that
  // holds it — and the person may say otherwise ✅.
  const primary = packageForChange(workspace, changedFiles)
  const choices: PackageChoice[] = workspace.packages.map((entry) => ({
    root: entry.root,
    name: entry.name,
  }))

  let chosenRoot: string | undefined
  if (choices.length > 1 && input.choosePackage !== undefined) {
    chosenRoot = await input.choosePackage({
      packages: choices,
      defaultRoot: primary?.root,
    })
  }

  const context = await analyseWorkspace({
    workspace,
    changedFiles,
    ...(chosenRoot === undefined ? {} : { chosenPackageRoot: chosenRoot }),
    readFile: input.readFile,
    listDirectory,
  })

  const project: ProjectProfile | undefined = context.chosen?.project

  if (project === undefined) {
    // **No package, no plan** — and the reason is the core's own words ✅.
    const reason =
      context.refusal ??
      'this workspace has no package the extension could read, and there is nothing to run for'
    input.panel.post({ type: 'refusal', reason } satisfies RefusalMessage)
    if (input.log !== undefined) {
      await input.log({
        at: new Date().toISOString(),
        kind: 'refused',
        label: 'the plan',
        reason,
      })
    }
    return
  }

  const prepared = await prepareJourney({
    project,
    workspaceRoot: input.workspaceRoot,
    ...(input.env === undefined ? {} : { env: input.env }),
    readChange,
    ...(input.readSecretFile === undefined ? {} : { readSecretFile: input.readSecretFile }),
  })

  if (!prepared.ok) {
    // **The refusal stops everything** — and it is shown, with its reason.
    input.panel.post({ type: 'refusal', reason: prepared.reason } satisfies RefusalMessage)
    if (input.log !== undefined) {
      await input.log({
        at: new Date().toISOString(),
        kind: 'refused',
        label: 'the plan',
        reason: prepared.reason,
      })
    }
    return
  }

  const plan = prepared.plan

  // **The ceiling the plan carries by default** — shown before it is asked
  // (D-068 §7), and chosen in one place: `ceilingFor`.
  const defaultCeiling = ceilingFor(plan, undefined)

  input.panel.post({
    type: 'plan',
    projectRoot: project.root,
    // **The packages, and the one this plan is for** (E4-T1) — so a reader
    // sees which package's commands are about to run ✅.
    packages: context.packages.map((entry) => ({
      root: entry.root,
      ...(entry.name === undefined ? {} : { name: entry.name }),
    })),
    packageRoot: context.chosen?.root,
    // **The discovery** (E4-T2) — and its absence is absence ✅.
    ...(context.discovery === undefined
      ? {}
      : { discovery: describeDiscoveryShape(context.discovery) }),
    plannerMode: plan.plannerMode,
    reason: prepared.reason,
    repaired: prepared.repaired,
    steps: plan.steps.map((step) => ({
      label: step.label,
      kind: step.kind,
      ...(step.kind === 'command' ? { risk: step.risk } : {}),
      reason: step.reason,
      ...(step.kind === 'command'
        ? { binding: step.binding.kind === 'script' ? step.binding.file : 'argv' }
        : {}),
    })),
    refused: plan.refused.map((entry) => ({ label: entry.label, reason: entry.reason })),
    hypotheses: prepared.hypotheses.ok
      ? prepared.hypotheses.hypotheses.map((hypothesis) => ({
          rank: hypothesis.rank,
          reason: hypothesis.reason,
          evidencePath: hypothesis.evidencePath,
        }))
      : [],
    ...(prepared.hypotheses.ok ? {} : { hypothesesReason: prepared.hypotheses.reason }),
    ceilings: ['read', 'write', 'destructive'],
    defaultCeiling: defaultCeiling.ok ? defaultCeiling.ceiling : 'read',
  } satisfies PlanMessage)

  // **Wait for the person.** The panel sends one message that means "yes":
  // a name, and the ceiling they approve the plan under. **The panel judges
  // what an approval is** — the bridge does not ask the same question again.
  const approved = await new Promise<PanelApproval | undefined>((resolve) => {
    input.panel.onApprove((approval) => resolve(approval))
  })

  if (approved === undefined) return

  // **The ceiling is judged** — and a ceiling that is not a risk class is
  // refused with its reason, before anything runs.
  const chosen = ceilingFor(plan, approved.ceiling as RiskClass)
  if (!chosen.ok) {
    input.panel.post({ type: 'refusal', reason: chosen.reason } satisfies RefusalMessage)
    return
  }

  const runId = `run-${Date.now()}`

  const verification = await verifyProject({
    runId,
    project,
    workspaceRoot: input.workspaceRoot,
    approve: approved.name,
    covers: chosen.ceiling,
    plan,
    ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
    readFile: input.readFile,
    ...(input.probe === undefined ? {} : { probe: input.probe }),
    ...(input.writeOutput === undefined ? {} : { writeOutput: input.writeOutput }),
    // **The change's shape**, for the fix prompt — when the change could be
    // read at all. A change that could not be read leaves the prompt saying
    // so, which is the honest answer. **The discovery rides with it** (E4-T2).
    ...(await changeShape(readChange, context.discovery)),
    ...(prepared.hypotheses.ok
      ? {}
      : { hypothesesReason: prepared.hypotheses.reason }),
    // **The hypotheses are rows**, like everything else — and the report's
    // finding still comes only from the steps.
    hypotheses: prepared.hypotheses.ok
      ? hypothesisRows(runId, prepared.hypotheses.hypotheses)
      : [],
  })

  if (input.records !== undefined) {
    await input.records({
      run: verification.run,
      steps: verification.steps,
      evidence: verification.evidence,
      hypotheses: verification.hypotheses,
    })
  }

  const report = verification.report

  input.panel.post({
    type: 'result',
    statusLabel: report.statusLabel,
    statusPhrase: report.statusPhrase,
    plannerMode: report.plannerMode,
    ...(report.approvedBy === undefined ? {} : { approvedBy: report.approvedBy }),
    durationMs: report.durationMs,
    countStatuses: Object.keys(report.counts),
    counts: report.counts,
    steps: report.steps.map((step) => ({
      label: step.label,
      status: step.status,
      statusLabel: step.statusLabel,
      reason: step.reason,
      detail: step.detail,
      ...(step.cwd === undefined ? {} : { cwd: step.cwd }),
    })),
    evidence: report.evidence.map((item) => ({
      kind: item.kind,
      reference: item.reference,
      bytes: item.bytes,
      truncated: item.truncated,
    })),
    ...(report.finding === undefined
      ? {}
      : {
          finding: {
            title: report.finding.title,
            detail: report.finding.detail,
            expectedBehavior: report.finding.expectedBehavior,
            actualBehavior: report.finding.actualBehavior,
            classification: report.finding.classification,
            confidence: report.finding.confidence,
          },
        }),
    fixPrompts: report.fixPrompts.map((prompt) => ({
      stepId: prompt.stepId,
      label: prompt.label,
      text: prompt.text,
    })),
    fixPromptRefusals: report.fixPromptRefusals.map((refusal) => ({
      stepId: refusal.stepId,
      label: refusal.label,
      reason: refusal.reason,
    })),
    // **The discovery** (E4-T2) — the report's own words ✅.
    ...(report.discovery === undefined ? {} : { discovery: report.discovery }),
    // **The limitations** (E5-T1) — the list and the counts ✅, and the
    // **labels** travel with them ✅ so the panel writes no word of its own.
    limitations: report.limitations.map((limitation) => ({
      kind: limitation.kind,
      label: LIMITATION_LABELS[limitation.kind] ?? limitation.kind,
      subject: limitation.subject,
      reason: limitation.reason,
      ...(limitation.unknowns === undefined ? {} : { unknowns: limitation.unknowns }),
    })),
    limitationCounts: LIMITATION_KINDS.map((kind) => ({
      kind,
      label: LIMITATION_LABELS[kind],
      count: report.limitationCounts[kind],
    })),
    // **The empty case's sentence** — the core's own words, carried as data ✅.
    limitationsNote: NOTHING_WAS_NOT_CHECKED,
  } satisfies ResultMessage)
}

/**
 * The change's shape, when the change could be read.
 *
 * **Absent when it could not be read** — and then the fix prompt says so,
 * which is the honest answer. A prompt that quietly carried no diff context
 * would look like a prompt about a change that was not there.
 *
 * **The discovery rides with it** (E4-T2) — because *"the tests that read this
 * change"* is a fact **about the change** ✅, and it is absent when the
 * discovery did not run ✅.
 */
async function changeShape(
  readChange: () => Promise<{
    readonly diff: Awaited<ReturnType<typeof readDiff>>
    readonly impact: Awaited<ReturnType<typeof analyzeImpact>>
  }>,
  discovery: Discovery | undefined,
): Promise<{ change?: ChangeShape }> {
  try {
    const { diff } = await readChange()
    return {
      change: {
        files: diff.files.map((file) => ({
          path: file.path,
          kind: file.kind,
          additions: file.additions,
          deletions: file.deletions,
          symbols: file.symbols,
        })),
        ...(discovery === undefined ? {} : { discovery }),
      },
    }
  } catch {
    return {}
  }
}

/**
 * The discovery, as the panel and the report show it.
 *
 * **The facts and the sentence** ✅ — and the sentence is the discovery's
 * own words ✅, so the panel, the report and the export cannot disagree ✅.
 */
function describeDiscoveryShape(discovery: Discovery): {
  readonly tests: readonly string[]
  readonly complete: boolean
  readonly unknown: boolean
  readonly phrase: string
} {
  return {
    tests: discovery.tests,
    complete: discovery.complete,
    unknown: discovery.unknown,
    phrase: describeDiscovery(discovery),
  }
}
