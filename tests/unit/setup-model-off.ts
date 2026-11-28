/**
 * The arena's unit suite runs with **the model path off** (D-180).
 *
 * ## Why this file exists
 *
 * **A test that depends on the machine's environment is not a test.** The
 * arena's reader finds the key under `ANTHROPIC_API_KEY` **or**
 * `ANTHROPIC_AUTH_TOKEN` — the SDK's own two names (D-180) — and the lab's
 * shell carries the second one ⇒ ⇒ ⇒ so on a machine that has a key, the
 * **model path is on** ⇒ ⇒ ⇒ and the unit suite would take a different road
 * than the one it was written for ⇒ ⇒ ⇒ ⇒ and it would fail **on the lab's
 * machine** and **pass on another** ⇒ ⇒ ⇒ ⇒ ⇒ and a suite that says
 * different things on different machines proves nothing about the product
 * ⇒ ⇒ ⇒.
 *
 * **The extension's suite found this first** — and it is the same finding, in
 * the same shape, in the same milestone (D-180 §4). This file is the arena's
 * half of it.
 *
 * ## What it does
 *
 * **The model path is switched off** — `BOT_BOSS_LLM_PROVIDER=none` is the
 * product's own switch (D-046: an operator who says *none* means *none*)
 * ⇒ ⇒ ⇒ and the **scripted** planner makes the plan ⇒ ⇒ ⇒ ⇒.
 *
 * ## And the live proof is not lost — it is where it belongs
 *
 * The two **live** files — the ones that ask the **real** gateway — **skip**
 * in this suite ⇒ ⇒ ⇒ ⇒, and that is the honest answer ⇒ ⇒ ⇒ ⇒: **a skip is
 * not a pass** ⇒ ⇒ ⇒ ⇒ (rule 2 ⇒ ⇒ ⇒ ⇒) ⇒ ⇒ ⇒ ⇒.
 *
 * The person who wants the live proof **asks for it by name** ⇒ ⇒ ⇒ ⇒:
 *
 * ```bash
 * BOT_BOSS_LLM_PROVIDER=anthropic npx vitest run tests/unit/live-model-objective.test.ts
 * ```
 *
 * ⇒ **A provider that is already named is never overridden** ⇒ ⇒ ⇒ ⇒ — so
 * that command works, and so a deployment that has chosen a provider keeps
 * its choice ⇒ ⇒ ⇒ ⇒.
 */

/**
 * The provider the suite runs under.
 *
 * **Pure** ✅ ✅ — it reads a record of strings and answers with a name ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ and the one line below applies it ✅ ✅ ⇒ ⇒ ⇒.
 *
 * **The rule is one rule** ✅ ✅ — *the operator's name wins; the suite's
 * default is off* ✅ ✅ ⇒ ⇒ ⇒ — and it is here, and not in the file's own
 * side effect, so that a **test can ask it** ✅ ✅ ⇒ ⇒ ⇒ (rule 9 ⇒ ⇒ ⇒ ⇒).
 */
export function suiteModelPath(env: Record<string, string | undefined>): string {
  return env['BOT_BOSS_LLM_PROVIDER'] ?? 'none'
}

if (process.env['BOT_BOSS_LLM_PROVIDER'] === undefined) {
  process.env['BOT_BOSS_LLM_PROVIDER'] = suiteModelPath(process.env)
}
