import { findMission } from '@/domain/missions/catalog'
import { objectiveMissionId, type Fingerprint } from '@/domain/objectives/brief'
import type { Planner, PlannerOutcome, PlannerRequest } from '@/domain/plans/planner'
import type { TargetPage, TargetPageRefusal } from '@/domain/targets/target-page'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

import { modelPlanToPlan, ModelPlanWireSchema } from '@/llm/plan-schema'
import { buildPlanPrompt, type PlanPromptContext, type PlannerBrief } from '@/llm/plan-prompt'
import type { LlmProvider } from '@/llm/provider'

/**
 * The model planner — the plan a model writes.
 *
 * This is the half of M3-T1 that turns an answer into a plan. The adapter
 * (`src/llm/anthropic.ts`) knows how to ask a model a question and get a
 * typed answer back; this module knows what a question is worth asking and
 * what a refusal means.
 *
 * ## The order of the four steps
 *
 * 1. **Look up the mission.** A mission the catalogue does not have is
 *    refused — there is nothing to plan for.
 * 2. **Read the target's pages**, through the guard. This is the model's
 *    only look at the target, and it is **read-only**: a GET, no cookies, no
 *    state, every hop re-checked against the same allowlist a run uses. The
 *    pages come in through an injected reader, so this module has no idea
 *    how they were fetched and can be tested without a network.
 * 3. **Ask.** The brief, the target's declaration and the pages go into the
 *    prompt; the model answers in the flat shape `ModelPlanWireSchema`
 *    describes.
 * 4. **Judge the answer** with the project's own rules: `modelPlanToPlan`
 *    turns it into real actions and real checks, and `parseTestPlan` has the
 *    last word. A plan that is not a plan is refused, and the reason is said
 *    in words a person can read.
 *
 * ## The one retry
 *
 * An answer that arrives and is **not usable** — a step with a field its
 * action does not have, a check about a step that could never answer it, a
 * click called `read` — is asked for **once more**, with the complaint in
 * the prompt. A model that is told "your step 3 carried a url" fixes step 3.
 *
 * One retry, and only for that: a timeout, a rate limit or a refused key is
 * not the model's fault and asking again would only make the person wait
 * longer. A refusal is also not retried — the model declined, and a
 * declined answer is an answer.
 *
 * ## No fallback, ever
 *
 * When the model path cannot produce a plan, this planner **refuses**. It
 * does not fall back to the scripted plan: rule 8 says every run says where
 * its plan came from, and a plan the model did not write must never be
 * labelled `llm`. The arena's own choice — model planner or scripted
 * planner — is made in `src/runner/orchestrator/planner-factory.ts`, from
 * the environment, before the run starts.
 */

/** How the target's pages are read. Injected, so this module needs no network. */
export type PageReader = (context: {
  /** The question the plan is for. */
  brief: PlannerBrief
  target: TargetDeclaration
}) => Promise<{ pages: readonly TargetPage[]; refused: readonly TargetPageRefusal[] }>

export type ModelPlannerOptions = {
  /** The model to ask. */
  provider: LlmProvider
  /** How the target's pages are read. */
  readPages: PageReader
  /**
   * How the **objective's** own id is made (M11-T1).
   *
   * A digest, **given** to this module rather than reached for — the domain
   * is pure, and this module must stay importable by the extension (D-056).
   */
  fingerprint?: Fingerprint
  /** The most the answer may cost, in tokens. */
  maxTokens?: number
  /** How much thinking the model should do. */
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max'
  /** How many extra attempts an unusable answer gets. Default: one. */
  retries?: number
}

/** The most an answer may cost, in tokens. */
export const DEFAULT_MAX_TOKENS = 16_000

/**
 * A planner whose plans come from a model.
 */
export function modelPlanner(options: ModelPlannerOptions): Planner {
  const maxTokens = options.maxTokens ?? DEFAULT_MAX_TOKENS
  const retries = options.retries ?? 1

  return {
    mode: 'llm',

    async plan(request: PlannerRequest): Promise<PlannerOutcome> {
      // **The question** — a mission the project ships, or an objective a
      // person wrote (M11-T1). A mission the catalogue does not have is
      // refused: there is nothing to plan for.
      let brief: PlannerBrief
      let missionId: string

      if (request.kind === 'objective') {
        brief = { kind: 'objective', brief: request.brief }
        missionId = objectiveMissionId(
          request.brief,
          options.fingerprint ?? ((value: string) => value),
        )
      } else {
        const mission = findMission(request.missionId)
        if (mission === undefined) {
          return {
            ok: false,
            code: 'NO_PLAN',
            reason: `the arena does not know a mission called "${request.missionId}"`,
          }
        }
        brief = { kind: 'mission', mission }
        missionId = request.missionId
      }

      const read = await options.readPages({ brief, target: request.target })

      if (read.pages.length === 0) {
        // The model's eyes are closed. A plan written from the brief alone
        // would carry selectors nobody has ever seen, and the person would
        // be asked to approve a page full of guesses. So the planner says so
        // instead.
        const why =
          read.refused.length > 0
            ? read.refused.map((refusal) => `${refusal.url}: ${refusal.reason}`).join('; ')
            : 'the target answered nothing'
        return {
          ok: false,
          code: 'TARGET_UNREACHABLE',
          reason: `the target's pages could not be read, so a plan would be a guess — ${why}`,
        }
      }

      const context: PlanPromptContext = {
        brief,
        target: request.target,
        pages: read.pages,
        refused: read.refused,
      }

      let complaint: string | undefined

      for (let attempt = 0; attempt <= retries; attempt += 1) {
        const prompt = buildPlanPrompt({ ...context, complaint })

        const answer = await options.provider.complete({
          system: prompt.system,
          user: prompt.user,
          maxTokens,
          schema: ModelPlanWireSchema,
          ...(options.effort === undefined ? {} : { effort: options.effort }),
        })

        if (!answer.ok) {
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

        const mapping = modelPlanToPlan(answer.value, {
          missionId,
          target: request.target,
        })

        if (mapping.ok) {
          return {
            ok: true,
            mode: 'llm',
            plan: mapping.plan,
            repaired: mapping.repaired,
          }
        }

        if (attempt < retries) {
          complaint = mapping.reason
          continue
        }

        return { ok: false, code: 'INVALID_PLAN', reason: mapping.reason }
      }

      // The loop always returns from inside; this is here so the function
      // cannot fall off the end if the shape of the loop ever changes.
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: 'the model did not produce a plan the runner can run',
      }
    },
  }
}
