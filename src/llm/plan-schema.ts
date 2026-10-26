import { z } from 'zod'

import { ACTION_TYPES, parseAction, type Action, type ActionType } from '@/domain/actions/action-schema'
import { riskFloor, type RiskClass, type TestPlan } from '@/domain/plans/plan'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { PLAN_CHECK_KINDS, PlanCheckSchema, type PlanCheckKind } from '@/domain/verification/checks'

/**
 * The shape of a model's answer, and how it becomes a plan.
 *
 * ## Why the model's shape is not the plan's shape
 *
 * The project's own schemas are **discriminated unions**: an action is one of
 * eleven shapes, a check is one of seven, and each shape has exactly the
 * fields it needs and no others. That is the right shape for *this* project,
 * because a plan is code and code should say what it means.
 *
 * It is the wrong shape to hand to a model over the wire. A union of eleven
 * objects is a schema the model has to get exactly right in one shot, and a
 * single field in the wrong branch turns the whole answer into a refusal.
 * So the model is asked for a **flat** answer — one object per step, with
 * every field it could possibly need, all optional but the ones that matter —
 * and this module turns that flat answer into real actions and real checks,
 * one at a time, and lets the project's own strict schemas have the last word.
 *
 * The consequence is the rule this module exists to keep:
 *
 * > **A wrong combination is refused, not repaired.**
 *
 * If the model writes a `click` with a `url` on it, or a `text_is` check
 * with an `amount` on it, the plan is refused and the reason is said. The
 * model is not second-guessed and the plan is not tidied up: a plan that
 * says "click this, and also go there" is a plan nobody can show to a person
 * and call it what it is.
 *
 * ## Two schemas, on purpose
 *
 * The **wire** schema is what the API is told to enforce, and it is
 * deliberately plain: types, enums and required fields, and nothing else. The
 * **strict** schema is what this module validates the answer against, and it
 * carries the detail — a non-empty reason, a step index that is a whole
 * number, a sign that is `1` or `-1`.
 *
 * The split is not fussiness. The API enforces the schema the SDK generates
 * from our Zod object, and a JSON Schema keyword the API does not accept
 * would fail the **whole request** with a 400 — and this path cannot be
 * tested against the real API from this machine, because there is no key
 * here. So the schema that crosses the wire is the one that asks for the
 * least, and the detail is checked on this side where a failure is a
 * sentence rather than an HTTP status.
 */

/** The fields each action takes, and nothing else. */
const ACTION_FIELDS: Record<ActionType, readonly string[]> = {
  navigate: ['url'],
  click: ['selector'],
  fill: ['selector', 'text'],
  select: ['selector', 'value'],
  read_text: ['selector'],
  screenshot: ['label'],
  wait_for: ['selector', 'timeoutMs'],
  read_console: ['level'],
  read_response: ['of'],
  read_source: ['contains', 'maxLength'],
  read_cookies: ['domain'],
}

/** The fields each check takes, and nothing else. */
const CHECK_FIELDS: Record<PlanCheckKind, readonly string[]> = {
  amounts_match: ['terms', 'total', 'tolerance'],
  text_is: ['step', 'text'],
  text_contains: ['step', 'text'],
  text_lacks: ['step', 'text'],
  amount_is: ['step', 'amount', 'tolerance'],
  url_is: ['step', 'url'],
  element_present: ['step'],
  header_present: ['step', 'header'],
  header_absent: ['step', 'header'],
  status_is: ['step', 'status'],
  location_within_origin: ['step', 'origin'],
  cookie_secure_on_https: ['step'],
  cookie_flagged: ['step', 'cookie', 'flag'],
  cookie_samesite: ['step', 'cookie', 'sameSite'],
  source_lacks: ['step', 'text'],
}

/** The risk classes, least to most. */
const RISK_ORDER: readonly RiskClass[] = ['read', 'write', 'destructive']

/**
 * The step, as the model is asked to write it.
 *
 * Flat on purpose — see the note at the top. `why` is required because a plan
 * is shown to a person before it runs (D-035), and a step with no reason is a
 * step nobody can approve.
 */
