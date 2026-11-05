import path from 'node:path'

import { z } from 'zod'

import type { Binding } from './script-binding'

/**
 * The command policy (E1-T4, EXTENSION_SPEC §6.1).
 *
 * > The extension may execute a command only if **all** of these hold:
 * >
 * > 1. The command is **allowlisted by shape** — a known runner for a known
 * >    framework, matched against the project's own detected configuration.
 * >    A command the extension *invented* is refused.
 * > 2. The command is **bound to the discovered project** — the working
 * >    directory is inside the workspace, and the argument list contains no
 * >    path outside it.
 * > 3. A **person approved that exact command**, by name, for that exact
 * >    argv and working directory.
 * > 4. The command's **risk class** is within what the approval covers.
 *
 * This module answers the first two. The third and fourth are the gate's
 * (`./gate.ts`), and the order is the order of the list: **a command that is
 * not allowlisted never reaches the person**, because there is nothing to
 * approve.
 *
 * **It is pure.** It reads no file, spawns nothing, and takes the project's
 * own declared commands as an argument — so a test can ask it about a
 * command the project never had.
 *
 * **The shape of the schema is the arena's** (D-035's action schema): a Zod
 * schema, `.strict()`, so a command object cannot carry a field its shape
 * does not have. A command with an extra field is a command nobody designed.
 *
 * **And the schema is applied, not merely written down.** A schema nobody
 * parses is a decoration — the arena's rule about checks that cannot fail
 * applies here too. So `judgeCommand` **parses the command before it judges
 * it**, and a command that is not of the shape a command may be is refused
 * with `MALFORMED` before any other question is asked.
 */

/** One command: what to run, and where. */
export const CommandSchema = z
  .object({
    /** The executable and its arguments — **an array**, never a string. */
    argv: z.array(z.string().min(1)).min(1),
    /** The directory it runs in. */
    cwd: z.string().min(1),
  })
  .strict()

/** One command: what to run, and where. */
export type Command = z.infer<typeof CommandSchema>

/**
 * How much a command can do to the world.
 *
 * **The arena's own vocabulary** (D-041's risk classes), so a reader who
 * knows the arena knows this table:
 *
 * - `read` — it looks and nothing else. A typecheck, a linter.
 * - `write` — it may change files in the project. A test suite writes
 *   coverage and snapshots; this is the honest floor for a test command.
 * - `destructive` — it may remove what is there, or send something away.
 *
 * **The classes are ordered**, and the order is what an approval is measured
 * against: an approval that covers `write` does not cover `destructive`.
 */
export type RiskClass = 'read' | 'write' | 'destructive'

/** The risk classes, weakest first. */
export const RISK_ORDER: readonly RiskClass[] = ['read', 'write', 'destructive']

/** Is `risk` at least as strong as `floor`? */
export function riskAtLeast(risk: RiskClass, floor: RiskClass): boolean {
  return RISK_ORDER.indexOf(risk) >= RISK_ORDER.indexOf(floor)
}

/** The stronger of two risk classes. */
export function strongerRisk(a: RiskClass, b: RiskClass): RiskClass {
  return RISK_ORDER.indexOf(a) >= RISK_ORDER.indexOf(b) ? a : b
}

/**
 * One shape a command may have.
 *
 * A shape is **a runner the extension knows how to read**: `npm test`,
 * `vitest run`, `pytest`, `cargo test`. The extension does not run commands
 * it cannot recognise — that is the whole point of the allowlist. A command
 * the extension invented is a command nobody reviewed.
 */
export type CommandShape = {
  /** What the shape is called, in words. */
  readonly id: string
  /** The command as a person would read it. */
  readonly label: string
  /** The least this shape can do. */
  readonly risk: RiskClass
  /** Does this argv have this shape? */
  readonly matches: (argv: readonly string[]) => boolean
}

/** Is this argv exactly `npm test`? */
function isNpmTest(argv: readonly string[]): boolean {
  return argv.length === 2 && argv[0] === 'npm' && argv[1] === 'test'
}

/** Is this argv `npm run <script>`? */
function isNpmRun(argv: readonly string[]): boolean {
  return argv.length === 3 && argv[0] === 'npm' && argv[1] === 'run'
}

