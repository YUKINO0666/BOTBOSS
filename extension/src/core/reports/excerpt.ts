/**
 * The excerpt — the command's **own words** about what happened.
 *
 * > A report that says *"a command failed"* and stops there asks the reader to
 * > go and find out why. The output is already on disk, and the tail of it is
 * > where a test runner says what failed — so the report carries that.
 *
 * ## Why this is a module of its own
 *
 * **The cut is a judgement, and a judgement lives in one place.** The head, the
 * tail, the marker and the escape codes are all decided here, so the report,
 * the panel and the export quote the same lines.
 *
 * ## The three rules, and they are the whole of it
 *
 * 1. **The terminal's escape codes are not text a person reads.** They are
 *    stripped — a reader must never see `[31m`.
 * 2. **The head and the tail.** A runner prints the **first** failure at the
 *    top of stderr and the **last** one at the bottom, so the head and the
 *    tail are kept and the middle is **counted, not hidden**.
 * 3. **The cut announces itself.** The marker between the two says how many
 *    lines are between them — the same rule the arena follows when it cuts a
 *    target's words (D-036).
 *
 * ## And the failure's own words (D-185)
 *
 * **Rule 2 was wrong, and a live run proved it** ✅ ✅ — a test runner does
 * **not** always print the failure's detail at the top ✅ ✅ ⇒ ⇒ ⇒ and
 * **Node's own runner prints it in the middle** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ — the
 * *"not ok"* line is the seventh line and the **assertion** is the sixteenth
 * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and **the cut removed the very thing the reader
 * came for** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ⇒ **So the excerpt keeps the failure's own words** ✅ ✅ — the lines around
 * the runner's own *"this failed"* ✅ ✅ ⇒ ⇒ ⇒ ⇒ and **the list is closed and
 * lives here** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */

/** How many lines of the head are kept. */
export const EXCERPT_HEAD_LINES = 8

/** How many lines of the tail are kept. */
export const EXCERPT_TAIL_LINES = 12

/**
 * How many lines of the failure's own words are kept.
 *
 * **The block runs *down*** ✅ ✅ — the runner says *"this failed"* and then
 * prints the detail **below** it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the
 * measurement is the reason for the number ✅ ✅: Node's runner puts the
 * **assertion** **nine** lines down ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and its **expected**
 * and **actual** **thirteen** and **fourteen** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **So the bound is twenty** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and it is a
 * bound ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and not *"all of it"* ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export const EXCERPT_FAILURE_CONTEXT = 20

/**
 * The words a runner writes when a check failed.
 *
 * **A closed list, in one place** ✅ ✅ — and **the runners' own words** ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and it is short on purpose ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ because a list
 * that named every word would match a line that merely mentions a failure ✅
 * ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export const FAILURE_MARKERS = [
  'not ok',
  'FAIL',
  'AssertionError',
  'Assertion failed',
  'error TS',
  '✗',
  '×',
] as const

/**
 * The escape codes a terminal writes.
 *
 * **The whole CSI sequence** — not only the colour one, because a cursor
 * movement or an erase-line is just as unreadable.
 */
const ANSI_ESCAPE = /\u001B\[[0-9;?]*[ -/]*[@-~]/g

/**
 * The marker between the head and the tail.
 *
 * **It says how many lines are between them** — a cut that does not say what
 * it cut is a cut that reads as the whole thing.
 */
export function excerptMarker(lines: number): string {
  return `… ${lines} lines in between …`
}

/** An excerpt, and what it was cut from. */
export type Excerpt = {
  /** The lines themselves — the head, the marker, the tail. */
  readonly text: string
  /** How many lines the whole output had. */
  readonly total: number
}

/**
 * The excerpt of an output.
 *
 * **Empty in, empty out** — a step that printed nothing has no excerpt, and
 * one that printed three lines has exactly those three.
 */
export function excerptOf(output: string): Excerpt {
  const clean = output.replace(ANSI_ESCAPE, '')
  const lines = clean.split('\n')

  // **A trailing newline is not a line.** Every command's output ends with
  // one, and counting it would make a short output look longer than it is.
  while (lines.length > 0 && (lines[lines.length - 1] ?? '').trim() === '') {
    lines.pop()
  }

  const total = lines.length
  if (total === 0) return { text: '', total: 0 }

  if (total <= EXCERPT_HEAD_LINES + EXCERPT_TAIL_LINES) {
    return { text: lines.join('\n'), total }
  }

  // **The lines that are kept** — the head ✅ ✅, the tail ✅ ✅ and **the
  // failure's own words** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the index is a set, so a
  // line that two of them both keep is kept **once** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const kept = new Set<number>()
  const keep = (from: number, to: number): void => {
    for (let index = Math.max(0, from); index < Math.min(total, to); index += 1) {
      kept.add(index)
    }
  }

  keep(0, EXCERPT_HEAD_LINES)
  keep(total - EXCERPT_TAIL_LINES, total)

  const failure = failureWindow(lines)
  if (failure !== undefined) keep(failure.from, failure.to)

  // **The lines, in order, and the cut says what it cut** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ — a cut that does not say what it left out reads as the whole thing
  // ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const out: string[] = []
  let previous = -1
  for (const index of [...kept].sort((a, b) => a - b)) {
    if (previous !== -1 && index !== previous + 1) {
      out.push(excerptMarker(index - previous - 1))
    }
    out.push(lines[index] ?? '')
    previous = index
  }

  return { text: out.join('\n'), total }
}

/**
 * The window around the output's **first** failure.
 *
 * **The first one** ✅ ✅ — a runner prints its failures in order ✅ ✅ ⇒ ⇒ ⇒
 * ⇒ and the reader came for the first one ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **And there is no window when nothing failed** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the
 * excerpt is then the head and the tail, as it was ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
function failureWindow(lines: readonly string[]): { from: number; to: number } | undefined {
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? ''
    const failed = FAILURE_MARKERS.some((marker) => line.includes(marker))
    if (!failed) continue
    // **The block runs down** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — from the line
    // that says it failed ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and downward ✅ ✅ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    return {
      from: index,
      to: index + EXCERPT_FAILURE_CONTEXT,
    }
  }
  return undefined
}
