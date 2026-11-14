/**
 * The shop's **active scenario** (M9-T3).
 *
 * ## What a scenario is
 *
 * A roguelike needs a new shop every run, and a new shop is not a new
 * *programme* — it is the same shop with **different numbers**: a different
 * catalogue, different prices of postage, a different tax rate, and **one
 * fault switched on** instead of the nine the demo ships with.
 *
 * So the shop stops carrying those numbers in its own code and reads them from
 * a **scenario**:
 *
 * - `products` — the catalogue this shop sells;
 * - `rules` — postage, the free-postage threshold, the tax rate and the
 *   promotion codes;
 * - `armedFaults` — the faults this shop has switched on.
 *
 * Every seam in the store reads the scenario of the world it is serving, so a
 * scenario is not a setting that some pages honour and others ignore.
 *
 * ## The default scenario is the shop of today, byte for byte
 *
 * A shop that changes when nobody asked it to is a shop whose findings cannot
 * be compared with yesterday's. The default scenario is therefore **derived**,
 * not written: its catalogue is the catalogue in `data.mjs`, its rules are the
 * constants in `data.mjs`, and its armed faults are the registry's **shipped**
 * flags. Flip a flag in `defects.mjs` and the default scenario follows it —
 * there is no second list to keep in step, and no way for the two to disagree.
 *
 * ## The scenario is data, and it is checked
 *
 * A scenario arrives as JSON from the arena, so the store cannot trust it.
 * `validateScenario` is **strict**: a scenario has exactly three fields, a
 * product has exactly the fields the shop renders, a price is a whole number
 * of baht, a stock is a whole number of items, and an armed fault is a fault
 * **this registry knows**. Anything else is refused with a reason, and the
 * shop keeps the scenario it had.
 *
 * The check is written by hand because the demo has no dependencies — there is
 * no schema library here to lean on. The arena holds its own copy of the same
 * shape (Zod, `src/domain/rogue/scenario.ts`), and a unit test holds the two
 * to each other.
 */

import { DEFECTS } from './defects.mjs'
import { DEFAULT_RULES, PRODUCTS } from './data.mjs'
import { BOARD_DEFECTS } from './board-defects.mjs'
import { BOARD_RULES, BOARD_TASKS } from './board.mjs'
import { BOOKING_DEFECTS } from './booking-defects.mjs'
import { BOOKING_RULES, BOOKING_SERVICES } from './booking.mjs'
import { HELPDESK_DEFECTS } from './helpdesk-defects.mjs'
import { HELPDESK_RULES, HELPDESK_TICKETS } from './helpdesk.mjs'
import { LEDGER_DEFECTS } from './ledger-defects.mjs'
import { LEDGER_RULES, LEDGER_TRANSACTIONS } from './ledger.mjs'
import {
  BOARD_APP,
  BOOKING_APP,
  HELPDESK_APP,
  LEDGER_APP,
  SHOP_APP,
  appOfScenario,
} from './apps.mjs'

/**
 * @typedef {import('./data.mjs').Product} Product
 * @typedef {import('./data.mjs').Rules} Rules
 *
 * @typedef {Object} ShopScenario
 * @property {Product[]} products   the catalogue this shop sells
 * @property {Rules} rules          postage, threshold, tax, promotion codes
 * @property {string[]} armedFaults the faults this shop has switched on
 *
 * @typedef {Object} BoardTask
 * @property {string} id
 * @property {string} title
 * @property {string} titleTh
 * @property {number} points
 * @property {'todo'|'doing'|'done'} status
 * @property {string} assignee
 *
 * @typedef {Object} BoardRules
 * @property {number} capacity  how many points a sprint may carry
 *
 * @typedef {Object} BoardScenario
 * @property {'task-board'} app
 * @property {BoardTask[]} tasks        the cards on this board
 * @property {BoardRules} rules         the sprint's capacity
 * @property {string[]} armedFaults     the faults this board has switched on
 *
 * @typedef {Object} BookingSlot
 * @property {string} time
 * @property {'free'|'taken'} status
 *
 * @typedef {Object} BookingService
 * @property {string} id
 * @property {string} name
 * @property {string} nameTh
 * @property {number} price
 * @property {BookingSlot[]} slots
 *
 * @typedef {Object} BookingRules
 * @property {number} maxPerDay  how many bookings the desk takes in a day
 *
 * @typedef {Object} BookingScenario
 * @property {'booking'} app
 * @property {BookingService[]} services  the services this desk books
 * @property {BookingRules} rules         the day's limit
 * @property {string[]} armedFaults       the faults this desk has switched on
 *
 * @typedef {'low'|'normal'|'high'} HelpdeskPriority
 *
 * @typedef {Object} HelpdeskTicket
 * @property {string} id
 * @property {string} title
 * @property {string} titleTh
 * @property {HelpdeskPriority} priority
 * @property {'open'|'closed'} status
 * @property {string} customer
 * @property {string} assignee
 *
 * @typedef {Object} HelpdeskRules
 * @property {number} maxOpenPerAgent  how many open tickets one agent may hold
 *
 * @typedef {Object} HelpdeskScenario
 * @property {'helpdesk'} app
 * @property {HelpdeskTicket[]} tickets  the tickets this desk holds
 * @property {HelpdeskRules} rules      the desk's limit
 * @property {string[]} armedFaults      the faults this desk has switched on
 *
 * @typedef {'credit'|'debit'} LedgerTransactionKind
 *
 * @typedef {Object} LedgerTransaction
 * @property {string} id
 * @property {string} label
 * @property {string} labelTh
 * @property {LedgerTransactionKind} kind  whether the money came in or went out
 * @property {number} amount  how much moved — always positive; the kind carries the sign
 *
 * @typedef {Object} LedgerRules
 * @property {number} minBalance  the balance the program warns about
 *
 * @typedef {Object} LedgerScenario
 * @property {'ledger'} app
 * @property {LedgerTransaction[]} transactions  the transactions this ledger holds
 * @property {LedgerRules} rules                the balance the program warns about
 * @property {string[]} armedFaults             the faults this program has switched on
 *
 * @typedef {ShopScenario|BoardScenario|BookingScenario|HelpdeskScenario|LedgerScenario} Scenario
 */

/** The fields a product carries — the ones the shop renders. */
const PRODUCT_KEYS = [
  'id',
  'name',
  'nameTh',
  'category',
  'origin',
  'originTh',
  'notes',
  'notesTh',
  'roastDate',
  'prices',
  'stock',
]

