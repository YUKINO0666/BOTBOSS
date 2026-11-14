import { z } from 'zod'

import type {
  ArchetypeReach,
  ContentDrawRequest,
  ContentDrawResult,
} from '@/domain/rogue/app-kind'
import { seedPickMany, seedRange } from '@/domain/rogue/seed'

/**
 * The **task board** — the **second** app kind (M9-T18, D-094).
 *
 * ## Why there is a second kind
 *
 * The PM's answer — *"แต่ละด่านไม่จำเป็นต้องเป็นเว็ปร้านค้า จะเป็นเว็บ หรือ โปรแกรมอะไรก็ได้
 * เหมือนจำลองการที่ tester ต้องเข้าไปตรวจสอบ project ต่างๆ"* — says the thing under
 * test is a **parameter** (D-085). A catalogue that could only hold one kind would
 * be a catalogue in name only, so the second kind is here to prove it: a level
 * of a task board is a level of a **different project**, with its own kinds of
 * page, its own content, its own words and its own faults — and the shop's
 * behaviour does not move.
 *
 * ## What the board brings
 *
 * - **surfaces** — the four kinds of page the board renders;
 * - **reach** — what each kind of page reaches, and the collection of tasks it
 *   reaches (`/task/<id>`);
 * - **content** — the tasks a level supplies (id, title, the Thai title, the
 *   story points, the status, the assignee);
 * - **scenario** — the shape of what a world of the board reads when it is
 *   armed (M9-T3);
 * - **copy** — the words a level may write (M9-T4);
 * - **areas** — where a fault of the board lives.
 *
 * It brings **no fault family**: those are the private face of the boss and
 * they live in `fault-grammar.ts`, keyed by the app they belong to. A shop's
 * fault is not a board's fault, and the level's own check refuses a level that
 * names a boss of another app.
 *
 * ## The board's four kinds of page
 *
 * - `board` — the board itself (`/board`): every task as a card, with the
 *   control that moves it. The move operation belongs to the board, the way the
 *   basket's operations belong to the basket — a level that has no board may
 *   not change one.
 * - `card` — one task's own page (`/task/<id>`): a **collection** of the
 *   level's own tasks.
 * - `sprint` — the sprint (`/sprint`): the tasks, their points, and the total
 *   the sprint adds up to.
 * - `filter` — the filtered board (`/board/filter`): the board narrowed to one
 *   status.
 *
 * ## The board's numbers
 *
 * The board has **one** number the level changes: the sprint's **capacity**, in
 * story points. Everything else the board shows is the level's own tasks. The
 * capacity is what makes the board's total mean something — a sprint over its
 * capacity is a sprint the board has to say something about — and it is why
 * the board has a **rule** of its own (M9-T18's `amounts_match`), not only
 * values.
 */

/** The app kind's id — how a level names the project under test. */
export const BOARD_ID = 'task-board' as const

/**
 * What this app is called, in the room's two languages ✅.
 *
 * **The app's own name, and not a level's to write** ✅ — the words a level may
 * write on the app's pages are the copy slots (M9-T4), and the name of the
 * project under test is not one of them ✅ (D-110).
 */
export const BOARD_LABEL = { en: 'Task board', th: 'บอร์ดงาน' } as const

/** The kinds of page the board renders — the board's own closed list. */
export const BOARD_SURFACES = ['board', 'card', 'sprint', 'filter'] as const

export const BoardSurfaceSchema = z.enum(BOARD_SURFACES)

export type BoardSurface = z.infer<typeof BoardSurfaceSchema>

/**
 * The board's **areas** — where a fault of the board lives.
 *
 * The board is not a shop: it has no pricing, no checkout and no sign-in, and
 * a family filed under "pricing" would be a fault of a shop. So the areas are
 * the board's own, and a family is checked against the areas of the app it
 * belongs to.
 */
export const BOARD_AREAS = ['estimates', 'filters', 'a11y'] as const

export type BoardArea = (typeof BOARD_AREAS)[number]

/** The prefix the board's task pages live under. */
export const TASK_PATH_PREFIX = '/task/'

/**
 * What each kind of page reaches — the closed table a level's policy is built from.
 *
 * - `board` — the board page, and the **operation on it**: moving a task to
 *   another column. The move belongs to the board, the way the basket's
 *   operations belong to the basket: a level that has no board may not change
 *   one.
 * - `card` — a **collection** of the level's own tasks, and nothing else;
 * - `sprint` — the sprint page;
 * - `filter` — the filtered board.
 */
