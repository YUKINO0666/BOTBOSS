/**
 * The **ledger's** page catalogue (M9-T20).
 *
 * ## What a level brings to the ledger
 *
 * The ledger is the **fifth app** of the demo (D-085) and the first that is **not a website** — it
 * is a **program**, reached through a terminal. So it has its own catalogue of copy slots, exactly
 * as the shop, the board, the booking desk and the helpdesk have their own. A level of the ledger
 * writes the ledger's words and the ledger renders its terminal with them — and the shop's words
 * are the shop's business, and the ledger's are the ledger's.
 *
 * The split is the same one the shop's catalogue has (M9-T4), and it is the whole design:
 *
 * - **the level's own** — the words in this catalogue: what the program is called and what its one
 *   page says about itself. These are the words that make a level feel like a different program;
 * - **the ledger's** — every other word on the page: the **Run** button, the command's name, the
 *   notices ("Unknown command", "No entries", "Balance below the minimum"), the labels beside the
 *   numbers. Those are the words a **check reads** and a **plan clicks**, and a level that could
 *   rewrite them would be able to write a finding off the page.
 *
 * The rule is one line: *a word a finding is read through belongs to the program.*
 *
 * ## The kinds of page are the ledger's own
 *
 * The shop renders nine kinds of page, the board four, the booking desk four and the helpdesk
 * four; the ledger renders **one** of its own — `terminal`. A level that names a kind outside this
 * list is refused: the program never has to cope with a page it has never seen, and a level cannot
 * smuggle a page in through a name.
 *
 * The same list lives in the arena (`src/domain/rogue/apps/ledger.ts`) and the two are held to
 * each other by a unit test.
 *
 * ## The words are bounded, and they are escaped
 *
 * A word is a **string with a length**, checked before it is stored, and it reaches the page through
 * the ledger's own `esc()` — so a word that carries markup is **text on the page**, never markup in
 * it. There is no path from a level's words to the page's structure.
 */

import { copyForCatalogue, validateContentFor } from './pages.mjs'

/** The kinds of page the ledger renders — a closed list. */
export const LEDGER_ARCHETYPES = ['terminal']

/**
 * The words a level may write, group by group.
 *
 * `ledger` is the program's identity — it is printed in the header of every page, so it has no page
 * of its own. The other group is the one kind of page.
 *
 * Each word carries the program's own wording (`value`) and the longest it may be (`max`). The
 * bounds are the arena's bounds too (M9-T4's two checkers).
 *
 * @typedef {Object} LedgerWord
 * @property {string} value  the program's own wording — the default
 * @property {number} max    the longest the word may be
 *
 * @typedef {Record<string, Record<string, LedgerWord>>} LedgerCatalogue
 */

/** @type {LedgerCatalogue} */
export const LEDGER_PAGE_CONTENT = {
  ledger: {
    name: { value: 'Ledger Terminal', max: 60 },
  },
  terminal: {
    heading: { value: 'Terminal', max: 60 },
    subtitle: { value: 'พิมพ์คำสั่งเพื่อดูยอดบัญชี', max: 120 },
  },
}

/** The groups the ledger's catalogue holds: the program's identity and its one page. */
export const LEDGER_PAGE_CONTENT_GROUPS = Object.keys(LEDGER_PAGE_CONTENT)

/**
 * Check a level's words for the **ledger**, and say what is wrong with them.
 *
 * @param {unknown} input
 * @returns {{ok: true, content: Record<string, Record<string, string>>} | {ok: false, reason: string}}
 */
export function validateLedgerPageContent(input) {
  return validateContentFor(LEDGER_PAGE_CONTENT, input, 'ledger')
}

/**
 * The words of one part, as the ledger's page prints them.
 *
 * @param {Record<string, Record<string, string>>} content  the level's words
 * @param {string} group                                    the part
 * @returns {Record<string, string>}
 */
export function ledgerCopyFor(content, group) {
  return copyForCatalogue(LEDGER_PAGE_CONTENT, content, group)
}
