/**
 * The **task board's** page catalogue (M9-T18).
 *
 * ## What a level brings to the board
 *
 * The board is the **second app** of the demo (D-085), so it has its own
 * catalogue of copy slots, exactly as the shop has its own. A level of the
 * board writes the board's words and the board renders its pages with them —
 * and the shop's words are the shop's business, and the board's are the
 * board's.
 *
 * The split is the same one the shop's catalogue has (M9-T4), and it is the
 * whole design:
 *
 * - **the level's own** — the words in this catalogue: what the board is
 *   called, what a page says about itself, what it says when nothing matches.
 *   These are the words that make a level feel like a different board;
 * - **the board's** — every other word on the page: the buttons, the table's
 *   headings, the status names, the over-capacity notice. Those are the words
 *   a **check reads** and a **plan clicks** ("Move", "Total points", "Done"),
 *   and a level that could rewrite them would be able to write a finding off
 *   the page.
 *
 * The rule is one line: *a word a finding is read through belongs to the
 * board.*
 *
 * ## The kinds of page are the board's own
 *
 * The shop renders nine kinds of page; the board renders **four** — `board`,
 * `card`, `sprint` and `filter`. A level that names a kind outside this list
 * is refused: the board never has to cope with a page it has never seen, and
 * a level cannot smuggle a page in through a name.
 *
 * The same list lives in the arena (`src/domain/rogue/apps/task-board.ts`) and
 * the two are held to each other by a unit test.
 *
 * ## The words are bounded, and they are escaped
 *
 * A word is a **string with a length**, checked before it is stored, and it
 * reaches the page through the board's own `esc()` — so a word that carries
 * markup is **text on the page**, never markup in it. There is no path from a
 * level's words to the page's structure.
 */

import { copyForCatalogue, validateContentFor } from './pages.mjs'

/** The kinds of page the board renders — a closed list. */
export const BOARD_ARCHETYPES = ['board', 'card', 'sprint', 'filter']

/**
 * The words a level may write, group by group.
 *
 * `task-board` is the board's identity — it is printed in the header of every
 * page, so it has no page of its own. The other four groups are the four
 * kinds of page.
 *
 * Each word carries the board's own wording (`value`) and the longest it may
 * be (`max`). The bounds are the arena's bounds too (M9-T4's two checkers).
 *
 * @typedef {Object} BoardWord
 * @property {string} value  the board's own wording — the default
 * @property {number} max    the longest the word may be
 *
 * @typedef {Record<string, Record<string, BoardWord>>} BoardCatalogue
 */

/** @type {BoardCatalogue} */
export const BOARD_PAGE_CONTENT = {
  'task-board': {
    name: { value: 'Task Board', max: 60 },
  },
  board: {
    heading: { value: 'Board', max: 60 },
    subtitle: { value: 'บอร์ดงาน', max: 120 },
  },
  card: {
    heading: { value: 'Task', max: 60 },
    subtitle: { value: 'งาน', max: 120 },
  },
  sprint: {
    heading: { value: 'Sprint', max: 40 },
    subtitle: { value: 'สปรินต์', max: 120 },
  },
  filter: {
    heading: { value: 'Filter', max: 60 },
    emptyTh: { value: 'ไม่มีงานในสถานะนี้', max: 120 },
  },
}

/** The groups the board's catalogue holds: the board's identity and its four pages. */
export const BOARD_PAGE_CONTENT_GROUPS = Object.keys(BOARD_PAGE_CONTENT)

/**
 * Check a level's words for the **board**, and say what is wrong with them.
 *
 * @param {unknown} input
 * @returns {{ok: true, content: Record<string, Record<string, string>>} | {ok: false, reason: string}}
 */
export function validateBoardPageContent(input) {
  return validateContentFor(BOARD_PAGE_CONTENT, input, 'board')
}

/**
 * The words of one part, as the board's page prints them.
 *
 * @param {Record<string, Record<string, string>>} content  the level's words
 * @param {string} group                                    the part
 * @returns {Record<string, string>}
 */
export function boardCopyFor(content, group) {
  return copyForCatalogue(BOARD_PAGE_CONTENT, content, group)
}
