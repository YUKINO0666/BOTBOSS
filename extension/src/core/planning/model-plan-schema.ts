import { z } from 'zod'

import type { ProjectProfile } from '../project/detector'

import { riskAtLeast, type RiskClass } from './command-policy'
import type { AllowedCommand, JudgedCommands } from './judged-commands'
import {
  artefactAskedForBy,
  type ArtefactStep,
  type CommandStep,
  type PlannedStep,
  type TestPlan,
} from './scripted-planner'

/**
 * The shape of a model's answer, and how it becomes a plan (E3-T2).
 *
 * > the answer is **flat** and **strict**; a step with a field its kind does
 * > not have is refused; a missing risk is repaired **upwards**
 *
 * ## Why the model's shape is not the plan's shape
 *
 * The plan's own shape is a **discriminated union**: a step is either a
 * command step or an artefact step, and each has exactly the fields it needs
 * and no others. That is the right shape for *this* project, because a plan
 * is code and code should say what it means.
 *
 * It is the wrong shape to hand to a model over the wire — a union the model
 * has to get exactly right in one shot, where a single field in the wrong
 * branch turns the whole answer into a refusal. So the model is asked for a
 * **flat** answer: one object per step, every field it could possibly need,
 * all optional but the ones that matter — and this module turns that flat
 * answer into real steps, one at a time.
 *
 * The consequence is the rule this module exists to keep:
 *
 * > **A wrong combination is refused, not repaired.**
 *
 * If the model writes a command step with an `after` on it, or an artefact
 * step with a `risk` on it, the plan is refused and the reason is said. The
 * model is not second-guessed and the plan is not tidied up.
 *
 * ## What the model may decide, and what it may not
 *
 * **The model chooses and explains. It does not author.**
 *
 * - It **chooses** which of the project's own commands to run, by the
 *   project's own id. A command it did not name is never run, and a command
 *   it named that the project never declared is refused.
 * - It **explains** — the `why` on each step is the model's own words, and
 *   it is the only text in the plan the model wrote.
 * - It **may state a risk**, and a risk below the command's own floor is
 *   refused. A risk that is missing is repaired **upwards** to the floor —
 *   the only repair this module makes, and the only one the arena's makes
 *   either (D-043).
 *
 * Everything else — the command itself, the binding, the expectation, the
 * strength, the artefact a command asked for — comes from the project's own
 * declarations and the policy's own verdict. **A model cannot author a
 * command, and it cannot weaken one.**
 */

/**
 * The step, as the model is asked to write it.
 *
 * Flat on purpose — see the note at the top. `why` is required because a
 * plan is shown to a person before it runs, and a step with no reason is a
 * step nobody can approve.
 */
export const ModelStepWireSchema = z
  .object({
    /** Which kind of step this is. */
    kind: z.enum(['command', 'artefact']),
    /** `command` — the project's own id for the command. */
    id: z.string().optional(),
    /** `artefact` — the project's own id of the command it follows. */
    after: z.string().optional(),
    /** What the step may do to the world. */
    risk: z.enum(['read', 'write', 'destructive']).optional(),
    /** Why the step is there. */
    why: z.string(),
  })
  .strict()

/** The whole answer, as the model is asked to write it. */
export const ModelPlanWireSchema = z
  .object({
    /** The steps, in the order they will be run. */
    steps: z.array(ModelStepWireSchema),
  })
  .strict()

/** One step, as the model is asked to write it. */
export type ModelStepWire = z.infer<typeof ModelStepWireSchema>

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

/** The fields a command step takes, and nothing else. */
const COMMAND_FIELDS: readonly string[] = ['id', 'risk', 'why']

/** The fields an artefact step takes, and nothing else. */
const ARTEFACT_FIELDS: readonly string[] = ['after', 'why']

/**
 * Turn a model's answer into a plan.
 *
 * **The commands are the ones the policy allowed** — the ones the prompt
 * showed the model — so a model cannot name a command the extension may not
 * run, even by accident.
 */
