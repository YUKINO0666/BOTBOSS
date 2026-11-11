import { z } from 'zod'

import { AppKindNameSchema } from '@/domain/rogue/app-kinds'
import { PageNameSchema } from '@/domain/rogue/app-kind'
import { FaultBriefSchema } from '@/domain/rogue/level-brief'
import { appOf, levelAppProblems } from '@/domain/rogue/level-app'

/**
 * The **public face of a level** — everything about a level that may leave the
 * server.
 *
 * ## What is in here, and what is not
 *
 * A level is **private** in one respect only: the boss it hides. Everything
 * else — the seed, the **app** it is a level of (D-085), the pages it has, the
 * content it supplies, the objective the player is set, the route the run walks
 * — is something the player is meant to see, and the route is also the run's
 * **allowlist** for that level (M9-T5), so it has to be written down
 * somewhere the server can read.
 *
 * What is **not** in here is the boss: not the family id, not the variant, not
 * the symptom. The boss appears as its **brief** (`level-brief.ts`) — the
 * guarantee, the area, the difficulty and the name — which is the public face
 * of the fault grammar (D-072 §5).
 *
 * **This module imports no fault catalogue**, which is what makes it safe for a
 * client to import: the private grammar lives in `fault-grammar.ts`, and the
 * lint rule (`NO_ROGUE_PRIVATE_IN_UI`) refuses a client that reaches for it.
 * A shape that could hold the answer would be a hole in that rule, so the
 * shape is written here with the fields that may leave, and nothing else.
 *
 * ## The level names its app
 *
 * The app is what the level is a level **of** (D-085): the shop, a task board,
 * a booking system. So the public level says which one, and every kind of
 * page, every piece of content and every area is checked against **that**
 * app — a level that walks a page the app does not have is refused, because
 * the run could never be put on screen.
 */

/**
 * The level's **seed** — the string the level was drawn from.
 *
 * It is public on purpose: the same seed must draw the same level, so a
 * player (and a reader of a record) can say *which* level they played. The
 * seed names a level; it does not name the fault.
 */
export const LevelSeedSchema = z
  .string()
  .min(1)
  .max(40)
  .regex(/^[a-z0-9-]+$/, 'a seed is lowercase letters, digits and dashes')

export type LevelSeed = z.infer<typeof LevelSeedSchema>

/**
 * The public shape of a level.
 *
 * `.strict()`, like every other shape in this project: a field that is not
 * named here is refused, so a private field cannot ride along with an
 * otherwise-valid level.
 */
export const PublicLevelSchema = z
  .object({
    seed: LevelSeedSchema,
    /** Which project under test this level is (D-085). */
    app: AppKindNameSchema,
    /** Which pages the level has — the app's own kinds of page. */
    archetypes: z.array(PageNameSchema).min(1),
    /**
     * The content the level supplies — the shop's products, the board's tasks.
     *
     * The shape is the **app's**, so it is checked against the app's own
     * content schema rather than against a list written here.
     */
    content: z.array(z.unknown()).min(1),
    /**
     * The sentence the player is set — a guarantee, never a symptom.
     *
     * Two languages, and each is held to the rule its script can be checked
     * against: the English one to the word-level difference, the Thai one to
     * the containment rule (`src/domain/rogue/wording.ts`).
     */
    objectiveEn: z.string().min(10).max(400),
    objectiveTh: z.string().min(10).max(400),
    /** The route the run walks, which is also the run's allowlist. */
    route: z.array(PageNameSchema).min(1),
    /** The boss's public face. */
    brief: FaultBriefSchema,
  })
  .strict()

export type PublicLevel = z.infer<typeof PublicLevelSchema>

export type PublicLevelParseResult =
  | { ok: true; level: PublicLevel }
  | { ok: false; reason: string }

/**
 * Parse a public level, and refuse one that carries anything private — or one
 * that does not fit the app it names.
 *
 * The refusal says which field is the problem, because the caller is usually
 * a **server** that built the object and needs to know what to leave out.
 */
export function parsePublicLevel(input: unknown): PublicLevelParseResult {
  const parsed = PublicLevelSchema.safeParse(input)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `this is not a public level: ${issues}` }
  }

  const level = parsed.data
  // The app's name was narrowed when the level was parsed, so an app nobody
  // knows was refused there, with the catalogue's own reason.
  const app = appOf(level.app)

  const problems = levelAppProblems(app, level.archetypes, level.route, level.content)
  if (problems.length > 0) {
    return { ok: false, reason: `this is not a public level: ${problems.join('; ')}` }
  }

  // The brief's area is the **app's** area: the shop has "pricing", a task
  // board has no such thing, so the vocabulary is checked here, where the app
  // is known.
  if (!app.areas.includes(level.brief.area)) {
    return {
      ok: false,
      reason: `this is not a public level: "${level.brief.area}" is not an area the ${app.id} has`,
    }
  }

  return { ok: true, level }
}
