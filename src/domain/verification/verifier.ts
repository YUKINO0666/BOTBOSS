import type { ActionOutcome } from '@/domain/actions/action-outcome'
import type { PlanStep, TestPlan } from '@/domain/plans/plan'
import type { PlanCheck } from '@/domain/verification/checks'
import { checkStrength, describeCheck } from '@/domain/verification/checks'
import {
  classifyOutcome,
  CONFIDENCE_THRESHOLD_FOR_CONFIRMED,
  type ResultClassification,
} from '@/domain/verification/result-classification'

/**
 * The verification stage: what the run observed, against what the plan expected.
 *
 * Spec §6 stage 4 says two things that this module exists to obey:
 *
 * > Use deterministic assertions where possible.
 * > An LLM may assist with semantic evaluation but must not be the only basis
 * > for critical claims.
 *
 * So everything here is arithmetic and string comparison. Nothing in this file
 * asks a model anything, and nothing in it guesses: a check either holds or it
 * does not.
 *
 * Three rules the whole design rests on:
 *
 * 1. **A check that could not be judged is `inconclusive`, never `fail`.** A
 *    step the run never reached, a read that found nothing, a page that
 *    printed no number — in every one of those cases the *check* has no
 *    answer, and a check with no answer is not a failure of the target. It is
 *    also not a pass: "we could not look" is not "there was nothing to find".
 * 2. **The verdict belongs to the target, not to the plan.** A check that
 *    compares two of the target's own numbers is a **rule**; the target
 *    contradicts itself when it fails. A check that compares what was read with
 *    something the plan wrote down is a **value**; the target may be wrong or
 *    the plan may be, and only a person can say which.
 * 3. **The classification is decided here, in code.** A plan cannot promote
 *    its own guess into a confirmed bug, because the strength of a check is a
 *    property of the *kind* of check and the table lives in `checks.ts`.
 * 4. **The target's words are quoted; the plan's free text is not.** A reason
 *    says what the page printed, because that is the evidence. It does not
 *    quote the text the plan expected, because a check may name a secret on
 *    purpose — *"the page must not contain the password I just typed"* is one
 *    of the most valuable checks a security scan can make — and a reason that
 *    quoted it would put a credential in a report (spec §9 rule 6). The plan
 *    record holds the expectation's length and a digest, so the two still pin
 *    each other down.
 *
 * Pure: it reads the plan and the outcomes the run recorded, and writes
 * nothing.
 */

/** What one check found. */
export type CheckVerdict =
  | { verdict: 'pass'; reason: string }
  | { verdict: 'fail'; reason: string }
  | { verdict: 'inconclusive'; reason: string }

/** One check, and what came of it. */
export type CheckResult = {
  /** The check's index in the plan's list of checks. */
  index: number
  /** The check itself. */
  check: PlanCheck
  /** Whether a failure of this check is a rule or a value. */
  strength: 'rule' | 'value'
  /** What the check found. */
  verdict: CheckVerdict
  /**
   * How many observations the verdict was drawn from.
   *
   * Zero means the check could not be judged at all, and a failure with no
   * evidence behind it is never a confirmed failure.
   */
  evidenceCount: number
}

/** What the verification stage found. */
export type VerificationReport = {
  /** One result per check, in the order the plan declared them. */
  checks: readonly CheckResult[]
  /** What the run found. */
  outcome: 'no_finding' | 'finding' | 'inconclusive'
  /**
   * The classification, when there is one.
   *
   * A run that found nothing has **no classification**: the vocabulary of
   * §6 stage 5 is a vocabulary of failures, and a run that found no failure
   * has nothing to classify. Saying `inconclusive` would be a different lie —
   * it would say "nobody knows" about a run that knows perfectly well.
   */
  classification?: ResultClassification
  /** One sentence a report can quote. */
  summary: string
}

