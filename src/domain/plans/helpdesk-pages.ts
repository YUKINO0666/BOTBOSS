/**
 * The **helpdesk's own pages** — the selectors and the words the arena reads.
 *
 * ## Why this file exists
 *
 * The demo renders the helpdesk ✅ (`demo/helpdesk.mjs`), and the arena may not
 * import the demo. So the arena holds **a copy** of the helpdesk's selectors —
 * and a copy is a thing that can drift, so the drift is caught by **a test
 * that plays the helpdesk's own walks against the real pages** ✅ (the desk's
 * bosses are proved that way ✅), and a selector that had drifted would leave
 * the check with nothing to judge ✅ — a red test, not a walk that quietly reads
 * the wrong element ✅.
 *
 * This is the **helpdesk's** file, the way `shop-pages.ts` is the **shop's**,
 * `board-pages.ts` the **board's** and `booking-pages.ts` the **desk's**: the
 * helpdesk is a project of its own (D-085), so its pages are its own, and a
 * walk that reads them does not know what a shop is.
 *
 * ## What is here and what is not
 *
 * **The words a finding is read through belong to the helpdesk** — *"Open"*,
 * *"Closed"*, *"Total waiting"*, *"Reply"* — and a level cannot write them
 * (M9-T4): a level that could rewrite them could write a finding off the page.
 * So this file holds the **selectors** ✅ and the **routes** ✅, and the
 * helpdesk's own copy catalogue (`demo/helpdesk-pages.mjs`) holds the words ✅.
 */

/** The helpdesk's own page — every ticket the desk holds. */
export const TICKETS_PATH = '/tickets'

/** The prefix of **one ticket's** own page. */
export const TICKET_PATH_PREFIX = '/ticket/'

/** The helpdesk's **queue** — what is waiting, grouped by priority. */
export const QUEUE_PATH = '/queue'

/** The helpdesk's **report** — the day, in numbers. */
export const REPORT_PATH = '/report'

/** The heading of the tickets page. */
export const TICKETS_HEADING = '#tickets-heading'

/** The heading of the queue page. */
export const QUEUE_HEADING = '#queue-heading'

/** The heading of the report page. */
export const REPORT_HEADING = '#report-heading'

/**
 * The queue's **priorities**, in the order the queue lists them.
 *
 * The helpdesk's own three ✅ — and the order the desk prints them in ✅
 * (`demo/helpdesk.mjs`), so the groups are read in the order the page shows
 * them ✅. The order does not change the sum ✅, but a walk that read the
 * groups in a different order would not be the walk a person takes ✅.
 */
export const QUEUE_PRIORITIES = ['high', 'normal', 'low'] as const

/**
 * One ticket's own page.
 *
 * The id is the **level's own** and it is a closed shape — lowercase letters,
 * digits and dashes ✅ — so it needs no quoting here.
 */
export function ticketPath(ticketId: string): string {
  return `${TICKET_PATH_PREFIX}${ticketId}`
}

/** One row of the tickets list. */
export function ticketRow(ticketId: string): string {
  return `#ticket-row-${ticketId}`
}

/**
 * The **state** the list prints beside a ticket.
 *
 * The state is the desk's own word ✅ — *"Open"* or *"Closed"* ✅ — and the
 * defect the catalogue names is the desk saying *"Open"* about a ticket that
 * was closed ✅. So the walk reads **this** cell ✅, not the whole row ✅: the
 * row carries the title ✅, the priority ✅ and the agent ✅, and only this cell
 * carries the state ✅.
 */
export function ticketStatus(ticketId: string): string {
  return `#ticket-status-${ticketId}`
}

/**
 * One ticket's **card** — the whole ticket, as its own page prints it.
 *
 * The card is what a person reads to ask *"whose ticket is this?"* ✅ — it
 * carries the title ✅, who raised it ✅, the priority ✅, the state ✅, who is
 * handling it ✅ and the replies ✅. So the walk that asks **who is handling
 * it** reads the **card** ✅ and not the one line that may be missing ✅:
 * a check that read only the missing line would find **nothing** when the line
 * is gone ✅, and a check that found nothing is **inconclusive** ✅, never a
 * failure ✅ — so it could not see the fault at all ✅.
 */
export function ticketCard(ticketId: string): string {
  return `#ticket-${ticketId}`
}

/** The **count** of one priority group in the queue. */
export function queueCount(priority: string): string {
  return `#queue-count-${priority}`
}

/** The queue's **total** — the count of every ticket that is waiting. */
export const QUEUE_TOTAL = '#queue-total'

/**
 * The helpdesk's **notice** that an agent is over the limit.
 *
 * It is printed only when an agent really is over the limit ✅ — so a
 * helpdesk that is over its limit and says nothing is the fault the catalogue
 * names ✅.
 */
export const QUEUE_OVER_LIMIT = '#queue-over-limit'

/**
 * The report's line of **waiting** tickets.
 *
 * It is a line of the day's report ✅, and the defect the catalogue names is
 * the report leaving that line out ✅ — so the walk asks whether the line is
 * **there** ✅.
 */
export const REPORT_WAITING = '#report-waiting'

/** The report's line of **raised** tickets. */
export const REPORT_RAISED = '#report-raised'

/** The report's line of **closed** tickets. */
export const REPORT_CLOSED = '#report-closed'
