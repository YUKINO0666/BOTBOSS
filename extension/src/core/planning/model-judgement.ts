import type { WatchedSecret } from '@/domain/evidence/secret-scan'
import type { LlmProvider } from '@/llm/provider'

import { buildModelJudgementPrompt } from './model-judgement-prompt'
import {
  modelJudgementToJudgement,
  ModelJudgementWireSchema,
  type ModelJudgement,
} from './model-judgement-schema'
import { describeFindings, scanPrompt } from './prompt-secret-scan'

/**
 * The model's judgement of a run (D-181).
 *
 * > the model reads the evidence and says what it means
 *
 * ## A third ask, and why it is a third ask
 *
 * The plan's question is *"what will be run"* ✅ ✅ and the hypotheses' is
 * *"what could break"* ✅ ✅ ⇒ ⇒ ⇒ and **this one is *"what did the run
 * find"* ✅ ✅ ⇒ ⇒ ⇒ — **the third question, asked after the run** ✅ ✅ ⇒ ⇒
 * ⇒ ⇒ and a model that is asked all three at once answers all three badly
 * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## The three things this module keeps
 *
 * 1. **The prompt is scanned before it is sent** (D-090) ✅ ✅ — the same
 *    scan, the same place ✅ ✅ ⇒ ⇒ ⇒ ⇒ and **a prompt that cannot be
 *    checked does not go** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 * 2. **One retry, and only for an answer that arrived and was unusable** ✅ ✅
 *    ⇒ ⇒ ⇒ ⇒ ⇒ — a timeout or a rate limit is not the model's fault ✅ ✅.
 * 3. **A failure here never fails the run** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — the run
 *    happened, and the report says what it found ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and a
 *    missing judgement is **said** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */

/**
 * **The seam** (D-181) ✅ ✅ — how a caller asks the model to read a run ✅ ✅.
 *
 * **A seam, not the provider** ✅ ✅ — so the journey ✅ ✅ and the executor ✅
 * ✅ do not know how a model is built ✅ ✅ ⇒ ⇒ ⇒ ⇒ and a test can hand them
 * an answer ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export type JudgeSeam = (input: {
  readonly label: string
  readonly status: string
  readonly exitCode?: number
  readonly excerpt: string
  readonly changed: readonly string[]
  readonly tests: readonly string[]
}) => Promise<ModelJudgementOutcome>

/** What the judgement planner was given. */
export type ModelJudgementOptions = {
  /** The model to ask. */
  readonly provider: LlmProvider
  /** The command that failed, as a person reads it. */
  readonly label: string
  /** What came of it. */
  readonly status: string
  /** Its exit code, when it had one. */
  readonly exitCode?: number
  /** What the command printed — the excerpt. */
  readonly excerpt: string
  /** The files that changed, project-relative. */
  readonly changed: readonly string[]
  /** The tests that read the change, project-relative. */
  readonly tests: readonly string[]
  /**
   * The credentials the prompt must not carry.
   *
   * **Required, and not optional on purpose** — the same reason the plan's
   * ask requires it (D-090): a guard that can be turned off by leaving a
   * field out is not a guard ✅ ✅.
   */
  readonly secrets: readonly WatchedSecret[]
  /** The most the answer may cost, in tokens. */
  readonly maxTokens?: number
  /** How much thinking the model should do. */
  readonly effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'
  /** How many extra attempts an unusable answer gets. Default: one. */
  readonly retries?: number
}

/** What the judgement planner decided. */
export type ModelJudgementOutcome =
  | { ok: true; mode: 'llm'; judgement: ModelJudgement }
  | {
      ok: false
      /**
       * The named failure.
       *
       * - `NO_MODEL` — the model could not be asked, or could not answer.
       * - `INVALID_JUDGEMENT` — the model answered, and the answer is not a
       *   judgement.
       * - `SECRET_IN_PROMPT` — the prompt would have carried a credential, so
       *   **nothing was sent** (D-090).
       * - `PROMPT_UNCHECKED` — the prompt could not be checked, so **nothing
       *   was sent**.
       */
      code: 'NO_MODEL' | 'INVALID_JUDGEMENT' | 'SECRET_IN_PROMPT' | 'PROMPT_UNCHECKED'
      /** Why, in words a person can be shown. Never carries a credential. */
      readonly reason: string
    }

/** The most an answer may cost, in tokens. */
export const DEFAULT_JUDGEMENT_MAX_TOKENS = 2_000

/**
 * The path that asks a model what a run found.
 */
export function modelJudgement(options: ModelJudgementOptions): {
  readonly mode: 'llm'
  judgement(): Promise<ModelJudgementOutcome>
} {
  const maxTokens = options.maxTokens ?? DEFAULT_JUDGEMENT_MAX_TOKENS
  const retries = options.retries ?? 1

  return {
    mode: 'llm',

    async judgement(): Promise<ModelJudgementOutcome> {
      let complaint: string | undefined

      for (let attempt = 0; attempt <= retries; attempt += 1) {
        const prompt = buildModelJudgementPrompt({
          label: options.label,
          status: options.status,
          ...(options.exitCode === undefined ? {} : { exitCode: options.exitCode }),
          excerpt: options.excerpt,
          changed: options.changed,
          tests: options.tests,
          ...(complaint === undefined ? {} : { complaint }),
        })

        // **The scan, immediately before the prompt leaves** (D-090) ✅ ✅.
        const scan = scanPrompt(prompt.user, options.secrets)

        if (scan.watched === 0) {
          return {
            ok: false,
            code: 'PROMPT_UNCHECKED',
            reason:
              'the prompt could not be checked for credentials, so nothing was sent — there was nothing to watch for',
          }
        }

        if (scan.findings.length > 0) {
          // **The reason names the secret and the line, never the value.**
          return {
            ok: false,
            code: 'SECRET_IN_PROMPT',
            reason: `the prompt would have carried a credential, so nothing was sent — ${describeFindings(scan.findings)}`,
          }
        }

        const answer = await options.provider.complete({
          system: prompt.system,
          user: prompt.user,
          maxTokens,
          schema: ModelJudgementWireSchema,
          ...(options.effort === undefined ? {} : { effort: options.effort }),
        })

        if (!answer.ok) {
          // **Only a malformed answer is asked for again.**
          if (answer.code === 'MALFORMED' && attempt < retries) {
            complaint = `the answer could not be read: ${answer.reason}`
            continue
          }
          return {
            ok: false,
            code: 'NO_MODEL',
            reason: `the model could not be asked: ${answer.reason}`,
          }
        }

        // **The answer is judged by this project's own rules** — a file this
        // run does not know is refused ✅ ✅ ⇒ ⇒ ⇒ and so is an answer that
        // named none of them ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
        const mapping = modelJudgementToJudgement(answer.value, {
          changed: options.changed,
          tests: options.tests,
        })

        if (mapping.ok) {
          return { ok: true, mode: 'llm', judgement: mapping.judgement }
        }

        if (attempt < retries) {
          complaint = mapping.reason
          continue
        }

        return { ok: false, code: 'INVALID_JUDGEMENT', reason: mapping.reason }
      }

      return {
        ok: false,
        code: 'INVALID_JUDGEMENT',
        reason: 'the model did not produce a judgement of what the run found',
      }
    },
  }
}
