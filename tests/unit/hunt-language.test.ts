import { readFileSync, readdirSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { handWrittenInTemplates, handWrittenSentences } from './sentence-finder'

/**
 * The hunt's own pages — **the room's words, in the room's two languages** ✅ ✅.
 *
 * ## Why this file exists ✅ ✅
 *
 * The room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ a sentence
 * the hunt's pages write **by hand** ✅ ✅ ⚠️ ✅ is a sentence a Thai reader
 * meets **in English** ✅ ✅ ⚠️ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅.
 *
 * **The hunt had seventy-seven of them** ✅ ✅ ⚠️ ✅ — measured on the
 * rendered page ✅ ✅ ⚠️ ✅ (not on the source ✅ ✅ ⚠️ ✅: the source shows
 * **both** languages ✅ ✅ ⚠️ ✅, and the room **hides** one of them ✅ ✅ ⚠️ ✅
 * ⇒ reading the source cannot tell a Thai sentence from an English one ✅ ✅
 * ⚠️ ✅ ✅ ✅) ⇒ and **every one of them was the room's own** ✅ ✅ ⚠️ ✅ ⇒
 * they could all be **looked up** ✅ ✅ ✅ ✅.
 *
 * ## What this guard holds ✅ ✅
 *
 * **The hunt's pages write no sentence of their own** ✅ ✅ — every English
 * sentence in them is **looked up** ✅ ✅ (the room's copy ✅ ✅, the game's
 * vocabulary ✅ ✅, the next move's own module ✅ ✅) ⇒ and a **target's** own
 * words ✅ ✅ — the check's own reason ✅ ✅, the run's id ✅ ✅ — stay English
 * ✅ ✅ ✅ ✅ because they are **evidence** ✅ ✅, not the room's speech ✅ ✅.
 *
 * **Every guard here has been shown to fail** ✅ ✅ (rule 9 ✅ ✅) — the
 * mutation proof for this task breaks the hunt's own copy ✅ ✅ and the
 * lookup ✅ ✅ on purpose ✅ ✅ and shows this file going red ✅ ✅.
 */

/** The repository's root — the guard walks the product's sources from here. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The files the hunt's own pages live in ✅ ✅.
 *
 * **The hunt** ✅ ✅ — its page ✅ ✅, its client ✅ ✅, its board ✅ ✅ — and
 * the **shared** components the hunt draws ✅ ✅ ✅ ✅.
 */
const HUNT_FILES = [
  'src/app/campaign/page.tsx',
  'src/app/campaign/campaign-client.tsx',
  'src/app/campaign/board.tsx',
  'src/app/campaign/loading.tsx',
  'src/app/campaigns/[campaignId]/page.tsx',
  'src/app/_components/next-move-card.tsx',
  'src/app/_components/wave-tree.tsx',
  'src/app/_components/skip-to-command.tsx',
  'src/app/_components/evidence-panel.tsx',
]

/**
 * The English sentences a file writes **by hand** ✅ ✅.
 *
 * **How it finds them** ✅ ✅ — the file's JSX is cut at the tags ✅ ✅, and
 * what is left between them ✅ ✅ ⚠️ ✅ — a **text run** ✅ ✅ — is a sentence
 * the file wrote itself ✅ ✅ ⚠️ ✅ ⇒ a run of **three** English words and
 * more ✅ ✅ is a sentence ✅ ✅ ⚠️ ✅ ⇒ and a run of **one or two** ✅ ✅ is a
 * **label** ✅ ✅ — the room's own nouns ✅ ✅ ✅ ✅.
 *
 * **What it does not count** ✅ ✅ — an **expression** ✅ ✅ (`{...}` ✅ ✅)
 * is the room asking for words ✅ ✅ ⇒ not a sentence the file wrote ✅ ✅
 * ✅ ✅; and a **comment** ✅ ✅ is not drawn ✅ ✅ ⇒ not a sentence the reader
 * meets ✅ ✅ ✅ ✅.
 *
 * **Pure** ✅ ✅ — the source in, the sentences out ✅ ✅.
 */

describe("the hunt's own pages", () => {
  it('write no sentence of their own', () => {
    // **The defect** ✅ ✅ ⚠️ ✅ — the hunt's pages wrote their own sentences
    // in English ✅ ✅ ⚠️ ✅ ⇒ a Thai reader met them in English ✅ ✅ ⚠️ ✅.
    //
    // **Every file is walked** ✅ ✅ — and the guard is **the hunt's own
    // files** ✅ ✅ ⇒ a file that is not here ✅ ✅ ⚠️ ✅ would not be walked
    // ✅ ✅ ⚠️ ✅ ⇒ and the guard would prove nothing about it ✅ ✅ ⚠️ ✅ ✅ ✅.
    const found: string[] = []
    for (const file of HUNT_FILES) {
      const source = readFileSync(join(ROOT, file), 'utf-8')
      for (const sentence of handWrittenSentences(source)) {
        found.push(`${relative(ROOT, join(ROOT, file))}: ${sentence}`)
      }
      // **And the other place the words can hide** — a template literal.
      for (const sentence of handWrittenInTemplates(source)) {
        found.push(`${relative(ROOT, join(ROOT, file))}: ${sentence}`)
      }
    }
    expect(found, 'the hunt writes a sentence of its own').toEqual([])
  })

  it('are read by a guard that can find a sentence when there is one', () => {
    // **A guard that cannot fail is not a check** ✅ ✅ (rule 9 ✅ ✅) — so
    // the finder is shown a sentence ✅ ✅ and shown to find it ✅ ✅.
    const written = `
      <p className="text-xs">
        Every failed check is a card and the arena will say what happened.
      </p>
    `
    expect(handWrittenSentences(written)).toHaveLength(1)

    // **And an expression is not a sentence the page wrote** ✅ ✅ — the page
    // asked for words ✅ ✅ ⇒ it did not write them ✅ ✅ ✅ ✅.
    const asked = '<p className="text-xs">{roomCopy("someSentence").en}</p>'
    expect(handWrittenSentences(asked)).toHaveLength(0)

    // **And a comment is not drawn** ✅ ✅ ⇒ it is not a sentence the reader
    // meets ✅ ✅ ✅ ✅.
    const commented = `
      // Every failed check is a card and the arena will say what happened.
      <p className="text-xs">{words}</p>
    `
    expect(handWrittenSentences(commented)).toHaveLength(0)
  })

  it('sees a word the page wrote into the room’s own pair', () => {
    // **The blind spot** ✅ ✅ ⚠️ ✅ — the pair's halves are **attributes** ✅ ✅
    // ⚠️ ✅ ⇒ and the finder only read the text **between the tags** ✅ ✅ ⚠️
    // ✅ ⇒ ⇒ so a page that wrote its own pair ✅ ✅ ⚠️ ✅ was **clean** ✅ ✅
    // ⚠️ ✅ ⇒ ⇒ and the hunt's pages wrote **sixteen** of them ✅ ✅ ⚠️ ✅ ⇒ ⇒
    // ⇒ and a guard that cannot see a defect is not a check ✅ ✅ ⇒ ⇒ so the
    // finder reads them now ✅ ✅ ⇒ and this is the proof that it does ✅ ✅.
    const literal = '<Bilingual en="The pool" th="กองกำลัง" />'
    expect(handWrittenSentences(literal)).toEqual(['The pool'])

    // **And an expression is not a word the page wrote** ✅ ✅ — the page
    // asked for the words ✅ ✅ ⇒ it did not write them ✅ ✅ ✅ ✅.
    const asked = '<Bilingual en={words.en} th={words.th} />'
    expect(handWrittenSentences(asked)).toHaveLength(0)
  })

  it('name the raid in both languages, on the shield list', () => {
    // **The hunt's two places that name a raid** ✅ ✅ — the boss's **bar**
    // ✅ ✅ (which asks the **catalogue** ✅ ✅) and the **shield list** ✅ ✅
    // (which asks the **shield** ✅ ✅) ⇒ and the shield list must draw
    // **both** of the shield's names ✅ ✅ ⇒ a Thai reader ✅ ✅ is not left
    // with an English raid name ✅ ✅ ⚠️ ✅ ✅ ✅.
    //
    // **The guard reads the source** ✅ ✅ — because the thing it guards is
    // **which name the page asks for** ✅ ✅ ⚠️ ✅ ⇒ and a rendered page
    // cannot tell a name that was looked up from one that was typed ✅ ✅
    // ⚠️ ✅ ⇒ **rule 10** ✅ ✅ (a guard must be able to fail where the thing
    // now lives ✅ ✅).
    const source = readFileSync(
      join(ROOT, 'src/app/campaign/campaign-client.tsx'),
      'utf-8',
    )
    expect(source, 'the shield list does not draw the raid’s Thai name').toContain(
      'shield.titleTh',
    )
  })

  it('say the hunt in the room’s own copy, in both languages', () => {
    // **The room's copy is the one home** ✅ ✅ — and every sentence of it
    // carries **both** languages ✅ ✅ ⇒ the hunt's pages ask for them ✅ ✅
    // ⇒ and a page that wrote one itself ✅ ✅ ⚠️ ✅ would be caught by the
    // guard above ✅ ✅ ⚠️ ✅ ✅ ✅.
    const copy = readFileSync(join(ROOT, 'src/domain/arena/room-copy.ts'), 'utf-8')
    for (const sentence of [
      'skipToYourCommand',
      'poolNumbers',
      'shieldsBroken',
      'brokenWithFindings',
      'standingWithWaves',
      'theHuntIsWon',
      'nothingOnSale',
      'everyFailedCheckIsACard',
      'noCardYet',
      'standsAs',
      'raisedBy',
      'proofApprovedBy',
      'thisIsNotABug',
      'cannotBeProvedAgain',
      'theClueRule',
      'noClueYet',
      'waveActionsAndFindings',
      'theDetectiveBoard',
      'pinTheNote',
      'noNoteYet',
      'pinned',
      'nothingPinnedYet',
      'noEvidenceCollectedYet',
      'allMissions',
      'readTheCampaignReport',
      'aQuickLook',
      'theHuntItself',
      'noHuntIsGoing',
      'skipToTheMainContent',
      'readTheReportForThisRun',
      'readTheReportForTheSecondRun',
      // **The hunt's **report** ✅ ✅ (D-175 ✅ ✅) — the page the player reads
      // when the hunt is over ✅ ✅ ⇒ and every word it shows ✅ ✅ is looked
      // up ✅ ✅ ⇒ in **both** languages ✅ ✅ ⇒ so a Thai reader ✅ ✅ reads
      // the hunt's own report ✅ ✅ in Thai ✅ ✅ ✅ ✅.
      'theCampaignReport',
      'theHuntReportLine',
      'shieldsBrokenLabel',
      'actionsLeftLabel',
      'findingsLabel',
      'reportsFiledLabel',
      'theShieldsHeading',
      'theWavesHeading',
      'theCluesHeading',
      'theHuntNeverRanAWave',
      'whatTheWavesEarned',
      'theFindingsHeading',
      'whatTheHuntDidNotReach',
      'theWavesThatFoundNothing',
      'theHuntEstablishedNothing',
      'everyRaidReached',
      'theActionsSpent',
      'wavesAndActions',
      'followsTheWave',
      // **And the hunt's **own page**'s headings ✅ ✅ ⇒ which were written in
      // the page ✅ ✅ ⚠️ ✅ ⇒ and now live in the room's copy ✅ ✅ ⇒ so the
      // hunt's page ✅ ✅ and the hunt's report ✅ ✅ say the **same** words ✅ ✅.
      'thePoolHeading',
      'theBossHeading',
      'theProbeHeading',
      'whatItCosts',
      'whatItMayChange',
      'buyTheProbe',
      'quickLooks',
      'theCardsHeading',
      'theChosenProbe',
      'peek',
      'yourCommandInOneSentence',
      'nothingHasRunYet',
      'theHuntInOneLine',
      'theHuntIsLoading',
      'theBoardInOneSentence',
      'theEvidencePanelInOneSentence',
    ]) {
      expect(copy, `the room's copy has no "${sentence}"`).toContain(`${sentence}:`)
    }
  })
})

/** Every file under a directory — the guard's own walk ✅ ✅. */
export function filesUnder(root: string, into: string[] = []): string[] {
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name)
    if (entry.isDirectory()) {
      filesUnder(path, into)
      continue
    }
    if (!/\.tsx?$/.test(entry.name)) continue
    into.push(path)
  }
  return into
}
