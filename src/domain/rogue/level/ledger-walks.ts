import {
  LEDGER_OUTPUT,
  LEDGER_TOTAL,
  TERMINAL_COMMAND,
  TERMINAL_PATH,
  TERMINAL_RUN,
  ledgerAmount,
} from '@/domain/plans/ledger-pages'
import {
  LedgerScenarioSchema,
  type LedgerScenario,
  type LedgerTransaction,
} from '@/domain/rogue/apps/ledger'
import type { PlanStep } from '@/domain/plans/plan'
import type { AppPlanInput, AppPlanResult } from '@/domain/rogue/level/app-plans'
import {
  goTo,
  press,
  readOf,
  type LevelCheckDraft,
  type LevelWalkBuilder,
  type LevelWalkResult,
} from './walk'

/**
 * The **program's walks** — one per fault family the program offers (M9-T25).
 *
 * ## What a program's fault is
 *
 * A boss is a fault, and a fault is a story ✅ — the shop forgot the postage,
 * the board's total left the open work out of it. The program's stories are
 * the program's own: the statement's total left the last line out, the program
 * said nothing about a command it did not know, the program said nothing about
 * a statement with nothing in it, and the program did not warn about a balance
 * below its minimum.
 *
 * ## The terminal is a **form**, not a shell
 *
 * The tester **types** a command ✅ and presses **Run** ✅ — the actions that
 * already existed ✅ — so the **permitted action set is not widened** ✅ (spec
 * §9 rule 4) ✅. There is no "run a command" action here ✅, and none will be
 * added ✅: a program that could be given a shell command would be a different
 * and much larger boundary ✅.
 *
 * **And this is the first walk that may change the target's state** ✅ — the
 * click on **Run** ✅ — so it is a **write** ✅ and it carries **why** ✅ (D-035,
 * D-051) ✅. What the program does with the command is **its own business** ✅:
 * the program **prints** ✅, and it does not change what it holds ✅.
 *
 * ## The words a finding is read through
 *
 * *"Unknown command"*, *"No entries"* and *"below the minimum"* are the
 * **program's own words** ✅ — a level cannot write them ✅ (M9-T4) ✅ — and
 * every check that asks whether the program **said** something reads the
 * **output block** ✅ rather than the one element that may be missing ✅. The
 * output block is **always on the page** ✅, so *"the program said nothing"* is
 * an answer a check can judge ✅ — an empty block ✅ — and not a missing page
 * ✅.
 */

/** The context a program's walk is given. */
export type LedgerWalkContext = {
  /** Where the program is. */
  readonly origin: string
  /** The program's own transactions — the level's own. */
  readonly transactions: readonly LedgerTransaction[]
  /** The program's own rules — the minimum balance it warns about. */
  readonly minBalance: number
}

/**
 * The context the program's walks read.
 *
 * The program's transactions are the level's **content** ✅ — the same
 * transactions the program is armed with ✅ — and the walk compares the numbers
 * the program prints, so they have to be the program's own ✅.
 */
export function ledgerWalkContext(
  origin: string,
  scenario: LedgerScenario,
): { ok: true; context: LedgerWalkContext } | { ok: false; reason: string } {
  if (scenario.transactions.length === 0) {
    return { ok: false, reason: 'the program holds no transaction, so there is nothing to walk' }
  }
  return {
    ok: true,
    context: {
      origin,
      transactions: scenario.transactions.map((transaction) => ({ ...transaction })),
      minBalance: scenario.rules.minBalance,
    },
  }
}

/**
 * The amount a transaction moved, **signed** — a credit adds, a debit takes
 * away.
 *
 * The **kind** carries the sign ✅ and the program prints the two together ✅,
 * so a number can never mean two things at once ✅ — and the walk's arithmetic
 * is the program's own ✅.
 */
function signedAmount(transaction: LedgerTransaction): number {
  return transaction.kind === 'credit' ? transaction.amount : -transaction.amount
}

/**
 * **The partial sum** (LG-01) — the total leaves the last line out.
 *
 * The walk runs the program's statement ✅, reads the **amount of every line
 * it printed** ✅ and the **total it printed** ✅, and the check says the total
 * must add up ✅. Both sides are the program's own numbers ✅ — so a program
 * that adds up every line but the last one contradicts itself ✅.
 */
