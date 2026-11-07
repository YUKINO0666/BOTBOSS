import type { PlanStep } from '@/domain/plans/plan'
import { BOOKING_ID } from '@/domain/rogue/apps/booking'
import { FAULT_FAMILIES, type FaultFamily } from '@/domain/rogue/fault-grammar'
import { PlanCheckSchema, type PlanCheck } from '@/domain/verification/checks'

/**
 * The booking desk's **fault families** and the **check** that sees each one.
 *
 * ## What this file is
 *
 * The desk is the demo's third app (M9-T19), so it has its own faults and its
 * own journeys. The **families** come from the arena's catalogue — the private
 * face, where every boss the game can make is written down — and this file
 * says, for each family of the desk, **which check would see it** and **which
 * steps answer that check**.
 *
 * The steps are the desk's own pages, read by the runner's own actions:
 * `navigate` and `read_text`, which is the whole of what a check may be
 * judged from (the permitted action set is a security boundary and does not
 * move for a third app).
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

/** The families of the **booking desk** — the shop's and the board's are other apps'. */
export const BOOKING_FAMILIES: readonly FaultFamily[] = FAULT_FAMILIES.filter(
  (family) => family.app === BOOKING_ID,
)

/** One family's check, and the steps that answer it. */
export type BookingFaultCase = {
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
export const BOOKING_FAULT_CASES: Readonly<Record<string, BookingFaultCase>> = {
  /**
   * **BK-01 — the short day.** The day's total must equal the sum of the
   * prices of the bookings it lists.
   *
   * This is the desk's **rule**: both sides of the comparison are the desk's
   * own numbers, so a failure means the desk contradicts *itself* and the
   * verdict is a confirmed failure (D-041).
   *
   * The day of today holds **three** bookings — one service at 09:00 each — so
   * the total has three lines above it and one price to leave out.
   */
  'schedule-total-skips-the-last-booking': {
    fault: 'schedule-total-skips-the-last-booking',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/schedule` }),
      read({ type: 'read_text', selector: '#schedule-line-consult-0900-price' }),
      read({ type: 'read_text', selector: '#schedule-line-checkup-0900-price' }),
      read({ type: 'read_text', selector: '#schedule-line-vaccine-0900-price' }),
      read({ type: 'read_text', selector: '#schedule-total' }),
    ],
    check: check({
      kind: 'amounts_match',
      terms: [{ step: 1 }, { step: 2 }, { step: 3 }],
      total: 4,
      tolerance: 0.01,
    }),
  },

  /**
   * **BK-02 — the slot that was taken.** A service offers only the slots that
   * are still free.
   *
   * A **value**: the page's list is compared with a time the plan wrote down —
   * so a failure is a suspicion, and only a person can say whether the desk or
   * the plan is wrong.
   *
   * The desk of today has a taken slot on purpose — every service is booked at
   * 09:00 — and the free slots are 10:30 and 14:00, so the time the plan
   * wrote down is on the page only when the fault is armed.
   */
  'taken-slot-is-still-offered': {
    fault: 'taken-slot-is-still-offered',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/service/consult` }),
      read({ type: 'read_text', selector: '#service-slots' }),
    ],
    check: check({ kind: 'text_lacks', step: 1, text: '09:00' }),
  },

  /**
   * **BK-03 — the anonymous booking.** Each service announces the service its
   * book control books.
   *
   * The selector asks for the control **by the name it announces**, which is
   * what a tester acting by name does — and what a screen reader reads out.
   * The words painted on the button are "Book" in both states; the *name* is
   * the attribute, and the attribute is what is gone.
   */
  'book-controls-share-accessible-name': {
    fault: 'book-controls-share-accessible-name',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/services` }),
      read({ type: 'read_text', selector: 'button[aria-label*="Consultation"]' }),
    ],
    check: check({ kind: 'element_present', step: 1 }),
  },

  /**
   * **BK-04 — the silent day.** The desk says when the day holds more bookings
   * than it takes.
   *
   * The desk of today is over its limit on purpose — three bookings against a
   * limit of two — so the notice is there to be found, and a notice that only
   * appears on a day nobody has could not be shown to disappear.
   */
  'over-the-limit-day-is-not-reported': {
    fault: 'over-the-limit-day-is-not-reported',
    steps: (origin) => [
      read({ type: 'navigate', url: `${origin}/schedule` }),
      read({ type: 'read_text', selector: '#schedule-over-limit' }),
    ],
    check: check({ kind: 'element_present', step: 1 }),
  },
}
