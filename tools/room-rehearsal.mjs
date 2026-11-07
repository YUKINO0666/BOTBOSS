#!/usr/bin/env node
/**
 * Rehearse the room, and photograph it.
 *
 * **What this is.** The room (M8, D-071) is the thing a person shows another
 * person: a door, a name, a hunt of your own, a board of your own, and a shop
 * that is **yours** rather than everybody's. This script walks that journey
 * **against the running arena** — with **two people in one browser**, which is
 * the case the room exists for — and writes a screenshot at every step, so the
 * room can be **rehearsed** rather than described.
 *
 * **What it is not.** It is not a test. It asserts nothing about the product —
 * that is `npm run test:e2e`'s job, and `e2e/board.spec.ts` is where the
 * guarantee is proved. This script **reports what happened** and photographs
 * it. It fails when the *journey* cannot be walked, because a rehearsal that
 * silently photographs half a room teaches nobody anything.
 *
 *   node tools/room-rehearsal.mjs
 *
 * **What it needs.** The arena running (`npm run start`) and the demo store
 * running (`npm run demo`). Both on loopback.
 *
 * **It does not reset the store.** The demo rehearsal does (`tools/demo-rehearsal.mjs`),
 * because the demo's story is a run against a clean shop. The **room's** story
 * is two people and a board, and the store is one process **shared** by
 * everybody on the machine (D-024) — so this script looks at the shop and
 * says what it finds, and leaves the basket alone.
 *
 * **Why one browser.** The machine is the perimeter on loopback (D-025), but a
 * signed-in person is a real person in either mode: the cookie is asked
 * first (`personForCookie`). So the two people here are two real people with
 * two scopes of their own, sharing one `localStorage` — the exact case the
 * board's key answers (D-088).
 */
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

import { browserEnv } from './run.mjs'

/** The arena. */
const ARENA = process.env.BOT_BOSS_ROOM_BASE ?? 'http://127.0.0.1:3066'
/** The shop under test. */
const STORE = process.env.BOT_BOSS_ROOM_STORE ?? 'http://127.0.0.1:3101'
/** Where the pictures go. */
const OUT = process.env.BOT_BOSS_ROOM_SHOTS ?? 'docs/screenshots'
/** The password both people use. It is never written down anywhere. */
const PASSWORD = 'the correct horse'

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
 * A name nobody else in the lab is using, so the rehearsal never collides
 * with a person who is really in the room.
 *
 * @param {string} prefix
 * @returns {string}
 */