export const BOARD_REACH: Readonly<Record<BoardSurface, ArchetypeReach>> = {
  board: { paths: ['/board', '/board/move'] },
  card: { paths: [], collection: TASK_PATH_PREFIX },
  sprint: { paths: ['/sprint'] },
  filter: { paths: ['/board/filter'] },
}

/**
 * The status a task may be in — the board's own three columns.
 *
 * A **closed** list, because the columns are the board's own and a level
 * cannot invent a fourth one: a status the board does not have would be a
 * column nothing renders.
 */
export const BOARD_STATUSES = ['todo', 'doing', 'done'] as const

export const BoardStatusSchema = z.enum(BOARD_STATUSES)

export type BoardStatus = z.infer<typeof BoardStatusSchema>

/**
 * One task on the board.
 *
 * The shape is bounded on **every** side, because these are the numbers the
 * board will serve and the numbers a check will compare (D-072 §3): the story
 * points are a whole number, the status is one of the board's own three, and
 * the titles are short enough to be a title and not a paragraph.
 *
 * The **level's content** and the **scenario's tasks** share one shape, and
 * that is deliberate: unlike the shop, whose scenario carries the notes and
 * the prices the *shop* renders, everything the board renders about a task is
 * already in the level's content. Two shapes would be two vocabularies for
 * one thing, and a task that meant one thing to the level and another to the
 * board is a task nobody can reason about.
 */
export const BoardTaskSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(40)
      .regex(/^[a-z0-9-]+$/, 'a task id is lowercase letters, digits and dashes'),
    /** The task's title, as the board prints it. */
    title: z.string().min(1).max(80),
    /** The task's title in Thai. */
    titleTh: z.string().min(1).max(80),
    /** The story points the task is worth. */
    points: z.number().int().min(0).max(1_000),
    /** Which column the task is in. */
    status: BoardStatusSchema,
    /** Who the task is assigned to. */
    assignee: z.string().min(1).max(40),
  })
  .strict()

export type BoardTask = z.infer<typeof BoardTaskSchema>

/** The content a level of the board supplies: its tasks. */
export const BoardLevelContentSchema = z.array(BoardTaskSchema).min(1).max(12)

export type BoardLevelContent = z.infer<typeof BoardLevelContentSchema>

/**
 * The board's **rules** — the numbers the board judges its work against.
 *
 * The **capacity** is how many story points the sprint may hold. It is the
 * board's own rule: a sprint over its capacity is a sprint the board has to
 * report, and the number is a level's, so it belongs to the scenario and not
 * to the code (M9-T3).
 */
export const BoardRulesSchema = z
  .object({
    /** How many story points the sprint may hold. */
    capacity: z.number().int().min(0).max(100_000),
  })
  .strict()

export type BoardRules = z.infer<typeof BoardRulesSchema>

/**
 * The board's scenario — what a world of the board reads when it is armed.
 *
 * The `app` field is **required** here, unlike the shop's: the board is not
 * the default, so a scenario that did not name it could be armed into the
 * shop. A scenario that names another app is refused by that app's own shape.
 */
export const BoardScenarioSchema = z
  .object({
    /** Which app this scenario arms. The board always says. */
    app: z.literal(BOARD_ID),
    /** The tasks this board carries. */
    tasks: z.array(BoardTaskSchema).min(1).max(12),
    /** The numbers the board judges its work against. */
    rules: BoardRulesSchema,
    /** The faults this board has switched on. */
    armedFaults: z
      .array(z.string().min(1).max(80).regex(/^[a-z0-9-]+$/, 'a fault name is lowercase and dashed'))
      .max(64)
      .refine((faults) => new Set(faults).size === faults.length, 'a fault is armed twice'),
  })
  .strict()

export type BoardScenario = z.infer<typeof BoardScenarioSchema>

/**
 * The groups a level may write: the board's identity, and the four kinds of
 * page it renders.
 *
 * The four come from `BOARD_SURFACES` rather than from a second list, so the
 * kinds a level's **route** may walk and the kinds it may write **words** for
 * are one list and cannot drift apart.
 */
export const BOARD_COPY_GROUPS = ['task-board', ...BOARD_SURFACES] as const

