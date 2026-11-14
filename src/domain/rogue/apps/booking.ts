import { z } from 'zod'

import type {
  ArchetypeReach,
  ContentDrawRequest,
  ContentDrawResult,
} from '@/domain/rogue/app-kind'
import { seedPickMany, seedRange } from '@/domain/rogue/seed'

/**
 * The **booking desk** — the **third** app kind (M9-T19).
 *
 * ## Why there is a third kind
 *
 * The PM's answer — *"แต่ละด่านไม่จำเป็นต้องเป็นเว็ปร้านค้า จะเป็นเว็บ หรือ โปรแกรมอะไรก็ได้ เหมือนจำลองการที่
 * tester ต้องเข้าไปตรวจสอบ project ต่างๆ"* — says the thing under test is a **parameter** (D-085). The
 * task board (M9-T18) was the second kind; the booking desk is the **third**, and it is here to
 * prove the same thing about a **different** kind of project: a desk that takes appointments has no
 * basket, no points and no sprint, so everything it needs — its pages, its numbers, its words and
 * its faults — has to be its own.
 *
 * ## What the desk brings
 *
 * - **surfaces** — the four kinds of page the desk renders;
 * - **reach** — what each kind of page reaches, and the collection of services it reaches
 *   (`/service/<id>`);
 * - **content** — the services a level supplies, each with the **slots** it can be booked at;
 * - **scenario** — the shape of what a world of the desk reads when it is armed (M9-T3);
 * - **copy** — the words a level may write (M9-T4);
 * - **areas** — where a fault of the desk lives.
 *
 * It brings **no fault family**: those are the private face of the boss and they live in
 * `fault-grammar.ts`, keyed by the app they belong to. A desk's fault is not a board's fault, and
 * the level's own check refuses a level that names a boss of another app.
 *
 * ## The desk's four kinds of page
 *
 * - `services` — the services on offer (`/services`): what the desk books, what it costs, and the
 *   control that books it.
 * - `service` — one service's own page (`/service/<id>`): the slots that service may still be
 *   booked at. A **collection** of the level's own services.
 * - `schedule` — the day's schedule (`/schedule`): the bookings that were made, what each came to,
 *   and the day's total.
 * - `slots` — the day's availability (`/slots`): every slot of every service, and whether it is
 *   free or taken.
 *
 * ## The desk's numbers
 *
 * The desk has **one** number the level changes: the day's **limit** — how many bookings the desk
 * takes in a day. Everything else the desk shows is the level's own services. The limit is what
 * makes the day's total mean something — a day over its limit is a day the desk has to say
 * something about — and it is why the desk has a **rule** of its own (`amounts_match`), not only
 * values.
 *
 * ## Why the slots carry their own state
 *
 * A slot is either **free** or **taken**, and that is the desk's own state — the same way a task on
 * a board is in a column or not. So the slot's status lives in the **content**, the world's copy of
 * it is the mutable one, and a booking flips it. This is what lets the desk have a *rule* (the
 * day's total against the lines above it) and a *promise* (a service offers only the slots that are
 * still free) without inventing a second collection of things.
 */

/** The app kind's id — how a level names the project under test. */
export const BOOKING_ID = 'booking' as const

/**
 * What this app is called, in the room's two languages ✅.
 *
 * **The app's own name, and not a level's to write** ✅ — the words a level may
 * write on the app's pages are the copy slots (M9-T4), and the name of the
 * project under test is not one of them ✅ (D-110).
 */
export const BOOKING_LABEL = { en: 'Booking desk', th: 'ระบบจอง' } as const

/** The kinds of page the desk renders — the desk's own closed list. */
export const BOOKING_SURFACES = ['services', 'service', 'schedule', 'slots'] as const

export const BookingSurfaceSchema = z.enum(BOOKING_SURFACES)

export type BookingSurface = z.infer<typeof BookingSurfaceSchema>

/**
 * The desk's **areas** — where a fault of the desk lives.
 *
 * The desk is not a shop: it has no basket, no checkout and no sign-in, and a family filed under
 * "cart" would be a fault of a shop. So the areas are the desk's own, and a family is checked
 * against the areas of the app it belongs to.
 */
export const BOOKING_AREAS = ['pricing', 'availability', 'a11y'] as const

export type BookingArea = (typeof BOOKING_AREAS)[number]

/** The prefix the desk's service pages live under. */
export const SERVICE_PATH_PREFIX = '/service/'

/**
 * What each kind of page reaches — the closed table a level's policy is built from.
 *
 * - `services` — the services page and the **operation on it**: booking a service. The booking
 *   belongs to the service, the way the basket's operations belong to the basket: a level that has
 *   no service may not book one.
 * - `service` — a **collection** of the level's own services, and nothing else;
 * - `schedule` — the day's schedule;
 * - `slots` — the day's availability.
 */
