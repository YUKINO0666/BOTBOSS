import { z } from 'zod'

/**
 * The actions a run may execute.
 *
 * Spec §9 rule 4: the browser runner executes only Zod-validated actions from
 * a fixed set. This module *is* that set — the executor switches on
 * `action.type`, and there is no branch that evaluates anything a plan
 * supplied, so there is no path by which a model or a user reaches
 * JavaScript or shell in the browser context.
 *
 * The property that matters is not "the schema rejects bad input" but "the
 * schema has no door in it". A schema that accepted an `evaluate` action, or
 * an extra `script` key on a `click`, would be a door. Every object below is
 * therefore `.strict()`: an unknown key is an error, not a shrug, so a plan
 * cannot smuggle a payload past the validator by attaching it to an
 * otherwise-valid action.
 *
 * Deliberately framework-free: no Next.js, no Playwright, no I/O.
 */

/**
 * The permitted action types. Nothing outside this list may be executed.
 *
 * The first eight are what a mission needs: *do* things and *see* the page.
 * The last three are what a **vulnerability scan** needs — to see the
 * *response* rather than the rendered page, because most web-hardening
 * findings live in the status code, the headers and the raw source, not in
 * the text a user can read (D-035).
 */
export const ACTION_TYPES = [
  'navigate',
  'click',
  'fill',
  'select',
  'read_text',
  'screenshot',
  'wait_for',
  'read_console',
  'read_response',
  'read_source',
  'read_cookies',
] as const

export type ActionType = (typeof ACTION_TYPES)[number]

/** A CSS selector a plan may act on. Bounded so a plan cannot ship a megabyte. */
const SelectorSchema = z.string().min(1).max(512)

/**
 * Go to a URL.
 *
 * The URL is *shaped* here and *permitted* elsewhere: whether the run may go
 * there is the target guard's question (spec §9 rule 5), and it answers it
 * against the declared target and the navigation allowlist. A URL that passes
 * this schema can still be refused at execution.
 */
const NavigateAction = z
  .object({
    type: z.literal('navigate'),
    url: z.string().min(1).max(2048),
  })
  .strict()

/** Click an element. */
const ClickAction = z
  .object({
    type: z.literal('click'),
    selector: SelectorSchema,
  })
  .strict()

/** Type into a field. */
const FillAction = z
  .object({
    type: z.literal('fill'),
    selector: SelectorSchema,
    text: z.string().max(10_000),
  })
  .strict()

/** Choose an option in a select. */
const SelectAction = z
  .object({
    type: z.literal('select'),
    selector: SelectorSchema,
    value: z.string().max(1000),
  })
  .strict()

/** Read the text of an element. */
const ReadTextAction = z
  .object({
    type: z.literal('read_text'),
    selector: SelectorSchema,
  })
  .strict()

/** Take a screenshot. The label is what the report calls it. */
const ScreenshotAction = z
  .object({
    type: z.literal('screenshot'),
    label: z.string().min(1).max(120).optional(),
  })
  .strict()

/**
 * Wait for something.
 *
 * Exactly one of `selector` (wait for an element) or `timeoutMs` (wait for a
 * fixed time) must be given — a `wait_for` with neither would hang until the
 * wall-clock timeout, which is a plan asking for a delay rather than a
 * condition.
 */
const WaitForAction = z
  .object({
    type: z.literal('wait_for'),
    selector: SelectorSchema.optional(),
    timeoutMs: z.number().int().positive().max(60_000).optional(),
  })
  .strict()
  .refine((a) => a.selector !== undefined || a.timeoutMs !== undefined, {
    message: 'wait_for needs a selector or a timeoutMs',
  })

/** Read the browser console. */
const ReadConsoleAction = z
  .object({
    type: z.literal('read_console'),
    level: z.enum(['error', 'warning', 'info']).optional(),
  })
  .strict()

/**
 * Read a response: its status and its headers.
 *
 * A rendered page cannot tell you that the server sent no
 * `Content-Security-Policy`, or that it answered `200` to a request it should
 * have refused, or that it advertised its version in `Server`. Those are
 * response facts, and a scan that cannot see them is a scan of the words on
 * the page.
 *
 * The headers are redacted before they leave the runner (see
 * `response-evidence.ts`): a `Set-Cookie` keeps its attributes and loses its
 * value.
 */
const ReadResponseAction = z
  .object({
    type: z.literal('read_response'),
    /**
     * Which response to read.
     *
     * `navigation` — the response of the page the browser is on (the default).
     * `last` — the most recent response of any kind, which is a sub-resource
     * when the page fetched something after it loaded.
     */
    of: z.enum(['last', 'navigation']).optional(),
  })
  .strict()

