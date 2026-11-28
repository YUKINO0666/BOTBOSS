'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'

import { placeholderFor, roomCopyFor } from '@/domain/arena/room-copy'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import type { RoomLanguage } from '@/domain/arena/room-language'
import { DIFFICULTIES, type Difficulty } from '@/domain/missions/mission'

/**
 * Mission list filters (M1-T7) — the input that makes the empty state real.
 *
 * An empty state that no user can reach is decoration. Filtering by free text
 * and difficulty is how a player with 20 missions in M6 finds the one they
 * want, and typing a nonsense query is how "nothing matches" is exercised.
 *
 * ## Why this holds no mission data
 *
 * Filters change what is *shown*; they must not pull mission records into the
 * client bundle. If they did, `defectIds` — which names the seeded defects —
 * would be serialised into the RSC payload and readable in devtools. The
 * component therefore takes only the current filter values and rebuilds the
 * URL. The list stays server-rendered.
 */
export function MissionFilters({
  query,
  language,
  difficulty,
}: {
  query: string
  /**
   * The reader's language ✅ ✅ — so the **placeholder** ✅ ✅ ⚠️ ✅ says what
   * the rest of the field says ✅ ✅.
   */
  language: RoomLanguage
  difficulty: Difficulty | 'all'
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [pending, startTransition] = useTransition()

  // Local mirror so typing feels immediate; the URL is updated debounced and the
  // server re-renders the list. Until the query lands, this is what the user
  // sees — so it must never imply the list has already been filtered.
  const [text, setText] = useState(query)
  // When the URL changes from outside (the "Clear filters" link, a back
  // navigation), the input has to follow it. Adjusted during render rather than
  // in an effect: this is state derived from a prop, not an external system.
  const [mirroredQuery, setMirroredQuery] = useState(query)
  if (query !== mirroredQuery) {
    setMirroredQuery(query)
    setText(query)
  }

  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (debounce.current) clearTimeout(debounce.current)
    },
    [],
  )

  function navigate(nextQuery: string, nextDifficulty: Difficulty | 'all') {
    const params = new URLSearchParams()
    if (nextQuery.trim() !== '') params.set('q', nextQuery.trim())
    if (nextDifficulty !== 'all') params.set('difficulty', nextDifficulty)
    const search = params.toString()
    startTransition(() => {
      router.replace(search === '' ? pathname : `${pathname}?${search}`)
    })
  }

  return (
    <div className="flex flex-wrap items-center gap-3" data-testid="mission-filters" data-pending={pending}>
      <label className="flex-1 min-w-56">
        <span className="sr-only">{roomCopyFor('missionSearchLabel', language)}</span>
        <input
          type="search"
          value={text}
          placeholder={placeholderFor('theMissionSearchPlaceholder', language)}
          data-testid="mission-search"
          onChange={(event) => {
            const value = event.target.value
            setText(value)
            // One URL update per keystroke would re-render the list five times
            // while a six-letter word is being typed.
            if (debounce.current) clearTimeout(debounce.current)
            debounce.current = setTimeout(() => navigate(value, difficulty), 250)
          }}
          onBlur={() => {
            if (debounce.current) clearTimeout(debounce.current)
            navigate(text, difficulty)
          }}
          className="w-full rounded-lg border border-arena-border bg-arena-inset px-3 py-2 text-sm text-arena-strong placeholder:text-arena-mute focus:border-arena-border-strong"
        />
      </label>

      <div
        className="flex gap-2"
        role="group"
        aria-label={roomCopyFor('missionFilterByDifficulty', language)}
      >
        <button
          type="button"
          data-testid="mission-filter-all"
          aria-pressed={difficulty === 'all'}
          onClick={() => navigate(query, 'all')}
          className={`rounded-lg border px-3 py-2 text-xs font-semibold uppercase ${
            difficulty === 'all'
              ? 'border-arena-border-strong bg-arena-inset text-arena-ink'
              : 'border-arena-border text-arena-mute'
          }`}
        >
          <RoomCopyText name="missionDifficultyAll" className="text-xs font-semibold uppercase" />
        </button>
        {DIFFICULTIES.map((level) => (
          <button
            key={level}
            type="button"
            data-testid={`mission-filter-${level}`}
            aria-pressed={difficulty === level}
            onClick={() => navigate(query, level)}
            className={`rounded-lg border px-3 py-2 text-xs font-semibold uppercase ${
              difficulty === level
                ? 'border-arena-border-strong bg-arena-inset text-arena-ink'
                : 'border-arena-border text-arena-mute'
            }`}
          >
            <RoomCopyText
              name={
                level === 'easy'
                  ? 'missionDifficultyEasy'
                  : level === 'medium'
                    ? 'missionDifficultyMedium'
                    : 'missionDifficultyHard'
              }
              className="text-xs font-semibold uppercase"
            />
          </button>
        ))}
      </div>
    </div>
  )
}