/**
 * How confident the verifier is that a failed check is a defect of the target.
 *
 * A **rule** that failed is the target contradicting its own published rule,
 * and the evidence is the target's own numbers: nothing outside the target can
 * make that false, so the confidence is complete.
 *
 * A **value** that failed is the target differing from something the plan
 * wrote down — and the plan may be wrong. The verifier does not claim to know
 * that; it says the finding needs a person, and the person is the reviewer
 * (spec §5.F: never label an issue as confirmed when the evidence is
 * insufficient). So the confidence sits deliberately **under** the bar for
 * `confirmed_failure`.
 */
const RULE_CONFIDENCE = 1
const VALUE_CONFIDENCE = CONFIDENCE_THRESHOLD_FOR_CONFIRMED - 0.01

/**
 * Judge every check of a plan against what the run observed.
 *
 * `outcomes[i]` is the outcome of `plan.steps[i]`: the runner performs the
 * steps in order and records one outcome for each, so the two line up.
 */
export function verifyPlan(input: {
  plan: TestPlan
  outcomes: readonly ActionOutcome[]
}): VerificationReport {
  const checks = input.plan.checks

  if (checks.length === 0) {
    // A plan that checks nothing verifies nothing. That is not a pass and it
    // is not a finding; it is the one thing nobody can say anything about.
    return {
      checks: [],
      outcome: 'inconclusive',
      classification: 'inconclusive',
      summary: 'the plan declared no checks, so nothing was verified',
    }
  }

  const results = checks.map((check, index) => judgeCheck(input.plan, input.outcomes, check, index))

  const failed = results.filter((result) => result.verdict.verdict === 'fail')
  const unjudged = results.filter((result) => result.verdict.verdict === 'inconclusive')

  if (failed.length > 0) {
    // The strongest failure is the run's finding. A confirmed failure beats a
    // suspected one, and a suspected one beats a check nobody could judge.
    const strongest = failed.reduce((best, result) =>
      classificationRank(result.classification) > classificationRank(best.classification)
        ? result
        : best,
    )
    const classification = strongest.classification
    return {
      checks: results,
      outcome: 'finding',
      classification,
      summary: summaryFor(results, failed.length, unjudged.length),
    }
  }

  if (unjudged.length > 0) {
    return {
      checks: results,
      outcome: 'inconclusive',
      classification: 'inconclusive',
      summary: summaryFor(results, 0, unjudged.length),
    }
  }

  return {
    checks: results,
    outcome: 'no_finding',
    summary: summaryFor(results, 0, 0),
  }
}

/**
 * One check, judged.
 *
 * Every branch that cannot answer says `inconclusive` and says why — a check
 * that quietly passed because it could not look would be a false all-clear.
 */
function judgeCheck(
  plan: TestPlan,
  outcomes: readonly ActionOutcome[],
  check: PlanCheck,
  index: number,
): CheckResult & { classification?: ResultClassification } {
  const strength = checkStrength(check)
  const judged = judge(check)

  if (judged.verdict.verdict === 'fail') {
    const classification = classifyOutcome({
      assertionsPassed: false,
      evidenceCount: judged.evidenceCount,
      confidence: strength === 'rule' ? RULE_CONFIDENCE : VALUE_CONFIDENCE,
      crashed: false,
      blocked: false,
    })

    return { index, check, strength, verdict: judged.verdict, evidenceCount: judged.evidenceCount, classification }
  }

  return { index, check, strength, verdict: judged.verdict, evidenceCount: judged.evidenceCount }

  function judge(c: PlanCheck): { verdict: CheckVerdict; evidenceCount: number } {
    switch (c.kind) {
      case 'amounts_match':
        return judgeAmountsMatch(plan, outcomes, c)
      case 'text_is':
        return judgeText(plan, outcomes, c, 'is')
      case 'text_contains':
        return judgeText(plan, outcomes, c, 'contains')
      case 'text_lacks':
        return judgeText(plan, outcomes, c, 'lacks')
      case 'amount_is':
        return judgeAmountIs(plan, outcomes, c)
      case 'url_is':
        return judgeUrlIs(plan, outcomes, c)
      case 'element_present':
        return judgeElementPresent(plan, outcomes, c)
    }
  }
}

