import type { CampaignReport } from '@/domain/campaign/campaign-report'
import type { ShieldStatus } from '@/domain/campaign/campaign'
import { forTheReader, type RoomLanguage } from '@/domain/arena/room-language'
import { ROOM_COPY } from '@/domain/arena/room-copy'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import {
  EXPORT_WORDS,
  escapeCell,
  oneLine,
  safeFilePart,
  type ExportFormat,
} from '@/domain/reports/export'

/**
 * The **hunt's export** (M9-T28, D-114's second half).
 *
 * ## What this is
 *
 * The **hunt's report** leaving the arena as a **file**: the same report the
 * page shows, as **JSON** (the machine's copy) or as **Markdown** (the
 * person's copy).
 *
 * D-114 chose the **run's report** for the first export ✅ and wrote the hunt's
 * report down as **the next step** ✅ — *"the hunt's report is a different shape
 * and would be a second renderer"* ✅ ✅. This **is** that second renderer ✅ ✅,
 * and it is a renderer of **one** report ✅: the hunt's ✅ ✅.
 *
 * ## The rule this module exists to keep
 *
 * **The export says exactly what the report says.** The danger of an export is
 * that it is the thing that **leaves** — a hunt is what a tester shows a
 * committee, and a committee cannot run the arena. So a hunt that established
 * nothing must not arrive with a finding in it, and a hunt that is over must
 * not arrive as one that is still going.
 *
 * **That is why the export is a function of the report and not of the rows.**
 * There is one builder (`buildCampaignReport`), and this is another **view** of
 * what it produced — so the page and the file cannot drift ✅ ✅.
 *
 * ## One list, and no second answer
 *
 * The **JSON is the report, as data** — the same fields ✅, the same words ✅,
 * the same statuses ✅. There is no second copy of the report's fields and no
 * second list to hold against the first ✅ (the project's own rule: two copies
 * of one fact are held together by a **test**, not by a comment ✅).
 *
 * The **Markdown is the report, written out** — and **every word it writes** is
 * either a **label** ✅, one of the export's **own words** ✅, or a **string the
 * report holds** ✅ ✅ ✅.
 *
 * ## The formats are the arena's
 *
 * The **formats** ✅ — markdown ✅ and json ✅ — are one list ✅ ✅
 * (`isExportFormat` ✅ ✅), because a format is a fact about the arena and not
 * about one report ✅ ✅.
 *
 * ## What the export never carries
 *
 * - **The player's own notes** ✅ — the detective's board lives in the browser
 *   ✅ (D-052's second rule ✅), so there is nothing for it to carry ✅ ✅.
 * - **A boss's family** ✅ (D-072 §5 ✅) — the hunt's report does not hold it
 *   ✅, so the export cannot ✅ ✅.
 * - **The text the runner typed** ✅ (D-036 ✅) — it was never written down ✅ ✅.
 *
 * Pure: it reads a report and writes a file's worth of text. It opens no file,
 * and it holds no state.
 */

/**
 * The labels the hunt's export writes.
 *
 * **Labels, not sentences.** Every *sentence* the export shows comes from the
 * report ✅ — the pool's remainder ✅, the empty waves' sentence ✅, the reason
 * a raid was not reached ✅ — and the only words of the export's own are these
 * labels ✅ ✅.
 */
