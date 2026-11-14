/**
 * The **apps** of the demo — one dispatch point for the words of each.
 *
 * ## Why this file exists
 *
 * The demo hosts **more than one app** now (D-085): the shop of today, the task
 * board (M9-T18), the booking desk, the helpdesk (M9-T19) and the **ledger**
 * (M9-T20) — the program with a command line, and the first app that is not a
 * website. Each app has its own pages, its own copy catalogue and its own
 * scenario, and a level names the app it is a level of.
 *
 * So the store needs **one** place that answers "whose words are these?" and
 * "whose copy is this group?" — and it must answer from the **app**, not from
 * a guess. A board's words checked against the shop's catalogue would be
 * refused for the wrong reason, and worse, a shop's group written into a
 * board would be accepted and rendered as nothing.
 *
 * The dispatch is a **table**, so an app nobody knows has no entry and is
 * refused by name — the same way the arena's catalogue refuses an app nobody
 * knows (D-085).
 */

import { BOARD_PAGE_CONTENT, validateBoardPageContent } from './board-pages.mjs'
import { BOOKING_PAGE_CONTENT, validateBookingPageContent } from './booking-pages.mjs'
import { HELPDESK_PAGE_CONTENT, validateHelpdeskPageContent } from './helpdesk-pages.mjs'
import { LEDGER_PAGE_CONTENT, validateLedgerPageContent } from './ledger-pages.mjs'
import { PAGE_CONTENT, copyForCatalogue, validatePageContent } from './pages.mjs'

/**
 * The apps the demo hosts — a closed list.
 *
 * @typedef {'shop'|'task-board'|'booking'|'helpdesk'|'ledger'} DemoApp
 */

/** The app the shop of today is. */
export const SHOP_APP = 'shop'

/** The app the task board is. */
export const BOARD_APP = 'task-board'

/** The app the booking desk is. */
export const BOOKING_APP = 'booking'

/** The app the helpdesk is. */
export const HELPDESK_APP = 'helpdesk'

/** The app the ledger — the program — is. */
export const LEDGER_APP = 'ledger'

/** The closed list of apps the demo hosts. */
export const DEMO_APPS = /** @type {readonly DemoApp[]} */ ([
  SHOP_APP,
  BOARD_APP,
  BOOKING_APP,
  HELPDESK_APP,
  LEDGER_APP,
])

/**
 * One app's words: its catalogue, its checker and the name a refusal reads.
 *
 * @typedef {Object} AppPages
 * @property {Record<string, Record<string, {value: string, max: number}>>} catalogue
 * @property {(input: unknown) => {ok: true, content: Record<string, Record<string, string>>} | {ok: false, reason: string}} validate
 * @property {string} owner
 */

/** @type {Record<string, AppPages>} */
export const APP_PAGES = {
  [SHOP_APP]: {
    catalogue: PAGE_CONTENT,
    validate: validatePageContent,
    owner: 'shop',
  },
  [BOARD_APP]: {
    catalogue: BOARD_PAGE_CONTENT,
    validate: validateBoardPageContent,
    owner: 'board',
  },
  [BOOKING_APP]: {
    catalogue: BOOKING_PAGE_CONTENT,
    validate: validateBookingPageContent,
    owner: 'booking',
  },
  [HELPDESK_APP]: {
    catalogue: HELPDESK_PAGE_CONTENT,
    validate: validateHelpdeskPageContent,
    owner: 'help desk',
  },
  [LEDGER_APP]: {
    catalogue: LEDGER_PAGE_CONTENT,
    validate: validateLedgerPageContent,
    owner: 'ledger',
  },
}

/**
 * The app a name names — or `undefined`, when the name is not one of ours.
 *
 * @param {unknown} name
 * @returns {DemoApp|undefined}
 */
export function demoAppOf(name) {
  if (typeof name !== 'string') return undefined
  return APP_PAGES[name] === undefined ? undefined : /** @type {DemoApp} */ (name)
}

/**
 * The app a scenario belongs to.
 *
 * A scenario names its app when it is not the shop's — the board's scenario
 * says `app: 'task-board'`, the desk's says `app: 'booking'`, the helpdesk's
 * says `app: 'helpdesk'`, the ledger's says `app: 'ledger'`, and the shop's
 * says nothing at all. So the rule is one line: **the app a scenario names,
 * and the shop when it names none.**
 *
 * It lives here, beside the table of the apps the store hosts, because the
 * store's dispatcher, the store's scenario and the store's arming door all
 * need it, and three copies of one line is three answers to one question.
 *
 * The lookup is a **table**, not a chain of `if`s: an app the store does not
 * host has no entry, and the table is what says so. A scenario that names such
 * an app has already been refused by `validateScenario` — the name never
 * reaches here — so the fallback is the shop's, and the shop's is the app that
 * names nothing.
 *
 * @param {import('./scenario.mjs').Scenario|undefined} scenario
 * @returns {DemoApp}
 */
export function appOfScenario(scenario) {
  if (scenario === undefined || !('app' in scenario)) return SHOP_APP
  const named = scenario.app
  if (typeof named !== 'string') return SHOP_APP
  return demoAppOf(named) ?? SHOP_APP
}

/**
 * Check a level's words for the app it names.
 *
 * @param {string} app
 * @param {unknown} input
 * @returns {{ok: true, content: Record<string, Record<string, string>>} | {ok: false, reason: string}}
 */
export function validateContentForApp(app, input) {
  const pages = APP_PAGES[app]
  if (pages === undefined) {
    return { ok: false, reason: `"${String(app)}" is not an app this store hosts` }
  }
  return pages.validate(input)
}

/**
 * The words of one part, as the app's page prints them.
 *
 * @param {string} app
 * @param {Record<string, Record<string, string>>} content  the level's words
 * @param {string} group                                    the part
 * @returns {Record<string, string>}
 */
export function copyForApp(app, content, group) {
  const pages = APP_PAGES[app]
  if (pages === undefined) return {}
  return copyForCatalogue(pages.catalogue, content, group)
}
