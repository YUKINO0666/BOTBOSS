/**
 * The **booking desk** — the demo's third app (D-085, M9-T19).
 *
 * ## What this file is
 *
 * The desk is a **project under test**: a desk that takes appointments. It has
 * services, each with the slots it may be booked at; a schedule of the day's
 * bookings; and a page of the day's availability. It is served by the same
 * store, in the same process, as the shop and the board — and a world is **one**
 * app: the store's router hands a desk world to this module and a shop world to
 * the shop's handlers, and each app's routes 404 in the other's world.
 *
 * ## Why the desk is not the board with different words
 *
 * The apps have **different pages, different content and different faults**.
 * The board counts story points against a capacity; the desk counts bookings
 * against a daily limit, and its numbers are prices and times. So the desk
 * brings its own:
 *
 * - its **services** — what the desk books, what it costs, and the slots it may
 *   be booked at;
 * - its **rules** — the day's limit;
 * - its **faults** — its own registry (`booking-defects.mjs`);
 * - its **words** — its own copy catalogue (`booking-pages.mjs`).
 *
 * ## The seams
 *
 * Every defect of the desk is injected at a **named seam** in this file — one
 * line, marked `// seam: <id>` — and nowhere else. The desk is correct except
 * where a fault is armed, and the armed fault comes from the world's scenario
 * (M9-T3), so a level is the desk with **one** fault switched on.
 */

import { isBookingDefectEnabled } from './booking-defects.mjs'
import { bookingCopyFor } from './booking-pages.mjs'
import { bookingLayout, esc } from './render.mjs'

/**
 * The desk's **services** — the desk of today.
 *
 * Three services, each with the slots it may be booked at. The day starts with
 * **three bookings** — one service at 09:00 each — against a limit of two, so
 * the day is **over its limit** from the start. That is what lets the
 * over-limit notice be proved: a notice that only appears on a day nobody has
 * could not be shown to disappear.
 *
 * The statuses are chosen so the desk has a free slot and a taken one for every
 * service: the schedule has three bookings to add up, the offered-slot promise
 * has a taken slot to be wrong about, and the day's total is 900 + 450 + 1200.
 *
 * @type {import('./scenario.mjs').BookingService[]}
 */
export const BOOKING_SERVICES = [
  {
    id: 'consult',
    name: 'Consultation',
    nameTh: 'ปรึกษา',
    price: 900,
    slots: [
      { time: '09:00', status: 'taken' },
      { time: '10:30', status: 'free' },
      { time: '14:00', status: 'free' },
    ],
  },
  {
    id: 'checkup',
    name: 'Check-up',
    nameTh: 'ตรวจสุขภาพ',
    price: 450,
    slots: [
      { time: '09:00', status: 'taken' },
      { time: '10:30', status: 'free' },
    ],
  },
  {
    id: 'vaccine',
    name: 'Vaccination',
    nameTh: 'วัคซีน',
    price: 1200,
    slots: [
      { time: '09:00', status: 'taken' },
      { time: '11:00', status: 'free' },
    ],
  },
]

/**
 * The desk's **rules** — the day's limit, in bookings.
 *
 * A day may hold this many bookings. The number belongs to the **scenario**
 * (M9-T3): a level's desk has its own limit, and the desk nobody armed has the
 * limit below.
 */
export const BOOKING_RULES = { maxPerDay: 2 }

/**
 * The **key** of a slot — the time without its colon.
 *
 * The desk prints its slots as times ("09:00"), and an element's id cannot
 * hold a colon, so the id is built from the time without it. One rule, one
 * place: two pages that show the same slot must give it the same id.
 *
 * @param {string} time
 * @returns {string}
 */
export function slotKey(time) {
  return time.replace(/[^a-z0-9]/gi, '')
}

/**
 * The desk's **rules** — the day's limit.
 *
 * A world is **one** app (M9-T18), so the desk's rules are the desk
 * scenario's rules — and the shop's rules are the shop's. The narrowing is
 * written once, here, and it **refuses** a world that is not a desk's rather
 * than reading a limit out of a shop's postage rule.
 *
 * @param {import('./server.mjs').World} world
 * @returns {import('./scenario.mjs').BookingRules}
 */
function bookingRules(world) {
  const scenario = world.scenario
  if (!('app' in scenario) || scenario.app !== 'booking') {
    throw new Error(`the world ${world.id} is not a booking desk`)
  }
  return scenario.rules
}

/**
 * The day's **limit** — how many bookings the desk takes.
 *
 * @param {import('./server.mjs').World} world
 * @returns {number}
 */
export function bookingLimit(world) {
  return bookingRules(world).maxPerDay
}

/**
 * The bookings the day holds — every taken slot, with the service it belongs to.
 *
 * The world's **own** services are read, not the scenario's: a booking changes
 * the world (the slot becomes taken), and the schedule has to show what the
 * world now holds.
 *
 * @param {import('./server.mjs').World} world
 * @returns {{service: import('./scenario.mjs').BookingService, time: string}[]}
 */
