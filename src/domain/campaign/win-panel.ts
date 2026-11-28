import { MISSIONS } from '@/domain/missions/catalog'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import type { CampaignReport } from '@/domain/campaign/campaign-report'

/**
 * The win panel (M10-T6 — GAME.md §8 ข้อ F).
 *
 * ## What this is
 *
 * The hunt's **win moment**: the panel that shows what the player got.
 * GAME.md §8 ข้อ F named three things — the **shields that broke**, the
 * **reports that were filed** as loot, and the **numbers** — and this module
 * is the one place that decides what they say.
 *
 * ## The rule it keeps
 *
 * **The panel says nothing the rows do not hold.** A win screen is the one
 * place where a game is most tempted to *celebrate*: to say *"you were
 * magnificent"*, to name a rank, to write a sentence about how hard the hunt
 * was. Every one of those is a sentence with no source, and a sentence with
 * no source is exactly how a hunt that never ran a wave came to read *"every
 * wave found something"* (D-089).
 *
 * So this module owns **every word it shows** — in English **and** in Thai —
 * and the page renders them and **adds none of its own**. A page's own copy
 * would be a sentence no test could fail.
 *
 * ## And it is a win only when the hunt is one
 *
 * **A hunt that has not broken every shield is not a win.** The panel says
 * so, in its own words, rather than dressing a hunt in progress up as a
 * victory — and the page shows the panel **only** when the hunt is won, so a
 * reader never sees a victory that the rows do not support.
 *
 * ## What it is a view of
 *
 * It reads the hunt's **report** (`buildCampaignReport`) and adds nothing:
 * no shield that did not break, no report that was not filed, no number that
 * was not counted. Pure — no database, no file, no browser.
 */

/** A statement in two languages. */
export type WinWords = {
  /** The English. */
  en: string
  /** The Thai — the same statement, in the other language of the room. */
  th: string
}

/**
 * One shield that broke.
 *
 * **The raid's own name** — the catalogue's, in both languages — and, where
 * the rows hold one, **the finding's own words**: the check's reason, which is
 * the target's own words and not a sentence this module wrote.
 */
export type WinPanelShield = {
  /** The raid the shield belongs to. */
  raidId: string
  /** The raid's own name, in English. */
  titleEn: string
  /** The raid's own name, in Thai. */
  titleTh: string
  /** How many findings broke the shield. */
  findings: number
  /**
   * The finding's own words — the check's reason.
   *
   * Absent when the rows hold no finding for this raid: the shield is broken
   * by something this build cannot name, and the panel says the count rather
   * than inventing a reason.
   */
  finding?: string
  /** What the shield says, in both languages. */
  says: WinWords
}

/**
 * One filed bug report — the hunt's **loot** (GAME.md §8 ข้อ F).
 *
 * **The title is the target's own words** — the report's own title, which is
 * the check's reason — and the severity and the confidence are the numbers
 * the row holds.
 */
export type WinPanelLoot = {
  /** The report's own id. */
  reportId: string
  /** The run that filed it — where the report may be read. */
  runId: string
  /** The report's own title. */
  title: string
  /** The severity the row holds. */
  severity: string
  /** The severity in words, in both languages. */
  severitySays: WinWords
  /** How sure the verdict is, from 0 to 1. */
  confidence: number
}

/** Which number of the summary this is. */
export type WinPanelNumberId = 'actionsUsed' | 'actionsLeft' | 'findings' | 'reports'

/** One number of the summary. */
export type WinPanelNumber = {
  /** Which number this is. */
  id: WinPanelNumberId
  /** The label, in both languages. */
  label: WinWords
  /** The number the rows hold. */
  value: number
}

/** The whole panel. */
export type WinPanel = {
  /** Is the hunt won — every shield broken? */
  won: boolean
  /** The panel's own heading. */
  heading: WinWords
  /** The headline — the fact of the hunt, in words. */
  headline: WinWords
  /** The heading of the broken shields. */
  shieldsHeading: WinWords
  /** The heading of the loot. */
  lootHeading: WinWords
  /** The heading of the numbers. */
  numbersHeading: WinWords
  /** The shields that broke, in the order the raids come. */
  shields: readonly WinPanelShield[]
  /** The reports that were filed. */
  loot: readonly WinPanelLoot[]
  /** The summary numbers. */
  numbers: readonly WinPanelNumber[]
  /** The label of a report's confidence, in both languages. */
  confidenceLabel: WinWords
}

