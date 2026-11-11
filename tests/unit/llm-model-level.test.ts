import { describe, expect, it } from 'vitest'

import { bossCatalogue } from '@/domain/rogue/level/author'
import { faultFamily, type FaultFamily } from '@/domain/rogue/fault-grammar'
import { modelLevelAuthor } from '@/llm/model-level'
import type { LlmFailureCode, LlmOutcome, LlmProvider, LlmRequest } from '@/llm/provider'
import { createLevelAuthor } from '@/runner/orchestrator/level-author-factory'

/**
 * The **model level author** (M9-T8).
 *
 * ## What is being held here
 *
 * The model path answers four ways, and each has its own rule:
 *
 * 1. an answer that **is** a level → the level, and the label `llm`;
 * 2. an answer that is **not** a level → asked for **once more**, with the
 *    complaint in the prompt, because a model told what was wrong fixes it;
 * 3. a **timeout** or a **rate limit** → not asked again, because it is not
 *    the model's fault and asking again only makes the person wait;
 * 4. and a model that cannot write the level → a **refusal**, never a
 *    procedural level wearing the label `llm` (rule 8).
 *
 * The last one is the important one. A model path that quietly drew a level
 * and called it `llm` would make the label a choice rather than a fact, and a
 * label that can be anything is worth nothing — so the seam has **no
 * fallback** and the tests below hold that.
 *
 * ## The provider is faked, and it is faked faithfully
 *
 * The fake **parses the answer against the schema the request carried** and
 * says `MALFORMED` when it does not fit, exactly as the real adapter does. A
 * fake that handed back whatever it was given would let a broken mapping look
 * green.
 */

/** What the fake provider is told to answer, in order. */
type Scripted =
  | { kind: 'value'; value: unknown }
  | { kind: 'failure'; code: LlmFailureCode; reason: string }

/** A provider that answers from a script, and remembers what it was asked. */
function scriptedProvider(script: Scripted[]) {
  const prompts: string[] = []

  const provider: LlmProvider = {
    name: 'scripted',
    async complete<T>(request: LlmRequest<T>): Promise<LlmOutcome<T>> {
      prompts.push(request.user)

      const next = script[prompts.length - 1]
      if (next === undefined) {
        return { ok: false, code: 'PROVIDER_ERROR', reason: 'the script ran out of answers' }
      }
      if (next.kind === 'failure') {
        return { ok: false, code: next.code, reason: next.reason }
      }

      const parsed = request.schema.safeParse(next.value)
      if (!parsed.success) {
        return {
          ok: false,
          code: 'MALFORMED',
          reason: 'the answer did not fit the shape it was asked for',
        }
      }

      return {
        ok: true,
        value: parsed.data,
        model: 'scripted',
        usage: { inputTokens: 1, outputTokens: 1 },
      }
    },
  }

  return { provider, prompts }
}

/** A draft that names a boss the shop has. */
function aGoodDraft() {
  return {
    boss: { code: 'BOSS-01', scenario: 'one-light-item' },
    archetypes: ['home', 'basket'],
    objectiveEn: 'The total equals subtotal, minus discount, plus shipping, plus VAT.',
    objectiveTh: 'ยอดรวมต้องเท่ากับยอดรวมสินค้า ลบส่วนลด บวกค่าจัดส่ง แล้วบวกภาษีมูลค่าเพิ่ม',
  }
}

describe('a model that writes a level', () => {
  it('becomes a level, labelled as the model’s', async () => {
    const { provider } = scriptedProvider([{ kind: 'value', value: aGoodDraft() }])
    const outcome = await modelLevelAuthor({ provider }).author({
      seed: 'seed-0001',
      app: 'shop',
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.mode).toBe('llm')
    expect(outcome.level.app).toBe('shop')
    expect(outcome.level.seed).toBe('seed-0001')
    expect(outcome.level.boss.familyId).toBe('cart-total-omits-shipping')
  })

  it('is shown the brief and never the symptom', async () => {
    const { provider, prompts } = scriptedProvider([{ kind: 'value', value: aGoodDraft() }])
    await modelLevelAuthor({ provider }).author({ seed: 'seed-0001', app: 'shop' })

    expect(prompts).toHaveLength(1)
    const prompt = prompts[0] ?? ''
    expect(prompt).toContain('BOSS-01')
    expect(prompt).toContain('the promise it must keep')
    expect(prompt.toLowerCase()).not.toContain('cart-total-omits-shipping')
    expect(prompt.toLowerCase()).not.toContain('the total ignores the shipping line')
  })
})

describe('an answer that is not a level', () => {
  it('is asked for once more, with the complaint', async () => {
    // The first answer names a scenario that does not exist; the second is
    // good. The complaint is in the second prompt, so the model is told what
    // was wrong rather than only being told "no".
    const { provider, prompts } = scriptedProvider([
      { kind: 'value', value: { ...aGoodDraft(), boss: { code: 'BOSS-01', scenario: 'nope' } } },
      { kind: 'value', value: aGoodDraft() },
    ])

    const outcome = await modelLevelAuthor({ provider }).author({
      seed: 'seed-0001',
      app: 'shop',
    })

    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toContain('YOUR PREVIOUS ANSWER WAS REFUSED')
    expect(prompts[1]).toContain('has no scenario called "nope"')

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.mode).toBe('llm')
  })

  it('is asked for only once more', async () => {
    const { provider, prompts } = scriptedProvider([
      { kind: 'value', value: { ...aGoodDraft(), boss: { code: 'BOSS-01', scenario: 'nope' } } },
      { kind: 'value', value: { ...aGoodDraft(), boss: { code: 'BOSS-01', scenario: 'nope-either' } } },
    ])

    const outcome = await modelLevelAuthor({ provider }).author({
      seed: 'seed-0001',
      app: 'shop',
    })

    // One retry, and only one: a third attempt would be the arena asking
    // again and again.
    expect(prompts).toHaveLength(2)
    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('INVALID_LEVEL')
    expect(outcome.reason).toContain('has no scenario called "nope-either"')
  })

  it('is refused when the answer does not fit the shape', async () => {
    // The provider is the one that says `MALFORMED`, and that is retried
    // once — an answer that arrived and could not be read is the model's to
    // fix.
    const { provider, prompts } = scriptedProvider([
      { kind: 'value', value: { boss: { code: 'BOSS-01' } } },
      { kind: 'value', value: aGoodDraft() },
    ])

    const outcome = await modelLevelAuthor({ provider }).author({
      seed: 'seed-0001',
      app: 'shop',
    })

    expect(prompts).toHaveLength(2)
    expect(prompts[1]).toContain('YOUR PREVIOUS ANSWER WAS REFUSED')
    expect(outcome.ok).toBe(true)
  })
})

