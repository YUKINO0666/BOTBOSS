import type { RefusalCode } from '../execution/refusal-codes'
import type {
  StoredEvidence,
  StoredHypothesis,
  StoredRun,
  StoredStep,
} from '../../store/records'

/**
 * The limitations (E5-T1, E5-T2, E5-T3).
 *
 * > **What was not checked stays on the page** — a **list**, and it is
 * > **counted**. Not a disclaimer, and never prose.
 *
 * ## What this module is
 *
 * **A function of the rows.** It reads the run's row, its steps, its evidence
 * and its hypotheses, and it answers with the list of everything that was
 * **not** established — skipped, not approved, never run, not judged, not
 * read, or raised and never checked.
 *
 * **Nothing here is written by hand.** Every sentence is either **the row's
 * own words** (a step's detail, a model's unknown) or a **sentence looked up
 * in this file** (the kind's label, the reason a thing was cut). A sentence
 * the builder wrote for itself is a sentence nobody can check.
 *
 * ## The kinds, and why there are six
 *
 * | the kind | what it is |
 * | --- | --- |
 * | `not_approved` | a command **nobody approved** — so nobody ran it |
 * | `skipped` | a check **declined on purpose**, for another reason |
 * | `not_verified` | a check that **never ran** |
 * | `unjudged` | a result that **could not be judged** |
 * | `not_read` | something that was **not read in full** |
 * | `untested` | a hypothesis that was **raised and never checked** |
 *
 * **The first two are told apart by the refusal code** (E5-T1) — a command
 * nobody approved reads nothing like a command the extension refused on
 * purpose, and a list that cannot tell them apart cannot count them apart.
 *
 * ## The list is a list, and it is counted
 *
 * **Every kind is always counted**, so a zero is visible — a count that is
 * absent and a count that is zero are different things, and only one of them
 * is a fact. And **when nothing was limited, the list is empty** and the
 * report says so in a sentence looked up here (D-122).
 *
 * ## The reason is the evidence
 *
 * **Each entry carries the row's own words** — the step's detail says why it
 * did not run, the model's unknown says what it did not know — so a reader
 * can go from a line of the report back to the row that produced it.
 */
import { REFUSAL_CODES } from '../execution/refusal-codes'

/**
 * The kinds of limitation — **a closed list**.
 *
 * **Every kind is counted, always** — so the counts carry all six keys, and a
 * zero is visible.
 */
export const LIMITATION_KINDS = [
  'not_approved',
  'skipped',
  'not_verified',
  'unjudged',
  'not_read',
  'untested',
] as const

/** The kinds of limitation. */
export type LimitationKind = (typeof LIMITATION_KINDS)[number]

/**
 * The label each kind prints in the report's tables.
 *
 * **A word per kind**, so the table is generated rather than typed — a table
 * with a typo in it is a table that lies.
 */
export const LIMITATION_LABELS: Record<LimitationKind, string> = {
  not_approved: 'Not approved',
  skipped: 'Skipped',
  not_verified: 'Not verified',
  unjudged: 'Could not be judged',
  not_read: 'Not read',
  untested: 'Not tested',
}

/**
 * Which kind a refusal code is.
 *
 * **One table, and it is the whole of the policy** — a chain of `if`s would
 * be a second answer to the same question, and the two would drift.
 *
 * **A code this build does not know is a `skipped`** — the conservative
 * reading: the step was declined and nobody looked at it. The **reason** in
 * the row still says what happened, so nothing is lost.
 */
export const REFUSAL_KINDS: Record<RefusalCode, LimitationKind> = {
  NOT_APPROVED: 'not_approved',
  RISK_NOT_COVERED: 'not_approved',
  NO_APPROVAL: 'not_approved',
  POLICY_REFUSED: 'skipped',
  SCRIPT_CHANGED: 'skipped',
  SCRIPT_UNREADABLE: 'skipped',
  GIT_NOT_READ_ONLY: 'skipped',
  OWNER_NOT_RUN: 'skipped',
}

/**
 * One limitation, in the report.
 *
 * **Three fields and one extra** — the subject and the reason are the row's
 * own words, and the **unknowns** are there for the limitation that is about
 * a hypothesis (E5-T2): *what* the model did not know is the thing a reader
 * needs, and a row that kept only a count would have thrown it away.
 */
