import type { DiffSummary } from '../git/diff-reader'
import type { ImpactAnalysis } from '../impact/radius'
import type { ProjectProfile } from '../project/detector'

import type { TestPlan } from './scripted-planner'

/**
 * The prompt the model is asked about the risk (E3-T3).
 *
 * > **A hypothesis is a guess about what could break** — and the tool shows
 * > it as a guess, never as a finding.
 *
 * ## What the model is asked to do
 *
 * **Explain the blast radius.** The radius was measured by pure code from the
 * changed files' own imports (E3-T3b), and the files it reaches are files
 * this change sits on top of. The model may **explain** that measurement —
 * say why one of those files is a risk — and it may never **invent** it: the
 * files it may point at are given below, and a path that is not among them is
 * refused.
 *
 * ## What the prompt carries, and what it does not
 *
 * The same rule as the plan's prompt (D-086): **no source code leaves the
 * machine.** What leaves is the change's *shape* — the files, the
 * declarations among the changed lines, the measured radius and the plan that
 * will run — and the model's answer comes back with its reasons, its evidence
 * references and its unknowns.
 *
 * ## The three things a hypothesis must carry
 *
 * The rules are in the **system** prompt and the facts in the **user**
 * prompt, the same split the plan's prompt uses.
 *
 * 1. **A reason** — one sentence, in terms of this change.
 * 2. **An evidence reference** — the path of a file that really changed, and
 *    optionally one of the declarations among its changed lines.
 * 3. **An unknowns list** — what the model does not know. It may be empty
 *    only where the tool measured everything it points at.
 *
 * ## The plan is shown too
 *
 **A hypothesis may name the step that would show it** (`addresses`) — and
 * only a step of the plan below, because a hypothesis that points at a step
 * nobody will run points at nothing.
 */

/** How much of the prompt goes out in one piece. */
export const MAX_HYPOTHESIS_PROMPT_CHARS = 20_000

/** What the model is told. */
export const MODEL_HYPOTHESIS_SYSTEM_PROMPT = `You explain what a code change could break.

A risk hypothesis is a guess about what this change might break. It is not a finding: nobody has checked it yet, and a hypothesis is never reported as a defect. Your reasons will be shown to a developer as your words, and they will check them by hand.

THE RULES

1. Rank the hypotheses: the most dangerous first. The order you write them in is their rank.
2. Every hypothesis needs a "reason": one sentence saying why this could break, in terms of this change.
3. Every hypothesis needs an "evidence": the "path" of a file that really changed, taken from the list below, and optionally the "symbol" of one of the declarations among that file's changed lines. A path that is not in the list is refused, and so is the whole answer.
4. Every hypothesis needs an "unknowns" list: what you do not know. If the blast radius was not measured for the file you point at, you must say what you do not know there — a claim the tool could not measure may not pretend to be complete.
5. You may name the step that would show the risk in "addresses" — a step id from the plan below, written exactly as it is written there. Leave it out when no step in the plan shows it.
6. Do not invent a risk. The blast radius below was measured, not guessed: the files it reaches are the files this change sits on top of. If it reaches nothing, say so — do not manufacture a hypothesis to fill the list.
7. Two hypotheses may not point at the same place.

THE ANSWER

{ "hypotheses": [ ... ] }

Each hypothesis is an object:
  { "reason": string, "evidence": { "path": string, "symbol": string }, "unknowns": [ string ], "addresses": string }

"path" is one of the changed files listed below. "symbol" and "addresses" are optional. "unknowns" is a list of sentences — it may be empty only where the blast radius was measured for that file.`

/** What the model is asked, for one change, one project and one plan. */
export type ModelHypothesisPromptContext = {
  /** The change, as the extension read it. */
  readonly diff: DiffSummary
  /** The blast radius, measured by pure code. */
  readonly impact: ImpactAnalysis
  /** The project the change belongs to. */
  readonly project: ProjectProfile
  /** The plan that will run — a hypothesis may point at one of its steps. */
  readonly plan: TestPlan
  /**
   * What was wrong with the previous answer, when there was one.
   *
   * The model gets one more try, and the second try says what was refused
   * and why — the same rule the plan's prompt follows.
   */
  readonly complaint?: string
}

/** The prompt, in the two parts an adapter takes. */
export function buildModelHypothesisPrompt(context: ModelHypothesisPromptContext): {
  system: string
  user: string
} {
  return {
    system: MODEL_HYPOTHESIS_SYSTEM_PROMPT,
    user: buildUserPrompt(context),
  }
}

/**
 * The facts, for one change, one project and one plan.
 *
 * **The changed files are never cut.** A hypothesis may only point at a file
 * that really changed, so the list of those files is the list the model may
 * choose from — and a cut that removed it would leave the model with nothing
 * it is allowed to say. The facts are cut, and the list is not.
 */
function buildUserPrompt(context: ModelHypothesisPromptContext): string {
  const facts = [
    'THE PROJECT',
    ...projectLines(context.project),
    '',
    ...changeLines(context.diff),
    '',
    ...radiusLines(context.impact),
    '',
    ...planLines(context.plan),
  ]

  const lines: string[] = [
    cut(facts.join('\n'), MAX_HYPOTHESIS_PROMPT_CHARS),
    '',
    'THE FILES A HYPOTHESIS MAY POINT AT',
  ]

  if (context.diff.files.length === 0) {
    lines.push('none — no file changed, and there is nothing to point at')
  }
  for (const file of context.diff.files) {
    const symbols =
      file.symbols.length === 0 ? '(no declaration seen among the changed lines)' : file.symbols.join(', ')
    lines.push(`- ${file.path} — ${symbols}`)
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
  ]
}

/** The change, as the extension read it — its shape, never its text. */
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
 * that could not be worked out are two different facts — and a model told
 * "the change reaches nothing" would explain nothing.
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
 * The plan, as it will run.
 *
 * **The steps are named by their own ids** — the same rule the plan's prompt
 * follows, and the same reason: a step id is a name the tool gives, and a
 * hypothesis may point at one.
 */
function planLines(plan: TestPlan): string[] {
  const lines = ['THE PLAN THAT WILL RUN (a hypothesis may point at one of these steps)']

  if (plan.steps.length === 0) {
    lines.push('- (the plan has no step)')
    return lines
  }

  for (const step of plan.steps) {
    lines.push(`- ${step.id} — ${step.label} — ${step.reason}`)
  }

  return lines
}

/**
 * Cut the facts to a limit that says so.
 *
 * A cut that announces itself is honest; a cut that does not is a change
 * that looks complete and is not.
 */
function cut(text: string, limit: number): string {
  if (text.length <= limit) return text
  return `${text.slice(0, limit)}\n\n[... cut here: what the model was given is longer than ${limit} characters ...]`
}