/**
 * The panel's own **words**.
 *
 * **A table**, like every other word this project writes — and every entry
 * is keyed by the **fact** it speaks about, so a sentence is *looked up* and
 * never assembled from the page.
 *
 * **Both languages are here.** The room is bilingual, and a panel that speaks
 * only one of them is a panel that hides half of what it found.
 */
export const WIN_PANEL_WORDS = {
  /** The panel's own heading. */
  heading: { en: 'The win', th: 'ชัยชนะ' },
  /**
   * The headline of a hunt that broke every shield.
   *
   * **The hunt screen's own words** — the pair GAME.md's vocabulary table
   * records — so the win moment says what the hunt screen says.
   */
  won: {
    en: 'Every shield is broken. The hunt is won.',
    th: `ทุก${GAME_WORDS.shield.th}ถูกทะลุแล้ว ${GAME_WORDS.hunt.th}ชนะแล้ว`,
  },
  /**
   * The headline of a hunt that has **not** broken every shield.
   *
   * **True in every state it can be in** — a hunt that is not won has at
   * least one shield standing — so the sentence cannot contradict the table
   * it writes above it (D-089's lesson).
   */
  notWon: {
    en: 'The hunt is not won — a shield is still standing.',
    th: `${GAME_WORDS.hunt.th}ยังไม่ชนะ — ยังมี${GAME_WORDS.shield.th}ที่ยังไม่ถูกทะลุ`,
  },
  /** The heading of the broken shields. */
  shields: { en: 'The shields that broke', th: `${GAME_WORDS.shield.th}ที่แตก` },
  /** The heading of the loot. */
  loot: { en: 'The reports you filed', th: 'รายงานที่คุณยื่น' },
  /** The heading of the numbers. */
  numbers: { en: 'The numbers', th: 'ตัวเลขสรุป' },
  /** What a broken shield says — one finding. */
  shieldOne: { en: 'Broken — 1 finding', th: 'แตกแล้ว — พบ 1 ข้อค้นพบ' },
  /** What a broken shield says — more than one finding. */
  shieldMany: { en: 'Broken — {n} findings', th: 'แตกแล้ว — พบ {n} ข้อค้นพบ' },
  /** The label of each number of the summary. */
  labels: {
    actionsUsed: { en: 'Actions used', th: 'การกระทำที่ใช้ไป' },
    actionsLeft: { en: 'Actions left', th: 'การกระทำที่เหลือ' },
    findings: { en: 'Findings found', th: 'ข้อค้นพบที่พบ' },
    reports: { en: 'Reports filed', th: 'รายงานที่ยื่น' },
    confidence: { en: 'Confidence', th: 'ความมั่นใจ' },
  },
  /** The severity of a filed report, in words. */
  severity: {
    low: { en: 'Low severity', th: 'ความรุนแรงระดับต่ำ' },
    medium: { en: 'Medium severity', th: 'ความรุนแรงระดับกลาง' },
    high: { en: 'High severity', th: 'ความรุนแรงระดับสูง' },
    critical: { en: 'Critical severity', th: 'ความรุนแรงระดับวิกฤต' },
  },
} as const

/**
 * Put the count into a looked-up sentence.
 *
 * **The frame is looked up** — the module owns every word — and the number is
 * the rows' own.
 */
function withCount(words: WinWords, count: number): WinWords {
  return {
    en: words.en.replace('{n}', String(count)),
    th: words.th.replace('{n}', String(count)),
  }
}

/**
 * The severity in words.
 *
 * **A severity this build does not know is shown by its own name** — the row's
 * own word, not an invented one — because a stored row may hold a severity
 * from a newer run, and a panel that guessed would be a panel that lies.
 */
function severityWords(severity: string): WinWords {
  const known = (WIN_PANEL_WORDS.severity as Record<string, WinWords>)[severity]
  return known === undefined ? { en: severity, th: severity } : known
}

/**
 * The raid each run belongs to.
 *
 * **A wave names its raid** — and a quick look names the look and no raid
 * (D-125), so a look's run is in no raid here and a finding it raised can
 * never be named as the reason a shield broke.
 */
