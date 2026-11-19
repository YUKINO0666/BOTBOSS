import path from 'node:path'

import type { SpawnRunner } from '../execution/executor'
import type { FileProbe } from '../evidence/collector'
import type { DiffScope, GitRunner } from '../git/diff-reader'
import { readDiff, readRepositoryRoot } from '../git/diff-reader'
import { analyzeImpact } from '../impact/radius'
import { describeDiscovery, type Discovery } from '../impact/dependents'
import type { RiskClass } from '../planning/command-policy'
import type { HypothesesChoice } from '../planning/planner-factory'
import type { TestPlan } from '../planning/plan'
import type { FileReader, ProjectProfile } from '../project/detector'
import type { SecretFileReader } from '../project/env-secrets'
import { analyseWorkspace, type PackageChoice } from '../project/context'
import {
  detectWorkspace,
  packageForChange,
  type DirectoryReader,
} from '../project/workspace'
import type { ChangeShape } from '../reports/fix-prompt'
import type { RunReport } from '../reports/build-report'
import type {
  StoredEvidence,
  StoredHypothesis,
  StoredRun,
  StoredStep,
} from '../../store/records'

import { ceilingFor } from './journey'
import { executor, planner } from '../facade'
import { hypothesisRows } from './hypothesis-rows'
import type { OutputWriter } from './plan-runner'
import { NotWholePlanError } from './verification-run'

/**
 * The verification journey (E6-T1).
 *
 * > **One journey, two doors** — the editor's panel and the headless CLI
 * > walk the **same** path, and the records they leave are the same rows.
 *
 * ## Why this module exists, and what it is not
 *
 * The panel's bridge and the headless's verify mode were **two journeys**:
 * the panel knew about workspaces, packages and the discovery ✅, and the
 * headless did not ✅ — so the two produced **different records for the same
 * project** ✅ ✅, and the extension's exit criterion (*"the core runs
 * headless and produces byte-identical records to the same run inside VS
 * Code"*) could not be met ✅ ✅.
 *
 * **A copy is not a second answer** — and two journeys held to each other
 * only by a test would drift the moment the test was not run ✅ ✅. So the
 * journey is **one function** ✅, and the two doors are **the doors** ✅ —
 * what differs between them is only **who is asked and where the answer
 * goes** ✅ ✅.
 *
 * ## The two phases, and why there are two
 *
 * The plan is **shown before it is approved** ✅ — so the journey has a seam
 * in the middle ✅:
 *
 * 1. **Prepare** — read the workspace ✅, read the change ✅, choose the
 *    planner ✅, make the plan ✅. **Nothing runs** ✅.
 * 2. **Run** — take the plan and the person's approval ✅, run what was
 *    approved ✅, gather the evidence ✅, judge every step ✅, and produce the
 *    **records** ✅ ✅.
 *
 * The panel shows the plan between the two ✅ and asks the person ✅; the
 * headless prints it ✅ and asks through `--approve` ✅ ✅.
 *
 * ## The change is read **once**
 *
 * **A working tree can move between two readings** ✅ — and two answers to
 * one question would be two answers about two changes ✅ ✅. So the reading is
 * made **once** and kept ✅ ✅.
 */

/** What the journey needs to know about the workspace. */
export type JourneyInput = {
  /** The checkout's root — the history's key. */
  readonly workspaceRoot: string
  /** The other roots, when the editor opened several folders. */
  readonly workspaceRoots?: readonly string[]
  /** How a file is read. */
  readonly readFile: FileReader
  /** How a directory is listed — how the workspace's packages are found. */
  readonly listDirectory?: DirectoryReader
  /** How git is run. */
  readonly git: GitRunner
  /** Which changes to read. */
  readonly scope?: DiffScope
  /** The two commits, when the scope is a range. */
  readonly range?: { readonly from: string; readonly to: string }
  /**
   * **How the person chooses the package.**
   *
   * **The panel asks** (a quick pick) ✅; the headless does not ✅ — it
   * answers for itself ✅. And **choosing nothing keeps the change's
   * answer** ✅ ✅ — the callback returns `undefined` ✅.
   */
  readonly choosePackage?: (input: {
    readonly packages: readonly PackageChoice[]
    readonly defaultRoot: string | undefined
  }) => Promise<string | undefined>
  /** The environment to read. */
  readonly env?: Record<string, string | undefined>
  /** The project's own secret files — the model path's only. */
  readonly readSecretFile?: SecretFileReader
  /** How a process is spawned. */
  readonly spawn?: SpawnRunner
  /** How a path is measured. */
  readonly probe?: FileProbe
  /** How the output is written down. */
  readonly writeOutput?: OutputWriter
  /** The clock — so a test can hold the timestamps. */
  readonly now?: () => number
}

/**
 * What the preparation found.
 *
 * **The plan and everything the door needs to show it** ✅ — and nothing
 * that has run ✅.
 */
