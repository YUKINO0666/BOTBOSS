import type { AppKind } from '@/domain/rogue/app-kind'
import type { AppKindId } from '@/domain/rogue/app-kinds'
import {
  FAULT_FAMILIES,
  canJudge,
  offeredFamilies,
  type FaultFamily,
} from '@/domain/rogue/fault-grammar'
import { parseLevel, type Level } from '@/domain/rogue/level'
import { LevelDraftSchema, type LevelDraft } from '@/domain/rogue/level/draft'

/**
 * The **level author** — the seam between the arena and whoever writes the
 * level (M9-T8, M9-T9).
 *
 * ## What an author does
 *
 * A level is **data** (D-072 §3), and something has to write it. There are
 * two writers:
 *
 * - the **model**, which picks the boss, picks the pages and writes the
 *   objective in two languages (`src/llm/model-level.ts`);
 * - the **grammar's own draw**, which does the same thing from a seed and
 *   nothing else (`procedural.ts`).
 *
 * Both answer through this one seam, so the caller does not know which one it
 * has — and, more importantly, so the **rule 8** decision has only one place
 * to live: the arena chooses the author **once**, from the environment, in
 * `src/runner/orchestrator/level-author-factory.ts`, and a model path that
 * cannot write a level **refuses** rather than quietly drawing one and
 * calling itself `llm`.
 *
 * ## The app comes with the request, not from the author
 *
 * A world is **one app** (D-094, D-097), and a level runs inside that world:
 * a level of the shop cannot be played in a task board. So the app is part of
 * the **request**, and the author picks the boss **within** it — the shop's
 * faults are the shop's, and the app's catalogue is what the prompt shows.
 *
 * ## The refusals, in order
 *
 * The mapping below refuses in a fixed order, and the order is the point: the
 * first thing that is wrong is the thing said, so a person reading the refusal
 * can fix one thing at a time and knows it was the first thing.
 *
 * 1. the draft is not a draft — a field it does not have, a missing one;
 * 2. the boss code names no family at all;
 * 3. the family is **not offered** — the catalogue says why, and the reason is
 *    the catalogue's own (a family no check kind can judge is not a boss);
 * 4. the family belongs to **another app** — the shop's fault is not a board's;
 * 5. the scenario is not one of that family's;
 * 6. the family **cannot be judged** along the scenario's route;
 * 7. the app **cannot draw** the scenario's content;
 * 8. and last the **level's own rules** — the archetypes that do not cover the
 *    route, the objective that spends the symptom's words, the content that is
 *    not the app's (`parseLevel`).
 */

/** Which author wrote the level. Rule 8: the label is a fact, never a choice. */
export type LevelAuthorMode = 'procedural' | 'llm'

/** What an author is asked for. */
export type LevelAuthorRequest = {
  /** The seed the level is drawn from. */
  readonly seed: string
  /** Which project under test the level is a level of. */
  readonly app: AppKindId
}

/** Why an author could not write a level. */
export type LevelAuthorFailureCode =
  /** The model could not be asked, or the prompt could not be built safely. */
  | 'NO_MODEL'
  /** An answer arrived, and it is not a level. */
  | 'INVALID_LEVEL'
  /** The prompt would have carried the answer with it, so it was not sent. */
  | 'UNSAFE_PROMPT'

/** What an author answered. */
export type LevelAuthorOutcome =
  | { ok: true; mode: LevelAuthorMode; level: Level }
  | { ok: false; code: LevelAuthorFailureCode; reason: string }

/** An author of levels. */
export type LevelAuthor = {
  /** Which kind of author this is. */
  readonly mode: LevelAuthorMode
  /** Write a level. */
  author(request: LevelAuthorRequest): Promise<LevelAuthorOutcome>
}

/** What a mapping answered. */
export type LevelMappingResult =
  | { ok: true; level: Level }
  | { ok: false; reason: string }

/**
 * What a mapping is given.
 *
 * The **app** is passed as the object rather than as its id, and the
 * **catalogue** may be passed as well, and both are there for the same
 * reason: a refusal that cannot be **shown to fail** is not a check (rule 9).
 *
 * - the app object is what **draws the content**, so a test can hand in an
 *   app whose drawer refuses and watch the mapping refuse with its reason;
 * - the catalogue is what the boss is looked up in, so a test can hand in a
 *   family whose route cannot reach what the family needs and watch the
 *   `canJudge` refusal fire.
 *
 * The defaults are the real ones — the grammar's catalogue and the app the
 * id names — so a caller that does not want to think about this passes
 * nothing and gets the project's own.
 */
