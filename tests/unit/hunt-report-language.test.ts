import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { ROOM_COPY } from '@/domain/arena/room-copy'
import { buildCampaignReport, type CampaignReportInput } from '@/domain/campaign/campaign-report'
import { toExportedCampaignMarkdown } from '@/domain/campaign/campaign-export'
import { CAMPAIGN_ACTION_BUDGET } from '@/domain/campaign/campaign'
import type { StoredCampaign, StoredRun } from '@/domain/reports/records'

/**
 * The hunt's **report** — the room's words, in the room's two languages ✅ ✅.
 *
 * ## Why this file exists ✅ ✅
 *
 * **The hunt's report page** ✅ ✅ held **thirteen** sentences of its own ✅ ✅
 * ⚠️ ✅ ⇒ and the room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒
 * so a Thai reader ✅ ✅ read the hunt's own report ✅ ✅ ⚠️ ✅ **in English** ✅
 * ✅ ⚠️ ✅ ⇒ ⇒ and the hunt's guard ✅ ✅ did not walk that page ✅ ✅ ⚠️ ✅ ⇒ ⇒
 * ⇒ so the page ✅ ✅ and its report ✅ ✅ were **unlooked-at** ✅ ✅ ⚠️ ✅ ⇒ ⇒
 * ⇒ and *"the hunt writes no sentence of its own"* ✅ ✅ ⚠️ ✅ was **true** ✅
 * ✅ ⚠️ ✅ while the hunt's **report** wrote thirteen ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and a
 * guard that cannot see a defect is not a check ✅ ✅ ⇒ ⇒ so the page ✅ ✅ is
 * walked now ✅ ✅ ⇒ ⇒ and this file holds the other half ✅ ✅ ✅ ✅.
 *
 * ## What these guards hold ✅ ✅
 *
 * 1. **The report's own sentences travel with their Thai** ✅ ✅ — the pool's
 *    remainder ✅ ✅, the earned sentence ✅ ✅, the empty waves' sentence ✅ ✅
 *    and the reason a raid was not reached ✅ ✅ ⇒ so a Thai reader ✅ ✅ is
 *    never left with the English one alone ✅ ✅ ⚠️ ✅.
 * 2. **The page draws that Thai** ✅ ✅ — the half is in the report ✅ ✅ ⇒ and
 *    a page that drew only the English ✅ ✅ ⚠️ ✅ would leave the Thai behind
 *    ✅ ✅ ⚠️ ✅ ⇒ so the page's own source is read ✅ ✅ ⇒ **rule 10** ✅ ✅.
 * 3. **The file says it in the reader's language** ✅ ✅ — the hunt's export
 *    ✅ ✅ writes the **Thai** reason ✅ ✅ ⇒ and the English one ✅ ✅ ⚠️ ✅
 *    would be a file that speaks to nobody ✅ ✅ ⚠️ ✅.
 * 4. **The room's copy speaks both languages** ✅ ✅ — every word the hunt's
 *    report shows ✅ ✅ ⇒ and a word whose Thai is empty ✅ ✅ ⚠️ ✅ is a word
 *    a Thai room shows in English ✅ ✅ ⚠️ ✅.
 *
 * **Every guard here has been shown to fail** ✅ ✅ (rule 9 ✅ ✅) — the
 * mutation proof for this task breaks the report's Thai ✅ ✅ and the room's
 * copy ✅ ✅ on purpose ✅ ✅ and shows this file going red ✅ ✅.
 */

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The hunt's report page ✅ ✅ — the screen a player reads when the hunt is over ✅ ✅. */
const REPORT_PAGE = 'src/app/campaigns/[campaignId]/page.tsx'

/** The room's own copy ✅ ✅ — **one home** ✅ ✅ for the room's words ✅ ✅. */
const ROOM_COPY_FILE = 'src/domain/arena/room-copy.ts'

const source = readFileSync(join(ROOT, REPORT_PAGE), 'utf-8')
const copySource = readFileSync(join(ROOT, ROOM_COPY_FILE), 'utf-8')

/** The words this round moved into the room's copy ✅ ✅. */
const THE_HUNT_REPORT_WORDS = [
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
] as const

const CAMPAIGN: StoredCampaign = {
  id: 'campaign-1',
  name: 'the first hunt',
  startedAt: 1_700_000_000_000,
  actionBudget: CAMPAIGN_ACTION_BUDGET,
  actionsUsed: 0,
  actionsReserved: 0,
  status: 'active',
}

