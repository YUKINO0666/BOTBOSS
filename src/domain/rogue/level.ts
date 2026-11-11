import { z } from 'zod'

import {
  FaultInstanceSchema,
  diagnosisWords,
  faultFamily,
  parseFaultInstance,
  publicBrief,
} from '@/domain/rogue/fault-grammar'
import { AppKindNameSchema } from '@/domain/rogue/app-kinds'
import { PageNameSchema } from '@/domain/rogue/app-kind'
import { appOf, levelAppProblems } from '@/domain/rogue/level-app'
import {
  LevelSeedSchema,
  parsePublicLevel,
  type PublicLevel,
} from '@/domain/rogue/public-level'
import { containsSentence, diagnosticWordIn } from '@/domain/rogue/wording'

/**
 * The **level descriptor** — the whole level, boss included (M9-T2).
 *
 * ## What a level is
 *
 * A roguelike needs a new level every run, and D-072 §3 says the level is
 * **data**, written by an author (a model, or the grammar's own draw):
 *
 * - **which app it is a level of** — the project under test (D-085);
 * - **which pages the level has** — the app's own kinds of page;
 * - **the content it supplies** — the shop's products, the board's tasks;
 * - **which boss it is** — a family and a variant, from the grammar;
 * - **the objective** — written as a **guarantee**, never as a symptom;
 * - **the route** the plan walks, which is also the run's **allowlist**.
 *
 * ## The two faces
 *
 * This module is the **private** level: it holds the boss, and the boss names
 * the fault. `public-level.ts` holds the **public** level — everything except
 * the boss — and a client may import that one. The lint rule
 * (`NO_ROGUE_PRIVATE_IN_UI`) refuses a client that imports this file.
 *
 * ## What the descriptor refuses, and why each refusal is here
 *
 * 1. **A page listed twice** — a set that says the same thing twice is a set
 *    somebody could use to smuggle a second meaning past a membership check.
 * 2. **A route that walks a page the level does not have** — the route is the
 *    run's allowlist (M9-T5), so a page the level has no route to is a page
 *    outside the level.
 * 3. **A route that does not walk the scenario's pages** — the variant says
 *    *how* the fault shows itself, and a walk that skips those pages may never
 *    show it at all. A boss nobody can find is not a boss.
 * 4. **Two items sharing an id** — the id is how the app finds the thing.
 * 5. **A boss that is not a boss** — an unknown family, a family the catalogue
 *    does not offer, or a variant the family does not have. The catalogue
 *    says why, and the reason is carried into the refusal.
 * 6. **An objective that names the symptom** — the objective is the sentence
 *    the player is set. If it spends the symptom's words it is the diagnosis
 *    rather than the guarantee, and the game is over before it starts.
 * 7. **A level that does not fit its app** — a page the app does not have, a
 *    content the app could not serve, and an id shared by two items (D-085).
 * 8. **A boss that belongs to another app** — the shop's fault is not a task
 *    board's fault, and a level may only hide a boss of its own app.
 *
 * ## Why the route does not check the judge separately
 *
 * The grammar promises that **every variant's route reaches what its family
 * needs** — that is one of the catalogue's own refusals, and it is proved by
 * the grammar's mutation proof. So a route that covers the scenario's walk
 * **can judge the boss**, and a second check would be a guard that could not
 * fail on its own. The property is asserted in the test instead, where a
 * broken promise in the grammar would show up.
 */

