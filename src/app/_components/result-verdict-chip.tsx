import { Bilingual } from '@/app/_components/bilingual'
import { verdictFor, type VerdictTone } from '@/domain/arena/result-verdict'

/**
 * The verdict chip — the plain answer to *"what did this run find?"*.
 *
 * ## Why a chip
 *
 * The design system's chip rule (DESIGN.md): **a chip is always paired with
 * its name in words** — the colour is a fast path, never the only channel. So
 * the chip carries the PDS's four answers in words (PDS §5.3), and the colour
 * only says how fast to read it.
 *
 * ## Where the words come from
 *
 * **Not from here.** The chip asks `verdictFor` — the domain's closed table —
 * for the verdict, and draws the words it is given. A screen cannot invent a
 * verdict, cannot spell one of its own, and cannot show a verdict the report
 * does not carry. That is the whole point: the run's own records decide the
 * outcome, and the screen only says it out loud.
 *
 * ## The colour of each verdict
 *
 * Green for a clean run, red for a confirmed bug, amber for *"needs a
 * person"*, and the quiet text colour for everything that established
 * nothing. **An inconclusive run is never red and never green** — it did not
 * break the boss, and a red chip would say it did (PDS §5.3 C, §5.4).
 */

/**
 * The classes each tone wears.
 *
 * The chip's own class holds the quiet shape — a small box, a hairline, 12px
 * semibold — and the tone only moves the **colour**. The colour utilities sit
 * above the components layer, so they win over the chip's own border colour.
 */
const TONE_CLASS: Readonly<Record<VerdictTone, string>> = {
  pass: 'text-arena-pass border-arena-pass/40',
  fail: 'text-arena-fail border-arena-fail/40',
  warn: 'text-arena-warn border-arena-warn/40',
  mute: '',
}

/**
 * The chip.
 *
 * The chip's words are a **pair** (English and Thai), and the room draws one
 * language at a time — so the chip says the same thing in the reader's
 * language without ever carrying both at once.
 */
export function ResultVerdictChip({
  outcome,
  testId,
}: {
  /** The outcome word, as the records hold it. */
  outcome: string
  /** The test id the guard reads it by. */
  testId?: string
}) {
  const verdict = verdictFor(outcome)

  return (
    <span
      className={`arena-chip ${TONE_CLASS[verdict.tone]}`}
      data-verdict={verdict.kind}
      data-testid={testId}
    >
      <Bilingual en={verdict.label.en} th={verdict.label.th} />
    </span>
  )
}

/**
 * The sentence that says what the verdict means.
 *
 * One sentence, looked up — the same answer as the chip's, in words a reader
 * does not have to decode. A screen that shows the chip without this says
 * *"something"*, and the player is left to guess which.
 */
export function ResultVerdictMeaning({
  outcome,
  testId,
  className,
}: {
  /** The outcome word, as the records hold it. */
  outcome: string
  /** The test id the guard reads it by. */
  testId?: string
  /** The classes the sentence takes. */
  className?: string
}) {
  const verdict = verdictFor(outcome)

  return (
    <p className={className} data-verdict={verdict.kind} data-testid={testId}>
      <Bilingual en={verdict.meaning.en} th={verdict.meaning.th} />
    </p>
  )
}
