import { scanText, type WatchedSecret } from '@/domain/evidence/secret-scan'
import type { EvidenceContent, EvidenceWithoutReason } from '@/domain/reports/report'
import type { StoredEvidence } from '@/domain/reports/records'
import {
  EVIDENCE_WITHOUT_NOTES,
  evidenceCredentialNote,
  evidenceCutNote,
} from '@/domain/reports/vocabulary'

/**
 * What the report may carry of an artefact.
 *
 * ## The gap this closes
 *
 * The report used to **name** the evidence — its id, its type, its path, its
 * description — and the reader **opened the files**. A reader of the report,
 * or of the exported JSON or Markdown, could not see *what* the evidence
 * showed. This module is the rule that lets the report carry the evidence's
 * own words.
 *
 * ## Four rules, and each one is a guard
 *
 * 1. **A picture is never carried.** Its bytes are a picture; a report is
 *    text. The artefact is named and pointed at, never embedded.
 * 2. **The words are cut to a limit, and the cut is announced.** The target's
 *    own words are the evidence (D-036), so they are kept rather than
 *    dropped — but a file can be a hundred kilobytes, and a report that
 *    showed half of one without saying so would let a reader argue from a
 *    fragment.
 * 3. **A credential is never carried.** Carrying the file's words into a
 *    report is a **new way out of the machine** — the report is exported, and
 *    an export is a file that leaves. So the words are looked for the same way
 *    the evidence on disk is (D-050), and a file that holds one is named and
 *    never quoted.
 * 4. **Nothing is carried without a scan.** The scan needs to know *what* to
 *    look for, and a report that was not told carries no words at all: a
 *    check that cannot fail is not a check (rule 9).
 *
 * ## And what the words may not hold
 *
 * **The text a plan typed never reaches the evidence** (D-036) — a `fill`
 * keeps a length and a digest, never the words — so nothing carried here can
 * be a password. That is a promise about the **log**, not about this module:
 * what is carried is a copy of the file, and the file already holds no typed
 * text.
 *
 * Pure: it decides about strings, and it opens no file.
 */

/**
 * The most characters of one artefact the report carries.
 *
 * The house's own number for the target's own words is `MAX_LOGGED_TEXT`
 * (2,000) — but that limit is for **one text**, and a file holds many: an
 * action log is a line per action and a console log is a line per message.
 * So the limit for a whole file is larger, and it is announced either way.
 */
export const MAX_CARRIED_EVIDENCE = 4_000

/**
 * The kinds of artefact whose words the report may carry.
 *
 * **A screenshot is not one of them.** Its bytes are a picture, and a report
 * is text.
 */
export const CARRIABLE_EVIDENCE_KINDS = [
  'action-log',
  'console-log',
  'plan',
  'verification',
] as const

/** The kinds of artefact whose words the report may carry. */
export type CarriableEvidenceKind = (typeof CARRIABLE_EVIDENCE_KINDS)[number]

/**
 * Is this an artefact whose words the report may carry?
 *
 * A kind this build does not know is **not** carriable: the list is closed,
 * and an unknown kind is a kind nobody can say is text. A kind the arena does
 * not know is shown by its id elsewhere (the same rule the records follow).
 */
export function isCarriableEvidenceKind(kind: string): kind is CarriableEvidenceKind {
  return (CARRIABLE_EVIDENCE_KINDS as readonly string[]).includes(kind)
}

/**
 * One artefact, as the report is given it.
 *
 * The row plus the file's words — the words are **not** stored: the
 * artefacts live in the evidence store on disk, and the database holds only
 * the index. So they are read back when the report is built, and they are
 * here because the report may carry them.
 */
export type ReportEvidenceInput = StoredEvidence & {
  /**
   * The artefact's text, read back from the store.
   *
   * Absent when the file is not there — the store prunes the oldest run
   * first, so an artefact may be gone by the time the report is read.
   */
  text?: string
}

/**
 * What the report may carry of one artefact.
 *
 * The decision is made in a **fixed order**, because the order is what a
 * reader's question depends on: is this a picture (there are no words to
 * carry), is the file gone, was there a scan to do, and does the file hold a
 * credential.
 */
export function carryEvidence(input: {
  /** The artefact's kind — the row's `type`. */
  kind: string
  /** The artefact's text, when the file was there. */
  text?: string
  /**
   * The credentials the words must not hold.
   *
   * **Absent means nothing may be carried.** A report that was not told what
   * to look for carries no words at all — a check that cannot fail is not a
   * check (rule 9).
   */
  secrets?: readonly WatchedSecret[]
}): EvidenceContent {
  // **A picture is never carried.** Its bytes are a picture, and a report is
  // text: the artefact is named and pointed at, never embedded.
  if (!isCarriableEvidenceKind(input.kind)) {
    return without('a picture')
  }

  // **The file is not there.** The store prunes the oldest run's evidence
  // first, so a report may name an artefact the store has already let go.
  if (input.text === undefined) {
    return without('not in the store')
  }

  // **No scan, no words.** The scan has to know what to look for, and a
  // report that was not told carries nothing.
  if (input.secrets === undefined) {
    return without('not scanned')
  }

  // **The scan.** The arena's own credentials must not leave the machine, and
  // the report is a new way out — so the words are looked for the same way
  // the file on disk is (D-050). A file that holds one is named, never quoted.
  const findings = scanText(input.text, input.secrets, 'the report')
  const first = findings[0]
  if (first !== undefined) {
    return {
      kind: 'no words',
      reason: 'a credential',
      note: evidenceCredentialNote(first.secret),
    }
  }

  // **The cut.** The words are kept — they are the evidence — and cut to the
  // limit, with the cut announced.
  const limit = MAX_CARRIED_EVIDENCE
  const truncated = input.text.length > limit
  return {
    kind: 'words',
    text: input.text.slice(0, limit),
    length: input.text.length,
    truncated,
    ...(truncated ? { note: evidenceCutNote(input.text.length, limit) } : {}),
  }
}

/** The words are not carried, and this says why. */
function without(reason: EvidenceWithoutReason): EvidenceContent {
  return { kind: 'no words', reason, note: EVIDENCE_WITHOUT_NOTES[reason] }
}