/** The fields the rules carry. */
const RULE_KEYS = ['shippingFlat', 'freeShippingThreshold', 'vatRate', 'promoCodes']

/** The fields a scenario carries. */
const SCENARIO_KEYS = ['products', 'rules', 'armedFaults']

/**
 * The app this shop is (D-085).
 *
 * A level is a **project under test**, and the app is a parameter of it — so
 * a scenario says which app it arms. The field is **optional** and absent
 * means the shop, so the scenario the shop has always read stays
 * byte-identical (M9-T3's promise).
 *
 * The store hosts **two** apps now (M9-T18): the shop and the task board. The
 * shop's scenario is the one that names no app, and the board's names its
 * own — so a scenario that says `app: 'task-board'` is a board's, and one
 * that says nothing is the shop's.
 */
const SHOP_APP_ID = SHOP_APP

/** How long a piece of the shop's own text may be. */
const MAX_TEXT = 200

/**
 * The bounds the arena's own schema holds the shop to (M9-T3).
 *
 * The two checkers are one shape: `src/domain/rogue/scenario.ts` refuses a
 * scenario outside these bounds, and so does the shop, so a scenario the arena
 * thinks it may send is a scenario the shop takes. A unit test holds the two
 * to each other — and these numbers are where that test reads them from.
 */
const MAX_ID = 40
const MAX_PRICE = 1_000_000
const MAX_STOCK = 100_000
const MAX_THRESHOLD = 100_000_000
const MAX_FAULTS = 64

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Whether an object carries **exactly** the named fields — no more, no fewer.
 *
 * No more matters as much as no fewer: an unexpected field is a place for
 * something the shop does not understand to hide, and a scenario that carries
 * one is a scenario nobody can say what it means.
 *
 * @param {Record<string, unknown>} value
 * @param {string[]} keys
 * @returns {boolean}
 */
function hasExactKeys(value, keys) {
  const names = Object.keys(value)
  if (names.length !== keys.length) return false
  return keys.every((key) => names.includes(key))
}

/**
 * @param {unknown} value
 * @returns {value is string}
 */
function isText(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_TEXT
}

/**
 * @param {unknown} value
 * @returns {value is number}
 */
function isWholeNumber(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
}

/**
 * The shop of today — derived, so it cannot drift from the code it came from.
 *
 * The armed faults are the registry's **shipped** flags, not the test
 * overrides: `setDefectEnabled` is a test's business, and a test that wants a
 * defect off says so in the test.
 *
 * @returns {ShopScenario}
 */
export function defaultScenario() {
  return {
    products: PRODUCTS,
    rules: DEFAULT_RULES,
    armedFaults: Object.keys(DEFECTS).filter((id) => DEFECTS[id]?.enabled === true),
  }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, products: Product[]} | {ok: false, reason: string}}
 */
function validateProducts(value) {
  if (!Array.isArray(value)) return { ok: false, reason: 'the products are a list' }
  if (value.length === 0) return { ok: false, reason: 'the shop sells nothing' }
  if (value.length > 12) return { ok: false, reason: 'the shop sells more than twelve products' }

  const products = []
  const ids = new Set()

  for (const [index, candidate] of value.entries()) {
    if (!isObject(candidate)) {
      return { ok: false, reason: `product ${index} is not an object` }
    }
    if (!hasExactKeys(candidate, PRODUCT_KEYS)) {
      return { ok: false, reason: `product ${index} does not carry exactly ${PRODUCT_KEYS.join(', ')}` }
    }
    const id = candidate.id
    if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id) || id.length > MAX_ID) {
      return { ok: false, reason: `product ${index} has no usable id` }
    }
    if (ids.has(id)) return { ok: false, reason: `two products share the id "${id}"` }
    ids.add(id)

    for (const field of ['name', 'nameTh', 'category', 'origin', 'originTh', 'notes', 'notesTh']) {
      if (!isText(candidate[field])) {
        return { ok: false, reason: `product "${id}" has no ${field}` }
      }
    }
    if (candidate.roastDate !== null && !isText(candidate.roastDate)) {
      return { ok: false, reason: `product "${id}" has a roast date that is neither text nor nothing` }
    }

    const prices = candidate.prices
    if (!isObject(prices) || Object.keys(prices).length === 0) {
      return { ok: false, reason: `product "${id}" has no prices` }
    }
    for (const [weight, price] of Object.entries(prices)) {
      if (!/^\d+$/.test(weight)) {
        return { ok: false, reason: `product "${id}" has a price for a weight that is not a number` }
      }
      if (!isWholeNumber(price) || price > MAX_PRICE) {
        return { ok: false, reason: `product "${id}" has a price that is not a whole number of baht` }
      }
    }

    if (!isWholeNumber(candidate.stock) || candidate.stock > MAX_STOCK) {
      return { ok: false, reason: `product "${id}" has a stock that is not a whole number` }
    }

    products.push({
      id,
      name: /** @type {string} */ (candidate.name),
      nameTh: /** @type {string} */ (candidate.nameTh),
      category: /** @type {string} */ (candidate.category),
      origin: /** @type {string} */ (candidate.origin),
      originTh: /** @type {string} */ (candidate.originTh),
      notes: /** @type {string} */ (candidate.notes),
      notesTh: /** @type {string} */ (candidate.notesTh),
      roastDate: /** @type {string|null} */ (candidate.roastDate),
      prices: /** @type {Record<string, number>} */ (prices),
      stock: /** @type {number} */ (candidate.stock),
    })
  }

  return { ok: true, products }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, rules: Rules} | {ok: false, reason: string}}
 */
