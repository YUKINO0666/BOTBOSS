import { judgeCommand, type PermittedCommand, type PolicyCode, type PolicyVerdict } from './command-policy'

/**
 * The declared commands, judged **once** (E3-T2).
 *
 * > **One implementation, so the two paths cannot drift apart.**
 *
 * Three places need the answer to the same question — *which of the
 * project's commands may be run, and what does each one really carry?*:
 *
 * 1. the **scripted planner**, which runs every command that is allowed;
 * 2. the **prompt** (E3-T2), which shows the model the commands it may
 *    choose — and the risk each one carries, so a model that names a risk
 *    below the floor is refusing itself;
 * 3. the **mapping** (E3-T2), which turns the model's answer into a plan.
 *
 * If those three judged the commands separately, they would drift — and the
 * drift would show up as a model that is shown a floor the runner does not
 * use, so **every answer is refused** and the extension looks broken. The
 * arena's rule is the same one: *one implementation, so the two paths cannot
 * drift apart* (`src/llm/plan-schema.ts`).
 *
 * **It is pure.** It reads no file and spawns nothing; the policy's own
 * rules do the work.
 */

/** A command the policy allowed, with the declaration it came from. */
export type AllowedCommand = {
  /** What the policy decided. */
  readonly verdict: Extract<PolicyVerdict, { ok: true }>
  /** The project's own declaration of it. */
  readonly declared: PermittedCommand
}

/** A command the policy refused, with the reason it gave. */
export type RefusedCommand = {
  /** The command, as a person reads it. */
  readonly label: string
  /** The named refusal. */
  readonly code: PolicyCode
  /** Why, in words a person can be shown. */
  readonly reason: string
}

/** What the policy decided about every command the project declared. */
export type JudgedCommands = {
  /** The commands that may be run — in the order the project declared them. */
  readonly allowed: readonly AllowedCommand[]
  /** The commands that may not, each with the policy's own reason. */
  readonly refused: readonly RefusedCommand[]
}

/**
 * Judge every command the project declared.
 *
 * **The order is the declaration's order** — the project listed them, and the
 * list is kept as it was written. Ordering the *plan* is another matter
 * (the scripted planner puts a check before a test); this function only
 * answers the question the three callers above share.
 */
export function judgeDeclaredCommands(input: {
  /** The commands the project itself declared. */
  readonly permitted: readonly PermittedCommand[]
  /** The root of the workspace — nothing outside it may be touched. */
  readonly workspaceRoot: string
}): JudgedCommands {
  const allowed: AllowedCommand[] = []
  const refused: RefusedCommand[] = []

  for (const declared of input.permitted) {
    const verdict = judgeCommand({
      command: declared.command,
      workspaceRoot: input.workspaceRoot,
      permitted: input.permitted,
    })

    const label = declared.command.argv.join(' ')

    if (!verdict.ok) {
      refused.push({ label, code: verdict.code, reason: verdict.reason })
      continue
    }

    allowed.push({ verdict, declared })
  }

  return { allowed, refused }
}