/** Is this argv `pnpm test`? */
function isPnpmTest(argv: readonly string[]): boolean {
  return argv.length === 2 && argv[0] === 'pnpm' && argv[1] === 'test'
}

/** Is this argv `pnpm run <script>`? */
function isPnpmRun(argv: readonly string[]): boolean {
  return argv.length === 3 && argv[0] === 'pnpm' && argv[1] === 'run'
}

/** Is this argv `yarn test`? */
function isYarnTest(argv: readonly string[]): boolean {
  return argv.length === 2 && argv[0] === 'yarn' && argv[1] === 'test'
}

/** Is this argv `yarn run <script>`? */
function isYarnRun(argv: readonly string[]): boolean {
  return argv.length === 3 && argv[0] === 'yarn' && argv[1] === 'run'
}

/** Is this argv `vitest run …`? (`vitest` alone would watch for ever.) */
function isVitestRun(argv: readonly string[]): boolean {
  return argv.length >= 2 && argv[0] === 'vitest' && argv[1] === 'run'
}

/** Is this argv `jest …`? */
function isJest(argv: readonly string[]): boolean {
  return argv.length >= 1 && argv[0] === 'jest'
}

/** Is this argv `playwright test …`? */
function isPlaywrightTest(argv: readonly string[]): boolean {
  return argv.length >= 2 && argv[0] === 'playwright' && argv[1] === 'test'
}

/** Is this argv `pytest …` or `python -m pytest …`? */
function isPytest(argv: readonly string[]): boolean {
  if (argv[0] === 'pytest') return true
  return argv.length >= 3 && argv[0] === 'python' && argv[1] === '-m' && argv[2] === 'pytest'
}

/** Is this argv `cargo test …`? */
function isCargoTest(argv: readonly string[]): boolean {
  return argv.length >= 2 && argv[0] === 'cargo' && argv[1] === 'test'
}

/** Is this argv `go test …`? */
function isGoTest(argv: readonly string[]): boolean {
  return argv.length >= 2 && argv[0] === 'go' && argv[1] === 'test'
}

/** Is this argv `make <target>`? */
function isMake(argv: readonly string[]): boolean {
  return argv.length >= 2 && argv[0] === 'make'
}

/** Is this argv `tsc --noEmit`? (A typecheck that writes is not a typecheck.) */
function isTypecheck(argv: readonly string[]): boolean {
  return argv.length >= 2 && argv[0] === 'tsc' && argv.includes('--noEmit')
}

/** Is this argv `eslint …`? */
function isEslint(argv: readonly string[]): boolean {
  return argv.length >= 1 && argv[0] === 'eslint'
}

/**
 * The allowlist.
 *
 * **Every shape here is a command that looks at the project.** There is no
 * shape that removes something, installs something, or sends something
 * away: `rm`, `git push`, `npm publish`, `cargo clean` and `docker system
 * prune` are **not** in this table, and a command that matches no shape is
 * refused. That is not a gap in the list — it is the list.
 *
 * The risk classes are the **floor** of the shape, not its promise: a
 * command the project declared as `read` stays `read`, and a command the
 * project declared as `write` stays `write`.
 */
export const ALLOWED_SHAPES: readonly CommandShape[] = [
  { id: 'npm-test', label: 'npm test', risk: 'write', matches: isNpmTest },
  { id: 'npm-run', label: 'npm run <script>', risk: 'write', matches: isNpmRun },
  { id: 'pnpm-test', label: 'pnpm test', risk: 'write', matches: isPnpmTest },
  { id: 'pnpm-run', label: 'pnpm run <script>', risk: 'write', matches: isPnpmRun },
  { id: 'yarn-test', label: 'yarn test', risk: 'write', matches: isYarnTest },
  { id: 'yarn-run', label: 'yarn run <script>', risk: 'write', matches: isYarnRun },
  { id: 'vitest-run', label: 'vitest run', risk: 'write', matches: isVitestRun },
  { id: 'jest', label: 'jest', risk: 'write', matches: isJest },
  { id: 'playwright-test', label: 'playwright test', risk: 'write', matches: isPlaywrightTest },
  { id: 'pytest', label: 'pytest', risk: 'write', matches: isPytest },
  { id: 'cargo-test', label: 'cargo test', risk: 'write', matches: isCargoTest },
  { id: 'go-test', label: 'go test', risk: 'write', matches: isGoTest },
  { id: 'make', label: 'make <target>', risk: 'write', matches: isMake },
  { id: 'typecheck', label: 'tsc --noEmit', risk: 'read', matches: isTypecheck },
  { id: 'eslint', label: 'eslint', risk: 'read', matches: isEslint },
]

