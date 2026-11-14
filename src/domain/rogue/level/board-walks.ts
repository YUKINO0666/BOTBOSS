import {
  BOARD_PATH,
  DONE_STATUS,
  FILTER_LIST,
  FILTER_PATH,
  SPRINT_OVER_CAPACITY,
  SPRINT_PATH,
  sprintTaskPoints,
  SPRINT_TOTAL,
  moveControl,
} from '@/domain/plans/board-pages'
import {
  BoardScenarioSchema,
  type BoardScenario,
  type BoardTask,
} from '@/domain/rogue/apps/task-board'
import type { AppPlanInput, AppPlanResult } from '@/domain/rogue/level/app-plans'
import {
  goTo,
  readOf,
  type LevelCheckDraft,
  type LevelItem,
  type LevelWalkBuilder,
  type LevelWalkResult,
} from './walk'

/**
 * The **board's walks** — one per fault family the board offers (M9-T22).
 *
 * ## What a board's fault is
 *
 * A boss is a fault, and a fault is a story ✅ — the shop forgot the postage,
 * the shop sold more than it had. The board's stories are the board's own:
 * the sprint's total left the open work out of it, the Done filter kept the
 * open tasks, every card's move control announced only *"Move"*, and the
 * board said nothing when the sprint was over its capacity.
 *
 * Each walk reads the board's own pages ✅ and asks the question the
 * catalogue named ✅ — and **the board's own numbers** ✅: the points of the
 * tasks the sprint lists, against the total the sprint prints ✅. Both sides
 * are the board's ✅, so a board that contradicts itself is a **rule** ✅ and
 * its failure is a `confirmed_failure` ✅ (D-041, D-045).
 *
 * ## What the board does not have
 *
 * **No sign-in** ✅, no basket ✅, no postage ✅ and no tax ✅ — so the board's
 * walks ask for no account ✅ and compare no money ✅. A walk that signed up to
 * a board would be a walk of a shop.
 */

/** The context a board's walk is given. */
export type BoardWalkContext = {
  /** Where the board is. */
  readonly origin: string
  /** The board's own tasks — the level's cards. */
  readonly tasks: readonly BoardTask[]
}

/**
 * The context the board's walks read.
 *
 * The board's tasks are the level's **content** ✅ — the same cards the board
 * is armed with ✅ — and the walk compares the numbers the board prints, so
 * the tasks have to be the board's own.
 */
export function boardWalkContext(
  origin: string,
  scenario: BoardScenario,
): { ok: true; context: BoardWalkContext } | { ok: false; reason: string } {
  if (scenario.tasks.length === 0) {
    return { ok: false, reason: 'the board holds no task, so there is nothing to walk' }
  }
  return { ok: true, context: { origin, tasks: scenario.tasks.map((task) => ({ ...task })) } }
}

/** The board's tasks as the shared item shape — the walk's vocabulary. */
function asItems(tasks: readonly BoardTask[]): LevelItem[] {
  return tasks.map((task) => ({
    id: task.id,
    name: task.title,
    // **The points are the number the board compares** ✅ — the same number the
    // sprint prints ✅. A board's card has no stock ✅, so the slot is zero ✅
    // and no board's walk reads it ✅.
    amount: task.points,
    stock: 0,
    state: task.status,
  }))
}

/**
 * **The short sprint** (TB-01) — the total leaves the open work out of it.
 *
 * The walk reads the **points of every task the sprint lists** ✅ and the
 * **total the sprint prints** ✅, and the check says the total must add up ✅.
 * Both sides are the board's own numbers ✅ — so a board that adds up only the
 * finished work contradicts itself ✅.
 */
