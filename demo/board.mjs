/**
 * The **task board** — the demo's second app (D-085, M9-T18).
 *
 * ## What this file is
 *
 * The board is a **project under test**: a to-do board with a board of cards,
 * a card for each task, a sprint that adds the tasks' points up, and a filter
 * that narrows the board by status. It is served by the same store, in the
 * same process, as the shop — and a world is **one** app: the store's router
 * hands a board world to this module and a shop world to the shop's handlers,
 * and each app's routes 404 in the other's world.
 *
 * ## Why the board is not the shop with different words
 *
 * The two apps have **different pages, different content and different
 * faults**. The shop sells things and has a basket; the board has tasks and a
 * sprint, and it has no basket at all. So the board brings its own:
 *
 * - its **tasks** — the cards on the board, with their points and their
 *   status;
 * - its **rules** — the sprint's capacity;
 * - its **faults** — its own registry (`board-defects.mjs`);
 * - its **words** — its own copy catalogue (`board-pages.mjs`).
 *
 * ## The seams
 *
 * Every defect of the board is injected at a **named seam** in this file —
 * one line, marked `// seam: <id>` — and nowhere else. The board is correct
 * except where a fault is armed, and the armed fault comes from the world's
 * scenario (M9-T3), so a level is the board with **one** fault switched on.
 */

import { isBoardDefectEnabled } from './board-defects.mjs'
import { boardCopyFor } from './board-pages.mjs'
import { boardLayout, esc } from './render.mjs'

/**
 * The board's **statuses**, in the order a move walks them.
 *
 * A move takes a task to the next status and the last one round again, so a
 * card can be walked the whole way round the board.
 *
 * The three names are written as a **tuple**, so a status is one of them and
 * not merely a string that happens to be spelled like one: a card that moved
 * to a status the board does not have would be a card the board cannot show.
 *
 * @type {readonly ['todo', 'doing', 'done']}
 */
export const BOARD_STATUSES = ['todo', 'doing', 'done']

/** What the board calls each status. */
/** @type {Record<string, string>} */
const BOARD_STATUS_LABELS = {
  todo: 'To do',
  doing: 'In progress',
  done: 'Done',
}

/**
 * Is this one of the board's statuses?
 *
 * The board's statuses are a closed list of three names, and a filter asked
 * for a status that is not one of them has no answer — it is not another
 * board, it is nothing.
 *
 * @param {string} status
 * @returns {boolean}
 */
export function isBoardStatus(status) {
  return (/** @type {readonly string[]} */ (BOARD_STATUSES)).includes(status)
}

/**
 * The board's **rules** — the sprint's capacity, in story points.
 *
 * A sprint may not carry more than this many points. The number belongs to
 * the **scenario** (M9-T3): a level's board has its own capacity, and the
 * board nobody armed has the capacity below.
 */
export const BOARD_RULES = { capacity: 4 }

/**
 * The board's **tasks** — the board of today.
 *
 * Three tasks of three, two and five points, so the sprint adds up to ten
 * against a capacity of four: the board is **over its capacity** from the
 * start, which is what lets the over-capacity notice be proved (a notice that
 * only appears on a board nobody has cannot be shown to disappear).
 *
 * The statuses are chosen so the board has one task in each column: the
 * sprint's total is ten, the over-capacity notice appears, and the Done
 * filter has exactly one task to list.
 *
 * @type {import('./scenario.mjs').BoardTask[]}
 */
export const BOARD_TASKS = [
  {
    id: 'sign-in-form',
    title: 'Sign-in form',
    titleTh: 'ฟอร์มเข้าสู่ระบบ',
    points: 3,
    status: 'doing',
    assignee: 'ada',
  },
  {
    id: 'invoice-export',
    title: 'Invoice export',
    titleTh: 'ส่งออกใบแจ้งหนี้',
    points: 2,
    status: 'todo',
    assignee: 'grace',
  },
  {
    id: 'release-notes',
    title: 'Release notes',
    titleTh: 'บันทึกการเปลี่ยนแปลง',
    points: 5,
    status: 'done',
    assignee: 'ada',
  },
]

/**
 * What the board calls a status.
 *
 * @param {string} status
 * @returns {string}
 */
export function boardStatusLabel(status) {
  const label = BOARD_STATUS_LABELS[status]
  if (label === undefined) return status
  return label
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
  if (value === undefined) throw new Error(`the board has no word called "${slot}"`)
  return value
}

