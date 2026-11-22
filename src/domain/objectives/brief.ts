import { z } from 'zod'

/**
 * The objective a person writes themselves — **M11-T1**, the first P1 item.
 *
 * ## What it is
 *
 * A **mission** is the project's own question ("find the bug where the total
 * is wrong"). An **objective** is the **person's** question, in the person's
 * own words: *"the discount code is not applied to my basket"*, *"a customer
 * who signed out can still see the order"*.
 *
 * The two are the same shape — a question, and what the person expects to be
 * true afterwards — because the arena already knows how to take a question
 * and a set of expectations and turn them into a plan and a set of checks.
 * What is new is **whose** question it is, and **where** it came from.
 *
 * ## The words are the person's, and stay the person's
 *
 * **One field, any language** — the PM's answer (2026-11-22). There is no
 * second field and no translation: an objective written in Thai is stored in
 * Thai and shown in Thai, and one written in English is stored in English.
 * The arena's own **labels** stay bilingual (the house's rule: headings and
 * labels in English, explanatory detail in Thai) — but a person's question is
 * **content**, not copy, and copying it into another language would be
 * writing something the person did not say.
 *
 * ## The bounds are here so a page cannot be a wall of text
 *
 * The objective is **one question** — so it is bounded (2 000 characters),
 * and the expectations are a **short list** (at most twenty, each a line).
 * A bound that is too high is a page that cannot be read; a bound that is
 * too low is a question the person cannot finish. These are the bounds the
 * arena's other text uses, and they say so in the schema.
 *
 * ## And it is a **value**, never a rule
 *
 * The checks that come from an objective are the **person's own expectations**
 * — the target disagreeing with them is a *suspicion*, not a contradiction
 * the target made with itself. The strength of a finding is a property of
 * its **kind** (D-041, D-045), so an objective can never be promoted into a
 * confirmed failure — this module only says what the person wrote; the
 * verdict belongs to the verifier and the wording to the report.
 */

/** The most an objective may say. */
export const MAX_OBJECTIVE_CHARS = 2_000

/** The most an expectation may say. */
export const MAX_EXPECTATION_CHARS = 500

/** The most expectations an objective may carry. */
export const MAX_EXPECTATIONS = 20

export const ObjectiveBriefSchema = z
  .object({
    /**
     * The question, in the person's own words.
     *
     * Trimmed at the edges — a question with a trailing space is the same
     * question — and **never** translated, never rewritten and never
     * completed: the words are the person's.
     */
    objective: z.string().trim().min(1).max(MAX_OBJECTIVE_CHARS),
    /**
     * What the person expects to be true afterwards.
     *
     * **Optional, and empty by default** — a person may ask a question
     * without saying what the answer should look like, and the planner reads
     * the objective alone. Each line is one expectation.
     */
    expectations: z.array(z.string().trim().min(1).max(MAX_EXPECTATION_CHARS)).max(MAX_EXPECTATIONS),
  })
  .strict()

export type ObjectiveBrief = z.infer<typeof ObjectiveBriefSchema>

/**
 * The brief, or the reason it cannot be one.
 *
 * **Pure** — it reads nothing and writes nothing. The reason is a sentence a
 * person can read, because the door shows it: *"the objective is empty"* is
 * something a person can fix, and *"the objective could not be read"* is not.
 */
export function parseObjectiveBrief(input: unknown): {
  ok: true
  brief: ObjectiveBrief
} | {
  ok: false
  reason: string
} {
  const parsed = ObjectiveBriefSchema.safeParse(input)
  if (parsed.success) return { ok: true, brief: parsed.data }

  const first = parsed.error.issues[0]
  const path = first?.path.join('.') ?? ''
  const where = path === '' ? '' : ` (${path})`
  return {
    ok: false,
    reason: `the objective cannot be used${where}: ${first?.message ?? 'it is not an objective'}`,
  }
}

/**
 * The brief, with the expectations that say nothing left out.
 *
 * A person who typed a blank line wrote nothing, and an expectation that
 * says nothing is not an expectation — it would be a line in the prompt that
 * the model would have to guess about. The blank lines are dropped **here**,
 * in one place, so every reader of a brief sees the same list.
 */
export function briefExpectations(brief: ObjectiveBrief): string[] {
  return brief.expectations.filter((expectation) => expectation.trim() !== '')
}

/** How a plan's id is made — a digest, given to the domain rather than reached for. */
export type Fingerprint = (value: string) => string

/**
 * The id a plan for an objective carries.
 *
 * **Namespaced, and it says what it is** — the level's plans carry
 * `level:<seed>` (M9-T11), and an objective's carry `objective:<digest>`.
 * The catalogue's missions are `m1-…`, so this value is **never** a mission
 * id: the catalogue does not have it, the run's row keeps its **mission**
 * column empty ✅, and the report takes the objective from the run's own
 * column instead ✅.
 *
 * The digest is of the **objective's words** — so two people who wrote the
 * same question share an id, which is honest (it is the same question), and
 * two different questions do not ✅. The digest is a **hash**, never the
 * words themselves ✅ — the words are the person's, and the id is a label.
 */
export function objectiveMissionId(brief: ObjectiveBrief, fingerprint: Fingerprint): string {
  return `objective:${fingerprint(brief.objective)}`
}