export const BOOKING_REACH: Readonly<Record<BookingSurface, ArchetypeReach>> = {
  services: { paths: ['/services', '/booking/create'] },
  service: { paths: [], collection: SERVICE_PATH_PREFIX },
  schedule: { paths: ['/schedule'] },
  slots: { paths: ['/slots'] },
}

/**
 * The state a slot may be in — the desk's own two.
 *
 * A **closed** list, because the slots are the desk's own and a level cannot invent a third state:
 * a slot in a state the desk does not have would be a slot nothing renders.
 */
export const BOOKING_SLOT_STATUSES = ['free', 'taken'] as const

export const BookingSlotStatusSchema = z.enum(BOOKING_SLOT_STATUSES)

export type BookingSlotStatus = z.infer<typeof BookingSlotStatusSchema>

/**
 * One slot of one service — a time the desk may be booked at.
 *
 * The shape is bounded on **every** side, because these are the times the desk will serve: the
 * time is short enough to be a time, and the status is one of the desk's own two.
 */
export const BookingSlotSchema = z
  .object({
    /** When the slot is — the desk prints it as it is. */
    time: z.string().min(1).max(20),
    /** Whether the slot is still free. */
    status: BookingSlotStatusSchema,
  })
  .strict()

export type BookingSlot = z.infer<typeof BookingSlotSchema>

/**
 * One service the desk books.
 *
 * The shape is bounded on **every** side, because these are the numbers the desk will serve and
 * the numbers a check will compare (D-072 §3): the price is a whole number of baht, the names are
 * short enough to be a name and not a paragraph, and the slots are the ones the service offers.
 *
 * The **level's content** and the **scenario's services** share one shape, and that is deliberate:
 * everything the desk renders about a service is already in the level's content. Two shapes would be
 * two vocabularies for one thing.
 */
export const BookingServiceSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(40)
      .regex(/^[a-z0-9-]+$/, 'a service id is lowercase letters, digits and dashes'),
    /** The service's name, as the desk prints it. */
    name: z.string().min(1).max(80),
    /** The service's name in Thai. */
    nameTh: z.string().min(1).max(80),
    /** What the service costs. */
    price: z.number().int().min(0).max(1_000_000),
    /** The slots the service may be booked at. */
    slots: z.array(BookingSlotSchema).min(1).max(24),
  })
  .strict()

export type BookingService = z.infer<typeof BookingServiceSchema>

/** The content a level of the desk supplies: its services. */
export const BookingLevelContentSchema = z.array(BookingServiceSchema).min(1).max(12)

export type BookingLevelContent = z.infer<typeof BookingLevelContentSchema>

/**
 * The desk's **rules** — the numbers the desk judges its day against.
 *
 * The **limit** is how many bookings the desk takes in a day. It is the desk's own rule: a day
 * over its limit is a day the desk has to report, and the number is a level's, so it belongs to the
 * scenario and not to the code (M9-T3).
 */
export const BookingRulesSchema = z
  .object({
    /** How many bookings the desk takes in a day. */
    maxPerDay: z.number().int().min(0).max(1_000),
  })
  .strict()

export type BookingRules = z.infer<typeof BookingRulesSchema>

/**
 * The desk's scenario — what a world of the desk reads when it is armed.
 *
 * The `app` field is **required** here, unlike the shop's: the desk is not the default, so a
 * scenario that did not name it could be armed into the shop. A scenario that names another app is
 * refused by that app's own shape.
 */
export const BookingScenarioSchema = z
  .object({
    /** Which app this scenario arms. The desk always says. */
    app: z.literal(BOOKING_ID),
    /** The services this desk books. */
    services: z.array(BookingServiceSchema).min(1).max(12),
    /** The numbers the desk judges its day against. */
    rules: BookingRulesSchema,
    /** The faults this desk has switched on. */
    armedFaults: z
      .array(z.string().min(1).max(80).regex(/^[a-z0-9-]+$/, 'a fault name is lowercase and dashed'))
      .max(64)
      .refine((faults) => new Set(faults).size === faults.length, 'a fault is armed twice'),
  })
  .strict()

export type BookingScenario = z.infer<typeof BookingScenarioSchema>

/**
 * The groups a level may write: the desk's identity, and the four kinds of page it renders.
 *
 * The four come from `BOOKING_SURFACES` rather than from a second list, so the kinds a level's
 * **route** may walk and the kinds it may write **words** for are one list and cannot drift apart.
 */
export const BOOKING_COPY_GROUPS = ['booking', ...BOOKING_SURFACES] as const

export type BookingCopyGroup = (typeof BOOKING_COPY_GROUPS)[number]

