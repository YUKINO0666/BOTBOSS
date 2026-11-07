import { describe, expect, it } from 'vitest'

import type { ProjectProfile } from '../src/core/project/detector'
import type { PermittedCommand } from '../src/core/planning/command-policy'
import { choosePlanner } from '../src/core/planning/planner-factory'
import { planForApproval } from '../src/core/planning/plan-for-approval'
import { validatePlan } from '../src/core/planning/plan-validator'
import type { PlannedStep, TestPlan } from '../src/core/planning/scripted-planner'
import { NotWholePlanError, verifyProject } from '../src/core/run/verification-run'
import { aReader, aScriptBinding, packageJsonWith } from './fixtures/script-binding'

/**
 * E3-T4 — **the plan validator**.
 *
 * > a whole plan, validated **before it is shown** and again **before it
 * > runs**; only **omissions** are repaired, and only **upwards**
 *
 * ## The three rules this file exists to keep
 *
 * 1. **One repair, and only upwards.** A step with **no** risk class gets the
 *    **least the command can carry** — and the repair is **said**, because a
 *    repair a person cannot see is a change to the plan that nobody approved.
 * 2. **A claim is not an omission.** A plan that calls a `write` command
 *    `read` is **refused**, never quietly raised — and so is a `destructive`
 *    step, and an expectation, a strength, a binding or a label that is not
 *    the declaration's.
 * 3. **The planner repairs, and everybody else refuses** (D-043). The plan a
 *    person is about to read is checked **before it is shown**, and the plan
 *    that is about to run is checked **again** — and a plan that changed
 *    after the person said yes is refused, not tidied up.
 *
 * ## Why the fixtures are loose
 *
 * **Half of what is tested here is a plan that is wrong.** A fixture typed as
 * a `TestPlan` could not carry a missing risk, or a risk below the floor, or
 * a field its kind does not have — so the steps below are built as plain
 * objects and the validator is handed them as `unknown`, which is what it
 * takes. **The one fixture that is typed** — the whole plan — is the one the
 * runner is asked to run.
 *
 * ## Rule 9
 *
 * Each of these is shown failing: the repair turned into a refusal, the
 * repair turned downwards, a refusal turned into a pass, and the door turned
 * into a shrug.
 */

/** The workspace every test in this file happens in. */
const ROOT = '/workspace/project'

/** The project's own scripts. */
const SCRIPTS = { test: 'vitest run', typecheck: 'tsc --noEmit' }

/** The binding of the project's own `test` script. */
const TEST_BINDING = aScriptBinding('package.json', 'test', SCRIPTS.test)

/** The binding of the project's own `typecheck` script. */
const TYPECHECK_BINDING = aScriptBinding('package.json', 'typecheck', SCRIPTS.typecheck)

/** A reader over the fixture project — the script's own text, for the re-check at the spawn. */
const readFile = aReader({ 'package.json': packageJsonWith(SCRIPTS) })

/** A command the project declared. */
function declared(overrides: Partial<PermittedCommand> = {}): PermittedCommand {
  return {
    id: 'npm:test',
    command: { argv: ['npm', 'test'], cwd: ROOT },
    risk: 'write',
    kind: 'test',
    source: 'package.json#scripts.test',
    binding: TEST_BINDING,
    ...overrides,
  }
}

/**
 * A project, in the shape the validator reads.
 *
 * **Three commands, and each of them says something the tests need**: a test
 * command (the floor is `write`, and it expects an exit code **and** output),
 * a check command (the floor is still `write`, because `npm run <script>` may
 * do anything, and it expects the exit code alone), and a command that runs
 * no script at all — bound by the argv alone — which is the one that can ask
 * for a coverage report.
 */
