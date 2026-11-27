import { z } from 'zod'

/**
 * The model's judgement of what a run found (D-181).
 *
 * > **the model reads the evidence and says what it means**
 *
 * ## What the answer is
 *
 * **Four fields, flat and strict** ✅ ✅ — the same shape the plan's answer
 * has ✅ ✅ ⇒ ⇒ ⇒ and the **schema travels with the request** ✅ ✅ ⇒ ⇒ ⇒ so
 * the answer is parsed against it before it is read ✅ ✅.
 *
 * - **`verdict`** — one of three ✅ ✅: *about the change* ✅ ✅, *unrelated*
 *   ✅ ✅, or *cannot tell* ✅ ✅ ⇒ ⇒ ⇒ **a free sentence could not be
 *   checked** ✅ ✅ ⇒ ⇒ ⇒ and these three can ✅ ✅.
 * - **`what`** — one sentence about what the output says ✅ ✅.
 * - **`where`** — the files this run knows, that the model points at ✅ ✅.
 * - **`next`** — one sentence about what to do ✅ ✅.
 *
 * ## What the mapping refuses
 *
 * **A file this run does not know** ✅ ✅ — the model's `where` is filtered
 * to the files the rows hold ✅ ✅ ⇒ ⇒ ⇒ and **an answer that named none of
 * them is refused** ✅ ✅ ⇒ ⇒ ⇒ ⇒ because a judgement that points at
 * nothing is not a judgement ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **And nothing else is repaired** ✅ ✅ — a judgement is the model's own
 * reading ✅ ✅ and a repaired one would be a judgement nobody wrote ✅ ✅.
 */

/** The three answers to *"is this about the change?"* — and no others. */
export const JUDGEMENT_VERDICTS = ['about_the_change', 'unrelated', 'cannot_tell'] as const

/** What the model answered. */
export type JudgementVerdict = (typeof JUDGEMENT_VERDICTS)[number]

/** The wire shape — flat, and strict. */
export const ModelJudgementWireSchema = z
  .object({
    verdict: z.enum(JUDGEMENT_VERDICTS),
    what: z.string().min(1),
    where: z.array(z.string().min(1)).max(5),
    next: z.string().min(1),
  })
  .strict()

/** The judgement, as the report carries it. */
export type ModelJudgement = {
  /** *about the change*, *unrelated*, or *cannot tell*. */
  readonly verdict: JudgementVerdict
  /** What the output says — the model's own words. */
  readonly what: string
  /** The files this run knows, that the model pointed at. */
  readonly where: readonly string[]
  /** What to do — the model's own words. */
  readonly next: string
}

/**
 * The mapping — **the model's answer judged by this project's own rules**.
 *
 * **The files this run knows** are the changed files and the tests that read
 * the change ✅ ✅ — the two lists the prompt gave the model ✅ ✅ ⇒ ⇒ ⇒ so
 * a name is checked against **the same list the model was shown** ✅ ✅ ⇒ ⇒ ⇒
 * ⇒ ⇒ and a model cannot point at a file the run never heard of ✅ ✅.
 */
export function modelJudgementToJudgement(
  answer: z.infer<typeof ModelJudgementWireSchema>,
  known: { readonly changed: readonly string[]; readonly tests: readonly string[] },
): { ok: true; judgement: ModelJudgement } | { ok: false; reason: string } {
  const files = new Set<string>([...known.changed, ...known.tests])

  // **Only the names this run knows** — and **an answer that named none of
  // them is refused**, because a judgement that points at nothing is not a
  // judgement ✅ ✅.
  const where = answer.where.filter((file) => files.has(file))

  if (answer.where.length > 0 && where.length === 0) {
    return {
      ok: false,
      reason:
        'the model pointed at files this run does not know, and a judgement that points at nothing is not a judgement',
    }
  }

  return {
    ok: true,
    judgement: {
      verdict: answer.verdict,
      what: answer.what,
      where,
      next: answer.next,
    },
  }
}
