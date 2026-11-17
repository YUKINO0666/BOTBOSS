import type { ArtefactKind } from '../evidence/collector'
import type { ProjectProfile } from '../project/detector'
import type { Strength } from '../verification/status'
import type { Binding } from './script-binding'

import { type Command, type RiskClass } from './command-policy'

/**
 * The plan's own shapes (E3-T7).
 *
 * ## Why the shape is not the maker's
 *
 * **A plan is a shape, and a plan-maker is a maker.** They used to be one
 * file — `scripted-planner.ts` held both — and that is exactly why a second
 * plan-maker could have appeared without anybody noticing: the module that
 * *describes* a plan is the same module that *makes* one, so importing the
 * shape and importing the maker were the same import.
 *
 * So the shapes live here, and the makers live in their own modules, and the
 * lint rule `extension/one-plan-maker` says what that buys: **only
 * `planner-factory.ts` may import a maker.** A second place that builds a
 * plan is a second place a fallback could hide, and a fallback that hides is
 * a label that can lie (rule 8).
 *
 * ## What a plan is
 *
 * A plan is **the list of things that will be run, and what each of them is
 * expected to do**. Every step carries a **reason** — the project's own
 * words — and the plan carries the commands the policy refused, each with the
 * reason it gave.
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
   * **`scripted` or `llm`, and never anything else.** The field exists so
   * that a report can never leave it out (rule 8: a label that can lie is
   * worse than no label) — and the model's own plan (E3-T2) says `llm`,
   * because a model wrote it.
   */
  readonly plannerMode: 'scripted' | 'llm'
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
 * The strongest risk in a plan.
 *
 * **The plan's own risk is the ceiling** — so a person who approves a plan of
 * `write` commands is never taken to have approved a `destructive` one that
 * was quietly added to it.
 *
 * **A plan with no command step has the weakest ceiling**, `read` — and that
 * is not a guess: a plan that runs nothing may not do anything, so the
 * ceiling it carries is the one that costs least.
 */
export function strongestRiskIn(plan: TestPlan): RiskClass {
  const order: readonly RiskClass[] = ['read', 'write', 'destructive']
  let strongest: RiskClass = 'read'
  for (const step of plan.steps) {
    if (step.kind !== 'command') continue
    if (order.indexOf(step.risk) > order.indexOf(strongest)) strongest = step.risk
  }
  return strongest
}