export type LevelMappingContext = {
  /** The seed the level is drawn from. */
  readonly seed: string
  /** The project under test the level is a level of. */
  readonly app: AppKind<AppKindId>
  /** The catalogue the boss may come from. Defaults to the grammar's. */
  readonly families?: readonly FaultFamily[]
}

/**
 * The family this **code** names — offered or not.
 *
 * The lookup is over the catalogue that was handed in, not only the offered
 * families, because the two refusals are different and both are wanted: a
 * code that names nothing is a mistake, and a code that names a family the
 * catalogue does **not** offer is the catalogue's own refusal to be repeated.
 */
function familyByCode(
  code: string,
  families: readonly FaultFamily[],
): FaultFamily | undefined {
  return families.find((family) => family.code === code)
}

/**
 * Turn a draft into a level — or say why it is not one.
 *
 * This is the **judgement** of a model's answer, and it is the only place in
 * the project where a draft becomes a level. Everything it refuses is
 * refused **before** a browser is opened, and the reasons are the ones the
 * catalogue and the level itself use, so a reader is never given a paraphrase.
 */
export function levelFromDraft(draft: unknown, context: LevelMappingContext): LevelMappingResult {
  const families = context.families ?? FAULT_FAMILIES

  const parsed = LevelDraftSchema.safeParse(draft)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `this is not a level draft: ${issues}` }
  }

  const answer: LevelDraft = parsed.data

  const family = familyByCode(answer.boss.code, families)
  if (family === undefined) {
    return { ok: false, reason: `there is no boss called "${answer.boss.code}"` }
  }

  // A family the catalogue does not offer is not a boss, and the catalogue
  // says why — in its own words, because the reason is a property of the
  // family (a count no check kind can express, a page a player cannot reach).
  if (!family.offered) {
    return {
      ok: false,
      reason: `"${family.code}" is not offered as a boss: ${
        family.notOfferedBecause ?? 'no reason was given'
      }`,
    }
  }

  // A boss belongs to an app (D-085): the shop's fault is not a board's, and a
  // level may only hide a boss of its own app.
  if (family.app !== context.app.id) {
    return {
      ok: false,
      reason: `the boss is a fault of the ${family.app}, and this level is a level of the ${context.app.id}`,
    }
  }

  const variant = family.variants.find((candidate) => candidate.id === answer.boss.scenario)
  if (variant === undefined) {
    return {
      ok: false,
      reason: `"${family.code}" has no scenario called "${answer.boss.scenario}"`,
    }
  }

  // A boss nobody can find is not a boss: the run has to walk the pages the
  // judge reads, and this says which one it cannot reach.
  const judgeable = canJudge(family, variant.route)
  if (!judgeable.ok) {
    return { ok: false, reason: judgeable.reason }
  }

  // The content is the **app's** to draw: the arena asks the app for it and
  // never learns what a product or a task is (D-085).
  const drawn = context.app.drawContent({ seed: context.seed, shape: variant.shape })
  if (!drawn.ok) {
    return { ok: false, reason: drawn.reason }
  }

  const level = {
    seed: context.seed,
    app: context.app.id,
    archetypes: answer.archetypes,
    content: drawn.content,
    boss: { familyId: family.id, variant: variant.id },
    objectiveEn: answer.objectiveEn,
    objectiveTh: answer.objectiveTh,
    route: variant.route,
  }

  // **The level's own rules** have the last word: the archetypes have to cover
  // the route, the objective must be a guarantee in both languages, and the
  // content has to be the app's. Nothing here repeats those rules — they are
  // checked once, in one place, and this is that place.
  return parseLevel(level)
}

/**
 * The families an app may hide — the **offered** ones, and only those.
 *
 * The list is what the prompt shows the model, so it is the same list the
 * mapping judges against: a family that is not in it cannot be picked, and a
 * family that is in it can never be refused for being un-offered.
 */
export function bossCatalogue(app: AppKindId): readonly FaultFamily[] {
  return offeredFamilies().filter((family) => family.app === app)
}
