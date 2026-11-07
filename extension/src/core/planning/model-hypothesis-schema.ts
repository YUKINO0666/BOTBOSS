import { z } from 'zod'

import type { DiffSummary } from '../git/diff-reader'
import type { ImpactAnalysis } from '../impact/radius'

import type { TestPlan } from './scripted-planner'

/**
 * The risk hypotheses (E3-T3), and how a model's answer becomes them.
 *
 * > **Ranked risk hypotheses**; each carries a **reason**, an **evidence
 * > reference** into the diff, and an explicit list of **unknowns**.
 *
 * ## What a hypothesis is, and what it is not
 *
 * **A hypothesis is a guess about what could break. It is never a finding.**
 *
 * The spec says it plainly (FR-03, G3): *a hypothesis is never presented as a
 * finding*, and *where the reason is a guess, the report says that it is a
 * guess*. So the shape here has **no status**, **no severity** and **no
 * classification** — there is nothing here that could be filed as a defect,
 * because a defect is something the tool *established* and a hypothesis is
 * something the model *proposes*.
 *
 * The three things a hypothesis must carry are the three things a reader needs
 * in order to check it:
 *
 * - **the reason** — the model's own words, saying why this could break;
 * - **the evidence reference** — **a file that really changed**, checked here
 *   against the diff, so a hypothesis cannot point at a file the extension
 *   never saw;
 * - **the unknowns** — what the model says it does not know.
 *
 * ## The three rules this module keeps
 *
 * 1. **The evidence reference points into the diff.** A path that is not among
 *    the changed files is refused, and so is a symbol that is not among that
 *    file's changed-line declarations. A hypothesis that points at nothing is
 *    not a hypothesis.
 * 2. **The unknowns may not hide what the radius could not say.** When the
 *    radius could not be computed for the file a hypothesis points at, the
 *    hypothesis must say what it does not know — and the report then reads it
 *    as a **guess**, because the tool could not measure the ground it stands
 *    on.
 * 3. **A wrong combination is refused, not repaired.** The same rule the
 *    plan's mapping keeps (D-043): the model is not second-guessed and the
 *    list is not tidied up.
 *
 * ## The rank is the model's order
 *
 * **The model ranks them by writing them in order.** The code numbers them
 * from one — the plan numbers its own steps the same way — so a rank is
 * never a number the model invented.
 */

/** The evidence a hypothesis points at, as the model is asked to write it. */
export const ModelHypothesisEvidenceWireSchema = z
  .object({
    /** The path of a file that really changed — one of the paths below. */
    path: z.string(),
    /** One of the declarations among that file's changed lines, when there is one. */
    symbol: z.string().optional(),
  })
  .strict()

/** One hypothesis, as the model is asked to write it. */
export const ModelHypothesisWireSchema = z
  .object({
    /** Why this could break, in terms of this change. */
    reason: z.string(),
    /** Where in the diff the claim comes from. */
    evidence: ModelHypothesisEvidenceWireSchema,
    /** What the model does not know. */
    unknowns: z.array(z.string()),
    /** The step that would show it, when the plan has one. */
    addresses: z.string().optional(),
  })
  .strict()

/** The whole answer, as the model is asked to write it. */
export const ModelHypothesesWireSchema = z
  .object({
    /** The hypotheses, most dangerous first. */
    hypotheses: z.array(ModelHypothesisWireSchema),
  })
  .strict()

/** One hypothesis, as the tool holds it. */
export type RiskHypothesis = {
  /** Its place in the list, counting from one — the model's own order. */
  readonly rank: number
  /** Why it could break — the model's own words. */
  readonly reason: string
  /** The file that really changed and that the hypothesis points at. */
  readonly evidencePath: string
  /** The declaration among that file's changed lines, when one was named. */
  readonly evidenceSymbol?: string
  /** What the model does not know — the model's own words. */
  readonly unknowns: readonly string[]
  /** The step that would show it, when the model named one. */
  readonly addressesStepId?: string
  /**
   * **Was the radius measured for the file this points at?**
   *
   * **The fact, not the model's opinion of it** — and it is what tells a
   * reader whether the reason is anchored in a measurement or is a guess
   * (G3). A radius that was not computed leaves the reason standing on the
   * model's word alone.
   */
  readonly radiusMeasured: boolean
}

/** What the mapping decided. */
export type HypothesisMapping =
  | {
      ok: true
      /** The hypotheses, ranked, and whole. */
      hypotheses: readonly RiskHypothesis[]
    }
  | {
      ok: false
      /** Why, in words a person can be shown. */
      reason: string
    }

/**
 * Turn a model's answer into risk hypotheses.
 *
 * **Nothing is invented here.** Every field comes from the answer or from the
 * diff the extension read — the only thing this module computes is the rank
 * and the fact of whether the radius was measured, and both of those are
 * facts rather than opinions.
 */
