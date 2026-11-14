import {
  SCHEDULE_OVER_LIMIT,
  SCHEDULE_PATH,
  SCHEDULE_TOTAL,
  SERVICES_PATH,
  SERVICE_SLOTS,
  bookControl,
  scheduleLinePrice,
  servicePath,
} from '@/domain/plans/booking-pages'
import {
  BookingScenarioSchema,
  type BookingScenario,
  type BookingService,
} from '@/domain/rogue/apps/booking'
import type { AppPlanInput, AppPlanResult } from '@/domain/rogue/level/app-plans'
import {
  goTo,
  readOf,
  type LevelCheckDraft,
  type LevelWalkBuilder,
  type LevelWalkResult,
} from './walk'

/**
 * The **desk's walks** — one per fault family the desk offers (M9-T23).
 *
 * ## What a desk's fault is
 *
 * A boss is a fault, and a fault is a story ✅ — the shop forgot the postage,
 * the board's total left the open work out of it. The desk's stories are the
 * desk's own: the day's total left the last booking out of it, the service
 * offered a slot that was already gone, every service's book control announced
 * only *"Book"*, and the desk said nothing when the day was over its limit.
 *
 * Each walk reads the desk's own pages ✅ and asks the question the catalogue
 * named ✅.
 *
 * ## What the desk does not have
 *
 * **No basket** ✅, **no shipping** ✅ and **no tax** ✅ — so the desk's walks
 * ask for no account ✅ and compare no money ✅. A walk that signed up to a
 * desk would be a walk of a shop.
 */

/** The context a desk's walk is given. */
export type BookingWalkContext = {
  /** Where the desk is. */
  readonly origin: string
  /** The desk's own services — the level's own. */
  readonly services: readonly BookingService[]
  /** The desk's own rules — the limit the day is judged against. */
  readonly maxPerDay: number
}

/**
 * The context the desk's walks read.
 *
 * The desk's services are the level's **content** ✅ — the same services the
 * desk is armed with ✅ — and the walk compares the numbers the desk prints,
 * so the services have to be the desk's own.
 */
export function bookingWalkContext(
  origin: string,
  scenario: BookingScenario,
): { ok: true; context: BookingWalkContext } | { ok: false; reason: string } {
  if (scenario.services.length === 0) {
    return { ok: false, reason: 'the desk holds no service, so there is nothing to walk' }
  }
  return {
    ok: true,
    context: {
      origin,
      services: scenario.services.map((service) => ({
        ...service,
        slots: service.slots.map((slot) => ({ ...slot })),
      })),
      maxPerDay: scenario.rules.maxPerDay,
    },
  }
}

/**
 * The day's **bookings** — the slots that are already gone.
 *
 * A booking is a **slot with a state** ✅, and the state is the level's own ✅
 * (`demo/booking.mjs`): a slot that is `taken` is a booking the day holds ✅.
 */
function dayBookings(
  services: readonly BookingService[],
): { service: BookingService; time: string }[] {
  const bookings: { service: BookingService; time: string }[] = []
  for (const service of services) {
    for (const slot of service.slots) {
      if (slot.status === 'taken') bookings.push({ service, time: slot.time })
    }
  }
  return bookings
}

/**
 * **The short day** (BK-01) — the total leaves the last booking out.
 *
 * The walk reads the **price of every booking the day lists** ✅ and the
 * **total the day prints** ✅, and the check says the total must add up ✅.
 * Both sides are the desk's own numbers ✅ — so a desk that adds up every
 * booking but the last one contradicts itself ✅.
 */
