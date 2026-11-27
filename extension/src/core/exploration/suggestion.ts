import { z } from 'zod'

import type { RiskClass } from '../planning/command-policy'

/**
 * The Explorer's suggestion (E8-T1).
 *
 * > **what else could be tried** — a command **from the project's own
 * > declarations**, a **why**, a **risk class**, and what it would cost
 *
 * ## What a suggestion is, and what it is not
 *
 * **A suggestion is a proposal.** It is not a finding, it is not a status, and
 * it has **no severity** — the extension's own rule about hypotheses is the
 * Explorer's rule too: a guess is never presented as something established.
 *
 * ## The three things this module keeps
 *
 * 1. **A suggestion names a command by the project's own id** — never by an
 *    argv of its own. A command the extension invented is a command nobody
 *    reviewed, and the id is what makes that impossible: the id is looked up
 *    in the project's declarations, and an id that is not there is refused.
 * 2. **The risk is the code's own.** The model may say what it thinks the
 *    command costs; the **floor** is the project's own declaration and the
 *    **shape's** floor, and the tool takes the **stronger** of the two. A
 *    suggestion may never make a command look cheaper than it is.
 * 3. **The cost is the code's own too** — the command's time ceiling, which
 *    is the executor's own timeout. A model does not get to say what a
 *    command will take.
 *
 * ## The name of a suggestion is **derived**
 *
 * `suggestionIdFor(runId, commandId)` — one rule, in one place — so the
 * panel and the headless name the same suggestion (E6-T1). A name that was
 * allocated afresh would make the two doors disagree about the same
 * suggestion.
 */

/** Why a suggestion was refused. */
export type SuggestionCode =
  /** The project did not declare that command. */
  | 'NOT_DECLARED'
  /** The suggestion says no reason. */
  | 'NO_REASON'
  /** The suggestion names no file of the change — it does not say what it is about. */
  | 'NO_FILE'
  /** The suggestion points at a file that did not change. */
  | 'FILE_NOT_CHANGED'
  /** The suggestion says the command costs less than the project declared. */
  | 'RISK_TOO_LOW'
  /** The command does more than the approval covers. */
  | 'OUT_OF_SCOPE'
  /** The command may remove what is there. */
  | 'DESTRUCTIVE'
  /** The policy refused the command itself. */
  | 'POLICY_REFUSED'
  /** The run already ran that command. */
  | 'ALREADY_DONE'

/** One suggestion, as the model is asked to write it. */
export const SuggestionWireSchema = z
  .object({
    /** **The project's own id** for the command — never an argv. */
    commandId: z.string().min(1),
    /** Why this command, in terms of this change. */
    reason: z.string().min(1),
    /** The files of the change this suggestion is about. */
    files: z.array(z.string().min(1)).min(1),
    /**
     * **What the command costs, if the model wants to say.**
     *
     * **It may not say less than the project declared** — a command that
     * looks cheaper than it is a label that lies (rule 8) — and **it may
     * leave it out**, in which case the tool takes the project's own.
     */
    risk: z.enum(['read', 'write', 'destructive']).optional(),
  })
  .strict()

/** The whole answer, as the model is asked to write it. */
export const SuggestionsWireSchema = z
  .object({
    /** The suggestions, most useful first. */
    suggestions: z.array(SuggestionWireSchema),
  })
  .strict()

/** One suggestion, as the tool holds it. */
export type Suggestion = {
  /** Its name — derived, so the two doors agree. */
  readonly id: string
  /** The run it belongs to. */
  readonly runId: string
  /** The project's own id for the command. */
  readonly commandId: string
  /** The command as a person reads it. */
  readonly label: string
  /** What the command may do — the tool's own answer, never the model's. */
  readonly risk: RiskClass
  /** Why this command, in terms of this change. */
  readonly reason: string
  /** The files of the change it is about. */
  readonly files: readonly string[]
  /** What it would cost at most — the command's own time ceiling. */
  readonly costMs: number
  /** Where it came from. */
  readonly source: 'scripted' | 'llm'
}

/** One suggestion that was refused, and why. */
export type RefusedSuggestion = {
  /** The name it would have had. */
  readonly id: string
  /** The run it was made for. */
  readonly runId: string
  /** The command it named, when it named one. */
  readonly commandId: string
  /** Why it was refused. */
  readonly code: SuggestionCode
  /** Why, in words a person can be shown. */
  readonly reason: string
}

/**
 * The name of a suggestion.
 *
 * **Derived, not allocated** — the run and the command, and nothing else.
 * Two suggestions for one command are one suggestion: the Explorer proposes
 * a command once, and a second proposal for a command already on the list is
 * the same proposal.
 */
export function suggestionIdFor(runId: string, commandId: string): string {
  return `suggestion:${runId}:${commandId}`
}

/**
 * The words the Explorer uses.
 *
 * **Looked up, never assembled** — and each refusal has **its own** sentence,
 * because a refusal that said "that is not allowed" would leave the person
 * guessing which rule they had hit.
 */
export const SUGGESTION_PHRASES = {
  /** The sentence when there are none — the Explorer's own words. */
  noneFound:
    'the Explorer found nothing else to try — every command the project declared has already been run',
} as const

/**
 * The cost of a command, in the tool's own words.
 *
 * **The ceiling, not a guess** — the executor kills a command after its
 * timeout, so this is the most the command can take, and it is said as
 * *at most* because that is what it is.
 */
export function costPhrase(costMs: number): string {
  const seconds = Math.max(0, Math.round(costMs / 1000))
  return `at most ${seconds} s`
}