function aName(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`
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
 * @param {string} [url]
 * @param {string} [testId]  the panel to photograph, when one is given
 * @returns {Promise<void>}
 */
async function shoot(page, name, url, testId) {
  if (url !== undefined) {
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
  }
  const path = `${OUT}/${name}.png`
  if (testId === undefined) {
    await page.screenshot({ path, fullPage: true })
  } else {
    // **The panel, not the page.** The board is at the foot of a long hunt
    // page; a picture of the whole page would make the board a detail
    // somebody has to squint for.
    await page.getByTestId(testId).screenshot({ path })
  }
  say(`  📸 ${name} → ${path}`)
}

/**
 * Is the shop under test there?
 *
 * The arena's window shows the shop, and a rehearsal that photographed an
 * error page would teach nobody anything — so the shop is asked first, and
 * the rehearsal says so plainly when it is not there.
 *
 * @returns {Promise<boolean>}
 */
async function theShopIsThere() {
  try {
    const response = await fetch(`${STORE}/`, { signal: AbortSignal.timeout(3000) })
    return response.ok
  } catch {
    return false
  }
}

/**
 * The shop's own basket, as it stands.
 *
 * **This rehearsal does not reset the shop.** The store is one process
 * shared by everybody on the machine (D-024), and the room's own rehearsal
 * has no business emptying somebody else's basket. The picture shows the
 * shop as it is, and the transcript says what the basket holds.
 *
 * @returns {Promise<string>}
 */
async function theShopBasket() {
  try {
    const response = await fetch(`${STORE}/cart`, { signal: AbortSignal.timeout(3000) })
    const page = await response.text()
    const total = page.match(/฿\s?([0-9][0-9,.]*)/g) ?? []
    return total.length === 0 ? 'nothing in it' : total.join(' · ')
  } catch {
    return 'the shop did not answer'
  }
}
/**
 * Who the room thinks is calling, as the room itself answers.
 *
 * @param {import('playwright').BrowserContext} context
 * @returns {Promise<string>}
 */
async function personIdOf(context) {
  const who = await context.request.get(`${ARENA}/api/session`)
  const body = await who.json()
  const id = body?.person?.id ?? ''
  if (id === '') throw new Error('the room did not say who is calling')
  return id
}

/**
 * Walk through the door, as a person does — the form, not the route.
 *
 * @param {import('playwright').Page} page
 * @param {string} name
 * @returns {Promise<void>}
 */
async function createAccount(page, name) {
  await page.goto(`${ARENA}/signin`, { waitUntil: 'networkidle' })
  await page.getByTestId('sign-in-name').fill(name)
  await page.getByTestId('sign-in-password').fill(PASSWORD)
  await page.getByTestId('sign-up-submit').click()
  await page.waitForURL((url) => !url.pathname.startsWith('/signin'), { timeout: 30_000 })
  say(`  ${name} is in the room`)
}

/**
 * Open a hunt, and write a note on the board.
 *
 * @param {import('playwright').Page} page
 * @param {string} note
 * @returns {Promise<string>}
 */
async function huntAndNote(page, note) {
  await page.goto(`${ARENA}/campaign`, { waitUntil: 'networkidle' })

  const start = page.getByTestId('campaign-start')
  const restart = page.getByTestId('campaign-restart')
  await start.or(restart).waitFor({ state: 'visible', timeout: 30_000 })
  if (await start.isVisible()) {
    await start.click()
  } else {
    await restart.click()
  }
  await page.getByTestId('campaign-pool-numbers').waitFor({ state: 'visible', timeout: 30_000 })

  const hunt = await page
    .locator('a[href^="/campaigns/"]')
    .first()
    .getAttribute('href')
  const huntId = hunt?.split('/').pop() ?? ''

  await page.getByTestId('board-note-input').fill(note)
  await page.getByTestId('board-add-note').click()
  await page.getByTestId('board-notes').waitFor({ state: 'visible', timeout: 30_000 })
  say(`  the hunt is ${huntId} — and the note is on the board`)
  return huntId
}

/**
 * Everything the browser's own storage holds, as the browser sees it.
 *
 * @param {import('playwright').Page} page
 * @returns {Promise<Record<string, string>>}
 */
async function storageOf(page) {
  return page.evaluate(() => {
    const held = /** @type {Record<string, string>} */ ({})
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index)
      if (key === null) continue
      held[key] = window.localStorage.getItem(key) ?? ''
    }
    return held
  })
}

async function main() {
  say(`the room, rehearsed against ${ARENA}`)

  // --- 0 · the shop under test ---------------------------------------------
  const shopIsThere = await theShopIsThere()
  say('\n0 · the shop under test')
  if (shopIsThere) {
    say(`  the shop at ${STORE} is there — the basket holds ${await theShopBasket()}`)
    say('  (this rehearsal does not reset it: the store is shared)')
  } else {
    say(`  the shop at ${STORE} is not answering — the rehearsal goes on without it`)
  }

  // --- 1 · the door ----------------------------------------------------------
  say('\n1 · the door')
  const browser = await chromium.launch({ env: { ...process.env, ...browserEnv() } })
  try {
    // **One browser.** One cookie jar, one `localStorage`, two people.
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
    const page = await context.newPage()

    await shoot(page, 'm8-room-1-door', `${ARENA}/signin`)
    const forgotten = await page.getByTestId('sign-in-forgotten').locator('span').allTextContents()
    say(`  the door says: ${forgotten[0] ?? '(nothing)'}`)
    if (forgotten[1] !== undefined) say(`  and in Thai: ${forgotten[1]}`)

    // --- 2 · the first person ------------------------------------------------
    say('\n2 · the first person')
    const first = aName('rehearsal-ada')
    await createAccount(page, first)
    const firstId = await personIdOf(context)
    const firstHunt = await huntAndNote(page, 'Ada saw it first')
    await shoot(page, 'm8-room-2-first-board', undefined, 'campaign-board')
    await shoot(page, 'm8-room-3-first-hunt')

    // --- 3 · the second person, the same browser ----------------------------
    say('\n3 · the second person — the same browser')
    const second = aName('rehearsal-grace')
    await createAccount(page, second)
    const secondId = await personIdOf(context)
    const secondHunt = await huntAndNote(page, 'Grace saw something else')
    await shoot(page, 'm8-room-4-second-board', undefined, 'campaign-board')

    // --- 4 · what the browser holds -----------------------------------------
    say('\n4 · what the browser holds')
    const held = await storageOf(page)
    for (const key of Object.keys(held).sort()) {
      const notes = JSON.parse(held[key] ?? '{}').notes ?? []
      say(`  ${key}`)
      for (const note of notes) say(`      · ${note.text}`)
    }

    const firstKey = `bot-boss-arena:board:${firstId}:${firstHunt}`
    const secondKey = `bot-boss-arena:board:${secondId}:${secondHunt}`
    say(`  the first person's key  ${firstKey}`)
    say(`  the second person's key ${secondKey}`)

    // --- 5 · the shop, and the two reports ----------------------------------
    say('\n5 · the shop, through the arena’s own window')
    if (shopIsThere) {
      await shoot(page, 'm8-room-5-shop', `${ARENA}/shop`)
    } else {
      say('  the shop is not answering, so there is no picture of it')
    }

    // **The second person’s own hunt**, first — she is still signed in.
    await shoot(page, 'm8-room-6-own-report', `${ARENA}/campaigns/${secondHunt}`)

    // **And the first person’s hunt, asked for by the second.** The answer is
    // the room's own "not found" — the second person is a stranger there, and
    // the arena does not say "that exists but is not yours"; it says the same
    // thing it says for a hunt that never existed. The picture is taken of
    // the answer, and the status is read out loud.
    const stranger = await page.goto(`${ARENA}/campaigns/${firstHunt}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(600)
    await shoot(page, 'm8-room-7-strangers-report')
    say(`  the second person asked for the first person’s hunt: ${stranger?.status() ?? '?'}`)
    say('  (the room says "not found" — the same answer it gives for a hunt')
    say('   that never existed, so a stranger learns nothing)')

    // --- 6 · what it means ---------------------------------------------------
    say('\n=== THE ROOM, REHEARSED ===')
    say(`  first person   ${first} — ${firstId}`)
    say(`  second person  ${second} — ${secondId}`)
    say(`  one browser    one cookie jar, one localStorage, two people`)
    say(`  first hunt     ${firstHunt}`)
    say(`  second hunt    ${secondHunt}`)
    say(`  the board      ${firstKey} — ${secondKey}`)
    say('')
    say('  the first person’s note is under their own key, and the second')
    say('  person’s board is their own: the key names the person, so the')
    say('  guarantee does not lean on the hunt staying private (D-088).')
    say('')
    say('  the shop is opened through the arena’s own window, so the browser')
    say('  never learns the store’s address — and each person stands in a')
    say('  shop of their own (D-079).')
    say('')
    say('  and the second person is told "not found" about the first person’s')
    say('  hunt — the room’s own answer for a hunt that does not exist, so a')
    say('  stranger learns nothing at all (M8-T5, the PM’s second answer).')
  } finally {
    await browser.close()
  }
}

try {
  await main()
} catch (error) {
  console.error(
    `\n✗ the rehearsal did not finish: ${error instanceof Error ? error.message : String(error)}`,
  )
  process.exit(1)
}