export function modelHypothesesToHypotheses(
  input: unknown,
  context: {
    /** The change, as the extension read it. */
    readonly diff: DiffSummary
    /** The blast radius, measured by pure code. */
    readonly impact: ImpactAnalysis
    /** The plan the hypotheses may point at. */
    readonly plan: TestPlan
  },
): HypothesisMapping {
  const wire = ModelHypothesesWireSchema.safeParse(input)
  if (!wire.success) {
    return {
      ok: false,
      reason: `the answer is not a set of risk hypotheses: ${wire.error.issues
        .map((issue) => `${issue.path.join('.') || '(the answer itself)'} ${issue.message}`)
        .join('; ')}`,
    }
  }

  if (wire.data.hypotheses.length === 0) {
    return {
      ok: false,
      reason:
        'the model named no risk hypothesis, and this tool does not report that nothing is wrong — the blast radius already says what the change reaches, and a list with nothing in it is not a list',
    }
  }

  const changedPaths = new Set(context.diff.files.map((file) => file.path))
  const symbolsByPath = new Map(
    context.diff.files.map((file) => [file.path, file.symbols] as const),
  )
  const stepIds = new Set(context.plan.steps.map((step) => step.id))
  const seenEvidence = new Set<string>()

  const hypotheses: RiskHypothesis[] = []

  for (const [index, candidate] of wire.data.hypotheses.entries()) {
    const reason = candidate.reason.trim()
    if (reason === '') {
      return {
        ok: false,
        reason: `hypothesis ${index + 1} has no reason, and a guess nobody can read is not one to act on`,
      }
    }

    const path = candidate.evidence.path.trim()
    if (path === '') {
      return {
        ok: false,
        reason: `hypothesis ${index + 1} names no file, and a hypothesis that points at nothing is not a hypothesis`,
      }
    }
    if (!changedPaths.has(path)) {
      return {
        ok: false,
        reason: `hypothesis ${index + 1} points at "${path}", and that file did not change — a hypothesis points into the diff`,
      }
    }

    const symbol = candidate.evidence.symbol?.trim()
    if (symbol !== undefined && symbol !== '') {
      const symbols = symbolsByPath.get(path) ?? []
      if (!symbols.includes(symbol)) {
        return {
          ok: false,
          reason: `hypothesis ${index + 1} points at "${symbol}" in "${path}", and that declaration is not among the changed lines of that file`,
        }
      }
    }

    const unknowns: string[] = []
    for (const unknown of candidate.unknowns) {
      const text = unknown.trim()
      if (text === '') {
        return {
          ok: false,
          reason: `hypothesis ${index + 1} lists an unknown with nothing in it, and a blank line is not a thing it does not know`,
        }
      }
      unknowns.push(text)
    }

    // **The rule that keeps the unknowns honest.**
    //
    // The radius could not say anything about this file — so the ground under
    // the reason was never measured — and the hypothesis claims to know
    // everything. That is the one thing a hypothesis may not do.
    if (!radiusWasMeasured(context.impact, path) && unknowns.length === 0) {
      return {
        ok: false,
        reason: `hypothesis ${index + 1} points at "${path}", the blast radius was not measured for that file, and the hypothesis says it does not know nothing — a claim the tool could not measure must say what it does not know`,
      }
    }

    const addresses = candidate.addresses?.trim()
    if (addresses !== undefined && addresses !== '' && !stepIds.has(addresses)) {
      return {
        ok: false,
        reason: `hypothesis ${index + 1} points at the step "${addresses}", and the plan has no such step`,
      }
    }

    const reference = `${path}#${symbol ?? ''}`
    if (seenEvidence.has(reference)) {
      return {
        ok: false,
        reason: `hypothesis ${index + 1} points at the same place as an earlier one, and one claim about one place is one hypothesis`,
      }
    }
    seenEvidence.add(reference)

    hypotheses.push({
      rank: hypotheses.length + 1,
      reason,
      evidencePath: path,
      ...(symbol === undefined || symbol === '' ? {} : { evidenceSymbol: symbol }),
      unknowns,
      ...(addresses === undefined || addresses === '' ? {} : { addressesStepId: addresses }),
      radiusMeasured: radiusWasMeasured(context.impact, path),
    })
  }

  return { ok: true, hypotheses }
}

/**
 * Was the radius measured for this file?
 *
 * **A file the analysis never heard of was not measured.** So the answer is
 * `false` for a path that is not in the analysis at all — and that is the
 * honest answer, because a hypothesis may point at a file the radius could
 * not walk.
 */
export function radiusWasMeasured(impact: ImpactAnalysis, path: string): boolean {
  const changed = impact.changed.find((entry) => entry.path === path)
  if (changed === undefined) return false
  return changed.computed
}
