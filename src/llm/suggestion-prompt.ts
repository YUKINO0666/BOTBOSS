import type { Mission } from '@/domain/missions/mission'
import type { SuggestionEvidence } from '@/domain/exploration/suggestion-source'
import type { SuggestionOrigin } from '@/domain/exploration/suggestion'
import type { TargetPage } from '@/domain/targets/target-page'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The prompt the model is asked to answer, when it is asked for suggestions.
 *
 * ## What the model is allowed to see
 *
 * Four things, and the list is short on purpose:
 *
 * 1. **The mission's brief** — the objective and the guarantees the store is
 *    supposed to keep. **Not** the mission's `defectIds`, and **not** its
 *    Thai hint: a proposer handed the answer would not be looking for
 *    anything (D-023 rule 3, D-046). The brief is the question.
 * 2. **The target's declaration** — where it lives and which of its own paths
 *    a run may touch, so the model does not propose a journey the guard would
 *    refuse.
 * 3. **The run's evidence** — what the run checked and what came of it. This
 *    is the *evidence* the spec means (spec §6 stage 3: *"suggest additional
 *    tests based on evidence"*), and it is the run's **own** words: the checks
 *    it made and their verdicts. The run's conclusion is **not** in it — a
 *    proposer is handed what the run saw, not what the run decided, so it
 *    cannot be handed a finding it did not make.
 * 4. **The target's real pages**, fetched read-only through the same guard a
 *    run uses, so the selectors it writes are selectors that exist.
 *
 * ## What the prompt has to get right
 *
 * A suggestion is **shown to a person before it runs**, and the person
 * approves it (D-035). So the prompt has to make the model write the way
 * this project reads a suggestion: a title that says what it proposes, a
 * reason that says why it follows from the evidence, every step with a why of
 * its own, and every check naming the step it is about.
 *
 * The rules are in the **system** prompt and the facts in the **user** prompt.
 * That split is not a style choice: the rules are the same for every mission,
 * and the facts are what change.
 */

/** How much of one page's markup goes into the prompt. */
export const MAX_SUGGESTION_PAGE_CHARS = 20_000

/** What the model is told. */
export const SUGGESTION_SYSTEM_PROMPT = `You suggest additional tests for BOT BOSS ARENA, an automated browser-testing arena.

A suggestion is a proposal for what a test run should try NEXT. It follows a run that has already gathered some evidence. A person is shown the suggestion — its title, why it follows from the evidence, every step with what it may do and its reason, and every check it expects to make — and approves it before anything runs. Then a browser executes exactly the steps you wrote. There is no other way to touch the page: no JavaScript, no shell, no code of yours ever runs in the target.

THE RULES

1. Use only the actions listed below, and give each step exactly the fields its action takes. A step that carries a field its action does not have is refused, and so is the whole answer.
2. Every step needs a "why": one sentence saying what the step is there for.
3. The risk classes are "read", "write" and "destructive". A "click" may change the target's state whatever you write, so a click is at least a "write". Never call a click "read". Never use "destructive": only a person can authorise destroying something, and a suggestion that asks for it is refused.
4. A check says what the run should have found, and names the step it is about by number. The first step is 0.
5. A text check ("text_is", "text_contains", "text_lacks", "amount_is", "element_present") can only be about a step that READS ("read_text"). A "url_is" check can only be about a step that NAVIGATES ("navigate"). A check about any other kind of step can never be judged, and it is refused.
6. Write selectors that exist on the pages you were given. Copy them out of the markup. If you need a page you were not given, choose a step that leads to a page you were given.
7. Only navigate to paths the target allows, and only to the target's own origin.
8. Suggest what the run did NOT already look at. The run's evidence tells you what it checked; the point of a suggestion is the next question, not the same question again.
9. Keep the suggestion short. It must fit in the number of actions the run has left, which is told to you below. A suggestion that does not fit is refused.
10. "amounts_match" is the only check that compares the target's own numbers with each other. Every other check compares what was read with a value you wrote down, so a failure of one of those may be your own mistake rather than the store's.
11. Every suggestion says whether it is sure what it means: "ambiguous" is true when the evidence does not settle what should happen, and then a person has to decide rather than the runner guess.
12. The two roles look for different things. The "explorer" follows the evidence down a route the run did not walk. The "chaos" tries a bounded edge case or an invalid input the run did not try. Say which one each suggestion is.

THE ACTIONS

navigate      { "url": string }
click         { "selector": string }
fill          { "selector": string, "text": string }
select        { "selector": string, "value": string }
read_text     { "selector": string }
screenshot    { "label": string }
wait_for      { "selector": string } or { "timeoutMs": number }
read_console  { "level": "error" | "warning" | "info" }
read_response { "of": "last" | "navigation" }
read_source   { "contains": string, "maxLength": number }
read_cookies  { "domain": string }

Only the fields shown are used. "screenshot" may leave out "label"; "wait_for" takes a selector or a timeout, not both; "read_console" may leave out "level"; "read_response" may leave out "of"; "read_source" may leave out both; "read_cookies" may leave out "domain".

THE CHECKS

amounts_match   { "terms": [{ "step": number, "sign": 1 | -1 }], "total": number, "tolerance": number }
text_is         { "step": number, "text": string }
text_contains   { "step": number, "text": string }
text_lacks      { "step": number, "text": string }
amount_is       { "step": number, "amount": number, "tolerance": number }
url_is          { "step": number, "url": string }
element_present { "step": number }

"tolerance" is how much two amounts may differ and still be "the same"; use 0.01 unless the page's numbers are rounded. In "amounts_match", "terms" are the lines the page printed, in the order it printed them, each with the sign the page uses for it (1 to add, -1 to take away), and "total" is the step that printed the total.

THE ANSWER

{ "suggestions": [ { "origin": "explorer" | "chaos", "title": string, "why": string, "ambiguous": boolean, "steps": [ ... ], "checks": [ ... ] } ] }

Every step is an object with "type", the fields of that action, a "why", and optionally a "risk". Every check is an object with "kind", the fields of that kind, and the "step" it is about.`

/** What the model is asked, for one run's evidence and one target. */
export type SuggestionPromptContext = {
  /** The mission the run was for. */
  mission: Mission
  /** Where a run may go. */
  target: TargetDeclaration
  /** What the run saw. */
  evidence: SuggestionEvidence
  /** The target's real pages. */
  pages: readonly TargetPage[]
  /** The paths that could not be read, and why. */
  refused?: readonly { url: string; reason: string }[]
  /**
   * Which role is being asked for, when the caller wants one.
   *
   * Absent means both. It is put in the prompt so the model does not answer
   * with two explorers when the arena asked for one chaos tester.
   */
  origin?: SuggestionOrigin
  /**
   * What was wrong with the previous answer, when there was one.
   *
   * The model gets one more try, and the second try says what was refused
   * and why. A model that is told "your step 3 carried a url" fixes step 3.
   */
  complaint?: string
}

/** The prompt, in the two parts an adapter takes. */
export function buildSuggestionPrompt(context: SuggestionPromptContext): {
  system: string
  user: string
} {
  return {
    system: SUGGESTION_SYSTEM_PROMPT,
    user: buildUserPrompt(context),
  }
}

/** The facts, for one run's evidence and one target. */
function buildUserPrompt(context: SuggestionPromptContext): string {
  const { mission, target, pages, evidence } = context

  const lines: string[] = []

  lines.push('THE MISSION')
  lines.push(`id: ${mission.id}`)
  lines.push(`title: ${mission.titleEn}`)
  lines.push(`objective: ${mission.objectiveEn}`)
  lines.push('the store is supposed to guarantee:')
  for (const criterion of mission.successCriteria) {
    lines.push(`- ${criterion.en}`)
  }

  lines.push('')
  lines.push('THE TARGET')
  lines.push(`origin: ${target.origin}`)
  lines.push(`paths a run may touch: ${[...target.paths.allowed].join(' ')}`)
  for (const collection of target.paths.collections ?? []) {
    lines.push(
      `paths under ${collection.prefix} that may be touched: ${collection.ids.join(' ')}`,
    )
  }

  lines.push('')
  lines.push('WHAT THE RUN FOUND')
  lines.push(`the run used ${evidence.actionsUsed} of its ${evidence.maxActions} actions`)
  lines.push(
    `the run stopped because: ${evidence.stop.reason} — ${evidence.stop.detail}`,
  )
  lines.push('the run checked:')
  if (evidence.checks.length === 0) {
    lines.push('- nothing it could report')
  }
  for (const check of evidence.checks) {
    lines.push(`- ${check.says} — ${check.verdict} (${check.reason})`)
  }
  lines.push(
    `a suggestion may use at most ${Math.max(0, evidence.maxActions - evidence.actionsUsed)} actions, because that is what the run has left`,
  )

  lines.push('')
  lines.push('THE ROLE BEING ASKED FOR')
  lines.push(
    context.origin === undefined
      ? 'both: one "explorer" suggestion and one "chaos" suggestion'
      : `only the "${context.origin}" one`,
  )

  lines.push('')
  lines.push('THE PAGES (fetched read-only, just now)')
  if (pages.length === 0) {
    lines.push('none could be read')
  }
  for (const page of pages) {
    lines.push('')
    lines.push(`--- ${page.url} (status ${page.status}) ---`)
    lines.push(cut(page.body, MAX_SUGGESTION_PAGE_CHARS))
  }

  if (context.refused !== undefined && context.refused.length > 0) {
    lines.push('')
    lines.push('PAGES THAT COULD NOT BE READ')
    for (const refusal of context.refused) {
      lines.push(`- ${refusal.url}: ${refusal.reason}`)
    }
  }

  if (context.complaint !== undefined) {
    lines.push('')
    lines.push('YOUR PREVIOUS ANSWER WAS REFUSED')
    lines.push(context.complaint)
    lines.push('Answer again, fixing that.')
  }

  return lines.join('\n')
}

/**
 * Cut a page to a limit that says so.
 *
 * A cut that announces itself is honest; a cut that does not is a page that
 * looks complete and is not, and a model that writes a selector for a
 * fragment it cannot see will write a selector that does not exist.
 */
function cut(text: string, limit: number): string {
  if (text.length <= limit) return text
  return `${text.slice(0, limit)}\n\n[... cut here: the page is longer than ${limit} characters ...]`
}
