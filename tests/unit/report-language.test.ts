import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { handWrittenSentences } from './sentence-finder'
import {
  EVIDENCE_WITHOUT_NOTES,
  LEVEL_MODE_PHRASES,
  NEXT_STEPS,
  REPORT_STATUS_PHRASES,
  REVIEW_PHRASES,
  RULE_CONFIDENCE_NOTE,
  RULE_EXPLANATION,
  SEVERITY_NOTE,
  TEAM_NEXT_STEPS,
  TEAM_SUMMARIES,
  UNKNOWN_LEVEL_MODE,
  UNREADABLE_BOSS_NOTE,
  VALUE_CONFIDENCE_NOTE,
  VALUE_EXPLANATION,
} from '@/domain/reports/vocabulary'
import { describeCheckKind, PLAN_CHECK_KINDS } from '@/domain/verification/checks'

/**
 * The run's report — **the room's own words, in the room's two languages** ✅ ✅.
 *
 * ## Why this file exists ✅ ✅
 *
 * The report was **English** ✅ ✅ ⚠️ ✅ ⇒ and the room draws **one** language
 * at a time ✅ ✅ (D-159 ✅ ✅) ⇒ so a Thai reader met the whole report in
 * English ✅ ✅ ⚠️ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅ ✅ ✅.
 *
 * **The report's sentences are the room's own** ✅ ✅ ⇒ so they can all be
 * **looked up** ✅ ✅ in both languages ✅ ✅ ⇒ and **the target's own words**
 * ✅ ✅ ✅ ✅ — a check's reason ✅ ✅, a run's id ✅ ✅ — stay English ✅ ✅ ⇒
 * because they are **evidence** ✅ ✅ ⇒ and a report that translated them ✅ ✅
 * ⚠️ ✅ would be quoting the target in a language the target never used ✅ ✅
 * ⚠️ ✅ ✅ ✅.
 *
 * ## What these guards hold ✅ ✅
 *
 * 1. **Every sentence of the report's own vocabulary speaks both languages**
 *    ✅ ✅ — and the Thai is **not** the English ✅ ✅ ⚠️ ✅.
 * 2. **The page writes no sentence of its own** ✅ ✅ — every word it shows is
 *    **looked up** ✅ ✅ ⇒ so a sentence written by hand ✅ ✅ ⚠️ ✅ is caught
 *    here ✅ ✅ ⚠️ ✅ ✅ ✅.
 * 3. **The report carries the Thai beside the English** ✅ ✅ — the two
 *    travel together ✅ ✅ ⇒ so a page that showed only the English ✅ ✅ ⚠️ ✅
 *    would leave the Thai behind ✅ ✅ ⚠️ ✅ ✅ ✅.
 */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The report page — the screen a player reads right after a run ✅ ✅. */
const REPORT_PAGE = 'src/app/runs/[runId]/page.tsx'

/** The item panels the report draws ✅ ✅. */
const ITEM_PANELS = [
  'src/app/_components/run-item.tsx',
  'src/app/_components/run-earned-item.tsx',
  'src/app/_components/run-level.tsx',
]

describe("the run's report", () => {
  it('speaks both languages, and the Thai is not the English', () => {
    // Mutation: a sentence's Thai being its English makes this red — a
    // report that answers with one language draws an English sentence in a
    // Thai room.
    const sentences = [
      RULE_EXPLANATION,
      VALUE_EXPLANATION,
      SEVERITY_NOTE,
      RULE_CONFIDENCE_NOTE,
      VALUE_CONFIDENCE_NOTE,
      UNKNOWN_LEVEL_MODE,
      UNREADABLE_BOSS_NOTE,
      ...Object.values(REPORT_STATUS_PHRASES),
      ...Object.values(NEXT_STEPS),
      ...Object.values(TEAM_SUMMARIES),
      ...Object.values(TEAM_NEXT_STEPS),
      ...Object.values(REVIEW_PHRASES),
      ...Object.values(LEVEL_MODE_PHRASES),
      ...Object.values(EVIDENCE_WITHOUT_NOTES),
      ...PLAN_CHECK_KINDS.map((kind) => describeCheckKind(kind)),
    ]

    for (const sentence of sentences) {
      expect(sentence.th.trim(), 'a sentence of the report says nothing in Thai').not.toBe('')
      expect(
        sentence.th,
        'a sentence of the report says the English sentence twice',
      ).not.toBe(sentence.en)
    }
  })

  it('writes no sentence of its own', () => {
    // **The defect** ✅ ✅ ⚠️ ✅ — the report's pages wrote their own sentences
    // in English ✅ ✅ ⚠️ ✅ ⇒ a Thai reader met them in English ✅ ✅ ⚠️ ✅.
    //
    // **The guard reads the source** ✅ ✅ — because the thing it guards is
    // **which words the page asks for** ✅ ✅ ⚠️ ✅ ⇒ and a rendered page
    // cannot tell a sentence that was looked up from one that was typed ✅ ✅
    // ⚠️ ✅ ⇒ **rule 10** ✅ ✅.
    const found: string[] = []
    for (const file of [REPORT_PAGE, ...ITEM_PANELS]) {
      for (const sentence of handWrittenSentences(readFileSync(join(ROOT, file), 'utf-8'))) {
        found.push(`${file}: ${sentence}`)
      }
    }
    expect(found, 'the report writes a sentence of its own').toEqual([])
  })

  it('carries the Thai beside the English', () => {
    // **The two travel together** ✅ ✅ ⇒ so a page that showed only the
    // English ✅ ✅ ⚠️ ✅ would leave the Thai behind ✅ ✅ ⚠️ ✅ ⇒ and the
    // room draws **one** language at a time ✅ ✅ ⇒ so the pair is what makes
    // the switch possible ✅ ✅ ✅ ✅.
    const source = readFileSync(join(ROOT, REPORT_PAGE), 'utf-8')

    // **Every room-owned field of the report** ✅ ✅ — the outcome ✅ ✅, the
    // next step ✅ ✅, the finding's description ✅ ✅, the check's
    // expectation ✅ ✅, the step's action ✅ ✅ — has its Thai ✅ ✅.
    for (const companion of [
      'statusPhraseTh',
      'nextStepTh',
      'descriptionTh',
      'expectedBehaviorTh',
      'actionTh',
      'summaryTh',
      'nextStepTh',
    ]) {
      expect(source, `the report page never draws the report's ${companion}`).toContain(companion)
    }

    // **And the page asks the room's copy** ✅ ✅ — not a string of its own ✅ ✅.
    expect(source, "the report page does not ask the room's copy").toContain('RoomCopyText')
  })
})