function validateRules(value) {
  if (!isObject(value)) return { ok: false, reason: 'the rules are an object' }
  if (!hasExactKeys(value, RULE_KEYS)) {
    return { ok: false, reason: `the rules carry exactly ${RULE_KEYS.join(', ')}` }
  }

  if (!isWholeNumber(value.shippingFlat) || value.shippingFlat > MAX_PRICE) {
    return { ok: false, reason: 'the postage is not a whole number of baht' }
  }
  if (!isWholeNumber(value.freeShippingThreshold) || value.freeShippingThreshold > MAX_THRESHOLD) {
    return { ok: false, reason: 'the free-postage threshold is not a whole number of baht' }
  }
  if (typeof value.vatRate !== 'number' || !Number.isFinite(value.vatRate)) {
    return { ok: false, reason: 'the tax rate is not a number' }
  }
  if (value.vatRate < 0 || value.vatRate >= 1) {
    return { ok: false, reason: 'the tax rate is not a rate' }
  }

  const promoCodes = value.promoCodes
  if (!isObject(promoCodes)) return { ok: false, reason: 'the promotion codes are an object' }
  /** @type {Record<string, {kind: 'percent'|'flat', value: number, label: string}>} */
  const codes = {}
  for (const [code, promo] of Object.entries(promoCodes)) {
    if (!/^[A-Z0-9-]+$/.test(code) || code.length > 40) {
      return { ok: false, reason: `"${code}" is not a promotion code` }
    }
    if (!isObject(promo) || !hasExactKeys(promo, ['kind', 'value', 'label'])) {
      return { ok: false, reason: `the promotion code "${code}" is not a promotion` }
    }
    if (promo.kind !== 'percent' && promo.kind !== 'flat') {
      return { ok: false, reason: `the promotion code "${code}" does not say what it takes off` }
    }
    if (typeof promo.value !== 'number' || !Number.isFinite(promo.value) || promo.value < 0) {
      return { ok: false, reason: `the promotion code "${code}" has no usable value` }
    }
    if (!isText(promo.label)) {
      return { ok: false, reason: `the promotion code "${code}" has no label` }
    }
    codes[code] = { kind: promo.kind, value: promo.value, label: promo.label }
  }

  return {
    ok: true,
    rules: {
      shippingFlat: /** @type {number} */ (value.shippingFlat),
      freeShippingThreshold: /** @type {number} */ (value.freeShippingThreshold),
      vatRate: /** @type {number} */ (value.vatRate),
      promoCodes: codes,
    },
  }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, armedFaults: string[]} | {ok: false, reason: string}}
 */
function validateArmedFaults(value) {
  if (!Array.isArray(value)) return { ok: false, reason: 'the armed faults are a list' }
  if (value.length > MAX_FAULTS) {
    return { ok: false, reason: `the shop has more than ${MAX_FAULTS} faults armed` }
  }
  /** @type {string[]} */
  const armed = []
  for (const id of value) {
    if (typeof id !== 'string' || DEFECTS[id] === undefined) {
      return { ok: false, reason: `"${String(id)}" is not a fault this shop knows` }
    }
    if (armed.includes(id)) return { ok: false, reason: `"${id}" is armed twice` }
    armed.push(id)
  }
  return { ok: true, armedFaults: armed }
}

/**
 * Check a scenario, and say what is wrong with it.
 *
 * The store keeps the scenario it had when this refuses — a broken scenario
 * must never leave a shop half-changed.
 *
 * ## The app the scenario arms
 *
 * The scenario names the app it arms, and the store hosts **five** apps
 * (M9-T18, M9-T19, M9-T20): the shop of today, the task board, the booking desk,
 * the helpdesk and the ledger. So the scenario is checked against **that app's**
 * shape — the shop's catalogue and rules, the board's tasks and capacity, the
 * desk's services and day's limit, the helpdesk's tickets and limit, or the
 * ledger's transactions and minimum balance — and a scenario whose words do not
 * match the app it names is refused here, before anything is armed.
 *
 * The shop's scenario may name no app: absent means the shop, and the name is
 * **stripped** before the scenario is kept, so the world's scenario is the
 * shape the shop has always read — products, rules and armed faults, and
 * nothing else.
 *
 * @param {unknown} input
 * @returns {{ok: true, scenario: import('./scenario.mjs').Scenario} | {ok: false, reason: string}}
 */
export function validateScenario(input) {
  if (!isObject(input)) return { ok: false, reason: 'a scenario is an object' }

  const app = input.app === undefined ? SHOP_APP_ID : input.app
  if (app === BOARD_APP) return validateBoardScenario(input)
  if (app === BOOKING_APP) return validateBookingScenario(input)
  if (app === HELPDESK_APP) return validateHelpdeskScenario(input)
  if (app === LEDGER_APP) return validateLedgerScenario(input)
  if (app !== SHOP_APP_ID) {
    return { ok: false, reason: `"${String(app)}" is not an app this store hosts` }
  }

  const names = Object.keys(input)
  const carried = names.filter((name) => name !== 'app')
  if (carried.length !== SCENARIO_KEYS.length || !SCENARIO_KEYS.every((key) => carried.includes(key))) {
    return { ok: false, reason: `a scenario carries exactly ${SCENARIO_KEYS.join(', ')}` }
  }

  const products = validateProducts(input.products)
  if (!products.ok) return products

  const rules = validateRules(input.rules)
  if (!rules.ok) return rules

  const armed = validateArmedFaults(input.armedFaults)
  if (!armed.ok) return armed

  return {
    ok: true,
    scenario: { products: products.products, rules: rules.rules, armedFaults: armed.armedFaults },
  }
}

// --- the board's own scenario (M9-T18) -------------------------------------

/** The fields a board scenario carries. */
const BOARD_SCENARIO_KEYS = ['app', 'tasks', 'rules', 'armedFaults']

/** The fields a board task carries — the ones the board renders. */
const BOARD_TASK_KEYS = ['id', 'title', 'titleTh', 'points', 'status', 'assignee']

/** The fields the board's rules carry. */
const BOARD_RULE_KEYS = ['capacity']

/** The statuses the board has. */
const BOARD_STATUSES = ['todo', 'doing', 'done']

/**
 * The bounds the arena's own schema holds the board to (M9-T18).
 *
 * The two checkers are one shape: `src/domain/rogue/apps/task-board.ts`
 * refuses a board scenario outside these bounds, and so does the board.
 */
const MAX_BOARD_ID = 40
const MAX_BOARD_TITLE = 80
const MAX_BOARD_ASSIGNEE = 40
const MAX_BOARD_POINTS = 1000
const MAX_BOARD_CAPACITY = 100000
const MAX_BOARD_TASKS = 12

/**
 * The board of today — derived, so it cannot drift from the code it came from.
 *
 * The armed faults are the board registry's **shipped** flags, and every one
 * of them ships off: the board is a project under test, not a deployed
 * mission, so a board nobody armed is a **correct** board.
 *
 * @returns {import('./scenario.mjs').BoardScenario}
 */
