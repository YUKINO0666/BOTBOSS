/**
 * The prompt the model is asked to answer about a run (D-181).
 *
 * > the model reads the evidence and says what it means
 *
 * ## What the model is allowed to see
 *
 * Five things ✅ ✅, and the list is short on purpose ✅ ✅:
 *
 * 1. **What failed** ✅ ✅ — the command, its status and its exit code ✅ ✅.
 * 2. **What the command printed** ✅ ✅ — **the excerpt** ✅ ✅ (the head and
 *    the tail of the output, cut to a limit that says so ✅ ✅) ⇒ ⇒ ⇒ and
 *    **not the whole file** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 * 3. **The change** ✅ ✅ — the files that changed and how ✅ ✅ — **as a
 *    structure** ✅ ✅ ⇒ ⇒ ⇒ and **never the diff's text** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
 * 4. **The tests that read the change** ✅ ✅ — **measured by pure code** ✅ ✅
 *    ⇒ ⇒ ⇒ ⇒ and the part the model cannot argue with ✅ ✅.
 * 5. **The files it may point at** ✅ ✅ — the two lists above ✅ ✅ ⇒ ⇒ ⇒ ⇒
 *    ⇒ ⇒ and a name outside them is **refused** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## What the prompt has to get right
 *
 * **The model is reading, not deciding** ✅ ✅ — the run already happened ✅ ✅
 * and the person already approved it ✅ ✅ ⇒ ⇒ ⇒ ⇒ so the model has nothing
 * to authorise ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and it may not claim the project is broken
 * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ — **that word belongs to a check, and this is not one**
 * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **The rules are in the system prompt and the facts in the user prompt** ✅
 * ✅ — the same split as every other prompt in this product ✅ ✅.
 */

/** How much of the prompt goes out in one piece. */
export const MAX_JUDGEMENT_PROMPT_CHARS = 20_000

/** What the model is told. */
export const MODEL_JUDGEMENT_SYSTEM_PROMPT = `You read the output of a test run and say what it means.

A developer ran a project's own test command and it failed. You are shown the command, the output it printed, the files that changed, and the tests that read those files. You answer one question: what does this failure mean?

THE RULES

1. You are reading, not deciding. The command already ran and a person already approved it. You do not authorise anything, you do not change anything, and you do not claim the project is broken — a check says that, and you are not a check.
2. "verdict" is one of three:
   - "about_the_change": the failure is in the code that changed, or in something the change reached;
   - "unrelated": the failure has nothing to do with the change;
   - "cannot_tell": the output does not say enough to tell. Use this rather than guessing.
3. "what" is one sentence saying what the output says happened. Quote the failing test's own name when the output gives one.
4. "where" is the files you are pointing at, and only from the list given below. A name outside that list is refused, and so is the whole answer. Use an empty list when the output does not point at a file.
5. "next" is one sentence saying what a developer should do next. Say what to look at, not what to change.

THE ANSWER

{ "verdict": "...", "what": "...", "where": [ ... ], "next": "..." }`

/** What the model is told about one run. */
export type ModelJudgementPromptContext = {
  /** The command that failed, as a person reads it. */
  readonly label: string
  /** What came of it. */
  readonly status: string
  /** Its exit code, when it had one. */
  readonly exitCode?: number
  /** What the command printed — the excerpt, cut to a limit that says so. */
  readonly excerpt: string
  /** The files that changed, project-relative. */
  readonly changed: readonly string[]
  /** The tests that read the change, project-relative. */
  readonly tests: readonly string[]
  /** The complaint from the last answer, when this is a retry. */
  readonly complaint?: string
}

/** What the model is asked. */
export function buildModelJudgementPrompt(
  context: ModelJudgementPromptContext,
): { readonly system: string; readonly user: string } {
  const lines: string[] = []

  lines.push('WHAT FAILED')
  lines.push(`command: ${context.label}`)
  lines.push(`status: ${context.status}`)
  if (context.exitCode !== undefined) lines.push(`exit code: ${context.exitCode}`)
  lines.push('')
  lines.push('WHAT THE COMMAND PRINTED')
  lines.push('(the head and the tail of the output; the cut says how many lines are between)')
  lines.push(context.excerpt === '' ? '(it printed nothing)' : context.excerpt)
  lines.push('')
  lines.push('THE FILES THAT CHANGED')
  lines.push(
    context.changed.length === 0
      ? '(none this run knows)'
      : context.changed.map((file) => `- ${file}`).join('\n'),
  )
  lines.push('')
  lines.push('THE TESTS THAT READ THE CHANGE')
  lines.push(
    context.tests.length === 0
      ? '(none this run knows)'
      : context.tests.map((file) => `- ${file}`).join('\n'),
  )
  lines.push('')
  lines.push('THE FILES YOU MAY POINT AT')
  lines.push(
    [...context.changed, ...context.tests].length === 0
      ? '(none)'
      : [...context.changed, ...context.tests].map((file) => `- ${file}`).join('\n'),
  )

  if (context.complaint !== undefined) {
    lines.push('')
    lines.push('YOUR LAST ANSWER WAS REFUSED')
    lines.push(context.complaint)
    lines.push('Answer again, in the same shape.')
  }

  const user = lines.join('\n').slice(0, MAX_JUDGEMENT_PROMPT_CHARS)

  return { system: MODEL_JUDGEMENT_SYSTEM_PROMPT, user }
}
