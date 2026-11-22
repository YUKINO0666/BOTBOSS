import { z } from 'zod'

/**
 * Missions — the investigations a player can run against the demo.
 *
 * This module is framework-free on purpose (see CLAUDE.md architecture
 * boundaries): the UI renders it, and later the runner validates against it,
 * and neither should require the other. Everything is validated with Zod at the
 * boundary so a malformed mission cannot reach the runner.
 *
 * Bilingual copy follows the PM's rule: headings and labels in English,
 * explanatory detail in Thai.
 */

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const
export const DifficultySchema = z.enum(DIFFICULTIES)
export type Difficulty = z.infer<typeof DifficultySchema>

/**
 * Where the mission is aimed. `demo` is the only target in M1; `authorized-url`
 * exists in the spec but is sequenced last and default-off (DECISIONS.md D-005),
 * so it is modelled but never produced by the catalogue yet.
 */
export const TARGET_TYPES = ['demo', 'authorized-url'] as const
export const TargetTypeSchema = z.enum(TARGET_TYPES)
export type TargetType = z.infer<typeof TargetTypeSchema>

export const MissionSchema = z.object({
  id: z.string().regex(/^m1-[a-z0-9-]+$/, 'Mission ids are prefixed m1- and kebab-case'),
  titleEn: z.string().min(1),
  titleTh: z.string().min(1),
  objectiveEn: z.string().min(1),
  objectiveTh: z.string().min(1),
  targetType: TargetTypeSchema,
  /** Path on the demo server, always relative — never a full URL. */
  targetPath: z.string().regex(/^\/[a-z0-9\-/?=&]*$/i, 'Must be a relative path, not a full URL'),
  difficulty: DifficultySchema,
  /** Ordered, checkable statements. A mission with none is not a mission. */
  successCriteria: z.array(z.string().min(1)).min(1),
  /**
   * Seeded defects this mission is designed to surface. Recorded up front so a
   * run can be scored honestly: if the agent reports a defect that is not in
   * here, it is a novel finding, not a scripted one.
   */
  defectIds: z.array(z.string().min(1)),
  /** Shown after a failed attempt. Never shown before. */
  hintTh: z.string().optional(),
  /**
   * The **app** this mission is a mission of (M11-T2).
   *
   * **Absent means the shop** ✅ — every mission this project shipped until
   * now was about the shop ✅ ✅, and nothing about them changes ✅ ✅.
   *
   * **Named, it means another project** ✅ ✅ — the task board ✅ ✅, the desk
   * ✅ ✅, the helpdesk ✅ ✅ or the program ✅ ✅ — and the mission is played
   * in a **world of its own** ✅ ✅, armed with the fault the mission is about
   * ✅ ✅ (the arena arms it ✅ ✅, never the store's registry ✅ ✅).
   *
   * **The boss's own id is not here** ✅ ✅ — it is in `defectIds` ✅ ✅, which
   * the page never renders ✅ ✅ (D-072 §5 ✅ ✅: the family id is the boss's
   * identity ✅ ✅ and it stays on the server ✅ ✅).
   */
  app: z.string().min(1).optional(),
})

export type Mission = z.infer<typeof MissionSchema>

export function parseMission(input: unknown): Mission {
  return MissionSchema.parse(input)
}

/** Cheap structural check for callers that do not need a parsed value. */
export function isMission(input: unknown): input is Mission {
  return MissionSchema.safeParse(input).success
}