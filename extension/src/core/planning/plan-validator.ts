import { z } from 'zod'

import type { ProjectProfile } from '../project/detector'

import { CommandSchema, judgeCommand, riskAtLeast, type RiskClass } from './command-policy'
import { BindingSchema, type Binding } from './script-binding'
import {
  artefactAskedForBy,
  type ArtefactStep,
  type CommandStep,
  type Expectation,
  type PlannedStep,
  type TestPlan,
} from './scripted-planner'

/**
 * The plan validator (E3-T4).
 *
 * > a whole plan, validated **before it is shown** and again **before it
 * > runs**; only **omissions** are repaired, and only **upwards**
 *
 * ## What it is for
 *
 * **The arena's rule, transplanted** (D-043): the planner **repairs** and the
 * runner **refuses**. A plan that arrives from anywhere — a file, a panel, a
 * JavaScript caller — is checked against the project's **own declarations**
 * before anything runs, and a plan that is not whole is not run.
 *
 * **The extension ships JavaScript**, so this is not a hypothetical door. The
 * types say a plan is whole; the compiler checks the types for a TypeScript
 * caller, and **nothing checks them for the others**. So the whole plan is
 * parsed here, field by field, and anything the declarations do not account
 * for is refused.
 *
 * ## What is refused, and what is repaired
 *
 * **Refused** — the plan does not run, and the reason says which part:
 *
 * - a step that carries a field its kind does not have, or misses one it must
 *   have (the **only** exception is the risk class — see below);
 * - a command **the project did not declare**, or one the policy refuses for
 *   any other reason — the policy's own words, not this file's opinion;
 * - a **risk below the floor**: a plan that *claims* a command is `read` when
 *   the command may `write` is a **claim**, and a claim is not an omission —
 *   it is refused, never quietly raised;
 * - a `destructive` step: only a person can authorise destroying something;
 * - an expectation, a strength or a binding that is **not the declaration's** —
 *   the strength of a step is a property of its **kind**, looked up in code
 *   (D-041), so a plan cannot promote its own guess into a confirmed bug;
 * - an artefact step that follows **no step**, or follows one **later** in the
 *   plan — such a step could never be judged, and a plan that could never be
 *   judged is refused while it can still be fixed;
 * - an artefact the command **never asked for**;
 * - a step id that is **not unique**, a step with **no reason**, and a label
 *   that is **not the command** — the label is what the person approves.
 *
 * **Repaired** — and there is **one** repair:
 *
 * - a step with **no risk class** gets the **least the command can carry**.
 *   Never less (D-043).
 *
 * **And the repair is said.** The caller is told what was filled in, because a
 * repair a person cannot see is a change to the plan that nobody approved.
 *
 * ## One judgement, two callers
 *
 * The same function runs in two places, and the two places answer **different
 * questions**:
 *
 * 1. **Before the plan is shown** — the planner factory. A plan that needs a
 *    repair is **made whole** here, because nothing has been approved yet and
 *    a person is about to read it.
 * 2. **Before the plan runs** — the runner. A plan that is **not whole** is
 *    **refused** here, because a repair now would be a change to the plan the
 *    person said yes to (D-043).
 *
 * **It is pure.** It reads no file and spawns nothing: the project's own
 * declarations are given to it, and the policy — the same policy the planner
 * and the prompt use — does the rest.
 */
export type PlanValidation =
  | {
      ok: true
      /** The plan, whole — rebuilt from what was judged, so nothing rides along. */
      plan: TestPlan
      /**
       * What had to be filled in to make the plan whole.
       *
       * **Empty when the plan was already whole.** A plan that needed a repair
       * is a plan that has to be made whole **before it is shown** — and
       * refused **before it runs**.
       */
      repaired: readonly string[]
    }
  | {
      ok: false
      /** Why, in words a person can be shown. */
      code: 'INVALID_PLAN'
      reason: string
    }

/** The fields a plan has, and nothing else. */
const PLAN_FIELDS: readonly string[] = ['plannerMode', 'steps', 'refused', 'summary']

/** The fields a command step has, and nothing else. */
const COMMAND_FIELDS: readonly string[] = [
  'kind',
  'id',
  'command',
  'risk',
  'reason',
  'label',
  'binding',
  'expects',
  'strength',
]