export function defaultBoardScenario() {
  return {
    app: BOARD_APP,
    tasks: BOARD_TASKS,
    rules: BOARD_RULES,
    armedFaults: Object.keys(BOARD_DEFECTS).filter((id) => BOARD_DEFECTS[id]?.enabled === true),
  }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, tasks: import('./scenario.mjs').BoardTask[]} | {ok: false, reason: string}}
 */
function validateBoardTasks(value) {
  if (!Array.isArray(value)) return { ok: false, reason: 'the tasks are a list' }
  if (value.length === 0) return { ok: false, reason: 'the board has no tasks' }
  if (value.length > MAX_BOARD_TASKS) {
    return { ok: false, reason: `the board holds more than ${MAX_BOARD_TASKS} tasks` }
  }

  /** @type {import('./scenario.mjs').BoardTask[]} */
  const tasks = []
  const ids = new Set()

  for (const [index, candidate] of value.entries()) {
    if (!isObject(candidate)) {
      return { ok: false, reason: `task ${index} is not an object` }
    }
    if (!hasExactKeys(candidate, BOARD_TASK_KEYS)) {
      return { ok: false, reason: `task ${index} does not carry exactly ${BOARD_TASK_KEYS.join(', ')}` }
    }
    const id = candidate.id
    if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id) || id.length > MAX_BOARD_ID) {
      return { ok: false, reason: `task ${index} has no usable id` }
    }
    if (ids.has(id)) return { ok: false, reason: `two tasks share the id "${id}"` }
    ids.add(id)

    for (const field of ['title', 'titleTh']) {
      const text = candidate[field]
      if (typeof text !== 'string' || text.length === 0 || text.length > MAX_BOARD_TITLE) {
        return { ok: false, reason: `task "${id}" has no ${field}` }
      }
    }
    const assignee = candidate.assignee
    if (typeof assignee !== 'string' || assignee.length === 0 || assignee.length > MAX_BOARD_ASSIGNEE) {
      return { ok: false, reason: `task "${id}" has no assignee` }
    }
    if (!isWholeNumber(candidate.points) || candidate.points > MAX_BOARD_POINTS) {
      return { ok: false, reason: `task "${id}" has points that are not a whole number` }
    }
    if (typeof candidate.status !== 'string' || !BOARD_STATUSES.includes(candidate.status)) {
      return { ok: false, reason: `task "${id}" has a status the board does not have` }
    }

    tasks.push({
      id,
      title: /** @type {string} */ (candidate.title),
      titleTh: /** @type {string} */ (candidate.titleTh),
      points: /** @type {number} */ (candidate.points),
      status: /** @type {'todo'|'doing'|'done'} */ (candidate.status),
      assignee,
    })
  }

  return { ok: true, tasks }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, rules: import('./scenario.mjs').BoardRules} | {ok: false, reason: string}}
 */
function validateBoardRules(value) {
  if (!isObject(value)) return { ok: false, reason: 'the rules are an object' }
  if (!hasExactKeys(value, BOARD_RULE_KEYS)) {
    return { ok: false, reason: `the rules carry exactly ${BOARD_RULE_KEYS.join(', ')}` }
  }
  if (!isWholeNumber(value.capacity) || value.capacity > MAX_BOARD_CAPACITY) {
    return { ok: false, reason: 'the capacity is not a whole number of points' }
  }
  return { ok: true, rules: { capacity: /** @type {number} */ (value.capacity) } }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, armedFaults: string[]} | {ok: false, reason: string}}
 */
function validateBoardArmedFaults(value) {
  if (!Array.isArray(value)) return { ok: false, reason: 'the armed faults are a list' }
  if (value.length > MAX_FAULTS) {
    return { ok: false, reason: `the board has more than ${MAX_FAULTS} faults armed` }
  }
  /** @type {string[]} */
  const armed = []
  for (const id of value) {
    if (typeof id !== 'string' || BOARD_DEFECTS[id] === undefined) {
      return { ok: false, reason: `"${String(id)}" is not a fault this board knows` }
    }
    if (armed.includes(id)) return { ok: false, reason: `"${id}" is armed twice` }
    armed.push(id)
  }
  return { ok: true, armedFaults: armed }
}

/**
 * Check a **board's** scenario, and say what is wrong with it.
 *
 * The shape is the board's own — its tasks, its capacity and its armed faults
 * — and it is checked against the same bounds the arena's own schema holds
 * the board to, so a scenario the arena thinks it may send is one the board
 * takes.
 *
 * @param {Record<string, unknown>} input
 * @returns {{ok: true, scenario: import('./scenario.mjs').BoardScenario} | {ok: false, reason: string}}
 */
function validateBoardScenario(input) {
  const names = Object.keys(input)
  if (
    names.length !== BOARD_SCENARIO_KEYS.length ||
    !BOARD_SCENARIO_KEYS.every((key) => names.includes(key))
  ) {
    return {
      ok: false,
      reason: `a task-board scenario carries exactly ${BOARD_SCENARIO_KEYS.join(', ')}`,
    }
  }

  const tasks = validateBoardTasks(input.tasks)
  if (!tasks.ok) return tasks

  const rules = validateBoardRules(input.rules)
  if (!rules.ok) return rules

  const armed = validateBoardArmedFaults(input.armedFaults)
  if (!armed.ok) return armed

  return {
    ok: true,
    scenario: {
      app: BOARD_APP,
      tasks: tasks.tasks,
      rules: rules.rules,
      armedFaults: armed.armedFaults,
    },
  }
}

// --- the booking desk's own scenario (M9-T19) -------------------------------

/** The fields a booking scenario carries. */
const BOOKING_SCENARIO_KEYS = ['app', 'services', 'rules', 'armedFaults']

/** The fields a booking service carries — the ones the desk renders. */
const BOOKING_SERVICE_KEYS = ['id', 'name', 'nameTh', 'price', 'slots']

/** The fields a booking slot carries. */
const BOOKING_SLOT_KEYS = ['time', 'status']

/** The states a slot may be in. */
const BOOKING_SLOT_STATUSES = ['free', 'taken']

/**
 * The bounds the arena's own schema holds the desk to (M9-T19).
 *
 * The two checkers are one shape: `src/domain/rogue/apps/booking.ts` refuses a
 * booking scenario outside these bounds, and so does the desk.
 */
const MAX_BOOKING_ID = 40
const MAX_BOOKING_NAME = 80
const MAX_BOOKING_TIME = 20
const MAX_BOOKING_SLOTS = 24
const MAX_BOOKING_SERVICES = 12
const MAX_BOOKING_PRICE = 1_000_000
const MAX_BOOKING_PER_DAY = 1000

