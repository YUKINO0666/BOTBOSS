/**
 * The **ledger** — the demo's fifth app (D-085, M9-T20).
 *
 * ## What this file is
 *
 * The ledger is a **project under test**, and the first one that is **not a website**: it is a
 * **program** with a command line. It is served by the same store, in the same process, as the
 * shop, the board, the booking desk and the helpdesk — and a world is **one** app: the store's
 * router hands a ledger world to this module and a shop world to the shop's handlers, and each
 * app's routes 404 in the other's world.
 *
 * ## Why the ledger is not the shop with different words
 *
 * The apps have **different pages, different content and different faults**. The ledger counts
 * **transactions** — money in and money out — and it **prints** what it holds: a balance, a
 * statement and a summary. So the ledger brings its own:
 *
 * - its **transactions** — what came in and what went out, each with an amount;
 * - its **rules** — the minimum balance the program warns about;
 * - its **faults** — its own registry (`ledger-defects.mjs`);
 * - its **words** — its own copy catalogue (`ledger-pages.mjs`).
 *
 * ## The terminal is a **form**, not a shell
 *
 * The tester types a command into `#terminal-command` and presses **Run** (`#terminal-run`); the
 * program answers on the same page. That is the whole interaction, and it uses the actions the
 * arena already has — a `fill` and a `click` — so the **permitted action set is not widened**
 * (spec §9 rule 4). There is no "run a shell command" action here, and there will not be one:
 * a program that could be given a shell command would be a different and much larger boundary.
 *
 * ## The seams
 *
 * Every defect of the ledger is injected at a **named seam** in this file — one line, marked
 * `// seam: <id>` — and nowhere else. The ledger is correct except where a fault is armed, and the
 * armed fault comes from the world's scenario (M9-T3), so a level is the ledger with **one** fault
 * switched on.
 */

import { isLedgerDefectEnabled } from './ledger-defects.mjs'
import { ledgerCopyFor } from './ledger-pages.mjs'
import { esc, ledgerLayout } from './render.mjs'

/**
 * The ledger's **transactions** — the ledger of today.
 *
 * Three withdrawals and no credits: rent 4,500, groceries 1,250 and a phone bill 300 — so the
 * balance is **-6,050**, which is **below the minimum** of zero, and the warning about it is there
 * to be found.
 *
 * One ledger with no credits is also what makes every one of the four faults show itself: a
 * statement filtered to the credits has nothing to show (LG-03), a statement of all three
 * withdrawals has a total worth checking (LG-01), and a balance under the minimum has a warning
 * worth looking for (LG-04). The unknown command (LG-02) needs nothing from the ledger at all.
 *
 * The amounts are **positive** — the **kind** of the transaction carries the sign, and the program
 * prints the two together, so a number can never mean two things at once.
 *
 * @type {import('./scenario.mjs').LedgerTransaction[]}
 */
export const LEDGER_TRANSACTIONS = [
  {
    id: 'rent',
    label: 'Rent',
    labelTh: 'ค่าเช่า',
    kind: 'debit',
    amount: 4500,
  },
  {
    id: 'groceries',
    label: 'Groceries',
    labelTh: 'ค่าซื้อของ',
    kind: 'debit',
    amount: 1250,
  },
  {
    id: 'phone-bill',
    label: 'Phone bill',
    labelTh: 'ค่าโทรศัพท์',
    kind: 'debit',
    amount: 300,
  },
]

/**
 * The ledger's **rules** — the balance the program warns about.
 *
 * The number belongs to the **scenario** (M9-T3): a level's ledger has its own minimum, and the
 * ledger nobody armed has the minimum below.
 */
export const LEDGER_RULES = { minBalance: 0 }

/**
 * The commands the program knows — a closed list.
 *
 * The list lives here, and the arena holds its own copy (`src/domain/rogue/apps/ledger.ts`), so
 * the program and the arena cannot answer "what can this program do?" differently.
 *
 * @type {readonly string[]}
 */
export const LEDGER_COMMANDS = ['balance', 'statement', 'summary']

/**
 * The filters a statement may be asked for — the two kinds of movement there are.
 *
 * @type {readonly string[]}
 */
export const LEDGER_FILTERS = ['credit', 'debit']

/**
 * The ledger's **rules**, as this world's ledger judges itself.
 *
 * A world is **one** app (M9-T18), so the ledger's rules are the ledger scenario's rules — and the
 * shop's rules are the shop's. The narrowing is written once, here, and it **refuses** a world
 * that is not a ledger's rather than reading a minimum out of a shop's tax rule.
 *
 * @param {import('./server.mjs').World} world
 * @returns {import('./scenario.mjs').LedgerRules}
 */
function ledgerRules(world) {
  const scenario = world.scenario
  if (!('app' in scenario) || scenario.app !== 'ledger') {
    throw new Error(`the world ${world.id} is not a ledger`)
  }
  return scenario.rules
}

