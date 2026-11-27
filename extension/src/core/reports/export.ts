import {
  bindingPhrase,
  HYPOTHESIS_PREAMBLE,
  HYPOTHESES_NOT_ASKED,
  NO_STEP_SHOWS_IT,
  type RunReport,
} from './build-report'

import {
  LIMITATION_KINDS,
  LIMITATION_LABELS,
  NOTHING_IT_SAYS,
  NOTHING_WAS_NOT_CHECKED,
  type LimitationKind,
} from './limitations'

/**
 * The export (E2-T6).
 *
 * > The **export** — Markdown and JSON, carrying the same statuses. An export
 * > must not launder an unverified check into an apparent fact.
 *
 * ## The rule this module exists to keep
 *
 * **The export says exactly what the report says.** The same statuses, the
 * same counts, the same finding — and the same **"Not Verified"** on a check
 * that never ran.
 *
 * The danger of an export is that it is the thing that **leaves**: it is what
 * a developer pastes into a ticket, and a ticket is read by somebody who
 * cannot run the extension. So a check that was never verified must not
 * arrive as a check that passed, and a step that was skipped must not arrive
 * as a step that was fine.
 *
 * **That is why the export is a function of the report and not of the rows.**
 * There is one builder, and the export is another view of what it produced —
 * so the two cannot drift.
 *
 * ## The JSON is the machine's copy
 *
 * **It is the report, as data.** A tool reading it gets the statuses as the
 * words the statuses are (`passed`, `failed`, `inconclusive`, `skipped`,
 * `infrastructure_failure`, `not_verified`) — the same six words the database
 * holds, so a reader can join the two.
 *
 * **The Markdown is the person's copy.** It is the same report with the
 * statuses spelled out, and the table of steps is the table of steps.
 */

/** The formats an export can take. */
export const EXPORT_FORMATS = ['markdown', 'json'] as const

/** The formats an export can take. */
export type ExportFormat = (typeof EXPORT_FORMATS)[number]

/** What one exported step looks like in JSON. */
export type ExportedStep = {
  readonly sequence: number
  readonly kind: string
  readonly label: string
  readonly status: string
  readonly statusLabel: string
  readonly reason: string
  readonly detail: string
  readonly strength: string
  readonly verificationStatus: string
  /** How this command was bound — `script` or `argv` (E3-T8). */
  readonly binding?: string
  /** Which script, when there was one — `package.json#test`. */
  readonly bindingRef?: string
  /**
   * **The directory the command ran in** (E4-T1) — the package's own root,
   * when the project has more than one.
   */
  readonly cwd?: string
  readonly exitCode?: number
  readonly durationMs?: number
}

/**
 * What one exported hypothesis looks like in JSON (E3-T3).
 *
 * **It has no status, no severity and no classification** — a hypothesis is a
 * guess, and a machine reading this export cannot mistake it for a defect.
 */
export type ExportedHypothesis = {
  readonly rank: number
  readonly reason: string
  readonly evidencePath: string
  readonly evidenceSymbol?: string
  readonly unknowns: readonly string[]
  readonly addressesStep?: string
  /** What the reason stands on — the tool's own words. */
  readonly basis: string
}

/**
 * The report, as JSON.
 *
 * **The statuses are the machine's words**, and the counts carry all six keys
 * — so a tool reading this cannot tell the difference between "there were no
 * failures" and "the field was missing".
 */
export function toJson(report: RunReport): string {
  return `${JSON.stringify(toPlain(report), null, 2)}\n`
}

/**
 * The report, as the object the JSON holds.
 *
 * **Exported as well as the text**, so a caller that wants to build a webview
 * or a payload does not have to parse JSON back.
 */