/**
 * The desk of today — derived, so it cannot drift from the code it came from.
 *
 * The armed faults are the desk registry's **shipped** flags, and every one of
 * them ships off: the desk is a project under test, not a deployed mission, so
 * a desk nobody armed is a **correct** desk.
 *
 * @returns {import('./scenario.mjs').BookingScenario}
 */
export function defaultBookingScenario() {
  return {
    app: BOOKING_APP,
    services: BOOKING_SERVICES,
    rules: BOOKING_RULES,
    armedFaults: Object.keys(BOOKING_DEFECTS).filter((id) => BOOKING_DEFECTS[id]?.enabled === true),
  }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, slots: import('./scenario.mjs').BookingSlot[]} | {ok: false, reason: string}}
 */
function validateBookingSlots(value) {
  if (!Array.isArray(value)) return { ok: false, reason: "a service's slots are a list" }
  if (value.length === 0) return { ok: false, reason: 'a service may be booked at no slot at all' }
  if (value.length > MAX_BOOKING_SLOTS) {
    return { ok: false, reason: `a service carries more than ${MAX_BOOKING_SLOTS} slots` }
  }

  /** @type {import('./scenario.mjs').BookingSlot[]} */
  const slots = []
  const times = new Set()

  for (const [index, candidate] of value.entries()) {
    if (!isObject(candidate)) {
      return { ok: false, reason: `slot ${index} is not an object` }
    }
    if (!hasExactKeys(candidate, BOOKING_SLOT_KEYS)) {
      return { ok: false, reason: `slot ${index} does not carry exactly ${BOOKING_SLOT_KEYS.join(', ')}` }
    }
    const time = candidate.time
    if (typeof time !== 'string' || time.length === 0 || time.length > MAX_BOOKING_TIME) {
      return { ok: false, reason: `slot ${index} has no usable time` }
    }
    if (times.has(time)) return { ok: false, reason: `a service has two slots at "${time}"` }
    times.add(time)
    if (typeof candidate.status !== 'string' || !BOOKING_SLOT_STATUSES.includes(candidate.status)) {
      return { ok: false, reason: `slot "${time}" has a status the desk does not have` }
    }

    slots.push({
      time,
      status: /** @type {'free'|'taken'} */ (candidate.status),
    })
  }

  return { ok: true, slots }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, services: import('./scenario.mjs').BookingService[]} | {ok: false, reason: string}}
 */
function validateBookingServices(value) {
  if (!Array.isArray(value)) return { ok: false, reason: 'the services are a list' }
  if (value.length === 0) return { ok: false, reason: 'the desk books nothing' }
  if (value.length > MAX_BOOKING_SERVICES) {
    return { ok: false, reason: `the desk books more than ${MAX_BOOKING_SERVICES} services` }
  }

  /** @type {import('./scenario.mjs').BookingService[]} */
  const services = []
  const ids = new Set()

  for (const [index, candidate] of value.entries()) {
    if (!isObject(candidate)) {
      return { ok: false, reason: `service ${index} is not an object` }
    }
    if (!hasExactKeys(candidate, BOOKING_SERVICE_KEYS)) {
      return {
        ok: false,
        reason: `service ${index} does not carry exactly ${BOOKING_SERVICE_KEYS.join(', ')}`,
      }
    }
    const id = candidate.id
    if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id) || id.length > MAX_BOOKING_ID) {
      return { ok: false, reason: `service ${index} has no usable id` }
    }
    if (ids.has(id)) return { ok: false, reason: `two services share the id "${id}"` }
    ids.add(id)

    for (const field of ['name', 'nameTh']) {
      const text = candidate[field]
      if (typeof text !== 'string' || text.length === 0 || text.length > MAX_BOOKING_NAME) {
        return { ok: false, reason: `service "${id}" has no ${field}` }
      }
    }
    if (!isWholeNumber(candidate.price) || candidate.price > MAX_BOOKING_PRICE) {
      return { ok: false, reason: `service "${id}" has a price that is not a whole number of baht` }
    }

    const slots = validateBookingSlots(candidate.slots)
    if (!slots.ok) return slots

    services.push({
      id,
      name: /** @type {string} */ (candidate.name),
      nameTh: /** @type {string} */ (candidate.nameTh),
      price: /** @type {number} */ (candidate.price),
      slots: slots.slots,
    })
  }

  return { ok: true, services }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, rules: import('./scenario.mjs').BookingRules} | {ok: false, reason: string}}
 */
function validateBookingRules(value) {
  if (!isObject(value)) return { ok: false, reason: "the desk's rules are an object" }
  if (!hasExactKeys(value, ['maxPerDay'])) {
    return { ok: false, reason: "the desk's rules carry exactly maxPerDay" }
  }
  if (!isWholeNumber(value.maxPerDay) || value.maxPerDay > MAX_BOOKING_PER_DAY) {
    return { ok: false, reason: 'the daily limit is not a whole number of bookings' }
  }
  return { ok: true, rules: { maxPerDay: /** @type {number} */ (value.maxPerDay) } }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, armedFaults: string[]} | {ok: false, reason: string}}
 */
function validateBookingArmedFaults(value) {
  if (!Array.isArray(value)) return { ok: false, reason: 'the armed faults are a list' }
  if (value.length > MAX_FAULTS) {
    return { ok: false, reason: `the desk has more than ${MAX_FAULTS} faults armed` }
  }
  /** @type {string[]} */
  const armed = []
  for (const id of value) {
    if (typeof id !== 'string' || BOOKING_DEFECTS[id] === undefined) {
      return { ok: false, reason: `"${String(id)}" is not a fault this desk knows` }
    }
    if (armed.includes(id)) return { ok: false, reason: `"${id}" is armed twice` }
    armed.push(id)
  }
  return { ok: true, armedFaults: armed }
}

/**
 * Check a **desk's** scenario, and say what is wrong with it.
 *
 * The shape is the desk's own — its services, its day's limit and its armed
 * faults — and it is checked against the same bounds the arena's own schema
 * holds the desk to, so a scenario the arena thinks it may send is one the desk
 * takes.
 *
 * @param {Record<string, unknown>} input
 * @returns {{ok: true, scenario: import('./scenario.mjs').BookingScenario} | {ok: false, reason: string}}
 */