/** The fields an artefact step has, and nothing else. */
const ARTEFACT_FIELDS: readonly string[] = [
  'kind',
  'id',
  'after',
  'artefact',
  'reason',
  'label',
  'expects',
  'strength',
]

/** What a step expects, in the shape it may have. */
const ExpectationSchema = z
  .object({
    kind: z.enum(['exit_code', 'exit_code_and_output']),
    success: z.number().int(),
  })
  .strict()

/**
 * Validate a whole plan.
 *
 * **It returns a result rather than throwing**: a plan that is wrong is a
 * **plan** problem, and the caller reports it as such — it never guesses what
 * was meant, and it never runs the nearest thing it recognises.
 */
export function validatePlan(
  input: unknown,
  context: {
    /** The project the plan is for — its own declarations are the truth. */
    readonly project: ProjectProfile
    /** The root of the workspace — nothing outside it may be touched. */
    readonly workspaceRoot: string
  },
): PlanValidation {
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

  const plannerMode = raw.plannerMode
  if (plannerMode !== 'scripted' && plannerMode !== 'llm') {
    return {
      ok: false,
      code: 'INVALID_PLAN',
      reason:
        'the plan does not say which planner made it, and it must say "scripted" or "llm" — a label that can lie is worse than no label',
    }
  }

  const summary = raw.summary
  if (typeof summary !== 'string' || summary.trim() === '') {
    return {
      ok: false,
      code: 'INVALID_PLAN',
      reason: 'the plan does not say what it is',
    }
  }

  const refused = parseRefused(raw.refused)
  if (!refused.ok) {
    return { ok: false, code: 'INVALID_PLAN', reason: refused.reason }
  }

  if (!Array.isArray(raw.steps)) {
    return {
      ok: false,
      code: 'INVALID_PLAN',
      reason: 'the plan does not carry a list of steps',
    }
  }

  const repaired: string[] = []
  const steps: PlannedStep[] = []
  const ids = new Set<string>()

  for (const [index, candidate] of raw.steps.entries()) {
    const step = parseStep(candidate, index, context, repaired, ids, steps)
    if (!step.ok) {
      return { ok: false, code: 'INVALID_PLAN', reason: step.reason }
    }
    steps.push(step.step)
  }

  return {
    ok: true,
    plan: {
      plannerMode,
      steps,
      refused: refused.refused,
      summary,
    },
    repaired,
  }
}

/**
 * One step.
 *
 * **The step that comes back is rebuilt**, out of the plan's own claims and
 * the project's own declarations — so a field the declarations do not account
 * for cannot survive into the plan that runs.
 */
function parseStep(
  input: unknown,
  index: number,
  context: {
    readonly project: ProjectProfile
    readonly workspaceRoot: string
  },
  repaired: string[],
  ids: Set<string>,
  built: readonly PlannedStep[],
): { ok: true; step: PlannedStep } | { ok: false; reason: string } {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, reason: `step ${index} is not a step, but ${describe(input)}` }
  }

  const raw = input as Record<string, unknown>
  const kind = raw.kind
  if (!isStepKind(kind)) {
    return {
      ok: false,
      reason: `step ${index} does not say what kind of step it is, and it must say "command" or "artefact"`,
    }
  }

  const allowed = kind === 'command' ? COMMAND_FIELDS : ARTEFACT_FIELDS
  const extra = Object.keys(raw).filter((key) => !allowed.includes(key))
  if (extra.length > 0) {
    return {
      ok: false,
      reason: `step ${index} is a "${kind}", and it carries ${extra
        .map(quoteKey)
        .join(' and ')}, which a ${kind} step does not have`,
    }
  }

  const id = raw.id
  if (typeof id !== 'string' || id.trim() === '') {
    return {
      ok: false,
      reason: `step ${index} has no id, and a step nobody can name is not a step`,
    }
  }
  if (ids.has(id)) {
    return {
      ok: false,
      reason: `step ${index} has the id "${id}", and another step already has it`,
    }
  }
  ids.add(id)

  const reason = raw.reason
  if (typeof reason !== 'string' || reason.trim() === '') {
    return {
      ok: false,
      reason: `step ${index} has no reason, and a step nobody can read is not one to approve`,
    }
  }

  const label = raw.label
  if (typeof label !== 'string' || label.trim() === '') {
    return {
      ok: false,
      reason: `step ${index} has no label, and a step nobody can read is not one to approve`,
    }
  }

  return kind === 'command'
    ? parseCommandStep(raw, index, context, repaired, id, reason, label)
    : parseArtefactStep(raw, index, context, id, reason, label, built)
}

