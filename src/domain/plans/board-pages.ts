/**
 * The **board's own pages** — the selectors and the words the arena reads.
 *
 * ## Why this file exists
 *
 * The demo renders the board ✅ (`demo/board.mjs`), and the arena may not
 * import the demo. So the arena holds **a copy** of the board's selectors —
 * and a copy is a thing that can drift, so a unit test holds the two to each
 * other, and a drift is a red test and not a walk that reads the wrong
 * element.
 *
 * This is the **board's** file, the way `shop-pages.ts` is the **shop's**: the
 * task board is a project of its own (D-085), so its pages are its own, and a
 * walk that reads them does not know what a shop is.
 *
 * ## What is here and what is not
 *
 * **The words a finding is read through belong to the board** — *"Total points"*,
 * *"Points"*, *"Move"*, *"Done"* — and a level cannot write them (M9-T4): a
 * level that could rewrite them could write a finding off the page. So this
 * file holds the **selectors** ✅ and the **routes** ✅, and the board's own
 * copy catalogue (`demo/board-pages.mjs`) holds the words ✅.
 */

/** The board's own page. */
export const BOARD_PATH = '/board'

/** The sprint's page. */
export const SPRINT_PATH = '/sprint'

/** The filter's page — with the status the walk filters by. */
export const FILTER_PATH = '/board/filter'

/** The heading of the board's page. */
export const BOARD_HEADING = '#board-heading'

/** One card on the board. */
export function boardCard(taskId: string): string {
  return `#board-card-${taskId}`
}

/** The **story points** of a card, as the board prints them. */
export function boardCardPoints(taskId: string): string {
  return `#board-task-${taskId}-points`
}

/**
 * The **move control** of a card — named by what it announces.
 *
 * The board announces *"Move &lt;the task's title&gt;"* ✅ (`demo/board.mjs`),
 * and it is the **announcement** that is the point: the words painted on the
 * button are "Move" in every state, so a control that named itself by its
 * words would name every card at once.
 */
export function moveControl(taskTitle: string): string {
  return `button[aria-label="Move ${taskTitle}"]`
}

/** The heading of the sprint's page. */
export const SPRINT_HEADING = '#sprint-heading'

/** The **story points** of one task, as the sprint prints them. */
export function sprintTaskPoints(taskId: string): string {
  return `#sprint-task-${taskId}-points`
}

/** The sprint's **total** — the number the rule is about. */
export const SPRINT_TOTAL = '#sprint-total'

/** The sprint's **capacity**. */
export const SPRINT_CAPACITY = '#sprint-capacity'

/**
 * The board's **notice** that the sprint is over its capacity.
 *
 * It is printed only when the sprint really is over ✅ — so a board that is
 * over its capacity and says nothing is the fault the catalogue names.
 */
export const SPRINT_OVER_CAPACITY = '#sprint-over-capacity'

/** The heading of the filter's page. */
export const FILTER_HEADING = '#filter-heading'

/**
 * The **list** the filter prints.
 *
 * The whole list, and not one of its rows ✅: the check asks whether an open
 * task is **on the page**, and the page's list is what carries it.
 */
export const FILTER_LIST = '#filter-list'

/** One task in the filtered list. */
export function filterTask(taskId: string): string {
  return `#filter-task-${taskId}`
}

/**
 * The status the **Done** filter filters by.
 *
 * The board's own three columns ✅ — and the walk asks for the one the boss is
 * about, which is the column a "done" filter is named after.
 */
export const DONE_STATUS = 'done'
