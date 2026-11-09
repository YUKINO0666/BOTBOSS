import { z } from 'zod'

/**
 * The **condition language** — the predicate an item's benefit is gated on
 * (M9-T13, D-073 §2).
 *
 * ## What a condition is
 *
 * An item is **a rule the run obeys**, not a number the run is given
 * (D-073 §1). So the benefit is described by a **predicate over facts the run
 * already has**: how far the run has come, how much of its budget is left,
 * whether it has found anything yet, whether something has already gone
 * wrong. Nothing here reads a page, touches the network, or knows what a
 * target is — the language is **pure**, and the facts are handed to it.
 *
 * ## Why the language is small
 *
 * Eight forms, and every one of them is a fact the run already holds. A
 * condition that could ask about something else — the target's behaviour, the
 * plan's own text, a model's opinion — could not be judged at the moment the
 * arena has to judge it, and an item that cannot be judged is an item that
 * lies.
 *
 * ## Why some conditions are refused
 *
 * A condition that **always** holds says nothing ("the run has used at least
 * zero actions"), and a condition that can **never** hold is an item that can
 * never fire. Both are refused, so the catalogue cannot hold an item whose
 * benefit is a lie.
 *
 * Two more are refused for the same reason:
 *
 * - **Two conditions of the same kind** — `actionsUsed >= 12` and
 *   `actionsUsed < 5` cannot both hold, and a list that says both is a list
 *   nobody can read.
 * - **`firstNActions` beside `actionsUsed`** — the first is the named form of
 *   the second ("the run is still in its opening"), so a list holding both
 *   says one fact twice, in two spellings that could disagree.
 *
 * The refusal is a **judgement**, not a schema: a schema can say what a
 * condition *is*, and only code can say whether two of them can both be
 * true. The catalogue's schema calls the judgement, so an item that cannot
 * be read cannot be built.
 */

/** The difficulties a level may carry, from the easiest to the hardest. */
export const LEVEL_DIFFICULTIES = ['easy', 'medium', 'hard'] as const

/** A level's own difficulty. */
export type LevelDifficulty = (typeof LEVEL_DIFFICULTIES)[number]

/** Where a difficulty sits on the scale. */
const DIFFICULTY_RANK: Readonly<Record<LevelDifficulty, number>> = {
  easy: 0,
  medium: 1,
  hard: 2,
}

/** The comparisons a numeric condition may make. */
export const COMPARISON_OPS = ['<', '<=', '>', '>=', '==='] as const

/** One comparison between a fact and a number. */
export type ComparisonOp = (typeof COMPARISON_OPS)[number]

/**
 * The facts a run already has.
 *
 * These are **counts and flags**, never the target's words and never the
 * plan's: an item's condition is judged from what the run *did*, and a fact
 * that carried a sentence would be a fact that could carry a claim.
 */
export const RunFactsSchema = z.object({
  /** How many actions the run has spent. */
  actionsUsed: z.number().int().nonnegative(),
  /** How many actions the run may still spend. */
  budgetLeft: z.number().int().nonnegative(),
  /** How many findings the run has filed. */
  findings: z.number().int().nonnegative(),
  /** How many of the plan's checks have passed. */
  checksPassed: z.number().int().nonnegative(),
  /** The level's own difficulty. */
  levelDifficulty: z.enum(LEVEL_DIFFICULTIES),
  /** Whether an action has already failed. */
  hasFailedAction: z.boolean(),
  /** Whether the run is blocked against the policy. */
  isBlocked: z.boolean(),
}).strict()

/** The facts a run already has. */
export type RunFacts = z.infer<typeof RunFactsSchema>

/** A comparison against one of the run's counts. */
const comparison = (kind: 'actionsUsed' | 'budgetLeft' | 'findings' | 'checksPassed') =>
  z
    .object({
      kind: z.literal(kind),
      op: z.enum(COMPARISON_OPS),
      n: z.number().int().nonnegative(),
    })
    .strict()

/**
 * One condition.
 *
 * Every object is `.strict()`, so a condition cannot carry a field its kind
 * does not have: a condition is one fact, compared one way, and nothing else.
 */
export const ConditionSchema = z.discriminatedUnion('kind', [
  comparison('actionsUsed'),
  comparison('budgetLeft'),
  comparison('findings'),
  comparison('checksPassed'),
  z.object({ kind: z.literal('firstNActions'), n: z.number().int().nonnegative() }).strict(),
  z.object({ kind: z.literal('afterAFailedAction') }).strict(),
  z.object({ kind: z.literal('runBlocked') }).strict(),
  z.object({ kind: z.literal('levelDifficulty'), atLeast: z.enum(LEVEL_DIFFICULTIES) }).strict(),
])

/** One condition. */
export type Condition = z.infer<typeof ConditionSchema>

/** The kinds of condition the language has. */
export const CONDITION_KINDS = [
  'actionsUsed',
  'budgetLeft',
  'findings',
  'checksPassed',
  'firstNActions',
  'afterAFailedAction',
  'runBlocked',
  'levelDifficulty',
] as const

/** The kinds of condition the language has. */
export type ConditionKind = (typeof CONDITION_KINDS)[number]