/**
 * The board's own name, as this world's board prints it.
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function boardName(world) {
  return word(boardCopyFor(world.content, 'task-board'), 'name')
}

/**
 * The sprint's **total** — the sum of the points of the tasks it lists.
 *
 * @param {import('./server.mjs').World} world
 * @returns {number}
 */
export function sprintTotal(world) {
  const armed = world.scenario.armedFaults
  if (isBoardDefectEnabled('sprint-total-counts-finished-work', armed)) {
    // seam: sprint-total-counts-finished-work — the total adds up only the
    // tasks that are done, so the open work is left out of it.
    return world.tasks
      .filter((task) => task.status === 'done')
      .reduce((sum, task) => sum + task.points, 0)
  }
  return world.tasks.reduce((sum, task) => sum + task.points, 0)
}

/**
 * The board's **rules** — the sprint's capacity.
 *
 * A world is **one** app (M9-T18), so the board's rules are the board
 * scenario's rules — and the shop's rules are the shop's. The narrowing is
 * written once, here, and it **refuses** a world that is not a board's rather
 * than reading a capacity out of a shop's postage rule.
 *
 * @param {import('./server.mjs').World} world
 * @returns {import('./scenario.mjs').BoardRules}
 */
function boardRules(world) {
  const scenario = world.scenario
  if (!('app' in scenario) || scenario.app !== 'task-board') {
    throw new Error(`the world ${world.id} is not a task board`)
  }
  return scenario.rules
}

/**
 * The sprint's **capacity** — how many points it may carry.
 *
 * @param {import('./server.mjs').World} world
 * @returns {number}
 */
export function boardCapacity(world) {
  return boardRules(world).capacity
}

/**
 * Does the board say that the sprint is over its capacity?
 *
 * The notice is the board's own word, and it is printed only when the sprint
 * really is over — and the sprint really is over when the **printed total**
 * is over the capacity, so the page never contradicts itself.
 *
 * @param {import('./server.mjs').World} world
 * @returns {boolean}
 */
export function showsOverCapacity(world) {
  if (sprintTotal(world) <= boardCapacity(world)) return false
  // seam: sprint-over-capacity-is-not-reported — the board says nothing about
  // a sprint that is over its capacity.
  return !isBoardDefectEnabled('sprint-over-capacity-is-not-reported', world.scenario.armedFaults)
}

/**
 * The tasks a filter lists.
 *
 * @param {import('./server.mjs').World} world
 * @param {string} status
 * @returns {import('./server.mjs').World['tasks']}
 */
export function filteredTasks(world, status) {
  const armed = world.scenario.armedFaults
  if (status === 'done' && isBoardDefectEnabled('done-filter-shows-open-tasks', armed)) {
    // seam: done-filter-shows-open-tasks — the Done filter keeps the open
    // tasks as well as the done ones.
    return [...world.tasks]
  }
  return world.tasks.filter((task) => task.status === status)
}

/**
 * The name a move control announces.
 *
 * The words painted on the button are "Move" whether the board is broken or
 * not; the **name** is the attribute, and it is the name that tells a screen
 * reader — or a tester acting by name — which card the control moves.
 *
 * @param {import('./server.mjs').World} world
 * @param {import('./server.mjs').World['tasks'][number]} task
 * @returns {string}
 */
export function moveLabel(world, task) {
  if (isBoardDefectEnabled('move-controls-share-accessible-name', world.scenario.armedFaults)) {
    // seam: move-controls-share-accessible-name — every card announces only
    // "Move", so acting by name hits the wrong card.
    return 'Move'
  }
  return `Move ${task.title}`
}

/**
 * Move a task to the next status.
 *
 * @param {import('./server.mjs').World} world
 * @param {string} taskId
 * @returns {boolean}  whether the board had that task
 */
export function moveTask(world, taskId) {
  const task = world.tasks.find((candidate) => candidate.id === taskId)
  if (!task) return false
  const index = BOARD_STATUSES.indexOf(task.status)
  task.status = BOARD_STATUSES[(index + 1) % BOARD_STATUSES.length] ?? BOARD_STATUSES[0]
  return true
}

/**
 * The board's page — every card, and the control that moves it.
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function renderBoard(world) {
  const words = boardCopyFor(world.content, 'board')
  const cards = world.tasks.map((task) => boardCard(world, task)).join('\n')
  const body = `
<h1 id="board-heading">${esc(words.heading)}</h1>
<p class="th">${esc(words.subtitle)}</p>
<div class="grid">
${cards}
</div>`
  return boardLayout({ title: word(words, 'heading'), body, boardName: boardName(world) })
}

/**
 * One card on the board.
 *
 * @param {import('./server.mjs').World} world
 * @param {import('./server.mjs').World['tasks'][number]} task
 * @returns {string}
 */