export type JourneyPreparation =
  | {
      readonly ok: true
      /** The plan, whole. */
      readonly plan: TestPlan
      /** Why this planner, in words. */
      readonly reason: string
      /** What had to be filled in to make the plan whole. */
      readonly repaired: readonly string[]
      /** The packages this workspace has. */
      readonly packages: readonly { readonly root: string; readonly name?: string }[]
      /** The package the plan is for. */
      readonly packageRoot?: string
      /** The discovery, when it ran. */
      readonly discovery?: Discovery
      /** The change's shape, when it could be read. */
      readonly change?: ChangeShape
      /** The risk hypotheses — the model's guesses, or the reason there are none. */
      readonly hypotheses: HypothesesChoice
      /** The project the plan is for — the whole of it, as it was read. */
      readonly project: ProjectProfile
    }
  | {
      readonly ok: false
      /** Why, in words a person can be shown. Never carries a credential. */
      readonly reason: string
    }

/**
 * The ceiling a person approves the plan under (D-068 §7).
 *
 * **The default is the plan's own strongest risk** ✅ — and it can only be
 * **stated** by a person ✅, never raised silently ✅.
 */
export function journeyCeiling(
  plan: TestPlan,
  stated: RiskClass | undefined,
): { ok: true; ceiling: RiskClass; stated: boolean } | { ok: false; reason: string } {
  return ceilingFor(plan, stated)
}

/**
 * **Prepare** the journey — read the workspace, read the change, choose the
 * planner and make the plan.
 *
 * **Nothing runs here** ✅ — the plan is returned whole ✅, and the door
 * shows it ✅ before anybody says yes ✅.
 *
 * **A refusal stops everything** ✅ — and it is returned with the reason the
 * planner gave ✅, unchanged ✅ ✅.
 */
export async function prepareVerificationJourney(
  input: JourneyInput,
): Promise<JourneyPreparation> {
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

  // **One reading of the change** — for the model path and for the fix
  // prompt's shape — and a working tree can move between two readings, so
  // two answers to one question would be two answers about two changes.
  let reading:
    | {
        readonly diff: Awaited<ReturnType<typeof readDiff>>
        readonly impact: Awaited<ReturnType<typeof analyzeImpact>>
      }
    | undefined
  const readChange = async () => {
    if (reading === undefined) {
      const diff = await readDiff({
        cwd: input.workspaceRoot,
        scope: input.scope ?? 'working-tree',
        ...(input.range === undefined ? {} : { range: input.range }),
        runner: input.git,
      })
      const impact = await analyzeImpact({
        root: input.workspaceRoot,
        // **The analyzer's paths are relative to its root** ✅ — and the
        // root is the workspace the caller named ✅. The repository's own
        // root may be above it (the editor opened a subdirectory ✅), and
        // `path.relative` says so honestly ✅ — a path that left the root is
        // a path the analyzer cannot read, and it says that ✅.
        changed: diff.files.map((file) =>
          path.relative(input.workspaceRoot, path.join(base, file.path)),
        ),
        readFile: input.readFile,
      })
      reading = { diff, impact }
    }
    return reading
  }

  // **The changed files, absolute** — the packages' roots are absolute, and
  // a path that could be two different things cannot be compared.
  //
  // **A change that could not be read is no change, not a wrong one** — the
  // model path asks again later and refuses in its own words.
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
  // holds it — and the person may say otherwise.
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

  const project = context.chosen?.project
  if (project === undefined) {
    return {
      ok: false,
      reason:
        context.refusal ??
        'this workspace has no package the extension could read, and there is nothing to run for',
    }
  }

  // **The planner is chosen once, from the environment** (E3-T1) — and a
  // model path that cannot produce a plan **refuses** (rule 8, D-046).
  //
  // **The facade's Planner** (E6-T3) — the one door into the factory ✅ ✅,
  // and the refusal comes back **with the factory's own code** ✅ ✅.
  const prepared = await planner.plan({
    project,
    workspaceRoot: input.workspaceRoot,
    ...(input.env === undefined ? {} : { env: input.env }),
    ...(input.readSecretFile === undefined
      ? {}
      : { readSecretFile: input.readSecretFile }),
    readChange,
  })

  if (!prepared.ok) {
    // **The refusal passes through with its own words** — no code is renamed
    // and no reason is rewritten.
    return { ok: false, reason: prepared.reason }
  }

  // **The change's shape, when the change could be read** — and the
  // **discovery** rides with it ✅ (E4-T2).
  const change = await changeShape(readChange, context.discovery)

  return {
    ok: true,
    plan: prepared.plan,
    reason: prepared.reason,
    repaired: prepared.repaired,
    packages: workspace.packages.map((entry) => ({
      root: entry.root,
      ...(entry.name === undefined ? {} : { name: entry.name }),
    })),
    ...(context.chosen === undefined ? {} : { packageRoot: context.chosen.root }),
    ...(context.discovery === undefined ? {} : { discovery: context.discovery }),
    ...(change === undefined ? {} : { change }),
    hypotheses: prepared.hypotheses,
    project,
  }
}

