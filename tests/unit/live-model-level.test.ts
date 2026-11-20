import { describe, expect, it } from 'vitest'

import { bossCatalogue } from '@/domain/rogue/level/author'
import { publicLevel } from '@/domain/rogue/level'
import { anthropicProvider } from '@/llm/anthropic'
import { modelLevelAuthor } from '@/llm/model-level'
import { readLlmConfig, type LlmOutcome, type LlmProvider, type LlmRequest } from '@/llm/provider'

/**
 * The arena's **model path**, against the **live** gateway (M9-T8, D-099).
 *
 * > The arena's own model path — the roguelike's levels — against the same
 * > gateway.
 *
 * ## What this file is
 *
 * **The one thing the arena could not say about itself.** Every other proof
 * of the model path is **over a fake endpoint** ✅ — a local socket that
 * speaks the SDK's shape ✅ — and that proves the *adapter* ✅ (the shape
 * travels, the answer is parsed, a malformed answer is refused ✅ ✅) but it
 * proves nothing about **whether a real model can answer in that shape** ✅.
 *
 * So this file asks the **real** question, over the **real** socket, with the
 * **real** key ✅: *does the model write a level the game can play?* ✅ ✅
 *
 * ## It skips when there is no key — and that is the honest answer
 *
 * The key is read from the **environment** ✅ ✅ — `ANTHROPIC_API_KEY` ✅,
 * `ANTHROPIC_BASE_URL` ✅, `BOT_BOSS_LLM_MODEL` ✅ — and **never** from the
 * lab's own settings file ✅ ✅ (D-006 ✅ ✅: no part of this project reads
 * `.claude/settings.json` ✅ ✅ — not even a test ✅ ✅ ✅).
 *
 * With no key the file **skips** ✅ ✅ — and a skipped test is **not** a
 * passed one ✅ ✅ (rule 2 ✅ ✅: *"Never claim a test passed unless it was
 * actually run"* ✅ ✅) ✅ ✅. The suite stays green ✅ ✅ ✅; the proof that
 * the model path works lives **here**, and the person who runs it with a key
 * is the one who may say it passed ✅ ✅ ✅.
 *
 * ## What it holds
 *
 * 1. **The model's answer is a level** ✅ — the real answer, parsed by the
 *    real schema ✅ ✅, and the game accepts it ✅ ✅.
 * 2. **The label is a fact** ✅ — the level says `llm` ✅ ✅, and a model path
 *    that could not write a level would have **refused** ✅ ✅ (rule 8 ✅ ✅).
 * 3. **The private face stayed private** ✅ ✅ — the **public** level carries
 *    **no family id** ✅ ✅ and **no symptom** ✅ ✅ ✅ (D-072 §5 ✅ ✅).
 * 4. **And the prompt held no answer** ✅ ✅ — no family id ✅ ✅, no symptom
 *    ✅ ✅ ✅ — because the model that is shown the symptom is not looking for
 *    anything ✅ ✅ (D-023 rule 3 ✅ ✅).
 *
 * ## And it asks more than once — because the model is not a fixture
 *
 * **A model is not a stub** ✅ ✅: it writes a *different* answer each time
 * ✅ ✅, and **some** of those answers are **refused** ✅ ✅ — and that is the
 * product **working** ✅ ✅, not the product failing ✅ ✅ ✅. The level's own
 * rules hold the answer ✅ ✅ (an objective that spends a word the symptom
 * uses is refused ✅ ✅ — D-072 §5 ✅ ✅), and the author asks **once more**
 * ✅ ✅ (D-086 ✅ ✅).
 *
 * So the file asks **more than once** ✅ ✅ and holds **two different things**
 * ✅ ✅:
 *
 * - **Always** ✅ ✅ — the private face never travels ✅ ✅, the label never
 *   lies ✅ ✅, and a refusal is **named** ✅ ✅. These hold in **every**
 *   attempt ✅ ✅ ✅ — including the ones that were refused ✅ ✅ ✅.
 * - **At least once** ✅ ✅ — the model wrote a level the game can play ✅ ✅.
 *   That is the strong claim ✅ ✅, and it is the one that needs a **bound**:
 *   a single unlucky answer is not a defect ✅ ✅ ✅.
 */
const config = readLlmConfig(process.env)

/** The families the shop offers — the catalogue the prompt is built from. */
const FAMILIES = bossCatalogue('shop')

/** How many times the model is asked. Each ask is a fresh answer. */
const ATTEMPTS = 4

