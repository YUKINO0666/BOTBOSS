/**
 * The **task board's** seeded defects (M9-T18).
 *
 * ## Why this file exists
 *
 * The board is the **second app** of the demo (D-085), and it has its own
 * table of faults, exactly as the shop has its own. The two tables are kept
 * apart on purpose:
 *
 * - the **shop's** table (`defects.mjs`) is the answer key of a deployed
 *   product, and the 34 seeded-defect probes and the mission catalogue are
 *   held against it — a second table would have put the shop's answer in two
 *   places;
 * - the **board's** table is the answer key of an app that is **not deployed
 *   yet**, and it grows at its own pace.
 *
 * What the two share is the **predicate** — "is this fault switched on?" — and
 * that lives in `registry.mjs`, once, so the two apps cannot answer it
 * differently.
 *
 * ## The shipped state is **correct**
 *
 * Every entry below ships `enabled: false`, and the board's default scenario
 * arms none of them. The board is a **project under test**, not a deployed
 * mission: a player has not been sent here yet, so a board that shipped
 * broken would be a defect nobody is looking for and everybody would trip
 * over.
 *
 * The correct board is also the state the rule-9 proofs need: a fault is
 * switched on by a **scenario** (M9-T3) and the check must fail; with the
 * fault off the same check must pass. There is nothing to compare against if
 * "off" is not a correct board.
 *
 * ## The rules
 *
 * - An entry is data plus a short rationale. The injection itself lives at a
 *   named seam in `board.mjs`, the module that owns the board's behaviour —
 *   not here.
 * - Never disable a characterisation test to make a defect "disappear".
 * - Never weaken a check to make a defect easier to trigger. The defect is
 *   the deviation, not the harness.
 */

import { makeDefectRegistry } from './registry.mjs'

/**
 * @typedef {Object} BoardDefect
 * @property {boolean} enabled  shipped state; false = the board behaves correctly
 * @property {string} area
 * @property {'easy'|'medium'|'hard'} difficulty
 * @property {string} titleEn
 * @property {string} titleTh
 * @property {string} expected  what a correct board does
 * @property {string} actual    what the demo does once this defect is enabled
 * @property {string} repro  the concrete steps, as an agent would take them
 */

/** @type {Record<string, BoardDefect>} */
export const BOARD_DEFECTS = {
  // -- Estimates ------------------------------------------------------------

  'sprint-total-counts-finished-work': {
    enabled: false,
    area: 'estimates',
    difficulty: 'medium',
    titleEn: 'The sprint total counts only finished work',
    titleTh: 'ยอดรวมของสปรินต์นับเฉพาะงานที่เสร็จแล้ว',
    expected: "The sprint's total equals the sum of the story points of the tasks it lists.",
    actual: 'The total adds up only the tasks that are done, so the open work is left out of it.',
    repro: 'Open the sprint and compare the total with the points of the tasks listed above it.',
  },

  'sprint-over-capacity-is-not-reported': {
    enabled: false,
    area: 'estimates',
    difficulty: 'easy',
    titleEn: 'A sprint over its capacity says nothing',
    titleTh: 'สปรินต์ที่เกินความจุไม่บอกอะไรเลย',
    expected: 'The board says when a sprint is over its capacity.',
    actual: 'The sprint is over its capacity and the board prints no notice about it.',
    repro: 'Open a sprint whose total is above the capacity and look for a notice.',
  },

  // -- Filters --------------------------------------------------------------

  'done-filter-shows-open-tasks': {
    enabled: false,
    area: 'filters',
    difficulty: 'medium',
    titleEn: 'The Done filter keeps the open tasks',
    titleTh: 'ตัวกรองงานที่เสร็จแล้วยังเก็บงานที่ยังไม่เสร็จ',
    expected: 'The Done filter lists only the tasks that are done.',
    actual: 'The filtered list carries the open tasks as well as the done ones.',
    repro: 'Filter the board by Done and look for a task that is not done.',
  },

  // -- Accessibility --------------------------------------------------------

  'move-controls-share-accessible-name': {
    enabled: false,
    area: 'a11y',
    difficulty: 'hard',
    titleEn: 'Every move control has the same name',
    titleTh: 'ปุ่มย้ายทุกปุ่มใช้ชื่อเดียวกันหมด',
    expected: 'Each card announces the task its move control moves.',
    actual:
      'Every card offers a move control labelled only "Move", so acting by name hits the wrong card. The words painted on the button are the same in both states; what is gone is the name a screen reader announces.',
    repro:
      'Read the accessible name each move control announces — DevTools → Elements → the button → Accessible name, or a screen reader.',
  },
}

const registry = makeDefectRegistry(BOARD_DEFECTS)

export const BOARD_DEFECT_IDS = registry.DEFECT_IDS

/**
 * Whether a board defect is switched on.
 *
 * The same three rules as the shop's, and the same implementation
 * (`registry.mjs`) — one answer to "is this fault switched on?", whatever the
 * app is.
 *
 * @param {string} id
 * @param {string[]} [armedFaults] the active scenario's armed faults
 * @returns {boolean}
 */
export function isBoardDefectEnabled(id, armedFaults) {
  return registry.isDefectEnabled(id, armedFaults)
}

/** @returns {string[]} */
export function enabledBoardDefectIds() {
  return registry.enabledDefectIds()
}

/**
 * Enable or disable a board defect for the lifetime of this process.
 * Test-only: the server never calls this.
 *
 * @param {string} id
 * @param {boolean} enabled
 */
export function setBoardDefectEnabled(id, enabled) {
  registry.setDefectEnabled(id, enabled)
}

/** Drop every override, returning to the registry's shipped flags. */
export function resetBoardDefectOverrides() {
  registry.resetDefectOverrides()
}
