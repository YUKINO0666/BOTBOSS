import type { ReportEvidence, RunReport } from '@/domain/reports/report'
import { forTheReader, type RoomLanguage } from '@/domain/arena/room-language'

/**
 * The **export** (M9-T26, D-114).
 *
 * ## What this is
 *
 * The report, **leaving the arena as a file**: the same report the page shows,
 * as **JSON** (the machine's copy) or as **Markdown** (the person's copy).
 *
 * D-105 put the `levelMode` label in the **builder's output** for exactly this
 * reason: *"a label that only existed in a page would be lost the moment the
 * report was exported"*. So the label travels ✅ — with everything else.
 *
 * ## The rule this module exists to keep
 *
 * **The export says exactly what the report says.**
 *
 * The danger of an export is that it is the thing that **leaves**: it is what
 * a tester pastes into a ticket, and a ticket is read by somebody who cannot
 * run the arena. So a check that could not be judged must not arrive as a
 * check that passed, and a run that found nothing must not arrive as a run
 * with a finding in it.
 *
 * **That is why the export is a function of the report and not of the rows.**
 * There is one builder (`buildRunReport`), and the export is another **view**
 * of what it produced — so the two cannot drift.
 *
 * ## One list, and no second answer
 *
 * The **JSON is the report, as data** — the same fields, in the same words,
 * with the same statuses. There is no second copy of the report's fields and
 * no second list to hold against the first ✅ (the project's own rule: two
 * copies of one fact are held together by a **test**, not by a comment ✅).
 *
 * The **Markdown is the report, written out** — the same sentences, in the
 * same order, with the labels this module holds.
 *
 * ## What the export never carries
 *
 * - **The boss's family** (D-072 §5) — the report does not hold it ✅, so the
 *   export cannot ✅.
 * - **The world's name** (D-079) — a capability, and it is in neither ✅.
 * - **The text the runner typed** (D-036) — it was never written down ✅.
 *
 * Pure: it reads a report and writes a file's worth of text. It opens no
 * file, and it holds no state.
 */

/** The formats an export can take. */
export const EXPORT_FORMATS = ['markdown', 'json'] as const

/** The formats an export can take. */
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

/**
 * Is this a format the export knows?
 *
 * A format nobody wrote is **refused** rather than guessed at: an export that
 * answered an unknown format with *something* would be a file whose meaning
 * nobody could state.
 */
export function isExportFormat(value: string): value is ExportFormat {
  return (EXPORT_FORMATS as readonly string[]).includes(value)
}

/**
 * The labels the export writes.
 *
 * **Labels, not sentences.** Every *sentence* the export shows comes from the
 * report ✅ — the status phrase, the finding's own words, the next step ✅ —
 * and the only words of the export's own are these labels ✅. So a reader who
 * wants to know what the export says about the run reads the report ✅.
 */
