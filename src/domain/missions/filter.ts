import type { Difficulty } from './mission'
import type { Mission } from './mission'

/**
 * Mission list filtering (M1-T7).
 *
 * Pure and in the domain layer so the behaviour can be unit-tested without a
 * browser, and so the same rule cannot drift between the page and the test
 * that asserts the empty state is reachable.
 */

export interface MissionFilter {
  /** Free text. Blank means "no text filter". */
  query: string
  /** `'all'` means "no difficulty filter". */
  difficulty: Difficulty | 'all'
}

export const NO_FILTER: MissionFilter = { query: '', difficulty: 'all' }

/**
 * Fields a player can reasonably search by.
 *
 * `defectIds` is deliberately absent. It is the answer key — if a mission id
 * became searchable, a player could type a defect id and be handed the list of
 * every bug the mission hides. `hintTh` is absent for a different reason: the
 * hint is shown only after a failed attempt, and searching it would expose it.
 */
const SEARCHABLE_FIELDS = ['titleEn', 'titleTh', 'objectiveEn', 'objectiveTh'] as const

export function filterMissions(
  missions: readonly Mission[],
  filter: MissionFilter,
): readonly Mission[] {
  const query = filter.query.trim().toLowerCase()
  const byDifficulty = filter.difficulty === 'all' ? null : filter.difficulty

  return missions.filter((mission) => {
    if (byDifficulty !== null && mission.difficulty !== byDifficulty) return false
    if (query === '') return true
    return SEARCHABLE_FIELDS.some((field) => mission[field].toLowerCase().includes(query))
  })
}

/**
 * Parse the raw `?q=&difficulty=` values Next hands a page.
 *
 * A difficulty the schema does not recognise falls back to `'all'` rather than
 * throwing or rendering an empty list: a mistyped query string should show the
 * missions, not an error page. `?difficulty=` with an empty value is the same
 * as omitting it, which is what happens when the filter is cleared.
 */
export function parseMissionFilter(params: {
  q?: string | string[]
  difficulty?: string | string[]
}): MissionFilter {
  const first = (value: string | string[] | undefined): string | undefined =>
    Array.isArray(value) ? value[0] : value

  const difficulty = first(params.difficulty)
  const isDifficulty =
    difficulty === 'easy' || difficulty === 'medium' || difficulty === 'hard' ? difficulty : 'all'

  return { query: first(params.q) ?? '', difficulty: isDifficulty }
}