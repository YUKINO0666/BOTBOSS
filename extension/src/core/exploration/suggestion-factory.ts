import type { WatchedSecret } from '@/domain/evidence/secret-scan'
import type { LlmProvider } from '@/llm/provider'

import { readEnvSecrets, type SecretFileReader } from '../project/env-secrets'
import type { ProjectProfile } from '../project/detector'
import { judgeDeclaredCommands } from '../planning/judged-commands'
import { chooseModel, watchedSecretsFromEnvironment } from '../planning/llm-provider'
import type { PermittedCommand, RiskClass } from '../planning/command-policy'

import { modelSuggestions } from './model-source'
import { scriptedSuggestions } from './scripted-source'
import type { RefusedSuggestion, Suggestion } from './suggestion'

/**
 * The Explorer's source factory (E8-T3).
 *
 * > the source is chosen **once**, from the environment — no provider → the
 * > **scripted** source; a provider → the **model** source. A model path
 * > that cannot produce a suggestion **refuses**, and never quietly produces
 * > the scripted ones.
 *
 * ## Why the same rule, and not a new one
 *
 * **The extension already has this rule** — between its two planners (D-046,
 * E3-T1) — and it has it again here, for the same reason: **a label that can
 * lie is worse than no label** (rule 8). An operator who configured a model
 * and got the scripted suggestions would read the report and believe a model
 * had proposed them.
 *
 * ## One choice, made here and nowhere else
 *
 * A caller that wants suggestions **asks this function**; it does not read
 * the environment itself, and it does not decide which source to use. That
 * is what makes the rule checkable: **there is one place where the fallback
 * could happen**, and this is it.
 */

/** What the factory decided. */
export type SuggestionChoice =
  | {
      ok: true
      /**
       * Which source made them.
       *
       * **`scripted` or `llm` — and never a label the suggestions do not
       * have.** The mode is on each suggestion itself, and this one says the
       * same thing, so a caller that reads only one of them cannot be told a
       * different story.
       */
      readonly mode: 'scripted' | 'llm'
      /** The suggestions. */
      readonly suggestions: readonly Suggestion[]
      /** The ones that were refused, each with the reason it gave. */
      readonly refused: readonly RefusedSuggestion[]
      /** Why this source, in words. */
      readonly reason: string
    }
  | {
      ok: false
      /**
       * The named failure.
       *
       * - `NO_MODEL` — the model could not be asked, or could not answer.
       * - `INVALID_SUGGESTIONS` — the model answered, and the answer was not
       *   a set of suggestions.
       * - `SECRET_IN_PROMPT` — the prompt would have carried a credential, so
       *   **nothing was sent** (D-090).
       * - `PROMPT_UNCHECKED` — the prompt could not be checked, so **nothing
       *   was sent**.
       */
      readonly code: 'NO_MODEL' | 'INVALID_SUGGESTIONS' | 'SECRET_IN_PROMPT' | 'PROMPT_UNCHECKED'
      /** Why, in words a person can be shown. Never carries a credential. */
      readonly reason: string
    }

/**
 * Choose the source of the suggestions, out of the environment.
 *
 * **It asks a model, so it is a promise and not a call.** The scripted path
 * is answered at once; the model path is a question to a provider, and the
 * answer may be a refusal.
 */
export async function chooseSuggestionSource(input: {
  /** The project the change belongs to. */
  readonly project: ProjectProfile
  /** The root of the workspace. */
  readonly workspaceRoot: string
  /** The commands the project itself declared. */
  readonly permitted: readonly PermittedCommand[]
  /** The run the suggestions are for. */
  readonly runId: string
  /** The strongest thing the person's approval covers. */
  readonly ceiling: RiskClass
  /** The commands the run already ran — their argv, exactly. */
  readonly ranArgvs: readonly (readonly string[])[]
  /** The commands the run already ran, as a person reads them. */
  readonly ranLabels: readonly string[]
  /** The files that changed. */
  readonly changedFiles: readonly string[]
  /** What a command may cost at most. */
  readonly costMs: number
  /** The environment to read. */
  readonly env?: Record<string, string | undefined>
  /** How the project's own secret files are read — the model path's only. */
  readonly readSecretFile?: SecretFileReader
}): Promise<SuggestionChoice> {
  const env = input.env ?? process.env
  const model = chooseModel(env)

  if (!model.ok) {
    // **No model configured: the scripted source.**
    //
    // The reason is the environment reader's own words, so the report and
    // the refusal say the same thing about the same environment.
    const outcome = scriptedSuggestions({
      runId: input.runId,
      permitted: input.permitted,
      workspaceRoot: input.workspaceRoot,
      ceiling: input.ceiling,
      ranArgvs: input.ranArgvs,
      changedFiles: input.changedFiles,
      costMs: input.costMs,
    })

    return {
      ok: true,
      mode: 'scripted',
      suggestions: outcome.suggestions,
      refused: outcome.refused,
      reason: model.reason,
    }
  }

  // **A model configured: the model source.** It asks, and it judges the
  // answer by this project's own rules.
  const secrets: WatchedSecret[] = watchedSecretsFromEnvironment(env)

  if (input.readSecretFile !== undefined) {
    const fileSecrets = await readEnvSecrets(input.workspaceRoot, input.readSecretFile)
    if (!fileSecrets.ok) {
      return {
        ok: false,
        code: 'PROMPT_UNCHECKED',
        reason: `the prompt could not be checked for credentials, so nothing was sent — ${fileSecrets.reason}`,
      }
    }
    secrets.push(...fileSecrets.secrets)
  }

  const outcome = await modelSuggestions({
    provider: model.provider as LlmProvider,
    project: input.project,
    commands: judgeDeclaredCommands({
      permitted: input.permitted,
      workspaceRoot: input.workspaceRoot,
    }).allowed,
    permitted: input.permitted,
    workspaceRoot: input.workspaceRoot,
    runId: input.runId,
    ceiling: input.ceiling,
    ranArgvs: input.ranArgvs,
    ranLabels: input.ranLabels,
    changedFiles: input.changedFiles,
    costMs: input.costMs,
    secrets,
  }).suggestions()

  if (!outcome.ok) {
    // **Never the scripted suggestions in its place.**
    return { ok: false, code: outcome.code, reason: outcome.reason }
  }

  return {
    ok: true,
    mode: 'llm',
    suggestions: outcome.suggestions,
    refused: outcome.refused,
    reason: 'the model was asked what else could be tried',
  }
}