/**
 * The **minimum balance** this world's ledger warns about.
 *
 * @param {import('./server.mjs').World} world
 * @returns {number}
 */
export function ledgerMinimum(world) {
  return ledgerRules(world).minBalance
}

/**
 * The transactions the ledger holds — every one of them.
 *
 * The world's **own** transactions are read, not the scenario's: the ledger of a world is the
 * ledger that world holds.
 *
 * @param {import('./server.mjs').World} world
 * @returns {import('./scenario.mjs').LedgerTransaction[]}
 */
export function allTransactions(world) {
  return world.transactions
}

/**
 * The transactions of one **kind** of movement — or every one of them.
 *
 * @param {import('./server.mjs').World} world
 * @param {string|null} filter  'credit', 'debit', or null for all of them
 * @returns {import('./scenario.mjs').LedgerTransaction[]}
 */
export function ledgerEntries(world, filter) {
  const entries = allTransactions(world)
  if (filter === null) return entries
  return entries.filter((entry) => entry.kind === filter)
}

/**
 * The amount a transaction moved, **signed** — a credit adds, a debit takes away.
 *
 * @param {import('./scenario.mjs').LedgerTransaction} entry
 * @returns {number}
 */
export function signedAmount(entry) {
  return entry.kind === 'credit' ? entry.amount : -entry.amount
}

/**
 * The ledger's **balance** — everything that came in, less everything that went out.
 *
 * @param {import('./server.mjs').World} world
 * @returns {number}
 */
export function ledgerBalance(world) {
  return allTransactions(world).reduce((sum, entry) => sum + signedAmount(entry), 0)
}

/**
 * The sum of the entries — the program's own arithmetic, with no fault in it.
 *
 * This is the **summary's** total: the sum of everything the ledger holds. The
 * statement's total is a different number and is computed by
 * `statementTotal` — because a statement prints its entries **above** its
 * total, and the fault is about that relation.
 *
 * @param {import('./scenario.mjs').LedgerTransaction[]} entries
 * @returns {number}
 */
export function sumOf(entries) {
  return entries.reduce((sum, entry) => sum + signedAmount(entry), 0)
}

/**
 * The total of the entries a statement printed.
 *
 * @param {import('./server.mjs').World} world
 * @param {import('./scenario.mjs').LedgerTransaction[]} entries
 * @returns {number}
 */
export function statementTotal(world, entries) {
  if (isLedgerDefectEnabled('statement-total-misses-the-last-line', world.scenario.armedFaults)) {
    // seam: statement-total-misses-the-last-line — the total adds up every entry but
    // the last one, so the statement is short by the amount of that entry.
    return entries.slice(0, -1).reduce((sum, entry) => sum + signedAmount(entry), 0)
  }
  return sumOf(entries)
}

/**
 * Does the program say that it does not know a command?
 *
 * @param {import('./server.mjs').World} world
 * @returns {boolean}
 */
export function saysUnknownCommand(world) {
  // seam: unknown-command-is-not-reported — the program prints nothing at all for
  // a command it has never heard of.
  return !isLedgerDefectEnabled('unknown-command-is-not-reported', world.scenario.armedFaults)
}

/**
 * Does the program say that a statement has nothing to show?
 *
 * @param {import('./server.mjs').World} world
 * @returns {boolean}
 */
export function saysNoEntries(world) {
  // seam: empty-statement-is-not-reported — the program prints nothing at all for a
  // statement that matches no entry.
  return !isLedgerDefectEnabled('empty-statement-is-not-reported', world.scenario.armedFaults)
}

/**
 * Does the program warn that the balance is below the minimum?
 *
 * @param {import('./server.mjs').World} world
 * @returns {boolean}
 */
export function warnsAboutBalance(world) {
  if (ledgerBalance(world) >= ledgerMinimum(world)) return false
  // seam: negative-balance-is-not-warned — the balance is below the minimum and the
  // program prints no notice about it.
  return !isLedgerDefectEnabled('negative-balance-is-not-warned', world.scenario.armedFaults)
}

/**
 * What the tester typed — read as a command.
 *
 * A command the program does not know is a **question with no answer**, and the program says so
 * (unless the fault says it does not). The parsing is written here, in one place, so the commands
 * a run may ask for and the commands the program answers cannot drift apart.
 *
 * @param {string} input
 * @returns {{kind: 'balance'}|{kind: 'summary'}|{kind: 'statement', filter: string|null}|{kind: 'unknown', asked: string}}
 */
export function parseLedgerCommand(input) {
  const asked = input.trim()
  const lowered = asked.toLowerCase()

  if (lowered === 'balance') return { kind: 'balance' }
  if (lowered === 'summary') return { kind: 'summary' }
  if (lowered === 'statement') return { kind: 'statement', filter: null }
  if (lowered === 'statement credit') return { kind: 'statement', filter: 'credit' }
  if (lowered === 'statement debit') return { kind: 'statement', filter: 'debit' }

  return { kind: 'unknown', asked }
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
  if (value === undefined) throw new Error(`the ledger has no word called "${slot}"`)
  return value
}