export const ModelStepWireSchema = z
  .object({
    /** Which action this step is. */
    type: z.enum(ACTION_TYPES),
    /** `navigate` */
    url: z.string().optional(),
    /** `click`, `fill`, `select`, `read_text`, `wait_for` */
    selector: z.string().optional(),
    /** `fill` */
    text: z.string().optional(),
    /** `select` */
    value: z.string().optional(),
    /** `screenshot` */
    label: z.string().optional(),
    /** `wait_for` */
    timeoutMs: z.number().optional(),
    /** `read_console` */
    level: z.enum(['error', 'warning', 'info']).optional(),
    /** `read_response` */
    of: z.enum(['last', 'navigation']).optional(),
    /** `read_source` */
    contains: z.string().optional(),
    /** `read_source` */
    maxLength: z.number().optional(),
    /** Why the step is there. */
    why: z.string(),
    /** What the step may do to the target. */
    risk: z.enum(['read', 'write', 'destructive']).optional(),
  })
  .strict()

/** The check, as the model is asked to write it. */
export const ModelCheckWireSchema = z
  .object({
    /** Which kind of check this is. */
    kind: z.enum(PLAN_CHECK_KINDS),
    /** The step it is about. The first step is 0. */
    step: z.number().optional(),
    /** `text_is`, `text_contains`, `text_lacks` */
    text: z.string().optional(),
    /** `amount_is` */
    amount: z.number().optional(),
    /** `url_is` */
    url: z.string().optional(),
    /** `amounts_match` */
    terms: z
      .array(
        z
          .object({
            /** The step that printed this line. */
            step: z.number(),
            /** 1 to add it, -1 to take it away. */
            sign: z.number(),
          })
          .strict(),
      )
      .optional(),
    /** `amounts_match` — the step that printed the total. */
    total: z.number().optional(),
    /** How much two amounts may differ and still be "the same". */
    tolerance: z.number().optional(),
    /** `header_present`, `header_absent` */
    header: z.string().optional(),
    /** `status_is` */
    status: z.number().optional(),
    /** `location_within_origin` */
    origin: z.string().optional(),
    /** `cookie_flagged`, `cookie_samesite` */
    cookie: z.string().optional(),
    /** `cookie_flagged` */
    flag: z.enum(['HttpOnly', 'Secure']).optional(),
    /** `cookie_samesite` */
    sameSite: z.enum(['Lax', 'Strict', 'None']).optional(),
  })
  .strict()

/** The whole answer, as the model is asked to write it. */
export const ModelPlanWireSchema = z
  .object({
    /** The steps, in order. */
    steps: z.array(ModelStepWireSchema),
    /** What the plan expects to find. */
    checks: z.array(ModelCheckWireSchema),
  })
  .strict()

export type ModelStepWire = z.infer<typeof ModelStepWireSchema>
export type ModelCheckWire = z.infer<typeof ModelCheckWireSchema>

/** What the mapping decided. */
export type ModelPlanMapping =
  | {
      ok: true
      /** The plan, whole. */
      plan: TestPlan
      /** What had to be filled in to make the plan whole. */
      repaired: readonly string[]
    }
  | {
      ok: false
      /** Why, in words a person can be shown. */
      reason: string
    }

/**
 * Turn a model's answer into a plan.
 *
 * The plan goes through the project's own validator at the end, so the last
 * word belongs to `parseTestPlan` — the same validator every other plan in
 * this project goes through, and the one the gate will meet again before the
 * run.
 */
export function modelPlanToPlan(
  input: unknown,
  context: { missionId: string; target: TargetDeclaration },
): ModelPlanMapping {
  const wire = ModelPlanWireSchema.safeParse(input)
  if (!wire.success) {
    return {
      ok: false,
      reason: `the answer is not a plan: ${wire.error.issues
        .map((issue) => `${issue.path.join('.') || '(the answer itself)'} ${issue.message}`)
        .join('; ')}`,
    }
  }

  const repaired: string[] = []
  const steps: { action: Action; risk: RiskClass; why: string }[] = []

  for (const [index, candidate] of wire.data.steps.entries()) {
    const built = buildModelStep(candidate, index, repaired)
    if (!built.ok) return { ok: false, reason: built.reason }
    steps.push(built.step)
  }

  const checks: unknown[] = []
  for (const [index, candidate] of wire.data.checks.entries()) {
    const built = buildModelCheck(candidate, index)
    if (!built.ok) return { ok: false, reason: built.reason }
    checks.push(built.check)
  }

  const validation = parseTestPlan({
    missionId: context.missionId,
    target: context.target,
    steps,
    checks,
  })

  if (!validation.ok) {
    return { ok: false, reason: `the plan is not a plan the runner can run: ${validation.reason}` }
  }

  return { ok: true, plan: validation.plan, repaired }
}