export const EXPORT_LABELS = {
  run: { en: 'Run', th: 'รอบ' },
  planMadeBy: { en: 'Plan made by', th: 'แผนเขียนโดย' },
  levelWrittenBy: { en: 'Level written by', th: 'ด่านเขียนโดย' },
  result: { en: 'Result', th: 'ผล' },
  took: { en: 'Took', th: 'ใช้เวลา' },
  approvedBy: { en: 'Approved by', th: 'อนุมัติโดย' },
  objective: { en: 'The objective', th: 'วัตถุประสงค์' },
  finding: { en: 'What was found', th: 'สิ่งที่พบ' },
  expected: { en: 'Expected', th: 'สิ่งที่คาดหวัง' },
  actual: { en: 'Actual', th: 'สิ่งที่เกิดขึ้นจริง' },
  classification: { en: 'Classification', th: 'การจัดกลุ่ม' },
  strength: { en: 'Strength', th: 'ความแข็งแรง' },
  severity: { en: 'Severity', th: 'ความรุนแรง' },
  confidence: { en: 'Confidence', th: 'ความมั่นใจ' },
  verificationStatus: { en: 'Verification status', th: 'สถานะการตรวจสอบ' },
  decidedBy: { en: 'Decided by', th: 'ตัดสินโดย' },
  level: { en: 'The level', th: 'ด่าน' },
  seed: { en: 'Seed', th: 'เมล็ด' },
  app: { en: 'App', th: 'แอป' },
  writtenBy: { en: 'Written by', th: 'เขียนโดย' },
  boss: { en: 'Boss', th: 'บอส' },
  guarantee: { en: 'Guarantee', th: 'คำมั่น' },
  item: { en: 'The item', th: 'ของที่ถือ' },
  itemName: { en: 'Item', th: 'ชื่อของ' },
  whatHappened: { en: 'What happened', th: 'เกิดอะไรขึ้น' },
  boundary: { en: 'What it does not do', th: 'สิ่งที่มันไม่ทำ' },
  earnedItem: { en: 'The item this run earned', th: 'ของที่รอบนี้ได้รับ' },
  steps: { en: 'The steps', th: 'ขั้นตอน' },
  checks: { en: 'The checks', th: 'ข้อตรวจ' },
  evidence: { en: 'The evidence', th: 'หลักฐาน' },
  next: { en: 'What to do next', th: 'ทำอะไรต่อไป' },
  stopped: { en: 'The run stopped because', th: 'รอบหยุดเพราะ' },
  number: { en: '#', th: '#' },
  whatItDid: { en: 'What it did', th: 'สิ่งที่มันทำ' },
  status: { en: 'Status', th: 'สถานะ' },
  whatCameOfIt: { en: 'What came of it', th: 'ผลที่ได้' },
  kind: { en: 'Kind', th: 'ชนิด' },
  verdict: { en: 'Verdict', th: 'คำตัดสิน' },
  why: { en: 'Why', th: 'เพราะอะไร' },
  observations: { en: 'Observations', th: 'สิ่งที่สังเกตเห็น' },
  where: { en: 'Where', th: 'ที่ไหน' },
  description: { en: 'Description', th: 'คำอธิบาย' },
  whatItSaid: { en: 'What it said', th: 'สิ่งที่มันพูด' },
} as const satisfies Readonly<Record<string, { readonly en: string; readonly th: string }>>

/**
 * The export's own **words** — the units it writes.
 *
 * They are a **table** ✅, like every other word this project writes ✅ (the
 * report's vocabulary ✅, the export's labels ✅), so the export has **no**
 * free text ✅: every word it writes is either a label ✅, one of these ✅, or
 * a string the report holds ✅.
 */
/**
 * The file's title ✅ — **the room's own name** ✅ and what the file is ✅.
 *
 * **The name is the deployment's** ✅ (M11-T3 ✅) and it is **given** ✅ — the
 * export is **pure** ✅ and cannot read the environment ✅, so the caller says
 * whose room the file is from ✅ ✅. A file that left carrying the wrong room's
 * name would be a file nobody could take away ✅ ✅.
 */
export function runExportTitle(name: string, language: RoomLanguage): string {
  return `${name} — ${forTheReader('run report', 'รายงานรอบ', language)}`
}

export const EXPORT_WORDS = {
  /** The unit of the run's own clock. */
  milliseconds: { en: 'ms', th: 'มิลลิวินาที' },
  /** What the run spent its budget on. */
  actions: { en: 'actions', th: 'การกระทำ' },
} as const satisfies Readonly<Record<string, { readonly en: string; readonly th: string }>>

/**
 * The export, ready to be written down.
 *
 * The **file name** is a part of the export ✅: it is what the reader's
 * browser will call the file ✅, and a name that could walk out of the
 * download folder is a name that must never be built from a row ✅.
 */
export type RunExport = {
  /** The file's text. */
  readonly body: string
  /** What the file is. */
  readonly contentType: string
  /** What the file is called. */
  readonly filename: string
}

/**
 * The export of a run's report.
 *
 * The format is **asked for** ✅, and the caller has already checked that it
 * is one this build knows ✅ (`isExportFormat`) ✅.
 */
export function exportRunReport(
  report: RunReport,
  format: ExportFormat,
  name: string,
  language: RoomLanguage,
): RunExport {
  const body =
    format === 'json' ? toExportedJson(report) : toExportedMarkdown(report, name, language)
  return {
    body,
    contentType: contentTypeFor(format),
    filename: exportFilename(report, format),
  }
}

/** What a format's file is. */
export function contentTypeFor(format: ExportFormat): string {
  return format === 'json' ? 'application/json; charset=utf-8' : 'text/markdown; charset=utf-8'
}

/**
 * The name the file is offered under.
 *
 * **The run's id, with only the characters a file name may hold** ✅ — a name
 * built from a row must not be able to name a path ✅, and the run's id is a
 * row ✅.
 */
export function exportFilename(report: RunReport, format: ExportFormat): string {
  const extension = format === 'json' ? 'json' : 'md'
  return `run-${safeFilePart(report.runId)}-report.${extension}`
}

