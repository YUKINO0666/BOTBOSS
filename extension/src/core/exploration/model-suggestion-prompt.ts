import type { AllowedCommand } from '../planning/judged-commands'
import type { ProjectProfile } from '../project/detector'

/**
 * The prompt the model is asked about what else could be tried (E8-T3).
 *
 * > **The model proposes; the tool judges.**
 *
 * ## What the model is asked to do
 *
 * **Name a command the project declared, and say why that command, about
 * these files.** It chooses among the project's own commands — by the
 * project's own ids — and it explains. It never **authors** a command: the
 * argv, the risk and the cost are the project's and the tool's own.
 *
 * ## What the prompt carries, and what it does not
 *
 * **The same rule the plan's prompt follows (D-086): no source code leaves
 * the machine.** What leaves is the project's own declarations, the change's
 * own file names, and what the run already did — and the model's answer
 * comes back with its reasons and the files it points at.
 *
 * ## The two lists are never cut
 *
 * **The commands and the changed files** are the two lists the model chooses
 * from, and a cut that removed either would leave the model with nothing it
 * is allowed to say. The rest — the project, the run — is cut, and the cut
 * announces itself.
 */

/** How much of the prompt goes out in one piece. */
export const MAX_SUGGESTION_PROMPT_CHARS = 20_000

/** What the model is told. */
export const MODEL_SUGGESTION_SYSTEM_PROMPT = `You say what else could be tested in a project.

The first run already ran some of the project's commands. Your job is to name a command the project declared that the run did NOT run, and to say why that command would say something the first run did not.

A suggestion is not a finding: nobody has checked it yet, and a suggestion is never reported as a defect. Your reasons will be shown to a developer as your words, and they will check them by hand.

THE RULES

1. Name each command by the project's own id, taken from the list below. A command that is not in that list is refused, and so is the whole answer.
2. Every suggestion needs a "reason": one sentence saying why this command would say something about this change.
3. Every suggestion needs "files": the changed files it is about, taken from the list of changed files below. A file that is not among them is refused.
4. You may leave out "risk", and then the project's own declaration is used. You may not state a risk weaker than the one shown beside the command — a command may not look cheaper than it is.
5. Do not suggest a command the run already ran, and do not suggest a command that does more than the approval covers.
6. Do not invent a command. If the project declares nothing the run did not run, say so — do not manufacture a suggestion to fill the list.

THE ANSWER

{ "suggestions": [ ... ] }

Each suggestion is an object:
  { "commandId": string, "reason": string, "files": [ string ], "risk": string }

"files" is a list of changed file names. "risk" is optional.`

/** What the model is asked, for one run. */
export type ModelSuggestionPromptContext = {
  /** The project the change belongs to. */
  readonly project: ProjectProfile
  /** The commands the model may choose from — the policy's own verdict on each. */
  readonly commands: readonly AllowedCommand[]
  /** The files that changed. */
  readonly changedFiles: readonly string[]
  /** The commands the run already ran, as a person reads them. */
  readonly ranLabels: readonly string[]
  /** What was wrong with the previous answer, when there was one. */
  readonly complaint?: string
}

/** The prompt, in the two parts an adapter takes. */
export function buildModelSuggestionPrompt(context: ModelSuggestionPromptContext): {
  system: string
  user: string
} {
  return {
    system: MODEL_SUGGESTION_SYSTEM_PROMPT,
    user: buildUserPrompt(context),
  }
}

/**
 * The facts, for one run.
 *
 * **The commands and the changed files are never cut** — they are the lists
 * the model chooses from. The rest is cut, and the cut says so.
 */
function buildUserPrompt(context: ModelSuggestionPromptContext): string {
  const facts = [
    'THE PROJECT',
    ...projectLines(context.project),
    '',
    'THE COMMANDS YOU MAY NAME',
    ...commandLines(context.commands),
    '',
    'THE CHANGED FILES',
    ...changedFileLines(context.changedFiles),
    '',
    'WHAT THE RUN ALREADY DID',
    ...ranLines(context.ranLabels),
  ]

  const complaint =
    context.complaint === undefined || context.complaint.trim() === ''
      ? []
      : ['', 'YOUR PREVIOUS ANSWER WAS REFUSED', context.complaint]

  const body = [...facts, ...complaint].join('\n')
  return cut(body, MAX_SUGGESTION_PROMPT_CHARS)
}

/** The project's own words about itself. */
function projectLines(project: ProjectProfile): string[] {
  return [
    `- root: ${project.root}`,
    `- language: ${project.language ?? 'unknown'}`,
    `- framework: ${project.framework ?? 'unknown'}`,
    `- package manager: ${project.packageManager ?? 'unknown'}`,
    `- test framework: ${project.testFramework ?? 'unknown'}`,
  ]
}

/**
 * The commands, by the project's own ids.
 *
 * **The id, the command, the risk, and where it was declared** — the four
 * things a person needs to choose, and the risk is shown so a model that
 * names a weaker one is refusing itself.
 */
function commandLines(commands: readonly AllowedCommand[]): string[] {
  if (commands.length === 0) return ['(the project declared no command the extension may run)']
  return commands.map(
    (entry) =>
      `- ${entry.declared.id} — "${entry.verdict.command.argv.join(' ')}" — risk: ${entry.verdict.risk} — kind: ${entry.verdict.kind} — declared in ${entry.declared.source}`,
  )
}

/** The changed files. */
function changedFileLines(files: readonly string[]): string[] {
  if (files.length === 0) return ['(no file changed)']
  return files.map((file) => `- ${file}`)
}

/** What the run already did. */
function ranLines(labels: readonly string[]): string[] {
  if (labels.length === 0) return ['(the run ran nothing)']
  return labels.map((label) => `- ${label}`)
}

/** Cut the text, and say that it was cut. */
function cut(text: string, limit: number): string {
  if (text.length <= limit) return text
  return `${text.slice(0, limit)}\n\n(the facts were cut here, and the commands and the changed files are not cut)`
}