function boardCard(world, task) {
  return `
<div class="card" id="board-card-${esc(task.id)}">
  <h2 style="margin-top:0">${esc(task.title)}</h2>
  <p class="th" style="margin:0 0 8px">${esc(task.titleTh)}</p>
  <p class="muted" style="margin:0 0 8px">Points: <span id="board-task-${esc(task.id)}-points">${task.points}</span></p>
  <p class="muted" style="margin:0 0 8px">Status: ${esc(boardStatusLabel(task.status))}</p>
  <p class="muted" style="margin:0">Assignee: ${esc(task.assignee)}</p>
  <form method="post" action="/board/move">
    <input type="hidden" name="taskId" value="${esc(task.id)}">
    <button type="submit" aria-label="${esc(moveLabel(world, task))}">Move</button>
  </form>
</div>`
}

/**
 * One task's own page.
 *
 * @param {import('./server.mjs').World} world
 * @param {import('./server.mjs').World['tasks'][number]} task
 * @returns {string}
 */
export function renderTaskPage(world, task) {
  const words = boardCopyFor(world.content, 'card')
  const body = `
<h1 id="card-heading">${esc(words.heading)}</h1>
<p class="th">${esc(words.subtitle)}</p>
<h2 id="card-title">${esc(task.title)}</h2>
<p class="th" style="margin:0 0 8px">${esc(task.titleTh)}</p>
<p>Points: <span id="task-${esc(task.id)}-points">${task.points}</span></p>
<p>Status: ${esc(boardStatusLabel(task.status))}</p>
<p>Assignee: ${esc(task.assignee)}</p>`
  return boardLayout({ title: task.title, body, boardName: boardName(world) })
}

/**
 * The sprint — the tasks it lists, their points, the total and the capacity.
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function renderSprint(world) {
  const words = boardCopyFor(world.content, 'sprint')
  const total = sprintTotal(world)
  const capacity = boardCapacity(world)
  const rows = world.tasks
    .map(
      (task) =>
        `    <tr><td>${esc(task.title)}</td><td class="num" id="sprint-task-${esc(task.id)}-points">${task.points}</td></tr>`,
    )
    .join('\n')
  const notice = showsOverCapacity(world)
    ? `<div class="notice" id="sprint-over-capacity">Over capacity: ${total} points against a capacity of ${capacity}</div>`
    : ''
  const body = `
<h1 id="sprint-heading">${esc(words.heading)}</h1>
<p class="th">${esc(words.subtitle)}</p>
<table>
  <thead><tr><th>Task</th><th class="num">Points</th></tr></thead>
  <tbody>
${rows}
  </tbody>
  <tfoot>
    <tr class="total"><th>Total points</th><td class="num" id="sprint-total">${total}</td></tr>
    <tr><th>Capacity</th><td class="num" id="sprint-capacity">${capacity}</td></tr>
  </tfoot>
</table>
${notice}`
  return boardLayout({ title: word(words, 'heading'), body, boardName: boardName(world) })
}

/**
 * The filter — the tasks with one status.
 *
 * @param {import('./server.mjs').World} world
 * @param {string} status
 * @returns {string}
 */
export function renderFilter(world, status) {
  const words = boardCopyFor(world.content, 'filter')
  const tasks = filteredTasks(world, status)
  const list =
    tasks.length === 0
      ? `<p class="muted" id="filter-empty">${esc(words.emptyTh)}</p>`
      : `<ul id="filter-list">${tasks
          .map((task) => `<li id="filter-task-${esc(task.id)}">${esc(task.title)}</li>`)
          .join('')}</ul>`
  const body = `
<h1 id="filter-heading">${esc(words.heading)}</h1>
<p class="muted">Status: ${esc(boardStatusLabel(status))}</p>
${list}`
  return boardLayout({ title: word(words, 'heading'), body, boardName: boardName(world) })
}

/**
 * The board's "there is nothing here" page.
 *
 * The **same** words for every page the board does not have — a path, a task
 * and a filter are three different questions and one honest answer: there is
 * nothing at that address. (D-091: the room's 404 answers for all four kinds
 * with one true sentence, and says nothing about existence or ownership.)
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function renderNotFound(world) {
  const body = `
<h1>Not found</h1>
<p class="th">ไม่พบหน้าที่ต้องการ</p>
<p>There is nothing to show for that id here.</p>`
  return boardLayout({ title: 'Not found', body, boardName: boardName(world) })
}
