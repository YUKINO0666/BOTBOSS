/**
 * The **helpdesk** — the demo's fourth app (D-085, M9-T19).
 *
 * ## What this file is
 *
 * The helpdesk is a **project under test**: a desk of people, where tickets arrive, wait their
 * turn and are answered. It is served by the same store, in the same process, as the shop, the board
 * and the booking desk — and a world is **one** app: the store's router hands a helpdesk world to
 * this module and a shop world to the shop's handlers, and each app's routes 404 in the other's
 * world.
 *
 * ## Why the helpdesk is not the board with different words
 *
 * The apps have **different pages, different content and different faults**. The board counts story
 * points against a capacity; the desk counts appointments against a daily limit; the helpdesk
 * counts **tickets** and **agents** — what is waiting, who is handling it, and what the day looked
 * like. So the helpdesk brings its own:
 *
 * - its **tickets** — what is waiting, how urgent it is, who raised it and who is handling it;
 * - its **rules** — how many open tickets one agent may hold;
 * - its **faults** — its own registry (`helpdesk-defects.mjs`);
 * - its **words** — its own copy catalogue (`helpdesk-pages.mjs`).
 *
 * ## The seams
 *
 * Every defect of the helpdesk is injected at a **named seam** in this file — one line, marked
 * `// seam: <id>` — and nowhere else. The helpdesk is correct except where a fault is armed, and
 * the armed fault comes from the world's scenario (M9-T3), so a level is the helpdesk with **one**
 * fault switched on.
 */

import { isHelpdeskDefectEnabled } from './helpdesk-defects.mjs'
import { helpdeskCopyFor } from './helpdesk-pages.mjs'
import { helpdeskLayout, esc } from './render.mjs'

/**
 * The helpdesk's **tickets** — the helpdesk of today.
 *
 * Six tickets, four of them open and two closed. The four open ones are grouped **two high, one
 * normal, one low**, so the queue has three groups whose counts add up to a total that is worth
 * checking — and **Grace holds three of them**, which is over the desk's limit of two, so the
 * over-limit notice is there to be found.
 *
 * The statuses are chosen so every fault has something to be wrong about: there is a closed ticket
 * to be shown as open, an open ticket to lose its handler, a queue with a group to leave out, a
 * report with a line to drop, and an agent over the limit.
 *
 * @type {import('./scenario.mjs').HelpdeskTicket[]}
 */
export const HELPDESK_TICKETS = [
  {
    id: 't-1024',
    title: 'Cannot sign in',
    titleTh: 'เข้าสู่ระบบไม่ได้',
    priority: 'high',
    status: 'open',
    customer: 'Nadia',
    assignee: 'Grace',
  },
  {
    id: 't-1025',
    title: 'Invoice is wrong',
    titleTh: 'ใบแจ้งหนี้ผิด',
    priority: 'normal',
    status: 'open',
    customer: 'Ploy',
    assignee: 'Grace',
  },
  {
    id: 't-1026',
    title: 'Where is my parcel',
    titleTh: 'พัสดุอยู่ไหน',
    priority: 'low',
    status: 'open',
    customer: 'Somchai',
    assignee: 'Beam',
  },
  {
    id: 't-1027',
    title: 'Refund not received',
    titleTh: 'ยังไม่ได้รับเงินคืน',
    priority: 'high',
    status: 'open',
    customer: 'Mali',
    assignee: 'Grace',
  },
  {
    id: 't-1028',
    title: 'Password reset fails',
    titleTh: 'ตั้งรหัสผ่านใหม่ไม่ได้',
    priority: 'normal',
    status: 'closed',
    customer: 'Ploy',
    assignee: 'Nok',
  },
  {
    id: 't-1029',
    title: 'Cannot download the receipt',
    titleTh: 'ดาวน์โหลดใบเสร็จไม่ได้',
    priority: 'low',
    status: 'closed',
    customer: 'Fah',
    assignee: 'Nok',
  },
]

/**
 * The helpdesk's **rules** — how many open tickets one agent may hold.
 *
 * The number belongs to the **scenario** (M9-T3): a level's helpdesk has its own limit, and the
 * helpdesk nobody armed has the limit below.
 */
export const HELPDESK_RULES = { maxOpenPerAgent: 2 }

/**
 * The **priorities**, in the order the queue lists them — the busiest first.
 *
 * One list, one place: the queue's groups, the queue's counts and the group's order all come from
 * here, so a group cannot be counted in one place and left out of another.
 *
 * @type {readonly import('./scenario.mjs').HelpdeskPriority[]}
 */