function validateBookingScenario(input) {
  const names = Object.keys(input)
  if (
    names.length !== BOOKING_SCENARIO_KEYS.length ||
    !BOOKING_SCENARIO_KEYS.every((key) => names.includes(key))
  ) {
    return {
      ok: false,
      reason: `a booking scenario carries exactly ${BOOKING_SCENARIO_KEYS.join(', ')}`,
    }
  }

  const services = validateBookingServices(input.services)
  if (!services.ok) return services

  const rules = validateBookingRules(input.rules)
  if (!rules.ok) return rules

  const armed = validateBookingArmedFaults(input.armedFaults)
  if (!armed.ok) return armed

  return {
    ok: true,
    scenario: {
      app: BOOKING_APP,
      services: services.services,
      rules: rules.rules,
      armedFaults: armed.armedFaults,
    },
  }
}

// --- the helpdesk's own scenario (M9-T19) -----------------------------------

/** The fields a helpdesk scenario carries. */
const HELPDESK_SCENARIO_KEYS = ['app', 'tickets', 'rules', 'armedFaults']

/** The fields a ticket carries — the ones the desk renders. */
const HELPDESK_TICKET_KEYS = [
  'id',
  'title',
  'titleTh',
  'priority',
  'status',
  'customer',
  'assignee',
]

/** The priorities a ticket may have. */
const HELPDESK_PRIORITIES = ['low', 'normal', 'high']

/** The states a ticket may be in. */
const HELPDESK_TICKET_STATUSES = ['open', 'closed']

/**
 * The bounds the arena's own schema holds the desk to (M9-T19).
 *
 * The two checkers are one shape: `src/domain/rogue/apps/helpdesk.ts` refuses a
 * helpdesk scenario outside these bounds, and so does the desk.
 */
const MAX_HELPDESK_ID = 40
const MAX_HELPDESK_TITLE = 80
const MAX_HELPDESK_NAME = 40
const MAX_HELPDESK_TICKETS = 12
const MAX_HELPDESK_PER_AGENT = 1000

/**
 * The helpdesk of today — derived, so it cannot drift from the code it came from.
 *
 * The armed faults are the helpdesk registry's **shipped** flags, and every one of
 * them ships off: the desk is a project under test, not a deployed mission, so a
 * helpdesk nobody armed is a **correct** helpdesk.
 *
 * @returns {import('./scenario.mjs').HelpdeskScenario}
 */
export function defaultHelpdeskScenario() {
  return {
    app: HELPDESK_APP,
    tickets: HELPDESK_TICKETS,
    rules: HELPDESK_RULES,
    armedFaults: Object.keys(HELPDESK_DEFECTS).filter((id) => HELPDESK_DEFECTS[id]?.enabled === true),
  }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, tickets: import('./scenario.mjs').HelpdeskTicket[]} | {ok: false, reason: string}}
 */
function validateHelpdeskTickets(value) {
  if (!Array.isArray(value)) return { ok: false, reason: 'the tickets are a list' }
  if (value.length === 0) return { ok: false, reason: 'the desk holds no tickets' }
  if (value.length > MAX_HELPDESK_TICKETS) {
    return { ok: false, reason: `the desk holds more than ${MAX_HELPDESK_TICKETS} tickets` }
  }

  /** @type {import('./scenario.mjs').HelpdeskTicket[]} */
  const tickets = []
  const ids = new Set()

  for (const [index, candidate] of value.entries()) {
    if (!isObject(candidate)) {
      return { ok: false, reason: `ticket ${index} is not an object` }
    }
    if (!hasExactKeys(candidate, HELPDESK_TICKET_KEYS)) {
      return { ok: false, reason: `ticket ${index} does not carry exactly ${HELPDESK_TICKET_KEYS.join(', ')}` }
    }
    const id = candidate.id
    if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id) || id.length > MAX_HELPDESK_ID) {
      return { ok: false, reason: `ticket ${index} has no usable id` }
    }
    if (ids.has(id)) return { ok: false, reason: `two tickets share the id "${id}"` }
    ids.add(id)

    for (const field of ['title', 'titleTh']) {
      const text = candidate[field]
      if (typeof text !== 'string' || text.length === 0 || text.length > MAX_HELPDESK_TITLE) {
        return { ok: false, reason: `ticket "${id}" has no ${field}` }
      }
    }
    for (const field of ['customer', 'assignee']) {
      const name = candidate[field]
      if (typeof name !== 'string' || name.length === 0 || name.length > MAX_HELPDESK_NAME) {
        return { ok: false, reason: `ticket "${id}" has no ${field}` }
      }
    }
    if (typeof candidate.priority !== 'string' || !HELPDESK_PRIORITIES.includes(candidate.priority)) {
      return { ok: false, reason: `ticket "${id}" has a priority the desk does not have` }
    }
    if (
      typeof candidate.status !== 'string' ||
      !HELPDESK_TICKET_STATUSES.includes(candidate.status)
    ) {
      return { ok: false, reason: `ticket "${id}" has a state the desk does not have` }
    }

    tickets.push({
      id,
      title: /** @type {string} */ (candidate.title),
      titleTh: /** @type {string} */ (candidate.titleTh),
      priority: /** @type {'low'|'normal'|'high'} */ (candidate.priority),
      status: /** @type {'open'|'closed'} */ (candidate.status),
      customer: /** @type {string} */ (candidate.customer),
      assignee: /** @type {string} */ (candidate.assignee),
    })
  }

  return { ok: true, tickets }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, rules: import('./scenario.mjs').HelpdeskRules} | {ok: false, reason: string}}
 */
function validateHelpdeskRules(value) {
  if (!isObject(value)) return { ok: false, reason: "the desk's rules are an object" }
  if (!hasExactKeys(value, ['maxOpenPerAgent'])) {
    return { ok: false, reason: "the desk's rules carry exactly maxOpenPerAgent" }
  }
  if (!isWholeNumber(value.maxOpenPerAgent) || value.maxOpenPerAgent > MAX_HELPDESK_PER_AGENT) {
    return { ok: false, reason: 'the limit is not a whole number of open tickets' }
  }
  return { ok: true, rules: { maxOpenPerAgent: /** @type {number} */ (value.maxOpenPerAgent) } }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, armedFaults: string[]} | {ok: false, reason: string}}
 */
