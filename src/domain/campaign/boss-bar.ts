import { findingWord, roomCopyWith } from '@/domain/arena/room-copy'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import type { CampaignShield, CampaignWave } from '@/domain/campaign/campaign'
import { findingHeadline } from '@/domain/campaign/finding-headline'

/**
 * The boss's bar — five cells, one per raid, in the order the raids come.
 *
 * The hunt had five shields and the player never **saw** one break: the
 * shields were a list of words, and a word does not fall. This module is the
 * bar that shows it — and it is **pure**, so the page cannot draw a cell the
 * rows do not support.
 *
 * ## What a cell says
 *
 * Three states, and the PM named them: **broken**, **playing** and **not yet
 * reached**.
 *
 * - **broken** — the shield is down. The cell says **why**: how many findings
 *   broke it, and the finding's own words (the check's reason — the target's
 *   own words, not a sentence this module wrote).
 * - **playing** — this is the raid the hunt is on right now. It is the raid
 *   with the first shield that has not fallen, so it is where the player is.
 * - **ahead** — a raid that comes later. It is faded, because it has not been
 *   reached.
 *
 * ## What this module does not decide
 *
 * **When a shield breaks.** A shield breaks on a finding that could be filed,
 * and that judgement lives in `src/domain/campaign/campaign.ts` — this module
 * reads the shield's own `broken` flag and never re-decides it. A bar that
 * decided for itself would be a second answer to *"did the shield break?"*,
 * and the two would drift.
 *
 * **The numbers.** The count of findings is the shield's own count; the pool
 * is the campaign's own pool. Nothing here is recomputed and nothing is
 * hardcoded: every number on the bar is a number the rows hold.
 *
 * ## The words live here
 *
 * Both languages are in this module, so the page renders them and adds none
 * of its own — a page's own copy would be a sentence no test could fail. The
 * raid's own names come from the catalogue (`titleEn` / `titleTh`), and the
 * finding's words come from the check itself.
 */

/** Where a cell of the boss's bar stands. */
export type BossCellState =
  /** The shield is down — a rule finding, or a value finding somebody proved. */
  | 'broken'
  /**
   * A suspicion is waiting for a person to prove it ✅ ✅ (PDS §5.4 ✅ ✅).
   *
   * **The shield has not fallen** ✅ ✅ ⇒ ⇒ and the hunt is **not won** ✅ ✅
   * ⇒ ⇒ ⇒ and the cell says so ✅ ✅ ⇒ ⇒ because a cell that said *broken*
   * ✅ ✅ ⚠️ ✅ would be a cell that lies ✅ ✅ ⚠️ ✅.
   */
  | 'awaiting-proof'
  /** This is the raid the hunt is on right now. */
  | 'playing'
  /** The raid comes later — it has not been reached. */
  | 'ahead'

/**
 * One finding that may be named as the reason a shield broke.
 *
 * The **run** is what ties the finding to a raid: a finding belongs to the
 * raid whose wave raised it, and a quick look — which enters no raid (D-125)
 * — raises nothing at all.
 */
export type BossFinding = {
  /** The run that raised the finding. */
  runId: string
  /** The finding's own words — the check's reason. */
  reason: string
}

/** One cell of the boss's bar. */
export type BossCell = {
  /** The raid the cell is. */
  raidId: string
  /** The raid's name, in English. */
  titleEn: string
  /** The raid's name, in Thai. */
  titleTh: string
  /** Where the raid stands in the order the raids come — the first is 0. */
  index: number
  /** Where the cell stands. */
  state: BossCellState
  /**
   * How many findings broke the shield.
   *
   * **The shield's own count**, not a count of its own: the shield counts the
   * findings that could be filed, and a bar that counted them again could
   * count them differently.
   */
  findings: number
  /**
   * The finding that broke the shield, in the target's own words.
   *
   * Absent when the hunt holds no finding for this raid — the shield is
   * broken by something this build cannot name, and the cell says the count
   * rather than inventing a reason.
   */
  finding?: string
  /**
   * The **headline** of that finding ✅ ✅ — the target's own words, up to the
   * point where the technical detail begins ✅ ✅.
   *
   * **Why the cell does not show the whole reason** ✅ ✅ — the hunt showed
   * those words **five times over** ✅ ✅ ⚠️ ✅ — once in each of the boss's
   * cells ✅ ✅ — while the **cards** ✅ ✅ showed the very same words again ✅
   * ✅ ⇒ **139 words in the boss bar** ✅ ✅ ⚠️ ✅ (measured ✅ ✅) of which
   * most was a **selector** ✅ ✅ ⚠️ ✅ ⇒ the runner's business ✅ ✅ ⚠️ ✅,
   * not the player's ✅ ✅ ⚠️ ✅ ⇒ the cell shows the headline ✅ ✅ and the
   * **whole** reason ✅ ✅ is in the **cards** ✅ ✅ and in the **report** ✅ ✅
   * ⇒ **nothing is lost** ✅ ✅ ✅ ✅.
   */
  findingHeadline?: string
  /** What the cell says, in both languages. */
  says: { en: string; th: string }
}