function shortSprintWalk(context: BoardWalkContext): LevelWalkResult {
  const items = asItems(context.tasks)
  const steps = [goTo(`${context.origin}${BOARD_PATH}`), goTo(`${context.origin}${SPRINT_PATH}`)]

  for (const item of items) {
    steps.push(readOf(sprintTaskPoints(item.id)))
  }
  steps.push(readOf(SPRINT_TOTAL))

  const check: LevelCheckDraft = {
    kind: 'amounts_match',
    terms: items.map((item) => ({ selector: sprintTaskPoints(item.id), sign: 1 as const })),
    total: { selector: SPRINT_TOTAL },
    tolerance: 0,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The wide Done** (TB-02) — the filter keeps the open tasks.
 *
 * The walk filters the board by **Done** ✅ and reads the list the filter
 * prints ✅, and the check says the list must **not** carry the title of an
 * open task ✅. The open task is the level's own ✅ — the board's content says
 * which column it is in ✅ — so the walk does not have to guess.
 */
function wideDoneWalk(context: BoardWalkContext): LevelWalkResult {
  const open = context.tasks.find((task) => task.status !== DONE_STATUS)
  if (open === undefined) {
    return { ok: false, reason: 'the board holds no open task, so the filter has nothing to keep' }
  }

  const steps = [
    goTo(`${context.origin}${BOARD_PATH}`),
    goTo(`${context.origin}${FILTER_PATH}?status=${DONE_STATUS}`),
    readOf(FILTER_LIST),
  ]

  const check: LevelCheckDraft = {
    kind: 'text_lacks',
    read: { selector: FILTER_LIST },
    text: open.title,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The anonymous mover** (TB-03) — every card's control says only "Move".
 *
 * The walk asks for **one** card's control **by the name it announces** ✅ —
 * *"Move &lt;the task's title&gt;"* ✅ — and the check says the control has to be
 * there ✅. A board that announces only *"Move"* ✅ has no control by that
 * name ✅, so the check fails ✅.
 */
function anonymousMoverWalk(context: BoardWalkContext): LevelWalkResult {
  const task = context.tasks[0]
  if (task === undefined) {
    return { ok: false, reason: 'the board holds no task, so there is no control to name' }
  }

  const steps = [goTo(`${context.origin}${BOARD_PATH}`), readOf(moveControl(task.title))]

  const check: LevelCheckDraft = {
    kind: 'element_present',
    read: { selector: moveControl(task.title) },
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The silent capacity** (TB-04) — the board says nothing when the sprint is
 * over its capacity.
 *
 * The walk reads the **notice** ✅ — the board's own words ✅ — and the check
 * says the notice has to be there ✅. A board that is over its capacity and
 * prints no notice is the fault the catalogue names ✅.
 */
function silentCapacityWalk(context: BoardWalkContext): LevelWalkResult {
  const steps = [goTo(`${context.origin}${BOARD_PATH}`), goTo(`${context.origin}${SPRINT_PATH}`)]
  steps.push(readOf(SPRINT_OVER_CAPACITY))

  const check: LevelCheckDraft = {
    kind: 'element_present',
    read: { selector: SPRINT_OVER_CAPACITY },
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * The **board's walks**, by the family they judge.
 *
 * Keyed by the family's own id ✅ — the demo registry's id for the same fault
 * ✅ — because the family is what the level's boss names ✅.
 */
export function boardWalkTable(): Readonly<Record<string, LevelWalkBuilder<BoardWalkContext>>> {
  return {
    'sprint-total-counts-finished-work': shortSprintWalk,
    'done-filter-shows-open-tasks': wideDoneWalk,
    'move-controls-share-accessible-name': anonymousMoverWalk,
    'sprint-over-capacity-is-not-reported': silentCapacityWalk,
  }
}

/**
 * Everything wrong with the board's **task titles**, in words.
 *
 * A title that carries a quote or a backslash would break the selector that
 * names a control by the name it announces ✅, and two titles that are alike
 * — one inside the other ✅ — would name two controls with one selector ✅.
 * So a level whose own titles cannot be named is refused, in words ✅.
 */
export function boardTitleProblems(titles: readonly string[]): string[] {
  const problems: string[] = []

  for (const title of titles) {
    if (title.includes('"') || title.includes('\\')) {
      problems.push(
        `the task "${title}" carries a quote or a backslash, which would break the selector that names it`,
      )
    }
    if (/[\u0000-\u001f]/.test(title)) {
      problems.push(
        `the task "${title}" carries a control character, which would break the selector that names it`,
      )
    }
  }

  for (let first = 0; first < titles.length; first += 1) {
    for (let second = first + 1; second < titles.length; second += 1) {
      const a = titles[first] ?? ''
      const b = titles[second] ?? ''
      const lowerA = a.toLowerCase()
      const lowerB = b.toLowerCase()
      if (lowerA === lowerB) {
        problems.push(`two tasks are called "${a}", so a control that names one of them would name both`)
      } else if (lowerA.includes(lowerB) || lowerB.includes(lowerA)) {
        problems.push(
          `the tasks "${a}" and "${b}" are alike — one name is inside the other, so a control that names one of them would name both`,
        )
      }
    }
  }

  return problems
}

/**
 * The **board's own plan** — how a level of the board becomes a plan.
 *
 * The board's own refusals ✅: the scenario it is not armed with ✅, the cards
 * that are not the level's own ✅, and the titles that cannot be named ✅.
 */
export function boardPlanBuilder(input: AppPlanInput): AppPlanResult {
  const scenario = BoardScenarioSchema.safeParse(input.scenario)
  if (!scenario.success) {
    const issues = scenario.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the board is not armed with a scenario it can serve: ${issues}` }
  }

  const levelIds = new Set(scenario.data.tasks.map((task) => task.id))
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
      reason: "the board is armed with cards that are not the level's own",
    }
  }

  const titles = scenario.data.tasks.map((task) => task.title)
  const titleProblems = boardTitleProblems(titles)
  if (titleProblems.length > 0) {
    return { ok: false, reason: titleProblems.join('; ') }
  }

  // **The walks may be handed in** ✅ — the same parameter the shop's builder
  // takes ✅ — so that the refusals here can be proved to fail ✅ (rule 9): a
  // test hands in a table with no walk for this family ✅, or one whose walk
  // reads something else ✅, and watches the plan be refused ✅.
  const table = (input.table ?? boardWalkTable()) as Readonly<
    Record<string, LevelWalkBuilder<BoardWalkContext>>
  >
  const build = table[input.family]
  if (build === undefined) {
    return { ok: false, reason: `there is no walk for the fault family "${input.family}"` }
  }

  const context = boardWalkContext(input.origin, scenario.data)
  if (!context.ok) {
    return { ok: false, reason: context.reason }
  }

  const walked = build(context.context)
  if (!walked.ok) {
    return { ok: false, reason: walked.reason }
  }

  return { ok: true, steps: walked.walk.steps, check: walked.walk.check }
}