export const HELPDESK_PRIORITY_ORDER = ['high', 'normal', 'low']

/**
 * The helpdesk's **rules** — the limit.
 *
 * A world is **one** app (M9-T18), so the helpdesk's rules are the helpdesk scenario's rules — and
 * the shop's rules are the shop's. The narrowing is written once, here, and it **refuses** a world
 * that is not a helpdesk's rather than reading a limit out of a shop's tax rule.
 *
 * @param {import('./server.mjs').World} world
 * @returns {import('./scenario.mjs').HelpdeskRules}
 */
function helpdeskRules(world) {
  const scenario = world.scenario
  if (!('app' in scenario) || scenario.app !== 'helpdesk') {
    throw new Error(`the world ${world.id} is not a help desk`)
  }
  return scenario.rules
}

/**
 * The helpdesk's **limit** — how many open tickets one agent may hold.
 *
 * @param {import('./server.mjs').World} world
 * @returns {number}
 */
export function helpdeskLimit(world) {
  return helpdeskRules(world).maxOpenPerAgent
}

/**
 * The tickets the desk holds — every one of them.
 *
 * The world's **own** tickets are read, not the scenario's: a reply changes the world (the ticket
 * gains a reply), and the pages have to show what the world now holds.
 *
 * @param {import('./server.mjs').World} world
 * @returns {import('./scenario.mjs').HelpdeskTicket[]}
 */
export function allTickets(world) {
  return world.tickets
}

/**
 * The tickets that are **waiting** — the open ones.
 *
 * @param {import('./server.mjs').World} world
 * @returns {import('./scenario.mjs').HelpdeskTicket[]}
 */
export function waitingTickets(world) {
  return world.tickets.filter((ticket) => ticket.status === 'open')
}

/**
 * The **state** the desk prints beside a ticket.
 *
 * The state is the desk's own word, and a closed ticket says so — the defect below is the desk
 * saying "Open" about a ticket that was closed.
 *
 * @param {import('./server.mjs').World} world
 * @param {import('./scenario.mjs').HelpdeskTicket} ticket
 * @returns {string}
 */
export function ticketState(world, ticket) {
  if (isHelpdeskDefectEnabled('a-closed-ticket-is-still-open', world.scenario.armedFaults)) {
    // seam: a-closed-ticket-is-still-open — every ticket is shown as open, so a
    // ticket that was closed still looks like it is being worked on.
    return 'Open'
  }
  return ticket.status === 'closed' ? 'Closed' : 'Open'
}

/**
 * The waiting tickets of one **priority**.
 *
 * @param {import('./server.mjs').World} world
 * @param {import('./scenario.mjs').HelpdeskPriority} priority
 * @returns {import('./scenario.mjs').HelpdeskTicket[]}
 */
export function queueGroup(world, priority) {
  return waitingTickets(world).filter((ticket) => ticket.priority === priority)
}

/**
 * The **count** of the waiting tickets of one priority.
 *
 * @param {import('./server.mjs').World} world
 * @param {import('./scenario.mjs').HelpdeskPriority} priority
 * @returns {number}
 */
export function queueGroupCount(world, priority) {
  return queueGroup(world, priority).length
}

/**
 * The queue's **total** — the count of every ticket that is waiting.
 *
 * @param {import('./server.mjs').World} world
 * @returns {number}
 */
export function queueTotal(world) {
  const groups = HELPDESK_PRIORITY_ORDER.map((priority) => queueGroupCount(world, priority))
  if (isHelpdeskDefectEnabled('queue-count-misses-the-last-group', world.scenario.armedFaults)) {
    // seam: queue-count-misses-the-last-group — the total adds up every group
    // but the last one, so the queue is short by the tickets waiting in it.
    return groups.slice(0, -1).reduce((sum, count) => sum + count, 0)
  }
  return groups.reduce((sum, count) => sum + count, 0)
}

/**
 * The agents holding **too many** open tickets — and by how much.
 *
 * The limit is the helpdesk's own rule, and it is compared against the desk's own numbers: the
 * open tickets it holds, and the limit it was given.
 *
 * @param {import('./server.mjs').World} world
 * @returns {{agent: string, open: number}[]}
 */
export function overloadedAgents(world) {
  const limit = helpdeskLimit(world)
  /** @type {Map<string, number>} */
  const open = new Map()
  for (const ticket of waitingTickets(world)) {
    open.set(ticket.assignee, (open.get(ticket.assignee) ?? 0) + 1)
  }
  return [...open.entries()]
    .filter(([, count]) => count > limit)
    .map(([agent, count]) => ({ agent, open: count }))
}

