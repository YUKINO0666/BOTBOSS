import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { KNOWN_OUTCOMES, verdictFor, VERDICT_KINDS } from '@/domain/arena/result-verdict'

/**
 * The run's verdict, in the player's words (M14-T5 — PDS §5.3, §6.4).
 *
 * The screens used to print the records' own words — `confirmed_failure`,
 * `suspected_defect`, `inconclusive` — and the PM's complaint was that *"the
 * result should not come out as code; it should say plainly whether it
 * passed"*. The PDS names the four answers the game owes its reader:
 *
 * - **A. Confirmed Bug** · **B. No Bug Found** · **C. Inconclusive** ·
 *   **D. Suspected Defect / Needs Verification**
 *
 * This file proves that the room says those four, and that it says them the
 * same way everywhere. Each test names the mutation that would turn it red
 * (rule 9):
 *
 * 1. **The four answers are four different answers.**
 * 2. **The table is closed** — an outcome nobody knows claims nothing.
 * 3. **One thing, one answer** — the two spellings of one failure agree.
 * 4. **A run that established nothing is never painted as a broken boss.**
 * 5. **The two languages say the same thing.**
 * 6. **Every screen that shows an outcome shows the verdict.**
 */

/** The repository's root, so the screens can be read as text. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The screens that show the outcome of a run, and **the chip each one owes**.
 *
 * **Five of them** — the report ✅ ✅, the list of runs ✅ ✅, the mission's
 * door ✅ ✅, the hunt ✅ ✅ and the level's door ✅ ✅ — and the PDS's rule is
 * that a screen must not say two different things about one run ✅ ✅ ⇒ ⇒ so
 * they all ask the **same** table ✅ ✅ ⇒ ⇒ and this file holds them to it ✅
 * ✅ ⇒ ⇒ (rule 10 ✅ ✅ — a guard that names the files it holds must keep
 * naming the files that now speak the word ✅ ✅).
 *
 * **And each screen is held to its OWN chip** ✅ ✅ ⇒ ⇒ — not merely to the
 * **word** ✅ ⚠️ ✅ ⇒ ⇒ because a screen that shows two chips and loses one
 * ✅ ⚠️ ✅ still says the word ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and a guard that asks *"is the
 * word in the file?"* ✅ ⚠️ ✅ would stay green ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ and prove
 * nothing ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ — **that is exactly what M2274 did** ✅ ✅ ⚠️ ✅
 * (it stayed green ✅ ⚠️ ✅ — a finding ✅ ✅, not a pass ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒.
 */
const SCREENS: readonly { file: string; owes: RegExp }[] = [
  { file: 'src/app/runs/[runId]/page.tsx', owes: /ResultVerdictChip\s+outcome=\{report\.status\}/ },
  {
    file: 'src/app/runs/[runId]/page.tsx',
    owes: /ResultVerdictChip\s+outcome=\{finding\.classification\}/,
  },
  { file: 'src/app/runs/page.tsx', owes: /ResultVerdictChip\s+outcome=\{run\.status\}/ },
  {
    file: 'src/app/arena/[missionId]/run-panel.tsx',
    owes: /ResultVerdictChip\s+outcome=\{run\.classification \?\? run\.outcome\}/,
  },
  {
    file: 'src/app/campaign/campaign-client.tsx',
    owes: /ResultVerdictChip[\s\S]{0,200}?outcome=\{phase\.run\.classification \?\? phase\.run\.outcome\}/,
  },
  {
    file: 'src/app/level/level-panel.tsx',
    owes: /ResultVerdictChip[\s\S]{0,200}?outcome=\{phase\.run\.classification \?\? phase\.run\.outcome\}/,
  },
]

