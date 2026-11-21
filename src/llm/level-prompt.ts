import type { AppKindId } from '@/domain/rogue/app-kinds'
import { appOf } from '@/domain/rogue/level-app'
import { diagnosisWords, type FaultFamily } from '@/domain/rogue/fault-grammar'
import {
  findPromptLeaks,
  type PromptFamilyBlock,
} from '@/domain/rogue/level/prompt-guard'
import { latinTokens } from '@/domain/rogue/wording'
import { REDACTED } from '@/llm/redact'

/**
 * The prompt the model is asked to answer with a level (M9-T8).
 *
 * ## What the model is allowed to see
 *
 * Two things, and the list is short on purpose:
 *
 * 1. **The app** — which project under test this is, the kinds of page it
 *    has, and the areas a fault of it can live in. The app is a **parameter**
 *    (D-085), so the arena tells the model what the project is and never what
 *    a product or a task is.
 * 2. **The bosses it may hide** — each one's **public brief** (its code, its
 *    name, its area, its difficulty and the promise it must keep, in two
 *    languages) and each of its **scenarios** by id and by the pages that
 *    scenario walks.
 *
 * ## What the prompt must not hold
 *
 * The **symptom** — what the broken app actually does — and the **family id**,
 * which is the answer in words. A model shown the symptom is not looking for
 * anything.
 *
 * So the prompt is **checked** before it is sent, by the guard in
 * `src/domain/rogue/level/prompt-guard.ts`: no family id, no symptom, no
 * scenario's note, and no family may use its own diagnosis's words.
 *
 * The last one is checked on the family's **own** words — `familyOwnText` —
 * and not on the whole block, because the block also carries the arena's own
 * labels ("name:", "area:", "scenarios:"), which are said about **every**
 * boss alike and so identify nobody. The labels are declared once, in
 * `PROMPT_LABELS`, and a test holds the two together: every word the prompt
 * says about a family is either the family's own — and therefore checked — or
 * one of the arena's labels.
 *
 * The check is a function in the source, so it can be broken on purpose and
 * shown to go red (rule 9).
 *
 * ## The rules are in the system prompt, the facts in the user prompt
 *
 * That split is not a style choice: the rules are the same for every app, and
 * the facts are what change.
 */

/** What the model is told. */
export const LEVEL_SYSTEM_PROMPT = `You write levels for BOT BOSS ARENA, a game in which a tester is sent into a project under test to find a fault nobody has named yet.

A level is data. You write four things: the boss the level hides, the kinds of page the level has, and the sentence the tester is set — in English and in Thai.

THE RULES

1. Choose exactly one boss from the list you are given, and exactly one of that boss's scenarios. Every other boss and every other scenario is refused.
2. "archetypes" must list every kind of page the scenario walks. You may list more kinds of page than the scenario walks, but never fewer.
3. The objective is the promise the project makes, written so that a tester can go and check it. Write it in English and write it in Thai, saying the same thing in both.
4. The objective must never say what is broken. It states what must be true, never what is wrong. If you can only describe the fault, you have not written an objective.
5. Never name a fault, a defect or an internal identifier. You know the boss by its code and by its name only.
6. Use only the kinds of page the project has. A kind of page the project does not have is refused.

THE ANSWER

{ "boss": { "code": "string", "scenario": "string" }, "archetypes": ["string"], "objectiveEn": "string", "objectiveTh": "string" }`

/** What the model is asked, for one app. */
export type LevelPromptContext = {
  /** Which project under test the level is a level of. */
  readonly app: AppKindId
  /** The bosses the level may hide — the offered families of that app. */
  readonly families: readonly FaultFamily[]
  /**
   * What was wrong with the previous answer, when there was one.
   *
   * The model gets one more try, and the second try says what was refused
   * and why. A model that is told "you named a scenario that does not exist"
   * fixes the scenario; a model that is only told "no" tends to try the same
   * thing again.
   */
  readonly complaint?: string
}

/** The prompt, in the two parts an adapter takes. */
export type LevelPrompt = {
  system: string
  user: string
}

/** What building the prompt answered. */
export type LevelPromptResult =
  | { ok: true; prompt: LevelPrompt }
  | { ok: false; reason: string }

/**
 * Build the prompt — and refuse to build one that carries the answer.
 *
 * The refusal is a refusal and not an exception: a prompt that leaks is a
 * **server's** mistake, and the caller has to be told about it in words
 * rather than have a stack trace.
 */
