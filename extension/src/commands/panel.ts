import type { DiffScope, GitRunner } from '../core/git/diff-reader'
import type { FileProbe } from '../core/evidence/collector'
import type { SpawnRunner } from '../core/execution/executor'
import type { RiskClass } from '../core/planning/command-policy'
import type { SecretFileReader } from '../core/project/env-secrets'
import type { FileReader } from '../core/project/detector'
import type { DirectoryReader } from '../core/project/workspace'
import type { PackageChoice } from '../core/project/context'
import { LIMITATION_KINDS, LIMITATION_LABELS, NOTHING_WAS_NOT_CHECKED } from '../core/reports/limitations'
import type { RunLogWriter } from '../core/run-log'
import {
  journeyCeiling,
  prepareVerificationJourney,
  runVerificationJourney,
  describeDiscoveryShape,
} from '../core/run/verification-journey'
import type { OutputWriter } from '../core/run/plan-runner'
import type {
  StoredEvidence,
  StoredHypothesis,
  StoredRun,
  StoredStep,
} from '../store/records'
import type { ArenaPanel, PanelApproval } from '../ui/panel'

/**
 * The bridge (E3-T6, E6-T1).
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
 *    finding, the **limitations** (E5), and the **fix prompt**.
 *
 * ## The journey is **one** (E6-T1)
 *
 * **This module does not walk the journey — it opens the door to it** ✅ ✅.
 * The headless's `verify` mode comes through the **same** journey ✅, so the
 * records they leave are the same rows ✅ ✅ — and a second implementation of
 * the consent boundary would be a second boundary ✅, and the one nobody
 * audits ✅ ✅.
 *
 * ## The ceiling is chosen in one place
 *
 * **The panel's control and the headless's `--covers` are two doors into
 * `journeyCeiling`** (D-068 §7) — the same function, so the two cannot
 * drift. The panel **shows** the default before it asks, because a ceiling
 * nobody can see is not a ceiling.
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
  readonly limitationCounts: readonly {
    readonly kind: string
    readonly label: string
    readonly count: number
  }[]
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
  /**
   * The run's own id.
   *
   * **The caller's** ✅ ✅ — so the same run through the panel and through
   * the headless leaves the **same rows** ✅ ✅ ✅ (E6-T1's exit criterion
   * ✅), and a caller that names the run owns its name ✅ ✅.
   */
  readonly runId?: string
  /**
   * The clock — so a test can hold the timestamps ✅ ✅.
   *
   * **Given, not read** ✅ ✅ — so two doors can leave the same run ✅ ✅.
   */
  readonly now?: () => number
}

/**
 * The bridge's journey.
 *
 * **It returns when the panel is closed or the run is over** — the person
 * drives it, and the bridge keeps the plan in its hand until they answer.
 */
