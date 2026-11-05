import type { ArtefactKind } from '../evidence/collector'
import type { ProjectProfile } from '../project/detector'
import type { Strength } from '../verification/status'
import type { Binding } from './script-binding'

import { judgeCommand, type Command, type PermittedCommand, type RiskClass } from './command-policy'

/**
 * The scripted planner (E2-T1).
 *
 * > The **scripted planner** — a plan built from the project's own commands by
 * > the extension's own rules, with no model and no key. It is labelled
 * > `scripted`.
 *
 * ## What a plan is here
 *
 * A plan is **the list of things that will be run, and what each of them is
 * expected to do**. It is built by the extension's own rules out of the
 * **project's own declarations** — the scripts in `package.json`, the `test`
 * target in a `Makefile`, the `pytest.ini` in the root. Nothing is invented:
 * a command the project did not declare is not in the plan, and the reason
 * every step carries is the project's own words (the file it was read from).
 *
 * **It is labelled `scripted`, and the label is the point** (rule 8). The
 * model planner arrives in E3, and there is **no fallback** between the two
 * (D-046): a plan that could not be built **refuses**, and never quietly
 * becomes the scripted plan and calls itself something else.
 *
 * ## Two kinds of step, and why there are two
 *
 * - A **command** step runs something the project declared. Its expectation
 *   is the project's own: the exit code the project says means success.
 * - An **artefact** step checks that a thing the project's own command **asked
 *   for** was produced. It runs nothing — the command already ran — and it is
 *   judged from what the evidence collector found.
 *
 * **The artefact step exists only when the command's own text asks for it.**
 * A `vitest run --coverage` asks for a coverage report, so the plan may check
 * that the report is there. A `vitest run` that says nothing about coverage
 * gets **no** artefact step — because a plan that checked for a report the
 * project never promised would report a failure the project never made.
 *
 * ## The strength of each kind — and it is a property of the kind
 *
 * - A **command** step is a **rule**: the project wrote down what passing
 *   means, so a failure means the project contradicts *itself*.
 * - An **artefact** step is a **value**: the extension expected a report in a
 *   certain place, and the extension may be wrong about where the tool writes
 *   it.
 *
 * **The strength is looked up from the kind, in code** — exactly as the arena
 * does (D-041). A plan cannot promote its own guess into a confirmed bug, and
 * the difference between the two is carried to the reader in words.
 */

/** What a step expects of the thing it checks. */
export type Expectation = {
  /**
   * How the result is judged.
   *
   * - `exit_code` — the exit code alone decides. A typecheck that printed
   *   nothing has said everything it had to say.
   * - `exit_code_and_output` — the exit code decides **and** the command must
   *   have reported something. A test runner that printed nothing has
   *   reported nothing, and calling that *passed* would be claiming a
   *   verification that did not happen.
   */
  readonly kind: 'exit_code' | 'exit_code_and_output'
  /** The exit code that means success. */
  readonly success: number
}

/** A step that runs a command the project declared. */
export type CommandStep = {
  readonly kind: 'command'
  /** The step's id. */
  readonly id: string
  /** The command, in full. */
  readonly command: Command
  /** What it may do to the world. */
  readonly risk: RiskClass
  /** Why the plan chose it — the project's own words. */
  readonly reason: string
  /** The command as a person reads it. */
  readonly label: string
  /**
   * **What the command is bound to** (E3-T8).
   *
   * **It comes from the declaration, not from the plan.** The detector read
   * the project's own script and hashed its text; the plan carries that
   * binding, so the approval a person gives covers the script as well as the
   * argv — and the report can say which commands were bound how.
   */
  readonly binding: Binding
  /** What the plan expects of it. */
  readonly expects: Expectation
  /** How strong a failure of it is. */
  readonly strength: Strength
}

/** A step that checks for something the project's own command asked for. */
export type ArtefactStep = {
  readonly kind: 'artefact'
  /** The step's id. */
  readonly id: string
  /**
   * The command step this one follows.
   *
   * **The artefact is judged from what that command produced** — so the plan
   * has to say which command it belongs to, and the runner has to know it too.
   */
  readonly after: string
  /** Which artefact — the one the command asked for. */
  readonly artefact: { readonly kind: ArtefactKind; readonly relativePath: string }
  /** Why the plan checks it — the project's own words. */
  readonly reason: string
  /** The artefact as a person reads it. */
  readonly label: string
  /** What the plan expects of it. */
  readonly expects: Expectation
  /** How strong a failure of it is. */
  readonly strength: Strength
}

/** One step of the plan. */
export type PlannedStep = CommandStep | ArtefactStep