/**
 * The ledger's own name, as this world's program prints it.
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function ledgerName(world) {
  return word(ledgerCopyFor(world.content, 'ledger'), 'name')
}

/**
 * An amount, as the program prints it — grouped, and with its sign.
 *
 * The sign is the program's own: a credit is printed with a `+` so that a reader can see which
 * way the money went, and a debit with a `-`.
 *
 * @param {number} value
 * @returns {string}
 */
export function formatLedgerAmount(value) {
  const negative = value < 0
  const grouped = String(Math.abs(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${negative ? '-' : ''}${grouped}`
}

/**
 * What the program **printed** for a command.
 *
 * The output is one block of text, and every number in it stands in an element of its own — so a
 * check that reads a number reads **that** number and not the first number on the page (D-042).
 *
 * @param {import('./server.mjs').World} world
 * @param {{kind: string, filter?: string|null, asked?: string}} command
 * @returns {string}
 */
function renderOutput(world, command) {
  if (command.kind === 'unknown') {
    if (!saysUnknownCommand(world)) return ''
    return `<p id="ledger-unknown">Unknown command: ${esc(command.asked ?? '')}</p>`
  }

  if (command.kind === 'balance') {
    const balance = ledgerBalance(world)
    const warning = warnsAboutBalance(world)
      ? `<p id="ledger-notice">Balance below the minimum: ${esc(formatLedgerAmount(balance))}</p>`
      : ''
    return `<p>Balance: <span id="ledger-balance">${esc(formatLedgerAmount(balance))}</span></p>
${warning}`
  }

  if (command.kind === 'summary') {
    // The summary is the ledger's **own** total: the sum of everything it
    // holds. It is not the statement's total — the statement's is the one that
    // stands above its own lines, and the fault is about that relation.
    const entries = ledgerEntries(world, null)
    return `<p>Entries: <span id="ledger-count">${entries.length}</span></p>
<p>Total: <span id="ledger-summary-total">${esc(formatLedgerAmount(sumOf(entries)))}</span></p>`
  }

  const filter = command.filter ?? null
  const entries = ledgerEntries(world, filter)
  if (entries.length === 0) {
    if (!saysNoEntries(world)) return ''
    return '<p id="ledger-empty">No entries</p>'
  }

  const lines = entries
    .map(
      (entry) => `  <li id="ledger-row-${esc(entry.id)}"><span id="ledger-label-${esc(entry.id)}">${esc(entry.label)}</span> <span id="ledger-amount-${esc(entry.id)}">${esc(formatLedgerAmount(signedAmount(entry)))}</span></li>`,
    )
    .join('\n')
  return `<ul id="ledger-lines">
${lines}
</ul>
<p>Total: <span id="ledger-total">${esc(formatLedgerAmount(statementTotal(world, entries)))}</span></p>`
}

/**
 * The **terminal** — the program's one page.
 *
 * The prompt, the **Run** button and the output the program printed. The output block is
 * **always there**, even when the program printed nothing: a check that reads it then reads an
 * empty answer rather than a page that has gone missing, and "the program said nothing" is a
 * different thing from "the page was not there".
 *
 * @param {import('./server.mjs').World} world
 * @param {{kind: string, filter?: string|null, asked?: string}|null} command  what was run, if anything
 * @returns {string}
 */
export function renderTerminal(world, command = null) {
  const words = ledgerCopyFor(world.content, 'terminal')
  const output = command === null ? '' : renderOutput(world, command)
  const body = `
<h1 id="terminal-heading">${esc(words.heading)}</h1>
<p class="th">${esc(words.subtitle)}</p>
<form method="post" action="/terminal/run">
  <label for="terminal-command">Command</label>
  <input type="text" id="terminal-command" name="command" value="">
  <button type="submit" id="terminal-run">Run</button>
</form>
<div id="ledger-output">
${output}
</div>`
  return ledgerLayout({ title: word(words, 'heading'), body, programName: ledgerName(world) })
}

/**
 * The ledger's "there is nothing here" page.
 *
 * The **same** words for every path the ledger does not have — a path is a question and the
 * ledger has one honest answer: there is nothing at that address. (D-091: the room's 404 answers
 * for all four kinds with one true sentence, and says nothing about existence or ownership.)
 *
 * @param {import('./server.mjs').World} world
 * @returns {string}
 */
export function renderLedgerNotFound(world) {
  const body = `
<h1>Not found</h1>
<p class="th">ไม่พบหน้าที่ต้องการ</p>
<p>There is nothing to show for that id here.</p>`
  return ledgerLayout({ title: 'Not found', body, programName: ledgerName(world) })
}
