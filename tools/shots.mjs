/**
 * Screenshots of the arena, for a person who wants to see it.
 *
 * Not a test: it opens the running arena and photographs the screens, so the
 * report can show what the game looks like rather than describe it.
 *
 * Run it while the arena is up:
 *   node tools/shots.mjs
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { browserEnv } from './run.mjs'

const BASE = process.env.BOT_BOSS_SHOT_BASE ?? 'http://127.0.0.1:3066'
const OUT = process.env.BOT_BOSS_SHOT_DIR ?? 'screenshots/play'

mkdirSync(OUT, { recursive: true })

// The browser inherits this machine's environment, plus the two overrides
// this box needs (the rootless libraries and the font config) — the same
// shape tools/doctor.mjs launches with.
const browser = await chromium.launch({ env: { ...process.env, ...browserEnv() } })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })

const shots = [
  ['landing', '/', 'landing'],
  ['missions', '/missions', 'missions'],
  ['hunt', '/campaign', 'hunt'],
  ['arena', '/arena/m1-price-check', 'arena'],
]

for (const [name, path] of shots) {
  await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true })
  console.log(`${name} → ${OUT}/${name}.png`)
}

await browser.close()
