import { scriptedPlanner, type Planner } from '@/domain/plans/planner'

import { anthropicProvider } from '@/llm/anthropic'
import { modelPlanner } from '@/llm/model-planner'
import { readLlmConfig } from '@/llm/provider'
import { fetchTargetPages, plannerPages } from '@/runner/target/target-pages'
import { fingerprint } from '@/runner/evidence/digest'

/**
 * Which planner the arena uses.
 *
 * D-004's dual mode, decided once and in one place:
 *
 * - **No provider configured** → the **scripted** planner. The arena works
 *   with no key, no network and no account; the demo's value never depends
 *   on the model being available.
 * - **A provider configured** → the **model** planner. The plan comes from a
 *   model, and the run says so (rule 8) — the plan panel shows the mode, and
 *   the evidence carries it.
 *
 * ## There is no fallback between them
 *
 * When the model path cannot produce a plan — the key is refused, the model
 * times out, the answer is not a plan — the model planner **refuses** and
 * the arena says why. It does not quietly produce the scripted plan instead.
 *
 * That is the whole of rule 8 in one decision: a run that says `llm` must
 * have had a model write its plan, and a run that says `scripted` must not.
 * A silent fallback would make the label a choice rather than a fact, and a
 * label that can be anything is worth nothing. An operator who wants the
 * scripted path says so in the environment — `BOT_BOSS_LLM_PROVIDER=none` —
 * and gets it, loudly.
 *
 * Server-only: it reads the environment and holds a key.
 */
export function createPlanner(
  env: Record<string, string | undefined> = process.env,
): Planner {
  const config = readLlmConfig(env)

  if (!config.ok) {
    return scriptedPlanner()
  }

  return modelPlanner({
    provider: anthropicProvider({
      apiKey: config.apiKey,
      model: config.model,
      baseUrl: config.baseUrl,
    }),
    readPages: async ({ brief, target }) => {
      // **The pages a planner is shown** (M11-T1). A mission names the page
      // it is about; an **objective** names no page, so the planner is shown
      // the target's own front page — and the objective's own words have to
      // lead it to the rest.
      const missionPath = brief.kind === 'mission' ? brief.mission.targetPath : '/'
      const paths = plannerPages(target, missionPath)
      return fetchTargetPages(target, paths)
    },
    // **The objective's own id** (M11-T1). A digest of the person's words —
    // the arena holds the fingerprint, so the domain stays pure.
    fingerprint,
  })
}