/**
 * The shapes that are **known and refused**, and why.
 *
 * These are listed so that a refusal can say *"that is a destructive
 * command"* instead of *"that is not on the list"*. A person who proposed
 * `git push` deserves to be told the truth about it.
 */
export const KNOWN_DESTRUCTIVE_SHAPES: readonly { id: string; label: string }[] = [
  { id: 'rm', label: 'rm' },
  { id: 'git-push', label: 'git push' },
  { id: 'git-clean', label: 'git clean' },
  { id: 'npm-publish', label: 'npm publish' },
  { id: 'cargo-clean', label: 'cargo clean' },
  { id: 'make-clean', label: 'make clean' },
  { id: 'docker-prune', label: 'docker system prune' },
]

/** A command the project itself declared. */
export type PermittedCommand = {
  /** The project's own name for it. */
  readonly id: string
  /** The command, as the project wrote it. */
  readonly command: Command
  /** The risk the project declared for it — the floor, never a discount. */
  readonly risk: RiskClass
  /**
   * What kind of command it is.
   *
   * **A test** runs the project's tests and says something about them; **a
   * check** (a typecheck, a lint) looks at the code and says whether it is
   * well-formed. The difference matters to the **expectation**: a test
   * command's result is judged on its exit code **and** on what it reported,
   * because a test runner that printed nothing has reported nothing, while a
   * typecheck that printed nothing has said everything it had to say.
   *
   * **It is read from the project's own declaration** — the name of the
   * script, or the tool the marker file names — and it is never guessed from
   * the command's shape.
   */
  readonly kind: 'test' | 'check'
  /** Where the declaration was read from, in words. */
  readonly source: string
  /**
   * **What the command is bound to** (E3-T8).
   *
   * **A command that runs a script the project declared is bound to that
   * script's own text** — an npm script, a Makefile target. A command the
   * project declared another way (`vitest run`, `pytest`, `cargo test`) runs
   * no declared script, and is bound by the argv and the working directory
   * alone.
   *
   * **It is read where the declaration was read** — the digest is of the
   * script's text, taken from the same file the declaration came from — so
   * the binding cannot be stronger than the declaration.
   */
  readonly binding: Binding
}

/** Why a command was refused. */
export type PolicyCode =
  /** The command is not one the project declared. */
  | 'NOT_DECLARED'
  /** The command has a shape the extension does not know. */
  | 'UNKNOWN_SHAPE'
  /** The command has a known destructive shape. */
  | 'DESTRUCTIVE'
  /** The working directory is outside the workspace. */
  | 'OUTSIDE_WORKSPACE'
  /** An argument points outside the workspace. */
  | 'ARGUMENT_OUTSIDE_WORKSPACE'
  /** The command is not of the shape a command may be. */
  | 'MALFORMED'

/** What the policy decided. */
export type PolicyVerdict =
  | {
      ok: true
      /** The command, as it will be shown. */
      command: Command
      /** The risk it actually carries — the stronger of the shape's and the declared one. */
      risk: RiskClass
      /** The shape it matched. */
      shape: CommandShape
      /** The project's own name for it. */
      id: string
      /** What kind of command the project declared it to be. */
      kind: 'test' | 'check'
    }
  | { ok: false; code: PolicyCode; reason: string }

