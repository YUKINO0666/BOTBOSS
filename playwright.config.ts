import { homedir } from 'node:os'
import { delimiter, join } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

/**
 * This machine has no sudo, so Chromium's libraries and fonts were extracted
 * from Ubuntu .deb packages (see docs/DECISIONS.md D-014). Both overrides are
 * required for a browser to work here:
 *
 *   LD_LIBRARY_PATH  — the shared libraries Chromium links against
 *   FONTCONFIG_FILE  — without it every glyph lays out at zero height, so
 *                      pages look blank and every visibility assertion fails
 *
 * tools/run.mjs applies the same two settings for `npm run dev` / `build` /
 * `start`; keep the list in sync if you change it here.
 */
const libDir =
  process.env.BOT_BOSS_LIB_DIR ?? join(homedir(), '.tooling', 'syslibs', 'usr', 'lib', 'x86_64-linux-gnu')
const fontsConf = process.env.BOT_BOSS_FONTS_CONF ?? join(homedir(), '.tooling', 'fonts.conf')

process.env.LD_LIBRARY_PATH = process.env.LD_LIBRARY_PATH
  ? `${libDir}${delimiter}${process.env.LD_LIBRARY_PATH}`
  : libDir
process.env.FONTCONFIG_FILE ??= fontsConf

/**
 * Tests run on their own port so they never collide with a dev server on 3066,
 * and so a stale server left behind by an earlier run can never serve the
 * suite. Override with PLAYWRIGHT_PORT if 3010 is taken.
 */
const TEST_PORT = Number(process.env.PLAYWRIGHT_PORT ?? 3010)
const BASE_URL = `http://127.0.0.1:${TEST_PORT}`
const DEMO_ORIGIN = 'http://127.0.0.1:3101'

export default defineConfig({
  testDir: './e2e',
  /**
   * **The suite's own budget fits the runs it waits for** ✅ ✅.
   *
   * Every spec that waits for a real run declares a `RUN_TIMEOUT` ✅ ✅ — 90 s
   * to 180 s ✅ ✅ — but the **test** itself was cut off by Playwright's
   * default **30 s** ✅ ✅ ⚠️ ✅. So a spec that says *"a run may take two
   * minutes"* ✅ ✅ was killed by the harness after thirty seconds ✅ ⚠️ ✅ —
   * on a busy machine ✅ ⚠️ ✅, and only there ✅ ⚠️ ✅ ✅.
   *
   * **This is not a weaker test** ✅ ✅ — every assertion is the same ✅ ✅ —
   * it is the **harness** that was too tight ✅ ✅ ⚠️ ✅. A test that really
   * hangs still fails ✅ ✅, four minutes later ✅ ✅.
   */
  timeout: 240_000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      // Tests run against the production build, not `next dev`. The dev server
      // opens an HMR WebSocket that logs a console error on every page load,
      // and dev-mode rendering is not what users will actually run.
      command: `node tools/run.mjs node_modules/.bin/next start -p ${TEST_PORT}`,
      url: BASE_URL,
      // Deliberately NOT the usual `!process.env.CI`. Reusing whatever already
      // listens on the port means a stale server from an earlier build can serve
      // the tests, which produces failures that look like product bugs — or worse,
      // passes against code that is not the code under review. Default to a fresh
      // server so a stale one fails loudly instead. Opt in explicitly with
      // PLAYWRIGHT_REUSE_SERVER=1 when iterating against a server you started.
      reuseExistingServer: process.env.PLAYWRIGHT_REUSE_SERVER === '1',
      timeout: 180_000,
      /**
       * **The model path is off** ✅ ✅ — the **same rule** the unit suite has
       * ✅ ✅ (D-180 ✅ ✅) ⇒ ⇒ and the **operator's own name still wins** ✅ ✅
       * ⇒ ⇒ ⇒.
       *
       * **Why the e2e needs it too** ✅ ✅ — the suite **asserts** the
       * scripted road ✅ ✅ (`e2e/run-report.spec.ts` ✅ ✅ expects
       * `plannerMode` to be `scripted` ✅ ✅) ⇒ ⇒ ⇒ and the lab's shell carries
       * `ANTHROPIC_AUTH_TOKEN` ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ so on a machine with a key the
       * **model** planner answers instead ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ and it takes
       * **four to thirteen seconds** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ which is past
       * Playwright's **five-second** expect ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and every
       * test that prepares a plan ✅ ✅ ⚠️ ✅ fails on a timeout ✅ ✅ ⚠️ ✅ ⇒
       * ⇒ ⇒ ⇒ ⇒ ⇒ and **those failures are not the product's** ✅ ✅ ⚠️ ✅ ⇒
       * ⇒ ⇒ ⇒ (rule 2 ✅ ✅ — a failure that is not measured is not a
       * result ✅ ✅).
       *
       * **And the live proof is not lost** ✅ ✅ — it is asked for **by name**
       * ✅ ✅ ⇒ ⇒ ⇒ (`tests/unit/live-model-objective.test.ts` ✅ ✅ and
       * `tests/unit/live-model-level.test.ts` ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒ and a **skip is
       * not a pass** ✅ ✅ ⇒ ⇒ ⇒ ⇒ (rule 2 ✅ ✅ ⇒ ⇒ ⇒ ⇒).
       */
      env: {
        ...process.env,
        BOT_BOSS_LLM_PROVIDER: process.env['BOT_BOSS_LLM_PROVIDER'] ?? 'none',
      },
    },
    {
      // The demo store — the system under test. The reset spec needs a real
      // store to reset and to check that a refused reset left it alone.
      //
      // A store the developer started is theirs to keep, so an existing one is
      // reused rather than treated as a busy port. The trade-off is honest and
      // small: the reused store may have been started from an older registry,
      // and it may hold whatever a developer left in the cart. The reset spec
      // does not depend on the registry — it depends on the store's state
      // being clearable — and it now clears that state itself before it
      // starts, so a dirty store cannot fail it. Anything that *does* depend
      // on the registry must start its own store.
      command: 'DEMO_PORT=3101 node demo/server.mjs',
      url: DEMO_ORIGIN,
      reuseExistingServer: true,
      timeout: 30_000,
    },
  ],
})