function shortTotalWalk(context: BookingWalkContext): LevelWalkResult {
  const bookings = dayBookings(context.services)
  if (bookings.length === 0) {
    return { ok: false, reason: 'the day holds no booking, so there is no total to judge' }
  }

  const steps = [goTo(`${context.origin}${SCHEDULE_PATH}`)]
  for (const booking of bookings) {
    steps.push(readOf(scheduleLinePrice(booking.service.id, booking.time)))
  }
  steps.push(readOf(SCHEDULE_TOTAL))

  const check: LevelCheckDraft = {
    kind: 'amounts_match',
    terms: bookings.map((booking) => ({
      selector: scheduleLinePrice(booking.service.id, booking.time),
      sign: 1 as const,
    })),
    total: { selector: SCHEDULE_TOTAL },
    tolerance: 0,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The returning slot** (BK-02) — the service offers a slot that is gone.
 *
 * The walk opens the service that holds a taken slot ✅ and reads the **list
 * of slots the service offers** ✅, and the check says the list must **not**
 * carry the time that is already gone ✅. The taken slot is the level's own ✅
 * — the desk's content says which slot is booked ✅ — so the walk does not
 * have to guess.
 */
function takenSlotWalk(context: BookingWalkContext): LevelWalkResult {
  const taken = context.services
    .flatMap((service) =>
      service.slots
        .filter((slot) => slot.status === 'taken')
        .map((slot) => ({ service, time: slot.time })),
    )
    .at(0)
  if (taken === undefined) {
    return {
      ok: false,
      reason: 'the desk holds no taken slot, so there is nothing to be offered twice',
    }
  }

  const steps = [
    goTo(`${context.origin}${servicePath(taken.service.id)}`),
    readOf(SERVICE_SLOTS),
  ]

  const check: LevelCheckDraft = {
    kind: 'text_lacks',
    read: { selector: SERVICE_SLOTS },
    text: taken.time,
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The anonymous booking** (BK-03) — every service announces only "Book".
 *
 * The walk asks for **one** service's control **by the name it announces** ✅
 * — *"Book &lt;the service's name&gt;"* ✅ — and the check says the control has
 * to be there ✅. A desk that announces only *"Book"* ✅ has no control by
 * that name ✅, so the check fails ✅.
 *
 * **The service is one that can be booked** ✅ — a service with no free slot
 * prints *"No free slot"* instead of a control ✅, and a check that failed on
 * a control that was never there would be a finding about the desk's state
 * rather than about its name ✅.
 */
function anonymousBookWalk(context: BookingWalkContext): LevelWalkResult {
  const service = context.services.find((candidate) =>
    candidate.slots.some((slot) => slot.status === 'free'),
  )
  if (service === undefined) {
    return {
      ok: false,
      reason: 'the desk holds no service with a free slot, so there is no control to name',
    }
  }

  const steps = [
    goTo(`${context.origin}${SERVICES_PATH}`),
    readOf(bookControl(service.name)),
  ]

  const check: LevelCheckDraft = {
    kind: 'element_present',
    read: { selector: bookControl(service.name) },
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * **The silent day** (BK-04) — the desk says nothing when it is over its limit.
 *
 * The walk reads the **notice** ✅ — the desk's own words ✅ — and the check
 * says the notice has to be there ✅. A desk that is over its limit and
 * prints no notice is the fault the catalogue names ✅.
 *
 * **And the day has to be over the limit** ✅ — the desk prints the notice
 * only when the day really is over ✅, so a walk that looked for it on a day
 * that is not over would fail for a reason that is not the fault ✅.
 */
function silentDayWalk(context: BookingWalkContext): LevelWalkResult {
  const bookings = dayBookings(context.services)
  if (bookings.length <= context.maxPerDay) {
    return {
      ok: false,
      reason:
        'the day is not over the desk’s limit, so there is no notice to look for — the desk would not print one',
    }
  }

  const steps = [
    goTo(`${context.origin}${SCHEDULE_PATH}`),
    readOf(SCHEDULE_OVER_LIMIT),
  ]

  const check: LevelCheckDraft = {
    kind: 'element_present',
    read: { selector: SCHEDULE_OVER_LIMIT },
  }

  return { ok: true, walk: { steps, check } }
}

/**
 * The **desk's walks**, by the family they judge.
 *
 * Keyed by the family's own id ✅ — the demo registry's id for the same fault
 * ✅ — because the family is what the level's boss names ✅.
 */
export function bookingWalkTable(): Readonly<Record<string, LevelWalkBuilder<BookingWalkContext>>> {
  return {
    'schedule-total-skips-the-last-booking': shortTotalWalk,
    'taken-slot-is-still-offered': takenSlotWalk,
    'book-controls-share-accessible-name': anonymousBookWalk,
    'over-the-limit-day-is-not-reported': silentDayWalk,
  }
}

/**
 * Everything wrong with the desk's **services**, in words.
 *
 * A name that carries a quote or a backslash would break the selector that
 * names a control by the name it announces ✅, two services with the same name
 * would be two controls with the same name ✅, two services with the same id
 * would be two lines with the same id ✅, and two slots at the same time would
 * be two rows with the same key ✅. So a level whose own services cannot be
 * named is refused, in words ✅.
 */
export function bookingNameProblems(services: readonly BookingService[]): string[] {
  const problems: string[] = []

  for (const service of services) {
    if (service.name.includes('"') || service.name.includes('\\')) {
      problems.push(
        `the service "${service.name}" carries a quote or a backslash, which would break the selector that names it`,
      )
    }
    if (/[\u0000-\u001f]/.test(service.name)) {
      problems.push(
        `the service "${service.name}" carries a control character, which would break the selector that names it`,
      )
    }

    const times = new Set<string>()
    for (const slot of service.slots) {
      if (times.has(slot.time)) {
        problems.push(
          `the service "${service.name}" offers "${slot.time}" twice, so a row that names it would name two`,
        )
      }
      times.add(slot.time)
    }
  }

  const names = new Set<string>()
  const ids = new Set<string>()
  for (const service of services) {
    if (names.has(service.name)) {
      problems.push(
        `two services are called "${service.name}", so a control that names one of them would name both`,
      )
    }
    names.add(service.name)
    if (ids.has(service.id)) {
      problems.push(
        `two services carry the id "${service.id}", so a line that names it would name two`,
      )
    }
    ids.add(service.id)
  }

  return problems
}

/**
 * The **desk's own plan** — how a level of the desk becomes a plan.
 *
 * The desk's own refusals ✅: the scenario it is not armed with ✅, the
 * services that are not the level's own ✅, and the names that cannot be
 * named ✅.
 */
export function bookingPlanBuilder(input: AppPlanInput): AppPlanResult {
  const scenario = BookingScenarioSchema.safeParse(input.scenario)
  if (!scenario.success) {
    const issues = scenario.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the desk is not armed with a scenario it can serve: ${issues}` }
  }

  const levelIds = new Set(scenario.data.services.map((service) => service.id))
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
      reason: "the desk is armed with services that are not the level's own",
    }
  }

  const nameProblems = bookingNameProblems(scenario.data.services)
  if (nameProblems.length > 0) {
    return { ok: false, reason: nameProblems.join('; ') }
  }

  // **The walks may be handed in** ✅ — the same parameter the shop's and the
  // board's builders take ✅ — so that the refusals here can be proved to fail
  // ✅ (rule 9).
  const table = (input.table ?? bookingWalkTable()) as Readonly<
    Record<string, LevelWalkBuilder<BookingWalkContext>>
  >
  const build = table[input.family]
  if (build === undefined) {
    return { ok: false, reason: `there is no walk for the fault family "${input.family}"` }
  }

  const context = bookingWalkContext(input.origin, scenario.data)
  if (!context.ok) {
    return { ok: false, reason: context.reason }
  }

  const walked = build(context.context)
  if (!walked.ok) {
    return { ok: false, reason: walked.reason }
  }

  return { ok: true, steps: walked.walk.steps, check: walked.walk.check }
}
