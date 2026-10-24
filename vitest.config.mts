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
  },
})
