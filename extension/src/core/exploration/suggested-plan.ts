import { z } from 'zod'

import { judgeCommand, type PermittedCommand } from '../planning/command-policy'
import type { TestPlan } from '../planning/plan'

import type { Suggestion } from './suggestion'

/**
 * The plan a suggestion becomes, and the request that asks for it (E8-T4).
 *
 * > the suggestion is kept **on the server**; the panel names it by id; the
 * > request body is **strict**
 *
 * ## The three things this module keeps
 *
 * 1. **The panel names a suggestion by its id** — and the whole of the
 *    suggestion is read back from the store, so the browser never carries
 *    the reason, the risk or the cost. A client that could post a
 *    suggestion of its own making would be posting a suggestion nobody
 *    judged.
 * 2. **The request body is strict** — a field the request does not have is
 *    refused, exactly as the arena's own request bodies are (D-044): no
 *    payload rides along with an otherwise-valid request.
 * 3. **The plan is the tool's own** — a suggestion becomes a plan by the
 *    same rules every other plan is built by: the command is the project's
 *    own, the risk is the policy's own, and the strength is looked up from
 *    the kind of step.
 */

/** The request that asks for a suggestion to be run. */
export const SuggestionRequestSchema = z
  .object({
    /** The suggestion's own name — the panel's way of naming it. */
    suggestionId: z.string().min(1),
  })
  .strict()

/** What the request decided. */
export type SuggestionRequestVerdict =
  | { ok: true; suggestion: Suggestion }
  | {
      ok: false
      /** The named refusal. */
      code: 'MALFORMED' | 'UNKNOWN_SUGGESTION'
      /** Why, in words a person can be shown. */
      reason: string
    }

/**
 * Judge the request that asks for a suggestion.
 *
 * **The suggestion is looked up among the run's own** — a request naming a
 * suggestion nobody proposed is refused, and the refusal says so.
 */
export function judgeSuggestionRequest(input: {
  /** The request, as the panel sent it. */
  readonly request: unknown
  /** The suggestions the run has. */
  readonly suggestions: readonly Suggestion[]
}): SuggestionRequestVerdict {
  const parsed = SuggestionRequestSchema.safeParse(input.request)
  if (!parsed.success) {
    return {
      ok: false,
      code: 'MALFORMED',
      reason:
        'the request does not have the shape a request may have, and a request the extension cannot read is a request it will not act on',
    }
  }

  const suggestion = input.suggestions.find((entry) => entry.id === parsed.data.suggestionId)
  if (suggestion === undefined) {
    return {
      ok: false,
      code: 'UNKNOWN_SUGGESTION',
      reason:
        'the request names a suggestion this run does not have, and a suggestion nobody proposed is not one to run',
    }
  }

  return { ok: true, suggestion }
}

/** What the plan for a suggestion could be. */
export type SuggestedPlan =
  | { ok: true; plan: TestPlan }
  | { ok: false; reason: string }

/**
 * The plan a suggestion becomes.
 *
 * **One step** — the command the suggestion named — and every part of it is
 * the tool's own: the command is the project's own declaration, the risk is
 * the policy's own verdict, the binding is the declaration's own, and the
 * strength is looked up from the kind of the step (D-041's rule: a strength
 * is a property of a kind, never of who wrote the plan).
 */
export function planForSuggestion(input: {
  /** The suggestion. */
  readonly suggestion: Suggestion
  /** The commands the project itself declared. */
  readonly permitted: readonly PermittedCommand[]
  /** The root of the workspace. */
  readonly workspaceRoot: string
}): SuggestedPlan {
  const declared = input.permitted.find((entry) => entry.id === input.suggestion.commandId)
  if (declared === undefined) {
    return {
      ok: false,
      reason:
        'the project did not declare this command, and a command nobody declared is a command the extension invented',
    }
  }

  const verdict = judgeCommand({
    command: declared.command,
    workspaceRoot: input.workspaceRoot,
    permitted: input.permitted,
  })
  if (!verdict.ok) {
    return { ok: false, reason: verdict.reason }
  }

  return {
    ok: true,
    plan: {
      plannerMode: input.suggestion.source,
      steps: [
        {
          kind: 'command',
          id: 'step-1',
          command: verdict.command,
          risk: verdict.risk,
          reason: input.suggestion.reason,
          label: verdict.command.argv.join(' '),
          binding: declared.binding,
          expects: {
            kind: declared.kind === 'test' ? 'exit_code_and_output' : 'exit_code',
            success: 0,
          },
          strength: 'rule',
        },
      ],
      refused: [],
      summary: `the project declared it in ${declared.source}`,
    },
  }
}
