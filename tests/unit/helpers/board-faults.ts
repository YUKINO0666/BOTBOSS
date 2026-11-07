import type { PlanStep } from '@/domain/plans/plan'
import { BOARD_ID } from '@/domain/rogue/apps/task-board'
import { FAULT_FAMILIES, type FaultFamily } from '@/domain/rogue/fault-grammar'
import { PlanCheckSchema, type PlanCheck } from '@/domain/verification/checks'

/**
 * The board's **fault families** and the **check** that sees each one.
 *
 * ## What this file is
 *
 * The board is the demo's second app (M9-T18), so it has its own faults and
 * its own journeys. The **families** come from the arena's catalogue — the
 * private face, where every boss the game can make is written down — and this
 * file says, for each family of the board, **which check would see it** and
 * **which steps answer that check**.
 *
 * The steps are the board's own pages, read by the runner's own actions:
 * `navigate` and `read_text`, which is the whole of what a check may be
 * judged from (the permitted action set is a security boundary and does not
 * move for a second app).
 *
 * ## Why the check, and not a bespoke probe
 *
 * A probe that "sees the symptom" proves the board is broken. A **check** that
 * fails proves the board is broken **in the way the arena reports it** — the
 * same verdict the verifier hands a run, over the same outcomes the runner
 * records. The milestone asks for the second, and the second is the one a
 * player meets.
 *
 * So the cases here are written as *checks*, and the test runs them through the
 * **real** verifier, over the **real** executor's outcomes, against the
 * **real** store's pages.
 */

/** The families of the **board** — the shop's are another app's. */
export const BOARD_FAMILIES: readonly FaultFamily[] = FAULT_FAMILIES.filter(
  (family) => family.app === BOARD_ID,
)

/** One family's check, and the steps that answer it. */
export type BoardFaultCase = {
  /** The fault this case sees — armed through the board's own scenario. */
  fault: string
  /** The steps, in order, as the runner would take them. */
  steps: (origin: string) => PlanStep[]
  /** The check the plan declares. */
  check: PlanCheck
}

/** A step that only looks. */
function read(action: PlanStep['action']): PlanStep {
  return { action, risk: 'read' }
}

/**
 * A check, as a plan would really carry it.
 *
 * The **schema** builds it, because the schema is where a plan's defaults
 * live: `amounts_match`'s terms take a sign, and a sign the schema does not
 * fill in is a sign the plan never had. A check written by hand would be a
 * check the arena would never see, and one that fails for a reason that has
 * nothing to do with the board.
 */
function check(input: unknown): PlanCheck {
  return PlanCheckSchema.parse(input)
}

/**
 * The board's cases, keyed by the family's id.
 *
 * Each check is the family's own **judge** — the kind the catalogue names for
 * it — so a family whose judge and whose check could be told apart would be
 * two answers to one question, and the test says so.
 */
export const BOARD_FAULT_CASES: Readonly<Record<string, BoardFaultCase>> = {
  /**
   * **TB-01 — the short sprint.** The board's total must equal the sum of the
   * points of the tasks it lists.
   *
   * This is the board's **rule**: both sides of the comparison are the board's
   * own numbers, so a failure means the board contradicts *itself* and the
   * verdict is a confirmed failure (D-041).
   */
  'sprint-total-counts-finished-work': {
    fault: 'sprint-total-counts-finished-work',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/sprint` }),
      read({ type: 'read_text', selector: '#sprint-task-sign-in-form-points' }),
      read({ type: 'read_text', selector: '#sprint-task-invoice-export-points' }),
      read({ type: 'read_text', selector: '#sprint-task-release-notes-points' }),
      read({ type: 'read_text', selector: '#sprint-total' }),
    ],
    check: check({
      kind: 'amounts_match',
      terms: [{ step: 1 }, { step: 2 }, { step: 3 }],
      total: 4,
      tolerance: 0.01,
    }),
  },

  /**
   * **TB-02 — the wide done.** The Done filter must list only the tasks that
   * are done.
   *
   * A **value**: the board's list is compared with a task's title, which the
   * plan wrote down — so a failure is a suspicion, and only a person can say
   * whether the board or the plan is wrong.
   */
  'done-filter-shows-open-tasks': {
    fault: 'done-filter-shows-open-tasks',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/board/filter?status=done` }),
      read({ type: 'read_text', selector: '#filter-list' }),
    ],
    check: check({ kind: 'text_lacks', step: 1, text: 'Sign-in form' }),
  },

  /**
   * **TB-03 — the anonymous mover.** Each card announces the task its move
   * control moves.
   *
   * The selector asks for the control **by the name it announces**, which is
   * what a tester acting by name does — and what a screen reader reads out.
   * The words painted on the button are "Move" in both states; the *name* is
   * the attribute, and the attribute is what is gone.
   */
  'move-controls-share-accessible-name': {
    fault: 'move-controls-share-accessible-name',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/board` }),
      read({ type: 'read_text', selector: 'button[aria-label*="Sign-in form"]' }),
    ],
    check: check({ kind: 'element_present', step: 1 }),
  },

  /**
   * **TB-04 — the silent capacity.** The board says when a sprint is over its
   * capacity.
   *
   * The board of today is over its capacity on purpose — ten points against a
   * capacity of four — so the notice is there to be found, and a notice that
   * only appears on a board nobody has could not be shown to disappear.
   */
  'sprint-over-capacity-is-not-reported': {
    fault: 'sprint-over-capacity-is-not-reported',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/sprint` }),
      read({ type: 'read_text', selector: '#sprint-over-capacity' }),
    ],
    check: check({ kind: 'element_present', step: 1 }),
  },
}