function validateHelpdeskArmedFaults(value) {
  if (!Array.isArray(value)) return { ok: false, reason: 'the armed faults are a list' }
  if (value.length > MAX_FAULTS) {
    return { ok: false, reason: `the desk has more than ${MAX_FAULTS} faults armed` }
  }
  /** @type {string[]} */
  const armed = []
  for (const id of value) {
    if (typeof id !== 'string' || HELPDESK_DEFECTS[id] === undefined) {
      return { ok: false, reason: `"${String(id)}" is not a fault this desk knows` }
    }
    if (armed.includes(id)) return { ok: false, reason: `"${id}" is armed twice` }
    armed.push(id)
  }
  return { ok: true, armedFaults: armed }
}

/**
 * Check a **helpdesk's** scenario, and say what is wrong with it.
 *
 * The shape is the desk's own — its tickets, its limit and its armed faults —
 * and it is checked against the same bounds the arena's own schema holds the
 * desk to, so a scenario the arena thinks it may send is one the desk takes.
 *
 * @param {Record<string, unknown>} input
 * @returns {{ok: true, scenario: import('./scenario.mjs').HelpdeskScenario} | {ok: false, reason: string}}
 */
function validateHelpdeskScenario(input) {
  const names = Object.keys(input)
  if (
    names.length !== HELPDESK_SCENARIO_KEYS.length ||
    !HELPDESK_SCENARIO_KEYS.every((key) => names.includes(key))
  ) {
    return {
      ok: false,
      reason: `a helpdesk scenario carries exactly ${HELPDESK_SCENARIO_KEYS.join(', ')}`,
    }
  }

  const tickets = validateHelpdeskTickets(input.tickets)
  if (!tickets.ok) return tickets

  const rules = validateHelpdeskRules(input.rules)
  if (!rules.ok) return rules

  const armed = validateHelpdeskArmedFaults(input.armedFaults)
  if (!armed.ok) return armed

  return {
    ok: true,
    scenario: {
      app: HELPDESK_APP,
      tickets: tickets.tickets,
      rules: rules.rules,
      armedFaults: armed.armedFaults,
    },
  }
}

// --- the ledger's own scenario (M9-T20) --------------------------------------

/** The fields a ledger scenario carries. */
const LEDGER_SCENARIO_KEYS = ['app', 'transactions', 'rules', 'armedFaults']

/** The fields a transaction carries — the ones the program prints. */
const LEDGER_TRANSACTION_KEYS = ['id', 'label', 'labelTh', 'kind', 'amount']

/** The fields the ledger's rules carry. */
const LEDGER_RULE_KEYS = ['minBalance']

/** The kinds of movement there are. */
const LEDGER_TRANSACTION_KINDS = ['credit', 'debit']

/**
 * The bounds the arena's own schema holds the ledger to (M9-T20).
 *
 * The two checkers are one shape: `src/domain/rogue/apps/ledger.ts` refuses a
 * ledger scenario outside these bounds, and so does the ledger.
 */
const MAX_LEDGER_ID = 40
const MAX_LEDGER_LABEL = 80
const MAX_LEDGER_AMOUNT = 1_000_000
const MAX_LEDGER_BALANCE = 1_000_000
const MAX_LEDGER_TRANSACTIONS = 12

/**
 * The ledger of today — derived, so it cannot drift from the code it came from.
 *
 * The armed faults are the ledger registry's **shipped** flags, and every one of
 * them ships off: the ledger is a project under test, not a deployed mission, so
 * a ledger nobody armed is a **correct** ledger.
 *
 * @returns {import('./scenario.mjs').LedgerScenario}
 */
export function defaultLedgerScenario() {
  return {
    app: LEDGER_APP,
    transactions: LEDGER_TRANSACTIONS,
    rules: LEDGER_RULES,
    armedFaults: Object.keys(LEDGER_DEFECTS).filter((id) => LEDGER_DEFECTS[id]?.enabled === true),
  }
}

/**
 * @param {unknown} value
 * @returns {value is number}
 */
function isSignedWholeNumber(value) {
  return typeof value === 'number' && Number.isInteger(value)
}

/**
 * @param {unknown} value
 * @returns {{ok: true, transactions: import('./scenario.mjs').LedgerTransaction[]} | {ok: false, reason: string}}
 */
function validateLedgerTransactions(value) {
  if (!Array.isArray(value)) return { ok: false, reason: 'the transactions are a list' }
  if (value.length === 0) return { ok: false, reason: 'the ledger holds no transactions' }
  if (value.length > MAX_LEDGER_TRANSACTIONS) {
    return { ok: false, reason: `the ledger holds more than ${MAX_LEDGER_TRANSACTIONS} transactions` }
  }

  /** @type {import('./scenario.mjs').LedgerTransaction[]} */
  const transactions = []
  const ids = new Set()

  for (const [index, candidate] of value.entries()) {
    if (!isObject(candidate)) {
      return { ok: false, reason: `transaction ${index} is not an object` }
    }
    if (!hasExactKeys(candidate, LEDGER_TRANSACTION_KEYS)) {
      return {
        ok: false,
        reason: `transaction ${index} does not carry exactly ${LEDGER_TRANSACTION_KEYS.join(', ')}`,
      }
    }
    const id = candidate.id
    if (typeof id !== 'string' || !/^[a-z0-9-]+$/.test(id) || id.length > MAX_LEDGER_ID) {
      return { ok: false, reason: `transaction ${index} has no usable id` }
    }
    if (ids.has(id)) return { ok: false, reason: `two transactions share the id "${id}"` }
    ids.add(id)

    for (const field of ['label', 'labelTh']) {
      const text = candidate[field]
      if (typeof text !== 'string' || text.length === 0 || text.length > MAX_LEDGER_LABEL) {
        return { ok: false, reason: `transaction "${id}" has no ${field}` }
      }
    }

    if (
      typeof candidate.kind !== 'string' ||
      !LEDGER_TRANSACTION_KINDS.includes(candidate.kind)
    ) {
      return { ok: false, reason: `transaction "${id}" has a kind the ledger does not have` }
    }

    // The amount is **positive**: the kind of the transaction carries the sign,
    // so a number that carried its own sign could say "-200 debit" and mean
    // two different things.
    if (!isWholeNumber(candidate.amount) || candidate.amount > MAX_LEDGER_AMOUNT) {
      return { ok: false, reason: `transaction "${id}" has an amount that is not a whole number` }
    }
    if (candidate.amount < 1) {
      return { ok: false, reason: `transaction "${id}" has an amount of nothing` }
    }

    transactions.push({
      id,
      label: /** @type {string} */ (candidate.label),
      labelTh: /** @type {string} */ (candidate.labelTh),
      kind: /** @type {'credit'|'debit'} */ (candidate.kind),
      amount: /** @type {number} */ (candidate.amount),
    })
  }

  return { ok: true, transactions }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, rules: import('./scenario.mjs').LedgerRules} | {ok: false, reason: string}}
 */