export type ReportLimitation = {
  /** Which kind of limitation this is. */
  readonly kind: LimitationKind
  /** What it is about — the row's own words. */
  readonly subject: string
  /** Why — the row's own words, or a sentence looked up in code. */
  readonly reason: string
  /** What was not known, when the limitation is about a hypothesis. */
  readonly unknowns?: readonly string[]
}

/**
 * What the section says when **nothing** was limited (D-122).
 *
 * **The section is always there** — the spec's word is that it is not empty
 * even when nothing was skipped — and this is the sentence it holds then.
 * **Looked up, never written**: the sentence is here, and the report prints
 * it.
 */
export const NOTHING_WAS_NOT_CHECKED =
  'nothing was not approved, nothing was skipped, nothing was never run, nothing could not be judged, nothing was left unread, and nothing was raised untested'

/**
 * What the section says when a hypothesis named **no** step that would show
 * it.
 *
 * **The same words the report already used for the hypotheses table** — one
 * sentence, one place, and the two cannot disagree.
 */
export const NO_STEP_SHOWS_IT = 'no step in the plan shows it'

/**
 * What the section says when a hypothesis named **no** unknown.
 *
 * **"Nothing it says"** — the model's own silence, in the report's words.
 */
export const NOTHING_IT_SAYS = 'nothing it says'

/**
 * What the section says when the output was **cut** (D-036).
 *
 * **The cut says so** — a file that was cut is a file that was not read in
 * full, and a report that showed the bytes without saying so would let a
 * reader believe it had seen everything.
 */
export const THE_OUTPUT_WAS_CUT = 'the output was cut, so the whole of it was not read'

/**
 * The subject of a limitation about the **discovery** (E4-T2).
 *
 * **The report's own name for it** — the same words the discovery's own
 * section is called.
 */
export const THE_DISCOVERY_SUBJECT = 'the tests that read this change'

/**
 * The reasons the discovery gives, when it could not read everything.
 *
 * **Looked up, never written.**
 */
export const DISCOVERY_REASONS = {
  /** The index stopped at its bound, so the answer may be short. */
  bound: 'the index stopped at its bound, so the answer may be short',
  /** This build cannot say which files are tests. */
  unknown: 'this build cannot say which files are tests, so it cannot say which test reads this change',
}

/**
 * Collect the limitations of a run.
 *
 * **The rows come in, the list comes out, and nothing else is consulted.**
 *
 * **The order is the kind's order** — the closed table's — and within a kind
 * it is the rows' own order: the steps in the order they were planned, the
 * evidence in the order it was gathered, the hypotheses in the model's own
 * order. So two readers of the same rows find the same list in the same
 * order.
 */
export function collectLimitations(input: {
  /** The run's own row — it holds the discovery (E5). */
  readonly run: StoredRun
  /** The run's steps, in order. */
  readonly steps: readonly StoredStep[]
  /** The run's evidence. */
  readonly evidence: readonly StoredEvidence[]
  /** The run's risk hypotheses. */
  readonly hypotheses: readonly StoredHypothesis[]
}): readonly ReportLimitation[] {
  const fromSteps = input.steps.flatMap((step) => limitationForStep(step))
  const fromEvidence = input.evidence.flatMap((item) => limitationForEvidence(item))
  const fromDiscovery = limitationForDiscovery(input.run)
  const fromHypotheses = input.hypotheses.flatMap((hypothesis) =>
    limitationForHypothesis(hypothesis, input.steps),
  )

  const all = [...fromSteps, ...fromEvidence, ...fromDiscovery, ...fromHypotheses]

  // **Grouped by kind, in the closed order** — and within a kind, the rows'
  // own order.
  return LIMITATION_KINDS.flatMap((kind) => all.filter((entry) => entry.kind === kind))
}

/**
 * The limitation a step contributes, if it contributes one.
 *
 * **A step that ran and was judged contributes nothing** — it established
 * something, and this list is about what did not.
 */
function limitationForStep(step: StoredStep): readonly ReportLimitation[] {
  switch (step.status) {
    case 'not_verified':
      return [{ kind: 'not_verified', subject: step.label, reason: step.detail }]
    case 'inconclusive':
      return [{ kind: 'unjudged', subject: step.label, reason: step.detail }]
    case 'skipped':
      return [
        {
          kind: kindForRefusal(step.refusalCode),
          subject: step.label,
          reason: step.detail,
        },
      ]
    default:
      return []
  }
}

