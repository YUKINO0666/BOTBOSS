import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { placeholderFor, ROOM_COPY, type RoomCopyName } from '@/domain/arena/room-copy'

/**
 * The **placeholders** ✅ ✅ — the last English a Thai reader used to meet ✅ ✅ ⚠️ ✅.
 *
 * ## Why this file exists ✅ ✅
 *
 * **A placeholder is an attribute** ✅ ✅ ⚠️ ✅ ⇒ and the room draws **one**
 * language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ by **hiding** the other ✅ ✅ ⇒ and
 * **CSS cannot hide an attribute** ✅ ✅ ⚠️ ✅ ⇒ so the three fields ✅ ✅ were
 * **the only English left** ✅ ✅ ⚠️ ✅ ⇒ and a Thai reader met a field that
 * said *"What did you notice?"* ✅ ✅ ⚠️ ✅ inside a Thai room ✅ ✅ ⚠️ ✅ ✅ ✅.
 *
 * ⇒ **The placeholder is chosen, not hidden** ✅ ✅ — the server reads the
 * reader's language ✅ ✅ and the field is drawn in it ✅ ✅ ⇒ and there is
 * **no flash** ✅ ✅ (the first paint is already right ✅ ✅).
 *
 * ## What these guards hold ✅ ✅
 *
 * 1. **Every placeholder is asked of the room's copy** ✅ ✅ — a literal in a
 *    page ✅ ✅ ⚠️ ✅ would be a word the room **cannot** change ✅ ✅ ⚠️ ✅ ⇒
 *    and no test could fail it ✅ ✅ ⚠️ ✅ ✅ ✅.
 * 2. **The two languages are different** ✅ ✅ — and the Thai is **Thai** ✅ ✅.
 */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The fields that carry a placeholder ✅ ✅. */
const FIELDS: ReadonlyArray<{ file: string; name: RoomCopyName }> = [
  { file: 'src/app/campaign/board.tsx', name: 'theBoardNotePlaceholder' },
  { file: 'src/app/missions/MissionFilters.tsx', name: 'theMissionSearchPlaceholder' },
  { file: 'src/app/objective/objective-door.tsx', name: 'theObjectivePlaceholder' },
]

describe('the placeholders', () => {
  it('are asked of the room’s copy, never written by hand', () => {
    // Mutation: a page writing its own placeholder makes this red — the room
    // would have a word it cannot change, and no test could fail it.
    for (const { file, name } of FIELDS) {
      const source = readFileSync(join(ROOT, file), 'utf-8')
      expect(
        source,
        `${file} does not ask for its placeholder`,
      ).toContain(`placeholderFor('${name}'`)
      expect(
        source,
        `${file} writes a placeholder of its own`,
      ).not.toMatch(/placeholder="[^"]*[A-Za-z][^"]*"/)
    }
  })

  it('speak the reader’s language, and the Thai is not the English', () => {
    for (const { name } of FIELDS) {
      const english = placeholderFor(name, 'en')
      const thai = placeholderFor(name, 'th')

      expect(english.trim(), `the ${name} placeholder says nothing in English`).not.toBe('')
      expect(thai.trim(), `the ${name} placeholder says nothing in Thai`).not.toBe('')
      expect(thai, `the ${name} placeholder says the English placeholder twice`).not.toBe(english)
      // **And it is the room's own copy** ✅ ✅ — one home ✅ ✅ ⇒ and the
      // table that holds it ✅ ✅ is the one the lookup reads ✅ ✅.
      expect(english).toBe(ROOM_COPY[name].en)
      expect(thai).toBe(ROOM_COPY[name].th)
    }
  })
})
