import type { PlanStep } from '@/domain/plans/plan'
import { HELPDESK_ID } from '@/domain/rogue/apps/helpdesk'
import { FAULT_FAMILIES, type FaultFamily } from '@/domain/rogue/fault-grammar'
import { PlanCheckSchema, type PlanCheck } from '@/domain/verification/checks'

/**
 * The helpdesk's **fault families** and the **check** that sees each one.
 *
 * ## What this file is
 *
 * The helpdesk is the demo's fourth app (M9-T19), so it has its own faults and
 * its own journeys. The **families** come from the arena's catalogue — the
 * private face, where every boss the game can make is written down — and this
 * file says, for each family of the desk, **which check would see it** and
 * **which steps answer that check**.
 *
 * The steps are the desk's own pages, read by the runner's own actions:
 * `navigate` and `read_text`, which is the whole of what a check may be
 * judged from (the permitted action set is a security boundary and does not
 * move for a fourth app).
 *
 * ## Why the check, and not a bespoke probe
 *
 * A probe that "sees the symptom" proves the desk is broken. A **check** that
 * fails proves the desk is broken **in the way the arena reports it** — the
 * same verdict the verifier hands a run, over the same outcomes the runner
 * records. The milestone asks for the second, and the second is the one a
 * player meets.
 *
 * So the cases here are written as *checks*, and the test runs them through the
 * **real** verifier, over the **real** executor's outcomes, against the **real**
 * store's pages.
 */

/** The families of the **helpdesk** — the shop's, the board's and the desk's are other apps'. */
export const HELPDESK_FAMILIES: readonly FaultFamily[] = FAULT_FAMILIES.filter(
  (family) => family.app === HELPDESK_ID,
)

/** One family's check, and the steps that answer it. */
export type HelpdeskFaultCase = {
  /** The fault this case sees — armed through the desk's own scenario. */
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
 * nothing to do with the desk.
 */
function check(input: unknown): PlanCheck {
  return PlanCheckSchema.parse(input)
}

/**
 * The desk's cases, keyed by the family's id.
 *
 * Each check is the family's own **judge** — the kind the catalogue names for
 * it — so a family whose judge and whose check could be told apart would be
 * two answers to one question, and the test says so.
 */
export const HELPDESK_FAULT_CASES: Readonly<Record<string, HelpdeskFaultCase>> = {
  /**
   * **HD-01 — the quiet sum.** The queue's total must equal the sum of the
   * counts of the groups above it.
   *
   * This is the desk's **rule**: both sides of the comparison are the desk's
   * own numbers, so a failure means the desk contradicts *itself* and the
   * verdict is a confirmed failure (D-041).
   *
   * The desk of today holds **four** waiting tickets — two high, one normal
   * and one low — so the total has three groups above it and one group to
   * leave out.
   */
  'queue-count-misses-the-last-group': {
    fault: 'queue-count-misses-the-last-group',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/queue` }),
      read({ type: 'read_text', selector: '#queue-count-high' }),
      read({ type: 'read_text', selector: '#queue-count-normal' }),
      read({ type: 'read_text', selector: '#queue-count-low' }),
      read({ type: 'read_text', selector: '#queue-total' }),
    ],
    check: check({
      kind: 'amounts_match',
      terms: [{ step: 1 }, { step: 2 }, { step: 3 }],
      total: 4,
      tolerance: 0.01,
    }),
  },

  /**
   * **HD-02 — the stubborn state.** A closed ticket is shown as closed.
   *
   * A **value**: the page's state is compared with a word the plan wrote down —
   * so a failure is a suspicion, and only a person can say whether the desk or
   * the plan is wrong.
   *
   * The desk of today holds two closed tickets on purpose, so the word the
   * plan wrote down is on the page only when the fault is armed.
   */
  'a-closed-ticket-is-still-open': {
    fault: 'a-closed-ticket-is-still-open',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/tickets` }),
      read({ type: 'read_text', selector: '#ticket-status-t-1028' }),
    ],
    check: check({ kind: 'text_lacks', step: 1, text: 'Open' }),
  },

  /**
   * **HD-03 — the night shift.** The ticket says who is handling it.
   *
   * A **value** as well: the page is compared with a name the plan wrote down.
   * The name is read from the **whole ticket**, so the check asks the question
   * a person asks — *whose ticket is this?* — and not a narrower one.
   */
  'the-ticket-page-does-not-say-who-handles-it': {
    fault: 'the-ticket-page-does-not-say-who-handles-it',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/ticket/t-1024` }),
      read({ type: 'read_text', selector: '#ticket-t-1024' }),
    ],
    check: check({ kind: 'text_contains', step: 1, text: 'Grace' }),
  },

  /**
   * **HD-04 — the wordless morning.** The report says how many tickets are
   * still waiting.
   *
   * The report of today holds four waiting tickets, so the line is there to be
   * found — and a line that only appears on a report nobody has could not be
   * shown to disappear.
   */
  'the-report-does-not-say-what-is-waiting': {
    fault: 'the-report-does-not-say-what-is-waiting',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/report` }),
      read({ type: 'read_text', selector: '#report-waiting' }),
    ],
    check: check({ kind: 'element_present', step: 1 }),
  },

  /**
   * **HD-05 — the silent desk.** The queue says when an agent holds more open
   * tickets than the limit.
   *
   * The desk of today is over its limit on purpose — Grace holds three open
   * tickets against a limit of two — so the notice is there to be found, and a
   * notice that only appears on a day nobody has could not be shown to
   * disappear.
   */
  'the-queue-does-not-say-when-an-agent-is-over-the-limit': {
    fault: 'the-queue-does-not-say-when-an-agent-is-over-the-limit',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/queue` }),
      read({ type: 'read_text', selector: '#queue-over-limit' }),
    ],
    check: check({ kind: 'element_present', step: 1 }),
  },
}
