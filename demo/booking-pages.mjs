/**
 * The **booking desk's** page catalogue (M9-T19).
 *
 * ## What a level brings to the desk
 *
 * The desk is the **third app** of the demo (D-085), so it has its own
 * catalogue of copy slots, exactly as the shop and the board have their own. A
 * level of the desk writes the desk's words and the desk renders its pages with
 * them — and the shop's words are the shop's business, and the desk's are the
 * desk's.
 *
 * The split is the same one the shop's catalogue has (M9-T4), and it is the
 * whole design:
 *
 * - **the level's own** — the words in this catalogue: what the desk is called,
 *   what a page says about itself. These are the words that make a level feel
 *   like a different desk;
 * - **the desk's** — every other word on the page: the buttons, the table's
 *   headings, the slot statuses, the over-limit notice. Those are the words a
 *   **check reads** and a **plan clicks** ("Book", "Total", "Taken"), and a
 *   level that could rewrite them would be able to write a finding off the
 *   page.
 *
 * The rule is one line: *a word a finding is read through belongs to the
 * desk.*
 *
 * ## The kinds of page are the desk's own
 *
 * The shop renders nine kinds of page and the board four; the desk renders
 * **four** of its own — `services`, `service`, `schedule` and `slots`. A level
 * that names a kind outside this list is refused: the desk never has to cope
 * with a page it has never seen, and a level cannot smuggle a page in through a
 * name.
 *
 * The same list lives in the arena (`src/domain/rogue/apps/booking.ts`) and the
 * two are held to each other by a unit test.
 *
 * ## The words are bounded, and they are escaped
 *
 * A word is a **string with a length**, checked before it is stored, and it
 * reaches the page through the desk's own `esc()` — so a word that carries
 * markup is **text on the page**, never markup in it. There is no path from a
 * level's words to the page's structure.
 */

import { copyForCatalogue, validateContentFor } from './pages.mjs'

/** The kinds of page the desk renders — a closed list. */
export const BOOKING_ARCHETYPES = ['services', 'service', 'schedule', 'slots']

/**
 * The words a level may write, group by group.
 *
 * `booking` is the desk's identity — it is printed in the header of every
 * page, so it has no page of its own. The other four groups are the four kinds
 * of page.
 *
 * Each word carries the desk's own wording (`value`) and the longest it may be
 * (`max`). The bounds are the arena's bounds too (M9-T4's two checkers).
 *
 * @typedef {Object} BookingWord
 * @property {string} value  the desk's own wording — the default
 * @property {number} max    the longest the word may be
 *
 * @typedef {Record<string, Record<string, BookingWord>>} BookingCatalogue
 */

/** @type {BookingCatalogue} */
export const BOOKING_PAGE_CONTENT = {
  booking: {
    name: { value: 'Booking Desk', max: 60 },
  },
  services: {
    heading: { value: 'Services', max: 60 },
    subtitle: { value: 'บริการ', max: 120 },
  },
  service: {
    heading: { value: 'Service', max: 60 },
    subtitle: { value: 'บริการ', max: 120 },
    slotsHeading: { value: 'Available slots', max: 40 },
  },
  schedule: {
    heading: { value: 'Schedule', max: 60 },
    subtitle: { value: 'ตารางจอง', max: 120 },
  },
  slots: {
    heading: { value: 'Slots', max: 60 },
    emptyTh: { value: 'ไม่มีช่วงเวลาว่าง', max: 120 },
  },
}

/** The groups the desk's catalogue holds: the desk's identity and its four pages. */
export const BOOKING_PAGE_CONTENT_GROUPS = Object.keys(BOOKING_PAGE_CONTENT)

/**
 * Check a level's words for the **desk**, and say what is wrong with them.
 *
 * @param {unknown} input
 * @returns {{ok: true, content: Record<string, Record<string, string>>} | {ok: false, reason: string}}
 */
export function validateBookingPageContent(input) {
  return validateContentFor(BOOKING_PAGE_CONTENT, input, 'booking desk')
}

/**
 * The words of one part, as the desk's page prints them.
 *
 * @param {Record<string, Record<string, string>>} content  the level's words
 * @param {string} group                                    the part
 * @returns {Record<string, string>}
 */
export function bookingCopyFor(content, group) {
  return copyForCatalogue(BOOKING_PAGE_CONTENT, content, group)
}
