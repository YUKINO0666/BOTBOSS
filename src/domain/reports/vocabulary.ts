import type { EvidenceWithoutReason, ReportStatus } from '@/domain/reports/report'

/**
 * The fixed sentences the report speaks in.
 *
 * Every sentence a report shows that is **not** the target's own words comes
 * from here. The rule is the PM's (D-041, D-045, D-049) and the spec's: a
 * report may not invent facts, and the way to guarantee that is to have no
 * place to put an invented fact. A writer — a model, a person, a template
 * that takes free text — would be a place an invented fact could go.
 *
 * So the sentences are looked up by a word, and the word is a word the
 * records hold: a status, a strength. The sentences themselves are the
 * project's own vocabulary, and they are the same ones the run's summary and
 * the verifier already use.
 */

/** What a **rule** failure means, in words. */
export const RULE_EXPLANATION =
  'This is a rule: a relation between the target’s own facts, so a failure means the target contradicts itself, and the evidence is the target’s own.'

/** What a **value** failure means, in words. */
export const VALUE_EXPLANATION =
  'This is a value: what was read against something the test wrote down, so the target may be wrong or the test may be, and a person has to say which.'

/** The outcome of a run, in words. */
export const REPORT_STATUS_PHRASES: Readonly<Record<ReportStatus, string>> = {
  confirmed_failure: 'the run found a confirmed failure: the target contradicts itself',
  suspected_defect:
    'the run found a suspected defect: the target disagrees with something the test wrote down',
  passed: 'every check the plan declared passed',
  inconclusive: 'one of the checks could not be judged, so the mission was not checked',
  blocked: 'the run was blocked before it touched the target',
  infrastructure_failure: 'the run’s own machinery failed, so the target was never judged',
  cancelled: 'the run was cancelled',
}

/** What the reader should do next. */
export const NEXT_STEPS: Readonly<Record<ReportStatus, string>> = {
  confirmed_failure:
    'The target contradicts itself and the evidence is in this run’s evidence. The report is ready to file.',
  suspected_defect:
    'The target disagrees with something the test wrote down, and the test may be the thing that is wrong. A person has to look at it before it is filed.',
  passed:
    'Nothing was found: every check the plan declared passed. The report is on the record because the run happened, not because there is a bug.',
  inconclusive:
    'Nobody could judge one of the checks, so the mission was not checked. Read the steps to see where the run stopped, and run it again.',
  blocked:
    'The plan was refused before it touched the target, so nothing was tested. The reason is in the steps above.',
  infrastructure_failure:
    'The run’s own machinery failed, so the target was never judged. Nothing on this page says anything about the target.',
  cancelled: 'The run was cancelled, so nothing was judged.',
}

/** What the severity number means, and what it does not. */
export const SEVERITY_NOTE =
  'Severity is an estimate of the finding’s standing, not of the damage: a run’s records do not know what a defect costs.'

/** What the confidence number means, for a rule. */
export const RULE_CONFIDENCE_NOTE =
  'The confidence is complete: the evidence is the target’s own, and nothing outside the target can make it false.'

/** What the confidence number means, for a value. */
export const VALUE_CONFIDENCE_NOTE =
  'The confidence sits under the bar for a confirmed bug: the target differs from what the test wrote down, and the test may be the thing that is wrong.'

/** What the objective of a run that never named a mission is. */
export const NO_OBJECTIVE =
  'the plan was refused before it named a mission, so there is no objective to report'

/**
 * What a finding means when nothing was established.
 *
 * A check that did not pass, with nothing behind it to judge it by, is
 * **inconclusive** — not a failure. The rule and the value explanations are
 * both wrong here: neither says the target contradicts itself nor that it
 * disagrees with the test, because neither is known.
 */
export const INCONCLUSIVE_EXPLANATION =
  'This check did not pass, but there was nothing behind it to judge it by, so nothing has been established about the target: it is inconclusive, and no bug is reported.'

/** What a confidence of zero means. */
export const INCONCLUSIVE_CONFIDENCE_NOTE =
  'The confidence is zero: there was nothing behind the check, so nobody could judge it and the report does not claim that the target is wrong.'

/**
 * What a person's decision means, in words.
 *
 * The review (M4-T4) is the one thing in a report that did **not** come out
 * of a run: a person looked at the evidence and said something about it. So
 * the sentence is looked up by the decision — the same rule as every other
 * sentence here — and it never carries a name the rows do not hold.
 */
export const REVIEW_PHRASES: Readonly<Record<'verified' | 'rejected', string>> = {
  verified:
    'A person looked at the evidence and confirmed this finding: it was proved again from a clean shop, and the person who approved that proof concluded it.',
  rejected:
    'A person looked at the evidence and said this is not a bug, so the report does not stand as one.',
}

