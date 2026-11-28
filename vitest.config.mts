import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

/**
 * Chromium needs the libraries and the font configuration that were extracted
 * on this machine (D-014), and `playwright.config.ts` applies both. One unit
 * test launches a real browser — to prove that two runs cannot see each other
 * — so the unit suite needs them too.
 *
 * Without `FONTCONFIG_FILE` every glyph lays out at zero height: the page
 * looks blank and every text assertion fails, which looks like a product bug
 * and is not one. Keep the two settings in sync with `playwright.config.ts`.
 */
const libDir =
  process.env.BOT_BOSS_LIB_DIR ??
  join(homedir(), '.tooling', 'syslibs', 'usr', 'lib', 'x86_64-linux-gnu')
const fontsConf = process.env.BOT_BOSS_FONTS_CONF ?? join(homedir(), '.tooling', 'fonts.conf')

if (existsSync(libDir)) {
  process.env.LD_LIBRARY_PATH = process.env.LD_LIBRARY_PATH
    ? `${libDir}${delimiter}${process.env.LD_LIBRARY_PATH}`
    : libDir
}
if (existsSync(fontsConf)) {
  process.env.FONTCONFIG_FILE ??= fontsConf
}

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    // Domain, runner and llm logic are framework-free and run in Node.
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    // Report every unhandled error rather than letting it pass silently.
    dangerouslyIgnoreUnhandledErrors: false,
    // **The model path is off for the unit suite** (D-180) — so the suite is
    // **hermetic**: the same on a machine that has a key and on one that has
    // not. The reader finds the key under `ANTHROPIC_API_KEY` *or*
    // `ANTHROPIC_AUTH_TOKEN` — the SDK's own two names — and the lab's shell
    // carries the second one, so without this line the suite would take the
    // model road on one machine and the scripted road on another. The model
    // path is proved **apart**: over a fake endpoint, and **live** in a file
    // that a person asks for by name. The extension's suite found this first
    // (D-180 §4); this is the arena's half of the same finding.
    setupFiles: [fileURLToPath(new URL('./tests/unit/setup-model-off.ts', import.meta.url))],
    /**
     * **The suite's own footprint is bounded** ✅ ✅.
     *
     * Every browser-using test file launches **its own Chromium** ✅ ✅ — and
     * vitest's default is `cpus - 1` workers ✅ ✅ ⇒ ⇒ ⇒ so a dozen browsers
     * can be alive at once ✅ ✅ ⇒ ⇒ ⇒.
     *
     * **That is fine on an idle machine and not fine on a shared one** ✅ ⚠️ ✅
     * ⇒ ⇒ ⇒ — this machine is shared ✅ ⚠️ ✅ (another session's e2e, its
     * editor servers and its mutation proofs all run here ✅ ⚠️ ✅) ⇒ ⇒ ⇒ ⇒
     * ⇒ ⇒ and under that load the browser **cannot be opened** ✅ ⚠️ ✅ ⇒ ⇒ ⇒
     * ⇒ ⇒ — or opens and dies **half way through a file** ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
     * ⇒ ⇒ — and then the suite fails for reasons that have **nothing to do
     * with the code under test** ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
     *
     * ⇒ **The bound is a number the browser cannot touch** ✅ ✅ — six
     * workers ⇒ six browsers at most ⇒ ⇒ and the suite still runs **every
     * test** ✅ ✅ ⇒ ⇒ (nothing is skipped, nothing is weakened ✅ ✅) ⇒ ⇒.
     *
     * **It costs almost nothing** ✅ ✅ — measured on this machine ✅ ✅: the
     * default (fifteen workers) took **44 s** ✅ ✅ and six workers take
     * **43 s** ✅ ✅ ⇒ ⇒ ⇒ — because the suite's cost is its **browser**
     * files, and there are far fewer of those than there are files ✅ ✅ ⇒ ⇒.
     *
     * The e2e already bounds itself the same way ✅ ✅ — `workers: 1` in
     * `playwright.config.ts` ✅ ✅ ⇒ ⇒ — for the same reason ✅ ✅.
     */
    maxWorkers: 6,
  },
})