/**
 * Read the page's source.
 *
 * The source is what the *server* sent, before the page's own script changed
 * it — and it is where a reflected payload shows up. A check that needs to
 * know "did my input come back in the page" asks for the source with a
 * `contains` needle, and gets the excerpts rather than the whole document.
 *
 * It is a string, not an evaluation: the runner reads the source, it never
 * runs anything in it (spec §9 rule 4).
 */
const ReadSourceAction = z
  .object({
    type: z.literal('read_source'),
    /** Return only the parts that contain this text. */
    contains: z.string().min(1).max(200).optional(),
    /** The most to return, in characters. */
    maxLength: z.number().int().positive().max(200_000).optional(),
  })
  .strict()

/**
 * Read the cookies the browser holds.
 *
 * A cookie's *flags* are the finding: a session cookie without `HttpOnly` is
 * readable by script, one without `Secure` travels over plain HTTP, one
 * without `SameSite` rides along on someone else's request. The *value* is a
 * credential, so it is replaced by a digest — enough to tell two cookies
 * apart, not enough to use one.
 */
const ReadCookiesAction = z
  .object({
    type: z.literal('read_cookies'),
    /** Only the cookies of this domain. */
    domain: z.string().max(255).optional(),
  })
  .strict()

export const ActionSchema = z.discriminatedUnion('type', [
  NavigateAction,
  ClickAction,
  FillAction,
  SelectAction,
  ReadTextAction,
  ScreenshotAction,
  WaitForAction,
  ReadConsoleAction,
  ReadResponseAction,
  ReadSourceAction,
  ReadCookiesAction,
])

export type Action = z.infer<typeof ActionSchema>

/** Why an action was refused. */
export type ActionRejectionCode =
  /** The action type is not one of the permitted ones, or its arguments are wrong. */
  | 'UNSUPPORTED_ACTION'

export type ActionParseResult =
  | { ok: true; action: Action }
  | {
      ok: false
      code: ActionRejectionCode
      /** The type that was attempted, when it was a string at all. */
      attemptedType?: string
      /** Why, in words a planner can be shown. */
      reason: string
    }

/**
 * The result of validating a whole plan.
 *
 * Its own type, not `ActionParseResult`: a plan is either a list of actions or
 * a refusal, and the two shapes are told apart by `ok` alone.
 */
export type PlanParseResult =
  | { ok: true; actions: Action[] }
  | {
      ok: false
      code: ActionRejectionCode
      attemptedType?: string
      reason: string
    }

/**
 * Validate one planned action.
 *
 * Returns a result rather than throwing: a plan with a bad action is a
 * **plan** problem, and the runner reports it as such — it never guesses what
 * was meant, and it never executes the nearest thing it recognises.
 */
export function parseAction(input: unknown): ActionParseResult {
  if (typeof input !== 'object' || input === null) {
    return {
      ok: false,
      code: 'UNSUPPORTED_ACTION',
      reason: `an action must be an object, not ${input === null ? 'null' : typeof input}`,
    }
  }

  const attemptedType =
    'type' in input && typeof (input as { type: unknown }).type === 'string'
      ? (input as { type: string }).type
      : undefined

  const parsed = ActionSchema.safeParse(input)
  if (parsed.success) return { ok: true, action: parsed.data }

  const reason =
    attemptedType !== undefined && !(ACTION_TYPES as readonly string[]).includes(attemptedType)
      ? `"${attemptedType}" is not one of the permitted actions`
      : `the arguments of "${attemptedType ?? 'this action'}" are not valid: ${parsed.error.issues
          .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
          .join('; ')}`

  return {
    ok: false,
    code: 'UNSUPPORTED_ACTION',
    ...(attemptedType !== undefined ? { attemptedType } : {}),
    reason,
  }
}

/**
 * Validate a whole plan.
 *
 * The first bad action stops the plan. A plan is executed in order, so a plan
 * whose third action is invalid must not run its first two and then discover
 * the problem — the whole point of validating up front is that a run either
 * executes a plan that was entirely permitted, or executes none of it.
 */
export function parsePlan(input: unknown): PlanParseResult {
  if (!Array.isArray(input)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_ACTION',
      reason: `a plan must be an array of actions, not ${typeof input}`,
    }
  }

  const actions: Action[] = []
  for (const [index, candidate] of input.entries()) {
    const parsed = parseAction(candidate)
    if (!parsed.ok) {
      return {
        ok: false,
        code: parsed.code,
        reason: `action ${index + 1}: ${parsed.reason}`,
        ...(parsed.attemptedType !== undefined ? { attemptedType: parsed.attemptedType } : {}),
      }
    }
    actions.push(parsed.action)
  }

  return { ok: true, actions }
}