export type BoardCopyGroup = (typeof BOARD_COPY_GROUPS)[number]

/**
 * How long each word may be — the **bounds**, group by group, slot by slot.
 *
 * These are the arena's bounds; the board holds its own copy
 * (`demo/board-pages.mjs`) and a unit test holds the two to each other, so a
 * bound that drifts is a red test and not a level the arena thinks it may send
 * and the board refuses.
 *
 * ## The words a finding is read through belong to the board
 *
 * The catalogue is **not** every word on the page. It is the **copy slots** —
 * the words that make a level feel like a different board. The words a check
 * reads and a plan clicks ("Total", "Move", "Done") are the board's own, and
 * a level cannot write them: a level that could rewrite them could write a
 * finding off the page.
 */
export const BOARD_COPY_BOUNDS = {
  'task-board': { name: 60 },
  board: { heading: 60, subtitle: 120 },
  card: { heading: 60, subtitle: 120 },
  sprint: { heading: 40, subtitle: 120 },
  filter: { heading: 60, emptyTh: 120 },
} as const satisfies Record<BoardCopyGroup, Record<string, number>>

/**
 * The board of today — its rules, as the arena holds them.
 *
 * The arena cannot import the demo's own constants (`src/**` may not import
 * `demo/**`), so this is a **copy**, and a copy is a thing that can drift. A
 * unit test holds the two to each other — the same way the shop's rules are
 * held to `demo/data.mjs` — so a drift is a red test and not a board that
 * quietly holds a different number of points.
 */
export const DEFAULT_BOARD_RULES: BoardRules = {
  capacity: 4,
}

/**
 * The scenarios the **board** performs (M9-T8).
 *
 * A board has no basket and no checkout, so it has none of the shop's shapes:
 * it has a sprint, a column and a filter. The list is closed for the same
 * reason the shop's is — a scenario the app has never been asked to perform is
 * a scenario nobody can prove.
 */
export const BOARD_SCENARIO_SHAPES = [
  'sprint-with-open-work',
  'sprint-over-capacity',
  'filter-by-status',
  'two-cards-on-the-board',
] as const

export type BoardScenarioShape = (typeof BOARD_SCENARIO_SHAPES)[number]

/**
 * The board's own task words — the titles a level's tasks may carry.
 *
 * The **titles** are the level's own (the level supplies its tasks), and the
 * words a *finding* is read through — "Total", "Move", "Done" — are **not**
 * here: a level that could rewrite those could write a finding off the page
 * (M9-T4).
 */
const BOARD_TASK_WORDS = [
  { id: 'sign-in-rework', title: 'Rework the sign-in flow', titleTh: 'ปรับหน้าเข้าสู่ระบบใหม่' },
  { id: 'search-filters', title: 'Add filters to the board', titleTh: 'เพิ่มตัวกรองให้กระดาน' },
  { id: 'nightly-export', title: 'Export the board every night', titleTh: 'ส่งออกกระดานทุกคืน' },
  { id: 'mobile-cards', title: 'Make the cards work on a phone', titleTh: 'ทำให้การ์ดใช้ได้บนโทรศัพท์' },
  { id: 'sprint-notes', title: 'Write the sprint notes', titleTh: 'เขียนบันทึกสปรินต์' },
  { id: 'avatar-upload', title: 'Let people upload an avatar', titleTh: 'ให้ผู้ใช้อัปโหลดรูปโปรไฟล์ได้' },
  { id: 'keyboard-moves', title: 'Move cards from the keyboard', titleTh: 'ย้ายการ์ดด้วยคีย์บอร์ด' },
  { id: 'estimate-audit', title: 'Audit the old estimates', titleTh: 'ตรวจสอบการประเมินงานเก่า' },
] as const

/** The board's own people — who a task is assigned to. */
const BOARD_PEOPLE = ['Ada', 'Grace', 'Kiet', 'Nok', 'Ploy', 'Tarin'] as const

/**
 * What each shape needs from the board.
 *
 * The statuses are the shape's own requirement: a sprint with only finished
 * work cannot show a total that leaves unfinished work out, and a board with
 * only one status cannot show a filter that is too wide.
 */
type BoardShapePlan = {
  /** How many tasks the level's board holds. */
  readonly count: number
  /** Which column each task is in. */
  readonly statuses: readonly BoardStatus[]
  /** The story points of the task at this index. */
  readonly points: (seed: string, index: number) => number
}