/**
 * Whether a condition says nothing (`always`) or cannot be met (`never`).
 *
 * Both are refused, and the difference is kept because they are different
 * faults: one is a condition that was never a condition, the other is an
 * item whose benefit can never arrive.
 */
export type Triviality = 'always' | 'never'

/**
 * Is this condition trivial?
 *
 * The counts are never negative, so `actionsUsed >= 0` is true of every run
 * and `actionsUsed < 0` is true of none. The same holds for the opening
 * (`firstNActions(0)`) and for the difficulty (`atLeast: 'easy'` is the
 * bottom of the scale, so every level is at least easy).
 */
export function trivialityOf(condition: Condition): Triviality | undefined {
  switch (condition.kind) {
    case 'actionsUsed':
    case 'budgetLeft':
    case 'findings':
    case 'checksPassed':
      if (condition.op === '<' && condition.n === 0) return 'never'
      if (condition.op === '>=' && condition.n === 0) return 'always'
      return undefined
    case 'firstNActions':
      return condition.n === 0 ? 'never' : undefined
    case 'levelDifficulty':
      return condition.atLeast === 'easy' ? 'always' : undefined
    case 'afterAFailedAction':
    case 'runBlocked':
      return undefined
  }
}

/** Why a list of conditions cannot be read. */
export type ConditionListProblem =
  /** A condition list with nothing in it is not a condition. */
  | { kind: 'empty' }
  /** Two conditions of the same kind cannot both be true. */
  | { kind: 'duplicateKind'; conditionKind: ConditionKind }
  /** The opening and the count are one fact in two spellings. */
  | { kind: 'twoSpellings' }
  /** The condition says nothing, or cannot be met. */
  | { kind: 'trivial'; conditionKind: ConditionKind; triviality: Triviality }

/**
 * Judge a list of conditions.
 *
 * `undefined` when the list can be read — every condition in it can be true
 * at the same time, and none of them is trivial.
 */
export function judgeConditionList(
  conditions: readonly Condition[],
): ConditionListProblem | undefined {
  if (conditions.length === 0) return { kind: 'empty' }

  const seen = new Set<ConditionKind>()
  for (const condition of conditions) {
    if (seen.has(condition.kind)) {
      return { kind: 'duplicateKind', conditionKind: condition.kind }
    }
    seen.add(condition.kind)
  }

  const namesTheOpening = conditions.some((condition) => condition.kind === 'firstNActions')
  const countsTheActions = conditions.some((condition) => condition.kind === 'actionsUsed')
  if (namesTheOpening && countsTheActions) return { kind: 'twoSpellings' }

  for (const condition of conditions) {
    const triviality = trivialityOf(condition)
    if (triviality !== undefined) {
      return { kind: 'trivial', conditionKind: condition.kind, triviality }
    }
  }

  return undefined
}

/** Compare one count with one number. */
function compare(value: number, op: ComparisonOp, n: number): boolean {
  switch (op) {
    case '<':
      return value < n
    case '<=':
      return value <= n
    case '>':
      return value > n
    case '>=':
      return value >= n
    case '===':
      return value === n
  }
}

/** The count a numeric condition compares. */
function countOf(condition: Condition, facts: RunFacts): number {
  switch (condition.kind) {
    case 'actionsUsed':
      return facts.actionsUsed
    case 'budgetLeft':
      return facts.budgetLeft
    case 'findings':
      return facts.findings
    case 'checksPassed':
      return facts.checksPassed
    case 'firstNActions':
      return facts.actionsUsed
    case 'levelDifficulty':
      return DIFFICULTY_RANK[facts.levelDifficulty]
    case 'afterAFailedAction':
      return facts.hasFailedAction ? 1 : 0
    case 'runBlocked':
      return facts.isBlocked ? 1 : 0
  }
}

/**
 * Does this condition hold?
 *
 * The language's own shapes: a count compared with a number, the opening
 * (the run has used fewer than `n` actions), the two flags, and the
 * difficulty's scale.
 */
export function conditionHolds(condition: Condition, facts: RunFacts): boolean {
  switch (condition.kind) {
    case 'actionsUsed':
    case 'budgetLeft':
    case 'findings':
    case 'checksPassed':
      return compare(countOf(condition, facts), condition.op, condition.n)
    case 'firstNActions':
      return facts.actionsUsed < condition.n
    case 'levelDifficulty':
      return DIFFICULTY_RANK[facts.levelDifficulty] >= DIFFICULTY_RANK[condition.atLeast]
    case 'afterAFailedAction':
      return facts.hasFailedAction
    case 'runBlocked':
      return facts.isBlocked
  }
}

/** How a list of conditions came out. */
export type ConditionOutcome =
  /** Every condition holds. */
  | { holds: true }
  /** This one does not. */
  | { holds: false; conditionKind: ConditionKind }

/**
 * Judge a list of conditions against the run's facts.
 *
 * The list is read **in order**, and the first condition that does not hold
 * is the one reported — so the reason a run gives is the same reason every
 * time, not the last one to be checked.
 */
export function evaluateConditions(
  conditions: readonly Condition[],
  facts: RunFacts,
): ConditionOutcome {
  for (const condition of conditions) {
    if (!conditionHolds(condition, facts)) {
      return { holds: false, conditionKind: condition.kind }
    }
  }
  return { holds: true }
}