/**
 * How long each word may be — the **bounds**, group by group, slot by slot.
 *
 * These are the arena's bounds; the desk holds its own copy (`demo/booking-pages.mjs`) and a unit
 * test holds the two to each other, so a bound that drifts is a red test and not a level the arena
 * thinks it may send and the desk refuses.
 *
 * ## The words a finding is read through belong to the desk
 *
 * The catalogue is **not** every word on the page. It is the **copy slots** — the words that make
 * a level feel like a different desk. The words a check reads and a plan clicks ("Book", "Total",
 * "Taken") are the desk's own, and a level cannot write them: a level that could rewrite them could
 * write a finding off the page.
 */
export const BOOKING_COPY_BOUNDS = {
  booking: { name: 60 },
  services: { heading: 60, subtitle: 120 },
  service: { heading: 60, subtitle: 120, slotsHeading: 40 },
  schedule: { heading: 60, subtitle: 120 },
  slots: { heading: 60, emptyTh: 120 },
} as const satisfies Record<BookingCopyGroup, Record<string, number>>

/**
 * The desk of today — its rules, as the arena holds them.
 *
 * The arena cannot import the demo's own constants (`src/**` may not import `demo/**`), so this is a
 * **copy**, and a copy is a thing that can drift. A unit test holds the two to each other, so a
 * drift is a red test and not a desk that quietly takes a different number of bookings.
 */
export const DEFAULT_BOOKING_RULES: BookingRules = {
  maxPerDay: 2,
}

/**
 * The scenarios the **booking desk** performs (M9-T8).
 *
 * A desk has no basket and no checkout either, so it has none of the shop's
 * shapes and none of the board's: it has a day, a limit and a slot. The list
 * is closed for the same reason the others are — a scenario the app has never
 * been asked to perform is a scenario nobody can prove.
 */
export const BOOKING_SCENARIO_SHAPES = [
  'day-with-three-bookings',
  'service-with-a-taken-slot',
  'day-over-the-limit',
  'two-services-on-offer',
] as const

export type BookingScenarioShape = (typeof BOOKING_SCENARIO_SHAPES)[number]

/**
 * The desk's own service words — the names a level's services may carry.
 *
 * The **names** are the level's own, and the words a *finding* is read through
 * — "Book", "Total", "Taken" — are **not** here: a level that could rewrite
 * those could write a finding off the page (M9-T4).
 */
const BOOKING_SERVICE_WORDS = [
  { id: 'deep-clean', name: 'Deep Clean', nameTh: 'ทำความสะอาดล้ำลึก' },
  { id: 'check-up', name: 'Check-up', nameTh: 'ตรวจสุขภาพ' },
  { id: 'oil-change', name: 'Oil Change', nameTh: 'เปลี่ยนน้ำมันเครื่อง' },
  { id: 'consultation', name: 'Consultation', nameTh: 'ปรึกษา' },
  { id: 'tuning', name: 'Tuning', nameTh: 'ปรับจูน' },
  { id: 'inspection', name: 'Inspection', nameTh: 'ตรวจสอบ' },
  { id: 'delivery', name: 'Delivery', nameTh: 'จัดส่ง' },
  { id: 'repair', name: 'Repair', nameTh: 'ซ่อม' },
] as const

/** The times the desk is open — the slots a service may be booked at. */
const BOOKING_SLOT_TIMES = ['09:00', '10:30', '13:00', '15:30'] as const

/**
 * What each shape needs from the desk.
 *
 * The **bookings** are the shape's own requirement ✅: a service whose slot is
 * already taken cannot show a slot that is offered twice ✅, a day that holds
 * fewer bookings than the desk takes cannot be over the limit ✅, and a day
 * whose total is short by one price needs **more than one** booking to be
 * short at all ✅.
 *
 * So the plan says **how many bookings the day holds** ✅ — and the drawer
 * makes them ✅, so a shape that could not show its own boss cannot be drawn
 * ✅ (M9-T23).
 */
type BookingShapePlan = {
  /** How many services the level's desk holds. */
  readonly count: number
  /** How many of the day's services hold a slot that is already taken. */
  readonly takenBookings: number
  /** The price of the service at this index. */
  readonly price: (seed: string, index: number) => number
}

