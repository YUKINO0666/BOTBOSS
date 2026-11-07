/**
 * The **booking desk's** seeded defects (M9-T19).
 *
 * ## Why this file exists
 *
 * The desk is the **third app** of the demo (D-085), and it has its own table of
 * faults, exactly as the shop and the board have their own. The tables are kept
 * apart on purpose:
 *
 * - the **shop's** table (`defects.mjs`) is the answer key of a deployed
 *   product, and the 34 seeded-defect probes and the mission catalogue are
 *   held against it — a second table would have put the shop's answer in two
 *   places;
 * - the **board's** and the **desk's** tables are the answer keys of apps that
 *   are **not deployed yet**, and they grow at their own pace.
 *
 * What they share is the **predicate** — "is this fault switched on?" — and that
 * lives in `registry.mjs`, once, so three apps cannot answer it differently.
 *
 * ## The shipped state is **correct**
 *
 * Every entry below ships `enabled: false`, and the desk's default scenario
 * arms none of them. The desk is a **project under test**, not a deployed
 * mission: a player has not been sent here yet, so a desk that shipped broken
 * would be a defect nobody is looking for and everybody would trip over.
 *
 * The correct desk is also the state the rule-9 proofs need: a fault is
 * switched on by a **scenario** (M9-T3) and the check must fail; with the
 * fault off the same check must pass. There is nothing to compare against if
 * "off" is not a correct desk.
 *
 * ## The rules
 *
 * - An entry is data plus a short rationale. The injection itself lives at a
 *   named seam in `booking.mjs`, the module that owns the desk's behaviour —
 *   not here.
 * - Never disable a characterisation test to make a defect "disappear".
 * - Never weaken a check to make a defect easier to trigger. The defect is
 *   the deviation, not the harness.
 */

import { makeDefectRegistry } from './registry.mjs'

/**
 * @typedef {Object} BookingDefect
 * @property {boolean} enabled  shipped state; false = the desk behaves correctly
 * @property {string} area
 * @property {'easy'|'medium'|'hard'} difficulty
 * @property {string} titleEn
 * @property {string} titleTh
 * @property {string} expected  what a correct desk does
 * @property {string} actual    what the demo does once this defect is enabled
 * @property {string} repro  the concrete steps, as an agent would take them
 */

/** @type {Record<string, BookingDefect>} */
export const BOOKING_DEFECTS = {
  // -- Pricing ---------------------------------------------------------------

  'schedule-total-skips-the-last-booking': {
    enabled: false,
    area: 'pricing',
    difficulty: 'medium',
    titleEn: 'The day’s total forgets the last booking',
    titleTh: 'ยอดรวมของวันลืมการจองรายการสุดท้าย',
    expected: "The day's total equals the sum of the prices of the bookings it lists.",
    actual: 'The total adds up every booking but the last one, so the day is short by one price.',
    repro: 'Open the schedule and compare the total with the prices of the bookings listed above it.',
  },

  // -- Availability ----------------------------------------------------------

  'taken-slot-is-still-offered': {
    enabled: false,
    area: 'availability',
    difficulty: 'medium',
    titleEn: 'A slot that is already taken is offered again',
    titleTh: 'ช่วงเวลาที่ถูกจองแล้วยังถูกเสนออยู่',
    expected: 'A service offers only the slots that are still free.',
    actual:
      'The service page offers the slots that have already been taken as well, so a booking can be made twice for the same time.',
    repro: 'Open a service that has a taken slot and look for that slot among the slots it offers.',
  },

  'over-the-limit-day-is-not-reported': {
    enabled: false,
    area: 'availability',
    difficulty: 'easy',
    titleEn: 'A day over the desk’s limit says nothing',
    titleTh: 'วันที่เกินจำนวนที่โต๊ะรับไม่บอกอะไรเลย',
    expected: 'The desk says when the day holds more bookings than it takes.',
    actual: 'The day is over the desk’s limit and the schedule prints no notice about it.',
    repro: 'Open a schedule whose bookings are above the limit and look for a notice.',
  },

  // -- Accessibility ---------------------------------------------------------

  'book-controls-share-accessible-name': {
    enabled: false,
    area: 'a11y',
    difficulty: 'hard',
    titleEn: 'Every book control has the same name',
    titleTh: 'ปุ่มจองทุกปุ่มใช้ชื่อเดียวกันหมด',
    expected: 'Each service announces the service its book control books.',
    actual:
      'Every service offers a control labelled only "Book", so acting by name hits the wrong service. The words painted on the button are the same in both states; what is gone is the name a screen reader announces.',
    repro:
      'Read the accessible name each book control announces — DevTools → Elements → the button → Accessible name, or a screen reader.',
  },
}

const registry = makeDefectRegistry(BOOKING_DEFECTS)

export const BOOKING_DEFECT_IDS = registry.DEFECT_IDS

/**
 * Whether a desk defect is switched on.
 *
 * The same three rules as the shop's, and the same implementation
 * (`registry.mjs`) — one answer to "is this fault switched on?", whatever the
 * app is.
 *
 * @param {string} id
 * @param {string[]} [armedFaults] the active scenario's armed faults
 * @returns {boolean}
 */
export function isBookingDefectEnabled(id, armedFaults) {
  return registry.isDefectEnabled(id, armedFaults)
}

/** @returns {string[]} */
export function enabledBookingDefectIds() {
  return registry.enabledDefectIds()
}

/**
 * Enable or disable a desk defect for the lifetime of this process.
 * Test-only: the server never calls this.
 *
 * @param {string} id
 * @param {boolean} enabled
 */
export function setBookingDefectEnabled(id, enabled) {
  registry.setDefectEnabled(id, enabled)
}

/** Drop every override, returning to the registry's shipped flags. */
export function resetBookingDefectOverrides() {
  registry.resetDefectOverrides()
}
