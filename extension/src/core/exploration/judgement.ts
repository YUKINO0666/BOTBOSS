import {
  judgeCommand,
  riskAtLeast,
  RISK_ORDER,
  type PermittedCommand,
  type RiskClass,
} from '../planning/command-policy'

import { suggestionIdFor, type Suggestion, type SuggestionCode } from './suggestion'

/**
 * The Explorer's judgement (E8-T2).
 *
 * > is it inside the scope? is it destructive? does it fit what the run left?
 * > is it ambiguous? — **each refusal with its own reason**
 *
 * ## Why this module is pure
 *
 * **It reads no file and spawns nothing.** Everything it is asked about is
 * given to it: the commands the project declared, the commands the run
 * already ran, the files that changed, and the ceiling the person approved.
 * That is what makes it **testable against a project that does not exist** —
 * and a suggestion can be judged for a project the extension has never seen.
 *
 * ## The order of the checks is the order of the promise
 *
 * The same order the arena's Explorer uses (D-048), read in the extension's
 * own terms:
 *
 * 1. **Is it a suggestion at all** — is the command one the project declared?
 * 2. **Does it understate what it does** — a risk below the project's own
 *    floor is refused, and a **missing** risk is repaired **upwards** (only
 *    omissions are repaired, and only upwards — D-043).
 * 3. **Does it say why** — a suggestion with no reason is not one to act on.
 * 4. **Does it say what it is about** — the files of the change, which is
 *    what makes a suggestion point at something rather than at everything.
 * 5. **Is it inside the scope** — the ceiling the person approved.
 * 6. **Is it destructive** — and no approval covers one.
 * 7. **Does it fit what the run left** — the Explorer looks for what the run
 *    did **not** look at.
 *
 * ## One rule, one place
 *
 * **The command's own risk comes from the policy** (`judgeCommand`), not from
 * a second table here: the Explorer, the planner and the runner must agree
 * about what a command costs, or the floor the model is shown would not be
 * the floor the runner enforces.
 */

/** One suggestion, as it was proposed. */
export type SuggestionCandidate = {
  /** The project's own id for the command. */
  readonly commandId: string
  /** Why this command, in terms of this change. */
  readonly reason: string
  /** The files of the change this suggestion is about. */
  readonly files: readonly string[]
  /** What the command costs — when the proposer said so. */
  readonly risk?: RiskClass
}

/** What the judgement decided. */
export type SuggestionVerdict =
  | {
      ok: true
      /** The suggestion, whole. */
      readonly suggestion: Suggestion
      /** What was repaired, in words — **only omissions are repaired**. */
      readonly repaired: readonly string[]
    }
  | {
      ok: false
      /** The named refusal. */
      readonly code: SuggestionCode
      /** Why, in words a person can be shown. */
      readonly reason: string
    }

/** The refusal of a command the policy itself refused. */
export const POLICY_REFUSED_CODE = 'POLICY_REFUSED' as const

/**
 * Judge one suggestion.
 *
 * **Every refusal has its own words**, and the words say *which* rule was
 * hit — a refusal that said "that is not allowed" would leave the person
 * guessing, and a person who cannot act on a refusal cannot.
 */
