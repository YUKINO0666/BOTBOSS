import type { Mission } from '@/domain/missions/mission'
import { briefExpectations, type ObjectiveBrief } from '@/domain/objectives/brief'
import type { TargetPage } from '@/domain/targets/target-page'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The prompt the model is asked to answer.
 *
 * ## What the model is allowed to see
 *
 * Three things, and the list is short on purpose:
 *
 * 1. **The mission's brief** — the objective and the guarantees the store is
 *    supposed to keep. **Not** the mission's `defectIds`, and **not** its
 *    hint: the catalogue says a criterion "never name the defect", and a
 *    planner that was handed the defect's id would not be looking for
 *    anything. The brief is the question, and nothing else is.
 * 2. **The target's declaration** — where it lives and which of its own
 *    paths a run may touch. The model is told the allowlist so it does not
 *    write a step the guard will refuse: a plan that navigates to a path the
 *    target did not declare is a plan that fails on its first step.
 * 3. **The target's real pages**, fetched read-only through the same guard a
 *    run uses. This is the part that makes the plan worth anything: a model
 *    that has seen the markup writes selectors that exist, instead of
 *    guessing at them and leaving the person to approve a plan full of
 *    guesses.
 *
 * ## What the prompt has to get right
 *
 * The plan is not the model's to have — it is the **person's** to approve
 * (D-035). So the prompt has to make the model write the way this project
 * reads a plan: every step says what it does and why, every step carries the
 * risk it really has, every check names the step it is about, and no check
 * asks about a step that could never answer it.
 *
 * The rules are in the **system** prompt and the facts in the **user**
 * prompt. That split is not a style choice: the rules are the same for every
 * mission, and the facts are what change.
 */

/** How much of one page's markup goes into the prompt. */
export const MAX_PAGE_CHARS = 20_000

/** What the model is told. */
export const PLAN_SYSTEM_PROMPT = `You write test plans for BOT BOSS ARENA, an automated browser-testing arena.

A plan is a list of steps and a list of checks. A person is shown the plan — every step with its action, its risk and the reason it is there, and every check the plan expects — and approves it before anything runs. Then a browser executes exactly the steps you wrote. There is no other way to touch the page: no JavaScript, no shell, no code of yours ever runs in the target.

THE RULES

1. Use only the actions listed below, and give each step exactly the fields its action takes. A step that carries a field its action does not have is refused, and so is the whole plan.
2. Every step needs a "why": one sentence saying what the step is there for.
3. The risk classes are "read", "write" and "destructive". A "click" may change the target's state whatever you write, so a click is at least a "write". Never call a click "read". Never use "destructive": only a person can authorise destroying something, and a plan that asks for it is refused.
4. A check says what the run should have found, and names the step it is about by number. The first step is 0.
5. A text check ("text_is", "text_contains", "text_lacks", "amount_is", "element_present") can only be about a step that READS ("read_text"). A "url_is" check can only be about a step that NAVIGATES ("navigate"). A check about any other kind of step can never be judged, and it is refused.
6. Write selectors that exist on the pages you were given. Copy them out of the markup. If you need a page you were not given, choose a step that leads to a page you were given.
7. Only navigate to paths the target allows, and only to the target's own origin.
8. Test what the objective asks for. Do not tour the site, and do not add steps the objective does not need.
9. Keep the plan short — at most 30 steps.
10. "amounts_match" is the only check that compares the target's own numbers with each other. Every other check compares what was read with a value you wrote down, so a failure of one of those may be your own mistake rather than the store's.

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

{ "steps": [ ... ], "checks": [ ... ] }

Every step is an object with "type", the fields of that action, a "why", and optionally a "risk". Every check is an object with "kind", the fields of that kind, and the "step" it is about.`

/** What the plan is for: a mission the project ships, or an objective a person wrote. */
export type PlannerBrief =
  | { kind: 'mission'; mission: Mission }
  | { kind: 'objective'; brief: ObjectiveBrief }

/** What the model is asked, for one question and one target. */
export type PlanPromptContext = {
  /** The question the plan is for. */
  brief: PlannerBrief
  /** Where the run may go. */
  target: TargetDeclaration
  /** The target's real pages. */
  pages: readonly TargetPage[]
  /** The paths that could not be read, and why. */
  refused?: readonly { url: string; reason: string }[]
  /**
   * What was wrong with the previous answer, when there was one.
   *
   * The model gets one more try, and the second try says what was refused
   * and why. A model that is told "your step 3 carried a url" fixes step 3;
   * a model that is only told "no" tends to try the same thing again.
   */
  complaint?: string
}

/** The prompt, in the two parts an adapter takes. */
export function buildPlanPrompt(context: PlanPromptContext): { system: string; user: string } {
  return {
    system: PLAN_SYSTEM_PROMPT,
    user: buildUserPrompt(context),
  }
}

/** The facts, for one question and one target. */
function buildUserPrompt(context: PlanPromptContext): string {
  const { brief, target, pages } = context

  const lines: string[] = []

  if (brief.kind === 'mission') {
    lines.push('THE MISSION')
    lines.push(`id: ${brief.mission.id}`)
    lines.push(`title: ${brief.mission.titleEn}`)
    lines.push(`objective: ${brief.mission.objectiveEn}`)
    lines.push('the store is supposed to guarantee:')
    for (const criterion of brief.mission.successCriteria) {
      lines.push(`- ${criterion.en}`)
    }
  } else {
    // **The objective a person wrote** (M11-T1). Their words, in the order
    // they wrote them, and **not** translated and **not** completed — a plan
    // written for a question nobody asked is a plan about something else.
    lines.push('THE OBJECTIVE (written by the person who will read the report)')
    lines.push(`objective: ${brief.brief.objective}`)
    const expectations = briefExpectations(brief.brief)
    if (expectations.length > 0) {
      lines.push('what the person expects:')
      for (const expectation of expectations) {
        lines.push(`- ${expectation}`)
      }
    }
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
  lines.push('THE PAGES (fetched read-only, just now)')
  if (pages.length === 0) {
    lines.push('none could be read')
  }
  for (const page of pages) {
    lines.push('')
    lines.push(`--- ${page.url} (status ${page.status}) ---`)
    lines.push(cut(page.body, MAX_PAGE_CHARS))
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