export function takenSlots(world) {
  /** @type {{service: import('./scenario.mjs').BookingService, time: string}[]} */
  const bookings = []
  for (const service of world.services) {
    for (const slot of service.slots) {
      if (slot.status === 'taken') bookings.push({ service, time: slot.time })
    }
  }
  return bookings
}

/**
 * The day's **total** — the sum of the prices of the bookings it lists.
 *
 * @param {import('./server.mjs').World} world
 * @returns {number}
 */
export function scheduleTotal(world) {
  const bookings = takenSlots(world)
  const armed = world.scenario.armedFaults
  if (isBookingDefectEnabled('schedule-total-skips-the-last-booking', armed)) {
    // seam: schedule-total-skips-the-last-booking — the total adds up every
    // booking but the last one, so the day is short by one price.
    return bookings
      .slice(0, -1)
      .reduce((sum, booking) => sum + booking.service.price, 0)
  }
  return bookings.reduce((sum, booking) => sum + booking.service.price, 0)
}

/**
 * The slots a service **offers** — the ones that are still free.
 *
 * A service may only be booked at a slot nobody has taken, so the slots it
 * offers are the free ones. The taken slots are not gone — the day's
 * availability page shows them — they are simply not on offer.
 *
 * @param {import('./server.mjs').World} world
 * @param {import('./scenario.mjs').BookingService} service
 * @returns {import('./scenario.mjs').BookingSlot[]}
 */
export function offeredSlots(world, service) {
  const armed = world.scenario.armedFaults
  if (isBookingDefectEnabled('taken-slot-is-still-offered', armed)) {
    // seam: taken-slot-is-still-offered — the slots that have already been
    // taken are offered as well, so a booking can be made twice for the same
    // time.
    return [...service.slots]
  }
  return service.slots.filter((slot) => slot.status === 'free')
}

/**
 * The name a book control announces.
 *
 * The words painted on the button are "Book" whether the desk is broken or not;
 * the **name** is the attribute, and it is the name that tells a screen reader
 * — or a tester acting by name — which service the control books.
 *
 * @param {import('./server.mjs').World} world
 * @param {import('./scenario.mjs').BookingService} service
 * @returns {string}
 */
export function bookLabel(world, service) {
  if (isBookingDefectEnabled('book-controls-share-accessible-name', world.scenario.armedFaults)) {
    // seam: book-controls-share-accessible-name — every service announces only
    // "Book", so acting by name hits the wrong service.
    return 'Book'
  }
  return `Book ${service.name}`
}

/**
 * Does the desk say that the day is over its limit?
 *
 * The notice is the desk's own word, and it is printed only when the day
 * really is over — and the day really is over when the number of **bookings**
 * is above the limit, so the page never contradicts itself.
 *
 * @param {import('./server.mjs').World} world
 * @returns {boolean}
 */
export function showsOverLimit(world) {
  if (takenSlots(world).length <= bookingLimit(world)) return false
  // seam: over-the-limit-day-is-not-reported — the desk says nothing about a
  // day that is over its limit.
  return !isBookingDefectEnabled('over-the-limit-day-is-not-reported', world.scenario.armedFaults)
}

/**
 * Book a service at a slot — the desk's own operation.
 *
 * The slot has to be free: a booking of a taken slot is refused, because the
 * desk does not double-book. (The defect above is the desk **offering** a
 * taken slot; this is the desk refusing to take it.)
 *
 * @param {import('./server.mjs').World} world
 * @param {string} serviceId
 * @param {string} time
 * @returns {boolean} whether the booking was made
 */
export function bookService(world, serviceId, time) {
  const service = world.services.find((candidate) => candidate.id === serviceId)
  if (service === undefined) return false
  const slot = service.slots.find((candidate) => candidate.time === time)
  if (slot === undefined) return false
  if (slot.status !== 'free') return false
  slot.status = 'taken'
  return true
}

/**
 * One word of a part.
 *
 * The catalogue says which words a part has, so a word asked for by name is
 * there — and if it is not, that is a mistake in the code, and it says so
 * instead of printing "undefined" on the page.
 *
 * @param {Record<string, string>} words
 * @param {string} slot
 * @returns {string}
 */
function word(words, slot) {
  const value = words[slot]
  if (value === undefined) throw new Error(`the booking desk has no word called "${slot}"`)
  return value
}

/**
 * The desk's own name, as this world's desk prints it.
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function bookingName(world) {
  return word(bookingCopyFor(world.content, 'booking'), 'name')
}

/**
 * The services page — what the desk books, and what it costs.
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function renderServices(world) {
  const words = bookingCopyFor(world.content, 'services')
  const cards = world.services.map((service) => serviceCard(world, service)).join('\n')
  const body = `
<h1 id="services-heading">${esc(words.heading)}</h1>
<p class="th">${esc(words.subtitle)}</p>
<div class="grid">
${cards}
</div>`
  return bookingLayout({ title: word(words, 'heading'), body, deskName: bookingName(world) })
}

/**
 * One service on the services page.
 *
 * @param {import('./server.mjs').World} world
 * @param {import('./scenario.mjs').BookingService} service
 * @returns {string}
 */