/** One command step: the command the project declared, and what it carries. */
function parseCommandStep(
  raw: Record<string, unknown>,
  index: number,
  context: {
    readonly project: ProjectProfile
    readonly workspaceRoot: string
  },
  repaired: string[],
  id: string,
  reason: string,
  label: string,
): { ok: true; step: CommandStep } | { ok: false; reason: string } {
  const command = CommandSchema.safeParse(raw.command)
  if (!command.success) {
    return {
      ok: false,
      reason: `step ${index} does not carry a command of the shape a command may have`,
    }
  }

  // **The policy judges the command the plan carries** — not the one the
  // declaration carries. A plan that changed the working directory is a
  // different command, and the policy is the one that says so.
  const verdict = judgeCommand({
    command: command.data,
    workspaceRoot: context.workspaceRoot,
    permitted: context.project.testCommands,
  })
  if (!verdict.ok) {
    return {
      ok: false,
      reason: `step ${index} carries a command the policy refuses: ${verdict.reason}`,
    }
  }

  // **The binding the project declared for it** — the one thing the policy's
  // verdict does not carry.
  //
  // **The declaration is found by the argv**, the same way the policy found
  // it, so the two cannot disagree about which declaration this is. **And the
  // policy owns the rule that the project declared it at all** — a second
  // check of that rule here would be a second answer to the same question,
  // and two layers that cannot be told apart are one layer that cannot be
  // proved (D-047's method).
  const declaredBinding = context.project.testCommands.find((entry) =>
    sameArgv(entry.command.argv, command.data.argv),
  )?.binding

  // --- the risk ---------------------------------------------------------
  //
  // **The floor is the policy's own verdict** — the stronger of the shape's
  // floor and the declaration's — and it is the same number the model was
  // shown (E3-T2), because it comes from the same judgement.
  const floor = verdict.risk
  let risk: RiskClass

  if (raw.risk === undefined) {
    // **The repair, and the only one** (D-043): an omission is filled in
    // with the least the command can carry. Never less.
    risk = floor
    repaired.push(
      `step ${index} had no risk class, so it was given the least the command can carry ("${risk}")`,
    )
  } else if (!isRiskClass(raw.risk)) {
    return {
      ok: false,
      reason: `step ${index} calls its risk ${quote(String(raw.risk))}, and a step's risk is "read", "write" or "destructive"`,
    }
  } else if (!riskAtLeast(raw.risk, floor)) {
    // **A claim is not an omission.** The plan says this command is `read`
    // when the command may `write` — that is a claim about the world, and a
    // claim is refused, never quietly raised.
    return {
      ok: false,
      reason: `step ${index} carries ${quote(verdict.command.argv.join(' '))}, which may "${floor}", but the plan calls it "${raw.risk}"`,
    }
  } else {
    risk = raw.risk
  }

  if (risk === 'destructive') {
    return {
      ok: false,
      reason: `step ${index} is a destructive step, and only a person can authorise destroying something`,
    }
  }

  // --- the expectation ---------------------------------------------------
  const expects = ExpectationSchema.safeParse(raw.expects)
  if (!expects.success) {
    return {
      ok: false,
      reason: `step ${index} does not say what it expects of the command`,
    }
  }
  const own = ownExpectation(verdict.kind)
  if (expects.data.kind !== own.kind || expects.data.success !== own.success) {
    return {
      ok: false,
      reason: `step ${index} expects "${expects.data.kind}", and the project declared this command a "${verdict.kind}", so it expects "${own.kind}"`,
    }
  }

  // --- the strength ------------------------------------------------------
  const strength = raw.strength
  if (strength === undefined) {
    return {
      ok: false,
      reason: `step ${index} does not say how strong a failure of it is`,
    }
  }
  if (strength !== 'rule') {
    return {
      ok: false,
      reason: `step ${index} calls itself a "${String(strength)}", and the strength of a step is a property of its kind — a command step is a "rule", and a plan cannot promote its own guess into a confirmed bug`,
    }
  }

  // --- the binding -------------------------------------------------------
  const binding = BindingSchema.safeParse(raw.binding)
  if (!binding.success) {
    return {
      ok: false,
      reason: `step ${index} does not say what the command is bound to`,
    }
  }
  if (declaredBinding === undefined || !sameBinding(binding.data, declaredBinding)) {
    return {
      ok: false,
      reason: `step ${index} says the command is bound to ${describeBinding(binding.data)}, and the project declared it bound to ${declaredBinding === undefined ? 'nothing' : describeBinding(declaredBinding)}`,
    }
  }

  // --- the label ---------------------------------------------------------
  //
  // **The label is what the person approves.** A label that is not the
  // command is a person shown one thing and asked about another.
  if (label !== verdict.command.argv.join(' ')) {
    return {
      ok: false,
      reason: `step ${index} is labelled ${quote(label)}, and the command it carries is ${quote(verdict.command.argv.join(' '))} — the label is what the person approves`,
    }
  }

  return {
    ok: true,
    step: {
      kind: 'command',
      id,
      command: verdict.command,
      risk,
      reason,
      label,
      binding: declaredBinding,
      expects: own,
      strength: 'rule',
    },
  }
}