function raidOfEachRun(report: CampaignReport): ReadonlyMap<string, string> {
  const raids = new Map<string, string>()
  for (const wave of report.waves) {
    if (wave.raidId === undefined) continue
    raids.set(wave.runId, wave.raidId)
  }
  return raids
}

/**
 * One broken shield, with the finding that broke it.
 *
 * **The finding is the rows' own** — the check's reason, which is the
 * target's own words — and it is **the first** one the hunt holds for this
 * raid, so the panel names one reason and does not narrate.
 */
function buildShield(
  shield: CampaignReport['shields'][number],
  report: CampaignReport,
  raidOfRun: ReadonlyMap<string, string>,
): WinPanelShield {
  const mission = MISSIONS.find((candidate) => candidate.id === shield.raidId)
  const finding = report.findings.find((entry) => raidOfRun.get(entry.runId) === shield.raidId)

  return {
    raidId: shield.raidId,
    titleEn: mission?.titleEn ?? shield.title,
    titleTh: mission?.titleTh ?? shield.title,
    findings: shield.findings,
    ...(finding === undefined ? {} : { finding: finding.reason }),
    says: shield.findings === 1 ? WIN_PANEL_WORDS.shieldOne : withCount(WIN_PANEL_WORDS.shieldMany, shield.findings),
  }
}

/** One filed report, as the loot. */
function buildLoot(row: CampaignReport['reports'][number]): WinPanelLoot {
  return {
    reportId: row.reportId,
    runId: row.runId,
    title: row.title,
    severity: row.severity,
    severitySays: severityWords(row.severity),
    confidence: row.confidence,
  }
}

/**
 * The summary numbers — **the report's own**.
 *
 * The pool's **spent** and **remaining**, the report's **findings** and the
 * report's **reports**. Nothing here is recomputed and nothing is
 * hardcoded: a number the rows do not hold cannot appear.
 */
function buildNumbers(report: CampaignReport): WinPanelNumber[] {
  return [
    { id: 'actionsUsed', label: WIN_PANEL_WORDS.labels.actionsUsed, value: report.budget.spent },
    { id: 'actionsLeft', label: WIN_PANEL_WORDS.labels.actionsLeft, value: report.budget.remaining },
    { id: 'findings', label: WIN_PANEL_WORDS.labels.findings, value: report.findings.length },
    { id: 'reports', label: WIN_PANEL_WORDS.labels.reports, value: report.reports.length },
  ]
}

/**
 * The win panel, from the hunt's report.
 *
 * **The report is the only input.** The panel is a *view* of it — the same
 * way the hunt's export is a view of it — so the screen and the report
 * cannot disagree about what the hunt found.
 *
 * **The hunt's own judgement of its own win** — `report.won` — is the one
 * answer, and this module never re-decides it: a panel that decided for
 * itself would be a second answer to *"did the hunt win?"*, and the two would
 * drift.
 */
export function buildWinPanel(report: CampaignReport): WinPanel {
  const raidOfRun = raidOfEachRun(report)
  const won = report.won

  return {
    won,
    heading: WIN_PANEL_WORDS.heading,
    headline: won ? WIN_PANEL_WORDS.won : WIN_PANEL_WORDS.notWon,
    shieldsHeading: WIN_PANEL_WORDS.shields,
    lootHeading: WIN_PANEL_WORDS.loot,
    numbersHeading: WIN_PANEL_WORDS.numbers,
    // **Only the shields that broke.** A shield that is still standing is in
    // the report's own list of what the hunt did not reach, and putting it in
    // the win panel would be showing a shield the hunt never broke.
    //
    // **And a shield that waits for a proof is not one of them** ✅ ✅ — it
    // has **not** fallen ✅ ✅ ⇒ ⇒ and a panel that showed it ✅ ✅ ⚠️ ✅ would
    // claim a shield the hunt never broke ✅ ✅ ⚠️ ✅ ⇒ ⇒ (PDS §5.4 ✅ ✅).
    shields: report.shields
      .filter((shield) => shield.status === 'broken')
      .map((shield) => buildShield(shield, report, raidOfRun)),
    // **Only the reports that were filed.** The report's list holds filed
    // reports and nothing else, so a report that was never filed cannot
    // appear here.
    loot: report.reports.map((row) => buildLoot(row)),
    numbers: buildNumbers(report),
    confidenceLabel: WIN_PANEL_WORDS.labels.confidence,
  }
}