const BOARD_SHAPE_PLANS: Readonly<Record<BoardScenarioShape, BoardShapePlan>> = {
  'sprint-with-open-work': {
    count: 3,
    statuses: ['done', 'done', 'todo'],
    points: (seed, index) => seedRange(seed, `board:points:${index}`, 1, 5),
  },
  'sprint-over-capacity': {
    count: 3,
    statuses: ['todo', 'todo', 'todo'],
    // Every task is worth more than the board's own capacity on its own, so
    // the sprint is over it however the capacity is derived.
    points: (seed, index) => seedRange(seed, `board:points:${index}`, 4, 7),
  },
  'filter-by-status': {
    count: 3,
    statuses: ['done', 'done', 'todo'],
    points: (seed, index) => seedRange(seed, `board:points:${index}`, 1, 5),
  },
  'two-cards-on-the-board': {
    count: 2,
    statuses: ['todo', 'doing'],
    points: (seed, index) => seedRange(seed, `board:points:${index}`, 1, 5),
  },
}

/**
 * The board's **drawer** — how a level's tasks are drawn from a seed (M9-T8).
 *
 * The content is the **board's own vocabulary**: a task is an id, a title, a
 * number of story points, a column and an assignee, and the board knows what
 * those are. The arena asks the app for its content and never learns what a
 * task is (D-085).
 */
export function drawBoardContent(request: ContentDrawRequest): ContentDrawResult {
  const plan = BOARD_SHAPE_PLANS[request.shape as BoardScenarioShape]
  if (plan === undefined) {
    return { ok: false, reason: `the board does not perform a "${request.shape}" scenario` }
  }

  const words = seedPickMany(request.seed, 'board:catalogue', BOARD_TASK_WORDS, plan.count)
  const tasks = words.map((word, index) => ({
    id: word.id,
    title: word.title,
    titleTh: word.titleTh,
    points: plan.points(request.seed, index),
    status: plan.statuses[index] ?? 'todo',
    assignee: seedPickMany(request.seed, `board:people:${index}`, BOARD_PEOPLE, 1)[0] as string,
  }))

  const parsed = BoardLevelContentSchema.safeParse(tasks)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the board drew tasks it cannot serve: ${issues}` }
  }

  return { ok: true, content: parsed.data }
}

/**
 * What the board needs to be turned into a scenario (M9-T22).
 *
 * The same shape the shop's is: **the scenario is a programme** — it says what
 * the board will serve — and the level is **data**. So something turns the one
 * into the other, and it is the **app** that does it: the board's rules are the
 * board's.
 */
export type BoardScenarioRequest = {
  /** The scenario the board performs — the shape the boss needs. */
  readonly shape: string
  /** The level's own cards — its tasks. */
  readonly content: readonly unknown[]
  /** The faults this board has switched on. */
  readonly armedFaults: readonly string[]
}

/** What the board answered. */
export type BoardScenarioResult =
  | { ok: true; scenario: BoardScenario }
  | { ok: false; reason: string }

/**
 * Turn a level's content into the board's **scenario**.
 *
 * The board's rules are the board's own: **the capacity** of the sprint, and
 * nothing else. A board has no postage, no tax and no promotion codes — those
 * are the shop's, and a board that carried them would be a shop with a
 * different name.
 *
 * The refusal is a refusal and not an exception — a level the board cannot
 * serve is a thing the caller has to be told about, in words.
 */
export function deriveBoardScenario(request: BoardScenarioRequest): BoardScenarioResult {
  const shape = BOARD_SCENARIO_SHAPES.find((candidate) => candidate === request.shape)
  if (shape === undefined) {
    return { ok: false, reason: `the board does not perform a "${request.shape}" scenario` }
  }

  const content = BoardLevelContentSchema.safeParse(request.content)
  if (!content.success) {
    const issues = content.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the level's cards are not the board's: ${issues}` }
  }

  const scenario = {
    app: BOARD_ID,
    tasks: content.data.map((task) => ({ ...task })),
    rules: { ...DEFAULT_BOARD_RULES },
    armedFaults: [...request.armedFaults],
  }

  const parsed = BoardScenarioSchema.safeParse(scenario)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the board cannot serve this scenario: ${issues}` }
  }

  return { ok: true, scenario: parsed.data }
}
