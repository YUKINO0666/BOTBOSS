import { parseAction } from '@/domain/actions/action-schema'
import { riskFloor, type PlanStep, type RiskClass, type TestPlan } from '@/domain/plans/plan'
import type { PathPolicy } from '@/domain/targets/allowlist'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { CHECK_NEEDS, PLAN_CHECK_KINDS, PlanCheckSchema, type PlanCheck } from '@/domain/verification/checks'

/**
 * A plan, validated.
 *
 * M3-T3 says it plainly:
 *
 * > Planner → validated plan (steps + expected assertions + risk class);
 * > invalid plans rejected and repaired, never executed raw.
 *
 * Until now a plan was a TypeScript literal, so the compiler checked it — and
 * a plan that arrives from anywhere else (a planner, a model, a file) was
 * checked by nothing at all. That is a real hole rather than a hypothetical
 * one: **the verifier's `switch` on a check's kind has no default**, so a
 * check of a kind nobody wrote reaches it and the verification stage *throws*
 * instead of refusing. A plan nobody can understand has to be refused, loudly,
 * before anything runs.
 *
 * So a whole plan is validated here, in one place: the target, the steps with
 * their risk and their reason, and the checks. Every object is `.strict()`,
 * so nothing can ride along with a valid field — the same rule the action
 * schema has (M2-T1).
 *
 * **What is rejected, and what is repaired.**
 *
 * *Rejected* — the plan is refused and nothing runs:
 * - a step that is not one of the permitted actions;
 * - a check of a kind nobody wrote;
 * - a check about a step the plan does not have;
 * - a check about a step that could **never** answer it — a text check about a
 *   step that navigates, a URL check about a step that reads. The verifier
 *   would call those `inconclusive`, which is honest but quiet; a plan that can
 *   never be judged should be refused while it can still be fixed.
 *
 * *Repaired* — the plan is made whole, and what was filled in is said:
 * - a step with **no risk class** gets the **action's own floor**, the least it
 *   can carry. A click is a write whatever a plan says, so an omitted risk
 *   can only ever be filled in upwards, never downwards;
 * - a check with no sign and no tolerance gets the defaults its schema already
 *   defines (added, one cent).
 *
 * Everything else is the **gate's** business, not this module's: whether the
 * plan was confirmed, whether a step's reason is good enough, whether
 * anything destructive is allowed (D-035). This module answers one question —
 * *is this a plan the runner can run?* — and the gate answers the other one.
 */

/** The fields a plan has, and nothing else. */
const PLAN_FIELDS: readonly string[] = [
  'missionId',
  'target',
  'steps',
  'checks',
  'authorisesDestructive',
  'itemId',
]

/** The fields a step has, and nothing else. */
const STEP_FIELDS: readonly string[] = ['action', 'risk', 'why']

/** What the validation decided. */
export type PlanValidation =
  | {
      ok: true
      /** The plan, whole. */
      plan: TestPlan
      /**
       * What had to be filled in to make the plan whole, in words.
       *
       * Empty when the plan was already complete. A plan that needed repair
       * is a plan that has to be repaired **before it is shown for approval**:
       * the confirmation is bound to a digest of the plan, so a plan that
       * changes after the approval does not run.
       */
      repaired: readonly string[]
    }
  | {
      ok: false
      code: 'INVALID_PLAN'
      /** Why, in words a planner can be shown. */
      reason: string
    }

/**
 * Validate a whole plan.
 *
 * Returns a result rather than throwing: a plan that is wrong is a **plan**
 * problem, and the runner reports it as such — it never guesses what was
 * meant, and it never executes the nearest thing it recognises.
 */