function serviceCard(world, service) {
  const free = offeredSlots(world, service)
  const bookable = free[0]
  const control =
    bookable === undefined
      ? `<p class="muted" id="service-${esc(service.id)}-full">No free slot</p>`
      : `<form method="post" action="/booking/create">
    <input type="hidden" name="serviceId" value="${esc(service.id)}">
    <input type="hidden" name="time" value="${esc(bookable.time)}">
    <button type="submit" aria-label="${esc(bookLabel(world, service))}">Book</button>
  </form>`
  return `
<div class="card" id="service-card-${esc(service.id)}">
  <h2 style="margin-top:0">${esc(service.name)}</h2>
  <p class="th" style="margin:0 0 8px">${esc(service.nameTh)}</p>
  <p style="margin:0 0 8px">Price: <span id="service-${esc(service.id)}-price">${service.price}</span></p>
  ${control}
</div>`
}

/**
 * One service's own page — the slots it may still be booked at.
 *
 * @param {import('./server.mjs').World} world
 * @param {import('./scenario.mjs').BookingService} service
 * @returns {string}
 */
export function renderService(world, service) {
  const words = bookingCopyFor(world.content, 'service')
  const offered = offeredSlots(world, service)
  const slots =
    offered.length === 0
      ? `<p class="muted" id="service-slots-empty">${esc(words.slotsHeading)}: none</p>`
      : `<ul id="service-slots">${offered
          .map(
            (slot) =>
              `<li id="service-slot-${esc(slotKey(slot.time))}">${esc(slot.time)}</li>`,
          )
          .join('')}</ul>`
  const body = `
<h1 id="service-heading">${esc(service.name)}</h1>
<p class="th">${esc(words.subtitle)}</p>
<p>Price: <span id="service-price">${service.price}</span></p>
<h2 id="service-slots-heading">${esc(words.slotsHeading)}</h2>
${slots}`
  return bookingLayout({
    title: service.name,
    body,
    deskName: bookingName(world),
  })
}

/**
 * The schedule — the day's bookings, their prices and the day's total.
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function renderSchedule(world) {
  const words = bookingCopyFor(world.content, 'schedule')
  const bookings = takenSlots(world)
  const rows = bookings
    .map(
      (booking) =>
        `    <tr><td>${esc(booking.service.name)}</td><td>${esc(booking.time)}</td><td class="num" id="schedule-line-${esc(booking.service.id)}-${esc(slotKey(booking.time))}-price">${booking.service.price}</td></tr>`,
    )
    .join('\n')
  const total = scheduleTotal(world)
  const limit = bookingLimit(world)
  const notice = showsOverLimit(world)
    ? `<div class="notice" id="schedule-over-limit">Over the limit: ${bookings.length} bookings against a limit of ${limit}</div>`
    : ''
  const body = `
<h1 id="schedule-heading">${esc(words.heading)}</h1>
<p class="th">${esc(words.subtitle)}</p>
<table>
  <thead><tr><th>Service</th><th>Slot</th><th class="num">Price</th></tr></thead>
  <tbody>
${rows}
  </tbody>
  <tfoot>
    <tr class="total"><th>Total</th><td class="num" id="schedule-total">${total}</td></tr>
    <tr><th>Limit</th><td class="num" id="schedule-limit">${limit}</td></tr>
  </tfoot>
</table>
${notice}`
  return bookingLayout({
    title: word(words, 'heading'),
    body,
    deskName: bookingName(world),
  })
}

/**
 * The day's availability — every slot of every service, and its state.
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function renderSlots(world) {
  const words = bookingCopyFor(world.content, 'slots')
  const rows = []
  for (const service of world.services) {
    for (const slot of service.slots) {
      rows.push(
        `    <tr><td>${esc(service.name)}</td><td>${esc(slot.time)}</td><td id="slot-${esc(service.id)}-${esc(slotKey(slot.time))}-status">${esc(slot.status === 'taken' ? 'Taken' : 'Free')}</td></tr>`,
      )
    }
  }
  const body = `
<h1 id="slots-heading">${esc(words.heading)}</h1>
<p class="th">${esc(words.subtitle)}</p>
${
  rows.length === 0
    ? `<p class="muted" id="slots-empty">${esc(words.emptyTh)}</p>`
    : `<table>
  <thead><tr><th>Service</th><th>Slot</th><th>Status</th></tr></thead>
  <tbody>
${rows.join('\n')}
  </tbody>
</table>`
}`
  return bookingLayout({
    title: word(words, 'heading'),
    body,
    deskName: bookingName(world),
  })
}

/**
 * The desk's "there is nothing here" page.
 *
 * The **same** words for every page the desk does not have — a path and a
 * service are two different questions and one honest answer: there is nothing at
 * that address. (D-091: the room's 404 answers for all four kinds with one
 * true sentence, and says nothing about existence or ownership.)
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function renderNotFound(world) {
  const body = `
<h1>Not found</h1>
<p class="th">ไม่พบหน้าที่ต้องการ</p>
<p>There is nothing to show for that id here.</p>`
  return bookingLayout({ title: 'Not found', body, deskName: bookingName(world) })
}