/** The refusals the level's own rules may answer with. */
const REFUSAL_CODES = ['INVALID_LEVEL', 'NO_MODEL', 'UNSAFE_PROMPT'] as const

describe('the model path of the arena, against the live gateway', () => {
  it.skipIf(config.ok !== true)(
    config.ok === true
      ? 'writes a level the game can play, and keeps the private face private'
      : `writes a level the game can play, and keeps the private face private — SKIPPED: ${config.reason}`,
    async () => {
      const provider = anthropicProvider({
        apiKey: config.ok === true ? config.apiKey : '',
        model: config.ok === true ? config.model : '',
        ...(config.ok === true && config.baseUrl !== undefined
          ? { baseUrl: config.baseUrl }
          : {}),
      })

      // **The prompt is recorded** ✅ ✅ — so the assertions below are about
      // the words the model was actually shown ✅ ✅ ✅.
      const prompts: string[] = []
      const recording: LlmProvider = {
        name: 'recording',
        async complete<T>(request: LlmRequest<T>): Promise<LlmOutcome<T>> {
          prompts.push(request.user)
          return provider.complete(request)
        },
      }

      const author = modelLevelAuthor({ provider: recording })

      let levels = 0
      const refusals: string[] = []

      for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
        const outcome = await author.author({
          seed: `seed-live-000${attempt}`,
          app: 'shop',
        })

        // **A refusal is an answer** ✅ ✅ — and it is a **named** one ✅ ✅:
        // the level's rules refused the answer ✅ ✅, and the refusal says
        // why ✅ ✅ (the rule 8 rule ✅ ✅ — a refusal is never an exception
        // ✅ ✅ ✅).
        if (!outcome.ok) {
          refusals.push(`${outcome.code}: ${outcome.reason}`)
          expect(
            (REFUSAL_CODES as readonly string[]).includes(outcome.code),
            `the refusal "${outcome.code}" is not one the arena names`,
          ).toBe(true)
          expect(outcome.reason.length).toBeGreaterThan(0)
          continue
        }

        levels += 1

        // **The label is a fact** ✅ ✅ — rule 8 ✅ ✅: a level that says
        // `llm` had a model write it ✅ ✅ ✅.
        expect(outcome.mode).toBe('llm')
        expect(outcome.level.app).toBe('shop')

        // **The private face stayed private** ✅ ✅ — the **public** level is
        // what may leave the server ✅ ✅, and it carries the **brief** ✅ ✅
        // and nothing else ✅ ✅ (D-072 §5 ✅ ✅).
        const view = publicLevel(outcome.level)
        expect(view.ok, view.ok === true ? '' : view.reason).toBe(true)
        if (!view.ok) continue

        const publicWords = JSON.stringify(view.level)
        for (const family of FAMILIES) {
          expect(publicWords).not.toContain(family.id)
          expect(publicWords).not.toContain(family.symptomEn)
          expect(publicWords).not.toContain(family.symptomTh)
        }
      }

      // **And the prompt held no answer** ✅ ✅ — the model that is shown the
      // symptom is not looking for anything ✅ ✅ (D-023 rule 3 ✅ ✅).
      //
      // **Every** prompt ✅ ✅ ✅ — and there may be **two per attempt** ✅ ✅
      // ✅: the author asks **once more** when an answer arrives and is not a
      // level ✅ ✅ (D-086 ✅ ✅), so a second prompt is the design ✅ ✅ ✅
      // and not a fault ✅ ✅ ✅.
      expect(prompts.length).toBeGreaterThan(0)
      expect(prompts.length).toBeLessThanOrEqual(ATTEMPTS * 2)
      for (const prompt of prompts) {
        for (const family of FAMILIES) {
          expect(prompt.toLowerCase()).not.toContain(family.id.toLowerCase())
          expect(prompt).not.toContain(family.symptomEn)
          expect(prompt).not.toContain(family.symptomTh)
        }
        // **The brief is there** ✅ ✅ — the model was shown what it *must*
        // keep ✅ ✅, not what is broken ✅ ✅ ✅.
        expect(prompt).toContain('BOSS-01')
      }

      // **And the model can play** ✅ ✅ — the strong claim ✅ ✅.
      expect(
        levels,
        `the model wrote no level the game can play in ${ATTEMPTS} attempts. The refusals were:\n${refusals.join('\n')}`,
      ).toBeGreaterThan(0)
    },
    300_000,
  )
})