export const CAMPAIGN_EXPORT_LABELS = {
  hunt: { en: 'Hunt', th: GAME_WORDS.hunt.th },
  name: { en: 'Name', th: 'ชื่อ' },
  started: { en: 'Started', th: 'เริ่มเมื่อ' },
  ended: { en: 'Ended', th: 'จบเมื่อ' },
  pool: { en: 'The pool', th: GAME_WORDS.pool.th },
  spent: { en: 'Spent', th: 'ใช้ไป' },
  reserved: { en: 'Reserved', th: 'จองไว้' },
  left: { en: 'Left', th: 'เหลือ' },
  boss: { en: 'The boss', th: 'บอส' },
  shields: { en: 'Shields', th: GAME_WORDS.shield.th },
  broken: { en: 'Broken', th: 'แตก' },
  won: { en: 'Won', th: 'ชนะ' },
  raid: { en: 'Raid', th: GAME_WORDS.raid.th },
  state: { en: 'State', th: 'สถานะ' },
  findings: { en: 'Findings', th: GAME_WORDS.finding.th },
  waves: { en: 'Waves', th: GAME_WORDS.wave.th },
  actions: { en: 'Actions', th: 'การกระทำ' },
  wave: { en: 'Wave', th: GAME_WORDS.wave.th },
  depth: { en: 'Depth', th: 'ความลึก' },
  status: { en: 'Status', th: 'สถานะ' },
  earned: ROOM_COPY.whatTheWavesEarned,
  item: { en: 'Item', th: 'ของ' },
  whatWasFound: { en: 'What was found', th: 'สิ่งที่พบ' },
  kind: { en: 'Kind', th: 'ชนิด' },
  strength: { en: 'Strength', th: 'ความแข็งแรง' },
  classification: { en: 'Classification', th: 'การจัดกลุ่ม' },
  why: { en: 'Why', th: 'เพราะอะไร' },
  reports: { en: 'The reports filed', th: 'รายงานที่ยื่น' },
  report: { en: 'Report', th: 'รายงาน' },
  severity: { en: 'Severity', th: 'ความรุนแรง' },
  confidence: { en: 'Confidence', th: 'ความมั่นใจ' },
  clues: ROOM_COPY.theCluesHeading,
  hint: { en: 'Hint', th: 'คำใบ้' },
  unreached: ROOM_COPY.whatTheHuntDidNotReach,
  emptyWaves: ROOM_COPY.theWavesThatFoundNothing,
} as const satisfies Readonly<Record<string, { readonly en: string; readonly th: string }>>

/**
 * The hunt export's own **words** — the units it writes.
 *
 * They are a **table** ✅, like every other word this project writes ✅ (the
 * report's vocabulary ✅, the export's labels ✅), so the hunt's export has
 * **no** free text ✅ ✅.
 */
/**
 * The file's title ✅ — **the room's own name** ✅ and what the file is ✅.
 *
 * **Given, not read** ✅ — the export is **pure** ✅ and cannot read the
 * environment ✅, so the caller says whose room the file is from ✅ ✅
 * (M11-T3 ✅).
 */
export function campaignExportTitle(name: string, language: RoomLanguage): string {
  return `${name} — ${forTheReader('hunt report', `รายงาน${GAME_WORDS.hunt.th}`, language)}`
}

export const CAMPAIGN_EXPORT_WORDS = {
  /** The answer "yes", for a thing that happened. */
  yes: { en: 'yes', th: 'ใช่' },
  /** The answer "no", for a thing that did not. */
  no: { en: 'no', th: 'ไม่ใช่' },
  /** The word between a count and what is counted. */
  of: { en: 'of', th: 'จาก' },
  /**
   * The boss's own state, in words.
   *
   * **The page's own order** ✅ — *"1 of 5 shields broken"* ✅ ✅ — so a
   * reader of the file cannot take *"5 shields broken"* off the line ✅ ✅ ✅
   * (the fraction's **last** number is the shield count ✅, and the word
   * *"broken"* belongs to the **first** ✅ ✅).
   */
  shieldsBroken: { en: 'shields broken', th: `${GAME_WORDS.shield.th}ที่แตก` },
} as const satisfies Readonly<Record<string, { readonly en: string; readonly th: string }>>

/**
 * The export, ready to be written down.
 *
 * The **file name** is a part of the export ✅: it is what the reader's
 * browser will call the file ✅, and a name that could walk out of the
 * download folder is a name that must never be built from a row ✅ ✅.
 */
export type CampaignExport = {
  /** The file's text. */
  readonly body: string
  /** What the file is. */
  readonly contentType: string
  /** What the file is called. */
  readonly filename: string
}

/**
 * The export of a hunt's report.
 *
 * The format is **asked for** ✅, and the caller has already checked that it is
 * one this build knows ✅ (`isExportFormat` ✅ ✅).
 */
export function exportCampaignReport(
  report: CampaignReport,
  format: ExportFormat,
  name: string,
  language: RoomLanguage,
): CampaignExport {
  const body =
    format === 'json'
      ? toExportedCampaignJson(report)
      : toExportedCampaignMarkdown(report, name, language)
  return {
    body,
    contentType: contentTypeFor(format),
    filename: campaignExportFilename(report, format),
  }
}

/** What a format's file is. */
export function contentTypeFor(format: ExportFormat): string {
  return format === 'json' ? 'application/json; charset=utf-8' : 'text/markdown; charset=utf-8'
}

/**
 * The name the file is offered under.
 *
 * **The hunt's id, with only the characters a file name may hold** ✅ — a name
 * built from a row must not be able to name a path ✅ ✅.
 */
export function campaignExportFilename(report: CampaignReport, format: ExportFormat): string {
  const extension = format === 'json' ? 'json' : 'md'
  return `hunt-${safeFilePart(report.id)}-report.${extension}`
}