/**
 * Does the desk say that an agent is over the limit?
 *
 * @param {import('./server.mjs').World} world
 * @returns {boolean}
 */
export function showsOverLimit(world) {
  if (overloadedAgents(world).length === 0) return false
  // seam: the-queue-does-not-say-when-an-agent-is-over-the-limit — the queue is
  // over the desk's limit and the page prints no notice about it.
  return !isHelpdeskDefectEnabled(
    'the-queue-does-not-say-when-an-agent-is-over-the-limit',
    world.scenario.armedFaults,
  )
}

/**
 * The number of **replies** a ticket has had.
 *
 * @param {import('./server.mjs').World} world
 * @param {string} ticketId
 * @returns {number}
 */
export function replyCount(world, ticketId) {
  return world.replies[ticketId] ?? 0
}

/**
 * Answer a ticket — the helpdesk's own operation.
 *
 * A reply is counted on the ticket, and the ticket is **closed** when it is
 * answered: the desk answers what it was asked and the work is done.
 *
 * @param {import('./server.mjs').World} world
 * @param {string} ticketId
 * @returns {boolean} whether the ticket was answered
 */
export function replyToTicket(world, ticketId) {
  const ticket = world.tickets.find((candidate) => candidate.id === ticketId)
  if (ticket === undefined) return false
  world.replies[ticketId] = replyCount(world, ticketId) + 1
  ticket.status = 'closed'
  return true
}

/**
 * One word of a part.
 *
 * The catalogue says which words a part has, so a word asked for by name is there — and if it is
 * not, that is a mistake in the code, and it says so instead of printing "undefined" on the page.
 *
 * @param {Record<string, string>} words
 * @param {string} slot
 * @returns {string}
 */
function word(words, slot) {
  const value = words[slot]
  if (value === undefined) throw new Error(`the help desk has no word called "${slot}"`)
  return value
}

/**
 * The helpdesk's own name, as this world's desk prints it.
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function helpdeskName(world) {
  return word(helpdeskCopyFor(world.content, 'helpdesk'), 'name')
}

/**
 * The priority, as the desk prints it.
 *
 * @param {import('./scenario.mjs').HelpdeskPriority} priority
 * @returns {string}
 */
function priorityWord(priority) {
  if (priority === 'high') return 'High'
  if (priority === 'normal') return 'Normal'
  return 'Low'
}

/**
 * The list of tickets — every ticket the desk holds, and the state it is in.
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function renderTickets(world) {
  const words = helpdeskCopyFor(world.content, 'tickets')
  const rows = allTickets(world)
    .map(
      (ticket) => `    <tr id="ticket-row-${esc(ticket.id)}">
      <td><a id="ticket-link-${esc(ticket.id)}" href="/ticket/${esc(ticket.id)}">${esc(ticket.title)}</a></td>
      <td id="ticket-priority-${esc(ticket.id)}">${priorityWord(ticket.priority)}</td>
      <td id="ticket-status-${esc(ticket.id)}">${esc(ticketState(world, ticket))}</td>
      <td id="ticket-agent-${esc(ticket.id)}">${esc(ticket.assignee)}</td>
    </tr>`,
    )
    .join('\n')
  const body = `
<h1 id="tickets-heading">${esc(words.heading)}</h1>
<p class="th">${esc(words.subtitle)}</p>
<table>
  <thead><tr><th>Ticket</th><th>Priority</th><th>State</th><th>Agent</th></tr></thead>
  <tbody>
${rows}
  </tbody>
</table>`
  return helpdeskLayout({ title: word(words, 'heading'), body, deskName: helpdeskName(world) })
}

/**
 * One ticket's own page — who raised it, who is handling it, and the reply.
 *
 * @param {import('./server.mjs').World} world
 * @param {import('./scenario.mjs').HelpdeskTicket} ticket
 * @returns {string}
 */
