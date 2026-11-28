import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { suiteModelPath } from './setup-model-off'

/**
 * The unit suite's own shape (D-180 §4, applied to the arena).
 *
 * Two things about the suite itself, and both of them are **guards**: a
 * suite that says different things on different machines proves nothing about
 * the product, and a suite whose footprint is unbounded fails on a busy
 * machine for reasons that have nothing to do with the code under test.
 *
 * ## Why the guards read the config rather than the behaviour
 *
 * The **model path** is a fact about the **environment the suite runs in**,
 * and the environment is exactly what the guard is about ⇒ ⇒ ⇒. The
 * **worker bound** is a number in `vitest.config.mts` ⇒ ⇒ ⇒ — and a number
 * that is read from the file is a number a test can read too ⇒ ⇒ ⇒ (rule 10:
 * the guard has to live where the thing it guards lives ⇒ ⇒ ⇒ ⇒).
 *
 * ## And every guard here has been shown to fail
 *
 * **Four mutations, one at a time, in a throwaway git worktree** ⇒ ⇒ ⇒ — the
 * house's method (D-047 ⇒ ⇒ ⇒) ⇒ ⇒ ⇒ — and **all four went red** ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒: the model path left on, a provider named by hand overruled, the
 * setup file no longer loaded, and the worker bound gone ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **The output is in [`docs/PROGRESS.md`](../../docs/PROGRESS.md)** ⇒ ⇒ ⇒ — and
 * the decision these guards belong to is **D-194** ⇒ ⇒ ⇒ ⇒.
 */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The suite's own config, as text. */
function vitestConfig(): string {
  return readFileSync(`${ROOT}/vitest.config.mts`, 'utf-8')
}

describe('the unit suite runs with the model path off (D-180 §4)', () => {
  it('is off when nobody named a provider', () => {
    // **The suite's default is the product's own switch** — `none` means
    // *none* (D-046) — and a suite that asked the model would take a
    // different road on a machine that has a key than on one that has not.
    expect(suiteModelPath({})).toBe('none')
  })

  it('is off when the environment carries only a key', () => {
    // **A key is not a request** — the lab's shell carries one, and the
    // suite must not answer it.
    expect(suiteModelPath({ ANTHROPIC_API_KEY: 'a-key' })).toBe('none')
    expect(suiteModelPath({ ANTHROPIC_AUTH_TOKEN: 'a-token' })).toBe('none')
  })

  it('keeps a provider the person named by hand', () => {
    // **The live proof is reachable** — the person who wants it asks for it
    // by name, and the suite does not overrule them.
    expect(suiteModelPath({ BOT_BOSS_LLM_PROVIDER: 'anthropic' })).toBe('anthropic')
  })

  it('is switched off by the file the suite loads', () => {
    // **The rule is applied, not only written down** — the setup file is the
    // one the config names, and this run's environment is the one it sets.
    const config = vitestConfig()

    expect(config).toContain('setup-model-off.ts')
  })
})

describe("the unit suite's footprint is bounded", () => {
  it('bounds the workers, so the browsers are bounded too', () => {
    // **Every browser-using test file launches its own Chromium** — and
    // vitest's default is `cpus - 1` workers, so a dozen browsers can be
    // alive at once. On a shared machine that is the difference between a
    // suite that passes and a suite that fails because a browser would not
    // open.
    const config = vitestConfig()
    const bound = config.match(/maxWorkers:\s*(\d+)/)

    expect(bound, 'the suite does not bound its workers').not.toBeNull()
    if (bound === null) return
    expect(Number(bound[1])).toBeLessThanOrEqual(6)
    expect(Number(bound[1])).toBeGreaterThanOrEqual(1)
  })
})