/** How strong a classification is. Higher wins. */
function classificationRank(classification: ResultClassification | undefined): number {
  switch (classification) {
    case 'confirmed_failure':
      return 3
    case 'suspected_defect':
      return 2
    case 'inconclusive':
      return 1
    case 'infrastructure_failure':
      return 0
    case 'blocked':
      return 0
    case undefined:
      return 0
  }
}

/** One sentence about what the checks found. */
function summaryFor(results: readonly CheckResult[], failed: number, unjudged: number): string {
  const passed = results.length - failed - unjudged
  const parts: string[] = []

  if (failed > 0) {
    parts.push(`${failed} of ${results.length} checks failed`)
  } else if (unjudged === 0) {
    parts.push(`all ${results.length} checks passed`)
  } else {
    parts.push(`none of the ${results.length} checks failed`)
  }

  if (unjudged > 0) parts.push(`${unjudged} could not be judged`)
  if (passed > 0) parts.push(`${passed} passed`)

  const findings = results
    .filter((result) => result.verdict.verdict === 'fail')
    .map((result) => describeCheck(result.check))

  const sentence = parts.join(', ')
  return findings.length === 0 ? sentence : `${sentence}: ${findings.join('; ')}`
}

// --- the checks ---------------------------------------------------------

/**
 * The total must equal the sum of the lines above it.
 *
 * This is the check the price mission needs, and it is a **rule**: the shop
 * publishes the rule ("the total equals subtotal, minus discount, plus
 * shipping, plus VAT"), and the numbers being compared are the shop's own. If
 * they do not add up, the shop contradicted itself — nobody outside the shop
 * has to be right about anything.
 */
function judgeAmountsMatch(
  plan: TestPlan,
  outcomes: readonly ActionOutcome[],
  check: Extract<PlanCheck, { kind: 'amounts_match' }>,
): { verdict: CheckVerdict; evidenceCount: number } {
  const readings: { step: number; sign: 1 | -1; amount: number; selector: string }[] = []

  for (const term of check.terms) {
    const read = readAmount(plan, outcomes, term.step)
    if (!read.ok) return inconclusive(read.reason)
    readings.push({ step: term.step, sign: term.sign, amount: read.amount, selector: read.selector })
  }

  const total = readAmount(plan, outcomes, check.total)
  if (!total.ok) return inconclusive(total.reason)

  const sum = readings.reduce((totalSoFar, reading) => totalSoFar + reading.sign * reading.amount, 0)
  const difference = Math.abs(total.amount - sum)
  const expression = readings
    .map((reading, position) => `${position === 0 ? '' : reading.sign < 0 ? ' − ' : ' + '}${formatAmount(reading.amount)}`)
    .join('')

  if (difference <= check.tolerance) {
    return {
      verdict: {
        verdict: 'pass',
        reason: `the total ${formatAmount(total.amount)} equals the lines above it (${expression})`,
      },
      evidenceCount: readings.length + 1,
    }
  }

  // The difference is the interesting part, and the numbers are the target's
  // own: if the difference is exactly one of the lines, that line is the one
  // the total ignored. It is stated as what it is — an amount that matches —
  // and not as a cause.
  const matching = readings.filter((reading) => Math.abs(reading.amount - difference) <= check.tolerance)
  const only = matching.length === 1 ? matching[0] : undefined
  const where =
    only !== undefined
      ? `the difference is the amount of the line the plan reads at index ${only.step} (\`${only.selector}\`)`
      : matching.length > 1
        ? `the difference matches ${matching.length} of the lines`
        : 'the difference matches none of the lines'

  return {
    verdict: {
      verdict: 'fail',
      reason: `the page's total was ${formatAmount(total.amount)} but the lines above it add up to ${formatAmount(sum)} (${expression}) — ${formatAmount(difference)} apart, and ${where}`,
    },
    evidenceCount: readings.length + 1,
  }
}