export function renderTicket(world, ticket) {
  const words = helpdeskCopyFor(world.content, 'ticket')
  const handler = isHelpdeskDefectEnabled(
    'the-ticket-page-does-not-say-who-handles-it',
    world.scenario.armedFaults,
  )
    ? ''
    : `  <p>Handled by: <span id="ticket-assignee-${esc(ticket.id)}">${esc(ticket.assignee)}</span></p>
`
  const body = `
<h1 id="ticket-heading">${esc(words.heading)}</h1>
<p class="th">${esc(words.subtitle)}</p>
<div class="card" id="ticket-${esc(ticket.id)}">
  <h2 style="margin-top:0" id="ticket-title-${esc(ticket.id)}">${esc(ticket.title)}</h2>
  <p class="th" style="margin:0 0 8px" id="ticket-title-th-${esc(ticket.id)}">${esc(ticket.titleTh)}</p>
  <p>Customer: <span id="ticket-customer-${esc(ticket.id)}">${esc(ticket.customer)}</span></p>
  <p>Priority: <span id="ticket-priority-${esc(ticket.id)}">${priorityWord(ticket.priority)}</span></p>
  <p>State: <span id="ticket-status-${esc(ticket.id)}">${esc(ticketState(world, ticket))}</span></p>
${handler}  <p>Replies: <span id="ticket-replies-${esc(ticket.id)}">${replyCount(world, ticket.id)}</span></p>
  <form method="post" action="/reply/create">
    <input type="hidden" name="ticketId" value="${esc(ticket.id)}">
    <button type="submit">Reply</button>
  </form>
</div>`
  return helpdeskLayout({
    title: word(words, 'heading'),
    body,
    deskName: helpdeskName(world),
  })
}

/**
 * The queue — the tickets that are waiting, grouped by priority.
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function renderQueue(world) {
  const words = helpdeskCopyFor(world.content, 'queue')
  const groups = HELPDESK_PRIORITY_ORDER.map((priority) => {
    const tickets = queueGroup(world, priority)
    const items = tickets
      .map(
        (ticket) =>
          `      <li id="queue-ticket-${esc(ticket.id)}"><a href="/ticket/${esc(ticket.id)}">${esc(ticket.title)}</a></li>`,
      )
      .join('\n')
    return `  <h2 id="queue-group-${priority}">${priorityWord(priority)}</h2>
  <p>Waiting: <span id="queue-count-${priority}">${tickets.length}</span></p>
  <ul id="queue-list-${priority}">
${items}
  </ul>`
  }).join('\n')
  const limit = helpdeskLimit(world)
  const over = overloadedAgents(world)
  const notice = showsOverLimit(world)
    ? `<div class="notice" id="queue-over-limit">${over
        .map((agent) => `${agent.agent} holds ${agent.open} open tickets against a limit of ${limit}`)
        .join('; ')}</div>`
    : ''
  const body = `
<h1 id="queue-heading">${esc(words.heading)}</h1>
<p class="th">${esc(words.subtitle)}</p>
${groups}
<p class="total">Total waiting: <span id="queue-total">${queueTotal(world)}</span></p>
${notice}`
  return helpdeskLayout({ title: word(words, 'heading'), body, deskName: helpdeskName(world) })
}

/**
 * The day's report — how many tickets were raised, how many are waiting and how many were closed.
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function renderReport(world) {
  const words = helpdeskCopyFor(world.content, 'report')
  const waiting = waitingTickets(world).length
  const closed = allTickets(world).filter((ticket) => ticket.status === 'closed').length
  const waitingRow = isHelpdeskDefectEnabled(
    'the-report-does-not-say-what-is-waiting',
    world.scenario.armedFaults,
  )
    ? ''
    : `  <tr><th>Waiting</th><td class="num" id="report-waiting">${waiting}</td></tr>
`
  const body = `
<h1 id="report-heading">${esc(words.heading)}</h1>
<p class="th">${esc(words.subtitle)}</p>
<table>
  <tbody>
  <tr><th>Raised</th><td class="num" id="report-raised">${allTickets(world).length}</td></tr>
${waitingRow}  <tr><th>Closed</th><td class="num" id="report-closed">${closed}</td></tr>
  </tbody>
</table>`
  return helpdeskLayout({ title: word(words, 'heading'), body, deskName: helpdeskName(world) })
}

/**
 * The desk's "there is nothing here" page.
 *
 * The **same** words for every page the desk does not have — a path and a ticket are two different
 * questions and one honest answer: there is nothing at that address. (D-091: the room's 404 answers
 * for all four kinds with one true sentence, and says nothing about existence or ownership.)
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function renderNotFound(world) {
  const body = `
<h1>Not found</h1>
<p class="th">ไม่พบหน้าที่ต้องการ</p>
<p>There is nothing to show for that id here.</p>`
  return helpdeskLayout({ title: 'Not found', body, deskName: helpdeskName(world) })
}
