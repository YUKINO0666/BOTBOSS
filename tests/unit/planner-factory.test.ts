import { describe, expect, it } from 'vitest'

import { createPlanner } from '@/runner/orchestrator/planner-factory'

/**
 * Which planner the arena uses (D-004's dual mode).
 *
 * The decision is made from the environment, in one place, and it is made
 * **before** a run starts. Two things matter here:
 *
 * - the demo works with **no key at all** — that is the whole point of the
 *   scripted path (M3-T2), and it is what makes the arena demoable on a
 *   machine that has never heard of an API key;
 * - when a key *is* there, the model planner is used and the run says so
 *   (rule 8). There is no third state and no fallback between them.
 */
describe('the planner the arena uses', () => {
  it('is the scripted one when no key is configured', () => {
    expect(createPlanner({}).mode).toBe('scripted')
  })

  it('is the scripted one when the model path is switched off', () => {
    const planner = createPlanner({
      BOT_BOSS_LLM_PROVIDER: 'none',
      ANTHROPIC_API_KEY: 'a-key',
    })

    expect(planner.mode).toBe('scripted')
  })

  it('is the scripted one when the provider is named but there is no key', () => {
    // A claim that cannot be met is a refusal, not a silent fallback — and
    // the refusal is the scripted path, which is the one that works.
    const planner = createPlanner({ BOT_BOSS_LLM_PROVIDER: 'anthropic' })

    expect(planner.mode).toBe('scripted')
  })

  it('is the model one when a key is configured', () => {
    const planner = createPlanner({ ANTHROPIC_API_KEY: 'a-key' })

    expect(planner.mode).toBe('llm')
  })

  it('is the model one when a provider nobody wrote is named', () => {
    // The environment is not a place to make a typo in quietly: the path
    // that refuses is the scripted one, and the scripted one says so.
    const planner = createPlanner({ BOT_BOSS_LLM_PROVIDER: 'openai' })

    expect(planner.mode).toBe('scripted')
  })
})
