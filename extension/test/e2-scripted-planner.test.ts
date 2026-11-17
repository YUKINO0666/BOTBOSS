import { describe, expect, it } from 'vitest'

import type { PermittedCommand } from '../src/core/planning/command-policy'
import {
  artefactAskedForBy,
  type CommandStep,
} from '../src/core/planning/plan'
import { buildScriptedPlan } from '../src/core/planning/scripted-planner'
import type { ProjectProfile } from '../src/core/project/detector'
import { aScriptBinding } from './fixtures/script-binding'

/**
 * The scripted planner (E2-T1).
 *
 * > a plan built from the project's **own** commands by the extension's own
 * > rules, with no model and no key — labelled `scripted`
 *
 * ## The rules this file exists to keep
 *
 * 1. **A command the project did not declare is not in the plan.**
 * 2. **A refused command is refused in words**, and it is shown — a refusal
 *    a person can read is the difference between a boundary and a shrug.
 * 3. **An artefact step exists only when the command's own text asks for
 *    it.** A plan that checked for a report the project never promised would
 *    report a failure the project never made.
 * 4. **The label is `scripted`** (rule 8) — and it stays `scripted`.
 * 5. **The binding travels with the step** (E3-T8) — what the command runs
 *    is part of what the plan asks a person to approve.
 *
 * ## Rule 9
 *
 * Each of those is shown failing: a command the policy refuses, a command
 * that asks for no coverage, and a project that declares a tool the plan
 * must not guess at.
 */

/** The workspace every test in this file happens in. */
const ROOT = '/workspace/project'

/** The text of the project's own `test` script. */
const TEST_SCRIPT = 'vitest run'

/** A command the project declared. */
function declared(overrides: Partial<PermittedCommand> = {}): PermittedCommand {
  return {
    id: 'npm:test',
    command: { argv: ['npm', 'test'], cwd: ROOT },
    risk: 'write',
    kind: 'test',
    source: 'package.json#scripts.test',
    // **The project declared a script, so the command is bound to that
    // script's own text** (E3-T8) — and the text here is the same one the
    // detector would have read out of `package.json`.
    binding: aScriptBinding('package.json', 'test', TEST_SCRIPT),
    ...overrides,
  }
}

/** A project, in the shape the planner reads. */
function aProject(overrides: Partial<ProjectProfile> = {}): ProjectProfile {
  return {
    root: ROOT,
    language: 'javascript',
    framework: 'next',
    packageManager: 'npm',
    testFramework: 'vitest',
    testCommands: [declared()],
    sources: ['package.json'],
    ...overrides,
  }
}

/** The command steps of a plan. */
function commandSteps(plan: ReturnType<typeof buildScriptedPlan>): CommandStep[] {
  return plan.steps.filter((step): step is CommandStep => step.kind === 'command')
}

describe('the plan is the project own commands', () => {
  it('is labelled scripted, so a reader knows who wrote it', () => {
    const plan = buildScriptedPlan({ project: aProject(), workspaceRoot: ROOT })
    expect(plan.plannerMode).toBe('scripted')
  })

  it('holds one step for each command the project declared', () => {
    const plan = buildScriptedPlan({ project: aProject(), workspaceRoot: ROOT })
    expect(commandSteps(plan)).toHaveLength(1)
    expect(commandSteps(plan)[0]?.command.argv).toEqual(['npm', 'test'])
  })

  it('gives every step the reason the project own file gives', () => {
    const plan = buildScriptedPlan({ project: aProject(), workspaceRoot: ROOT })
    expect(commandSteps(plan)[0]?.reason).toContain('package.json#scripts.test')
  })

  it('summarises the plan in the project own words', () => {
    const plan = buildScriptedPlan({ project: aProject(), workspaceRoot: ROOT })
    expect(plan.summary).toContain('package.json')
  })

  it('says the plan is empty when the project declared nothing', () => {
    const plan = buildScriptedPlan({
      project: aProject({ testCommands: [], sources: [] }),
      workspaceRoot: ROOT,
    })
    expect(plan.steps).toHaveLength(0)
    expect(plan.summary).toContain('no test command')
  })
})

describe('a check comes before a test, and each keeps the project own order', () => {
  it('puts the read-only check first', () => {
    const plan = buildScriptedPlan({
      project: aProject({
        testCommands: [
          declared(),
          declared({
            id: 'npm:typecheck',
            command: { argv: ['npm', 'run', 'typecheck'], cwd: ROOT },
            risk: 'read',
            kind: 'check',
            source: 'package.json#scripts.typecheck',
            // **Its own script, and its own text** (E3-T8).
            binding: aScriptBinding('package.json', 'typecheck', 'tsc --noEmit'),
          }),
        ],
      }),
      workspaceRoot: ROOT,
    })
    expect(commandSteps(plan)[0]?.label).toBe('npm run typecheck')
    expect(commandSteps(plan)[1]?.label).toBe('npm test')
  })
})