/**
 * One artefact step: the artefact the command asked for, and the command it
 * follows.
 *
 * **The command it follows must come earlier in the plan.** An artefact step
 * that follows a later step could never be judged — the command it judges has
 * not run yet — and a plan that could never be judged is refused while it can
 * still be fixed. This is the arena's rule about a check that could never
 * answer it (D-043), in the extension's own words.
 */
function parseArtefactStep(
  raw: Record<string, unknown>,
  index: number,
  context: {
    readonly project: ProjectProfile
    readonly workspaceRoot: string
  },
  id: string,
  reason: string,
  label: string,
  built: readonly PlannedStep[],
): { ok: true; step: ArtefactStep } | { ok: false; reason: string } {
  const after = raw.after
  if (typeof after !== 'string' || after.trim() === '') {
    return {
      ok: false,
      reason: `step ${index} is an "artefact" and names no command to follow, and an artefact step that follows nothing is not a step`,
    }
  }

  const owner = built.find((step) => step.id === after)
  if (owner === undefined) {
    return {
      ok: false,
      reason: `step ${index} follows "${after}", and no earlier step in this plan runs it`,
    }
  }
  if (owner.kind !== 'command') {
    return {
      ok: false,
      reason: `step ${index} follows "${after}", and that step is not a command step`,
    }
  }

  const asked = artefactAskedForBy(context.project, owner.command.argv)
  if (asked === undefined) {
    return {
      ok: false,
      reason: `step ${index} follows "${after}", and that command asked for no artefact, so there is nothing to check`,
    }
  }

  const artefact = parseArtefact(raw.artefact)
  if (!artefact.ok) {
    return { ok: false, reason: `step ${index}: ${artefact.reason}` }
  }
  if (
    artefact.artefact.kind !== asked.kind ||
    artefact.artefact.relativePath !== asked.relativePath
  ) {
    return {
      ok: false,
      reason: `step ${index} checks for ${quote(artefact.artefact.relativePath)}, and the command asked for ${quote(asked.relativePath)}`,
    }
  }

  const expects = ExpectationSchema.safeParse(raw.expects)
  if (!expects.success) {
    return {
      ok: false,
      reason: `step ${index} does not say what it expects of the artefact`,
    }
  }
  if (expects.data.kind !== 'exit_code' || expects.data.success !== 0) {
    return {
      ok: false,
      reason: `step ${index} expects "${expects.data.kind}", and an artefact step expects the command's own exit code`,
    }
  }

  const strength = raw.strength
  if (strength === undefined) {
    return {
      ok: false,
      reason: `step ${index} does not say how strong a failure of it is`,
    }
  }
  if (strength !== 'value') {
    return {
      ok: false,
      reason: `step ${index} calls itself a "${String(strength)}", and the strength of a step is a property of its kind — an artefact step is a "value", and a plan cannot promote its own guess into a confirmed bug`,
    }
  }

  if (label !== asked.relativePath) {
    return {
      ok: false,
      reason: `step ${index} is labelled ${quote(label)}, and the artefact it checks is ${quote(asked.relativePath)} — the label is what the person approves`,
    }
  }

  return {
    ok: true,
    step: {
      kind: 'artefact',
      id,
      after,
      artefact: asked,
      reason,
      label: asked.relativePath,
      expects: { kind: 'exit_code', success: 0 },
      strength: 'value',
    },
  }
}