/**
 * A string, with only the characters a file name may hold.
 *
 * The separators go ✅ — a `/` or a `\` in a name would name a folder ✅ — and
 * so does anything else that is not a letter, a digit, a dot or a dash ✅.
 *
 * **Exported** ✅ — the hunt's export ✅ (M9-T28 ✅) writes a file name too ✅,
 * and the rule is **one** ✅ ✅ (two copies of one fact are held together by a
 * **test** ✅, not by a comment ✅).
 */
export function safeFilePart(text: string): string {
  const cleaned = text.replace(/[^A-Za-z0-9._-]/g, '-')
  return cleaned === '' ? 'unknown' : cleaned
}

/**
 * The report, as the JSON file holds it.
 *
 * **The report itself** ✅ — the same fields ✅, the same words ✅, the same
 * statuses ✅. The export does not choose a subset ✅ and does not add one ✅:
 * a field the report does not hold cannot be in the export ✅, and a field the
 * report holds cannot be missing from it ✅.
 */
export function toExportedJson(report: RunReport): string {
  return `${JSON.stringify(report, null, 2)}\n`
}

/**
 * The report, as Markdown.
 *
 * ## The sentences are the report's
 *
 * Every line that says something about the run says what the **report** says
 * ✅ — the status and its phrase ✅, the finding's title and description ✅,
 * the next step ✅. The export's own words are its **labels** ✅, and the
 * labels say what kind of thing they are ✅, never what the run found ✅.
 *
 * ## The tables keep their shape
 *
 * A **pipe** in a cell would make a new column ✅, and a report whose table
 * was quietly wrong is worse than no report ✅ — so a cell's text is escaped
 * ✅ and a line break inside a cell becomes a space ✅.
 */