export function parseTestPlan(input: unknown): PlanValidation {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return {
      ok: false,
      code: 'INVALID_PLAN',
      reason: `a plan must be an object, not ${describe(input)}`,
    }
  }

  const raw = input as Record<string, unknown>

  const extra = Object.keys(raw).filter((key) => !PLAN_FIELDS.includes(key))
  if (extra.length > 0) {
    return {
      ok: false,
      code: 'INVALID_PLAN',
      reason: `the plan carries ${extra.map(quoteKey).join(' and ')}, which a plan does not have`,
    }
  }

  const missionId = raw.missionId
  if (typeof missionId !== 'string' || missionId.trim() === '') {
    return {
      ok: false,
      code: 'INVALID_PLAN',
      reason: 'the plan does not say which mission it is for',
    }
  }

  const target = parseTarget(raw.target)
  if (!target.ok) return { ok: false, code: 'INVALID_PLAN', reason: target.reason }

  if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
    return { ok: false, code: 'INVALID_PLAN', reason: 'the plan has no steps' }
  }

  const repaired: string[] = []
  const steps: PlanStep[] = []
  for (const [index, candidate] of raw.steps.entries()) {
    const step = parseStep(candidate, index, repaired)
    if (!step.ok) return { ok: false, code: 'INVALID_PLAN', reason: step.reason }
    steps.push(step.step)
  }

  if (!Array.isArray(raw.checks)) {
    return {
      ok: false,
      code: 'INVALID_PLAN',
      reason: 'the plan does not say what it expects to find',
    }
  }

  const checks: PlanCheck[] = []
  for (const [index, candidate] of raw.checks.entries()) {
    const check = parseCheck(candidate, index)
    if (!check.ok) return { ok: false, code: 'INVALID_PLAN', reason: check.reason }
    checks.push(check.check)
  }

  const answerable = checkAnswerability(checks, steps)
  if (!answerable.ok) return { ok: false, code: 'INVALID_PLAN', reason: answerable.reason }

  const destructive = raw.authorisesDestructive
  if (destructive !== undefined && typeof destructive !== 'boolean') {
    return {
      ok: false,
      code: 'INVALID_PLAN',
      reason: 'the plan says whether it may destroy something, and it must say yes or no',
    }
  }

  // **The item the run carries** (M9-T14, D-073 §3). It is an **id** — the
  // item's own name, looked up by the server — and the schema does not ask
  // whether the catalogue has it: that is the equip rule's business
  // (`src/domain/rogue/item/inventory.ts`), and a plan that is checked here
  // for an item nobody knows would be a second answer to the same question.
  //
  // What the schema does say is that it is **one name**: a plan cannot carry
  // two items, because the plan's own shape has one field for it.
  const itemId = raw.itemId
  if (itemId !== undefined && (typeof itemId !== 'string' || itemId.trim() === '')) {
    return {
      ok: false,
      code: 'INVALID_PLAN',
      reason: 'the plan names an item to carry, and a name cannot be empty',
    }
  }

  return {
    ok: true,
    plan: {
      missionId,
      target: target.target,
      steps,
      checks,
      ...(destructive === undefined ? {} : { authorisesDestructive: destructive }),
      ...(itemId === undefined ? {} : { itemId }),
    },
    repaired,
  }
}

/** Where a run may go, and which of the target's pages it may touch. */
function parseTarget(
  input: unknown,
): { ok: true; target: TargetDeclaration } | { ok: false; reason: string } {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, reason: `the plan's target is not a target, but ${describe(input)}` }
  }

  const raw = input as Record<string, unknown>

  const extra = Object.keys(raw).filter((key) => !['origin', 'addresses', 'paths'].includes(key))
  if (extra.length > 0) {
    return {
      ok: false,
      reason: `the target carries ${extra.map(quoteKey).join(' and ')}, which a target does not have`,
    }
  }

  const origin = raw.origin
  if (typeof origin !== 'string' || origin.trim() === '') {
    return { ok: false, reason: 'the target does not say where it is' }
  }

  let parsed: URL
  try {
    parsed = new URL(origin)
  } catch {
    return { ok: false, reason: `the target's origin ${quote(origin)} is not a URL` }
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      reason: `the target's origin ${quote(origin)} is a ${parsed.protocol} URL, and a run may only be sent to http or https`,
    }
  }

  const addresses = raw.addresses
  if (!Array.isArray(addresses) || addresses.length === 0) {
    return { ok: false, reason: 'the target does not say which addresses it lives at' }
  }
  if (!addresses.every((address) => typeof address === 'string' && address.trim() !== '')) {
    return { ok: false, reason: 'the target names an address that is not an address' }
  }

  const paths = parsePaths(raw.paths)
  if (!paths.ok) return { ok: false, reason: paths.reason }

  return {
    ok: true,
    target: {
      origin,
      addresses: addresses as readonly string[],
      paths: paths.policy,
    },
  }
}