function validateLedgerRules(value) {
  if (!isObject(value)) return { ok: false, reason: "the ledger's rules are an object" }
  if (!hasExactKeys(value, LEDGER_RULE_KEYS)) {
    return { ok: false, reason: "the ledger's rules carry exactly minBalance" }
  }
  if (
    !isSignedWholeNumber(value.minBalance) ||
    Math.abs(value.minBalance) > MAX_LEDGER_BALANCE
  ) {
    return { ok: false, reason: 'the minimum balance is not a whole number of baht' }
  }
  return { ok: true, rules: { minBalance: /** @type {number} */ (value.minBalance) } }
}

/**
 * @param {unknown} value
 * @returns {{ok: true, armedFaults: string[]} | {ok: false, reason: string}}
 */
function validateLedgerArmedFaults(value) {
  if (!Array.isArray(value)) return { ok: false, reason: 'the armed faults are a list' }
  if (value.length > MAX_FAULTS) {
    return { ok: false, reason: `the ledger has more than ${MAX_FAULTS} faults armed` }
  }
  /** @type {string[]} */
  const armed = []
  for (const id of value) {
    if (typeof id !== 'string' || LEDGER_DEFECTS[id] === undefined) {
      return { ok: false, reason: `"${String(id)}" is not a fault this ledger knows` }
    }
    if (armed.includes(id)) return { ok: false, reason: `"${id}" is armed twice` }
    armed.push(id)
  }
  return { ok: true, armedFaults: armed }
}

/**
 * Check a **ledger's** scenario, and say what is wrong with it.
 *
 * The shape is the ledger's own — its transactions, its minimum balance and its
 * armed faults — and it is checked against the same bounds the arena's own
 * schema holds the ledger to, so a scenario the arena thinks it may send is one
 * the ledger takes.
 *
 * @param {Record<string, unknown>} input
 * @returns {{ok: true, scenario: import('./scenario.mjs').LedgerScenario} | {ok: false, reason: string}}
 */
function validateLedgerScenario(input) {
  const names = Object.keys(input)
  if (
    names.length !== LEDGER_SCENARIO_KEYS.length ||
    !LEDGER_SCENARIO_KEYS.every((key) => names.includes(key))
  ) {
    return {
      ok: false,
      reason: `a ledger scenario carries exactly ${LEDGER_SCENARIO_KEYS.join(', ')}`,
    }
  }

  const transactions = validateLedgerTransactions(input.transactions)
  if (!transactions.ok) return transactions

  const rules = validateLedgerRules(input.rules)
  if (!rules.ok) return rules

  const armed = validateLedgerArmedFaults(input.armedFaults)
  if (!armed.ok) return armed

  return {
    ok: true,
    scenario: {
      app: LEDGER_APP,
      transactions: transactions.transactions,
      rules: rules.rules,
      armedFaults: armed.armedFaults,
    },
  }
}

/**
 * Arm a world with a scenario.
 *
 * The world keeps everything a visitor owns — their basket, their accounts,
 * their orders — but the **app** around them changes: the catalogue, the
 * prices, the rules and the armed faults. Three things follow from that, and
 * all three are here rather than left to the caller to remember:
 *
 * 1. the **stock** is the scenario's stock, because the stock belongs to the
 *    catalogue;
 * 2. a basket line for a product the new catalogue does not sell is dropped,
 *    because the shop cannot price it;
 * 3. the **search cache** is emptied, because its results were computed against
 *    the old catalogue.
 *
 * ## The app the world is
 *
 * A world is **one** app (M9-T18): the scenario says which, and the world's
 * `app` is that answer — the shop's scenario names no app, so absent means
 * the shop, the board's names itself, the desk's names itself, the helpdesk's
 * names itself too and the **ledger's** names itself as well. The board's world
 * carries the board's **tasks**, the desk's world the desk's **services**, the
 * helpdesk's world the helpdesk's **tickets** and the ledger's world the
 * ledger's **transactions**, instead of the shop's stock, and a world that changes
 * app is a world whose old state is meaningless, so the shop's basket, promotion
 * and search cache go with it.
 *
 * @param {import('./server.mjs').World} world
 * @param {Scenario} scenario
 */
export function applyScenario(world, scenario) {
  world.scenario = scenario
  world.app = appOfScenario(scenario)

  // The scenario is narrowed by **the app it names** — a board's scenario
  // carries an app and the shop's carries none — so each app's own fields are
  // read from that app's scenario, with no cast that could be wrong.
  if ('app' in scenario) {
    // A world that changes app carries **nothing of the old app**: the board's
    // cards, the desk's services, the helpdesk's tickets and the ledger's
    // transactions are different things, and a stale one would be a second
    // answer to "what does this world hold?".
    world.tasks = []
    world.services = []
    world.tickets = []
    world.replies = {}
    world.transactions = []
    if (scenario.app === BOARD_APP) {
      world.tasks = scenario.tasks.map((task) => ({ ...task }))
    } else if (scenario.app === BOOKING_APP) {
      world.services = scenario.services.map((service) => ({
        ...service,
        slots: service.slots.map((slot) => ({ ...slot })),
      }))
    } else if (scenario.app === HELPDESK_APP) {
      world.tickets = scenario.tickets.map((ticket) => ({ ...ticket }))
    } else {
      // The ledger's scenario is the only one left, and it is the only one
      // that names transactions — so the narrowing is a cast away.
      world.transactions = scenario.transactions.map((entry) => ({ ...entry }))
    }
    world.cart = []
    world.promoCode = null
    world.searchCache.clear()
    return
  }

  world.stock = Object.fromEntries(scenario.products.map((product) => [product.id, product.stock]))
  world.cart = world.cart.filter((line) =>
    scenario.products.some((product) => product.id === line.productId),
  )
  if (world.promoCode !== null && scenario.rules.promoCodes[world.promoCode] === undefined) {
    world.promoCode = null
  }
  world.searchCache.clear()
}