/** The text of an element, compared with what the plan expected. */
function judgeText(
  plan: TestPlan,
  outcomes: readonly ActionOutcome[],
  check: Extract<PlanCheck, { kind: 'text_is' | 'text_contains' | 'text_lacks' }>,
  mode: 'is' | 'contains' | 'lacks',
): { verdict: CheckVerdict; evidenceCount: number } {
  const read = readText(plan, outcomes, check.step)
  if (!read.ok) return inconclusive(read.reason)

  const text = read.text.trim()

  const holds =
    mode === 'is'
      ? text === check.text.trim()
      : mode === 'contains'
        ? text.includes(check.text.trim())
        : !text.includes(check.text.trim())

  if (holds) {
    return {
      verdict: { verdict: 'pass', reason: `step ${check.step} read ${quote(text)}` },
      evidenceCount: 1,
    }
  }

  return {
    verdict: {
      verdict: 'fail',
      reason:
        mode === 'is'
          ? `step ${check.step} read ${quote(text)}, which is not the text the plan expected`
          : mode === 'contains'
            ? `step ${check.step} read ${quote(text)}, which does not contain the text the plan expected`
            : `step ${check.step} read ${quote(text)}, which contains the text the plan must not contain`,
    },
    evidenceCount: 1,
  }
}

/** The amount an element printed, compared with what the plan expected. */
function judgeAmountIs(
  plan: TestPlan,
  outcomes: readonly ActionOutcome[],
  check: Extract<PlanCheck, { kind: 'amount_is' }>,
): { verdict: CheckVerdict; evidenceCount: number } {
  const read = readAmount(plan, outcomes, check.step)
  if (!read.ok) return inconclusive(read.reason)

  const difference = Math.abs(read.amount - check.amount)
  if (difference <= check.tolerance) {
    return {
      verdict: { verdict: 'pass', reason: `step ${check.step} printed ${formatAmount(read.amount)}` },
      evidenceCount: 1,
    }
  }

  return {
    verdict: {
      verdict: 'fail',
      reason: `step ${check.step} printed ${formatAmount(read.amount)}, which is not ${formatAmount(check.amount)}`,
    },
    evidenceCount: 1,
  }
}

/** The URL the page ended up at. */
function judgeUrlIs(
  plan: TestPlan,
  outcomes: readonly ActionOutcome[],
  check: Extract<PlanCheck, { kind: 'url_is' }>,
): { verdict: CheckVerdict; evidenceCount: number } {
  const read = readNavigate(plan, outcomes, check.step)
  if (!read.ok) return inconclusive(read.reason)

  if (read.finalUrl === check.url) {
    return {
      verdict: { verdict: 'pass', reason: `step ${check.step} ended up at ${check.url}` },
      evidenceCount: 1,
    }
  }

  return {
    verdict: {
      verdict: 'fail',
      reason: `step ${check.step} ended up at ${read.finalUrl}, which is not ${check.url}`,
    },
    evidenceCount: 1,
  }
}

/**
 * The element the step named was on the page.
 *
 * A step that read an element proves it was there; a step whose selector
 * matched nothing proves it was not. The spec's failure table already says
 * which of those is whose failure: *"the page was there and did not have the
 * element the action named — the product — suspected defect"*. So this check
 * fails on a missing element, and the failure is worth no more than a
 * suspicion: the selector may be the thing that was wrong.
 */
function judgeElementPresent(
  plan: TestPlan,
  outcomes: readonly ActionOutcome[],
  check: Extract<PlanCheck, { kind: 'element_present' }>,
): { verdict: CheckVerdict; evidenceCount: number } {
  const view = stepView(plan, outcomes, check.step)
  if (!view.ok) return inconclusive(view.reason)

  if (view.outcome.status === 'ok') {
    return {
      verdict: { verdict: 'pass', reason: `step ${check.step} found the element it named` },
      evidenceCount: 1,
    }
  }

  if (view.outcome.code === 'NOT_FOUND') {
    return {
      verdict: {
        verdict: 'fail',
        reason: `step ${check.step} found no element: ${view.outcome.reason}`,
      },
      evidenceCount: 1,
    }
  }

  return inconclusive(`step ${check.step} failed before it could look: ${view.outcome.reason}`)
}