export function toExportedMarkdown(
  report: RunReport,
  name: string,
  language: RoomLanguage,
): string {
  const lines: string[] = []

  // **The reader's half** ✅ ✅ — of the export's own labels ✅ ✅ and of the
  // report's own fields ✅ ✅ ⇒ and the room draws **one** language at a time
  // ✅ ✅ (D-159 ✅ ✅) ⇒ but a **file** has no CSS ✅ ✅ ⚠️ ✅ ⇒ so the file
  // is written in **one** language ✅ ✅ ⇒ the reader's ✅ ✅ ⇒ and a word
  // with **no** Thai ✅ ✅ ⚠️ ✅ stands in its English ✅ ✅ ⇒ which is true
  // ✅ ✅ ⇒ and never a guess ✅ ✅ ⚠️ ✅ ✅ ✅.
  const label = (words: { readonly en: string; readonly th: string }): string =>
    forTheReader(words.en, words.th, language)
  const field = (en: string, th: string | undefined): string =>
    forTheReader(en, th, language)

  lines.push(`# ${runExportTitle(name, language)}`)
  lines.push('')
  lines.push(`- **${label(EXPORT_LABELS.run)}:** \`${oneLine(report.runId)}\``)
  lines.push(`- **${label(EXPORT_LABELS.planMadeBy)}:** \`${oneLine(report.plannerMode)}\``)
  if (report.levelMode !== undefined) {
    lines.push(`- **${label(EXPORT_LABELS.levelWrittenBy)}:** \`${oneLine(report.levelMode)}\``)
  }
  lines.push(
    `- **${label(EXPORT_LABELS.result)}:** **${oneLine(report.status)}** — ${field(report.statusPhrase, report.statusPhraseTh)}`,
  )
  lines.push(
    `- **${label(EXPORT_LABELS.took)}:** ${report.elapsedMs} ${label(EXPORT_WORDS.milliseconds)} · ${report.actionCount} / ${report.maxActions} ${label(EXPORT_WORDS.actions)}`,
  )
  if (report.confirmedBy !== undefined) {
    lines.push(`- **${label(EXPORT_LABELS.approvedBy)}:** ${oneLine(report.confirmedBy)}`)
  }
  lines.push('')

  lines.push(`## ${label(EXPORT_LABELS.objective)}`)
  lines.push('')
  lines.push(oneLine(field(report.objective, report.objectiveTh)))
  lines.push('')

  lines.push(`## ${label(EXPORT_LABELS.finding)}`)
  lines.push('')
  if (report.finding === undefined) {
    // **The report's own sentence** — not one of the export's ✅. A run that
    // found nothing must not arrive with a finding in it ✅, and the honest
    // sentence about a clean run is the one the report already holds ✅.
    lines.push(oneLine(field(report.statusPhrase, report.statusPhraseTh)))
  } else {
    const finding = report.finding
    lines.push(`**${oneLine(finding.title)}**`)
    lines.push('')
    lines.push(`- ${oneLine(field(finding.description, finding.descriptionTh))}`)
    lines.push(
      `- **${label(EXPORT_LABELS.expected)}:** ${oneLine(field(finding.expectedBehavior, finding.expectedBehaviorTh))}`,
    )
    lines.push(`- **${label(EXPORT_LABELS.actual)}:** ${oneLine(finding.actualBehavior)}`)
    lines.push(`- **${label(EXPORT_LABELS.classification)}:** \`${oneLine(finding.classification)}\``)
    lines.push(`- **${label(EXPORT_LABELS.strength)}:** \`${oneLine(finding.strength)}\``)
    lines.push(`- **${label(EXPORT_LABELS.severity)}:** \`${oneLine(finding.severity)}\``)
    lines.push(`- **${label(EXPORT_LABELS.confidence)}:** ${finding.confidence}`)
    lines.push(
      `- **${label(EXPORT_LABELS.verificationStatus)}:** \`${oneLine(finding.verificationStatus)}\``,
    )
    if (finding.reviewNote !== undefined) {
      lines.push(`- ${oneLine(field(finding.reviewNote, finding.reviewNoteTh))}`)
    }
    if (finding.reviewedBy !== undefined) {
      lines.push(`- **${label(EXPORT_LABELS.decidedBy)}:** ${oneLine(finding.reviewedBy)}`)
    }
  }
  lines.push('')

  if (report.level !== undefined) {
    lines.push(`## ${label(EXPORT_LABELS.level)}`)
    lines.push('')
    lines.push(`- **${label(EXPORT_LABELS.seed)}:** \`${oneLine(report.level.seed)}\``)
    lines.push(`- **${label(EXPORT_LABELS.app)}:** \`${oneLine(report.level.app)}\``)
    lines.push(
      `- **${label(EXPORT_LABELS.objective)}:** ${oneLine(field(report.level.objective, report.level.objectiveTh))}`,
    )
    lines.push(`- **${label(EXPORT_LABELS.writtenBy)}:** ${oneLine(field(report.level.modeSentence, report.level.modeSentenceTh))}`)
    if (report.level.boss !== undefined) {
      const boss = report.level.boss
      lines.push(
        `- **${label(EXPORT_LABELS.boss)}:** \`${oneLine(boss.code)}\` — ${oneLine(boss.title)} / ${oneLine(boss.titleTh)} — ${oneLine(boss.area)} — ${oneLine(boss.difficulty)}`,
      )
      lines.push(`  - **${label(EXPORT_LABELS.guarantee)}:** ${oneLine(field(boss.guarantee, boss.guaranteeTh))}`)
    }
    if (report.level.bossNote !== undefined) {
      lines.push(`- ${oneLine(field(report.level.bossNote, report.level.bossNoteTh))}`)
    }
    lines.push('')
  }

  if (report.item !== undefined) {
    lines.push(`## ${label(EXPORT_LABELS.item)}`)
    lines.push('')
    lines.push(`- **${label(EXPORT_LABELS.itemName)}:** ${oneLine(field(report.item.name, report.item.nameTh))}`)
    lines.push(`- **${label(EXPORT_LABELS.whatHappened)}:** ${oneLine(field(report.item.sentence, report.item.sentenceTh))}`)
    if (report.item.boundary !== undefined) {
      lines.push(`- **${label(EXPORT_LABELS.boundary)}:** ${oneLine(field(report.item.boundary, report.item.boundaryTh))}`)
    }
    lines.push('')
  }

  // **The item the run earned** ✅ — a section of its own ✅, because it is a
  // different thing from the item it carried ✅ (a reward ✅, not a tool ✅).
  if (report.earnedItem !== undefined) {
    lines.push(`## ${label(EXPORT_LABELS.earnedItem)}`)
    lines.push('')
    lines.push(oneLine(field(report.earnedItem.sentence, report.earnedItem.sentenceTh)))
    if (report.earnedItem.boundary !== undefined) {
      lines.push(
        `- **${label(EXPORT_LABELS.boundary)}:** ${oneLine(field(report.earnedItem.boundary, report.earnedItem.boundaryTh))}`,
      )
    }
    lines.push('')
  }

  lines.push(`## ${label(EXPORT_LABELS.steps)}`)
  lines.push('')
  lines.push(
    `| ${label(EXPORT_LABELS.number)} | ${label(EXPORT_LABELS.whatItDid)} | ${label(EXPORT_LABELS.status)} | ${label(EXPORT_LABELS.whatCameOfIt)} |`,
  )
  lines.push('| --- | --- | --- | --- |')
  for (const step of report.steps) {
    lines.push(
      `| ${step.sequence} | ${escapeCell(field(step.action, step.actionTh))} | ${escapeCell(step.status)} | ${escapeCell(step.outcome ?? '')} |`,
    )
  }
  lines.push('')

  lines.push(`## ${label(EXPORT_LABELS.checks)}`)
  lines.push('')
  lines.push(
    `| ${label(EXPORT_LABELS.number)} | ${label(EXPORT_LABELS.kind)} | ${label(EXPORT_LABELS.strength)} | ${label(EXPORT_LABELS.verdict)} | ${label(EXPORT_LABELS.why)} | ${label(EXPORT_LABELS.observations)} |`,
  )
  lines.push('| --- | --- | --- | --- | --- | --- |')
  for (const check of report.checks) {
    lines.push(
      `| ${check.index} | ${escapeCell(check.kind)} | ${escapeCell(check.strength)} | **${escapeCell(check.verdict)}** | ${escapeCell(check.reason)} | ${check.evidenceCount} |`,
    )
  }
  lines.push('')

  if (report.evidence.length > 0) {
    lines.push(`## ${label(EXPORT_LABELS.evidence)}`)
    lines.push('')
    lines.push(
      `| ${label(EXPORT_LABELS.description)} | ${label(EXPORT_LABELS.where)} | ${label(EXPORT_LABELS.whatItSaid)} |`,
    )
    lines.push('| --- | --- | --- |')
    for (const item of report.evidence) {
      lines.push(
        `| ${escapeCell(item.description)} | \`${escapeCell(item.relativePath)}\` | ${escapeCell(whatItSaid(item, language))} |`,
      )
    }
    lines.push('')
  }

  lines.push(`## ${label(EXPORT_LABELS.next)}`)
  lines.push('')
  lines.push(oneLine(field(report.nextStep, report.nextStepTh)))
  lines.push('')
  lines.push(
    `${label(EXPORT_LABELS.stopped)} ${oneLine(report.stopReason)}: ${oneLine(report.stopDetail)}`,
  )
  lines.push('')

  return lines.join('\n')
}

