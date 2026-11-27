import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { roomCopy, type RoomCopyName } from '@/domain/arena/room-copy'
import { handWrittenInTemplates, handWrittenSentences, withoutComments } from './sentence-finder'

/**
 * The **mission door** — the last of the room's doors — and the **nineteen**
 * sentences it wrote in English alone.
 *
 * ## Why this file exists
 *
 * The room draws **one** language at a time (D-159) ⇒ ⇒ so a sentence a page
 * writes **by hand** is a sentence a Thai reader meets **in English** ⇒ ⇒ and
 * the **language audit** (the tool that reads the **rendered** page) counted
 * exactly **nineteen** such lines on this door on 2026-11-26 ⇒ ⇒ ⇒ — the
 * header's step, the run strip's three labels and two words, the success
 * criteria's heading, the command area's heading, the Web World's heading and
 * its note, the shop's name, the reset button, the evidence heading, the
 * squad's fold, the footer's link and its note, and the frame's own label.
 *
 * **The door asked for none of them** ⇒ ⇒ so every one of them was the
 * room's own words written in one language only ⇒ ⇒ ⇒ and now each of them
 * lives in the room's **copy** ⇒ ⇒ and the door **asks** for it ⇒ ⇒ ⇒.
 *
 * ## What these guards hold
 *
 * 1. **The door writes none of the nineteen** — not between the tags, not in a
 *    template literal, and not as the copy's own sentence pasted in ⇒ ⇒ so
 *    every word a reader meets on this door is a word the copy holds.
 * 2. **The copy holds each of them in both languages** — and the Thai half is
 *    **Thai** and is **not** the English ⇒ ⇒ — the guard a source-reading one
 *    cannot see, because a **swap** leaves both halves in place (D-187).
 * 3. **The door asks for them** — a copy entry that nothing draws is a copy
 *    entry that lies about the room.
 * 4. **The frame's bar draws one language** — the two halves are a **pair**,
 *    so the room's CSS hides the half the reader is not reading.
 *
 * Every guard here is **shown to fail** (rule 9) — the mutation proof for
 * this task breaks the copy and the door on purpose and shows this file going
 * red.
 */

/** The repository's root — the guard walks the product's own sources. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The mission door's own directory. */
const DOOR = join(ROOT, 'src/app/arena/[missionId]')

/** The files the mission door is made of. */
function doorFiles(): string[] {
  return readdirSync(DOOR)
    .filter((name) => name.endsWith('.tsx'))
    .map((name) => join(DOOR, name))
}

/** The source of one file of the door. */
function sourceOf(file: string): string {
  return readFileSync(file, 'utf-8')
}

/** The sentences a file writes by hand — the same finder the other doors use. */
function writtenSentences(source: string): string[] {
  return [...handWrittenSentences(source), ...handWrittenInTemplates(source)]
}