export async function runPanelBridge(input: PanelBridgeInput): Promise<void> {
  // **The journey** (E6-T1) — the same one the headless walks ✅ ✅.
  //
  // **A preparation that breaks must say so on the panel** ✅ ✅ — the
  // panel would otherwise be **empty** ✅ ✅, and an empty panel says
  // nothing about why ✅ ✅.
  let preparation: Awaited<ReturnType<typeof prepareVerificationJourney>>
  try {
    preparation = await prepareVerificationJourney({
      workspaceRoot: input.workspaceRoot,
      ...(input.workspaceRoots === undefined
        ? {}
        : { workspaceRoots: input.workspaceRoots }),
      readFile: input.readFile,
      ...(input.listDirectory === undefined ? {} : { listDirectory: input.listDirectory }),
      git: input.git,
      ...(input.scope === undefined ? {} : { scope: input.scope }),
      ...(input.choosePackage === undefined
        ? {}
        : { choosePackage: input.choosePackage }),
      ...(input.env === undefined ? {} : { env: input.env }),
      ...(input.readSecretFile === undefined
        ? {}
        : { readSecretFile: input.readSecretFile }),
      ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
      ...(input.probe === undefined ? {} : { probe: input.probe }),
      ...(input.writeOutput === undefined ? {} : { writeOutput: input.writeOutput }),
      ...(input.now === undefined ? {} : { now: input.now }),
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    input.panel.post({ type: 'refusal', reason } satisfies RefusalMessage)
    await logRefusal(input.log, reason)
    return
  }

  if (!preparation.ok) {
    // **No package, no plan** — and the reason is the core's own words ✅.
    input.panel.post({ type: 'refusal', reason: preparation.reason } satisfies RefusalMessage)
    await logRefusal(input.log, preparation.reason)
    return
  }

  const plan = preparation.plan

  // **The ceiling the plan carries by default** — shown before it is asked
  // (D-068 §7), and chosen in one place: `journeyCeiling`.
  const defaultCeiling = journeyCeiling(plan, undefined)

  input.panel.post({
    type: 'plan',
    projectRoot: preparation.project.root,
    // **The packages, and the one this plan is for** (E4-T1) — so a reader
    // sees which package's commands are about to run ✅.
    packages: preparation.packages,
    ...(preparation.packageRoot === undefined
      ? {}
      : { packageRoot: preparation.packageRoot }),
    // **The discovery** (E4-T2) — and its absence is absence ✅.
    ...(preparation.discovery === undefined
      ? {}
      : { discovery: describeDiscoveryShape(preparation.discovery) }),
    plannerMode: plan.plannerMode,
    reason: preparation.reason,
    repaired: preparation.repaired,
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
    hypotheses: preparation.hypotheses.ok
      ? preparation.hypotheses.hypotheses.map((hypothesis) => ({
          rank: hypothesis.rank,
          reason: hypothesis.reason,
          evidencePath: hypothesis.evidencePath,
        }))
      : [],
    ...(preparation.hypotheses.ok
      ? {}
      : { hypothesesReason: preparation.hypotheses.reason }),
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
  const chosen = journeyCeiling(plan, approved.ceiling as RiskClass)
  if (!chosen.ok) {
    input.panel.post({ type: 'refusal', reason: chosen.reason } satisfies RefusalMessage)
    return
  }

  const runId = input.runId ?? `run-${Date.now()}`

  // **A journey that breaks must say so on the panel** ✅ ✅ — and this is
  // **what the rehearsal found** ✅ ✅: the records could not be written ✅
  // (the step's row id collided with the earlier run's ✅ ✅), the write
  // threw ✅, and the **panel kept showing the plan** ✅ ✅ — so the person
  // was looking at a plan that would never run ✅ ✅, with no word about it
  // ✅ ✅. The console had the reason ✅; the **screen** had nothing ✅ ✅.
  //
  // **So the reason is caught here and posted** ✅ ✅ — and the panel's own
  // refusal is what the person reads ✅ ✅.
  let outcome: Awaited<ReturnType<typeof runVerificationJourney>>
  try {
    outcome = await runVerificationJourney({
      preparation,
      journey: {
        workspaceRoot: input.workspaceRoot,
        readFile: input.readFile,
        git: input.git,
        ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
        ...(input.probe === undefined ? {} : { probe: input.probe }),
        ...(input.writeOutput === undefined ? {} : { writeOutput: input.writeOutput }),
        ...(input.now === undefined ? {} : { now: input.now }),
      },
      runId,
      approve: approved.name,
      covers: chosen.ceiling,
      ...(input.records === undefined ? {} : { records: input.records }),
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    input.panel.post({ type: 'refusal', reason } satisfies RefusalMessage)
    await logRefusal(input.log, reason)
    return
  }

  if (!outcome.ok) {
    input.panel.post({ type: 'refusal', reason: outcome.reason } satisfies RefusalMessage)
    await logRefusal(input.log, outcome.reason)
    return
  }

  const report = outcome.report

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
 * A refusal, recorded with its reason.
 *
 * **A refusal that was written nowhere is a refusal nobody can read** ✅.
 */
async function logRefusal(log: RunLogWriter | undefined, reason: string): Promise<void> {
  if (log === undefined) return
  await log({
    at: new Date().toISOString(),
    kind: 'refused',
    label: 'the plan',
    reason,
  })
}
