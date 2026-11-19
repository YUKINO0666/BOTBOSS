import type { ExecutorCode } from './executor'

/**
 * The refusal codes (E5-T1).
 *
 * > **Every refusal carries a code** — and the code is the **fact**, while
 * > the *kind* is the report's own word for it.
 *
 * ## Why this list exists, and why it lives here
 *
 * **The executor already had a vocabulary** (six codes) and the **runner had
 * two more** of its own — and both were **thrown away**: the step's row kept
 * the human-readable *reason* and dropped the *code*. So a report could say
 * *"a check was skipped"* and could not say **which** kind of skip it was:
 * a command nobody approved reads exactly like a command the extension
 * refused on purpose.
 *
 * **The code is what makes the difference countable.** G5's promise is that
 * *"commands that were not approved"* stays visible — and a list that cannot
 * count them is a list that cannot answer *"how much of this did nobody
 * check?"*.
 *
 * ## One list, and the executor's is a subset of it
 *
 * **There is one list of names here** — `REFUSAL_CODES` — and the executor's
 * own six are **inside it**. A test holds the two together: a code the
 * executor can produce that is not on this list is a code the report cannot
 * read, and that is a finding, not a pass.
 *
 * ## The row keeps the code; the report decides the kind
 *
 * **The row holds the fact** — the executor's own code, unchanged, so a
 * reader with the database open sees the same word the executor said. **The
 * report turns it into a kind** — the word the report's tables print — and
 * that mapping is a table in one place, never a chain of `if`s.
 */

/**
 * Every code a refusal can carry.
 *
 * **A closed list** — and a refusal whose code is not on it is described as
 * unknown rather than guessed at (the same rule the report follows for a
 * status it does not know).
 */
export const REFUSAL_CODES = [
  /**
   * **The approval did not hold** — the executor's own code.
   *
   * The approval was given for a different command, or the plan changed
   * under it, and the executor refused before anything was spawned.
   */
  'NOT_APPROVED',
  /**
   * **The approval does not cover what this command may do** (P0).
   *
   * The person approved a lower ceiling than the plan's strongest risk, so
   * this command was above what they said yes to.
   */
  'RISK_NOT_COVERED',
  /**
   * **Nobody approved this command at all.**
   *
   * The runner's own code — and the one the extension's own consent boundary
   * turns on: a command with no approval is never run, and a report that
   * called it *"skipped"* would have made a refused command look like a
   * deliberate choice.
   */
  'NO_APPROVAL',
  /**
   * **The policy refuses this command** (P0).
   *
   * Not declared, a shape the extension does not know, destructive, or
   * outside the workspace — the policy's own answer, carried across
   * unchanged.
   */
  'POLICY_REFUSED',
  /**
   * **The project's script changed after it was approved** (E3-T8).
   *
   * The approval was bound to the script's **text**, and the text moved.
   */
  'SCRIPT_CHANGED',
  /**
   * **The project's script could not be read** (E3-T8).
   *
   * Nothing was confirmed, so nothing was run.
   */
  'SCRIPT_UNREADABLE',
  /**
   * **The git subcommand is not one the extension may run.**
   *
   * The extension runs only the git commands that read.
   */
  'GIT_NOT_READ_ONLY',
  /**
   * **The command this check belongs to did not run.**
   *
   * The runner's own code — an artefact check whose command was declined or
   * never reached.
   */
  'OWNER_NOT_RUN',
] as const

/** Every code a refusal can carry. */
export type RefusalCode = (typeof REFUSAL_CODES)[number]

/**
 * The codes **the executor** produces.
 *
 * **A subset of the list above** — the executor never says `NO_APPROVAL`
 * (that is the runner's own) and never says `OWNER_NOT_RUN` (that is the
 * runner's too). The **test** holds the two together, so a code the executor
 * can produce that the report cannot read is a finding.
 */
export const EXECUTOR_REFUSAL_CODES: readonly RefusalCode[] = [
  'NOT_APPROVED',
  'RISK_NOT_COVERED',
  'POLICY_REFUSED',
  'SCRIPT_CHANGED',
  'SCRIPT_UNREADABLE',
  'GIT_NOT_READ_ONLY',
]

/**
 * Is this one of the executor's own codes?
 *
 * **Used by the test that holds the two lists together** — and by nothing
 * else, because the runner and the report both work with the whole
 * vocabulary.
 */
export function isExecutorRefusalCode(code: string): code is ExecutorCode {
  return (EXECUTOR_REFUSAL_CODES as readonly string[]).includes(code)
}