/**
 * The kind a refusal is.
 *
 * **The code decides it** — and a code this build does not know is a
 * `skipped`, which is the conservative reading: the step was declined and
 * nobody looked at it. The row's own reason still says what happened.
 */
function kindForRefusal(code: string | undefined): LimitationKind {
  if (code === undefined) return 'skipped'
  const known = (REFUSAL_CODES as readonly string[]).includes(code)
  if (!known) return 'skipped'
  return REFUSAL_KINDS[code as RefusalCode]
}

/**
 * The limitation an evidence row contributes, if it contributes one.
 *
 * **Only a cut output** — the file was written, and the whole of it was not
 * read. Everything else the evidence holds was read.
 */
function limitationForEvidence(item: StoredEvidence): readonly ReportLimitation[] {
  if (!item.truncated) return []
  return [
    {
      kind: 'not_read',
      subject: item.reference,
      reason: THE_OUTPUT_WAS_CUT,
    },
  ]
}

/**
 * The limitations the **discovery** contributes (E5-T2, E5-T1).
 *
 * **The discovery is a row now** (E5's migration), so this fact is in the
 * report that is read back from the database and not only in the one that
 * was built during the run — and the two cannot disagree.
 *
 * **Two facts, two entries** — the index stopped at its bound, and this build
 * cannot say which files are tests. They are different facts, and one entry
 * that said both would hide one of them.
 */
function limitationForDiscovery(run: StoredRun): readonly ReportLimitation[] {
  const discovery = run.discovery
  if (discovery === undefined) return []

  const entries: ReportLimitation[] = []
  if (!discovery.complete) {
    entries.push({
      kind: 'not_read',
      subject: THE_DISCOVERY_SUBJECT,
      reason: DISCOVERY_REASONS.bound,
    })
  }
  if (discovery.unknown) {
    entries.push({
      kind: 'not_read',
      subject: THE_DISCOVERY_SUBJECT,
      reason: DISCOVERY_REASONS.unknown,
    })
  }
  return entries
}

/**
 * The limitation a hypothesis contributes, if it contributes one.
 *
 * **A hypothesis is tested when the step it names ran and was judged** — a
 * step that never ran, that was declined, or whose result could not be
 * judged, settles nothing. And a hypothesis that named **no** step was never
 * tested at all.
 *
 * **The unknowns travel with it** (E5-T2) — the model's own sentences about
 * what it did not know, which are the one thing a reader needs and the one
 * thing a count would have thrown away.
 */
function limitationForHypothesis(
  hypothesis: StoredHypothesis,
  steps: readonly StoredStep[],
): readonly ReportLimitation[] {
  const shownBy =
    hypothesis.addressesStep === undefined
      ? undefined
      : steps.find((step) => step.id === hypothesis.addressesStep)

  // **Tested** — the step it names ran and its result was judged.
  if (shownBy !== undefined && (shownBy.status === 'passed' || shownBy.status === 'failed')) {
    return []
  }

  const reason =
    shownBy === undefined ? NO_STEP_SHOWS_IT : shownBy.detail

  return [
    {
      kind: 'untested',
      subject: hypothesisSubject(hypothesis),
      reason,
      unknowns: hypothesis.unknowns,
    },
  ]
}

/**
 * What a hypothesis is about, in the report's words.
 *
 * **The path, and the declaration among that file's changed lines** when the
 * model named one — the same two parts the hypotheses table shows.
 */
function hypothesisSubject(hypothesis: StoredHypothesis): string {
  if (hypothesis.evidenceSymbol === undefined) return hypothesis.evidencePath
  return `${hypothesis.evidencePath} — ${hypothesis.evidenceSymbol}`
}

/**
 * How many limitations of each kind.
 *
 * **All six keys are always there**, so a reader sees `Not read: 0` rather
 * than a missing entry — a count that is absent and a count that is zero are
 * different things, and only one of them is a fact.
 */
export function countLimitations(
  limitations: readonly ReportLimitation[],
): Record<LimitationKind, number> {
  const counts = {
    not_approved: 0,
    skipped: 0,
    not_verified: 0,
    unjudged: 0,
    not_read: 0,
    untested: 0,
  } as Record<LimitationKind, number>
  for (const limitation of limitations) {
    counts[limitation.kind] += 1
  }
  return counts
}