export function judgeSuggestion(input: {
  /** The suggestion, as it was proposed. */
  readonly candidate: SuggestionCandidate
  /** The run it belongs to. */
  readonly runId: string
  /** The commands the project itself declared. */
  readonly permitted: readonly PermittedCommand[]
  /** The root of the workspace. */
  readonly workspaceRoot: string
  /** The strongest thing the person's approval covers. */
  readonly ceiling: RiskClass
  /** The commands the run already ran — their argv, exactly. */
  readonly ranArgvs: readonly (readonly string[])[]
  /** The files that changed. */
  readonly changedFiles: readonly string[]
  /** What a command may cost at most — the executor's own timeout. */
  readonly costMs: number
  /** Where the suggestion came from. */
  readonly source: 'scripted' | 'llm'
}): SuggestionVerdict {
  const { candidate } = input
  const repaired: string[] = []

  // 1. **Is it a suggestion at all?**
  //
  //    **The command is the project's own** — by the project's own id, never
  //    by an argv of its own making.
  const declared = input.permitted.find((entry) => entry.id === candidate.commandId)
  if (declared === undefined) {
    return {
      ok: false,
      code: 'NOT_DECLARED',
      reason:
        'the project did not declare this command, and a command nobody declared is a command the extension invented',
    }
  }

  // **And the policy's own answer to it** — the same function the planner and
  // the runner use.
  const verdict = judgeCommand({
    command: declared.command,
    workspaceRoot: input.workspaceRoot,
    permitted: input.permitted,
  })
  if (!verdict.ok) {
    return {
      ok: false,
      code: verdict.code === 'DESTRUCTIVE' ? 'DESTRUCTIVE' : POLICY_REFUSED_CODE,
      reason: verdict.reason,
    }
  }

  // 2. **Does it understate what it does?**
  //
  //    **The floor is the policy's own** — the stronger of the shape's floor
  //    and the project's declaration. A suggestion that says less than that is
  //    refused; a suggestion that says **nothing** is repaired **upwards**,
  //    and only omissions are ever repaired (D-043).
  const floor = verdict.risk
  if (candidate.risk !== undefined) {
    // **The floor is strictly stronger than what the suggestion said** — and
    // that is the only case that is refused. A suggestion that says exactly
    // the floor is right, and a suggestion that says more is the tool's own
    // answer anyway.
    if (RISK_ORDER.indexOf(floor) > RISK_ORDER.indexOf(candidate.risk)) {
      return {
        ok: false,
        code: 'RISK_TOO_LOW',
        reason: `the suggestion says the command costs "${candidate.risk}", and the project declared it "${floor}" — a command may not look cheaper than it is`,
      }
    }
  } else {
    repaired.push(`the risk was missing and was set to "${floor}", the least this command can carry`)
  }
  const risk = candidate.risk === undefined ? floor : stronger(candidate.risk, floor)

  // 3. **Does it say why?**
  const reason = candidate.reason.trim()
  if (reason === '') {
    return {
      ok: false,
      code: 'NO_REASON',
      reason: 'the suggestion says no reason, and a suggestion nobody can read is not one to act on',
    }
  }

  // 4. **Does it say what it is about?**
  //
  //    **A suggestion points into the change** — the same rule the risk
  //    hypotheses follow (D-086), and for the same reason: a suggestion that
  //    points at nothing is not a suggestion.
  if (candidate.files.length === 0) {
    return {
      ok: false,
      code: 'NO_FILE',
      reason:
        'the suggestion names no file of the change, and a suggestion that does not say what it is about could be about anything',
    }
  }
  const changed = new Set(input.changedFiles)
  for (const file of candidate.files) {
    const path = file.trim()
    if (path === '') {
      return {
        ok: false,
        code: 'NO_FILE',
        reason:
          'the suggestion names no file of the change, and a suggestion that does not say what it is about could be about anything',
      }
    }
    if (!changed.has(path)) {
      return {
        ok: false,
        code: 'FILE_NOT_CHANGED',
        reason: `the suggestion points at "${path}", and that file did not change — a suggestion points into the change`,
      }
    }
  }
  const files = candidate.files.map((file) => file.trim()).filter((file) => file !== '')

  // 5. **Is it inside the scope?**
  //
  //    **The ceiling is the person's own approval**, and an approval for
  //    `read` does not cover a `write`.
  if (!riskAtLeast(input.ceiling, risk)) {
    return {
      ok: false,
      code: 'OUT_OF_SCOPE',
      reason: `the command is "${risk}" and the approval covers "${input.ceiling}" — a command beyond the approval is not one the person agreed to`,
    }
  }

  // 6. **Is it destructive?**
  //
  //    **No approval covers a destructive command** — the gate's own rule
  //    (D-051), and the Explorer keeps it.
  if (risk === 'destructive') {
    return {
      ok: false,
      code: 'DESTRUCTIVE',
      reason: 'a destructive command is never covered by a general approval',
    }
  }

  // 7. **Does it fit what the run left?**
  //
  //    **The Explorer looks for what the run did not look at** — a command the
  //    run already ran is not a thing to try again, it is a thing already
  //    tried.
  const ran = input.ranArgvs.some(
    (argv) => argv.length === declared.command.argv.length && argv.every((part, index) => part === declared.command.argv[index]),
  )
  if (ran) {
    return {
      ok: false,
      code: 'ALREADY_DONE',
      reason: 'the run already ran this command, and the Explorer looks for what the run did not look at',
    }
  }

  return {
    ok: true,
    suggestion: {
      id: suggestionIdFor(input.runId, declared.id),
      runId: input.runId,
      commandId: declared.id,
      label: declared.command.argv.join(' '),
      risk,
      reason,
      files,
      costMs: input.costMs,
      source: input.source,
    },
    repaired,
  }
}

/** The stronger of two risk classes. */
function stronger(a: RiskClass, b: RiskClass): RiskClass {
  const order: readonly RiskClass[] = ['read', 'write', 'destructive']
  return order.indexOf(a) >= order.indexOf(b) ? a : b
}
