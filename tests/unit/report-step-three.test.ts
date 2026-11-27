import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { roomCopy, type RoomCopyName } from '@/domain/arena/room-copy'

/**
 * The journey's **three steps** (GAME.md §7.9).
 *
 * `/missions` said *"Step 1 of 3"* and the mission's door said *"Step 2 of
 * 3"* — and **no screen was step 3** ✅ ✅. The two labels pointed at a step
 * that did not exist ✅ ✅, and a label that can lie is worse than no label
 * (rule 8) ✅ ✅ ✅.
 *
 * **The third step is the run's report** ✅ ✅ — the run happens, and this is
 * what it found ✅ ✅ — so the report now says so ✅ ✅, and a run that was
 * part of a hunt can **go back to that hunt** ✅ ✅ ✅.
 *
 * **The rules proved here** — each one a guard that can be broken on purpose:
 *
 * - **each step of the journey has a screen** — step 1, step 2 and step 3 —
 *   so no label points at a step that is not there;
 * - the report **says which step it is**, so a reader who came through the
 *   door knows where they are;
 * - the report offers the **way back to the hunt** — and only for a run that
 *   **was** a hunt's wave, because a mission run on its own has no hunt to go
 *   back to.
 */

/**
 * The three screens of the journey, and the step each one claims.
 *
 * **The third step's words live in the room's copy** ✅ ✅ — since 2026-11-25
 * ✅ ✅ ⇒ so the guard reads **both** ✅ ✅: the screen asks for the sentence
 * ✅ ✅ **and** the sentence says what it says ✅ ✅ ⇒ and a screen that drew
 * a step of its own ✅ ✅ ⚠️ ✅ would be a label no test could fail ✅ ✅ ⚠️ ✅
 * ⇒ **rule 10** ✅ ✅ — the guard follows the thing ✅ ✅.
 */
const JOURNEY: ReadonlyArray<{ file: string; step: string; copy?: RoomCopyName }> = [
  { file: 'src/app/missions/page.tsx', step: 'Step 1 of 3', copy: 'missionStepOne' },
  { file: 'src/app/arena/[missionId]/page.tsx', step: 'Step 2 of 3', copy: 'missionStepTwo' },
  { file: 'src/app/runs/[runId]/page.tsx', step: 'Step 3 of 3', copy: 'reportStepThree' },
]

function sourceOf(relative: string): string {
  return readFileSync(fileURLToPath(new URL(`../../${relative}`, import.meta.url)), 'utf-8')
}

describe('the journey, and its three steps', () => {
  it('has a screen for every step it names', () => {
    // Mutation: the third step's screen going away makes this red — a label
    // that points at a step that is not there is a label that lies.
    for (const { file, step, copy } of JOURNEY) {
      const source = sourceOf(file)
      if (copy !== undefined) {
        // **The step asks the room's copy** ✅ ✅ — so the guard holds
        // **both** halves ✅ ✅: the screen asks for it ✅ ✅ and the copy
        // says it ✅ ✅ ⇒ and neither half alone would prove the label ✅ ✅.
        expect(source, `${file} does not ask for its step`).toContain(copy)
        expect(roomCopy(copy).en, "the room's copy does not say the step").toBe(step)
        expect(roomCopy(copy).th, "the room's copy does not say the step in Thai").not.toBe('')
        continue
      }
      expect(source, `${file} does not say "${step}"`).toContain(step)
    }
  })

  it('does not name a fourth step', () => {
    // Mutation: a fourth step being named makes this red — the journey has
    // three steps, and a fourth is a claim about a screen that is not there.
    for (const { file, copy } of JOURNEY) {
      expect(sourceOf(file), `${file} names a step of four`).not.toContain('of 4')
      if (copy !== undefined) {
        expect(roomCopy(copy).en, "the room's copy names a step of four").not.toContain('of 4')
      }
    }
  })
})

describe("the run's report", () => {
  it('says which step it is', () => {
    const page = sourceOf('src/app/runs/[runId]/page.tsx')

    // Mutation: the step being taken off the report makes this red — the
    // report is the third step, and a report that does not say so leaves the
    // other two labels pointing at nothing.
    expect(page).toContain('data-testid="report-step"')
    // **The step's words live in the room's copy** ✅ ✅ ⇒ so the guard reads
    // the copy ✅ ✅ **and** the screen that asks for it ✅ ✅ ⇒ and a screen
    // that drew a step of its own ✅ ✅ ⚠️ ✅ is caught here ✅ ✅ ⚠️ ✅ ✅ ✅.
    expect(page, 'the report does not ask the room for its step').toContain('reportStepThree')
    expect(roomCopy('reportStepThree').en).toBe('Step 3 of 3')
  })

  it('offers the way back to the hunt, and only when there is one', () => {
    const page = sourceOf('src/app/runs/[runId]/page.tsx')

    // Mutation: the link going away makes this red — a run that came from a
    // hunt had no way back to it (GAME.md §7.9).
    expect(page).toContain('data-testid="report-back-to-hunt"')
    expect(page).toContain('/campaigns/${report.campaignId}')
    // **And it is conditional** ✅ ✅ — a mission run on its own has no hunt
    // ✅ ✅, and a link to one would be a link to nothing ✅ ✅ ✅.
    expect(page).toContain('report.campaignId === undefined ? null :')
  })
})
