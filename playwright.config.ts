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

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    // Tests run against the production build, not `next dev`. The dev server
    // opens an HMR WebSocket that logs a console error on every page load,
    // and dev-mode rendering is not what users will actually run.
    command: 'node tools/run.mjs next start -p 3000',
    url: 'http://127.0.0.1:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})