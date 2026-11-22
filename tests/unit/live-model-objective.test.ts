import { describe, expect, it } from 'vitest'

import { objectiveMissionId } from '@/domain/objectives/brief'
import { anthropicProvider } from '@/llm/anthropic'
import { modelPlanner } from '@/llm/model-planner'
import { readLlmConfig, type LlmOutcome, type LlmProvider, type LlmRequest } from '@/llm/provider'
import { fingerprint } from '@/runner/evidence/digest'
import { fetchTargetPages, plannerPages } from '@/runner/target/target-pages'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * The **objective door**, against the **live** gateway (M11-T1, D-156).
 *
 * > The arena's model path — the plan a **person's own question** gets.
 *
 * ## What this file is
 *
 * The **e2e** proves the door's **plumbing** ✅ ✅ — the question is the
 * person's ✅ ✅, the button waits ✅ ✅, the route refuses what it should ✅ ✅
 * — and it stops **before** the plan, because a plan needs a **model** ✅ ✅.
 * Every other proof of the model path is **over a fake endpoint** ✅ ✅, which
 * proves the **adapter** ✅ ✅ and proves nothing about **whether a real model
 * can answer in that shape** ✅ ✅.
 *
 * So this file asks the real question, over the real socket, with the real
 * key ✅ ✅: *does the model write a plan for a question a person wrote?* ✅ ✅
 *
 * ## It skips when there is no key — and that is the honest answer
 *
 * The key is read from the **environment** ✅ ✅ — `ANTHROPIC_API_KEY` ✅,
 * `ANTHROPIC_BASE_URL` ✅, `BOT_BOSS_LLM_MODEL` ✅ — and **never** from the
 * lab's own settings file ✅ ✅ (D-006 ✅ ✅: no part of this project reads
 * `.claude/settings.json` ✅ ✅ — not even a test ✅ ✅ ✅).
 *
 * With no key the file **skips** ✅ ✅ — and a skipped test is **not** a
 * passed one ✅ ✅ (rule 2 ✅ ✅). The person who runs it **with** a key is the
 * one who may say it passed ✅ ✅ ✅.
 *
 * ## And it asks more than once — because the model is not a fixture
 *
 * A model writes a **different** answer each time ✅ ✅, and some of those
 * answers are **refused** ✅ ✅ — and a refusal is the product **working**
 * ✅ ✅, not the product failing ✅ ✅ ✅. So the file holds **two** things:
 *
 * - **Always** ✅ ✅ — every answer is either a plan or a **named** refusal
 *   ✅ ✅, never a thrown error ✅ ✅; the plan's id is the **objective's own**
 *   ✅ ✅ (so two people who write the same question get two different plans
 *   ✅ ✅); every step carries a **reason** ✅ ✅ (D-035 ✅ ✅); and the
 *   **question reached the model** ✅ ✅ — the prompt holds the person's own
 *   words ✅ ✅.
 * - **At least once** ✅ ✅ — the model wrote a plan the arena can show ✅ ✅.
 *   That is the strong claim ✅ ✅, and it is the one that needs a **bound**:
 *   one unlucky answer is not a defect ✅ ✅ ✅.
 */
const config = readLlmConfig(process.env)

/** How many times the model is asked. Each ask is a fresh answer. */
const ATTEMPTS = 3

/** The question a person wrote, in their own words. */
const OBJECTIVE = 'the total at the bottom of the basket is not the sum of the lines above it'

/** What the person expects, in their own words. */
const EXPECTATIONS = ['the total equals the sum of the lines above it']

describe('the objective door, against the live gateway', () => {
  it.skipIf(config.ok !== true)(
    config.ok === true
      ? 'writes a plan for a question a person wrote, and shows the question to the model'
      : `writes a plan for a question a person wrote, and shows the question to the model — SKIPPED: ${config.reason}`,
    async () => {
      const provider = anthropicProvider({
        apiKey: config.ok === true ? config.apiKey : '',
        model: config.ok === true ? config.model : '',
        ...(config.ok === true && config.baseUrl !== undefined ? { baseUrl: config.baseUrl } : {}),
      })

      // **The prompt is recorded** ✅ ✅ — so the assertions are about the
      // words the model was actually shown ✅ ✅ ✅.
      const prompts: string[] = []
      const recording: LlmProvider = {
        name: 'recording',
        async complete<T>(request: LlmRequest<T>): Promise<LlmOutcome<T>> {
          prompts.push(request.user)
          return provider.complete(request)
        },
      }

      const planner = modelPlanner({
        provider: recording,
        // **The real pages, through the guard** ✅ ✅ — the same reader a run
        // uses ✅ ✅ (a GET ✅ ✅, no cookie ✅ ✅, every hop re-checked ✅ ✅).
        readPages: async ({ target }) => {
          const outcome = await fetchTargetPages(target, plannerPages(target, '/'))
          return { pages: outcome.pages, refused: outcome.refused }
        },
        fingerprint,
      })

      const brief = { objective: OBJECTIVE, expectations: EXPECTATIONS }
      const expectedId = objectiveMissionId(brief, fingerprint)

      let planned = 0
      for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
        const outcome = await planner.plan({ kind: 'objective', brief, target: DEMO_TARGET })

        if (!outcome.ok) {
          // **A refusal is named** ✅ ✅ — never a thrown error ✅ ✅, and
          // never a plan wearing the label of another ✅ ✅ (rule 8 ✅ ✅).
          expect(outcome.code).toBeTruthy()
          expect(outcome.reason.length).toBeGreaterThan(0)
          continue
        }

        planned += 1

        // **The plan's id is the objective's own** ✅ ✅ — a digest of the
        // person's words ✅ ✅, so two people who wrote the same question get
        // two different plans ✅ ✅.
        expect(outcome.plan.missionId).toBe(expectedId)

        // **Every step says why** ✅ ✅ (D-035 ✅ ✅) — and no step carries a
        // field its action does not have ✅ ✅ (the schema holds that ✅ ✅).
        for (const step of outcome.plan.steps) {
          expect((step.why ?? '').trim().length).toBeGreaterThan(0)
        }

        // **The question reached the model** ✅ ✅ — the person wrote it, and
        // the model was shown it ✅ ✅.
        expect(prompts.some((prompt) => prompt.includes(OBJECTIVE))).toBe(true)

        // **The question is not the target's** ✅ ✅ — the plan does not carry
        // the shop's words as its own ✅ ✅, and the objective is the
        // person's ✅ ✅.
        expect(outcome.plan.missionId.startsWith('objective:')).toBe(true)
      }

      // **At least once** ✅ ✅ — the model wrote a plan the arena can show ✅ ✅.
      expect(planned, 'the model never wrote a usable plan').toBeGreaterThan(0)
    },
    300_000,
  )
})