describe('the expectation is the kind own business', () => {
  it('asks a test command for its exit code and its output', () => {
    const plan = buildScriptedPlan({ project: aProject(), workspaceRoot: ROOT })
    expect(commandSteps(plan)[0]?.expects).toEqual({
      kind: 'exit_code_and_output',
      success: 0,
    })
  })

  it('asks a check for its exit code alone', () => {
    const plan = buildScriptedPlan({
      project: aProject({
        testCommands: [
          declared({
            id: 'npm:typecheck',
            command: { argv: ['npm', 'run', 'typecheck'], cwd: ROOT },
            risk: 'read',
            kind: 'check',
            source: 'package.json#scripts.typecheck',
            // **Its own script, and its own text** (E3-T8).
            binding: aScriptBinding('package.json', 'typecheck', 'tsc --noEmit'),
          }),
        ],
      }),
      workspaceRoot: ROOT,
    })
    expect(commandSteps(plan)[0]?.expects).toEqual({ kind: 'exit_code', success: 0 })
  })

  it('makes a command a rule — the project wrote down what passing means', () => {
    const plan = buildScriptedPlan({ project: aProject(), workspaceRoot: ROOT })
    expect(commandSteps(plan)[0]?.strength).toBe('rule')
  })
})

/**
 * **The binding travels with the step** (E3-T8).
 *
 * The plan is what a person is asked to approve, so what the command *runs*
 * has to be part of it — and the plan must not **make the binding up**: it
 * carries the one the declaration came with.
 */
describe('the step carries the binding the declaration came with', () => {
  it('carries the script the project declared', () => {
    const plan = buildScriptedPlan({ project: aProject(), workspaceRoot: ROOT })
    expect(commandSteps(plan)[0]?.binding).toEqual(
      aScriptBinding('package.json', 'test', TEST_SCRIPT),
    )
  })

  it('carries the fact that a tool-declared command runs no script', () => {
    const plan = buildScriptedPlan({
      project: aProject({
        testCommands: [
          declared({
            id: 'vitest:run',
            command: { argv: ['vitest', 'run'], cwd: ROOT },
            source: 'package.json#devDependencies.vitest',
            binding: { kind: 'argv' },
          }),
        ],
      }),
      workspaceRoot: ROOT,
    })
    expect(commandSteps(plan)[0]?.binding).toEqual({ kind: 'argv' })
  })

  it('does not invent a binding for a step that runs nothing', () => {
    const plan = buildScriptedPlan({
      project: aProject({
        testCommands: [
          declared({
            id: 'vitest:run',
            command: { argv: ['vitest', 'run', '--coverage'], cwd: ROOT },
            source: 'package.json#devDependencies.vitest',
            binding: { kind: 'argv' },
          }),
        ],
      }),
      workspaceRoot: ROOT,
    })
    const artefact = plan.steps.find((step) => step.kind === 'artefact')
    // **An artefact step runs nothing**, so there is nothing to bind.
    expect(artefact && 'binding' in artefact).toBe(false)
  })
})