function aProject(overrides: Partial<ProjectProfile> = {}): ProjectProfile {
  return {
    root: ROOT,
    language: 'javascript',
    framework: 'next',
    packageManager: 'npm',
    testFramework: 'vitest',
    testCommands: [
      declared(),
      declared({
        id: 'npm:typecheck',
        command: { argv: ['npm', 'run', 'typecheck'], cwd: ROOT },
        risk: 'read',
        kind: 'check',
        source: 'package.json#scripts.typecheck',
        binding: TYPECHECK_BINDING,
      }),
      declared({
        id: 'vitest:coverage',
        command: { argv: ['vitest', 'run', '--coverage'], cwd: ROOT },
        risk: 'write',
        kind: 'test',
        source: 'vitest.config.ts',
        binding: { kind: 'argv' },
      }),
    ],
    sources: ['package.json'],
    ...overrides,
  }
}

/** One command step, in the shape the validator parses. */
function aCommandStep(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'command',
    id: 'step-1',
    command: { argv: ['npm', 'test'], cwd: ROOT },
    risk: 'write',
    reason: 'the project declared it in package.json#scripts.test',
    label: 'npm test',
    binding: TEST_BINDING,
    expects: { kind: 'exit_code_and_output', success: 0 },
    strength: 'rule',
    ...overrides,
  }
}

/** One artefact step, in the shape the validator parses. */
function anArtefactStep(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: 'artefact',
    id: 'step-3',
    after: 'step-2',
    artefact: { kind: 'coverage', relativePath: 'coverage' },
    reason: 'the command asked for it with --coverage',
    label: 'coverage',
    expects: { kind: 'exit_code', success: 0 },
    strength: 'value',
    ...overrides,
  }
}

/** The command step that asks for the coverage report. */
function aCoverageStep(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return aCommandStep({
    id: 'step-2',
    command: { argv: ['vitest', 'run', '--coverage'], cwd: ROOT },
    reason: 'the project declared it in vitest.config.ts',
    label: 'vitest run --coverage',
    binding: { kind: 'argv' },
    ...overrides,
  })
}

/** A plan, in the shape the validator parses — **loose**, so it can be wrong. */
function aPlan(steps: readonly unknown[], overrides: Record<string, unknown> = {}): unknown {
  return {
    plannerMode: 'scripted',
    steps,
    refused: [],
    summary: "the project's own commands, declared in package.json",
    ...overrides,
  }
}

/**
 * A whole plan — the shape the runner must accept.
 *
 * **Three steps**: a command the project declared, a command that asked for a
 * coverage report, and the check for that report.
 */
function aWholePlan(): TestPlan {
  return {
    plannerMode: 'scripted',
    steps: [
      aCommandStep(),
      aCoverageStep(),
      anArtefactStep(),
    ] as unknown as PlannedStep[],
    refused: [],
    summary: "the project's own commands, declared in package.json, in 3 steps",
  }
}

/** The context the validator is given. */
const context = { project: aProject(), workspaceRoot: ROOT }

describe('a whole plan passes', () => {
  it('accepts the plan the project declared', () => {
    const validation = validatePlan(aWholePlan(), context)

    expect(validation.ok).toBe(true)
    if (!validation.ok) return
    expect(validation.repaired).toEqual([])
    expect(validation.plan.steps).toHaveLength(3)
    expect(validation.plan.plannerMode).toBe('scripted')
  })

  it('accepts a plan with no steps at all', () => {
    // **A project that declared nothing has a whole plan with nothing in
    // it** — and the journey says so in words rather than pretending there
    // was something to run.
    const validation = validatePlan(aPlan([]), context)

    expect(validation.ok).toBe(true)
    if (!validation.ok) return
    expect(validation.plan.steps).toEqual([])
  })

  it('hands back the plan it judged, and nothing else', () => {
    // **The plan that comes back is rebuilt** out of what was judged and the
    // project's own declarations — so a field the declarations do not
    // account for cannot survive into the plan that runs.
    const validation = validatePlan(aWholePlan(), context)

    expect(validation.ok).toBe(true)
    if (!validation.ok) return
    const step = validation.plan.steps[0]
    expect(step?.kind).toBe('command')
    if (step?.kind !== 'command') return
    expect(step.command).toEqual({ argv: ['npm', 'test'], cwd: ROOT })
    expect(step.binding).toEqual(TEST_BINDING)
    expect(step.expects).toEqual({ kind: 'exit_code_and_output', success: 0 })
    expect(step.strength).toBe('rule')
  })
})

