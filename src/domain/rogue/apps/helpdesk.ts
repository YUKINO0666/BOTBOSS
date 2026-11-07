import { z } from 'zod'

import type { ArchetypeReach } from '@/domain/rogue/app-kind'

/**
 * The **helpdesk** — the **fourth** app kind (M9-T19).
 *
 * ## Why there is a fourth kind
 *
 * The PM's answer — *"แต่ละด่านไม่จำเป็นต้องเป็นเว็ปร้านค้า จะเป็นเว็บ หรือ โปรแกรมอะไรก็ได้ เหมือนจำลองการที่
 * tester ต้องเข้าไปตรวจสอบ project ต่างๆ"* — says the thing under test is a **parameter** (D-085). The shop was
 * the first kind, the task board the second (M9-T18), the booking desk the third, and the helpdesk the
 * **fourth** — and it is here to prove the catalogue once more about a project of a shape none of the
 * others has: a desk of **people**, not of things.
 *
 * The board counts points, the booking desk counts prices and times, and the shop counts money. The
 * helpdesk counts **tickets** and **agents**: what is waiting, who is handling it, and what the day
 * looked like. So its pages, its numbers, its words and its faults are its own, and none of them can
 * be borrowed from another app.
 *
 * ## What the helpdesk brings
 *
 * - **surfaces** — the four kinds of page the helpdesk renders;
 * - **reach** — what each kind of page reaches, and the collection of tickets it reaches
 *   (`/ticket/<id>`);
 * - **content** — the tickets a level supplies, each with the **priority** and the **state** it is in;
 * - **scenario** — the shape of what a world of the helpdesk reads when it is armed (M9-T3);
 * - **copy** — the words a level may write (M9-T4);
 * - **areas** — where a fault of the helpdesk lives.
 *
 * It brings **no fault family**: those are the private face of the boss and they live in
 * `fault-grammar.ts`, keyed by the app they belong to. A helpdesk's fault is not a board's fault, and
 * the level's own check refuses a level that names a boss of another app.
 *
 * ## The helpdesk's four kinds of page
 *
 * - `tickets` — every ticket the desk holds (`/tickets`): what is open, what is closed, and how
 *   urgent each one is.
 * - `ticket` — one ticket's own page (`/ticket/<id>`): who raised it, who is handling it, and the
 *   control that replies. A **collection** of the level's own tickets.
 * - `queue` — the queue (`/queue`): the tickets that are waiting, grouped by priority, with the count
 *   of each group and the day's total.
 * - `report` — the day's report (`/report`): how many tickets were raised, how many are still waiting
 *   and how many were closed.
 *
 * ## The helpdesk's numbers
 *
 * The helpdesk has **one** number the level changes: how many open tickets **one agent** may hold.
 * Everything else the desk shows is the level's own tickets. The limit is what makes the queue mean
 * something — a queue that piles up on one agent is a queue the desk has to say something about — and
 * it is why the helpdesk has a **rule** of its own (`amounts_match`), not only values.
 *
 * ## Why a ticket carries its own state
 *
 * A ticket is **open** or **closed**, and it is **low**, **normal** or **high** — the desk's own two
 * and three, and a closed list, because a level cannot invent a fourth priority or a third state: a
 * priority nothing renders is a word a check could not read.
 *
 * The state lives in the **content**, the world's copy of it is the mutable one, and a reply flips it.
 */
export const HELPDESK_ID = 'helpdesk' as const

/** The kinds of page the helpdesk renders — the helpdesk's own closed list. */
export const HELPDESK_SURFACES = ['tickets', 'ticket', 'queue', 'report'] as const

export const HelpdeskSurfaceSchema = z.enum(HELPDESK_SURFACES)

export type HelpdeskSurface = z.infer<typeof HelpdeskSurfaceSchema>

/**
 * The helpdesk's **areas** — where a fault of the helpdesk lives.
 *
 * The helpdesk is not a shop and not a board: it has no basket, no sprint and no appointments, so a
 * family filed under "cart" would be a fault of a shop. The areas are the helpdesk's own, and a
 * family is checked against the areas of the app it belongs to.
 */
export const HELPDESK_AREAS = ['queue', 'status', 'ownership', 'reporting'] as const

export type HelpdeskArea = (typeof HELPDESK_AREAS)[number]

/** The prefix the helpdesk's ticket pages live under. */
export const TICKET_PATH_PREFIX = '/ticket/'

/**
 * What each kind of page reaches — the closed table a level's policy is built from.
 *
 * - `tickets` — the list of tickets, and nothing else;
 * - `ticket` — a **collection** of the level's own tickets, and the operation on it: answering a
 *   ticket. The answer belongs to the ticket, the way the basket's operations belong to the basket:
 *   a level that has no ticket may not answer one;
 * - `queue` — the queue;
 * - `report` — the day's report.
 */
export const HELPDESK_REACH: Readonly<Record<HelpdeskSurface, ArchetypeReach>> = {
  tickets: { paths: ['/tickets'] },
  ticket: { paths: ['/reply/create'], collection: TICKET_PATH_PREFIX },
  queue: { paths: ['/queue'] },
  report: { paths: ['/report'] },
}

/**
 * How urgent a ticket is — the helpdesk's own three.
 *
 * A **closed** list, because the priority is a word the queue groups by and a check reads: a level
 * that could invent a fourth priority would be a level whose queue the desk cannot render.
 */
export const HELPDESK_PRIORITIES = ['low', 'normal', 'high'] as const

export const HelpdeskPrioritySchema = z.enum(HELPDESK_PRIORITIES)

export type HelpdeskPriority = z.infer<typeof HelpdeskPrioritySchema>

