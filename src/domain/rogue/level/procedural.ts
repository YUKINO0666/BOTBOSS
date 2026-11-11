import { seedPick } from '@/domain/rogue/seed'

import { parseLevel } from '@/domain/rogue/level'
import {
  bossCatalogue,
  type LevelAuthor,
  type LevelAuthorRequest,
  type LevelMappingContext,
  type LevelMappingResult,
} from '@/domain/rogue/level/author'
import { appOf } from '@/domain/rogue/level-app'

/**
 * The **procedural** author — the grammar's own draw (M9-T9).
 *
 * ## What this is
 *
 * The second writer of a level. It picks the boss, picks the scenario, draws
 * the content and writes the objective — **all of it from the seed**, and from
 * nothing else:
 *
 * - no clock, no `Math.random()`, no network, no model;
 * - the same seed draws the same level, on every machine and every run
 *   (D-072 §3), so a record that names a seed means one level and not several.
 *
 * That is what makes it the **fallback-free** other half of the seam: an
 * operator with no key still plays a game, and a game that is the same every
 * time is a game that can be proved.
 *
 * ## The objective is the family's own guarantee
 *
 * The draw has no words of its own to offer, so it uses the **guarantee** —
 * the promise the app makes, in both languages. That is the objective the
 * player is set, and it is public by construction (it is in the brief).
 *
 * It is also, by construction, **legal**: the guarantee cannot spend the
 * symptom's words, because the words the symptom uses and the guarantee does
 * not are exactly the words the guarantee is held not to spend. So the
 * procedural author never has to be argued with.
 *
 * ## No fallback
 *
 * This author does not stand in for the model and the model does not stand in
 * for this one. Which writer the arena uses is decided **once**, from the
 * environment (`src/runner/orchestrator/level-author-factory.ts`), and a model
 * path that cannot write a level refuses — it never draws one here and calls
 * it `llm` (rule 8).
 */

/** The salt the family is drawn with. */
const FAMILY_SALT = 'rogue:family'

/** The salt the scenario is drawn with. */
const VARIANT_SALT = 'rogue:variant'

/**
 * Draw one level from a seed.
 *
 * The refusal is a refusal and not an exception: a shape the app cannot draw
 * is a thing the caller has to be told about, in words.
 */
export function drawLevel(context: LevelMappingContext): LevelMappingResult {
  const families = context.families ?? bossCatalogue(context.app.id)
  if (families.length === 0) {
    return { ok: false, reason: `the ${context.app.id} has no boss to play` }
  }

  const family = seedPick(context.seed, FAMILY_SALT, families)
  const variant = seedPick(context.seed, VARIANT_SALT, family.variants)

  const drawn = context.app.drawContent({ seed: context.seed, shape: variant.shape })
  if (!drawn.ok) {
    return { ok: false, reason: drawn.reason }
  }

  const level = {
    seed: context.seed,
    app: context.app.id,
    // The level has exactly the pages the walk needs: a procedural level has
    // no reason to own a page nobody walks.
    archetypes: variant.route,
    content: drawn.content,
    boss: { familyId: family.id, variant: variant.id },
    objectiveEn: family.guaranteeEn,
    objectiveTh: family.guaranteeTh,
    route: variant.route,
  }

  return parseLevel(level)
}

/**
 * The author that draws.
 *
 * It is `async` because the seam is: the model's author is async, and a
 * caller that has to treat the two differently is a caller with two rules.
 */
export function proceduralLevelAuthor(): LevelAuthor {
  return {
    mode: 'procedural',
    async author(request: LevelAuthorRequest) {
      const drawn = drawLevel({ seed: request.seed, app: appOf(request.app) })
      if (!drawn.ok) {
        return { ok: false, code: 'INVALID_LEVEL', reason: drawn.reason }
      }
      return { ok: true, mode: 'procedural', level: drawn.level }
    },
  }
}