function partialSumWalk(context: LedgerWalkContext): LevelWalkResult {
  if (context.transactions.length === 0) {
    return { ok: false, reason: 'the program holds no transaction, so there is no total to judge' }
  }

  const steps = [
    goTo(`${context.origin}${TERMINAL_PATH}`),
    ...typeAndRun('so it prints the entries above its total', 'statement'),
  ]
  for (const transaction of context.transactions) {
    steps.push(readOf(ledgerAmount(transaction.id)))
  }
  steps.push(readOf(LEDGER_TOTAL))

  const check: LevelCheckDraft = {
    kind: 'amounts_match',
    terms: context.transactions.map((transaction) => ({
      selector: ledgerAmount(transaction.id),
      sign: 1 as const,
    })),
    total: { selector: LEDGER_TOTAL },
    tolerance: 0.01,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The silent prompt** (LG-02) — the program says nothing about a command it
 * does not know.
 *
 * The walk asks the program **something it has never heard of** ✅ and reads
 * the **output block** ✅, and the check says the output must **say so** ✅.
 *
 * **And the output block is always there** ✅ — so "the program said nothing"
 * is an empty answer the check can judge ✅, and not a missing page ✅.
 */
function silentPromptWalk(context: LedgerWalkContext): LevelWalkResult {
  const steps = [
    goTo(`${context.origin}${TERMINAL_PATH}`),
    ...typeAndRun('something it has never heard of, so it says so', 'wat'),
    readOf(LEDGER_OUTPUT),
  ]

  const check: LevelCheckDraft = {
    kind: 'text_contains',
    read: { selector: LEDGER_OUTPUT },
    text: 'Unknown command',
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The silent filter** (LG-03) — the program says nothing about a statement
 * with nothing in it.
 *
 * The walk runs the program on **one kind of movement** ✅ and reads the
 * **output block** ✅, and the check says the output must say there is
 * nothing ✅.
 *
 * **And the level really must have no entries of that kind** ✅ — the program
 * prints the entries when there are some ✅, so a walk that looked for the
 * empty answer on a full statement would fail for a reason that is not the
 * fault ✅. So the walk counts the level's own transactions of that kind ✅ and
 * refuses a level that has some ✅.
 */
function silentFilterWalk(context: LedgerWalkContext): LevelWalkResult {
  const credits = context.transactions.filter((transaction) => transaction.kind === 'credit')
  if (credits.length > 0) {
    return {
      ok: false,
      reason:
        'the level holds credits, so the program would print entries and there would be no empty statement to judge',
    }
  }

  const steps = [
    goTo(`${context.origin}${TERMINAL_PATH}`),
    ...typeAndRun('one kind of movement, so it says when there is none', 'statement credit'),
    readOf(LEDGER_OUTPUT),
  ]

  const check: LevelCheckDraft = {
    kind: 'text_contains',
    read: { selector: LEDGER_OUTPUT },
    text: 'No entries',
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The quiet account** (LG-04) — the program does not warn about a balance
 * below its minimum.
 *
 * The walk runs the program on its **balance** ✅ and reads the **output
 * block** ✅, and the check says the output must **warn** ✅.
 *
 * **And the balance really must be below the minimum** ✅ — the program warns
 * only when it is ✅, so a walk that looked for the warning on a healthy
 * balance would fail for a reason that is not the fault ✅. So the walk sums
 * the level's own transactions ✅ and refuses a level whose balance is fine ✅.
 */
function quietAccountWalk(context: LedgerWalkContext): LevelWalkResult {
  const balance = context.transactions.reduce((sum, transaction) => sum + signedAmount(transaction), 0)
  if (balance >= context.minBalance) {
    return {
      ok: false,
      reason:
        'the balance is not below the minimum, so there is no warning to look for — the program would not print one',
    }
  }

  const steps = [
    goTo(`${context.origin}${TERMINAL_PATH}`),
    ...typeAndRun('what it holds, so it warns when that is low', 'balance'),
    readOf(LEDGER_OUTPUT),
  ]

  const check: LevelCheckDraft = {
    kind: 'text_contains',
    read: { selector: LEDGER_OUTPUT },
    text: 'below the minimum',
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * Type a command into the prompt and press **Run**.
 *
 * The **fill** changes the page, not the target ✅ — what lands on the server
 * is the click's doing ✅. The **click** is the one step that may change the
 * target's state ✅, so it is a **write** ✅ and it says **why** ✅ — and the
 * reason says what the step is **for** ✅ and never repeats the text that was
 * typed ✅ (D-036 — the typed text is a length and a digest in the evidence
 * ✅, so a reason that repeated it would write it down ✅).
 */
function typeAndRun(why: string, command: string): PlanStep[] {
  return [
    {
      action: { type: 'fill', selector: TERMINAL_COMMAND, text: command },
      risk: 'read',
    },
    press(TERMINAL_RUN, `run the program ${why}`),
  ]
}

/**
 * The **program's walks**, by the family they judge.
 *
 * Keyed by the family's own id ✅ — the demo registry's id for the same fault
 * ✅ — because the family is what the level's boss names ✅.
 */
export function ledgerWalkTable(): Readonly<Record<string, LevelWalkBuilder<LedgerWalkContext>>> {
  return {
    'statement-total-misses-the-last-line': partialSumWalk,
    'unknown-command-is-not-reported': silentPromptWalk,
    'empty-statement-is-not-reported': silentFilterWalk,
    'negative-balance-is-not-warned': quietAccountWalk,
  }
}

/**
 * Everything wrong with the program's **transactions**, in words.
 *
 * **One thing, and it is the only one there is.** A transaction's id is a
 * **closed shape** ✅ — lowercase letters, digits and dashes ✅ — so it can
 * carry no quote, no backslash and no control character ✅, and a check that
 * looked for those would be a check that **could never fail** ✅. What the id
 * can do is be **the same twice** ✅, and two transactions with one id are two
 * lines with one id — so a selector that names one of them would name two ✅.
 */
export function ledgerTransactionProblems(transactions: readonly LedgerTransaction[]): string[] {
  const problems: string[] = []
  const ids = new Set<string>()

  for (const transaction of transactions) {
    if (ids.has(transaction.id)) {
      problems.push(
        `two transactions carry the id "${transaction.id}", so a line that names it would name two`,
      )
    }
    ids.add(transaction.id)
  }

  return problems
}

/**
 * The **program's own plan** — how a level of the program becomes a plan.
 *
 * The program's own refusals ✅: the scenario it is not armed with ✅, the
 * transactions that are not the level's own ✅, and the transactions that
 * cannot be told apart ✅.
 */
export function ledgerPlanBuilder(input: AppPlanInput): AppPlanResult {
  const scenario = LedgerScenarioSchema.safeParse(input.scenario)
  if (!scenario.success) {
    const issues = scenario.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return {
      ok: false,
      reason: `the program is not armed with a scenario it can serve: ${issues}`,
    }
  }

  const levelIds = new Set(scenario.data.transactions.map((transaction) => transaction.id))
  const contentIds = new Set(
    input.content
      .map((item: unknown) =>
        typeof item === 'object' && item !== null ? (item as { id?: unknown }).id : undefined,
      )
      .filter((id: unknown): id is string => typeof id === 'string'),
  )
  if (levelIds.size !== contentIds.size || [...levelIds].some((id) => !contentIds.has(id))) {
    return {
      ok: false,
      reason: "the program is armed with transactions that are not the level's own",
    }
  }

  const idProblems = ledgerTransactionProblems(scenario.data.transactions)
  if (idProblems.length > 0) {
    return { ok: false, reason: idProblems.join('; ') }
  }

  // **The walks may be handed in** ✅ — the same parameter the other apps'
  // builders take ✅ — so that the refusals here can be proved to fail ✅
  // (rule 9).
  const table = (input.table ?? ledgerWalkTable()) as Readonly<
    Record<string, LevelWalkBuilder<LedgerWalkContext>>
  >
  const build = table[input.family]
  if (build === undefined) {
    return { ok: false, reason: `there is no walk for the fault family "${input.family}"` }
  }

  const context = ledgerWalkContext(input.origin, scenario.data)
  if (!context.ok) {
    return { ok: false, reason: context.reason }
  }

  const walked = build(context.context)
  if (!walked.ok) {
    return { ok: false, reason: walked.reason }
  }

  return { ok: true, steps: walked.walk.steps, check: walked.walk.check }
}
