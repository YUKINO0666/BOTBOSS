import { describe, expect, it } from 'vitest'

import { buildCampaignReport } from '@/domain/campaign/campaign-report'
import type { StoredCampaign, StoredRun } from '@/domain/reports/records'

/**
 * The hunt's report — **what the waves earned** (M9-T30).
 *
 * ## The rule the PM chose
 *
 * **The rows decide** ✅ ✅ ✅. The hunt's report names what each wave earned
 * ✅ ✅, and when no wave of the hunt earned anything ✅ ✅ the list is
 * **empty** ✅ ✅ ✅ and the report **says so** ✅ ✅ ✅ — because a report that
 * hid the empty state would read as *"the hunt was thorough"* ✅ ✅ ✅ (D-089's
 * own lesson ✅ ✅ ✅).
 *
 * ## What the rows can say today
 *
 * **A hunt's wave earns nothing today** ✅ ✅ ✅ ✅ — only a **level** run earns
 * an item ✅ ✅ ✅ ✅ (a hunt's wave is a **mission** run ✅ ✅ ✅, and a mission
 * run has no boss ✅ ✅ ✅) ✅ ✅ ✅ — so the honest report says *"No wave of
 * this hunt earned an item."* ✅ ✅ ✅ ✅.
 *
 * **These tests do not pretend otherwise** ✅ ✅ ✅: the fixtures put an item
 * row on a wave ✅ ✅ ✅ — the shape the rows can hold ✅ ✅ ✅ — and the report
 * names it ✅ ✅ ✅. The day a wave is a level run ✅ ✅ ✅ the same rows say
 * the same thing ✅ ✅ ✅ ✅, with no second builder ✅ ✅ ✅ ✅.
 *
 * ## The rules the report keeps
 *
 * 1. **The name is looked up** ✅ ✅ ✅ — the item's **public** face ✅ ✅ ✅ ✅
 *    (never the catalogue's private half ✅ ✅ ✅ ✅ — D-072 §5 ✅ ✅ ✅ ✅), and
 *    an item this build does not know is shown **by its id** ✅ ✅ ✅.
 * 2. **Only this hunt's own waves count** ✅ ✅ ✅ — another hunt's wave is not
 *    this hunt's ✅ ✅ ✅, and a report that counted it would lie ✅ ✅ ✅ ✅.
 * 3. **The sentence is true in every state** ✅ ✅ ✅ — so the file cannot
 *    contradict the table it writes above it ✅ ✅ ✅ ✅.
 *
 * ## Rule 9
 *
 * Every guard here is broken on purpose by `tools/proofs/m9-mutation-proof.py`
 * ✅ ✅, in a throwaway worktree ✅ ✅, and this file goes red when it is ✅ ✅
 * ✅.
 */

/** The hunt's own row. */
const campaign: StoredCampaign = {
  id: 'hunt-1',
  name: 'the first hunt',
  startedAt: 1_700_000_000_000,
  actionBudget: 150,
  actionsUsed: 20,
  actionsReserved: 0,
  status: 'active',
}

/** One wave of the hunt — a run that belongs to it. */
function aWave(id: string, startedAt: number): StoredRun {
  return {
    id,
    campaignId: 'hunt-1',
    missionId: 'm1-price-check',
    targetUrl: 'http://127.0.0.1:3101/cart',
    status: 'verified',
    startedAt,
    completedAt: startedAt + 1_000,
    actionCount: 12,
    resultSummary: "the page's total did not match the lines above it",
    plannerMode: 'scripted',
    stopReason: 'plan_complete',
    stopDetail: 'the plan ran out of actions after 12',
    maxActions: 30,
    elapsedMs: 1_000,
    confirmedBy: 'the tester',
  }
}