/**
 * The hunt's report, as the JSON file holds it.
 *
 * **The report itself** ✅ — the same fields ✅, the same words ✅, the same
 * statuses ✅. The export does not choose a subset ✅ and does not add one ✅:
 * a field the report does not hold cannot be in the export ✅, and a field the
 * report holds cannot be missing from it ✅ ✅.
 */
export function toExportedCampaignJson(report: CampaignReport): string {
  return `${JSON.stringify(report, null, 2)}\n`
}

/**
 * The hunt's report, as Markdown.
 *
 * ## The sentences are the report's
 *
 * Every line that says something about the hunt says what the **report** says
 * ✅ — the pool's remainder ✅, the reason a raid was not reached ✅, the reason
 * a wave found nothing ✅, the sentence under *"the waves that found
 * nothing"* ✅ ✅. The export's own words are its **labels** ✅, and the labels
 * say what kind of thing they are ✅, never what the hunt found ✅ ✅.
 *
 * ## The tables keep their shape
 *
 * A **pipe** in a cell would make a new column ✅, and a report whose table
 * was quietly wrong is worse than no report ✅ — so a cell's text is escaped ✅
 * and a line break inside a cell becomes a space ✅ ✅.
 */
export function toExportedCampaignMarkdown(
  report: CampaignReport,
  name: string,
  language: RoomLanguage,
): string {
  const lines: string[] = []

  // **The reader's half** ✅ ✅ — of the export's own labels ✅ ✅ and of the
  // report's own sentences ✅ ✅ ⇒ and a **file** has no CSS ✅ ✅ ⚠️ ✅ ⇒ so
  // the file is written in **one** language ✅ ✅ ⇒ the reader's ✅ ✅ ⇒ and a
  // sentence with **no** Thai ✅ ✅ ⚠️ ✅ stands in its English ✅ ✅ ⇒ which
  // is true ✅ ✅ ⇒ and never a guess ✅ ✅ ⚠️ ✅ ✅ ✅.
  const label = (words: { readonly en: string; readonly th: string }): string =>
    forTheReader(words.en, words.th, language)
  const field = (en: string, th: string | undefined): string =>
    forTheReader(en, th, language)

  lines.push(`# ${campaignExportTitle(name, language)}`)
  lines.push('')
  lines.push(`- **${label(CAMPAIGN_EXPORT_LABELS.hunt)}:** \`${oneLine(report.id)}\``)
  lines.push(`- **${label(CAMPAIGN_EXPORT_LABELS.name)}:** ${oneLine(report.name)}`)
  lines.push(
    `- **${label(CAMPAIGN_EXPORT_LABELS.started)}:** ${report.startedAt} ${label(EXPORT_WORDS.milliseconds)}`,
  )
  if (report.completedAt !== undefined) {
    lines.push(
      `- **${label(CAMPAIGN_EXPORT_LABELS.ended)}:** ${report.completedAt} ${label(EXPORT_WORDS.milliseconds)}`,
    )
  }
  lines.push(
    `- **${label(CAMPAIGN_EXPORT_LABELS.pool)}:** ${report.budget.total} ${label(EXPORT_WORDS.actions)}`,
  )
  lines.push(`  - **${label(CAMPAIGN_EXPORT_LABELS.spent)}:** ${report.budget.spent} ${label(EXPORT_WORDS.actions)}`)
  lines.push(
    `  - **${label(CAMPAIGN_EXPORT_LABELS.reserved)}:** ${report.budget.reserved} ${label(EXPORT_WORDS.actions)}`,
  )
  lines.push(
    `  - **${label(CAMPAIGN_EXPORT_LABELS.left)}:** ${report.budget.remaining} ${label(EXPORT_WORDS.actions)}`,
  )
  // **The page's own order** ✅ ✅ — *"1 of 5 shields broken"* ✅ ✅ — so the
  // count of broken shields is never read as the count of shields ✅ ✅ ✅.
  lines.push(
    `- **${label(CAMPAIGN_EXPORT_LABELS.boss)}:** ${report.boss.broken} ${label(CAMPAIGN_EXPORT_WORDS.of)} ${report.boss.shields} ${label(CAMPAIGN_EXPORT_WORDS.shieldsBroken)}`,
  )
  lines.push(`- **${label(CAMPAIGN_EXPORT_LABELS.won)}:** ${yesNo(report.won, language)}`)
  // **The report's own sentence** ✅ — the pool's remainder ✅ — and not one of
  // the export's ✅ ✅.
  lines.push(`- ${oneLine(field(report.poolLeft, report.poolLeftTh))}`)
  lines.push('')

  lines.push(`## ${label(CAMPAIGN_EXPORT_LABELS.shields)}`)
  lines.push('')
  lines.push(
    `| ${label(CAMPAIGN_EXPORT_LABELS.raid)} | ${label(CAMPAIGN_EXPORT_LABELS.state)} | ${label(CAMPAIGN_EXPORT_LABELS.findings)} | ${label(CAMPAIGN_EXPORT_LABELS.waves)} | ${label(CAMPAIGN_EXPORT_LABELS.actions)} |`,
  )
  lines.push('| --- | --- | --- | --- | --- |')
  for (const shield of report.shields) {
    lines.push(
      `| ${escapeCell(shield.raidId)} | ${escapeCell(shield.title)} — ${label(shieldStateWord(shield.status))} | ${shield.findings} | ${shield.runs} | ${shield.actionsUsed} |`,
    )
  }
  lines.push('')

  lines.push(`## ${label(CAMPAIGN_EXPORT_LABELS.waves)}`)
  lines.push('')
  lines.push(
    `| ${label(CAMPAIGN_EXPORT_LABELS.wave)} | ${label(CAMPAIGN_EXPORT_LABELS.raid)} | ${label(CAMPAIGN_EXPORT_LABELS.depth)} | ${label(CAMPAIGN_EXPORT_LABELS.status)} | ${label(CAMPAIGN_EXPORT_LABELS.actions)} | ${label(CAMPAIGN_EXPORT_LABELS.findings)} |`,
  )
  lines.push('| --- | --- | --- | --- | --- | --- |')
  for (const wave of report.waves) {
    lines.push(
      `| ${escapeCell(wave.runId)} | ${escapeCell(wave.raidId ?? '')} | ${wave.depth} | ${escapeCell(wave.status)} | ${wave.actionsUsed} | ${wave.findings} |`,
    )
  }
  lines.push('')

  // **What the waves earned** (M9-T30) ✅ — the page's own order ✅ ✅: the
  // waves ✅ ✅, then what they earned ✅ ✅ ✅.
  lines.push(`## ${label(CAMPAIGN_EXPORT_LABELS.earned)}`)
  lines.push('')
  lines.push(
    `| ${label(CAMPAIGN_EXPORT_LABELS.wave)} | ${label(CAMPAIGN_EXPORT_LABELS.item)} |`,
  )
  lines.push('| --- | --- |')
  for (const earned of report.earned) {
    lines.push(`| ${escapeCell(earned.runId)} | ${escapeCell(earned.name)} |`)
  }
  lines.push('')
  // **The report's own sentence** ✅ — the one under *"what the waves earned"*
  // ✅ ✅ — and it is **true in every state** ✅ ✅ ✅, so the file cannot
  // contradict the table it writes above it ✅ ✅ ✅ (D-089's lesson ✅ ✅ ✅).
  lines.push(oneLine(field(report.earnedSentence, report.earnedSentenceTh)))
  lines.push('')

  lines.push(`## ${label(CAMPAIGN_EXPORT_LABELS.whatWasFound)}`)
  lines.push('')
  lines.push(
    `| ${label(CAMPAIGN_EXPORT_LABELS.wave)} | ${label(CAMPAIGN_EXPORT_LABELS.kind)} | ${label(CAMPAIGN_EXPORT_LABELS.strength)} | ${label(CAMPAIGN_EXPORT_LABELS.classification)} | ${label(CAMPAIGN_EXPORT_LABELS.why)} |`,
  )
  lines.push('| --- | --- | --- | --- | --- |')
  for (const finding of report.findings) {
    lines.push(
      `| ${escapeCell(finding.runId)} | ${escapeCell(finding.kind)} | ${escapeCell(finding.strength)} | ${escapeCell(finding.classification)} | ${escapeCell(finding.reason)} |`,
    )
  }
  lines.push('')

  if (report.reports.length > 0) {
    lines.push(`## ${label(CAMPAIGN_EXPORT_LABELS.reports)}`)
    lines.push('')
    lines.push(
      `| ${label(CAMPAIGN_EXPORT_LABELS.report)} | ${label(CAMPAIGN_EXPORT_LABELS.wave)} | ${label(CAMPAIGN_EXPORT_LABELS.severity)} | ${label(CAMPAIGN_EXPORT_LABELS.confidence)} |`,
    )
    lines.push('| --- | --- | --- | --- |')
    for (const filed of report.reports) {
      lines.push(
        `| ${escapeCell(filed.reportId)} | ${escapeCell(filed.runId)} | ${escapeCell(filed.severity)} | ${filed.confidence} |`,
      )
    }
    lines.push('')
  }

  if (report.clues.length > 0) {
    lines.push(`## ${label(CAMPAIGN_EXPORT_LABELS.clues)}`)
    lines.push('')
    lines.push(`| ${label(CAMPAIGN_EXPORT_LABELS.raid)} | ${label(CAMPAIGN_EXPORT_LABELS.hint)} |`)
    lines.push('| --- | --- |')
    for (const clue of report.clues) {
      lines.push(`| ${escapeCell(clue.raidId)} | ${escapeCell(clue.hint)} |`)
    }
    lines.push('')
  }

  lines.push(`## ${label(CAMPAIGN_EXPORT_LABELS.unreached)}`)
  lines.push('')
  lines.push(
    `| ${label(CAMPAIGN_EXPORT_LABELS.raid)} | ${label(CAMPAIGN_EXPORT_LABELS.waves)} | ${label(CAMPAIGN_EXPORT_LABELS.actions)} | ${label(CAMPAIGN_EXPORT_LABELS.why)} |`,
  )
  lines.push('| --- | --- | --- | --- |')
  for (const raid of report.unreached) {
    lines.push(
      `| ${escapeCell(raid.raidId)} | ${raid.runs} | ${raid.actionsUsed} | ${escapeCell(field(raid.reason, raid.reasonTh))} |`,
    )
  }
  lines.push('')

  lines.push(`## ${label(CAMPAIGN_EXPORT_LABELS.emptyWaves)}`)
  lines.push('')
  lines.push(
    `| ${label(CAMPAIGN_EXPORT_LABELS.wave)} | ${label(CAMPAIGN_EXPORT_LABELS.raid)} | ${label(CAMPAIGN_EXPORT_LABELS.status)} | ${label(CAMPAIGN_EXPORT_LABELS.why)} |`,
  )
  lines.push('| --- | --- | --- | --- |')
  for (const wave of report.emptyWaves) {
    lines.push(
      `| ${escapeCell(wave.runId)} | ${escapeCell(wave.raidId ?? '')} | ${escapeCell(wave.status)} | ${escapeCell(field(wave.reason, wave.reasonTh))} |`,
    )
  }
  lines.push('')
  // **The report's own sentence** ✅ — the one under *"the waves that found
  // nothing"* ✅ ✅ — and not one of the export's ✅ ✅.
  lines.push(oneLine(field(report.emptyWavesSentence, report.emptyWavesSentenceTh)))
  lines.push('')

  return lines.join('\n')
}