/** The commands the policy refused, each with the reason it gave. */
function parseRefused(input: unknown): {
  ok: true
  refused: readonly { readonly label: string; readonly code: string; readonly reason: string }[]
} | { ok: false; reason: string } {
  if (!Array.isArray(input)) {
    return {
      ok: false,
      reason: 'the plan does not say which commands the policy refused',
    }
  }

  const refused: { label: string; code: string; reason: string }[] = []

  for (const [index, entry] of input.entries()) {
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
      return {
        ok: false,
        reason: `the plan's refusal ${index + 1} is not a refusal`,
      }
    }
    const raw = entry as Record<string, unknown>
    const extra = Object.keys(raw).filter(
      (key) => key !== 'label' && key !== 'code' && key !== 'reason',
    )
    if (extra.length > 0) {
      return {
        ok: false,
        reason: `the plan's refusal ${index + 1} carries ${extra
          .map(quoteKey)
          .join(' and ')}, which a refusal does not have`,
      }
    }
    for (const key of ['label', 'code', 'reason'] as const) {
      const value = raw[key]
      if (typeof value !== 'string' || value.trim() === '') {
        return {
          ok: false,
          reason: `the plan's refusal ${index + 1} does not say its ${key}`,
        }
      }
    }
    refused.push({
      label: raw.label as string,
      code: raw.code as string,
      reason: raw.reason as string,
    })
  }

  return { ok: true, refused }
}

/** The artefact a step checks, in the shape it may have. */
function parseArtefact(input: unknown): {
  ok: true
  artefact: { readonly kind: string; readonly relativePath: string }
} | { ok: false; reason: string } {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, reason: 'the step does not carry an artefact, but ' + describe(input) }
  }
  const raw = input as Record<string, unknown>
  const extra = Object.keys(raw).filter((key) => key !== 'kind' && key !== 'relativePath')
  if (extra.length > 0) {
    return {
      ok: false,
      reason: `the artefact carries ${extra.map(quoteKey).join(' and ')}, which an artefact does not have`,
    }
  }
  const kind = raw.kind
  const relativePath = raw.relativePath
  if (typeof kind !== 'string' || kind.trim() === '') {
    return { ok: false, reason: 'the artefact does not say what kind it is' }
  }
  if (typeof relativePath !== 'string' || relativePath.trim() === '') {
    return { ok: false, reason: 'the artefact does not say where it is' }
  }
  return { ok: true, artefact: { kind, relativePath } }
}

/**
 * What a command of this kind expects — **the declaration's own words**.
 *
 * A test command's result is judged on its exit code **and** on what it
 * reported: a test runner that printed nothing has reported nothing. A check
 * is judged on its exit code alone: a typecheck that printed nothing has said
 * everything it had to say.
 */
function ownExpectation(kind: 'test' | 'check'): Expectation {
  return {
    kind: kind === 'test' ? 'exit_code_and_output' : 'exit_code',
    success: 0,
  }
}

/** Do two argument lists say the same thing? */
function sameArgv(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((argument, index) => argument === b[index])
}

/** Is this the name of a kind of step? */
function isStepKind(input: unknown): input is 'command' | 'artefact' {
  return input === 'command' || input === 'artefact'
}

/** Is this a risk class? */
function isRiskClass(input: unknown): input is RiskClass {
  return input === 'read' || input === 'write' || input === 'destructive'
}

/** Do two bindings say the same thing? */
function sameBinding(a: Binding, b: Binding): boolean {
  if (a.kind !== b.kind) return false
  if (a.kind === 'argv' || b.kind === 'argv') return true
  return a.file === b.file && a.name === b.name && a.digest === b.digest
}

/** A binding, in words a reason can use. */
function describeBinding(binding: Binding): string {
  if (binding.kind === 'argv') return 'the argv and the working directory alone'
  return `${binding.file}#${binding.name}`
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