/**
 * Who wrote a level, in words (M9-T12).
 *
 * The same rule as every other sentence here: looked up by a word the row
 * holds — the level's **author** — and never assembled by hand. Rule 8 is the
 * reason the word is looked up rather than computed: a label that can lie is
 * worse than no label, so a row whose author this build does not know gets
 * its own sentence and not one of the two known ones.
 */
export const LEVEL_MODE_PHRASES: Readonly<Record<string, string>> = {
  procedural: 'the level was written by the arena’s own generator, from the seed below',
  llm: 'the level was written by a model, from the seed below',
}

/**
 * What is said when the level's author is not one this build knows.
 *
 * The **label** is still shown (the row holds it), but the words do not claim
 * that a model or the generator wrote it: nobody knows who did.
 */
export const UNKNOWN_LEVEL_MODE =
  'the level was written by a source this build does not know, so the arena does not say who wrote it'

/**
 * What is said when the level's brief cannot be read.
 *
 * The boss is not shown, and the report says so rather than leaving a hole in
 * the page — the same rule the unknown check kind follows.
 */
export const UNREADABLE_BOSS_NOTE =
  'the level’s brief is not one this build can read, so the boss it hides is not named here'

/** The next step for a run, from its outcome. */
export function nextStepFor(status: ReportStatus): string {
  return NEXT_STEPS[status]
}

/**
 * What is said about an artefact the report carries no words of.
 *
 * The same rule as every other sentence here: **looked up by a word** — the
 * reason the report did not carry the words — and never assembled by hand.
 * The four reasons are the four the report can have, and each of them says
 * something a reader needs to know: a picture has no words, a pruned file is
 * gone, an artefact holding a credential is named and never quoted, and a
 * report that was not told what to look for carries nothing at all.
 */
export const EVIDENCE_WITHOUT_NOTES: Readonly<Record<EvidenceWithoutReason, string>> = {
  'a picture':
    'This artefact is a picture: the report names it and points at it, and its bytes are never carried into a report.',
  'not in the store':
    'This file is not in the evidence store any more — the store prunes the oldest run first — so the report carries nothing of it.',
  'a credential':
    'This artefact holds a credential the arena knows about, so the report names it and never quotes it.',
  'not scanned':
    'The report was not told which credentials to look for, so it carries the words of no file.',
}

/**
 * What is said about an artefact that holds a credential.
 *
 * The **label** the scan found it under — *"the model provider's API key"* —
 * and never the credential itself: a note that quoted the leak would be a
 * second copy of it (D-050).
 */
export function evidenceCredentialNote(label: string): string {
  return `This artefact holds ${label}, so the report names it and never quotes it.`
}

/**
 * What is said when the carried words were cut.
 *
 * The **numbers** are the record's own — how many characters the file was and
 * how many the report carries — and the words around them are looked up here.
 * A report that showed half a file without saying so would let a reader argue
 * from a fragment.
 */
export function evidenceCutNote(length: number, limit: number): string {
  return `These are the first ${limit} characters of ${length}; the file in the evidence store holds the rest.`
}

/**
 * What the **team** found, in words (M7-T4).
 *
 * The same rule as every other sentence here: looked up by a word the rows
 * hold — the team's status — and never assembled by hand. The team's status
 * is its strongest member's status, and the strongest member's status was
 * decided by the run itself.
 */
export const TEAM_SUMMARIES: Readonly<Record<ReportStatus, string>> = {
  confirmed_failure: 'the team found a confirmed failure: the target contradicts itself',
  suspected_defect:
    'the team found a suspected defect: the target disagrees with something the test wrote down',
  passed: 'every check the team declared passed',
  inconclusive: 'one of the team’s checks could not be judged, so the mission was not checked',
  blocked: 'the team was blocked before it touched the target',
  infrastructure_failure: 'the team’s own machinery failed, so the target was never judged',
  cancelled: 'the team was cancelled',
}

/**
 * What a reader should do next, when the reader is looking at a **team**.
 *
 * The same words as a single run's, where the run's and the team's mean the
 * same thing — and different where they do not: a team's evidence is in
 * *its runs*, plural, and a team that passed did so across two runs rather
 * than one.
 */
export const TEAM_NEXT_STEPS: Readonly<Record<ReportStatus, string>> = {
  confirmed_failure:
    'The target contradicts itself and the evidence is in this team’s runs. The report is ready to file.',
  suspected_defect:
    'The target disagrees with something the test wrote down, and the test may be the thing that is wrong. A person has to look at it before it is filed.',
  passed:
    'Nothing was found: every check the team declared passed. The runs are on the record because they happened, not because there is a bug.',
  inconclusive:
    'Nobody could judge one of the checks, so the mission was not checked. Read the steps to see where the runs stopped, and run them again.',
  blocked:
    'The plan was refused before it touched the target, so nothing was tested. The reason is in the steps above.',
  infrastructure_failure:
    'The team’s own machinery failed, so the target was never judged. Nothing on this page says anything about the target.',
  cancelled: 'The team was cancelled, so nothing was judged.',
}
