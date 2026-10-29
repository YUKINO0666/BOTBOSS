#!/usr/bin/env node
/**
 * Rehearse the demo, and photograph it.
 *
 * **What this is.** The demo is the thing a person shows another person: open
 * the arena, pick a mission, watch a run find a defect, read the report. This
 * script does that whole journey **against the running arena** and writes a
 * screenshot at every step, so the demo can be **rehearsed** rather than
 * described, and so the screenshots in `docs/screenshots/` are of a real run
 * and not of a mock-up.
 *
 * **What it is not.** It is not a test. It asserts nothing about the product —
 * that is `npm run test:e2e`'s job, and that suite is what decides whether
 * the product works. This script **reports what happened** and photographs it.
 *
 *   node tools/demo-rehearsal.mjs
 *
 * **What it needs.** The arena running (`npm run start`) and the demo store
 * running (`npm run demo`). Both on loopback.
 *
 * **The order matters.** The store is reset **first**, because one store
 * serves all five missions and its basket is global (D-024): a basket left
 * over from a previous rehearsal puts the shop over the free-shipping
 * threshold, and the ฿50 shipping defect — the thing this whole product
 * exists to find — becomes **invisible**.
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

import { browserEnv } from './run.mjs'

/** The arena. */
const ARENA = process.env.BOT_BOSS_SHOT_BASE ?? 'http://127.0.0.1:3066'
/** The shop under test. */
const STORE = process.env.BOT_BOSS_SHOT_STORE ?? 'http://127.0.0.1:3101'
/** Where the pictures go. */
const OUT = process.env.BOT_BOSS_SHOT_DIR ?? 'docs/screenshots'
/** The mission the demo runs. */
const MISSION = process.env.BOT_BOSS_SHOT_MISSION ?? 'm1-price-check'

mkdirSync(OUT, { recursive: true })

/**
 * Say a step happened, in a way a person can read in a terminal.
 *
 * @param {string} text
 * @returns {void}
 */
function say(text) {
  console.log(text)
}

/**
 * Ask the arena to do something, the way its own page does.
 *
 * The routes guard themselves with a loopback-host check and a same-origin
 * check, so the request has to look like it came from the arena's own page —
 * which is exactly what the browser does.
 *
 * @param {string} path
 * @param {Record<string, unknown>} body
 * @returns {Promise<any>}
 */
async function ask(path, body) {
  const response = await fetch(`${ARENA}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: ARENA,
    },
    body: JSON.stringify(body),
  })
  const text = await response.text()
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error(`${path} answered ${response.status} with something that is not JSON:\n${text}`)
  }
  if (!response.ok || parsed.ok !== true) {
    throw new Error(`${path} refused (${response.status}): ${text}`)
  }
  return parsed
}

/**
 * A screenshot, with the name that says what it shows.
 *
 * The page is waited for **networkidle** and then given a moment, because the
 * arena streams parts of itself in — a picture taken before the last piece
 * arrives is a picture of a half-built page.
 *
 * @param {import('playwright').Page} page
 * @param {string} name
 * @param {string} url
 * @returns {Promise<void>}
 */
async function shoot(page, name, url) {
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  const path = `${OUT}/${name}.png`
  await page.screenshot({ path, fullPage: true })
  say(`  📸 ${name} → ${path}`)
}

async function main() {
  say(`the demo, rehearsed against ${ARENA}`)

  // --- 1 · a clean shop --------------------------------------------------------
  say('\n1 · resetting the demo store')
  await ask('/api/demo/reset', {})
  say('  the shop is empty again')

  // --- 2 · the run ------------------------------------------------------------
  say(`\n2 · preparing the ${MISSION} plan`)
  const prepared = await ask('/api/runs', { action: 'prepare', missionId: MISSION })
  const plan = prepared.prepared
  say(`  plan ${plan.id} — ${plan.steps.length} steps, mode ${plan.plannerMode}`)
  say(`  nothing has run yet — the plan is waiting for a person to say yes`)

  say('\n3 · confirming it, as a person would')
  const confirmed = await ask('/api/runs', {
    action: 'confirm',
    planId: plan.id,
    by: 'demo-rehearsal',
  })
  const run = confirmed.run
  say(`  run ${run.runId} — ${run.actionsUsed}/${run.maxActions} actions, ${run.elapsedMs}ms`)
  say(`  outcome: ${run.outcome} — ${run.classification}`)
  say(`  ${run.summary}`)

  // --- 4 · the pictures -------------------------------------------------------
  say('\n4 · photographing the journey')
  const browser = await chromium.launch({ env: { ...process.env, ...browserEnv() } })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
    await shoot(page, 'm6-demo-1-landing', `${ARENA}/`)
    await shoot(page, 'm6-demo-2-missions', `${ARENA}/missions`)
    await shoot(page, 'm6-demo-3-arena', `${ARENA}/arena/${MISSION}`)
    await shoot(page, 'm6-demo-4-report', `${ARENA}/runs/${run.runId}`)
    // The shop, with the defect in plain sight: the lines it printed, and the
    // total it printed, and the ฿50 between them.
    await shoot(page, 'm6-demo-5-shop-by-hand', `${STORE}/cart`)
  } finally {
    await browser.close()
  }

  // --- 5 · what it means ------------------------------------------------------
  say('\n=== THE DEMO, REHEARSED ===')
  say(`  mission      ${MISSION}`)
  say(`  planner      ${run.plannerMode}`)
  say(`  actions      ${run.actionsUsed} of ${run.maxActions}`)
  say(`  outcome      ${run.outcome} — ${run.classification}`)
  say(`  report       ${ARENA}/runs/${run.runId}`)
  for (const check of run.checks ?? []) {
    say(`  check        ${check.kind} (${check.strength}) — ${check.verdict}: ${check.says}`)
  }
  say('\n  the shop, by hand: the basket the run left behind shows the defect without')
  say('  the arena at all — the lines add up to more than the total, and the')
  say('  difference is the shipping the total forgot.')
}

try {
  await main()
} catch (error) {
  console.error(`\n✗ the rehearsal did not finish: ${error instanceof Error ? error.message : String(error)}`)
  process.exit(1)
}