describe('a model that could not be asked', () => {
  it('is not asked again after a timeout', async () => {
    const { provider, prompts } = scriptedProvider([
      { kind: 'failure', code: 'TIMEOUT', reason: 'the model took too long' },
      { kind: 'value', value: aGoodDraft() },
    ])

    const outcome = await modelLevelAuthor({ provider }).author({
      seed: 'seed-0001',
      app: 'shop',
    })

    // A timeout is not the model's fault, and asking again only makes the
    // person wait longer.
    expect(prompts).toHaveLength(1)
    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_MODEL')
    expect(outcome.reason).toContain('the model took too long')
  })

  it('is not asked again after a rate limit', async () => {
    const { provider, prompts } = scriptedProvider([
      { kind: 'failure', code: 'RATE_LIMITED', reason: 'slow down' },
      { kind: 'value', value: aGoodDraft() },
    ])

    const outcome = await modelLevelAuthor({ provider }).author({
      seed: 'seed-0001',
      app: 'shop',
    })

    expect(prompts).toHaveLength(1)
    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_MODEL')
  })

  it('does not fall back to a procedural level', async () => {
    // The whole of rule 8 in one assertion: a model path that cannot write a
    // level **refuses**, and it does not draw one and call it `llm`.
    const { provider } = scriptedProvider([
      { kind: 'failure', code: 'AUTH', reason: 'the key was refused' },
    ])

    const outcome = await modelLevelAuthor({ provider }).author({
      seed: 'seed-0001',
      app: 'shop',
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('NO_MODEL')
    expect('level' in outcome).toBe(false)
    expect(outcome).not.toHaveProperty('mode')
  })
})

describe('a prompt that would carry the answer', () => {
  it('is refused, and the model is never asked', async () => {
    // The catalogue is handed in, because the real one does not leak — and a
    // refusal that cannot be shown to fail is not a check.
    const family = bossCatalogue('shop')[0]
    expect(family).toBeDefined()
    if (family === undefined) return

    const doctored: FaultFamily = { ...family, titleEn: family.symptomEn }
    const { provider, prompts } = scriptedProvider([{ kind: 'value', value: aGoodDraft() }])

    const outcome = await modelLevelAuthor({ provider, families: [doctored] }).author({
      seed: 'seed-0001',
      app: 'shop',
    })

    expect(prompts).toHaveLength(0)
    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.code).toBe('UNSAFE_PROMPT')
    expect(outcome.reason).toContain('the prompt would have carried the answer with it')
  })
})

describe('which author the arena picks', () => {
  it('picks the procedural author when the model path is switched off', () => {
    const author = createLevelAuthor({ BOT_BOSS_LLM_PROVIDER: 'none' })
    expect(author.mode).toBe('procedural')
  })

  it('picks the procedural author when there is no key', () => {
    const author = createLevelAuthor({})
    expect(author.mode).toBe('procedural')
  })

  it('picks the model author when a provider is configured', () => {
    const author = createLevelAuthor({
      BOT_BOSS_LLM_PROVIDER: 'anthropic',
      ANTHROPIC_API_KEY: 'sk-ant-not-a-real-key',
    })
    expect(author.mode).toBe('llm')
  })

  it('picks the model author when only a key is set', () => {
    const author = createLevelAuthor({ ANTHROPIC_API_KEY: 'sk-ant-not-a-real-key' })
    expect(author.mode).toBe('llm')
  })
})

describe('the level the model wrote', () => {
  it('keeps the boss private', async () => {
    const { provider } = scriptedProvider([{ kind: 'value', value: aGoodDraft() }])
    const outcome = await modelLevelAuthor({ provider }).author({
      seed: 'seed-0001',
      app: 'shop',
    })
    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return

    const family = faultFamily(outcome.level.boss.familyId)
    expect(family).toBeDefined()
    if (family === undefined) return

    // The private face stays on the server: the level names the boss, and the
    // boss's id is the fault itself.
    expect(family.app).toBe('shop')
  })
})
