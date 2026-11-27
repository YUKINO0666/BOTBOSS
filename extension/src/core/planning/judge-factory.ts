import type { LlmProvider } from '@/llm/provider'

import { chooseModel, watchedSecretsFromEnvironment } from './llm-provider'
import { modelJudgement, type JudgeSeam, type ModelJudgementOutcome } from './model-judgement'

/**
 * The judge, out of the environment (D-181).
 *
 * > the model reads the evidence and says what it means
 *
 * ## Why this is a factory and not a call
 *
 * **The environment is read in one place** ✅ ✅ — the same
 * `chooseModel` ✅ ✅ and the same `watchedSecretsFromEnvironment` ✅ ✅ the
 * planner's factory uses ✅ ✅ ⇒ ⇒ ⇒ ⇒ and a reader that could drift from
 * the planner's reader would make the two paths disagree about the same
 * machine ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## What it refuses
 *
 * **No model** ✅ ✅ ⇒ *"there is no model to ask"* ✅ ✅ ⇒ ⇒ and **no
 * credentials to watch for** ✅ ✅ ⇒ *"the prompt could not be checked"* ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ and **neither fails the run** ✅ ✅ ⇒ ⇒ ⇒ ⇒ the run happened ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function judgeFromEnvironment(
  env: Record<string, string | undefined> = process.env,
): JudgeSeam {
  const model = chooseModel(env)
  const secrets = watchedSecretsFromEnvironment(env)

  return async (input): Promise<ModelJudgementOutcome> => {
    if (!model.ok) {
      return {
        ok: false,
        code: 'NO_MODEL',
        reason: `the model could not be asked: ${model.reason}`,
      }
    }

    if (secrets.length === 0) {
      return {
        ok: false,
        code: 'PROMPT_UNCHECKED',
        reason:
          'the prompt could not be checked for credentials, so nothing was sent — there was nothing to watch for',
      }
    }

    return modelJudgement({
      provider: model.provider as LlmProvider,
      secrets,
      label: input.label,
      status: input.status,
      ...(input.exitCode === undefined ? {} : { exitCode: input.exitCode }),
      excerpt: input.excerpt,
      changed: input.changed,
      tests: input.tests,
    }).judgement()
  }
}