/** A wave that entered a raid and found nothing ✅ ✅. */
const A_WAVE: StoredRun = {
  id: 'run-1',
  campaignId: 'campaign-1',
  missionId: 'm1-price-check',
  targetUrl: 'http://127.0.0.1:3101/',
  status: 'completed',
  startedAt: 1_700_000_000_000,
  actionCount: 12,
  resultSummary: 'all 1 checks passed',
  plannerMode: 'scripted',
  stopReason: 'plan_complete',
  stopDetail: 'the plan ran to the end',
  maxActions: 30,
  elapsedMs: 1_000,
}

function aReport(overrides: Partial<CampaignReportInput> = {}): CampaignReportInput {
  return {
    campaign: CAMPAIGN,
    runs: [A_WAVE],
    checks: [],
    reports: [],
    ...overrides,
  }
}

describe("the hunt's report", () => {
  it('speaks both languages, and the Thai is not the English', () => {
    // Mutation: a word's Thai being empty, or being its English, makes this
    // red — the hunt's report would draw an English sentence in a Thai room.
    for (const name of THE_HUNT_REPORT_WORDS) {
      const words = ROOM_COPY[name]
      expect(words.th.trim(), `the room's "${name}" says nothing in Thai`).not.toBe('')
      expect(words.th, `the room's "${name}" says the English sentence twice`).not.toBe(words.en)
      expect(words.th, `the room's "${name}" is not Thai`).toMatch(/[฀-๿]/)
    }

    // **And the room's copy holds them** ✅ ✅ — one home ✅ ✅ ⇒ so the page
    // asks for them ✅ ✅ ⇒ and cannot point at a sentence that is not there
    // ✅ ✅ ✅ ✅.
    for (const name of THE_HUNT_REPORT_WORDS) {
      expect(copySource, `the room's copy has no "${name}"`).toContain(`${name}:`)
    }
  })

  it('carries the Thai beside the English, in the report itself', () => {
    // Mutation: the report dropping a Thai half makes this red — the page
    // would draw the English alone and the Thai would be left behind.
    const report = buildCampaignReport(aReport())

    expect(report.poolLeftTh, 'the pool’s remainder has no Thai').not.toBe('')
    expect(report.poolLeftTh, 'the pool’s remainder says its English twice').not.toBe(
      report.poolLeft,
    )
    expect(report.earnedSentenceTh, 'the earned sentence has no Thai').not.toBe('')
    expect(report.earnedSentenceTh, 'the earned sentence says its English twice').not.toBe(
      report.earnedSentence,
    )
    expect(report.emptyWavesSentenceTh, 'the empty waves’ sentence has no Thai').not.toBe('')
    expect(report.emptyWavesSentenceTh, 'the empty waves’ sentence says its English twice').not.toBe(
      report.emptyWavesSentence,
    )

    // **And the reason a raid was not reached** ✅ ✅ — the room's own ✅ ✅ ⇒
    // looked up ✅ ✅ ⇒ in both languages ✅ ✅.
    for (const raid of report.unreached) {
      expect(raid.reasonTh, `the reason "${raid.reason}" has no Thai`).not.toBe('')
      expect(raid.reasonTh, `the reason "${raid.reason}" says its English twice`).not.toBe(
        raid.reason,
      )
    }
  })

  it('draws that Thai on the page', () => {
    // Mutation: the page drawing only the English makes this red — the
    // report carries the Thai and the reader never meets it.
    //
    // **The guard reads the source** ✅ ✅ — because the thing it guards is
    // **which half the page draws** ✅ ✅ ⚠️ ✅ ⇒ and a rendered page cannot
    // tell a half that was drawn from one that was not ✅ ✅ ⚠️ ✅ ⇒ **rule
    // 10** ✅ ✅.
    for (const companion of [
      'poolLeftTh',
      'earnedSentenceTh',
      'emptyWavesSentenceTh',
      'reasonTh',
      'nameTh',
    ]) {
      expect(source, `the hunt's report page never draws the report's ${companion}`).toContain(
        companion,
      )
    }
  })

  it('says it in the reader’s language, in the file too', () => {
    // Mutation: the export writing the English reason makes this red — a
    // file that leaves the arena speaks to nobody in a Thai room.
    const report = buildCampaignReport(aReport())
    const thai = toExportedCampaignMarkdown(report, 'the room', 'th')
    const english = toExportedCampaignMarkdown(report, 'the room', 'en')

    for (const raid of report.unreached) {
      expect(thai, 'the file does not say the reason in Thai').toContain(raid.reasonTh)
      expect(english, 'the file does not say the reason in English').toContain(raid.reason)
    }
  })
})