/** Is `candidate` inside `root`? */
export function isInside(root: string, candidate: string): boolean {
  const relative = path.relative(path.resolve(root), path.resolve(candidate))
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

/**
 * The arguments that could name a path.
 *
 * A flag's value may carry the path (`--config=playwright.config.ts`), so the
 * part after the first `=` is looked at too. **A flag on its own is not a
 * path** — `--watch` is not a file called `watch`.
 */
function pathLikeArguments(argv: readonly string[]): string[] {
  const paths: string[] = []
  for (const argument of argv.slice(1)) {
    if (argument.startsWith('-')) {
      const equals = argument.indexOf('=')
      if (equals >= 0) paths.push(argument.slice(equals + 1))
      continue
    }
    paths.push(argument)
  }
  return paths
}

/**
 * Judge a command against the policy.
 *
 * The order of the checks is the order of the promise: **first** the command
 * must be of the shape a command may be at all, **then** it must be one the
 * project declared, **then** it must have a shape the extension knows, **and
 * then** it must stay inside the workspace. A command that fails the first
 * check never reaches the person.
 */
export function judgeCommand(input: {
  /** The command to judge. */
  command: Command
  /** The root of the workspace — nothing outside it may be touched. */
  workspaceRoot: string
  /** The commands the project itself declared. */
  permitted: readonly PermittedCommand[]
}): PolicyVerdict {
  const { workspaceRoot, permitted } = input

  // 0. **Is the command of the shape a command may be?**
  //
  // **The schema is applied, not merely written down.** A command carrying a
  // field of its own — a `shell`, a `sudo`, anything the extension did not
  // design — is refused before any other question is asked, because a
  // command the extension cannot read is a command it cannot show the
  // person either. The refused shape is the arena's own rule (D-035): **no
  // payload rides along with an otherwise-valid action.**
  const parsed = CommandSchema.safeParse(input.command)
  if (!parsed.success) {
    return {
      ok: false,
      code: 'MALFORMED',
      reason:
        'the command does not have the shape a command may have, and a command the extension cannot read is a command it will not run',
    }
  }
  const command = parsed.data

  // 1. **Did the project declare this command?**
  //
  // **The argv is what is compared.** The working directory is checked
  // separately, and it is checked *after* this — because a command whose
  // directory is outside the workspace deserves the more specific refusal
  // ("it would run outside the workspace"), not the vague one ("the project
  // did not declare it").
  const declared = permitted.find(
    (entry) =>
      entry.command.argv.length === command.argv.length &&
      entry.command.argv.every((argument, index) => argument === command.argv[index]),
  )
  if (declared === undefined) {
    return {
      ok: false,
      code: 'NOT_DECLARED',
      reason:
        'the project did not declare this command, and a command nobody declared is a command the extension invented',
    }
  }

  // 2. **Is the shape one the extension knows?**
  const shape = ALLOWED_SHAPES.find((candidate) => candidate.matches(command.argv))
  if (shape === undefined) {
    const destructive = KNOWN_DESTRUCTIVE_SHAPES.find((candidate) =>
      candidate.label.split(' ').every((word, index) => command.argv[index] === word),
    )
    if (destructive !== undefined) {
      return {
        ok: false,
        code: 'DESTRUCTIVE',
        reason: `"${destructive.label}" is a destructive command, and a destructive command is never covered by a general approval`,
      }
    }
    return {
      ok: false,
      code: 'UNKNOWN_SHAPE',
      reason: `the extension does not know how to read this command, and it runs nothing it cannot read`,
    }
  }

  // 3. **Is the working directory inside the workspace?**
  if (!isInside(workspaceRoot, command.cwd)) {
    return {
      ok: false,
      code: 'OUTSIDE_WORKSPACE',
      reason: 'the command would run outside the workspace, and the extension runs nothing outside it',
    }
  }

  // 4. **Does any argument point outside the workspace?**
  for (const argument of pathLikeArguments(command.argv)) {
    if (argument === '') continue
    const absolute = path.isAbsolute(argument)
    const climbs = argument.split(path.sep).includes('..')
    if (!absolute && !climbs) continue
    if (!isInside(workspaceRoot, path.resolve(command.cwd, argument))) {
      return {
        ok: false,
        code: 'ARGUMENT_OUTSIDE_WORKSPACE',
        reason: `the argument "${argument}" points outside the workspace, and the extension runs nothing outside it`,
      }
    }
  }

  return {
    ok: true,
    command,
    risk: strongerRisk(shape.risk, declared.risk),
    shape,
    id: declared.id,
    kind: declared.kind,
  }
}
