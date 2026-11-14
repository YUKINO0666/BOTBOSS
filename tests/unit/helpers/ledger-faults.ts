import type { PlanStep } from '@/domain/plans/plan'
import { LEDGER_ID } from '@/domain/rogue/apps/ledger'
import { FAULT_FAMILIES, type FaultFamily } from '@/domain/rogue/fault-grammar'
import { PlanCheckSchema, type PlanCheck } from '@/domain/verification/checks'

/**
 * The **ledger's** fault families and the **check** that sees each one.
 *
 * ## What this file is
 *
 * The ledger is the demo's **fifth** app (M9-T20), and it is the first that is **not a
 * website**: it is a **program** with a command line, reached through a terminal. So it has its
 * own faults and its own journeys, and this file says, for each family of the ledger, **which
 * check would see it** and **which steps answer that check**.
 *
 * ## The steps are the actions that already exist
 *
 * The tester types a command into the program's prompt and presses **Run**, and reads what the
 * program printed. That is a `fill` and a `click` — the same two actions the shop's search box is
 * typed into — and a `read_text` to read the output. The **permitted action set is not widened**
 * (spec §9 rule 4): there is no "run a command" action, and none was added.
 *
 * The `click` on **Run** is a **write** step, and it says why: a `click` is the only action that
 * may change the target's state by itself, and the plan has to justify it (`src/domain/plans/plan.ts`).
 *
 * ## Why the check, and not a bespoke probe
 *
 * A probe that "sees the symptom" proves the program is broken. A **check** that fails proves the
 * program is broken **in the way the arena reports it** — the same verdict the verifier hands a
 * run, over the same outcomes the runner records. The milestone asks for the second, and the
 * second is the one a player meets.
 *
 * So the cases here are written as *checks*, and the test runs them through the **real** verifier,
 * over the **real** executor's outcomes, against the **real** store's pages.
 */

/** The families of the **ledger** — the other apps' are other apps'. */
export const LEDGER_FAMILIES: readonly FaultFamily[] = FAULT_FAMILIES.filter(
  (family) => family.app === LEDGER_ID,
)

/** One family's check, and the steps that answer it. */
export type LedgerFaultCase = {
  /** The fault this case sees — armed through the ledger's own scenario. */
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
 * A step that may change the target's state.
 *
 * Only a `click` can, so only a `click` is written this way — and it carries **why**, because the
 * justification is what a person reads before approving the plan.
 */
function write(action: PlanStep['action'], why: string): PlanStep {
  return { action, risk: 'write', why }
}

/**
 * A check, as a plan would really carry it.
 *
 * The **schema** builds it, because the schema is where a plan's defaults live: `amounts_match`'s
 * terms take a sign, and a sign the schema does not fill in is a sign the plan never had. A check
 * written by hand would be a check the arena would never see, and one that fails for a reason that
 * has nothing to do with the program.
 */
function check(input: unknown): PlanCheck {
  return PlanCheckSchema.parse(input)
}

/**
 * The steps that open the terminal and run one command.
 *
 * The program is reached the way a tester reaches it: the prompt is typed into and **Run** is
 * pressed. The click is the one step that may change the target's state, so it is the one step
 * that says why.
 */
function runCommand(origin: string, command: string): PlanStep[] {
  return [
    read({ type: 'navigate', url: `${origin}/terminal` }),
    read({ type: 'fill', selector: '#terminal-command', text: command }),
    write({ type: 'click', selector: '#terminal-run' }, `run the "${command}" command`),
  ]
}

/**
 * The ledger's cases, keyed by the family's id.
 *
 * Each check is the family's own **judge** — the kind the catalogue names for it — so a family
 * whose judge and whose check could be told apart would be two answers to one question, and the
 * test says so.
 */
export const LEDGER_FAULT_CASES: Readonly<Record<string, LedgerFaultCase>> = {
  /**
   * **LG-01 — the partial sum.** The total of a statement must equal the sum of the entries
   * printed above it.
   *
   * This is the program's **rule**: both sides of the comparison are the program's **own** numbers,
   * so a failure means the program contradicts *itself* and the verdict is a confirmed failure
   * (D-041).
   *
   * The ledger of today holds **three** withdrawals — rent 4,500, groceries 1,250 and a phone bill
   * 300 — so the total has three lines above it and one line to leave out.
   */
  'statement-total-misses-the-last-line': {
    fault: 'statement-total-misses-the-last-line',
    steps: (origin) => [
      ...runCommand(origin, 'statement'),
      read({ type: 'read_text', selector: '#ledger-amount-rent' }),
      read({ type: 'read_text', selector: '#ledger-amount-groceries' }),
      read({ type: 'read_text', selector: '#ledger-amount-phone-bill' }),
      read({ type: 'read_text', selector: '#ledger-total' }),
    ],
    check: check({
      kind: 'amounts_match',
      terms: [{ step: 3 }, { step: 4 }, { step: 5 }],
      total: 6,
      tolerance: 0.01,
    }),
  },

  /**
   * **LG-02 — the silent prompt.** The program says when it does not know a command.
   *
   * A **value**: the output is compared with a word the plan wrote down — so a failure is a
   * suspicion, and only a person can say whether the program or the plan is wrong.
   *
   * The word is read from the **whole output**, and the output block is **always there** — so
   * "the program said nothing" is an answer the check can judge, and not a missing page.
   */
  'unknown-command-is-not-reported': {
    fault: 'unknown-command-is-not-reported',
    steps: (origin) => [...runCommand(origin, 'wat'), read({ type: 'read_text', selector: '#ledger-output' })],
    check: check({ kind: 'text_contains', step: 3, text: 'Unknown command' }),
  },

  /**
   * **LG-03 — the silent filter.** The program says when a statement has nothing to show.
   *
   * A **value**, as well. The ledger of today holds **no credits** on purpose, so the statement
   * filtered to the credits has nothing to show and the line is there to be found.
   */
  'empty-statement-is-not-reported': {
    fault: 'empty-statement-is-not-reported',
    steps: (origin) => [
      ...runCommand(origin, 'statement credit'),
      read({ type: 'read_text', selector: '#ledger-output' }),
    ],
    check: check({ kind: 'text_contains', step: 3, text: 'No entries' }),
  },

  /**
   * **LG-04 — the quiet account.** The program warns when the balance is below the minimum.
   *
   * A **value**, as well. The ledger of today is **below** its minimum on purpose — three
   * withdrawals against a minimum of zero — so the warning is there to be found, and a warning that
   * only appeared on a ledger nobody had could not be shown to disappear.
   */
  'negative-balance-is-not-warned': {
    fault: 'negative-balance-is-not-warned',
    steps: (origin) => [...runCommand(origin, 'balance'), read({ type: 'read_text', selector: '#ledger-output' })],
    check: check({ kind: 'text_contains', step: 3, text: 'below the minimum' }),
  },
}