/** Which of the target's own pages a run may touch. */
function parsePaths(input: unknown): { ok: true; policy: PathPolicy } | { ok: false; reason: string } {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, reason: `the target's path policy is not a policy, but ${describe(input)}` }
  }

  const raw = input as Record<string, unknown>

  const extra = Object.keys(raw).filter((key) => !['allowed', 'collections'].includes(key))
  if (extra.length > 0) {
    return {
      ok: false,
      reason: `the target's path policy carries ${extra.map(quoteKey).join(' and ')}, which a path policy does not have`,
    }
  }

  const allowed = raw.allowed
  if (!Array.isArray(allowed) || !allowed.every((path) => typeof path === 'string')) {
    return { ok: false, reason: 'the target does not say which of its own pages a run may touch' }
  }

  const collectionsRaw = raw.collections
  if (collectionsRaw === undefined) {
    return { ok: true, policy: { allowed: allowed as readonly string[] } }
  }

  if (!Array.isArray(collectionsRaw)) {
    return { ok: false, reason: 'the target lists its collections in a way that is not a list' }
  }

  const collections: { prefix: string; ids: readonly string[] }[] = []
  for (const [index, candidate] of collectionsRaw.entries()) {
    if (typeof candidate !== 'object' || candidate === null || Array.isArray(candidate)) {
      return { ok: false, reason: `collection ${index + 1} is not a collection` }
    }
    const entry = candidate as Record<string, unknown>
    if (typeof entry.prefix !== 'string' || entry.prefix.trim() === '') {
      return { ok: false, reason: `collection ${index + 1} does not say which paths it covers` }
    }
    if (!Array.isArray(entry.ids) || !entry.ids.every((id) => typeof id === 'string')) {
      return { ok: false, reason: `collection ${index + 1} does not say which ids it holds` }
    }
    collections.push({ prefix: entry.prefix, ids: entry.ids as readonly string[] })
  }

  return { ok: true, policy: { allowed: allowed as readonly string[], collections } }
}

/** One step: what it does, how risky it is, and why it is there. */
function parseStep(
  input: unknown,
  index: number,
  repaired: string[],
): { ok: true; step: PlanStep } | { ok: false; reason: string } {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, reason: `step ${index} is not a step, but ${describe(input)}` }
  }

  const raw = input as Record<string, unknown>

  const extra = Object.keys(raw).filter((key) => !STEP_FIELDS.includes(key))
  if (extra.length > 0) {
    return {
      ok: false,
      reason: `step ${index} carries ${extra.map(quoteKey).join(' and ')}, which a step does not have`,
    }
  }

  const action = parseAction(raw.action)
  if (!action.ok) {
    return { ok: false, reason: `step ${index}: ${action.reason}` }
  }

  let risk: RiskClass
  if (raw.risk === undefined) {
    // The repair: the least the action can carry. Never less.
    risk = riskFloor(action.action)
    repaired.push(
      `step ${index} had no risk class, so it was given the least its action can carry ("${risk}")`,
    )
  } else if (raw.risk === 'read' || raw.risk === 'write' || raw.risk === 'destructive') {
    risk = raw.risk
  } else {
    return {
      ok: false,
      reason: `step ${index} calls its risk ${quote(String(raw.risk))}, and a step's risk is "read", "write" or "destructive"`,
    }
  }

  const why = raw.why
  if (why !== undefined && typeof why !== 'string') {
    return { ok: false, reason: `step ${index} says why it is there, and it must be words` }
  }

  return {
    ok: true,
    step: {
      action: action.action,
      risk,
      ...(why === undefined ? {} : { why }),
    },
  }
}