/** What the run produced. */
export type JourneyOutcome =
  | {
      readonly ok: true
      readonly run: StoredRun
      readonly steps: readonly StoredStep[]
      readonly evidence: readonly StoredEvidence[]
      readonly hypotheses: readonly StoredHypothesis[]
      readonly report: RunReport
    }
  | {
      readonly ok: false
      /** Why, in words a person can be shown. */
      readonly reason: string
    }

/**
 * **Run** the journey — the plan that was shown, and the approval that was
 * given.
 *
 * **Only what was approved runs** ✅ — the gate is asked again before
 * anything is spawned ✅ ✅ — and the **records** come back whole ✅ ✅.
 */
export async function runVerificationJourney(input: {
  /** The preparation — the plan and everything the door showed. */
  readonly preparation: JourneyPreparation
  /** The journey's input, again — the seams the run needs. */
  readonly journey: JourneyInput
  /** The run's own id — the caller allocates it, so the caller owns it. */
  readonly runId: string
  /** **The person's name.** Without it, nothing runs. */
  readonly approve?: string
  /** The strongest thing the approval covers. */
  readonly covers?: RiskClass
  /** Where the run's records are written. */
  readonly records?: (rows: {
    readonly run: StoredRun
    readonly steps: readonly StoredStep[]
    readonly evidence: readonly StoredEvidence[]
    readonly hypotheses: readonly StoredHypothesis[]
  }) => Promise<void>
}): Promise<JourneyOutcome> {
  const { preparation, journey } = input
  if (!preparation.ok) {
    return { ok: false, reason: preparation.reason }
  }

  const runId = input.runId
  const hypotheses: readonly StoredHypothesis[] = preparation.hypotheses.ok
    ? hypothesisRows(runId, preparation.hypotheses.hypotheses)
    : []
  const hypothesesReason = preparation.hypotheses.ok
    ? undefined
    : preparation.hypotheses.reason

  try {
    // **The facade's Executor** (E6-T3) — the only role that touches the
    // machine ✅ ✅, and it asks the gate again before it spawns ✅ ✅.
    //
    // **A refusal comes back as an answer** ✅ ✅ — with its own reason ✅ ✅
    // — and the journey passes it on unchanged ✅ ✅.
    const verification = await executor.run({
      runId,
      // **The project as it was read** — the journey's own project, not a
      // copy of it ✅. The executor needs the commands it declared ✅.
      project: preparation.project,
      workspaceRoot: journey.workspaceRoot,
      ...(input.approve === undefined ? {} : { approve: input.approve }),
      ...(input.covers === undefined ? {} : { covers: input.covers }),
      plan: preparation.plan,
      ...(journey.spawn === undefined ? {} : { spawn: journey.spawn }),
      readFile: journey.readFile,
      ...(journey.probe === undefined ? {} : { probe: journey.probe }),
      ...(journey.writeOutput === undefined ? {} : { writeOutput: journey.writeOutput }),
      ...(journey.now === undefined ? {} : { now: journey.now }),
      ...(hypothesesReason === undefined ? {} : { hypothesesReason }),
      hypotheses,
      ...(preparation.change === undefined ? {} : { change: preparation.change }),
    })

    if (!verification.ok) {
      // **The refusal passes through with its own words** ✅ ✅ — a plan that
      // changed after the person said yes is refused with the reason ✅
      // (D-043), and nothing ran ✅ ✅.
      return { ok: false, reason: verification.reason }
    }

    if (input.records !== undefined) {
      await input.records({
        run: verification.run,
        steps: verification.steps,
        evidence: verification.evidence,
        hypotheses: verification.hypotheses,
      })
    }

    return {
      ok: true,
      run: verification.run,
      steps: verification.steps,
      evidence: verification.evidence,
      hypotheses: verification.hypotheses,
      report: verification.report,
    }
  } catch (error) {
    if (!(error instanceof NotWholePlanError)) throw error
    // **A plan that changed after the person said yes is refused** (D-043) —
    // with the reason ✅.
    return { ok: false, reason: error.message }
  }
}

/**
 * The change's shape, when the change could be read.
 *
 * **Absent when it could not be read** ✅ — and then the fix prompt says so
 * ✅, which is the honest answer ✅ ✅.
 */
async function changeShape(
  readChange: () => Promise<{
    readonly diff: Awaited<ReturnType<typeof readDiff>>
    readonly impact: Awaited<ReturnType<typeof analyzeImpact>>
  }>,
  discovery: Discovery | undefined,
): Promise<ChangeShape | undefined> {
  try {
    const { diff } = await readChange()
    return {
      files: diff.files.map((file) => ({
        path: file.path,
        kind: file.kind,
        additions: file.additions,
        deletions: file.deletions,
        symbols: file.symbols,
      })),
      ...(discovery === undefined ? {} : { discovery }),
    }
  } catch {
    return undefined
  }
}

/**
 * The discovery, as the panel and the report show it.
 *
 * **The facts and the sentence** ✅ — and the sentence is the discovery's
 * own words ✅ ✅.
 */
export function describeDiscoveryShape(discovery: Discovery): {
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