describe('an artefact step exists only when the command asked for one', () => {
  it('asks for the coverage report when the command said --coverage', () => {
    const plan = buildScriptedPlan({
      project: aProject({
        testCommands: [
          declared({
            id: 'vitest:run',
            command: { argv: ['vitest', 'run', '--coverage'], cwd: ROOT },
            source: 'package.json#devDependencies.vitest',
            // **A tool the project declared, not a script of its own** — so
            // the command runs no declared script, and the binding is the
            // argv and the working directory alone (E3-T8).
            binding: { kind: 'argv' },
          }),
        ],
      }),
      workspaceRoot: ROOT,
    })
    const artefacts = plan.steps.filter((step) => step.kind === 'artefact')
    expect(artefacts).toHaveLength(1)
    expect(artefacts[0]?.artefact).toEqual({ kind: 'coverage', relativePath: 'coverage' })
  })

  it('names the command the artefact belongs to', () => {
    const plan = buildScriptedPlan({
      project: aProject({
        testCommands: [
          declared({
            id: 'vitest:run',
            command: { argv: ['vitest', 'run', '--coverage'], cwd: ROOT },
            source: 'package.json#devDependencies.vitest',
            // **A tool the project declared, not a script of its own** — so
            // the command runs no declared script, and the binding is the
            // argv and the working directory alone (E3-T8).
            binding: { kind: 'argv' },
          }),
        ],
      }),
      workspaceRoot: ROOT,
    })
    const command = commandSteps(plan)[0]
    const artefact = plan.steps.find((step) => step.kind === 'artefact')
    expect(artefact?.kind === 'artefact' ? artefact.after : undefined).toBe(command?.id)
  })

  it('makes an artefact a value — the plan may be wrong about where it is', () => {
    const plan = buildScriptedPlan({
      project: aProject({
        testCommands: [
          declared({
            id: 'vitest:run',
            command: { argv: ['vitest', 'run', '--coverage'], cwd: ROOT },
            source: 'package.json#devDependencies.vitest',
            // **A tool the project declared, not a script of its own** — so
            // the command runs no declared script, and the binding is the
            // argv and the working directory alone (E3-T8).
            binding: { kind: 'argv' },
          }),
        ],
      }),
      workspaceRoot: ROOT,
    })
    const artefact = plan.steps.find((step) => step.kind === 'artefact')
    expect(artefact?.strength).toBe('value')
  })

  it('asks for nothing when the command said nothing about coverage', () => {
    const plan = buildScriptedPlan({
      project: aProject({
        testCommands: [
          declared({
            id: 'vitest:run',
            command: { argv: ['vitest', 'run'], cwd: ROOT },
            source: 'package.json#devDependencies.vitest',
            // **A tool the project declared, not a script of its own** (E3-T8).
            binding: { kind: 'argv' },
          }),
        ],
      }),
      workspaceRoot: ROOT,
    })
    expect(plan.steps.filter((step) => step.kind === 'artefact')).toHaveLength(0)
  })

  it('does not look for a coverage report in a project that declares another tool', () => {
    const asked = artefactAskedForBy(
      aProject({ testFramework: 'mocha' }),
      ['mocha', '--coverage'],
    )
    expect(asked).toBeUndefined()
  })

  it('looks for the coverage report of a project that declares vitest', () => {
    const asked = artefactAskedForBy(aProject(), ['vitest', 'run', '--coverage'])
    expect(asked).toEqual({ kind: 'coverage', relativePath: 'coverage' })
  })

  it('does not mistake a flag that only looks like one', () => {
    const asked = artefactAskedForBy(aProject(), ['vitest', 'run', '--coverage-report'])
    expect(asked).toBeUndefined()
  })
})

describe('a command the policy refuses is refused in words', () => {
  it('refuses a destructive command the project declared', () => {
    const plan = buildScriptedPlan({
      project: aProject({
        testCommands: [
          declared({
            id: 'rm',
            command: { argv: ['rm', '-rf', 'dist'], cwd: ROOT },
            source: 'package.json#scripts.clean',
            // **No script of its own** — and the policy refuses it anyway.
            binding: { kind: 'argv' },
          }),
        ],
      }),
      workspaceRoot: ROOT,
    })
    expect(plan.steps).toHaveLength(0)
    expect(plan.refused).toHaveLength(1)
    expect(plan.refused[0]?.code).toBe('DESTRUCTIVE')
    expect(plan.refused[0]?.reason).not.toBe('')
  })

  it('refuses a command whose shape the extension does not know', () => {
    const plan = buildScriptedPlan({
      project: aProject({
        testCommands: [
          declared({
            id: 'strange',
            command: { argv: ['wat', '--do-it'], cwd: ROOT },
            source: 'package.json#scripts.wat',
            // **No script of its own** — and the policy refuses it anyway.
            binding: { kind: 'argv' },
          }),
        ],
      }),
      workspaceRoot: ROOT,
    })
    expect(plan.steps).toHaveLength(0)
    expect(plan.refused[0]?.code).toBe('UNKNOWN_SHAPE')
  })

  it('refuses a command that would run outside the workspace', () => {
    const plan = buildScriptedPlan({
      project: aProject({
        testCommands: [
          declared({
            id: 'outside',
            command: { argv: ['npm', 'test'], cwd: '/somewhere/else' },
            // **No script of its own** — and the policy refuses it anyway.
            binding: { kind: 'argv' },
          }),
        ],
      }),
      workspaceRoot: ROOT,
    })
    expect(plan.steps).toHaveLength(0)
    expect(plan.refused[0]?.code).toBe('OUTSIDE_WORKSPACE')
  })
})