/** One check: what the plan expects to find, and where. */
function parseCheck(
  input: unknown,
  index: number,
): { ok: true; check: PlanCheck } | { ok: false; reason: string } {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, reason: `check ${index} is not a check, but ${describe(input)}` }
  }

  const raw = input as Record<string, unknown>

  const kind = raw.kind
  if (typeof kind !== 'string') {
    return { ok: false, reason: `check ${index} does not say what kind of check it is` }
  }

  if (!(PLAN_CHECK_KINDS as readonly string[]).includes(kind)) {
    return {
      ok: false,
      reason: `check ${index} is a ${quote(kind)}, and the permitted checks are ${PLAN_CHECK_KINDS.join(', ')}`,
    }
  }

  const parsed = PlanCheckSchema.safeParse(raw)
  if (!parsed.success) {
    return {
      ok: false,
      reason: `check ${index} (${kind}) is not valid: ${parsed.error.issues
        .map((issue) => `${issue.path.join('.') || '(the check itself)'} ${issue.message}`)
        .join('; ')}`,
    }
  }

  return { ok: true, check: parsed.data }
}

/**
 * Every check has to be about a step that exists, **and** about a step that
 * could answer it.
 *
 * The second half is the one that matters. The verifier reads a check's
 * answer out of the step's outcome: a text check needs a step that read, and
 * a URL check needs a step that navigated. A check about the wrong kind of
 * step can never be judged — the verifier would say `inconclusive`, which is
 * true and useless, and a run would end `inconclusive` over a plan that
 * nobody can fix by running it again.
 *
 * It is refused here instead, while the plan can still be fixed.
 */
function checkAnswerability(
  checks: readonly PlanCheck[],
  steps: readonly PlanStep[],
): { ok: true } | { ok: false; reason: string } {
  for (const [index, check] of checks.entries()) {
    // The table says which kind of step could answer this kind of check.
    const needs = CHECK_NEEDS[check.kind]

    for (const stepIndex of stepsOf(check)) {
      const step = steps[stepIndex]
      if (step === undefined) {
        return {
          ok: false,
          reason: `check ${index} is about step ${stepIndex}, and the plan has ${steps.length} step${steps.length === 1 ? '' : 's'}`,
        }
      }

      if (step.action.type !== needs.action) {
        return {
          ok: false,
          reason: `check ${index} is about step ${stepIndex}, but that step ${describeAction(step.action.type)} — ${needs.because}`,
        }
      }

      if (
        needs.wholeDocument === true &&
        step.action.type === 'read_source' &&
        step.action.contains !== undefined
      ) {
        return {
          ok: false,
          reason: `check ${index} is about step ${stepIndex}, but that step reads the document around a needle — the excerpts around a needle cannot say what the document does not contain`,
        }
      }
    }
  }

  return { ok: true }
}

/** The steps a check is about. */
function stepsOf(check: PlanCheck): readonly number[] {
  if (check.kind === 'amounts_match') {
    return [...check.terms.map((term) => term.step), check.total]
  }
  return [check.step]
}

/** What a step's action does, in words a reason can use. */
function describeAction(type: string): string {
  switch (type) {
    case 'navigate':
      return 'navigates'
    case 'click':
      return 'clicks'
    case 'fill':
      return 'fills a field'
    case 'select':
      return 'chooses an option'
    case 'read_text':
      return 'reads'
    case 'screenshot':
      return 'takes a picture'
    case 'wait_for':
      return 'waits'
    case 'read_console':
      return 'reads the console'
    case 'read_response':
      return 'reads the response'
    case 'read_source':
      return 'reads the source'
    case 'read_cookies':
      return 'reads the cookies'
    default:
      return `does ${quote(type)}`
  }
}

/** A value, named. */
function describe(input: unknown): string {
  if (input === null) return 'null'
  if (Array.isArray(input)) return 'a list'
  return `a ${typeof input}`
}

/** A key, named. */
function quoteKey(key: string): string {
  return `"${key}"`
}

/** A value, quoted. */
function quote(value: string): string {
  return `"${value}"`
}