export function modelPlanToPlan(
  input: unknown,
  context: {
    /** The project the plan is for. */
    readonly project: ProjectProfile
    /** What the policy decided about every declared command. */
    readonly judged: JudgedCommands
  },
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

  if (wire.data.steps.length === 0) {
    return {
      ok: false,
      reason:
        'the model named no command to run, and a plan with no steps is not a plan anybody can approve',
    }
  }

  const repaired: string[] = []
  const steps: PlannedStep[] = []
  /** The plan's own step ids, by the project's command id — for `after`. */
  const stepIdByCommandId = new Map<string, string>()
  const named = new Set<string>()

  for (const [index, candidate] of wire.data.steps.entries()) {
    if (candidate.kind === 'command') {
      const built = buildCommandStep(candidate, index, context.judged, repaired, named)
      if (!built.ok) return { ok: false, reason: built.reason }
      // **The plan numbers its own steps**, from one, in the order they were
      // written — the model's order. The ids are not the model's to choose.
      steps.push({ ...built.step, id: `step-${steps.length + 1}` })
      stepIdByCommandId.set(built.commandId, `step-${steps.length}`)
      continue
    }

    const built = buildArtefactStep(candidate, index, context, stepIdByCommandId)
    if (!built.ok) return { ok: false, reason: built.reason }
    steps.push({ ...built.step, id: `step-${steps.length + 1}` })
  }

  return {
    ok: true,
    plan: {
      plannerMode: 'llm',
      steps,
      refused: context.judged.refused,
      summary: summarise(context.project, steps),
    },
    repaired,
  }
}

/**
 * One command step: the command the model chose, and the reason it chose it.
 *
 * **Only two things come from the model** — the `id` it named and the `why`
 * it wrote (and the `risk`, which is checked and repaired). The command, the
 * binding, the expectation and the strength come from the project's own
 * declarations, so a model cannot author a command or weaken one.
 */
function buildCommandStep(
  candidate: ModelStepWire,
  index: number,
  judged: JudgedCommands,
  repaired: string[],
  named: Set<string>,
): { ok: true; step: Omit<CommandStep, 'id'>; commandId: string } | { ok: false; reason: string } {
  const stray = Object.keys(candidate).filter(
    (key) => key !== 'kind' && !COMMAND_FIELDS.includes(key),
  )
  if (stray.length > 0) {
    return {
      ok: false,
      reason: `step ${index} is a "command", and it carries ${stray
        .map((key) => `"${key}"`)
        .join(' and ')}, which a command step does not have`,
    }
  }

  const id = candidate.id?.trim() ?? ''
  if (id === '') {
    return {
      ok: false,
      reason: `step ${index} is a "command" and names no command, and a command step that names nothing is not a step`,
    }
  }

  const matches = judged.allowed.filter((entry) => entry.declared.id === id)
  if (matches.length === 0) {
    return {
      ok: false,
      reason: `step ${index} names the command "${id}", and the project did not declare a command with that id`,
    }
  }
  if (matches.length > 1) {
    return {
      ok: false,
      reason: `step ${index} names the command "${id}", and the project declared it twice, so the name does not say which one`,
    }
  }

  if (named.has(id)) {
    return {
      ok: false,
      reason: `step ${index} names the command "${id}" again, and a plan that runs the same command twice is not a plan a person can read`,
    }
  }

  const entry = matches[0] as AllowedCommand
  const floor = entry.verdict.risk

  let risk: RiskClass
  if (candidate.risk === undefined) {
    // **The repair, and the only one** (D-043): an omission is filled in
    // with the least the command can carry. Never less.
    risk = floor
    repaired.push(
      `step ${index} had no risk class, so it was given the least the command can carry ("${risk}")`,
    )
  } else if (candidate.risk === 'destructive') {
    return {
      ok: false,
      reason: `step ${index} asks for a destructive step, and only a person can authorise destroying something`,
    }
  } else if (!riskAtLeast(candidate.risk, floor)) {
    return {
      ok: false,
      reason: `step ${index} names the command "${id}", which may "${floor}" the project, but the model calls it "${candidate.risk}"`,
    }
  } else {
    risk = candidate.risk
  }

  const why = candidate.why.trim()
  if (why === '') {
    return {
      ok: false,
      reason: `step ${index} has no reason, and a step nobody can read is not one to approve`,
    }
  }

  named.add(id)

  return {
    ok: true,
    commandId: id,
    step: {
      kind: 'command',
      command: entry.verdict.command,
      risk,
      reason: why,
      label: entry.verdict.command.argv.join(' '),
      binding: entry.declared.binding,
      expects: {
        kind: entry.declared.kind === 'test' ? 'exit_code_and_output' : 'exit_code',
        success: 0,
      },
      strength: 'rule',
    },
  }
}

