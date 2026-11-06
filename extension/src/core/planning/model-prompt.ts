import type { DiffSummary } from '../git/diff-reader'
import type { ImpactAnalysis } from '../impact/radius'
import type { ProjectProfile } from '../project/detector'

import type { AllowedCommand } from './judged-commands'

/**
 * The prompt the model is asked to answer (E3-T2).
 *
 * > The **prompt and the answer schema** — the model is shown the diff and
 * > the project's context; the answer is **flat** and **strict**
 *
 * ## What the model is allowed to see
 *
 * Four things, and the list is short on purpose:
 *
 * 1. **The project** — its language, its framework, its package manager and
 *    where its commands were declared. The model is told what kind of
 *    project this is, because *"run the tests"* means something different in
 *    a Python project than in a JavaScript one.
 * 2. **The change** — the files that changed, how they changed, and the
 *    declarations among the changed lines. **This is the diff as the
 *    extension reads it**: a structure, not a patch.
 * 3. **The blast radius** — the files the change reaches, computed by pure
 *    code from the changed files' own imports (E3-T3b). **It is measured,
 *    not guessed**, and it is the part of the prompt the model cannot
 *    argue with: a model may explain the radius, never invent it.
 * 4. **The project's own commands** — by the project's own ids, with the
 *    risk each one really carries. The model chooses among these and
 *    nothing else: **a command is named by its id, never written out**, so
 *    there is no path by which a model could type a command of its own.
 *
 * ## What the prompt has to get right
 *
 * The plan is not the model's to have — it is the **person's** to approve.
 * So the prompt has to make the model write the way this project reads a
 * plan: every step says what it is there for, every step names a command
 * the project declared, every step carries the risk it really has, and no
 * step claims a risk below the command's own floor.
 *
 * The rules are in the **system** prompt and the facts in the **user**
 * prompt. That split is not a style choice: the rules are the same for every
 * project, and the facts are what change.
 *
 * ## What the prompt does **not** carry
 *
 * - **Not the scripted plan.** The scripted plan is the answer — it runs
 *   every command that is allowed — and a model handed the answer is not
 *   looking for anything (the arena's rule, D-023).
 * - **Not the diff's text.** The extension's diff *is* the structure — the
 *   reader's own summary, the same one the impact analyzer is computed from
 *   and the same one a person's report quotes. **No source code leaves the
 *   machine in this task.** What leaves is the model's answer, and what
 *   leaves with it is the change's *shape*: which files changed, which
 *   declarations moved, and what the change reaches.
 */

/** How much of the prompt goes out in one piece. */
export const MAX_PROMPT_CHARS = 20_000

/** What the model is told. */
export const MODEL_PLAN_SYSTEM_PROMPT = `You write test plans for a code-review extension that runs a project's own tests.

A plan is a list of steps. A person is shown the plan — every step with the command it runs, what that command may do, and why the step is there — and approves it before anything runs. Then the extension runs exactly the steps you wrote. There is no other way to run anything: you never write a command line, a file path, a shell string or a piece of code. You choose among the commands the project itself declared, and you say why each one is there.

THE RULES

1. Use only the commands listed below, and name each one by the project's own id. A step that names a command the project did not declare is refused, and so is the whole plan.
2. Every step needs a "why": one sentence saying what the step is there for, in terms of this change.
3. The risk classes are "read", "write" and "destructive". A command may do more than its name says, so the risk you write may not be lower than the risk the command is given below. Never write "destructive": only a person can authorise destroying something, and a plan that asks for it is refused. You may leave the risk out, and it will be given the least the command can carry.
4. A step is either a "command" step — it names one of the project's commands — or an "artefact" step, which checks something that command asked to be produced. An artefact step names the command it follows, and only a command whose own text asked for an artefact can have one.
5. An artefact step comes after the command step it names: the command must come first in the list.
6. Name each command at most once. A plan that runs the same command twice is not a plan a person can read.
7. A "check" — a typecheck, a lint — comes before a "test": if the code does not compile, the tests have nothing to say.
8. Choose what this change could break. The blast radius below is measured, not guessed: the files it reaches are the files this change sits on top of. Do not add a step the change does not need, and do not skip a command because the change looks far away.

THE ANSWER

{ "steps": [ ... ] }

Every step is an object with "kind", the fields its kind takes, and a "why".
  command  { "kind": "command", "id": string, "why": string, "risk": "read" | "write" | "destructive" }
  artefact { "kind": "artefact", "after": string, "why": string }

"id" and "after" are the project's own command ids, written exactly as they are written below.`

/** What the model is asked, for one change and one project. */
export type ModelPlanPromptContext = {
  /** The change, as the extension read it. */
  readonly diff: DiffSummary
  /** The blast radius, measured by pure code. */
  readonly impact: ImpactAnalysis
  /** The project the change belongs to. */
  readonly project: ProjectProfile
  /** The commands the model may choose from — the policy's own verdict on each. */
  readonly commands: readonly AllowedCommand[]
  /**
   * What was wrong with the previous answer, when there was one.
   *
   * The model gets one more try, and the second try says what was refused
   * and why. A model that is told "your step 3 named a command the project
   * did not declare" fixes step 3; a model that is only told "no" tends to
   * try the same thing again.
   */
  readonly complaint?: string
}