describe('one repair, and only upwards', () => {
  it('fills in a missing risk with the least the command can carry', () => {
    const validation = validatePlan(
      aPlan([aCommandStep({ risk: undefined })]),
      context,
    )

    expect(validation.ok).toBe(true)
    if (!validation.ok) return
    const step = validation.plan.steps[0]
    expect(step?.kind).toBe('command')
    if (step?.kind !== 'command') return
    // **Never less** — `npm test` may write.
    expect(step.risk).toBe('write')
  })

  it('says what it filled in', () => {
    const validation = validatePlan(
      aPlan([aCommandStep({ risk: undefined })]),
      context,
    )

    expect(validation.ok).toBe(true)
    if (!validation.ok) return
    // **A repair a person cannot see is a change to the plan that nobody
    // approved.**
    expect(validation.repaired).toHaveLength(1)
    expect(validation.repaired[0]).toContain('had no risk class')
    expect(validation.repaired[0]).toContain('write')
  })

  it('gives the floor of a command that may only read', () => {
    // **`tsc --noEmit` may only read** — the shape's own floor — and the
    // floor is the strongest of the shape's and the declaration's.
    const project = aProject({
      testCommands: [
        declared({
          id: 'tsc',
          command: { argv: ['tsc', '--noEmit'], cwd: ROOT },
          risk: 'read',
          kind: 'check',
          source: 'package.json#scripts.typecheck',
          binding: { kind: 'argv' },
        }),
      ],
    })

    const validation = validatePlan(
      aPlan([
        aCommandStep({
          command: { argv: ['tsc', '--noEmit'], cwd: ROOT },
          risk: undefined,
          label: 'tsc --noEmit',
          binding: { kind: 'argv' },
          expects: { kind: 'exit_code', success: 0 },
        }),
      ]),
      { project, workspaceRoot: ROOT },
    )

    expect(validation.ok).toBe(true)
    if (!validation.ok) return
    const step = validation.plan.steps[0]
    expect(step?.kind).toBe('command')
    if (step?.kind !== 'command') return
    expect(step.risk).toBe('read')
  })

  it('takes a risk that is stronger than the floor', () => {
    // **The floor is a floor, not a rule** — a plan may be more careful than
    // the command's own worst case, and that is nobody's business to
    // refuse.
    const validation = validatePlan(
      aPlan([
        aCommandStep({
          command: { argv: ['tsc', '--noEmit'], cwd: ROOT },
          risk: 'write',
          label: 'tsc --noEmit',
          binding: { kind: 'argv' },
          expects: { kind: 'exit_code', success: 0 },
        }),
      ]),
      {
        project: aProject({
          testCommands: [
            declared({
              id: 'tsc',
              command: { argv: ['tsc', '--noEmit'], cwd: ROOT },
              risk: 'read',
              kind: 'check',
              source: 'package.json#scripts.typecheck',
              binding: { kind: 'argv' },
            }),
          ],
        }),
        workspaceRoot: ROOT,
      },
    )

    expect(validation.ok).toBe(true)
    if (!validation.ok) return
    const step = validation.plan.steps[0]
    expect(step?.kind).toBe('command')
    if (step?.kind !== 'command') return
    expect(step.risk).toBe('write')
  })
})