// --- reading what the run observed --------------------------------------

/** A step of the plan and what happened when it ran. */
type StepView =
  | { ok: true; step: PlanStep; outcome: ActionOutcome }
  | { ok: false; reason: string }

/** The step at `index` and its outcome, if the run got that far. */
function stepView(
  plan: TestPlan,
  outcomes: readonly ActionOutcome[],
  index: number,
): StepView {
  const step = plan.steps[index]
  if (step === undefined) {
    return { ok: false, reason: `the plan has no step ${index}` }
  }

  const outcome = outcomes[index]
  if (outcome === undefined) {
    return { ok: false, reason: `the run never reached step ${index}` }
  }

  return { ok: true, step, outcome }
}

/** The text a step read. */
function readText(
  plan: TestPlan,
  outcomes: readonly ActionOutcome[],
  index: number,
): { ok: true; text: string } | { ok: false; reason: string } {
  const view = stepView(plan, outcomes, index)
  if (!view.ok) return view

  if (view.outcome.status !== 'ok') {
    return { ok: false, reason: `step ${index} did not read anything: ${view.outcome.reason}` }
  }

  if (view.outcome.result.type !== 'read_text') {
    return { ok: false, reason: `step ${index} was not a read` }
  }

  return { ok: true, text: view.outcome.result.text }
}

/** The amount a step printed. */
function readAmount(
  plan: TestPlan,
  outcomes: readonly ActionOutcome[],
  index: number,
): { ok: true; amount: number; selector: string } | { ok: false; reason: string } {
  const read = readText(plan, outcomes, index)
  if (!read.ok) return read

  const view = stepView(plan, outcomes, index)
  if (!view.ok) return view
  const selector =
    view.outcome.status === 'ok' && view.outcome.result.type === 'read_text'
      ? view.outcome.result.selector
      : ''

  const amount = parseAmount(read.text)
  if (amount === undefined) {
    return { ok: false, reason: `step ${index} printed ${quote(read.text)}, which holds no amount` }
  }

  return { ok: true, amount, selector }
}

/** The URL a navigation ended up at. */
function readNavigate(
  plan: TestPlan,
  outcomes: readonly ActionOutcome[],
  index: number,
): { ok: true; finalUrl: string } | { ok: false; reason: string } {
  const view = stepView(plan, outcomes, index)
  if (!view.ok) return view

  if (view.outcome.status !== 'ok') {
    return { ok: false, reason: `step ${index} did not navigate: ${view.outcome.reason}` }
  }

  if (view.outcome.result.type !== 'navigate') {
    return { ok: false, reason: `step ${index} was not a navigation` }
  }

  return { ok: true, finalUrl: view.outcome.result.finalUrl }
}

/**
 * The amount in a piece of text.
 *
 * The shop writes `฿1,520` and `฿53.90`, so the thousands separator is part
 * of the number and not part of the text around it. A text with no number in
 * it is not an amount, and the check that wanted one says so rather than
 * reading zero out of nothing.
 */
export function parseAmount(text: string): number | undefined {
  const match = /-?\d[\d,]*(?:\.\d+)?/.exec(text)
  if (match === null) return undefined

  const value = Number(match[0].replace(/,/g, ''))
  return Number.isFinite(value) ? value : undefined
}

/** An amount, the way the shop writes it. */
function formatAmount(value: number): string {
  const negative = value < 0
  const [whole = '0', cents = '00'] = Math.abs(value).toFixed(2).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${negative ? '-' : ''}฿${grouped}.${cents}`
}

/** A piece of text, quoted. */
function quote(text: string): string {
  return `"${text}"`
}

/** A verdict that has no answer, and says why. */
function inconclusive(reason: string): { verdict: CheckVerdict; evidenceCount: number } {
  return { verdict: { verdict: 'inconclusive', reason }, evidenceCount: 0 }
}