/**
 * The state a ticket may be in — the helpdesk's own two.
 *
 * A **closed** list, for the same reason the priorities are: a ticket in a state the desk does not
 * have would be a ticket nothing renders.
 */
export const HELPDESK_TICKET_STATUSES = ['open', 'closed'] as const

export const HelpdeskTicketStatusSchema = z.enum(HELPDESK_TICKET_STATUSES)

export type HelpdeskTicketStatus = z.infer<typeof HelpdeskTicketStatusSchema>

/**
 * One ticket the desk holds.
 *
 * The shape is bounded on **every** side, because these are the words the desk will serve and the
 * words a check will read: the titles are short enough to be titles, the priority and the state are
 * the desk's own, and the names are the names of the people involved.
 *
 * The **level's content** and the **scenario's tickets** share one shape, and that is deliberate:
 * everything the desk renders about a ticket is already in the level's content. Two shapes would be
 * two vocabularies for one thing.
 */
export const HelpdeskTicketSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(40)
      .regex(/^[a-z0-9-]+$/, 'a ticket id is lowercase letters, digits and dashes'),
    /** The ticket's title, as the desk prints it. */
    title: z.string().min(1).max(80),
    /** The ticket's title in Thai. */
    titleTh: z.string().min(1).max(80),
    /** How urgent it is. */
    priority: HelpdeskPrioritySchema,
    /** Whether it is still being worked on. */
    status: HelpdeskTicketStatusSchema,
    /** Who raised it. */
    customer: z.string().min(1).max(40),
    /** Who is handling it. */
    assignee: z.string().min(1).max(40),
  })
  .strict()

export type HelpdeskTicket = z.infer<typeof HelpdeskTicketSchema>

/** The content a level of the helpdesk supplies: its tickets. */
export const HelpdeskLevelContentSchema = z.array(HelpdeskTicketSchema).min(1).max(12)

export type HelpdeskLevelContent = z.infer<typeof HelpdeskLevelContentSchema>

/**
 * The helpdesk's **rules** — the numbers the desk judges its queue against.
 *
 * The **limit** is how many open tickets one agent may hold. It is the helpdesk's own rule: a queue
 * that piles up on one agent is a queue the desk has to report, and the number is a level's, so it
 * belongs to the scenario and not to the code (M9-T3).
 */
export const HelpdeskRulesSchema = z
  .object({
    /** How many open tickets one agent may hold. */
    maxOpenPerAgent: z.number().int().min(0).max(1_000),
  })
  .strict()

export type HelpdeskRules = z.infer<typeof HelpdeskRulesSchema>

/**
 * The helpdesk's scenario — what a world of the helpdesk reads when it is armed.
 *
 * The `app` field is **required** here, unlike the shop's: the helpdesk is not the default, so a
 * scenario that did not name it could be armed into the shop. A scenario that names another app is
 * refused by that app's own shape.
 */
export const HelpdeskScenarioSchema = z
  .object({
    /** Which app this scenario arms. The helpdesk always says. */
    app: z.literal(HELPDESK_ID),
    /** The tickets this desk holds. */
    tickets: z.array(HelpdeskTicketSchema).min(1).max(12),
    /** The numbers the desk judges its queue against. */
    rules: HelpdeskRulesSchema,
    /** The faults this desk has switched on. */
    armedFaults: z
      .array(z.string().min(1).max(80).regex(/^[a-z0-9-]+$/, 'a fault name is lowercase and dashed'))
      .max(64)
      .refine((faults) => new Set(faults).size === faults.length, 'a fault is armed twice'),
  })
  .strict()

export type HelpdeskScenario = z.infer<typeof HelpdeskScenarioSchema>

/**
 * The groups a level may write: the helpdesk's identity, and the four kinds of page it renders.
 *
 * The four come from `HELPDESK_SURFACES` rather than from a second list, so the kinds a level's
 * **route** may walk and the kinds it may write **words** for are one list and cannot drift apart.
 */
export const HELPDESK_COPY_GROUPS = ['helpdesk', ...HELPDESK_SURFACES] as const

export type HelpdeskCopyGroup = (typeof HELPDESK_COPY_GROUPS)[number]

/**
 * How long each word may be — the **bounds**, group by group, slot by slot.
 *
 * These are the arena's bounds; the helpdesk holds its own copy (`demo/helpdesk-pages.mjs`) and a
 * unit test holds the two to each other, so a bound that drifts is a red test and not a level the
 * arena thinks it may send and the desk refuses.
 *
 * ## The words a finding is read through belong to the helpdesk
 *
 * The catalogue is **not** every word on the page. It is the **copy slots** — the words that make a
 * level feel like a different desk. The words a check reads and a plan clicks ("Reply", "Open",
 * "Total") are the helpdesk's own, and a level cannot write them: a level that could rewrite them
 * could write a finding off the page.
 */
export const HELPDESK_COPY_BOUNDS = {
  helpdesk: { name: 60 },
  tickets: { heading: 60, subtitle: 120 },
  ticket: { heading: 60, subtitle: 120 },
  queue: { heading: 60, subtitle: 120 },
  report: { heading: 60, subtitle: 120 },
} as const satisfies Record<HelpdeskCopyGroup, Record<string, number>>

/**
 * The helpdesk of today — its rules, as the arena holds them.
 *
 * The arena cannot import the demo's own constants (`src/**` may not import `demo/**`), so this is a
 * **copy**, and a copy is a thing that can drift. A unit test holds the two to each other, so a
 * drift is a red test and not a desk that quietly takes a different number of tickets.
 */
export const DEFAULT_HELPDESK_RULES: HelpdeskRules = {
  maxOpenPerAgent: 2,
}
