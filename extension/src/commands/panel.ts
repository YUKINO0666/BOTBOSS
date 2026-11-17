import type { DiffScope, GitRunner } from '../core/git/diff-reader'
import { readDiff } from '../core/git/diff-reader'
import { analyzeImpact } from '../core/impact/radius'
import type { FileProbe } from '../core/evidence/collector'
import type { SpawnRunner } from '../core/execution/executor'
import type { RiskClass } from '../core/planning/command-policy'
import type { SecretFileReader } from '../core/project/env-secrets'
import type { FileReader, ProjectProfile } from '../core/project/detector'
import { detectProject } from '../core/project/detector'
import type { ChangeShape } from '../core/reports/fix-prompt'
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
  /** The project's root. */
  readonly workspaceRoot: string
  /** How a file is read. */
  readonly readFile: FileReader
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
  const project: ProjectProfile = await detectProject({
    root: input.workspaceRoot,
    readFile: input.readFile,
  })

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
        changed: diff.files.map((file) => file.path),
        readFile: input.readFile,
      })
      reading = { diff, impact }
    }
    return reading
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
    // so, which is the honest answer.
    ...(await changeShape(readChange)),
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
  } satisfies ResultMessage)
}

/**
 * The change's shape, when the change could be read.
 *
 * **Absent when it could not be read** — and then the fix prompt says so,
 * which is the honest answer. A prompt that quietly carried no diff context
 * would look like a prompt about a change that was not there.
 */
async function changeShape(
  readChange: () => Promise<{
    readonly diff: Awaited<ReturnType<typeof readDiff>>
    readonly impact: Awaited<ReturnType<typeof analyzeImpact>>
  }>,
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
      },
    }
  } catch {
    return {}
  }
}