export function toPlain(report: RunReport): {
  runId: string
  projectRoot: string
  plannerMode: string
  status: string
  statusLabel: string
  statusPhrase: string
  /** The headline — one line, before anything else (D-179). */
  headline: string
  /** The model's judgement of what the run found (D-181). */
  judgement?: {
    verdict: string
    verdictPhrase: string
    what: string
    where: readonly string[]
    next: string
  }
  /** Why there is no judgement, when there is none (D-181). */
  judgementReason?: string
  /** The numbers (D-188) — the result read as numbers, compared with the change. */
  numbers?: {
    expected?: number
    actual?: number
    gap?: number
    changeNumbers: readonly number[]
    verdict: string
    phrase: string
  }
  /** What went wrong (D-179) — one entry per step that did not pass. */
  problems: readonly {
    label: string
    status: string
    statusLabel: string
    what: string
    whatToDo: string
    excerpts: readonly {
      kind: string
      reference: string
      text: string
    }[]
  }[]
  summary: string
  startedAt: number
  completedAt?: number
  durationMs: number
  approvedBy?: string
  steps: readonly ExportedStep[]
  evidence: readonly {
    id: string
    kind: string
    reference: string
    source?: string
    bytes: number
    digest: string
    truncated: boolean
  }[]
  counts: Record<string, number>
  finding?: {
    title: string
    detail: string
    classification: string
    confidence: number
    strength: string
    verificationStatus: string
    stepId: string
    expectedBehavior: string
    actualBehavior: string
  }
  /** The risk hypotheses (E3-T3) — guesses, never findings. */
  hypotheses: readonly ExportedHypothesis[]
  /** Why there are no hypotheses, when there are none. */
  hypothesesReason?: string
  /** The fix prompts — one for each check that failed (E3-T5). */
  fixPrompts: readonly {
    stepId: string
    label: string
    text: string
  }[]
  /** The fix prompts that could not be built, with the reason (E3-T5). */
  fixPromptRefusals: readonly {
    stepId: string
    label: string
    reason: string
  }[]
  /** The tests that read this change, when the discovery ran (E4-T2). */
  discovery?: {
    tests: readonly string[]
    complete: boolean
    unknown: boolean
    phrase: string
  }
  /**
   * **The limitations** (E5-T1) — everything that was **not** checked.
   *
   * **Never absent** — an empty list is a fact and a missing field is not,
   * and a tool reading this export must be able to tell *"nothing was
   * limited"* from *"this export does not say"*.
   */
  limitations: readonly {
    kind: string
    subject: string
    reason: string
    unknowns?: readonly string[]
  }[]
  /** How many limitations of each kind — all six, so a zero is visible. */
  limitationCounts: Record<string, number>
  nextStep: string
} {
  return {
    runId: report.runId,
    projectRoot: report.projectRoot,
    plannerMode: report.plannerMode,
    status: report.status,
    statusLabel: report.statusLabel,
    statusPhrase: report.statusPhrase,
    // **The headline and the problems** (D-179) — **the report's own
    // words**, carried as data ✅ — so the export cannot disagree with the
    // screen ✅ ✅.
    headline: report.headline,
    // **The model's judgement** (D-181) ✅ ✅ — **the report's own words**
    // ✅ ✅ ⇒ ⇒ ⇒ ⇒ so the file cannot disagree with the screen ✅ ✅ ⇒ ⇒
    // ⇒ ⇒ ⇒.
    ...(report.judgement === undefined
      ? {}
      : {
          judgement: {
            verdict: report.judgement.verdict,
            verdictPhrase: report.judgement.verdictPhrase,
            what: report.judgement.what,
            where: [...report.judgement.where],
            next: report.judgement.next,
          },
        }),
    ...(report.judgementReason === undefined ? {} : { judgementReason: report.judgementReason }),
    ...(report.numbers === undefined
      ? {}
      : {
          numbers: {
            ...(report.numbers.expected === undefined ? {} : { expected: report.numbers.expected }),
            ...(report.numbers.actual === undefined ? {} : { actual: report.numbers.actual }),
            ...(report.numbers.gap === undefined ? {} : { gap: report.numbers.gap }),
            changeNumbers: report.numbers.changeNumbers,
            verdict: report.numbers.verdict,
            phrase: report.numbers.phrase,
          },
        }),
    problems: report.problems.map((problem) => ({
      label: problem.label,
      status: problem.status,
      statusLabel: problem.statusLabel,
      what: problem.what,
      whatToDo: problem.whatToDo,
      excerpts: problem.excerpts.map((excerpt) => ({
        kind: excerpt.kind,
        reference: excerpt.reference,
        text: excerpt.text,
      })),
    })),
    summary: report.summary,
    startedAt: report.startedAt,
    ...(report.completedAt === undefined ? {} : { completedAt: report.completedAt }),
    durationMs: report.durationMs,
    ...(report.approvedBy === undefined ? {} : { approvedBy: report.approvedBy }),
    steps: report.steps.map((step) => ({
      sequence: step.sequence,
      kind: step.kind,
      label: step.label,
      status: step.status,
      statusLabel: step.statusLabel,
      reason: step.reason,
      detail: step.detail,
      strength: step.strength,
      verificationStatus: step.verificationStatus,
      ...(step.binding === undefined ? {} : { binding: step.binding }),
      ...(step.bindingRef === undefined ? {} : { bindingRef: step.bindingRef }),
      ...(step.cwd === undefined ? {} : { cwd: step.cwd }),
      ...(step.exitCode === undefined ? {} : { exitCode: step.exitCode }),
      ...(step.durationMs === undefined ? {} : { durationMs: step.durationMs }),
    })),
    evidence: report.evidence.map((item) => ({
      id: item.id,
      kind: item.kind,
      reference: item.reference,
      ...(item.source === undefined ? {} : { source: item.source }),
      bytes: item.bytes,
      digest: item.digest,
      truncated: item.truncated,
    })),
    counts: { ...report.counts },
    ...(report.finding === undefined
      ? {}
      : {
          finding: {
            title: report.finding.title,
            detail: report.finding.detail,
            classification: report.finding.classification,
            confidence: report.finding.confidence,
            strength: report.finding.strength,
            verificationStatus: report.finding.verificationStatus,
            stepId: report.finding.stepId,
            expectedBehavior: report.finding.expectedBehavior,
            actualBehavior: report.finding.actualBehavior,
          },
        }),
    // **The hypotheses travel beside the finding, never inside it** — a
    // machine reading this export sees a list of guesses and a finding about
    // something that was established, and the two cannot be confused.
    hypotheses: report.hypotheses.map((hypothesis) => ({
      rank: hypothesis.rank,
      reason: hypothesis.reason,
      evidencePath: hypothesis.evidencePath,
      ...(hypothesis.evidenceSymbol === undefined
        ? {}
        : { evidenceSymbol: hypothesis.evidenceSymbol }),
      unknowns: hypothesis.unknowns,
      ...(hypothesis.addressesStep === undefined
        ? {}
        : { addressesStep: hypothesis.addressesStep }),
      basis: hypothesis.basis,
    })),
    ...(report.hypothesesReason === undefined
      ? {}
      : { hypothesesReason: report.hypothesesReason }),
    // **The fix prompts travel with the report** (E3-T5) — the same text
    // the panel shows, so a file that leaves the arena carries the same
    // prompt the reader saw.
    fixPrompts: report.fixPrompts.map((prompt) => ({
      stepId: prompt.stepId,
      label: prompt.label,
      text: prompt.text,
    })),
    fixPromptRefusals: report.fixPromptRefusals.map((refusal) => ({
      stepId: refusal.stepId,
      label: refusal.label,
      reason: refusal.reason,
    })),
    // **The discovery** (E4-T2) — and its absence is absence ✅, never "no
    // tests" ✅.
    ...(report.discovery === undefined
      ? {}
      : {
          discovery: {
            tests: report.discovery.tests,
            complete: report.discovery.complete,
            unknown: report.discovery.unknown,
            phrase: report.discovery.phrase,
          },
        }),
    // **The limitations** (E5-T1) — the list and the counts, **always**. A
    // machine reading this export sees how much was not checked, and a zero
    // is a zero rather than a missing field.
    limitations: report.limitations.map((limitation) => ({
      kind: limitation.kind,
      subject: limitation.subject,
      reason: limitation.reason,
      ...(limitation.unknowns === undefined ? {} : { unknowns: limitation.unknowns }),
    })),
    limitationCounts: { ...report.limitationCounts },
    nextStep: report.nextStep,
  }
}

