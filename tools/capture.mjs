/**
 * Capture a screenshot of a running local URL.
 *
 * Used to produce the visual records in docs/ and to eyeball the UI during
 * development. Applies the same browser environment overrides as
 * `npm run test:e2e` (see docs/DECISIONS.md D-014).
 *
 * Usage:
 *   node tools/run.mjs node tools/capture.mjs <url> <output.png> [width] [height]
 */
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'

const [, , url, out, width = '1280', height = '800'] = process.argv

if (!url || !out) {
  console.error('Usage: node tools/capture.mjs <url> <output.png> [width] [height]')
  process.exit(2)
}

const libDir =
  process.env.BOT_BOSS_LIB_DIR ?? join(homedir(), '.tooling', 'syslibs', 'usr', 'lib', 'x86_64-linux-gnu')
const fontsConf = process.env.BOT_BOSS_FONTS_CONF ?? join(homedir(), '.tooling', 'fonts.conf')

if (existsSync(libDir)) process.env.LD_LIBRARY_PATH ??= libDir
if (existsSync(fontsConf)) process.env.FONTCONFIG_FILE ??= fontsConf

const { chromium } = await import('playwright')

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } })
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.screenshot({ path: out, fullPage: true })
  console.log(`captured ${url} -> ${out}`)
} finally {
  await browser.close()
}