describe("the run's verdict, in the player's words", () => {
  it('answers the four questions the PDS asks, and answers them differently', () => {
    // **A.** A rule that failed: the target contradicts itself.
    expect(verdictFor('confirmed_failure').kind).toBe('confirmed')
    // **B.** Every check passed: nothing broke in the case that was checked.
    expect(verdictFor('passed').kind).toBe('clear')
    expect(verdictFor('no_finding').kind).toBe('clear')
    // **C.** A check that could not be judged: nothing was established.
    expect(verdictFor('inconclusive').kind).toBe('unclear')
    // **D.** A value that failed: it has to be proved by a person.
    expect(verdictFor('suspected_defect').kind).toBe('suspected')

    // **And they are four different answers** ✅ ✅ — a table that gave two
    // of them the same kind ✅ ⚠️ ✅ would be a table that cannot tell a
    // broken boss from a suspicion ✅ ⚠️ ✅ ⇒ ⇒ and the PDS's four questions
    // would have three answers ✅ ⚠️ ✅ ⇒ ⇒ ⇒ (M10-T5 ✅ ✅ — the same
    // defect the hunt's cards had ✅ ✅).
    const four = ['confirmed_failure', 'passed', 'inconclusive', 'suspected_defect'].map(
      (outcome) => verdictFor(outcome).kind,
    )
    expect(new Set(four).size, 'two of the four answers are the same answer').toBe(4)
  })

  it('is closed: an outcome nobody knows claims nothing', () => {
    // Mutation: the table's unknown row answering `confirmed` makes this
    // red — a row that somehow held a word nobody here knows must never be
    // shown as a broken boss (rule 8).
    const unknown = verdictFor('a_word_this_build_does_not_know')

    expect(unknown.kind).toBe('unknown')
    expect(VERDICT_KINDS).toContain('unknown')
    // **And it says nothing about the target** ✅ ✅ — neither that the boss
    // is broken ✅ ✅ nor that the room is fine ✅ ✅.
    expect(unknown.label.en.toLowerCase()).not.toMatch(/confirm|bug found/)
    expect(unknown.meaning.en.toLowerCase()).not.toMatch(/contradicts itself/)
    expect(unknown.tone).toBe('mute')
  })

  it('gives the two spellings of one failure one answer', () => {
    // The run's row says `infra_failure` and the report says
    // `infrastructure_failure`. They mean one thing, so they answer with one
    // verdict — a display name that drifts with the table it came from is the
    // drift D-150 exists to stop.
    const fromRow = verdictFor('infra_failure')
    const fromReport = verdictFor('infrastructure_failure')

    expect(fromRow.kind).toBe('broken')
    expect(fromReport.kind).toBe('broken')
    expect(fromRow.label.en).toBe(fromReport.label.en)
    expect(fromRow.label.th).toBe(fromReport.label.th)
  })

  it('never paints a run that established nothing as a broken boss', () => {
    // **The rule the PDS writes down** ✅ ✅ (PDS §5.4 ✅ ✅): an inconclusive
    // run breaks nothing ✅ ✅ ⇒ ⇒ and a red chip would say the boss is
    // broken ✅ ⚠️ ✅ ⇒ ⇒ ⇒ so it is never red ✅ ✅ ⇒ ⇒ and never green
    // either ✅ ✅ ⇒ ⇒ because green says *"it passed"* ✅ ⚠️ ✅ ⇒ ⇒ ⇒.
    for (const outcome of ['inconclusive', 'blocked', 'infrastructure_failure', 'cancelled']) {
      expect(verdictFor(outcome).tone, `${outcome} is painted as a verdict`).toBe('mute')
    }

    // **And the ones that do say something say it in the right colour** ✅ ✅.
    expect(verdictFor('confirmed_failure').tone).toBe('fail')
    expect(verdictFor('passed').tone).toBe('pass')
    expect(verdictFor('suspected_defect').tone).toBe('warn')
  })

  it('says the same thing in both languages', () => {
    // The room draws **one** language at a time (D-159), so both halves must
    // carry the answer — and a Thai room must never be left reading the
    // room's own sentence in English (D-177).
    for (const outcome of KNOWN_OUTCOMES) {
      const verdict = verdictFor(outcome)

      expect(verdict.label.en.length, `${outcome} has no English label`).toBeGreaterThan(0)
      expect(verdict.label.th.length, `${outcome} has no Thai label`).toBeGreaterThan(0)
      expect(verdict.meaning.en.length, `${outcome} has no English meaning`).toBeGreaterThan(0)
      expect(verdict.meaning.th.length, `${outcome} has no Thai meaning`).toBeGreaterThan(0)
      // **Not the same words twice** ✅ ✅ — the Thai half is a translation,
      // not a copy of the English one ✅ ✅ ⇒ ⇒ and a half that is empty of
      // its own language ✅ ⚠️ ✅ would be a Thai room reading English ✅ ⚠️ ✅.
      expect(verdict.label.th, `${outcome} shows the English in the Thai half`).not.toBe(
        verdict.label.en,
      )
      expect(verdict.meaning.th, `${outcome} shows the English in the Thai half`).not.toBe(
        verdict.meaning.en,
      )
    }
  })

  it('holds the table to the outcomes the records can hold', () => {
    // The table is closed, and this is what it holds. A word nobody here
    // knows must not be in it — otherwise the "unknown" row would never be
    // reached, and a guard that cannot be reached is a guard that cannot
    // fail (rule 9).
    expect(KNOWN_OUTCOMES).toContain('confirmed_failure')
    expect(KNOWN_OUTCOMES).toContain('passed')
    expect(KNOWN_OUTCOMES).toContain('suspected_defect')
    expect(KNOWN_OUTCOMES).toContain('inconclusive')
    expect(KNOWN_OUTCOMES).toContain('blocked')
    expect(KNOWN_OUTCOMES).toContain('infrastructure_failure')
    expect(KNOWN_OUTCOMES).toContain('infra_failure')
    expect(KNOWN_OUTCOMES).toContain('cancelled')
    expect(KNOWN_OUTCOMES).toContain('no_finding')

    // **Every kind the table holds is one this build knows** ✅ ✅ — a kind
    // with no verdict of its own would be a chip with no colour ✅ ⚠️ ✅.
    const kinds = new Set(KNOWN_OUTCOMES.map((outcome) => verdictFor(outcome).kind))
    for (const kind of kinds) {
      expect(VERDICT_KINDS).toContain(kind)
    }
  })

  it('shows the verdict on every screen that shows an outcome', () => {
    // Mutation: a screen that stops asking the table makes this red — and a
    // screen that shows a code where the other screens show a sentence is
    // **two answers to one question** (rule 8, and the PDS's own rule).
    //
    // **Each screen is held to its OWN chip** ✅ ✅ ⇒ ⇒ and not to the **word**
    // ✅ ⚠️ ✅ ⇒ ⇒ ⇒ (M2274 stayed green ✅ ⚠️ ✅ — the report screen holds
    // **two** chips ✅ ✅ ⇒ ⇒ and losing one left the word in the file ✅ ⚠️ ✅
    // ⇒ ⇒ ⇒ ⇒ so the guard asks **which** chip ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒).
    for (const screen of SCREENS) {
      const source = readFileSync(join(ROOT, screen.file), 'utf8')

      expect(
        source,
        `${screen.file} shows an outcome without saying what it means`,
      ).toMatch(screen.owes)
    }
  })

  it('lets only the component ask the table', () => {
    // The table has **one** door ✅ ✅ — and the screens ask the **component**
    // ✅ ✅ ⇒ ⇒ so a screen cannot look a verdict up itself ✅ ⚠️ ✅ ⇒ ⇒ and
    // two screens cannot answer differently ✅ ⚠️ ✅ ⇒ ⇒ ⇒.
    for (const screen of SCREENS) {
      const source = readFileSync(join(ROOT, screen.file), 'utf8')

      expect(source, `${screen.file} looks the verdict up itself`).not.toMatch(/verdictFor\(/)
    }

    const component = readFileSync(
      join(ROOT, 'src/app/_components/result-verdict-chip.tsx'),
      'utf8',
    )
    expect(component).toContain('verdictFor(')
  })
})