/**
 * The report, as Markdown.
 *
 * **Every section is generated from the report**, and every status in it is
 * the status the report holds — a step that was never verified is written as
 * *Not Verified*, and it is written in the table with the other five.
 */
export function toMarkdown(report: RunReport): string {
  const lines: string[] = []

  lines.push('# BOT BOSS ARENA — verification report')
  lines.push('')
  lines.push(`- **Run:** \`${report.runId}\``)
  lines.push(`- **Project:** \`${report.projectRoot}\``)
  lines.push(`- **Plan made by:** \`${report.plannerMode}\``)
  lines.push(`- **Result:** **${report.statusLabel}** — ${report.statusPhrase}`)
  lines.push(`- **Plan:** ${report.summary}`)
  if (report.approvedBy !== undefined) {
    lines.push(`- **Approved by:** ${report.approvedBy}`)
  }
  lines.push(`- **Took:** ${report.durationMs} ms`)
  lines.push('')

  // **The headline, before the counts** (D-179) ✅ — the same line the
  // screen shows ✅, so the file and the screen cannot disagree ✅ ✅.
  lines.push(`**${report.headline}**`)
  lines.push('')

  // **What went wrong** (D-179) ✅ — the command's own words ✅, so a reader
  // of the file learns what failed without opening the evidence ✅ ✅.
  if (report.problems.length > 0) {
    lines.push('## What went wrong')
    lines.push('')
    for (const problem of report.problems) {
      lines.push(`### ${problem.label} — ${problem.statusLabel}`)
      lines.push('')
      lines.push(problem.what)
      lines.push('')
      for (const excerpt of problem.excerpts) {
        lines.push(`\`${excerpt.kind}\` — \`${excerpt.reference}\``)
        lines.push('')
        lines.push('```')
        lines.push(excerpt.text)
        lines.push('```')
        lines.push('')
      }
      if (problem.whatToDo !== '') {
        lines.push(`**What to do:** ${problem.whatToDo}`)
        lines.push('')
      }
    }
  }

  // **What the model made of it** (D-181) ✅ ✅ — the model's own words ✅ ✅
  // ⇒ ⇒ ⇒ ⇒ and **the file says it is a reading, not a verdict** ✅ ✅ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒.
  if (report.judgement !== undefined) {
    lines.push('## What the model makes of it')
    lines.push('')
    lines.push(`**${report.judgement.verdictPhrase}**`)
    lines.push('')
    lines.push(report.judgement.what)
    lines.push('')
    if (report.judgement.where.length > 0) {
      lines.push(`- **It points at:** ${report.judgement.where.join(', ')}`)
      lines.push('')
    }
    lines.push(`- **What to do:** ${report.judgement.next}`)
    lines.push('')
    lines.push(
      "*This is the model's reading of the output, not a verdict about the project — the statuses above are the verdict.*",
    )
    lines.push('')
  } else if (report.judgementReason !== undefined) {
    lines.push('## What the model makes of it')
    lines.push('')
    lines.push(report.judgementReason)
    lines.push('')
  }

  if (report.numbers !== undefined) {
    lines.push('## The numbers')
    lines.push('')
    if (report.numbers.expected !== undefined && report.numbers.actual !== undefined) {
      lines.push(`- **Expected:** ${report.numbers.expected}`)
      lines.push(`- **Actual:** ${report.numbers.actual}`)
    }
    if (report.numbers.gap !== undefined) {
      lines.push(`- **The gap:** ${report.numbers.gap}`)
    }
    lines.push(`- **The change carries:** ${report.numbers.changeNumbers.join(', ') || '—'}`)
    lines.push('')
    lines.push(report.numbers.phrase)
    lines.push('')
  }

  lines.push('## The counts')
  lines.push('')
  lines.push('| Status | Steps |')
  lines.push('| --- | --- |')
  for (const status of Object.keys(report.counts)) {
    lines.push(`| ${labelFor(status)} | ${report.counts[status as keyof typeof report.counts]} |`)
  }
  lines.push('')

  if (report.finding !== undefined) {
    lines.push('## What was found')
    lines.push('')
    lines.push(`**${report.finding.title}**`)
    lines.push('')
    lines.push(`- ${report.finding.detail}`)
    lines.push(`- **Expected:** ${report.finding.expectedBehavior}`)
    lines.push(`- **Actual:** ${report.finding.actualBehavior}`)
    lines.push(`- **Classification:** \`${report.finding.classification}\``)
    lines.push(`- **Strength:** \`${report.finding.strength}\``)
    lines.push(`- **Confidence:** ${report.finding.confidence}`)
    lines.push(`- **Verification status:** \`${report.finding.verificationStatus}\``)
    lines.push('')
  } else {
    lines.push('## What was found')
    lines.push('')
    lines.push('**Nothing was established about the project.**')
    lines.push('')
  }

  lines.push('## The steps')
  lines.push('')
  lines.push('| # | Step | Status | Why it was chosen | Bound by | Ran in | What came of it |')
  lines.push('| --- | --- | --- | --- | --- | --- | --- |')
  for (const step of report.steps) {
    lines.push(
      `| ${step.sequence} | \`${escapeCell(step.label)}\` | **${step.statusLabel}** | ${escapeCell(step.reason)} | ${escapeCell(bindingPhrase(step))} | ${step.cwd === undefined ? '—' : `\`${escapeCell(step.cwd)}\``} | ${escapeCell(step.detail)} |`,
    )
  }
  lines.push('')

  // --- what was not checked (E5-T1) ------------------------------------------
  //
  // **Its own section, and it is always there** (D-122). A run that checked
  // everything says so in one sentence; a run that did not says so in a list.
  // **A section that vanished is a section a reader cannot ask about** — and
  // the counts are printed even when every one of them is zero, because a
  // missing count and a count of zero are different things.
  lines.push('## What was not checked')
  lines.push('')

  lines.push('| Kind | How many |')
  lines.push('| --- | --- |')
  for (const kind of LIMITATION_KINDS) {
    lines.push(`| ${LIMITATION_LABELS[kind]} | ${report.limitationCounts[kind]} |`)
  }
  lines.push('')

  if (report.limitations.length === 0) {
    // **The one sentence, looked up in code** — never written here.
    lines.push(NOTHING_WAS_NOT_CHECKED)
    lines.push('')
  } else {
    lines.push('| Kind | About | Why | What it does not know |')
    lines.push('| --- | --- | --- | --- |')
    for (const limitation of report.limitations) {
      const unknowns =
        limitation.unknowns === undefined
          ? '—'
          : limitation.unknowns.length === 0
            ? NOTHING_IT_SAYS
            : limitation.unknowns.join('; ')
      lines.push(
        `| ${LIMITATION_LABELS[limitation.kind as LimitationKind] ?? limitation.kind} | ${escapeCell(limitation.subject)} | ${escapeCell(limitation.reason)} | ${escapeCell(unknowns)} |`,
      )
    }
    lines.push('')
  }

  // --- the discovery (E4-T2) ------------------------------------------------
  //
  // **Its own section, and its own words.** The discovery says which tests
  // read this change — and when it did not run, the section is **absent**,
  // because a file that said "no test reads this change" when nobody looked
  // would be a claim the extension did not earn.
  if (report.discovery !== undefined) {
    lines.push('## The tests that read this change')
    lines.push('')
    lines.push(escapeCell(report.discovery.phrase))
    lines.push('')
  }

  if (report.evidence.length > 0) {
    lines.push('## The evidence')
    lines.push('')
    lines.push('| Kind | Where | Bytes | Digest | Cut |')
    lines.push('| --- | --- | --- | --- | --- |')
    for (const item of report.evidence) {
      lines.push(
        `| ${escapeCell(item.kind)} | \`${escapeCell(item.reference)}\` | ${item.bytes} | \`${item.digest}\` | ${item.truncated ? 'yes' : 'no'} |`,
      )
    }
    lines.push('')
  }

  // --- the risk hypotheses (E3-T3) -------------------------------------------
  //
  // **Their own section, with their own heading** — a hypothesis is a guess
  // about what could break, and a reader who saw it in the table of the
  // steps would read it as a step that failed.
  lines.push('## The risk hypotheses')
  lines.push('')

  if (report.hypotheses.length === 0) {
    // **The reason, or the honest fact that there is none.** Never "no risk
    // was found": a run that asked nobody cannot say that.
    lines.push(
      report.hypothesesReason === undefined
        ? HYPOTHESES_NOT_ASKED
        : `there are none — ${report.hypothesesReason}`,
    )
    lines.push('')
  } else {
    lines.push(HYPOTHESIS_PREAMBLE)
    lines.push('')
    lines.push('| # | Why this could break | Where in the diff | What it does not know | Shown by | What it stands on |')
    lines.push('| --- | --- | --- | --- | --- | --- |')
    for (const hypothesis of report.hypotheses) {
      const where =
        hypothesis.evidenceSymbol === undefined
          ? hypothesis.evidencePath
          : `${hypothesis.evidencePath} — ${hypothesis.evidenceSymbol}`
      const unknowns =
        hypothesis.unknowns.length === 0 ? 'nothing it says' : hypothesis.unknowns.join('; ')
      const shownBy =
        hypothesis.addressesStep === undefined ? NO_STEP_SHOWS_IT : hypothesis.addressesStep
      lines.push(
        `| ${hypothesis.rank} | ${escapeCell(hypothesis.reason)} | \`${escapeCell(where)}\` | ${escapeCell(unknowns)} | ${escapeCell(shownBy)} | ${escapeCell(hypothesis.basis)} |`,
      )
    }
    lines.push('')
  }

  // --- the fix prompts (E3-T5) ----------------------------------------------
  //
  // **Their own section, and their own heading** — a fix prompt is a thing
  // a developer hands to their own agent, and a reader who met it inside a
  // table would not know it was meant to be copied out.
  lines.push('## The fix prompts')
  lines.push('')

  if (report.fixPrompts.length === 0) {
    lines.push('There are none — no check failed, so there is nothing to fix.')
  } else {
    for (const prompt of report.fixPrompts) {
      lines.push(`### ${prompt.label}`)
      lines.push('')
      lines.push('```markdown')
      lines.push(prompt.text)
      lines.push('```')
      lines.push('')
    }
  }

  // **A refusal is shown, not hidden** — a prompt that is quietly missing is
  // a prompt a reader cannot ask about.
  for (const refusal of report.fixPromptRefusals) {
    lines.push(`- **${refusal.label}** — no fix prompt could be built: ${refusal.reason}`)
  }
  if (report.fixPromptRefusals.length > 0) lines.push('')

  lines.push('## What to do next')
  lines.push('')
  lines.push(report.nextStep)
  lines.push('')

  return lines.join('\n')
}

/** The short name of a status, for the counts table. */
function labelFor(status: string): string {
  const labels: Record<string, string> = {
    passed: 'Passed',
    failed: 'Failed',
    inconclusive: 'Inconclusive',
    skipped: 'Skipped',
    infrastructure_failure: 'Infrastructure Failure',
    not_verified: 'Not Verified',
  }
  return labels[status] ?? status
}

/**
 * A cell's text, with the characters that would break a table escaped.
 *
 * **A pipe in a command would otherwise make a new column**, and a report
 * whose table was quietly wrong is worse than no report.
 */
function escapeCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}
