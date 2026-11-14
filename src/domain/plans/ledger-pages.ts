/**
 * The **program's own page** — the selectors and the words the arena reads.
 *
 * ## Why this file exists
 *
 * The demo renders the terminal ✅ (`demo/ledger.mjs`), and the arena may not
 * import the demo. So the arena holds **a copy** of the program's selectors —
 * and a copy is a thing that can drift, so the drift is caught by **a test
 * that plays the program's own walks against the real pages** ✅ (the program's
 * bosses are proved that way ✅), and a selector that had drifted would leave
 * the check with nothing to judge ✅ — a red test, not a walk that quietly reads
 * the wrong element ✅.
 *
 * This is the **program's** file, the way `shop-pages.ts` is the **shop's**:
 * the ledger is a project of its own (D-085), so its page is its own, and a
 * walk that reads it does not know what a shop is.
 *
 * ## What is here and what is not
 *
 * **The words a finding is read through belong to the program** — *"Unknown
 * command"*, *"No entries"*, *"below the minimum"* — and a level cannot write
 * them (M9-T4): a level that could rewrite them could write a finding off the
 * page. So this file holds the **selectors** ✅ and the **routes** ✅, and the
 * program's own copy catalogue (`demo/ledger-pages.mjs`) holds the words ✅.
 */

/** The program's own page — the terminal. */
export const TERMINAL_PATH = '/terminal'

/** The prompt the tester types a command into. */
export const TERMINAL_COMMAND = '#terminal-command'

/**
 * The **Run** button.
 *
 * It is the one control the program's page has ✅, and pressing it is the one
 * step that **changes the target's state** ✅ — so it is a **write** ✅ and it
 * carries **why** ✅ (D-035, D-051).
 */
export const TERMINAL_RUN = '#terminal-run'

/**
 * The program's **output** — the block it printed.
 *
 * **It is always on the page** ✅, even when the program printed nothing ✅:
 * *"the program said nothing"* is then an answer the check can judge ✅ — an
 * empty block — and not a missing page ✅. So every check that asks whether the
 * program **said** something reads **this** ✅ and not the one element that may
 * be missing ✅ (the same lesson as the helpdesk's ticket ✅).
 */
export const LEDGER_OUTPUT = '#ledger-output'

/** One transaction's **amount**, as the program printed it — signed ✅. */
export function ledgerAmount(transactionId: string): string {
  return `#ledger-amount-${transactionId}`
}

/** One transaction's **label**, as the program printed it. */
export function ledgerLabel(transactionId: string): string {
  return `#ledger-label-${transactionId}`
}

/** The **total** of the statement — the number the rule is about ✅. */
export const LEDGER_TOTAL = '#ledger-total'

/** The program's **balance**. */
export const LEDGER_BALANCE = '#ledger-balance'

/** The program's warning that the balance is below the minimum. */
export const LEDGER_NOTICE = '#ledger-notice'

/** The **count** of the entries a summary printed. */
export const LEDGER_COUNT = '#ledger-count'

/** The **total** a summary printed — the ledger's own sum ✅. */
export const LEDGER_SUMMARY_TOTAL = '#ledger-summary-total'

/**
 * The line the program prints when it does not know a command.
 *
 * The **word** the check looks for is not here ✅ — it is the program's own ✅,
 * and the check reads the **output block** ✅ rather than this element ✅,
 * because this element is **gone** when the fault is armed ✅.
 */
export const LEDGER_UNKNOWN = '#ledger-unknown'

/**
 * The line the program prints when a statement has nothing to show.
 *
 * As above ✅: the check reads the **output block** ✅, not this element ✅.
 */
export const LEDGER_EMPTY = '#ledger-empty'
