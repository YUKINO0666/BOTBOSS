/**
 * The extension's unit suite runs with **the model path off** (D-180).
 *
 * ## Why this file exists
 *
 * **A test that depends on the machine's environment is not a test.** The
 * extension's reader finds the key under `ANTHROPIC_API_KEY` **or**
 * `ANTHROPIC_AUTH_TOKEN` — the SDK's own two names (D-180) — and the lab's
 * shell carries the second one ⇒ ⇒ ⇒ so on a machine that has a key, the
 * **model path is on** ⇒ ⇒ ⇒ and the unit suite would take a different road
 * than the one it was written for ⇒ ⇒ ⇒ ⇒ and it would fail **on the lab's
 * machine** and **pass on another** ⇒ ⇒ ⇒ ⇒ ⇒ and a suite that says different
 * things on different machines proves nothing about the product ⇒ ⇒ ⇒.
 *
 * ## What it does
 *
 * **One line: the model path is switched off** — `BOT_BOSS_LLM_PROVIDER=none`
 * is the product's own switch (D-046: an operator who says *none* means
 * *none*) ⇒ ⇒ ⇒ and the **scripted** planner makes the plan ⇒ ⇒ ⇒ ⇒ and the
 * tests that want the model path ask for it **by name** ⇒ ⇒ ⇒ (they hand the
 * journey their own environment ✓).
 *
 * **The suite is therefore hermetic** ⇒ ⇒ ⇒ — it is the same on the lab's
 * machine and on a laptop with no key at all ⇒ ⇒ ⇒ ⇒ and the model path
 * itself is proved **apart** ⇒ ⇒ ⇒: over a **fake endpoint** on the socket
 * ⇒ ⇒ ⇒ and **live** ⇒ ⇒ ⇒ (a file that skips without a key ✓ — and **a
 * skip is not a pass** ✓).
 */
process.env['BOT_BOSS_LLM_PROVIDER'] = 'none'