const BOOKING_SHAPE_PLANS: Readonly<Record<BookingScenarioShape, BookingShapePlan>> = {
  'day-with-three-bookings': {
    count: 3,
    // **Three bookings** ✅ — the day holds three ✅, so the total has three
    // lines above it and one price to leave out ✅ (BK-01).
    takenBookings: 3,
    price: (seed, index) => seedRange(seed, `booking:price:${index}`, 450, 1_500),
  },
  'service-with-a-taken-slot': {
    count: 1,
    // **One booking** ✅ — the service has a slot that is already gone ✅, so
    // the page's list can be asked whether it offers it (BK-02).
    takenBookings: 1,
    price: (seed, index) => seedRange(seed, `booking:price:${index}`, 450, 1_500),
  },
  'day-over-the-limit': {
    // More services than the desk takes in a day: the limit is two, and the
    // day has to be able to hold a third booking.
    count: 3,
    // **Three bookings** ✅ — against a limit of two ✅, so the day really is
    // over it ✅ and the notice is there to be missing (BK-04).
    takenBookings: 3,
    price: (seed, index) => seedRange(seed, `booking:price:${index}`, 450, 1_500),
  },
  'two-services-on-offer': {
    count: 2,
    // **No bookings** ✅ — the two services are there to be **named** ✅, and
    // a service with a free slot has a book control to name ✅ (BK-03).
    takenBookings: 0,
    price: (seed, index) => seedRange(seed, `booking:price:${index}`, 450, 1_500),
  },
}

/**
 * The desk's **drawer** — how a level's services are drawn from a seed (M9-T8).
 *
 * The content is the **desk's own vocabulary**: a service is an id, a name, a
 * price and the slots it may be booked at, and the desk knows what those are.
 * The arena asks the app for its content and never learns what a service is
 * (D-085).
 */
export function drawBookingContent(request: ContentDrawRequest): ContentDrawResult {
  const plan = BOOKING_SHAPE_PLANS[request.shape as BookingScenarioShape]
  if (plan === undefined) {
    return { ok: false, reason: `the desk does not perform a "${request.shape}" scenario` }
  }

  const words = seedPickMany(request.seed, 'booking:catalogue', BOOKING_SERVICE_WORDS, plan.count)
  const services = words.map((word, index) => {
    const times = seedPickMany(
      request.seed,
      `booking:slots:${index}`,
      BOOKING_SLOT_TIMES,
      2,
    )
    const slots = times.map((time, slotIndex) => ({
      time,
      // The **day's bookings** are the slots that are already gone ✅, and the
      // shape says **how many** of them the day holds ✅ — because a shape that
      // did not make the bookings its own boss is about would be a boss the
      // level could never find ✅ (M9-T23).
      //
      // The **first** slot of each of the first *n* services is the taken one
      // ✅, so the day is the same every time the seed is drawn ✅.
      status:
        plan.takenBookings > 0 && index < plan.takenBookings && slotIndex === 0
          ? ('taken' as const)
          : ('free' as const),
    }))

    return {
      id: word.id,
      name: word.name,
      nameTh: word.nameTh,
      price: plan.price(request.seed, index),
      slots,
    }
  })

  const parsed = BookingLevelContentSchema.safeParse(services)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the desk drew services it cannot serve: ${issues}` }
  }

  return { ok: true, content: parsed.data }
}

/**
 * What the desk needs to be turned into a scenario (M9-T23).
 *
 * The same shape the shop's and the board's are: **the scenario is a
 * programme** — it says what the desk will serve — and the level is **data**.
 * So something turns the one into the other, and it is the **app** that does
 * it: the desk's rules are the desk's.
 */
export type BookingScenarioRequest = {
  /** The scenario the desk performs — the shape the boss needs. */
  readonly shape: string
  /** The level's own services — what the desk books. */
  readonly content: readonly unknown[]
  /** The faults this desk has switched on. */
  readonly armedFaults: readonly string[]
}

/** What the desk answered. */
export type BookingScenarioResult =
  | { ok: true; scenario: BookingScenario }
  | { ok: false; reason: string }

/**
 * Turn a level's content into the desk's **scenario**.
 *
 * The desk's rules are the desk's own: **the limit** the day is judged
 * against, and nothing else. A desk has no basket, no shipping and no tax —
 * those are the shop's, and a desk that carried them would be a shop with a
 * different name.
 *
 * The refusal is a refusal and not an exception — a level the desk cannot
 * serve is a thing the caller has to be told about, in words.
 */
export function deriveBookingScenario(request: BookingScenarioRequest): BookingScenarioResult {
  const shape = BOOKING_SCENARIO_SHAPES.find((candidate) => candidate === request.shape)
  if (shape === undefined) {
    return { ok: false, reason: `the desk does not perform a "${request.shape}" scenario` }
  }

  const content = BookingLevelContentSchema.safeParse(request.content)
  if (!content.success) {
    const issues = content.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the level's services are not the desk's: ${issues}` }
  }

  const scenario = {
    app: BOOKING_ID,
    services: content.data.map((service) => ({ ...service })),
    rules: { ...DEFAULT_BOOKING_RULES },
    armedFaults: [...request.armedFaults],
  }

  const parsed = BookingScenarioSchema.safeParse(scenario)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the desk cannot serve this scenario: ${issues}` }
  }

  return { ok: true, scenario: parsed.data }
}
