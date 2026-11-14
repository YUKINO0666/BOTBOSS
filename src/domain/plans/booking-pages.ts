/**
 * The **desk's own pages** — the selectors and the words the arena reads.
 *
 * ## Why this file exists
 *
 * The demo renders the desk ✅ (`demo/booking.mjs`), and the arena may not
 * import the demo. So the arena holds **a copy** of the desk's selectors —
 * and a copy is a thing that can drift, so a unit test holds the two to each
 * other, and a drift is a red test and not a walk that reads the wrong
 * element.
 *
 * This is the **desk's** file, the way `shop-pages.ts` is the **shop's** and
 * `board-pages.ts` is the **board's**: the booking desk is a project of its
 * own (D-085), so its pages are its own, and a walk that reads them does not
 * know what a shop is.
 *
 * ## What is here and what is not
 *
 * **The words a finding is read through belong to the desk** — *"Book"*,
 * *"Total"*, *"Taken"*, *"Over the limit"* — and a level cannot write them
 * (M9-T4): a level that could rewrite them could write a finding off the
 * page. So this file holds the **selectors** ✅ and the **routes** ✅, and the
 * desk's own copy catalogue (`demo/booking-pages.mjs`) holds the words ✅.
 */

/** The desk's own pages — the services it offers. */
export const SERVICES_PATH = '/services'

/** The prefix of **one service's** page. */
export const SERVICE_PATH_PREFIX = '/service/'

/** The desk's **schedule** — the day's bookings. */
export const SCHEDULE_PATH = '/schedule'

/** The desk's **slots** — the day's availability. */
export const SLOTS_PATH = '/slots'

/** The heading of the services page. */
export const SERVICES_HEADING = '#services-heading'

/**
 * One service's own page.
 *
 * The id is the **level's own** and it is a closed shape — lowercase letters,
 * digits and dashes ✅ — so it needs no quoting here.
 */
export function servicePath(serviceId: string): string {
  return `${SERVICE_PATH_PREFIX}${serviceId}`
}

/**
 * The **book control** of a service — named by what it announces.
 *
 * The desk announces *"Book &lt;the service's name&gt;"* ✅
 * (`demo/booking.mjs`), and it is the **announcement** that is the point: the
 * words painted on the button are "Book" in every state, so a control that
 * named itself by its words would name every service at once.
 *
 * **The name is the level's own**, so a name that carries a quote or a
 * backslash cannot be named here — and the desk's walk refuses such a level
 * before a browser is opened.
 */
export function bookControl(serviceName: string): string {
  return `button[aria-label="Book ${serviceName}"]`
}

/**
 * The **key** of a slot — the time as the desk prints it in an id.
 *
 * The desk strips everything that is not a letter or a digit ✅
 * (`demo/booking.mjs`), so *"09:00"* is *"0900"* in every id.
 */
export function slotKey(time: string): string {
  return time.replace(/[^a-z0-9]/gi, '')
}

/** The **list** of slots a service offers. */
export const SERVICE_SLOTS = '#service-slots'

/** One slot in that list. */
export function serviceSlot(time: string): string {
  return `#service-slot-${slotKey(time)}`
}

/** The schedule's **total** — the number the rule is about. */
export const SCHEDULE_TOTAL = '#schedule-total'

/** The schedule's **limit** — how many bookings the desk takes in a day. */
export const SCHEDULE_LIMIT = '#schedule-limit'

/**
 * The desk's **notice** that the day is over its limit.
 *
 * It is printed only when the day really is over ✅ — so a desk that is over
 * its limit and says nothing is the fault the catalogue names.
 */
export const SCHEDULE_OVER_LIMIT = '#schedule-over-limit'

/** One booking's **price**, as the schedule prints it. */
export function scheduleLinePrice(serviceId: string, time: string): string {
  return `#schedule-line-${serviceId}-${slotKey(time)}-price`
}