export const LevelSchema = z
  .object({
    /** The seed the level was drawn from. */
    seed: LevelSeedSchema,
    /** Which project under test this level is (D-085). */
    app: AppKindNameSchema,
    /** Which pages the level has. */
    archetypes: z.array(PageNameSchema).min(1),
    /** The content the level supplies — the shop's products, the board's tasks. */
    content: z.array(z.unknown()).min(1),
    /** The boss — **private**: this names the fault. */
    boss: FaultInstanceSchema,
    /**
     * The sentence the player is set — a guarantee, never a symptom.
     *
     * **Two languages**, because the level is written in two: the player
     * reads the English one and the Thai one says the same thing. They are
     * not translations of each other in the sense of being interchangeable —
     * they are **held to different rules**, because the rules that can be
     * computed differ by script (see below).
     */
    objectiveEn: z.string().min(10).max(400),
    objectiveTh: z.string().min(10).max(400),
    /** The route the plan walks, which is also the run's allowlist. */
    route: z.array(PageNameSchema).min(1),
  })
  .strict()
  .superRefine((level, ctx) => {
    if (new Set(level.archetypes).size !== level.archetypes.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['archetypes'],
        message: 'the level lists the same page twice',
      })
    }

    if (new Set(level.route).size !== level.route.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['route'],
        message: 'the route walks the same page twice',
      })
    }

    const unknownPage = level.route.find((page) => !level.archetypes.includes(page))
    if (unknownPage !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['route'],
        message: `the route walks "${unknownPage}", which the level does not have`,
      })
    }

    // **The app.** The level's pages, its content and its ids are the app's
    // (D-085), and the check lives in one place so the private level and the
    // public one cannot disagree about it.
    const app = appOf(level.app)
    for (const problem of levelAppProblems(app, level.archetypes, level.route, level.content)) {
      ctx.addIssue({ code: 'custom', path: ['content'], message: problem })
    }

    // **The boss.** `parseFaultInstance` carries the catalogue's own reasons —
    // a family that is not offered says *why* it is not offered — so the
    // refusal a player reads is the catalogue's, not a paraphrase of it.
    const boss = parseFaultInstance(level.boss)
    if (!boss.ok) {
      ctx.addIssue({ code: 'custom', path: ['boss'], message: boss.reason })
      return
    }

    const family = faultFamily(level.boss.familyId)
    const variant = family?.variants.find((candidate) => candidate.id === level.boss.variant)
    if (family === undefined || variant === undefined) {
      // Unreachable through `parseFaultInstance`; kept so a change there
      // cannot turn into a crash.
      ctx.addIssue({
        code: 'custom',
        path: ['boss'],
        message: `"${level.boss.familyId}" has no variant called "${level.boss.variant}"`,
      })
      return
    }

    // A boss belongs to an app (D-085): the shop's fault is not a task
    // board's fault, and a level may only hide a boss of its own app.
    if (family.app !== level.app) {
      ctx.addIssue({
        code: 'custom',
        path: ['boss'],
        message: `the boss is a fault of the ${family.app}, and this level is a level of the ${level.app}`,
      })
    }

    const unwalked = variant.route.filter((page) => !level.route.includes(page))
    if (unwalked.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['route'],
        message: `the route does not walk ${unwalked.join(', ')}, which the scenario "${variant.id}" walks`,
      })
    }

    // **The objective.** Two rules, one per script: the English side is a
    // word-level difference (a paraphrase is caught), and the Thai side is a
    // containment rule, because Thai is written without spaces.
    const word = diagnosticWordIn(level.objectiveEn, diagnosisWords(family))
    if (word !== null) {
      ctx.addIssue({
        code: 'custom',
        path: ['objectiveEn'],
        message: `the objective uses "${word}", which is the word the symptom uses and the project does not say in public`,
      })
    }

    if (containsSentence(level.objectiveTh, family.symptomTh)) {
      ctx.addIssue({
        code: 'custom',
        path: ['objectiveTh'],
        message: 'the objective contains the symptom',
      })
    }
  })

export type Level = z.infer<typeof LevelSchema>

export type LevelParseResult = { ok: true; level: Level } | { ok: false; reason: string }

/**
 * Parse a level, and refuse one the game cannot put on screen.
 *
 * The refusal carries every reason at once, so an author that is told
 * *"this is not a level: …"* can fix everything that is wrong in one go.
 */
export function parseLevel(input: unknown): LevelParseResult {
  const parsed = LevelSchema.safeParse(input)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `this is not a level: ${issues}` }
  }
  return { ok: true, level: parsed.data }
}

export type PublicLevelResult = { ok: true; level: PublicLevel } | { ok: false; reason: string }

/**
 * The level's **public face** — the part that may leave the server.
 *
 * The boss becomes its **brief** (the guarantee, the area, the difficulty and
 * the name) and nothing else: no family id, no variant, no symptom. The view
 * is then parsed by the public schema, so a field that the public level does
 * not allow cannot reach a client even by accident.
 */
export function publicLevel(level: Level): PublicLevelResult {
  const family = faultFamily(level.boss.familyId)
  if (family === undefined) {
    return { ok: false, reason: `there is no fault family called "${level.boss.familyId}"` }
  }

  const view = {
    seed: level.seed,
    app: level.app,
    archetypes: level.archetypes,
    content: level.content,
    objectiveEn: level.objectiveEn,
    objectiveTh: level.objectiveTh,
    route: level.route,
    brief: publicBrief(family),
  }

  const parsed = parsePublicLevel(view)
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason }
  }
  return { ok: true, level: parsed.level }
}
