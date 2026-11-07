/**
 * The **helpdesk's** page catalogue (M9-T19).
 *
 * ## What a level brings to the helpdesk
 *
 * The helpdesk is the **fourth app** of the demo (D-085), so it has its own catalogue of copy
 * slots, exactly as the shop, the board and the booking desk have their own. A level of the
 * helpdesk writes the helpdesk's words and the helpdesk renders its pages with them — and the
 * shop's words are the shop's business, and the helpdesk's are the helpdesk's.
 *
 * The split is the same one the shop's catalogue has (M9-T4), and it is the whole design:
 *
 * - **the level's own** — the words in this catalogue: what the desk is called, what a page says
 *   about itself. These are the words that make a level feel like a different desk;
 * - **the helpdesk's** — every other word on the page: the buttons, the table's headings, the
 *   priorities, the states, the report's numbers. Those are the words a **check reads** and a
 *   **plan clicks** ("Reply", "Open", "Total"), and a level that could rewrite them would be able
 *   to write a finding off the page.
 *
 * The rule is one line: *a word a finding is read through belongs to the desk.*
 *
 * ## The kinds of page are the helpdesk's own
 *
 * The shop renders nine kinds of page, the board four and the booking desk four; the helpdesk
 * renders **four** of its own — `tickets`, `ticket`, `queue` and `report`. A level that names a kind
 * outside this list is refused: the desk never has to cope with a page it has never seen, and a
 * level cannot smuggle a page in through a name.
 *
 * The same list lives in the arena (`src/domain/rogue/apps/helpdesk.ts`) and the two are held to
 * each other by a unit test.
 *
 * ## The words are bounded, and they are escaped
 *
 * A word is a **string with a length**, checked before it is stored, and it reaches the page through
 * the desk's own `esc()` — so a word that carries markup is **text on the page**, never markup in
 * it. There is no path from a level's words to the page's structure.
 */

import { copyForCatalogue, validateContentFor } from './pages.mjs'

/** The kinds of page the helpdesk renders — a closed list. */
export const HELPDESK_ARCHETYPES = ['tickets', 'ticket', 'queue', 'report']

/**
 * The words a level may write, group by group.
 *
 * `helpdesk` is the desk's identity — it is printed in the header of every page, so it has no page
 * of its own. The other four groups are the four kinds of page.
 *
 * Each word carries the desk's own wording (`value`) and the longest it may be (`max`). The bounds
 * are the arena's bounds too (M9-T4's two checkers).
 *
 * @typedef {Object} HelpdeskWord
 * @property {string} value  the desk's own wording — the default
 * @property {number} max    the longest the word may be
 *
 * @typedef {Record<string, Record<string, HelpdeskWord>>} HelpdeskCatalogue
 */

/** @type {HelpdeskCatalogue} */
export const HELPDESK_PAGE_CONTENT = {
  helpdesk: {
    name: { value: 'Support Desk', max: 60 },
  },
  tickets: {
    heading: { value: 'Tickets', max: 60 },
    subtitle: { value: 'ใบงาน', max: 120 },
  },
  ticket: {
    heading: { value: 'Ticket', max: 60 },
    subtitle: { value: 'ใบงาน', max: 120 },
  },
  queue: {
    heading: { value: 'Queue', max: 60 },
    subtitle: { value: 'คิว', max: 120 },
  },
  report: {
    heading: { value: 'Report', max: 60 },
    subtitle: { value: 'รายงาน', max: 120 },
  },
}

/** The groups the helpdesk's catalogue holds: the desk's identity and its four pages. */
export const HELPDESK_PAGE_CONTENT_GROUPS = Object.keys(HELPDESK_PAGE_CONTENT)

/**
 * Check a level's words for the **helpdesk**, and say what is wrong with them.
 *
 * @param {unknown} input
 * @returns {{ok: true, content: Record<string, Record<string, string>>} | {ok: false, reason: string}}
 */
export function validateHelpdeskPageContent(input) {
  return validateContentFor(HELPDESK_PAGE_CONTENT, input, 'help desk')
}

/**
 * The words of one part, as the helpdesk's page prints them.
 *
 * @param {Record<string, Record<string, string>>} content  the level's words
 * @param {string} group                                    the part
 * @returns {Record<string, string>}
 */
export function helpdeskCopyFor(content, group) {
  return copyForCatalogue(HELPDESK_PAGE_CONTENT, content, group)
}
