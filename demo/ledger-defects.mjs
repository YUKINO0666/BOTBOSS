/**
 * The **ledger's** seeded defects (M9-T20).
 *
 * ## Why this file exists
 *
 * The ledger is the **fifth app** of the demo (D-085), and it has its own table of faults, exactly
 * as the shop, the board, the booking desk and the helpdesk have their own. The tables are kept
 * apart on purpose:
 *
 * - the **shop's** table (`defects.mjs`) is the answer key of a deployed product, and the 34
 *   seeded-defect probes and the mission catalogue are held against it — a second table would have
 *   put the shop's answer in two places;
 * - the **board's**, the **desk's**, the **helpdesk's** and the **ledger's** tables are the answer
 *   keys of apps that are **not deployed yet**, and they grow at their own pace.
 *
 * What they share is the **predicate** — "is this fault switched on?" — and that lives in
 * `registry.mjs`, once, so five apps cannot answer it differently.
 *
 * ## The shipped state is **correct**
 *
 * Every entry below ships `enabled: false`, and the ledger's default scenario arms none of them.
 * The ledger is a **project under test**, not a deployed mission: a player has not been sent here
 * yet, so a program that shipped broken would be a defect nobody is looking for and everybody would
 * trip over.
 *
 * The correct ledger is also the state the rule-9 proofs need: a fault is switched on by a
 * **scenario** (M9-T3) and the check must fail; with the fault off the same check must pass. There
 * is nothing to compare against if "off" is not a correct program.
 *
 * ## The rules
 *
 * - An entry is data plus a short rationale. The injection itself lives at a named seam in
 *   `ledger.mjs`, the module that owns the ledger's behaviour — not here.
 * - Never disable a characterisation test to make a defect "disappear".
 * - Never weaken a check to make a defect easier to trigger. The defect is the deviation, not the
 *   harness.
 */

import { makeDefectRegistry } from './registry.mjs'

/**
 * @typedef {Object} LedgerDefect
 * @property {boolean} enabled  shipped state; false = the program behaves correctly
 * @property {string} area
 * @property {'easy'|'medium'|'hard'} difficulty
 * @property {string} titleEn
 * @property {string} titleTh
 * @property {string} expected  what a correct ledger does
 * @property {string} actual    what the demo does once this defect is enabled
 * @property {string} repro  the concrete steps, as an agent would take them
 */

/** @type {Record<string, LedgerDefect>} */
export const LEDGER_DEFECTS = {
  // -- The total --------------------------------------------------------------

  'statement-total-misses-the-last-line': {
    enabled: false,
    area: 'amounts',
    difficulty: 'medium',
    titleEn: 'The statement total leaves the last entry out',
    titleTh: 'ยอดรวมของรายการตกหล่นรายการสุดท้าย',
    expected: 'The total of a statement equals the sum of the entries printed above it.',
    actual: 'The total leaves the last entry out, so the statement is short by one line.',
    repro:
      'Run the statement command, add up the amounts printed above the total, and compare the sum with the total.',
  },

  // -- The commands -----------------------------------------------------------

  'unknown-command-is-not-reported': {
    enabled: false,
    area: 'commands',
    difficulty: 'easy',
    titleEn: 'An unknown command is not reported',
    titleTh: 'คำสั่งที่โปรแกรมไม่รู้จักไม่ถูกแจ้ง',
    expected: 'The program says when it does not know a command.',
    actual: 'The program prints nothing for a command it has never heard of, so the tester is told nothing.',
    repro: 'Type a command the program does not know and look for what it says about it.',
  },

  // -- The filter -------------------------------------------------------------

  'empty-statement-is-not-reported': {
    enabled: false,
    area: 'filtering',
    difficulty: 'easy',
    titleEn: 'An empty statement is not reported',
    titleTh: 'รายการที่ว่างเปล่าไม่ถูกแจ้ง',
    expected: 'The program says when a statement has no entries to show.',
    actual: 'The program prints nothing for a statement with no matching entries, so the tester sees no result.',
    repro:
      'Ask for a statement filtered to a kind of movement the ledger does not hold, and look for what it says.',
  },

  // -- The balance ------------------------------------------------------------

  'negative-balance-is-not-warned': {
    enabled: false,
    area: 'reporting',
    difficulty: 'medium',
    titleEn: 'A balance below the minimum is not warned about',
    titleTh: 'ยอดคงเหลือที่ต่ำกว่าขั้นต่ำไม่มีคำเตือน',
    expected: 'The program warns when the balance is below the minimum.',
    actual: 'The balance is below the minimum and the program prints no warning about it.',
    repro: 'Run the balance command and look for the warning about the balance being below the minimum.',
  },
}

const registry = makeDefectRegistry(LEDGER_DEFECTS)

export const LEDGER_DEFECT_IDS = registry.DEFECT_IDS

/**
 * Whether a ledger defect is switched on.
 *
 * The same rules as the shop's, and the same implementation (`registry.mjs`) — one answer to "is
 * this fault switched on?", whatever the app is.
 *
 * @param {string} id
 * @param {string[]} [armedFaults] the active scenario's armed faults
 * @returns {boolean}
 */
export function isLedgerDefectEnabled(id, armedFaults) {
  return registry.isDefectEnabled(id, armedFaults)
}

/** @returns {string[]} */
export function enabledLedgerDefectIds() {
  return registry.enabledDefectIds()
}

/**
 * Enable or disable a ledger defect for the lifetime of this process.
 * Test-only: the server never calls this.
 *
 * @param {string} id
 * @param {boolean} enabled
 */
export function setLedgerDefectEnabled(id, enabled) {
  registry.setDefectEnabled(id, enabled)
}

/** Drop every override, returning to the registry's shipped flags. */
export function resetLedgerDefectOverrides() {
  registry.resetDefectOverrides()
}