/** A line that is only Latin letters, digits and punctuation is not Thai. */
const NOT_THAI = /^[A-Za-z0-9 .,!?'"()\-—–:;/]+$/

/**
 * The **nineteen** sentences the audit measured.
 *
 * **The list is the claim** — a sentence that is not here would not be held
 * ⇒ ⇒ and the guard would prove less than it says ⇒ ⇒ ⇒.
 *
 * `probe` is what the finder would see if the door wrote the sentence by hand
 * again. It is the whole sentence, except for the Web World's note — whose
 * sentence carries the command in a slot, so the probe is its first clause.
 */
const MEASURED: ReadonlyArray<{
  /** The name of the copy's entry. */
  readonly name: RoomCopyName
  /** What the finder would see if the door wrote it again. */
  readonly probe: string
  /** The files that ask for it. */
  readonly askedIn: readonly string[]
}> = [
  {
    name: 'missionStepTwo',
    probe: 'Step 2 of 3',
    askedIn: ['page.tsx'],
  },
  { name: 'runStageLabel', probe: 'Stage', askedIn: ['run-panel.tsx'] },
  { name: 'runStageAwaitingPlan', probe: 'Awaiting a plan', askedIn: ['run-panel.tsx'] },
  { name: 'runActionBudgetLabel', probe: 'Action budget', askedIn: ['run-panel.tsx'] },
  { name: 'runStatusLabel', probe: 'Run status', askedIn: ['run-panel.tsx'] },
  { name: 'runNotStarted', probe: 'Not started', askedIn: ['run-panel.tsx'] },
  {
    name: 'theSuccessCriteriaHeading',
    probe: 'Success criteria',
    askedIn: ['page.tsx'],
  },
  { name: 'yourCommand', probe: 'Your command', askedIn: ['page.tsx'] },
  { name: 'prepareTheRun', probe: 'Prepare the run', askedIn: ['run-panel.tsx'] },
  { name: 'theWebWorld', probe: 'Web World', askedIn: ['page.tsx', 'loading.tsx'] },
  { name: 'theDemoStore', probe: 'demo store', askedIn: ['page.tsx'] },
  {
    name: 'resetDemoStore',
    probe: 'Reset demo store',
    askedIn: ['ResetDemoButton.tsx'],
  },
  {
    name: 'webWorldHowToStart',
    probe: 'Start it with',
    askedIn: ['page.tsx'],
  },
  { name: 'evidence', probe: 'Evidence', askedIn: ['page.tsx'] },
  { name: 'theSquad', probe: 'AI Squad', askedIn: ['squad-fold.tsx', 'loading.tsx'] },
  { name: 'foldTheSquad', probe: 'Fold the squad', askedIn: ['squad-fold.tsx'] },
  {
    name: 'missionFooterAllMissions',
    probe: '← All missions',
    askedIn: ['page.tsx'],
  },
  {
    name: 'missionFooterGate',
    probe: 'Manual reproduction is the Milestone 1 gate',
    askedIn: ['page.tsx'],
  },
]

/**
 * Does the file ask the copy for this sentence?
 *
 * **The question is asked of the code** ✅ ✅ — not of a comment ✅ ✅ ⇒ ⇒
 * because a comment is not drawn ✅ ✅ ⇒ ⇒ ⇒ and a name in a comment ✅ ✅ ⚠️
 * ✅ would pass for a call ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ — and the name is looked for as
 * a **quoted word** ✅ ✅ ⇒ ⇒ because that is how the room asks for it ✅ ✅
 * ⇒ ⇒ ⇒ whether it is a prop ✅ ✅, an object field ✅ ✅ or a call ✅ ✅ ⇒ ⇒
 * ⇒ ⇒ ⇒.
 */
function asksFor(source: string, name: string): boolean {
  const code = withoutComments(source)
  return code.includes(`'${name}'`) || code.includes(`"${name}"`)
}

describe("the mission door's own words", () => {
  it('writes none of the nineteen', () => {
    // **The defect** — the door wrote its own sentences in English alone, so
    // a Thai reader met the room's own words in English.
    //
    // **The run must _start with_ the sentence** ✅ ✅ ⇒ ⇒ and not merely
    // **hold** it ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ — because a deeper sentence that happens to
    // **mention** the shop ✅ ✅ ⚠️ ✅ would otherwise be reported for the
    // **wrong reason** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ and a guard that goes red for the
    // wrong reason ✅ ✅ ⚠️ ✅ is a guard nobody can act on ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒.
    const offending: string[] = []
    for (const file of doorFiles()) {
      for (const sentence of writtenSentences(sourceOf(file))) {
        for (const measured of MEASURED) {
          if (!sentence.startsWith(measured.probe)) continue
          offending.push(
            `${relative(ROOT, file)}: "${sentence}" is the door's own "${measured.probe}"`,
          )
        }
      }
    }
    expect(offending, "the mission door writes a sentence of its own").toEqual([])
  })

  it('holds every one of them in both languages, and the Thai is Thai', () => {
    // **A swap** — the two halves exchanged — leaves both of them in place ⇒
    // ⇒ and the guard above cannot see it ⇒ ⇒ ⇒ so the copy's own half is
    // held here ⇒ ⇒ ⇒ (D-187's own finding).
    const offending: string[] = []
    for (const measured of MEASURED) {
      const words = roomCopy(measured.name)
      if (words.th.trim().length === 0) offending.push(`${measured.name} has no Thai`)
      if (NOT_THAI.test(words.th)) offending.push(`${measured.name}: "${words.th}" is not Thai`)
      if (words.th === words.en) offending.push(`${measured.name} is the same in both languages`)
      // **And the copy says the sentence the audit measured** ✅ ✅ ⇒ ⇒ — the
      // English half is the room's own ✅ ✅ ⇒ ⇒ and a copy that had drifted
      // ✅ ✅ ⚠️ ✅ would draw a **different** sentence ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ and
      // the door would be honest about the wrong thing ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
      if (!words.en.startsWith(measured.probe)) {
        offending.push(`${measured.name}: "${words.en}" is not the measured sentence`)
      }
    }
    expect(offending, 'a sentence of the door is not in Thai').toEqual([])
  })

  it('asks the copy for every one of them', () => {
    // **A copy entry that nothing draws** ✅ ✅ ⚠️ ✅ ⇒ ⇒ is a copy entry that
    // lies about the room ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ — and the door asking for it is
    // the only thing that says the sentence is on the screen ✅ ✅.
    const offending: string[] = []
    for (const measured of MEASURED) {
      for (const file of measured.askedIn) {
        const path = join(DOOR, file)
        if (!asksFor(sourceOf(path), measured.name)) {
          offending.push(`${file} does not ask for "${measured.name}"`)
        }
      }
    }
    expect(offending, 'the door does not ask for a sentence it should draw').toEqual([])
  })

  it('draws the frame’s own label in one language', () => {
    // **The bar drew both halves** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the room's rule is one
    // language at a time ✅ ✅ ⇒ ⇒ ⇒ so the two halves are a **pair** ✅ ✅ ⇒
    // ⇒ ⇒ and the room's CSS hides the half the reader is not reading ✅ ✅ ⇒
    // ⇒ ⇒ ⇒ — and a bare run of either half ✅ ✅ ⚠️ ✅ is both of them drawn
    // ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
    const source = sourceOf(join(DOOR, 'web-world-live.tsx'))
    expect(source, 'the bar does not draw the pair').toContain('<Bilingual')
    expect(source, 'the bar does not draw the English half of the label').toContain(
      'en={WEB_WORLD_FRAME.labelEn}',
    )
    expect(source, 'the bar does not draw the Thai half of the label').toContain(
      'th={WEB_WORLD_FRAME.labelTh}',
    )
    expect(source, 'the bar draws the English half on its own').not.toContain(
      '>{WEB_WORLD_FRAME.labelEn}<',
    )
    expect(source, 'the bar draws the Thai half on its own').not.toContain(
      '>{WEB_WORLD_FRAME.labelTh}<',
    )
  })

  it('is read by a guard that can find a sentence when there is one', () => {
    // **A guard that cannot fail is not a check** ⇒ ⇒ so the finder is shown a
    // sentence ✅ ✅ and shown to find it ✅ ✅.
    const written = `
      <p className="text-xs">
        Success criteria
      </p>
    `
    expect(writtenSentences(written)).toHaveLength(1)
    expect(writtenSentences(written)[0]).toContain('Success criteria')

    // **And a template literal is read too** ⇒ ⇒ — the other place a word can
    // hide ⇒ ⇒.
    const templated = 'const words = `Stage ${phase.kind}`'
    expect(writtenSentences(templated)).toHaveLength(1)

    // **And an expression is not a sentence the door wrote** ⇒ ⇒ — the door
    // asked for words ⇒ ⇒ so it did not write them ⇒ ⇒.
    const asked = '<p className="text-xs">{roomCopyFor("runStageLabel", language)}</p>'
    expect(writtenSentences(asked)).toHaveLength(0)
  })
})