describe('the hunt’s report — what the waves earned', () => {
  it('names what a wave earned', () => {
    // Mutation: **M1572** — the report dropping the earned items makes this
    // red ✅ ✅.
    const report = buildCampaignReport({
      campaign,
      runs: [aWave('run-1', 1_700_000_000_000)],
      checks: [],
      reports: [],
      items: [{ runId: 'run-1', itemId: 'accountants-eye' }],
    })

    expect(report.earned).toEqual([
      {
        runId: 'run-1',
        itemId: 'accountants-eye',
        // **The name is looked up** ✅ ✅ — the item's own ✅ ✅ — and not the
        // id ✅ ✅ (the id is the fact ✅ ✅, the name is what the reader reads
        // ✅ ✅).
        name: 'the accountant’s eye',
        // **And the item's Thai name** ✅ ✅ — so a Thai reader ✅ ✅ is not
        // left with an English item's name ✅ ✅ ⚠️ ✅ ⇒ and it is the item's
        // **own** ✅ ✅ ⇒ looked up ✅ ✅ ⇒ never written here ✅ ✅ ✅ ✅.
        nameTh: 'ตาหน้าสมุดนักสืบ',
        // **And the sentence is looked up too** ✅ ✅ — the hunt's **own**
        // words ✅ ✅ (a hunt's report is a different shape ✅ ✅), with the
        // item's name as the only word in it that is not the project's ✅ ✅
        // ✅.
        sentence:
          {
            en: 'This wave earned the accountant’s eye, and it waits in the inventory for a later run.',
            th: 'คลื่นนี้ได้รับตาหน้าสมุดนักสืบ และมันรออยู่ในของที่คุณมี สำหรับรอบถัดไป',
          },
        // **And the boundary is the item's own** ✅ ✅ — what it does *not*
        // do ✅ ✅ — so a reader knows what the item will not do before
        // carrying it ✅ ✅ ✅.
        boundary:
          'It gives one more clue about where the level is, and it never names the boss’s symptom.',
      },
    ])
  })

  it('shows an item this build does not know by its id', () => {
    // Mutation: **M1573** — the report hiding an item this build does not
    // know makes this red ✅ ✅.
    const report = buildCampaignReport({
      campaign,
      runs: [aWave('run-1', 1_700_000_000_000)],
      checks: [],
      reports: [],
      items: [{ runId: 'run-1', itemId: 'an-item-nobody-wrote' }],
    })

    expect(report.earned).toHaveLength(1)
    expect(report.earned[0]?.itemId).toBe('an-item-nobody-wrote')
    // **Shown by its id** ✅ ✅ ✅ — a reader that hid it would be a reader that
    // hides history ✅ ✅ ✅.
    expect(report.earned[0]?.name).toBe('an-item-nobody-wrote')
  })

  it('counts only this hunt’s own waves', () => {
    // Mutation: **M1574** — the report counting another hunt’s wave makes this
    // red ✅ ✅.
    const report = buildCampaignReport({
      campaign,
      runs: [aWave('run-1', 1_700_000_000_000)],
      checks: [],
      reports: [],
      // **Another hunt's wave** ✅ ✅ — and this hunt's report must not name it
      // ✅ ✅ ✅.
      items: [{ runId: 'run-of-another-hunt', itemId: 'compass' }],
    })

    expect(report.earned).toEqual([])
    expect(report.earnedSentence).toBe('No wave of this hunt earned an item.')
  })

  it('says that no wave earned anything, when no wave did', () => {
    // Mutation: **M1575** — the sentence hard-coded to one state makes this
    // red ✅ ✅.
    const report = buildCampaignReport({
      campaign,
      runs: [aWave('run-1', 1_700_000_000_000)],
      checks: [],
      reports: [],
      items: [],
    })

    expect(report.earned).toEqual([])
    expect(report.earnedSentence).toBe('No wave of this hunt earned an item.')
  })

  it('says that some waves earned something, when some did', () => {
    // Mutation: **M1575** ✅ ✅ — the other direction ✅ ✅.
    const report = buildCampaignReport({
      campaign,
      runs: [
        aWave('run-1', 1_700_000_000_000),
        aWave('run-2', 1_700_000_010_000),
      ],
      checks: [],
      reports: [],
      items: [{ runId: 'run-1', itemId: 'compass' }],
    })

    expect(report.waves).toHaveLength(2)
    expect(report.earned).toHaveLength(1)
    expect(report.earnedSentence).toBe("Some of this hunt's waves earned an item.")
  })

  it('says that every wave earned something, when every wave did', () => {
    // Mutation: **M1575** ✅ ✅ — and the third state ✅ ✅ ✅.
    const report = buildCampaignReport({
      campaign,
      runs: [
        aWave('run-1', 1_700_000_000_000),
        aWave('run-2', 1_700_000_010_000),
      ],
      checks: [],
      reports: [],
      items: [
        { runId: 'run-1', itemId: 'compass' },
        { runId: 'run-2', itemId: 'receipt' },
      ],
    })

    expect(report.waves).toHaveLength(2)
    expect(report.earned).toHaveLength(2)
    expect(report.earnedSentence).toBe('Every wave of this hunt earned an item.')
  })

  it('says nothing about a hunt that never ran a wave', () => {
    // **A hunt that never ran** ✅ ✅ — and the sentence is still true ✅ ✅:
    // no wave of that hunt earned an item ✅ ✅ ✅, and it claims nothing about
    // how thorough the hunt was ✅ ✅ ✅ ✅.
    const report = buildCampaignReport({
      campaign: { ...campaign, actionsUsed: 0 },
      runs: [],
      checks: [],
      reports: [],
    })

    expect(report.waves).toHaveLength(0)
    expect(report.earned).toEqual([])
    expect(report.earnedSentence).toBe('No wave of this hunt earned an item.')
  })
})
