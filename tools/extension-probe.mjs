#!/usr/bin/env node
/**
 * A probe: what does the webview's own frame say about its message relay?
 *
 * It is a **probe**, not a test ✅ — it asks the page questions and prints the
 * answers ✅, and it asserts nothing about the product ✅.
 *
 * ```
 * node tools/extension-probe.mjs
 * ```
 */
import path from 'node:path'

import { chromium } from 'playwright'

import { browserEnv } from './run.mjs'

/**
 * The port the probe's own editor listens on.
 *
 * **The port is the probe's own** — taken from the process's own id when
 * nobody names one — because **two rehearsals on one port kill each other**:
 * each stops the servers it finds on that port, and the other's editor
 * disappears mid-journey. The rehearsal makes the same rule, and the probe
 * and the rehearsal must not fight over one port.
 */
const PORT = Number(process.env.BOT_BOSS_EXTENSION_PORT ?? 8100 + (process.pid % 400))
const FIXTURE = process.env.BOT_BOSS_EXTENSION_FIXTURE ?? path.join('/tmp', 'bot-boss-extension-rehearsal')

// **The overrides are merged over the environment** ✅ ✅ — `browserEnv()`
// returns a **partial** env ✅ ✅ (the libraries and the font config ✅ ✅),
// and a browser launched with only the partial would lose everything else ✅ ✅.
const browser = await chromium.launch({ env: { ...process.env, ...browserEnv() } })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.on('console', (m) => console.log(`  · console: ${m.text().slice(0, 300)}`))
page.on('pageerror', (e) => console.log(`  · pageerror: ${String(e).slice(0, 300)}`))

await page.goto(`http://127.0.0.1:${PORT}/?folder=${encodeURIComponent(FIXTURE)}`, {
  waitUntil: 'domcontentloaded',
  timeout: 60000,
})
await page.locator('.monaco-workbench').waitFor({ state: 'attached', timeout: 60000 })
await page.waitForTimeout(4000)

// the palette
await page.keyboard.press('Control+Shift+P')
const input = page.locator('.quick-input-widget input')
await input.waitFor({ state: 'visible', timeout: 15000 })
await input.type('BOT BOSS', { delay: 80 })
await page.waitForTimeout(2000)
const row = page.locator('.quick-input-widget .monaco-list-row', { hasText: 'Open the Arena Panel' }).first()
await row.waitFor({ state: 'visible', timeout: 60000 })
await row.click()
await page.waitForTimeout(8000)

const frame = page.frameLocator('iframe.webview').frameLocator('iframe')
await frame.locator('#root').waitFor({ state: 'visible', timeout: 30000 })

for (const f of page.frames()) {
  if (!f.url().includes('/webview/browser/pre/')) continue
  const answer = await f
    .evaluate(() => ({
      url: location.href.slice(0, 90),
      sw: navigator.serviceWorker ? navigator.serviceWorker.controller !== null : 'no sw',
      api: typeof Reflect.get(globalThis, 'acquireVsCodeApi'),
      parentIsWorkbench: window.parent === window.top,
      frames: window.frames.length,
    }))
    .catch((e) => ({ error: String(e).slice(0, 200) }))
  console.log('  · frame:', JSON.stringify(answer))
}

// the name, and the approval
const name = frame.locator('#name')
await name.waitFor({ state: 'visible', timeout: 30000 })
await name.fill('Ploy')
console.log('  · the name is filled')

// **A real click first.**
await frame.locator('#approve').click()
for (let i = 0; i < 12; i += 1) {
  const text = await frame.locator('#root').innerText().catch(() => '')
  if (/the result/i.test(text)) {
    console.log('  · THE RESULT ARRIVED after the real click')
    console.log(`  · ${text.replace(/\s+/g, ' ').slice(0, 200)}`)
    break
  }
  await page.waitForTimeout(5000)
}
const after = await frame.locator('#root').innerText().catch(() => '')
if (!/the result/i.test(after)) {
  console.log('  · the result did NOT arrive — a synthetic click follows')
  // **The click is the element's own** ✅ ✅ — the locator's element may be
  // an SVG ✅ ✅, and SVG has no `click()` ✅ ✅ — so the cast is through
  // `unknown` ✅ ✅, which is the only cast that can cross that gap ✅ ✅.
  await frame.locator('#approve').evaluate((el) => {
    const button = /** @type {HTMLElement} */ (/** @type {unknown} */ (el))
    button.click()
  })
  for (let i = 0; i < 12; i += 1) {
    const text = await frame.locator('#root').innerText().catch(() => '')
    if (/the result/i.test(text)) {
      console.log('  · THE RESULT ARRIVED after the synthetic click')
      console.log(`  · ${text.replace(/\s+/g, ' ').slice(0, 200)}`)
      break
    }
    await page.waitForTimeout(5000)
  }
  const last = await frame.locator('#root').innerText().catch(() => '')
  if (!/the result/i.test(last)) console.log('  · still nothing')
}

await browser.close()
