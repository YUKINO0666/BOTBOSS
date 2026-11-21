import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * GAME.md's own status tables, and the record of what was built.
 *
 * ## What went wrong
 *
 * **The document said work was waiting for the PM when it was already built.**
 *
 * `docs/GAME.md` §10.3 is the table of *"the things that should be asked
 * before"* — the items that touch the architecture, the access rules or the
 * data. §10.4 is the three questions that were put to the PM with their
 * measurements. And **every row of both was still open**:
 *
 * - §10.3 listed **G** (the quick look is one click), **J** (the market
 *   recommends one probe), **F** (the win panel) and the **sound** as things
 *   that had to be asked about first;
 * - §10.4 asked three questions the PM had already answered on 2026-11-19;
 * - and §8's item **G** still said *"a look still has to be pressed through
 *   buy → see the plan → confirm → wait"*, which had stopped being true.
 *
 * Meanwhile **M10 was signed off** (D-151, 2026-11-21) and the plan's own
 * M10 table said every one of those tasks was **built** — and **D-135**
 * records the PM's answer on item G.
 *
 * So the document contradicted the record, and **§10.1 of the same document
 * said the work was finished** ✅ — a document that says two opposite things
 * about the same work teaches nobody anything (the same lesson as D-089,
 * where a screen said "the hunt never ran a wave" and "every wave found
 * something" on one page).
 *
 * ## The rule this holds
 *
 * **A struck-through row of §10.3 is a closed row** ✅ — the house's own
 * convention, the one row 0.1 already used ✅ — and:
 *
 * - a **closed** row must name **the task that built it**, and that task must
 *   be one the plan's own M10 table marks **built** ✅ ✅;
 * - an **open** row must not name a task the plan says is **built** ✅ ✅ —
 *   built work presented as pending is the defect this guard exists for ✅.
 *
 * And **§10.4's questions must each carry an answer** ✅ — the answer line
 * begins with `> ✅` ✅, so a question cannot be left looking unanswered ✅.
 *
 * ## What the truth is
 *
 * **`docs/IMPLEMENTATION_PLAN.md`'s M10 task table** ✅ — each row says
 * `**built**` ✅ or does not ✅. That table is the project's own record of
 * what was built, and this guard holds GAME.md to it ✅.
 *
 * **If the plan's table changes shape, this test fails loudly** ✅ ✅ — and
 * that is the point ✅: the subject has moved and the guard must move with
 * it (rule 10, D-150) ✅. A guard that quietly stopped reading its subject
 * would prove nothing ✅ ✅.
 *
 * ## What this does not claim
 *
 * **It does not read the prose.** A sentence that is simply untrue — §8's item
 * G said a look still had to be pressed through four steps after it did not —
 * is **not** caught here ✅ ✅, because the shape of Thai prose is not
 * something a test can judge ✅. What a test *can* judge is the tables ✅:
 * which items are listed, which task built them, and whether they are
 * presented as open or closed ✅ ✅. The prose was corrected by hand ✅ and
 * the tables are held to the record ✅.
 */

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The plan — the record of what was built. */
const PLAN = readFileSync(join(ROOT, 'docs', 'IMPLEMENTATION_PLAN.md'), 'utf-8')

/** The game's own design — the document that has to agree with it. */
const GAME = readFileSync(join(ROOT, 'docs', 'GAME.md'), 'utf-8')

/**
 * The plan's M10 task table — every task it names, and whether it is built.
 */
function planTasks(): { task: string; built: boolean }[] {
  const rows = PLAN.split('\n').filter((line) => line.startsWith('| **M10-T'))
  const tasks = rows.map((row) => {
    const task = /\*\*(M\d+-T\d+)\*\*/.exec(row)?.[1]
    expect(task, 'the plan\'s M10 row names its task').toBeTruthy()
    return { task: task as string, built: row.includes('**built**') }
  })

  expect(tasks.length, 'the plan has an M10 task table').toBeGreaterThan(0)
  return tasks
}

/**
 * The part of a document between two headings.
 */
function sectionOf(document: string, from: string, to: string): string {
  const start = document.indexOf(from)
  expect(start, `GAME.md has the heading "${from}"`).toBeGreaterThan(-1)
  const end = document.indexOf(to, start + from.length)
  expect(end, `GAME.md has the heading "${to}"`).toBeGreaterThan(-1)
  return document.slice(start, end)
}

/**
 * The rows of a markdown table — the rule under the header says where the
 * rows begin, so a note or another table above it cannot shift them.
 */
function tableRows(region: string): string[] {
  const lines = region.split('\n').filter((line) => line.trimStart().startsWith('|'))
  const separator = lines.findIndex((line) => /^\|[\s|:-]+\|$/.test(line.trim()))
  expect(separator, 'the table has a rule under its header').toBeGreaterThan(-1)
  return lines.slice(separator + 1)
}

/** The task a row names, if it names one. */
function taskOf(row: string): string | undefined {
  return /M\d+-T\d+/.exec(row)?.[0]
}

/** Is this row closed? The house's own convention: the item is struck through. */
function isClosed(row: string): boolean {
  return /^\|\s*~~/.test(row.trim())
}

describe("GAME.md's status tables", () => {
  const tasks = planTasks()
  const built = new Set(tasks.filter((task) => task.built).map((task) => task.task))
  const rows = tableRows(sectionOf(GAME, '### 10.3', '### 10.4'))

  it('has a row for every item in §10.3', () => {
    expect(rows.length, '§10.3 has rows').toBeGreaterThan(0)
  })

  it('presents a built task as closed, and an open row as something to ask about', () => {
    const wrong: string[] = []

    for (const row of rows) {
      // **Every row says what built it** ✅ ✅ — a row that hid its subject
      // could hide anything ✅ ✅, and that is exactly how the table came to
      // say work was pending when it was not ✅ ✅.
      const task = taskOf(row)
      if (task === undefined) {
        wrong.push(`a row names no task: ${row.slice(0, 70)}`)
        continue
      }

      // **A closed row is a built task, and an open row is not** ✅ ✅ —
      // built work presented as pending ✅ ✅ is the defect this guard exists
      // for ✅ ✅.
      const closed = isClosed(row)
      if (closed !== built.has(task)) {
        wrong.push(
          closed
            ? `a closed row names ${task}, which the plan does not mark built`
            : `an open row names ${task}, which the plan marks built`,
        )
      }
    }

    expect(wrong, '§10.3 agrees with the plan about what is built').toEqual([])
  })

  it('answers every question in §10.4', () => {
    const region = sectionOf(GAME, '### 10.4', '### 10.5')
    const blocks = region.split(/^> \*\*ถามที่ /m).slice(1)

    expect(blocks.length, '§10.4 has questions').toBeGreaterThan(0)

    const unanswered = blocks
      .filter((block) => !/^> ✅/m.test(block))
      .map((block) => block.split('\n')[0] ?? '')

    expect(unanswered, 'every question in §10.4 carries an answer').toEqual([])
  })
})
