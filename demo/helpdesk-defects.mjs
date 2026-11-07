/**
 * The **helpdesk's** seeded defects (M9-T19).
 *
 * ## Why this file exists
 *
 * The helpdesk is the **fourth app** of the demo (D-085), and it has its own table of faults,
 * exactly as the shop, the board and the booking desk have their own. The tables are kept apart on
 * purpose:
 *
 * - the **shop's** table (`defects.mjs`) is the answer key of a deployed product, and the 34
 *   seeded-defect probes and the mission catalogue are held against it — a second table would have
 *   put the shop's answer in two places;
 * - the **board's**, the **desk's** and the **helpdesk's** tables are the answer keys of apps that
 *   are **not deployed yet**, and they grow at their own pace.
 *
 * What they share is the **predicate** — "is this fault switched on?" — and that lives in
 * `registry.mjs`, once, so four apps cannot answer it differently.
 *
 * ## The shipped state is **correct**
 *
 * Every entry below ships `enabled: false`, and the helpdesk's default scenario arms none of them.
 * The helpdesk is a **project under test**, not a deployed mission: a player has not been sent here
 * yet, so a desk that shipped broken would be a defect nobody is looking for and everybody would
 * trip over.
 *
 * The correct helpdesk is also the state the rule-9 proofs need: a fault is switched on by a
 * **scenario** (M9-T3) and the check must fail; with the fault off the same check must pass. There
 * is nothing to compare against if "off" is not a correct desk.
 *
 * ## The rules
 *
 * - An entry is data plus a short rationale. The injection itself lives at a named seam in
 *   `helpdesk.mjs`, the module that owns the helpdesk's behaviour — not here.
 * - Never disable a characterisation test to make a defect "disappear".
 * - Never weaken a check to make a defect easier to trigger. The defect is the deviation, not the
 *   harness.
 */

import { makeDefectRegistry } from './registry.mjs'

/**
 * @typedef {Object} HelpdeskDefect
 * @property {boolean} enabled  shipped state; false = the desk behaves correctly
 * @property {string} area
 * @property {'easy'|'medium'|'hard'} difficulty
 * @property {string} titleEn
 * @property {string} titleTh
 * @property {string} expected  what a correct helpdesk does
 * @property {string} actual    what the demo does once this defect is enabled
 * @property {string} repro  the concrete steps, as an agent would take them
 */

/** @type {Record<string, HelpdeskDefect>} */
export const HELPDESK_DEFECTS = {
  // -- The queue --------------------------------------------------------------

  'queue-count-misses-the-last-group': {
    enabled: false,
    area: 'queue',
    difficulty: 'medium',
    titleEn: 'The queue total leaves the last group out',
    titleTh: 'ยอดรวมของคิวตกหล่นกลุ่มสุดท้าย',
    expected: "The queue's total count equals the counts of the groups above it.",
    actual: 'The total leaves the last group out, so the queue is short by the tickets waiting in it.',
    repro:
      'Open the queue and compare the total with the counts of the priority groups listed above it.',
  },

  'the-queue-does-not-say-when-an-agent-is-over-the-limit': {
    enabled: false,
    area: 'queue',
    difficulty: 'easy',
    titleEn: 'The queue does not say when an agent is over the limit',
    titleTh: 'คิวไม่บอกว่าพนักงานคนไหนถืองานเกินขีดจำกัด',
    expected: 'The queue says when an agent holds more open tickets than the limit.',
    actual: 'The queue is over the limit and prints no notice about it.',
    repro:
      'Open the queue and look for the notice that says an agent is holding more open tickets than the desk takes.',
  },

  // -- The state of a ticket -------------------------------------------------

  'a-closed-ticket-is-still-open': {
    enabled: false,
    area: 'status',
    difficulty: 'medium',
    titleEn: 'A closed ticket is still shown as open',
    titleTh: 'ใบงานที่ปิดแล้วยังถูกแสดงว่าเปิดอยู่',
    expected: 'A closed ticket is shown as closed.',
    actual: 'A closed ticket is shown as if it were still open.',
    repro: 'Open the list of tickets and look at the state printed beside a ticket that was closed.',
  },

  // -- Whose ticket it is ----------------------------------------------------

  'the-ticket-page-does-not-say-who-handles-it': {
    enabled: false,
    area: 'ownership',
    difficulty: 'medium',
    titleEn: 'The ticket page does not say who handles it',
    titleTh: 'หน้าใบงานไม่บอกว่าใครดูแลอยู่',
    expected: 'The ticket says who is handling it.',
    actual: "The ticket does not say who is handling it, so nobody can tell whose it is.",
    repro: 'Open a ticket and look for the name of the person handling it.',
  },

  // -- The day's report ------------------------------------------------------

  'the-report-does-not-say-what-is-waiting': {
    enabled: false,
    area: 'reporting',
    difficulty: 'easy',
    titleEn: 'The report does not say what is waiting',
    titleTh: 'รายงานไม่บอกว่ามีอะไรค้างอยู่',
    expected: 'The report says how many tickets are still waiting.',
    actual: 'The report leaves the waiting line out, so the day reads as if nothing were waiting.',
    repro: "Open the day's report and look for the line that says how many tickets are waiting.",
  },
}

const registry = makeDefectRegistry(HELPDESK_DEFECTS)

export const HELPDESK_DEFECT_IDS = registry.DEFECT_IDS

/**
 * Whether a helpdesk defect is switched on.
 *
 * The same rules as the shop's, and the same implementation (`registry.mjs`) — one answer to "is
 * this fault switched on?", whatever the app is.
 *
 * @param {string} id
 * @param {string[]} [armedFaults] the active scenario's armed faults
 * @returns {boolean}
 */
export function isHelpdeskDefectEnabled(id, armedFaults) {
  return registry.isDefectEnabled(id, armedFaults)
}

/** @returns {string[]} */
export function enabledHelpdeskDefectIds() {
  return registry.enabledDefectIds()
}

/**
 * Enable or disable a helpdesk defect for the lifetime of this process.
 * Test-only: the server never calls this.
 *
 * @param {string} id
 * @param {boolean} enabled
 */
export function setHelpdeskDefectEnabled(id, enabled) {
  registry.setDefectEnabled(id, enabled)
}

/** Drop every override, returning to the registry's shipped flags. */
export function resetHelpdeskDefectOverrides() {
  registry.resetDefectOverrides()
}