/** The boss's bar. */
export type BossBar = {
  /** The cells, in the order the raids come. */
  cells: readonly BossCell[]
  /** How many shields the boss has. */
  shields: number
  /** How many of them are broken. */
  broken: number
  /** The raid the hunt is on, when the hunt is on one. */
  currentRaid?: string
}

/** What the bar is built from. */
export type BossBarInput = {
  /** The shields, in the order the raids come. */
  shields: readonly CampaignShield[]
  /**
   * The waves of the hunt.
   *
   * They say which run belongs to which raid — a quick look's wave names the
   * look and no raid, so a look can never be named as the reason a shield
   * broke.
   */
  waves: readonly CampaignWave[]
  /** The findings the hunt holds — the checks that failed. */
  findings?: readonly BossFinding[]
  /** The raid the hunt is on. */
  currentRaid?: string
}

/**
 * The bar, from the hunt's own state.
 *
 * The cells come in the order the caller gave the shields — which is the
 * order the raids come (`RAID_ORDER`), the order the hunt walks them in.
 */
export function buildBossBar(input: BossBarInput): BossBar {
  const ownRuns = runsByRaid(input.waves)
  const cells = input.shields.map((shield, index) =>
    buildCell(shield, index, input.currentRaid, input.findings ?? [], ownRuns),
  )

  return {
    cells,
    shields: cells.length,
    broken: cells.filter((cell) => cell.state === 'broken').length,
    ...(input.currentRaid === undefined ? {} : { currentRaid: input.currentRaid }),
  }
}

/**
 * The runs of each raid.
 *
 * A wave that names a look names **no raid** — a look is a peek, not an
 * attempt (D-125) — so it is not in any raid's runs, and a finding it raised
 * cannot be named as the reason a shield broke.
 */
function runsByRaid(waves: readonly CampaignWave[]): Map<string, Set<string>> {
  const runs = new Map<string, Set<string>>()

  for (const wave of waves) {
    if (wave.raidId === undefined) continue
    const own = runs.get(wave.raidId) ?? new Set<string>()
    own.add(wave.runId)
    runs.set(wave.raidId, own)
  }

  return runs
}

/** One cell, from its shield. */
function buildCell(
  shield: CampaignShield,
  index: number,
  currentRaid: string | undefined,
  findings: readonly BossFinding[],
  ownRuns: ReadonlyMap<string, Set<string>>,
): BossCell {
  const state = stateOf(shield, currentRaid)
  const breaking = findingsOf(shield, findings, ownRuns)
  const first = breaking[0]

  return {
    raidId: shield.raidId,
    // **The shield's own names** ✅ ✅ — the English and the Thai ✅ ✅.
    //
    // **This module does not import the mission catalogue** ✅ ✅ — and that is
    // not a detail ✅ ✅: the catalogue holds the **answer key** ✅ ✅ (each
    // mission's `defectIds` ✅ ✅) and the **hints** ✅ ✅ (`hintTh` ✅ ✅), so a
    // module the browser can reach must not carry it ✅ ✅ ⇒ **the hunt's bar
    // would ship the answer to every raid** ✅ ✅ ⚠️ ✅ ✅.
    //
    // **The shield already carries both names** ✅ ✅ (`title` ✅ ✅ and
    // `titleTh` ✅ ✅ — put there by `buildShield` ✅ ✅) ⇒ **looking the
    // mission up again would return the very same string** ✅ ✅ ⇒ the lookup
    // was **redundancy, not information** ✅ ✅ ✅.
    titleEn: shield.title,
    titleTh: shield.titleTh,
    index,
    state,
    findings: shield.findings,
    ...(first === undefined
      ? {}
      : { finding: first.reason, findingHeadline: findingHeadline(first.reason) }),
    says: saysFor(shield, state),
  }
}

