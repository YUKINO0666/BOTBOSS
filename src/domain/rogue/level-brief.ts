import { z } from 'zod'

import { DifficultySchema } from '@/domain/missions/mission'

/**
 * The **public face** of a fault family — the only thing about a boss that may
 * leave the server.
 *
 * ## Two faces, and why the split is a boundary and not a habit
 *
 * A boss has a **public** face and a **private** face (D-072 §5):
 *
 * - the public face — the guarantee the shop publishes, the area, the
 *   difficulty and the name — is what a player may see and what a model's
 *   prompt may hold;
 * - the private face — the symptom, and the family's id — stays on the server.
 *
 * This module is where that split is *enforced*, and the enforcement is
 * structural rather than a matter of discipline:
 *
 * 1. **This module holds no data.** It is a shape and a parser. The catalogue
 *    of families lives in `fault-grammar.ts`, and this module does not import
 *    it — so a client that imports this module gets a schema and a type, and
 *    no catalogue. A brief that were built by importing the catalogue would
 *    drag every symptom into the browser's bundle, and the boundary would be
 *    a comment.
 * 2. **The shape is `.strict()`.** A brief is exactly six fields, and a
 *    family object — which carries the id, the symptom and the judge — is
 *    **refused** by the parser rather than quietly trimmed. Trimming would be
 *    worse than refusing: a trimmed object would still have been *offered* to
 *    the parser, and the offer is the thing to refuse.
 *
 * The two guards that keep it that way are unit tests
 * (`tests/unit/rogue-fault-grammar.test.ts`): one reads this module's source
 * and fails if it ever imports the catalogue; the other walks every client
 * component and fails if one names the private vocabulary.
 */

/**
 * The public face of one fault family.
 *
 * - `code` — how the family is named **outside** the server. It says nothing:
 *   `BOSS-07` is not an answer to anything. It exists so a model's answer and
 *   a level's records can point at a family without naming its id.
 * - `area` and `difficulty` — the level's terrain. The player is told these
 *   before the run; they are the shape of the hunt, not its answer.
 * - `titleEn` / `titleTh` — the boss's **name**. A name and not a
 *   description: the registry's descriptive title ("Cart total omits
 *   shipping") is the private face, because it *is* the answer in words.
 * - `guaranteeEn` / `guaranteeTh` — the property a correct shop keeps, in the
 *   shop's own terms. This is the objective the player is set, and it is what
 *   the check is built from: the run compares the shop against the promise the
 *   shop published, never against a guess somebody made up.
 */
export const FaultBriefSchema = z
  .object({
    code: z.string().min(1).max(40),
    /**
     * Where the fault lives — the **app's** own area.
     *
     * The area is a word, not an enum, because the vocabulary belongs to the
     * app under test (D-085): the shop has "pricing", a task board has no
     * such thing. The closed list is the app's (`apps/<kind>.ts`), and it is
     * enforced where the app is known — on the family, and on the level that
     * carries the app. A brief standing alone is a display object; a family
     * that is not filed under one of the app's areas is a mistake.
     */
    area: z.string().min(1).max(40),
    difficulty: DifficultySchema,
    titleEn: z.string().min(1).max(120),
    titleTh: z.string().min(1).max(120),
    guaranteeEn: z.string().min(1).max(400),
    guaranteeTh: z.string().min(1).max(400),
  })
  .strict()

export type FaultBrief = z.infer<typeof FaultBriefSchema>

/** Parse a brief, and refuse anything that is not exactly one. */
export function parseFaultBrief(input: unknown): FaultBrief {
  return FaultBriefSchema.parse(input)
}

/** Cheap structural check for callers that do not need a parsed value. */
export function isFaultBrief(input: unknown): input is FaultBrief {
  return FaultBriefSchema.safeParse(input).success
}