/** The prompt, in the two parts an adapter takes. */
export function buildModelPlanPrompt(context: ModelPlanPromptContext): {
  system: string
  user: string
} {
  return {
    system: MODEL_PLAN_SYSTEM_PROMPT,
    user: buildUserPrompt(context),
  }
}

/**
 * The facts, for one change and one project.
 *
 * **The commands are never cut.** The facts may be long — a change with a
 * thousand files in it — and a cut that announces itself is honest, but a cut
 * that removed the list of commands would leave the model with nothing it
 * may choose. So the facts are cut and the commands are not.
 */
function buildUserPrompt(context: ModelPlanPromptContext): string {
  const facts = [
    'THE PROJECT',
    ...projectLines(context.project),
    '',
    ...changeLines(context.diff),
    '',
    ...radiusLines(context.impact),
  ]

  const lines: string[] = [
    cut(facts.join('\n'), MAX_PROMPT_CHARS),
    '',
    "THE PROJECT'S OWN COMMANDS",
  ]

  if (context.commands.length === 0) {
    lines.push('none — the project declared nothing the extension may run')
  }
  for (const entry of context.commands) {
    lines.push(
      `- ${entry.declared.id} — "${entry.verdict.command.argv.join(' ')}" — risk: ${entry.verdict.risk} — kind: ${entry.verdict.kind} — declared in ${entry.declared.source}`,
    )
  }

  if (context.complaint !== undefined) {
    lines.push('')
    lines.push('YOUR PREVIOUS ANSWER WAS REFUSED')
    lines.push(context.complaint)
    lines.push('Answer again, fixing that.')
  }

  return lines.join('\n')
}

/** The project, in the words the project's own files use. */
function projectLines(project: ProjectProfile): string[] {
  return [
    `language: ${project.language ?? 'unknown'}`,
    `framework: ${project.framework ?? 'none declared'}`,
    `package manager: ${project.packageManager ?? 'none declared'}`,
    `test framework: ${project.testFramework ?? 'none declared'}`,
    `declared in: ${project.sources.length === 0 ? '(nothing was read)' : project.sources.join(', ')}`,
  ]
}

/**
 * The change, as the extension read it.
 *
 * **The declarations are named as candidates.** The reader says which
 * declarations the changed lines *look like*, and the prompt says the same
 * thing — a line that says "declarations among the changed lines" is honest
 * where "functions that changed" would not be.
 */
function changeLines(diff: DiffSummary): string[] {
  const lines = [
    'THE CHANGE',
    `scope: ${diff.scope}`,
    `${diff.files.length} file(s) changed, ${diff.additions} line(s) added, ${diff.deletions} removed`,
  ]

  for (const file of diff.files) {
    const symbols =
      file.symbols.length === 0 ? '(none seen among the changed lines)' : file.symbols.join(', ')
    lines.push(
      `- ${file.path} — ${file.kind}, +${file.additions} -${file.deletions} — declarations among the changed lines: ${symbols}`,
    )
  }

  if (diff.files.length === 0) {
    lines.push('- (no file changed)')
  }

  return lines
}

/**
 * The blast radius, as it was measured.
 *
 * **A radius that was not computed says so.** An empty radius and a radius
 * that could not be worked out are two different facts, and the prompt says
 * which one it is — because a model told "the change reaches nothing" would
 * plan as if the change were harmless.
 */
function radiusLines(impact: ImpactAnalysis): string[] {
  const lines = [
    "THE BLAST RADIUS (measured from the changed files' own imports — it is not a guess)",
  ]

  for (const changed of impact.changed) {
    if (!changed.computed) {
      lines.push(
        `- ${changed.path}: the radius was not computed — ${changed.reason ?? 'no reason was given'}`,
      )
      continue
    }
    lines.push(`- ${changed.path}: reaches ${changed.radius.length} file(s)`)
    for (const reached of changed.radius) {
      lines.push(`  - ${reached.path} (via ${reached.via.join(' → ')})`)
    }
  }

  if (impact.changed.length === 0) {
    lines.push('- (nothing was measured)')
  }

  if (impact.problems.length > 0) {
    lines.push('')
    lines.push('WHAT THE RADIUS COULD NOT SAY')
    for (const problem of impact.problems) {
      lines.push(`- ${problem}`)
    }
  }

  return lines
}

/**
 * Cut the facts to a limit that says so.
 *
 * A cut that announces itself is honest; a cut that does not is a change
 * that looks complete and is not, and a model that was shown half a change
 * would plan as if the other half did not happen.
 */
function cut(text: string, limit: number): string {
  if (text.length <= limit) return text
  return `${text.slice(0, limit)}\n\n[... cut here: what the model was given is longer than ${limit} characters ...]`
}