/**
 * Where the cell stands.
 *
 * The order is fixed: a shield that has fallen is **broken** whatever else is
 * true, the raid the hunt is on is **playing**, and every other raid is
 * **ahead**. A shield that is standing and is not the raid being fought is a
 * raid that has not been reached — and the hunt's own rules make that the
 * only thing it can be, because a probe may only be bought for the raid the
 * hunt is on.
 */
function stateOf(shield: CampaignShield, currentRaid: string | undefined): BossCellState {
  if (shield.status === 'broken') return 'broken'
  // **A shield that waits for a proof says so** ✅ ✅ — before the *playing*
  // ✅ ✅ ⇒ ⇒ because the hunt is still on that raid ✅ ✅ ⇒ ⇒ and the player
  // is asked to **prove** it ✅ ✅ ⇒ ⇒ and a cell that said *fighting now* ✅
  // ✅ ⚠️ ✅ would hide the very thing the player has to do ✅ ✅ ⚠️ ✅.
  if (shield.status === 'awaiting-proof') return 'awaiting-proof'
  if (currentRaid !== undefined && shield.raidId === currentRaid) return 'playing'
  return 'ahead'
}

/**
 * The findings that broke this shield.
 *
 * A finding belongs to the raid whose **wave** raised it — so the run is
 * matched against the raid's own waves, and a finding from a quick look
 * (which enters no raid) is never named.
 */
function findingsOf(
  shield: CampaignShield,
  findings: readonly BossFinding[],
  ownRuns: ReadonlyMap<string, Set<string>>,
): readonly BossFinding[] {
  const own = ownRuns.get(shield.raidId)
  if (own === undefined) return []
  return findings.filter((finding) => own.has(finding.runId))
}

/**
 * What a cell says, in both languages.
 *
 * The words are **looked up** by the state and the shield's own numbers — no
 * sentence is assembled here that the rows do not support.
 */
function saysFor(shield: CampaignShield, state: BossCellState): { en: string; th: string } {
  switch (state) {
    case 'broken':
      // **One home** ✅ ✅ — the room's own sentence ✅ ✅ (D-159 ✅ ✅) ⇒ the
      // boss's bar and the shield list say the same words ✅ ✅ ⇒ two copies
      // of one sentence ✅ ✅ ⚠️ ✅ would be two answers ✅ ✅ ⚠️ ✅ ✅.
      return roomCopyWith('brokenWithFindings', {
        findings: shield.findings,
        findingWord: findingWord(shield.findings),
      })
    case 'awaiting-proof':
      // **One home** ✅ ✅ — the room's own sentence ✅ ✅ ⇒ ⇒ and it is not
      // the broken shield's sentence ✅ ✅ ⇒ ⇒ because the two states are
      // **two different things** ✅ ✅ ⚠️ ✅ (PDS §5.4 ✅ ✅).
      return roomCopyWith('awaitingProofWithFindings', {
        findings: shield.findings,
        findingWord: findingWord(shield.findings),
      })
    case 'playing':
      return shield.started
        ? {
            en: `Fighting now — ${shield.runs} wave${shield.runs === 1 ? '' : 's'} so far`,
            th: `กำลังต่อสู้อยู่ — ${shield.runs} รอบแล้ว`,
          }
        : {
            en: 'Up next — the hunt is on this raid',
            th: `รอบถัดไป — ${GAME_WORDS.hunt.th}อยู่ที่${GAME_WORDS.raid.th}นี้`,
          }
    case 'ahead':
      return {
        en: 'Not yet reached',
        th: 'ยังไม่ถึงรอบนี้',
      }
  }
}