/**
 * One step: its action, its risk, and its reason.
 *
 * Exported because the **suggestion** path needs exactly these rules
 * (M3-T4): a suggestion's steps are the same permitted actions, with the same
 * risk floor and the same refusal of a step that understates itself. One
 * implementation, so the two paths cannot drift apart.
 */
export function buildModelStep(
  candidate: ModelStepWire,
  index: number,
  repaired: string[],
): { ok: true; step: { action: Action; risk: RiskClass; why: string } } | { ok: false; reason: string } {
  const allowed = ACTION_FIELDS[candidate.type]

  const stray = Object.keys(candidate).filter(
    (key) => key !== 'type' && key !== 'why' && key !== 'risk' && !allowed.includes(key),
  )
  if (stray.length > 0) {
    return {
      ok: false,
      reason: `step ${index} is a "${candidate.type}", and it carries ${stray.map((key) => `"${key}"`).join(' and ')}, which that action does not have`,
    }
  }

  const action: Record<string, unknown> = { type: candidate.type }
  for (const key of allowed) {
    const value = candidate[key as keyof ModelStepWire]
    if (value !== undefined) action[key] = value
  }

  const parsed = parseAction(action)
  if (!parsed.ok) {
    return { ok: false, reason: `step ${index}: ${parsed.reason}` }
  }

  const floor = riskFloor(parsed.action)

  let risk: RiskClass
  if (candidate.risk === undefined) {
    // The repair, and the only one: an omission is filled in with the least
    // the action can carry. Never less (D-043).
    risk = floor
    repaired.push(
      `step ${index} had no risk class, so it was given the least its action can carry ("${risk}")`,
    )
  } else if (RISK_ORDER.indexOf(candidate.risk) < RISK_ORDER.indexOf(floor)) {
    return {
      ok: false,
      reason: `step ${index} is a "${candidate.type}", which may change the target's state, but the model calls it "${candidate.risk}"`,
    }
  } else if (candidate.risk === 'destructive') {
    return {
      ok: false,
      reason: `step ${index} asks for a destructive step, and destructive steps are not authorised by a plan a model wrote`,
    }
  } else {
    risk = candidate.risk
  }

  const why = candidate.why.trim()
  if (why === '') {
    return { ok: false, reason: `step ${index} has no reason, and a step nobody can read is not one to approve` }
  }

  return { ok: true, step: { action: parsed.action, risk, why } }
}

/**
 * One check: what the plan expects, and where.
 *
 * Exported for the same reason as `buildModelStep`: a suggestion's checks are
 * the project's checks, judged by the project's rules.
 */
export function buildModelCheck(
  candidate: ModelCheckWire,
  index: number,
): { ok: true; check: unknown } | { ok: false; reason: string } {
  const allowed = CHECK_FIELDS[candidate.kind]

  const stray = Object.keys(candidate).filter((key) => key !== 'kind' && !allowed.includes(key))
  if (stray.length > 0) {
    return {
      ok: false,
      reason: `check ${index} is a "${candidate.kind}", and it carries ${stray.map((key) => `"${key}"`).join(' and ')}, which that kind does not have`,
    }
  }

  const check: Record<string, unknown> = { kind: candidate.kind }
  for (const key of allowed) {
    const value = candidate[key as keyof ModelCheckWire]
    if (value !== undefined) check[key] = value
  }

  if (candidate.kind === 'amounts_match' && Array.isArray(check['terms'])) {
    const terms = check['terms'] as { step: number; sign: number }[]
    for (const term of terms) {
      if (term.sign !== 1 && term.sign !== -1) {
        return {
          ok: false,
          reason: `check ${index} has a term with the sign ${term.sign}, and a term is either added (1) or taken away (-1)`,
        }
      }
    }
  }

  const parsed = PlanCheckSchema.safeParse(check)
  if (!parsed.success) {
    return {
      ok: false,
      reason: `check ${index} (${candidate.kind}) is not valid: ${parsed.error.issues
        .map((issue) => `${issue.path.join('.') || '(the check itself)'} ${issue.message}`)
        .join('; ')}`,
    }
  }

  return { ok: true, check: parsed.data }
}