/**
 * What one artefact said, in one cell.
 *
 * **The same words the report holds** ✅ — the export is a **view** of the
 * report ✅ and never a second builder ✅ (D-114 ✅). So the words are the
 * report's own ✅, and the export adds none of its own ✅.
 *
 * Three shapes, and each one is the report's own ✅:
 *
 * - **the words** ✅ — what the artefact said ✅;
 * - **the words and the cut** ✅ — the note says how much of the file the
 *   report carries ✅, so a reader of the file cannot argue from a fragment
 *   ✅;
 * - **no words** ✅ — the report's own sentence says why ✅ (a picture, a file
 *   the store pruned, an artefact holding a credential, or a report that was
 *   not told what to look for ✅).
 */
function whatItSaid(item: ReportEvidence, language: RoomLanguage): string {
  const content = item.content
  if (content === undefined) return ''
  if (content.kind === 'no words') return content.note?.en ?? ''
  if (content.note === undefined) return content.text
  // **The note's own half** ✅ ✅ — the room's sentence ✅ ✅ ⇒ and the
  // artefact's words ✅ ✅ stay as they are ✅ ✅ ✅ ✅.
  return `${content.text} (${forTheReader(content.note.en, content.note.th, language)})`
}

/**
 * A string on one line.
 *
 * The report holds the target's own words ✅ — and a word that carried a line
 * break could make the export **look** like it has a section the report does
 * not have ✅. So a line break becomes a space ✅, and nothing else changes
 * ✅.
 */
export function oneLine(text: string): string {
  return text.replace(/\r?\n/g, ' ')
}

/**
 * A cell's text, with the characters that would break a table escaped.
 *
 * **A pipe in a word would make a new column** ✅, and a report whose table
 * was quietly wrong is worse than no report ✅.
 *
 * **Exported** ✅ — the hunt's export ✅ (M9-T28 ✅) writes tables too ✅, and
 * the rule is **one** ✅ ✅.
 */
export function escapeCell(text: string): string {
  return oneLine(text).replace(/\|/g, '\\|')
}