/**
 * One artefact step: the artefact the command asked for, and the reason the
 * model wants it checked.
 *
 * **The artefact itself is never the model's.** It is derived from the
 * command the step follows — the same rule the scripted planner follows — so
 * a model cannot ask for a report the project's own command never promised.
 */
function buildArtefactStep(
  candidate: ModelStepWire,
  index: number,
  context: { readonly project: ProjectProfile; readonly judged: JudgedCommands },
  stepIdByCommandId: ReadonlyMap<string, string>,
): { ok: true; step: Omit<ArtefactStep, 'id'> } | { ok: false; reason: string } {
  const stray = Object.keys(candidate).filter(
    (key) => key !== 'kind' && !ARTEFACT_FIELDS.includes(key),
  )
  if (stray.length > 0) {
    return {
      ok: false,
      reason: `step ${index} is an "artefact", and it carries ${stray
        .map((key) => `"${key}"`)
        .join(' and ')}, which an artefact step does not have`,
    }
  }

  const after = candidate.after?.trim() ?? ''
  if (after === '') {
    return {
      ok: false,
      reason: `step ${index} is an "artefact" and names no command to follow, and an artefact step that follows nothing is not a step`,
    }
  }

  const stepId = stepIdByCommandId.get(after)
  if (stepId === undefined) {
    return {
      ok: false,
      reason: `step ${index} follows the command "${after}", and no earlier step in this plan runs it`,
    }
  }

  const entry = context.judged.allowed.find((candidate) => candidate.declared.id === after)
  if (entry === undefined) {
    return {
      ok: false,
      reason: `step ${index} follows the command "${after}", and the project did not declare a command with that id`,
    }
  }

  const artefact = artefactAskedForBy(context.project, entry.verdict.command.argv)
  if (artefact === undefined) {
    return {
      ok: false,
      reason: `step ${index} follows the command "${after}", and that command asked for no artefact, so there is nothing to check`,
    }
  }

  const why = candidate.why.trim()
  if (why === '') {
    return {
      ok: false,
      reason: `step ${index} has no reason, and a step nobody can read is not one to approve`,
    }
  }

  return {
    ok: true,
    step: {
      kind: 'artefact',
      after: stepId,
      artefact,
      reason: why,
      label: artefact.relativePath,
      expects: { kind: 'exit_code', success: 0 },
      strength: 'value',
    },
  }
}

/**
 * What the plan is, in words.
 *
 * **Built from the project's own declarations**, not written: it names the
 * files the commands were read from, how many steps there are, and that a
 * model chose among them. A summary a person could have typed would be a
 * summary that could be wrong.
 */
function summarise(project: ProjectProfile, steps: readonly PlannedStep[]): string {
  const sources = [...new Set(project.sources)].sort()
  const where = sources.length === 0 ? 'the project declared nothing' : `declared in ${sources.join(', ')}`
  return `a model chose among the project's own commands, ${where}, in ${steps.length} steps`
}