export function buildLevelPrompt(context: LevelPromptContext): LevelPromptResult {
  const blocks = context.families.map((family) => ({
    family,
    own: familyOwnText(family),
  }))

  // **The complaint is made safe before it goes in** ✅ ✅ ✅ — it is the one
  // part of the prompt that is not a block ✅ ✅ ✅, so the guard below does
  // not hold it ✅ ✅ ⚠️ ✅ (D-129 ✅ ✅).
  const complaint =
    context.complaint === undefined
      ? undefined
      : safeComplaint(context.complaint, context.families)

  // **And if a word of the symptom survived, the prompt is refused** ✅ ✅ ✅
  // — fail closed ✅ ✅ ✅ ✅, and the refusal says which word ✅ ✅ ✅ ✅.
  if (complaint !== undefined) {
    const leaked = complaintLeaks(complaint, context.families)
    if (leaked.length > 0) {
      return {
        ok: false,
        reason: `the complaint would have carried a word of the symptom ("${leaked.join('", "')}"), so the prompt was not sent`,
      }
    }
  }

  const prompt: LevelPrompt = {
    system: LEVEL_SYSTEM_PROMPT,
    user: userPrompt(context, blocks, complaint),
  }

  const leaks = findPromptLeaks(`${prompt.system}\n${prompt.user}`, blocks)
  if (leaks.length > 0) {
    const said = leaks.map((leak) => `${leak.family} ${leak.what}`).join('; ')
    return {
      ok: false,
      reason: `the prompt would have carried the answer with it, so it was not sent — ${said}`,
    }
  }

  return { ok: true, prompt }
}

/**
 * The arena's own **labels** — the words the prompt says about **every** boss
 * alike.
 *
 * They identify nobody: a reader sees them about every boss, so a word among
 * them is no more a hint about one fault than about another. They are
 * declared **once**, here, so that the block is rendered from them and the
 * guard's comparison can say which words are the arena's.
 */
export const PROMPT_LABELS = {
  name: 'name:',
  nameTh: 'name (Thai):',
  area: 'area:',
  difficulty: 'difficulty:',
  promise: 'the promise it must keep:',
  promiseTh: 'the promise it must keep (Thai):',
  scenarios: 'scenarios:',
  walks: 'walks',
} as const

/**
 * The family's **own** words — everything the prompt says about this family.
 *
 * This is what the guard is held to: the code, the two names, the area, the
 * difficulty, the promise in both languages, and every scenario's id and the
 * pages that scenario walks. It is the family's own data and nothing else —
 * the arena's labels are not in it, because they are said about every boss.
 */
export function familyOwnText(family: FaultFamily): string {
  return [
    family.code,
    family.titleEn,
    family.titleTh,
    family.area,
    family.difficulty,
    family.guaranteeEn,
    family.guaranteeTh,
    ...family.variants.flatMap((variant) => [variant.id, variant.route.join(', ')]),
  ].join('\n')
}

/**
 * The part of the prompt that is about one family.
 *
 * The **brief** and the **scenarios** — never the note beside a scenario, and
 * never the symptom. The labels are the arena's own; the values are the
 * family's, and the values are what `familyOwnText` hands to the guard.
 */
export function familyBlock(family: FaultFamily): string {
  const lines: string[] = []

  lines.push(`--- ${family.code} ---`)
  lines.push(`${PROMPT_LABELS.name} ${family.titleEn}`)
  lines.push(`${PROMPT_LABELS.nameTh} ${family.titleTh}`)
  lines.push(`${PROMPT_LABELS.area} ${family.area}`)
  lines.push(`${PROMPT_LABELS.difficulty} ${family.difficulty}`)
  lines.push(`${PROMPT_LABELS.promise} ${family.guaranteeEn}`)
  lines.push(`${PROMPT_LABELS.promiseTh} ${family.guaranteeTh}`)
  lines.push(PROMPT_LABELS.scenarios)
  for (const variant of family.variants) {
    lines.push(`- ${variant.id} — ${PROMPT_LABELS.walks} ${variant.route.join(', ')}`)
  }

  return lines.join('\n')
}

