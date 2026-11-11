import { z } from 'zod'

import { PageNameSchema } from '@/domain/rogue/app-kind'

/**
 * The **level draft** — the shape a model's answer has (M9-T8).
 *
 * ## What this shape is
 *
 * A level is **data** (D-072 §3), and an author — a model, or the grammar's
 * own draw — writes it. This is the shape that author answers in: a **draft**,
 * flat and strict, holding four things and nothing else.
 *
 * 1. **the boss** — the family's public code and the scenario's id. Both are
 *    public by construction: `BOSS-01` says nothing, and a scenario's id says
 *    *which* scenario, not what is broken with it. The family **id**, the
 *    symptom and the scenario's note are private and have no field here at
 *    all — a field that could carry them is a hole in the boundary, and this
 *    schema is `.strict()` so the field would be **refused** rather than
 *    trimmed.
 * 2. **the archetypes** — the kinds of page the level has. They are the app's
 *    own page names, and the level's route has to be among them.
 * 3. **the objective**, in **two languages** — English and Thai. Each is held
 *    to the rule its script can be checked against (see `wording.ts`), and
 *    neither may spend the symptom's words.
 *
 * ## Why `.strict()` at both levels
 *
 * The outer object is strict so a field the level does not have — a family id,
 * a symptom, a "difficulty" the model invented — is refused rather than
 * ignored. The inner one (the boss) is strict for the same reason and one
 * more: a boss is **two** things, a family and a scenario, and a third thing
 * beside them is a thing the arena would have to guess what to do with.
 *
 * A **trimmed** answer would be worse than a refused one: a trimmed answer was
 * still *offered*, and the offer is what has to be refused.
 */
export const LevelDraftSchema = z
  .object({
    /** The boss the level hides. */
    boss: z
      .object({
        /**
         * The family's **public code** — `BOSS-01`, `TB-03`.
         *
         * The code names a family without naming the fault: it is the name a
         * model's answer and a level's record use.
         */
        code: z.string().min(1).max(40),
        /**
         * The **scenario's id** — the variant the level performs.
         *
         * The id is public and the note beside it is not: the id says which
         * scenario, the note says what it does, and what it does is the half
         * of the answer a player is not given.
         */
        scenario: z.string().min(1).max(60),
      })
      .strict(),
    /** The kinds of page the level has. */
    archetypes: z.array(PageNameSchema).min(1),
    /**
     * The sentence the player is set, in English.
     *
     * A **guarantee**, never a symptom: the promise the app makes, not the
     * description of what is broken with it.
     */
    objectiveEn: z.string().min(10).max(400),
    /** The same sentence in Thai. */
    objectiveTh: z.string().min(10).max(400),
  })
  .strict()

export type LevelDraft = z.infer<typeof LevelDraftSchema>