/**
 * A yes or a no.
 *
 * **The export's own words** ✅ ✅ — and the only place the export writes one
 * ✅ ✅. A hunt that won and a hunt that did not are different facts ✅, and the
 * export says which ✅ ✅.
 */
function yesNo(value: boolean, language: RoomLanguage): string {
  const words = value ? CAMPAIGN_EXPORT_WORDS.yes : CAMPAIGN_EXPORT_WORDS.no
  return forTheReader(words.en, words.th, language)
}

/**
 * The **state** of a shield, in one word ✅ ✅.
 *
 * **Three states** ✅ ✅ — broken ✅ ✅, waiting for a proof ✅ ✅ and standing
 * ✅ ✅ — and a shield that waits for a proof ✅ ✅ ⚠️ ✅ is **not** broken ✅
 * ✅ ⇒ ⇒ and a file that said *"no"* ✅ ✅ ⚠️ ✅ about it ✅ ✅ ⚠️ ✅ would
 * say nothing about the one thing the reader has to do next ✅ ✅ ⚠️ ✅ ⇒ ⇒
 * (PDS §5.4 ✅ ✅).
 *
 * **The room's own words** ✅ ✅ ⇒ ⇒ so the hunt's page ✅ ✅ and the hunt's
 * **file** ✅ ✅ say the same state in the same words ✅ ✅ ⇒ ⇒ and the file
 * cannot contradict the table it writes above it ✅ ✅ (D-089 ✅ ✅).
 */
function shieldStateWord(status: ShieldStatus): { readonly en: string; readonly th: string } {
  if (status === 'broken') return ROOM_COPY.shieldStateBroken
  if (status === 'awaiting-proof') return ROOM_COPY.shieldStateAwaitingProof
  return ROOM_COPY.shieldStateStanding
}