/**
 * The **complaint** — what was wrong with the model's last answer — with the
 * private word taken out of it (D-129).
 *
 * ## Why the complaint is not safe on its own
 *
 * The complaint is how the model is told what to fix ✅ ✅ — *"the objective
 * uses \\"result\\", which is the word the symptom uses"* ✅ ✅ — and **that
 * sentence names a word of the symptom** ✅ ✅ ⚠️ ✅.
 *
 * **The prompt guard does not see it** ✅ ✅ ⚠️ ✅ — the guard holds the
 * diagnostic words **per block** ✅ ✅ (a block is the part of the prompt about
 * one family ✅ ✅ ✅), and the complaint is **not** a block ✅ ✅ ⚠️ ✅ — so
 * the word travelled ✅ ✅ ⚠️ ✅. **Found on the live gateway** ✅ ✅ (D-128 §5
 * ✅ ✅).
 *
 * ## How far it reached, and why the fix is here
 *
 * **Nowhere near the player** ✅ ✅ ✅: the public brief is **derived from the
 * family** ✅ ✅ ✅ (the model never writes it ✅ ✅ ✅), and the model's own
 * objective is held by **the very rule** that produced the complaint ✅ ✅ ✅.
 * So the word reached **the model** ✅ ✅ ⚠️ ✅ — about the family that model
 * chose ✅ ✅ ✅ — and nowhere else ✅ ✅ ✅.
 *
 * **And the model loses nothing by not being told the word** ✅ ✅ ✅: it
 * **wrote** the objective ✅ ✅ ✅, so it knows which word it used ✅ ✅ ✅ —
 * the complaint only has to say that the word is one the project does not say
 * in public ✅ ✅ ✅ ✅.
 *
 * ## What is taken out, and what is not
 *
 * **Only what is quoted** ✅ ✅ ✅ — the complaint quotes the word it is about
 * ✅ ✅ ✅ (`the objective uses "result"` ✅ ✅ ✅) — and a quoted path ✅ ✅ ✅
 * (`there is no boss called "BOSS-99"` ✅ ✅ ✅) is **left alone** ✅ ✅ ✅
 * unless it holds a diagnostic word ✅ ✅ ✅ ✅.
 */
export function safeComplaint(
  complaint: string,
  families: readonly FaultFamily[],
): string {
  const privateWords = diagnosticWordsOf(families)
  return complaint.replace(/"([^"]*)"/g, (whole, quoted: string) => {
    if (!holdsAWordOf(quoted, privateWords)) return whole
    return `"${REDACTED}"`
  })
}

/**
 * The words of the symptom that are **still** in the complaint.
 *
 * **The check that closes the door behind the redaction** ✅ ✅ ✅: a
 * complaint that still holds one is a complaint that would carry the answer
 * ✅ ✅ ⚠️ ✅, and the prompt is **refused** ✅ ✅ ✅ (fail closed ✅ ✅ ✅ ✅).
 */
export function complaintLeaks(
  complaint: string,
  families: readonly FaultFamily[],
): string[] {
  const privateWords = diagnosticWordsOf(families)
  const found: string[] = []
  for (const match of complaint.matchAll(/"([^"]*)"/g)) {
    for (const word of latinTokens(match[1] ?? '')) {
      if (privateWords.has(word) && !found.includes(word)) found.push(word)
    }
  }
  return found
}

/** Every diagnostic word of every offered family, in one set. */
function diagnosticWordsOf(families: readonly FaultFamily[]): ReadonlySet<string> {
  const words = new Set<string>()
  for (const family of families) {
    for (const word of diagnosisWords(family)) words.add(word)
  }
  return words
}

/** Does this text hold one of these words? */
function holdsAWordOf(text: string, words: ReadonlySet<string>): boolean {
  for (const word of latinTokens(text)) {
    if (words.has(word)) return true
  }
  return false
}

/**
 * The facts: the app, the bosses, and the complaint when there is one.
 *
 * **The complaint arrives already safe** ✅ ✅ ✅ — `buildLevelPrompt` takes it
 * out of the model's own reach before it gets here ✅ ✅ ✅ (D-129 ✅ ✅).
 */
function userPrompt(
  context: LevelPromptContext,
  blocks: readonly PromptFamilyBlock[],
  complaint: string | undefined,
): string {
  const app = appOf(context.app)
  const lines: string[] = []

  lines.push('THE PROJECT UNDER TEST')
  lines.push(`id: ${app.id}`)
  lines.push(`the kinds of page it has: ${app.surfaces.join(', ')}`)
  lines.push(`where a fault of it can live: ${app.areas.join(', ')}`)

  lines.push('')
  lines.push('THE BOSSES YOU MAY HIDE (choose one, and one of its scenarios)')
  for (const block of blocks) {
    lines.push('')
    lines.push(familyBlock(block.family))
  }

  if (complaint !== undefined) {
    lines.push('')
    lines.push('YOUR PREVIOUS ANSWER WAS REFUSED')
    lines.push(complaint)
    lines.push('Answer again, fixing that.')
  }

  return lines.join('\n')
}
