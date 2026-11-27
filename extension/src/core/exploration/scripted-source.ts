import { judgeDeclaredCommands } from '../planning/judged-commands'
import type { PermittedCommand, RiskClass } from '../planning/command-policy'

import { judgeSuggestion } from './judgement'
import { suggestionIdFor, type RefusedSuggestion, type Suggestion } from './suggestion'

/**
 * The scripted source (E8-T3).
 *
 * > with no model the scripted source answers
 *
 * ## What it does, and what it does not
 *
 * **It proposes the project's own commands that the run did not run** — and
 * nothing else. There is no command of its own making here: every suggestion
 * names a command the project declared, by the project's own id.
 *
 * **The reason is the project's own words** — where the command was declared
 * — and the change's own files, because a suggestion that does not say what
 * it is about could be about anything.
 *
 * ## It is labelled `scripted`, and the label is the point
 *
 * **Rule 8**: a label that can lie is worse than no label. When there is no
 * model, this is the source, and the report says `scripted` — a suggestion
 * that came from here and said `llm` would be a lie a reader could not check.
 */

/** What the scripted source was given. */
export type ScriptedSourceInput = {
  /** The run the suggestions are for. */
  readonly runId: string
  /** The commands the project itself declared. */
  readonly permitted: readonly PermittedCommand[]
  /** The root of the workspace. */
  readonly workspaceRoot: string
  /** The strongest thing the person's approval covers. */
  readonly ceiling: RiskClass
  /** The commands the run already ran — their argv, exactly. */
  readonly ranArgvs: readonly (readonly string[])[]
  /** The files that changed. */
  readonly changedFiles: readonly string[]
  /** What a command may cost at most. */
  readonly costMs: number
}

/** What the scripted source decided. */
export type ScriptedSourceOutcome = {
  readonly ok: true
  /** Which path made them. */
  readonly mode: 'scripted'
  /** The suggestions, in the project's own order. */
  readonly suggestions: readonly Suggestion[]
  /** The ones that were refused, each with the reason it gave. */
  readonly refused: readonly RefusedSuggestion[]
}

/**
 * The reason a scripted suggestion carries.
 *
 * **The project's own words** — where the command was declared — and **the
 * change's own files**. Nothing here is invented: the source is the
 * declaration, and the files are the change's.
 */
export function scriptedReason(label: string, source: string, files: readonly string[]): string {
  return `the project declared "${label}" in ${source}, and the change touched ${files.join(', ')}`
}

/**
 * Propose what else could be tried.
 *
 * **Every suggestion is judged** — so the ones the tool refuses are recorded
 * with their reason, and a refusal a person cannot see teaches nobody
 * anything.
 */
export function scriptedSuggestions(input: ScriptedSourceInput): ScriptedSourceOutcome {
  const judged = judgeDeclaredCommands({
    permitted: input.permitted,
    workspaceRoot: input.workspaceRoot,
  })

  const suggestions: Suggestion[] = []
  const refused: RefusedSuggestion[] = []

  for (const allowed of judged.allowed) {
    const label = allowed.declared.command.argv.join(' ')

    const verdict = judgeSuggestion({
      candidate: {
        commandId: allowed.declared.id,
        reason: scriptedReason(label, allowed.declared.source, input.changedFiles),
        files: input.changedFiles,
      },
      runId: input.runId,
      permitted: input.permitted,
      workspaceRoot: input.workspaceRoot,
      ceiling: input.ceiling,
      ranArgvs: input.ranArgvs,
      changedFiles: input.changedFiles,
      costMs: input.costMs,
      source: 'scripted',
    })

    if (verdict.ok) {
      suggestions.push(verdict.suggestion)
      continue
    }

    refused.push({
      id: suggestionIdFor(input.runId, allowed.declared.id),
      runId: input.runId,
      commandId: allowed.declared.id,
      code: verdict.code,
      reason: verdict.reason,
    })
  }

  return { ok: true, mode: 'scripted', suggestions, refused }
}