describe('what is refused', () => {
  it('refuses a plan that is not an object', () => {
    const validation = validatePlan('a plan', context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.code).toBe('INVALID_PLAN')
    expect(validation.reason).toContain('must be an object')
  })

  it('refuses a plan that carries a field of its own', () => {
    const validation = validatePlan(aPlan([], { mission: 'the price check' }), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('"mission"')
  })

  it('refuses a plan that does not say which planner made it', () => {
    const validation = validatePlan(aPlan([], { plannerMode: 'guessed' }), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    // **A label that can lie is worse than no label** (rule 8).
    expect(validation.reason).toContain('which planner made it')
  })

  it('refuses a plan that does not say what it is', () => {
    const validation = validatePlan(aPlan([], { summary: '   ' }), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('does not say what it is')
  })

  it('refuses a plan that does not say which commands the policy refused', () => {
    const validation = validatePlan(aPlan([], { refused: 'none' }), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('which commands the policy refused')
  })

  it('refuses a plan that does not carry a list of steps', () => {
    const validation = validatePlan(aPlan([], { steps: 'npm test' }), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('does not carry a list of steps')
  })

  it('refuses a refusal that is not a refusal', () => {
    const validation = validatePlan(aPlan([], { refused: ['npm run build'] }), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('refusal 1 is not a refusal')
  })

  it('refuses a refusal that carries a field of its own', () => {
    const validation = validatePlan(
      aPlan([], { refused: [{ label: 'npm run build', code: 'NOT_DECLARED', reason: 'no', extra: 1 }] }),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('"extra"')
  })

  it('refuses a refusal that does not say why', () => {
    const validation = validatePlan(
      aPlan([], { refused: [{ label: 'npm run build', code: 'NOT_DECLARED' }] }),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('does not say its reason')
  })

  it('refuses a step that is not a step', () => {
    const validation = validatePlan(aPlan(['npm test']), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('step 0 is not a step')
  })

  it('refuses a step that does not say what kind it is', () => {
    const validation = validatePlan(aPlan([aCommandStep({ kind: 'screenshot' })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('what kind of step it is')
  })

  it('refuses a step that carries a field its kind does not have', () => {
    const validation = validatePlan(aPlan([aCommandStep({ after: 'step-0' })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('which a command step does not have')
  })

  it('refuses a step with no id', () => {
    const validation = validatePlan(aPlan([aCommandStep({ id: '  ' })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('has no id')
  })

  it('refuses two steps with the same id', () => {
    const validation = validatePlan(aPlan([aCommandStep(), aCommandStep()]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('another step already has it')
  })

  it('refuses a step with no reason', () => {
    const validation = validatePlan(aPlan([aCommandStep({ reason: '  ' })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('has no reason')
  })

  it('refuses a step with no label', () => {
    const validation = validatePlan(aPlan([aCommandStep({ label: '' })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('has no label')
  })

  it('refuses a command the project did not declare', () => {
    const validation = validatePlan(
      aPlan([aCommandStep({ command: { argv: ['npm', 'run', 'build'], cwd: ROOT }, label: 'npm run build' })]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    // **The policy's own words**, not this file's opinion.
    expect(validation.reason).toContain('the project did not declare this command')
  })

  it('refuses a command that would run outside the workspace', () => {
    const validation = validatePlan(
      aPlan([aCommandStep({ command: { argv: ['npm', 'test'], cwd: '/elsewhere' } })]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('outside the workspace')
  })

  it('refuses a command that is not of the shape a command may be', () => {
    const validation = validatePlan(
      aPlan([aCommandStep({ command: { argv: ['npm', 'test'], cwd: ROOT, shell: 'bash' } })]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    // **The validator's own words** — so this check and the policy's own
    // check of the same command can be told apart. The policy says *"does not
    // have the shape"*; this file says *"does not carry a command of the
    // shape"*.
    expect(validation.reason).toContain('does not carry a command of the shape')
  })

  it('refuses a step that does not say what it expects of the command', () => {
    const validation = validatePlan(aPlan([aCommandStep({ expects: undefined })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('does not say what it expects of the command')
  })

  it('refuses a step that does not say how strong a failure of it is', () => {
    const validation = validatePlan(aPlan([aCommandStep({ strength: undefined })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('does not say how strong a failure of it is')
  })

  it('refuses a step that does not say what the command is bound to', () => {
    const validation = validatePlan(aPlan([aCommandStep({ binding: undefined })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('does not say what the command is bound to')
  })

  it('refuses a risk that is not a risk class', () => {
    const validation = validatePlan(aPlan([aCommandStep({ risk: 'dangerous' })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('"read", "write" or "destructive"')
  })

  it('refuses a risk that is below the floor', () => {
    const validation = validatePlan(aPlan([aCommandStep({ risk: 'read' })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    // **A claim is not an omission** — and it is never quietly raised.
    expect(validation.reason).toContain('may "write"')
    expect(validation.reason).toContain('the plan calls it "read"')
  })

  it('refuses a destructive step', () => {
    const validation = validatePlan(aPlan([aCommandStep({ risk: 'destructive' })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('only a person can authorise')
  })

  it('refuses an expectation that is not the declaration\'s', () => {
    const validation = validatePlan(
      aPlan([aCommandStep({ expects: { kind: 'exit_code', success: 0 } })]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    // **The declaration's own words** — a test command is judged on its exit
    // code *and* on what it reported.
    expect(validation.reason).toContain('exit_code_and_output')
  })

  it('refuses a strength that is not the kind\'s', () => {
    const validation = validatePlan(aPlan([aCommandStep({ strength: 'value' })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    // **A plan cannot promote its own guess into a confirmed bug** (D-041).
    expect(validation.reason).toContain('property of its kind')
  })

  it('refuses a binding that is not the declaration\'s', () => {
    const validation = validatePlan(aPlan([aCommandStep({ binding: { kind: 'argv' } })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('package.json#test')
  })

  it('refuses a label that is not the command', () => {
    const validation = validatePlan(aPlan([aCommandStep({ label: 'npm run something' })]), context)

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    // **The label is what the person approves.**
    expect(validation.reason).toContain('the label is what the person approves')
  })
})

describe('an artefact step that could never be judged', () => {
  it('refuses an artefact step that follows nothing', () => {
    const validation = validatePlan(
      aPlan([aCommandStep(), anArtefactStep({ after: 'step-9' })]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('no earlier step in this plan runs it')
  })

  it('refuses an artefact step that follows a later step', () => {
    const validation = validatePlan(
      aPlan([anArtefactStep({ after: 'step-2' }), aCoverageStep()]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    // **The command it judges has not run yet.**
    expect(validation.reason).toContain('no earlier step in this plan runs it')
  })

  it('refuses an artefact step that follows another artefact step', () => {
    const validation = validatePlan(
      aPlan([
        aCommandStep(),
        aCoverageStep(),
        anArtefactStep(),
        anArtefactStep({ id: 'step-4', after: 'step-3' }),
      ]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('that step is not a command step')
  })

  it('refuses an artefact the command never asked for', () => {
    const validation = validatePlan(
      aPlan([aCommandStep(), anArtefactStep({ after: 'step-1' })]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('asked for no artefact')
  })

  it('refuses an artefact that is not the one the command asked for', () => {
    const validation = validatePlan(
      aPlan([
        aCommandStep(),
        aCoverageStep(),
        anArtefactStep({ artefact: { kind: 'coverage', relativePath: 'coverage/lcov.info' } }),
      ]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('coverage/lcov.info')
  })

  it('refuses an expectation that is not the command\'s own', () => {
    const validation = validatePlan(
      aPlan([
        aCommandStep(),
        aCoverageStep(),
        anArtefactStep({ expects: { kind: 'exit_code_and_output', success: 0 } }),
      ]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain("the command's own exit code")
  })

  it('refuses a strength that is not the kind\'s', () => {
    const validation = validatePlan(
      aPlan([
        aCommandStep(),
        aCoverageStep(),
        anArtefactStep({ strength: 'rule' }),
      ]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('property of its kind')
  })

  it('refuses an artefact step with no label of its own', () => {
    const validation = validatePlan(
      aPlan([
        aCommandStep(),
        aCoverageStep(),
        anArtefactStep({ label: '' }),
      ]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('has no label')
  })

  it('refuses an artefact step whose label is not the artefact', () => {
    // **The label is what the person approves** (rule 8) — so an artefact step
    // whose label names something other than the artefact it checks asks a
    // person to approve one thing and check another. The guard is in the
    // validator; this is the test that can fail when it is broken (rule 9).
    const validation = validatePlan(
      aPlan([
        aCommandStep(),
        aCoverageStep(),
        anArtefactStep({ label: 'coverage/lcov.info' }),
      ]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('the label is what the person approves')
  })

  it('refuses an artefact step that names no command to follow', () => {
    const validation = validatePlan(
      aPlan([aCoverageStep(), anArtefactStep({ after: '  ' })]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('names no command to follow')
  })

  it('refuses an artefact step that does not say what it expects of the artefact', () => {
    const validation = validatePlan(
      aPlan([aCoverageStep(), anArtefactStep({ expects: undefined })]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('does not say what it expects of the artefact')
  })

  it('refuses an artefact step that does not say how strong a failure of it is', () => {
    const validation = validatePlan(
      aPlan([aCoverageStep(), anArtefactStep({ strength: undefined })]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('does not say how strong a failure of it is')
  })

  it('refuses an artefact that is not an artefact', () => {
    const validation = validatePlan(
      aPlan([aCoverageStep(), anArtefactStep({ artefact: 'coverage' })]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('does not carry an artefact')
  })

  it('refuses an artefact that carries a field of its own', () => {
    const validation = validatePlan(
      aPlan([
        aCoverageStep(),
        anArtefactStep({
          artefact: { kind: 'coverage', relativePath: 'coverage', extra: 1 },
        }),
      ]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('"extra"')
  })

  it('refuses an artefact that does not say what kind it is', () => {
    const validation = validatePlan(
      aPlan([aCoverageStep(), anArtefactStep({ artefact: { relativePath: 'coverage' } })]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('does not say what kind it is')
  })

  it('refuses an artefact that does not say where it is', () => {
    const validation = validatePlan(
      aPlan([aCoverageStep(), anArtefactStep({ artefact: { kind: 'coverage' } })]),
      context,
    )

    expect(validation.ok).toBe(false)
    if (validation.ok) return
    expect(validation.reason).toContain('does not say where it is')
  })
})

describe('the door a plan comes through before a person is shown it', () => {
  it('hands over a whole plan', () => {
    const outcome = planForApproval({
      plan: aWholePlan(),
      mode: 'scripted',
      project: context.project,
      workspaceRoot: ROOT,
      repaired: [],
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.plan.steps).toHaveLength(3)
    expect(outcome.repaired).toEqual([])
  })

  it('refuses a plan that is not a plan', () => {
    const outcome = planForApproval({
      plan: aPlan([aCommandStep({ command: { argv: ['npm', 'run', 'build'], cwd: ROOT } })]) as TestPlan,
      mode: 'scripted',
      project: context.project,
      workspaceRoot: ROOT,
      repaired: [],
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).toContain('not a plan the runner can run')
  })

  it('refuses a plan that is not whole', () => {
    // **The planner repairs, and everybody else refuses** (D-043) — and the
    // reason says what was missing, because a person who is told "the plan
    // is not whole" and nothing else cannot fix it.
    const outcome = planForApproval({
      plan: aPlan([aCommandStep({ risk: undefined })]) as TestPlan,
      mode: 'scripted',
      project: context.project,
      workspaceRoot: ROOT,
      repaired: [],
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).toContain('the plan is not whole')
    expect(outcome.reason).toContain('had no risk class')
  })

  it('refuses a plan whose label lies about the path that made it', () => {
    // **A label that can lie is worse than no label** (rule 8).
    const outcome = planForApproval({
      plan: aPlan([aCommandStep()], { plannerMode: 'llm' }) as TestPlan,
      mode: 'scripted',
      project: context.project,
      workspaceRoot: ROOT,
      repaired: [],
    })

    expect(outcome.ok).toBe(false)
    if (outcome.ok) return
    expect(outcome.reason).toContain('a label that can lie is worse than no label')
  })

  it('carries the planner\'s own repairs on, so the person sees them', () => {
    const outcome = planForApproval({
      plan: aWholePlan(),
      mode: 'scripted',
      project: context.project,
      workspaceRoot: ROOT,
      repaired: ['step 0 had no risk class'],
    })

    expect(outcome.ok).toBe(true)
    if (!outcome.ok) return
    expect(outcome.repaired).toEqual(['step 0 had no risk class'])
  })
})

describe('the factory hands over a plan that is whole', () => {
  it('gives a plan the validator accepts, and says nothing was filled in', async () => {
    const choice = await choosePlanner({ project: aProject(), workspaceRoot: ROOT, env: {} })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    expect(choice.mode).toBe('scripted')
    expect(choice.plan.plannerMode).toBe('scripted')
    expect(choice.repaired).toEqual([])

    // **And the plan it hands over is the one the runner will run.**
    const validation = validatePlan(choice.plan, {
      project: aProject(),
      workspaceRoot: ROOT,
    })
    expect(validation.ok).toBe(true)
    if (!validation.ok) return
    expect(validation.repaired).toEqual([])
  })

  it('gives a plan whose steps carry the project\'s own declarations', async () => {
    // **The plan is rebuilt from what was judged** — so the risk, the
    // expectation and the strength are the declarations' own, not a plan's
    // claims about them.
    const choice = await choosePlanner({ project: aProject(), workspaceRoot: ROOT, env: {} })

    expect(choice.ok).toBe(true)
    if (!choice.ok) return
    const step = choice.plan.steps.find((entry) => entry.kind === 'command')
    expect(step?.kind).toBe('command')
    if (step?.kind !== 'command') return
    expect(step.risk).toBe('write')
    expect(step.label).toBe(step.command.argv.join(' '))
    expect(step.strength).toBe('rule')
  })
})

describe('the runner checks the plan again, before it runs', () => {
  it('runs a whole plan', async () => {
    const spawned: string[] = []

    const verification = await verifyProject({
      runId: 'run-whole',
      project: aProject(),
      workspaceRoot: ROOT,
      approve: 'Ploy',
      plan: aWholePlan(),
      readFile,
      spawn: async (input) => {
        spawned.push(input.argv.join(' '))
        return { code: 0, stdout: '5 tests passed', stderr: '', durationMs: 1 }
      },
    })

    expect(spawned).toEqual(['npm test', 'vitest run --coverage'])
    expect(verification.steps[0]?.status).toBe('passed')
    // **And the plan that ran is the one that was judged.**
    expect(verification.plan.steps).toHaveLength(3)
  })

  it('refuses a plan that is not a plan', async () => {
    await expect(
      verifyProject({
        runId: 'run-not-a-plan',
        project: aProject(),
        workspaceRoot: ROOT,
        approve: 'Ploy',
        plan: aPlan([aCommandStep({ command: { argv: ['npm', 'run', 'build'], cwd: ROOT } })]) as TestPlan,
        readFile,
      }),
    ).rejects.toThrow(NotWholePlanError)
  })

  it('refuses a plan that is not whole', async () => {
    // **A repair now would be a change to the plan the person said yes to**
    // (D-043) — so the runner refuses, and says what was missing.
    await expect(
      verifyProject({
        runId: 'run-not-whole',
        project: aProject(),
        workspaceRoot: ROOT,
        approve: 'Ploy',
        plan: aPlan([aCommandStep({ risk: undefined })]) as TestPlan,
        readFile,
      }),
    ).rejects.toThrow(/the plan is not whole/)
  })

  it('spawns nothing when the plan is refused', async () => {
    const spawned: string[] = []

    await expect(
      verifyProject({
        runId: 'run-not-whole',
        project: aProject(),
        workspaceRoot: ROOT,
        approve: 'Ploy',
        plan: aPlan([aCommandStep({ risk: undefined })]) as TestPlan,
        readFile,
        spawn: async (input) => {
          spawned.push(input.argv.join(' '))
          return { code: 0, stdout: '', stderr: '', durationMs: 1 }
        },
      }),
    ).rejects.toThrow(NotWholePlanError)

    expect(spawned).toEqual([])
  })
})