/** A whole plan. */
export type TestPlan = {
  /**
   * How the plan was made.
   *
   * **Always `scripted` in E2**, and the field exists so that a report can
   * never leave it out (rule 8: a label that can lie is worse than no label).
   */
  readonly plannerMode: 'scripted'
  /** The steps, in the order they will be run. */
  readonly steps: readonly PlannedStep[]
  /** The commands the policy refused, each with the reason it gave. */
  readonly refused: readonly { readonly label: string; readonly code: string; readonly reason: string }[]
  /** What the plan is, in words — built from the project's own declarations. */
  readonly summary: string
}

/**
 * The artefact a command asked for, when its own text says so.
 *
 * **Narrow on purpose.** Only the coverage flag of the two tools whose
 * coverage directory this extension knows the name of, and only when the
 * project declares that tool. An extension that guessed where a report is
 * would report a failure the project never made.
 */
export function artefactAskedForBy(
  profile: ProjectProfile,
  argv: readonly string[],
): { kind: ArtefactKind; relativePath: string } | undefined {
  const asksForCoverage = argv.some(
    (argument) => argument === '--coverage' || argument.startsWith('--coverage='),
  )
  if (!asksForCoverage) return undefined
  if (profile.testFramework !== 'vitest' && profile.testFramework !== 'jest') return undefined
  return { kind: 'coverage', relativePath: 'coverage' }
}

/**
 * Build the plan.
 *
 * **Every declared command is judged by the policy first.** A command the
 * policy refuses is **refused with the policy's own words** and never becomes
 * a step — the same rule the arena's planner follows, and the same reason: a
 * refusal a person can read is the difference between a boundary and a shrug.
 */
export function buildScriptedPlan(input: {
  /** The project the plan is for. */
  readonly project: ProjectProfile
  /** The root of the workspace — nothing outside it may be touched. */
  readonly workspaceRoot: string
}): TestPlan {
  const { project, workspaceRoot } = input

  const allowed: { verdict: Extract<ReturnType<typeof judgeCommand>, { ok: true }>; declared: PermittedCommand }[] = []
  const refused: { label: string; code: string; reason: string }[] = []

  for (const declared of project.testCommands) {
    const verdict = judgeCommand({
      command: declared.command,
      workspaceRoot,
      permitted: project.testCommands,
    })
    const label = declared.command.argv.join(' ')

    if (!verdict.ok) {
      refused.push({ label, code: verdict.code, reason: verdict.reason })
      continue
    }
    allowed.push({ verdict, declared })
  }

  // **A check before a test.**
  //
  // **The order is the declared kind, not the risk class** — and that is a
  // correction the first version of this module needed. The risk class the
  // policy judges is the **stronger** of the shape's floor and the
  // declaration's, and the floor of `npm run <script>` is `write` (an npm
  // script may do anything), so a `typecheck` and a `test` both come out as
  // `write` and the risk orders nothing at all.
  //
  // The **kind** is what the project said the script *does* — a check looks
  // at the code, a test runs the tests — and that is the honest reason to
  // run the cheap one first: if the code does not compile, the tests have
  // nothing to say. **The declaration is the source**, exactly as it is
  // everywhere else in this module.
  const checks = allowed.filter((entry) => entry.verdict.kind === 'check')
  const rest = allowed.filter((entry) => entry.verdict.kind !== 'check')
  const ordered = [...checks, ...rest]

  const steps: PlannedStep[] = []
  let counter = 0

  for (const entry of ordered) {
    const { verdict, declared } = entry
    counter += 1
    const id = `step-${counter}`

    steps.push({
      kind: 'command',
      id,
      command: verdict.command,
      risk: verdict.risk,
      reason: `the project declared it in ${declared.source}`,
      label: verdict.command.argv.join(' '),
      // **The binding travels with the step** (E3-T8): what the command runs
      // is part of what the plan asks a person to approve.
      binding: declared.binding,
      expects: {
        kind: declared.kind === 'test' ? 'exit_code_and_output' : 'exit_code',
        success: 0,
      },
      strength: 'rule',
    })

    const asked = artefactAskedForBy(project, verdict.command.argv)
    if (asked !== undefined) {
      counter += 1
      steps.push({
        kind: 'artefact',
        id: `step-${counter}`,
        after: id,
        artefact: asked,
        reason: `the command asked for it with --coverage, and ${declared.source} declares the tool that writes it`,
        label: asked.relativePath,
        expects: { kind: 'exit_code', success: 0 },
        strength: 'value',
      })
    }
  }

  return {
    plannerMode: 'scripted',
    steps,
    refused,
    summary: summarise(project, steps),
  }
}

/**
 * What the plan is, in words.
 *
 * **Built from the project's own declarations**, not written: it names the
 * files the commands were read from and how many steps there are. A summary
 * that a person could have typed would be a summary that could be wrong.
 */
function summarise(project: ProjectProfile, steps: readonly PlannedStep[]): string {
  const sources = [...new Set(project.sources)].sort()
  if (sources.length === 0) {
    return `the project declared no test command, so the plan has ${steps.length} steps`
  }
  return `the project's own commands, declared in ${sources.join(', ')}, in ${steps.length} steps`
}
