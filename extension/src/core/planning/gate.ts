import { createHash } from 'node:crypto'
import path from 'node:path'

import { z } from 'zod'

import { CommandSchema, riskAtLeast, type Command } from './command-policy'
import { BindingSchema, type Binding } from './script-binding'

/**
 * The gate (E1-T5, EXTENSION_SPEC §6.1, goal G1).
 *
 * > Every command that touches the machine is shown to a person — the exact
 * > command, the working directory, the risk class, the reason it was chosen —
 * > and it runs only after that person approves it, by name, for that exact
 * > command.
 *
 * **This is the arena's plan-confirm gate, transplanted** (D-035, D-044): the
 * approval is bound to a **digest of the thing that was shown**, so an
 * approval can never be spent on something the person did not see. The
 * arena's rule was *"the server keeps the plan and the browser names it by
 * id"*, because a browser could otherwise send a plan of its own making
 * alongside the digest. Here the same trick is needed in a different place:
 * the **digest covers the exact argv and the exact working directory**, so a
 * caller who wants a different command cannot carry an approval over to it.
 *
 * **And since E3-T8 the approval binds a third thing: the project's own
 * script** (D-068 §6). A command like `npm test` is a **pointer** — what
 * runs is whatever `scripts.test` says today — so the argv alone does not say
 * what would run. The script's text is bound by its **digest**, and the
 * executor reads the script **again at the moment of the spawn**: a script
 * that changed is refused, with that reason. See `judgeScriptBinding` below,
 * and `./script-binding.ts` for how a command's script is found.
 *
 * **The checks are in the order that makes each answer the most useful one**,
 * exactly as the arena's gate is:
 *
 * 0. **Are these the shapes they claim to be?** The approval and the
 *    proposal are **parsed**, not merely read: an approval that carries a
 *    command of its own, or a proposal that carries a field of its own, is
 *    refused before anything is compared.
 * 1. **Did anybody say yes?** An approval with nobody's name on it is not an
 *    approval.
 * 2. **Is the approval of *this* command?** The digest must match.
 * 3. **Does the approval cover this much?** An approval for `read` does not
 *    cover a `write`, and no approval covers a `destructive` one — that is
 *    the last question the policy answers before it ever gets here.
 *
 * Pure: it takes a proposal and an approval and answers with words.
 */

/** What is shown to the person, and what an approval is bound to. */
export const ProposalSchema = z
  .object({
    /** The proposal's own id — what the person approves *by*. */
    id: z.string().min(1),
    /** The command, in full. */
    command: CommandSchema,
    /** What it may do to the world. */
    risk: z.enum(['read', 'write', 'destructive']),
    /** Why it was chosen — in words, from the project itself. */
    reason: z.string().min(1),
    /** The command as a person reads it. */
    label: z.string().min(1),
    /**
     * **What the command is bound to** — the argv and the working directory,
     * and, when the command runs a script the project declared, **the script's
     * own text** (E3-T8, D-068 §6).
     *
     * **The binding is what the person was shown.** A command like
     * `npm test` runs whatever `scripts.test` says, so the thing a person
     * approves is the script as well as the argv — and the gate checks the
     * script again at the moment of the spawn.
     */
    binding: BindingSchema,
  })
  .strict()

/** What is shown to the person, and what an approval is bound to. */
export type Proposal = z.infer<typeof ProposalSchema>

/** What the person said. */
export const ApprovalSchema = z
  .object({
    /** The digest of the proposal this approval is for. */
    digest: z.string().min(1),
    /** **The person's name.** Without it, there is no approval. */
    name: z.string().min(1),
    /** The strongest thing this approval covers. */
    covers: z.enum(['read', 'write', 'destructive']),
    /**
     * **The digest of the project script this approval covers** (E3-T8).
     *
     * **It is there exactly when the command runs a script the project
     * declared** — an npm script, a Makefile target. A command that runs no
     * declared script carries no digest, because there is no script to
     * cover.
     *
     * **The digest, never the text.** The script's text may name a path, a
     * secret or a person; what the approval needs is to know that the text
     * has not changed.
     */
    scriptDigest: z.string().min(1).optional(),
  })
  .strict()

/** What the person said. */
export type Approval = z.infer<typeof ApprovalSchema>

/** Why an approval was refused. */
export type GateCode =
  /** There is no approval, or nobody is named on it. */
  | 'NO_NAME'
  /** The approval is of a different command. */
  | 'NOT_BOUND'
  /** The approval does not cover what the command may do. */
  | 'RISK_NOT_COVERED'
  /** The approval, or the proposal, is not the shape it must be. */
  | 'MALFORMED'
  /**
   * **The project's script changed** after it was shown (E3-T8).
   *
   * The command is the same command, and the argv is the same argv — but the
   * script it runs is not the script that was approved, so the approval no
   * longer covers it.
   */
  | 'SCRIPT_CHANGED'
  /**
   * **The project's script could not be read** (E3-T8).
   *
   * The file is not there, or it cannot be parsed, or the reader was not
   * given. **The extension cannot confirm the approval covers what would
   * run**, and it does not run it.
   */
  | 'SCRIPT_UNREADABLE'

/** What the gate decided. */
export type GateVerdict =
  | { ok: true; digest: string }
  | { ok: false; code: GateCode; reason: string }

/**
 * The reason a **plan nobody approved** does not run.
 *
 * **One sentence, in one place** ✅ ✅ — because the headless, the hook and
 * the panel are three doors into the same journey ✅ ✅, and a door that
 * refused in its own words would be a **second vocabulary for the same
 * refusal** ✅ ✅ — and two vocabularies drift ✅ ✅.
 *
 * **It says what happened, not what to do** ✅ — the reason is for a reader,
 * and a reason that told the reader what to do would be an instruction in a
 * place that only reports ✅ ✅.
 */
export const NO_APPROVAL_REASON =
  'nobody approved the plan, and nothing runs without a yes'

/**
 * The digest of a command.
 *
 * **The exact argv and the exact working directory**, hashed. Nothing else
 * is in it: not the reason (a person may reword a reason without the
 * command changing — and a person who changes the *command* must be asked
 * again), not the risk class (that comes from the command, and the command
 * is what is hashed), and not the time.
 *
 * The working directory is **resolved** before it is hashed, so `./tests` and
 * the directory it names are the same command — a person is not asked twice
 * for the same thing because a path was written differently.
 */
export function digestOf(command: Command): string {
  const canonical = JSON.stringify({
    argv: command.argv,
    cwd: path.resolve(command.cwd),
  })
  return createHash('sha256').update(canonical).digest('hex')
}

/**
 * Judge an approval.
 *
 * The approval is optional in the input on purpose: the gate has to be able
 * to say *"nobody said yes"* rather than to be handed an approval it cannot
 * refuse.
 *
 * **The shapes are checked, not merely described.** The approval and the
 * proposal are **parsed** before they are judged, and a shape that does not
 * hold is a refusal (`MALFORMED`) — an approval that carries a command of
 * its own is not the approval that was asked for, and a proposal that
 * carries a field of its own is not the thing the person was shown. This is
 * the arena's own rule (D-035): **no payload rides along with an
 * otherwise-valid object.**
 */
export function judgeApproval(
  proposal: Proposal,
  approval: Approval | undefined,
): GateVerdict {
  if (approval === undefined) {
    return {
      ok: false,
      code: 'NO_NAME',
      reason: 'nobody approved this command, and a command nobody approved does not run',
    }
  }

  // **The approval's own shape.** A name that is not a name is the one
  // failure with a reason the person understands, so it keeps its own code;
  // everything else — a field the approval does not have, a `covers` that is
  // not a risk class — is `MALFORMED`.
  const parsedApproval = ApprovalSchema.safeParse(approval)
  if (!parsedApproval.success) {
    if (parsedApproval.error.issues[0]?.path[0] === 'name') {
      return {
        ok: false,
        code: 'NO_NAME',
        reason: 'the approval names nobody, and an approval with nobody on it is not one',
      }
    }
    return {
      ok: false,
      code: 'MALFORMED',
      reason:
        'the approval is not the shape an approval may be, and an approval that carries anything else is not the approval that was asked for',
    }
  }

  if (parsedApproval.data.name.trim() === '') {
    return {
      ok: false,
      code: 'NO_NAME',
      reason: 'the approval names nobody, and an approval with nobody on it is not one',
    }
  }

  // **The proposal's own shape.** The proposal is what the person was shown;
  // a proposal that carries anything else is not that thing.
  const parsedProposal = ProposalSchema.safeParse(proposal)
  if (!parsedProposal.success) {
    return {
      ok: false,
      code: 'MALFORMED',
      reason:
        'the proposal is not the shape a proposal may be, and nothing that was not shown may run',
    }
  }

  const digest = digestOf(parsedProposal.data.command)
  if (parsedApproval.data.digest !== digest) {
    return {
      ok: false,
      code: 'NOT_BOUND',
      reason:
        'this approval is for a different command, and an approval covers exactly the command it was given for',
    }
  }

  if (!riskAtLeast(parsedApproval.data.covers, parsedProposal.data.risk)) {
    return {
      ok: false,
      code: 'RISK_NOT_COVERED',
      reason: `the approval covers "${parsedApproval.data.covers}", and this command may "${parsedProposal.data.risk}"`,
    }
  }

  return { ok: true, digest }
}

/**
 * Judge the **script binding** (E3-T8, D-068 §6).
 *
 * ## Why this is a second question and not a third field
 *
 * The binding cannot be judged from the proposal and the approval alone: it
 * has to be compared with **what the script says now**, and only the file
 * system knows that. So the judgment is pure and takes the third fact as an
 * argument — the executor reads the file and hands the answer here.
 *
 * ## The order is the order of the promise
 *
 * 1. **Could the script be read at all?** No → refused. An extension that
 *    cannot confirm what would run does not run it.
 * 2. **Does the approval cover a script at all?** It must, exactly when the
 *    command runs one — **both ways**. An approval without a script digest
 *    for a script-bound command is refused; an approval *with* one for a
 *    command that runs no script is refused too, because it was given for
 *    something else.
 * 3. **Is the script the one that was shown?** The file and the name must
 *    match: a command shown bound to `Makefile#test` that runs
 *    `package.json#test` is not the thing that was shown.
 * 4. **Has the script changed?** Its digest must still be the one the
 *    approval carries, and the one the proposal showed. A script that
 *    changed is refused **with that reason**, because a person who approved
 *    a script needs to know the script is not that one any more.
 */
export function judgeScriptBinding(input: {
  /** What the person was shown. */
  readonly shown: Binding
  /** The digest of the script the person approved — nothing when there was none. */
  readonly approved: string | undefined
  /** What the script says now — `null` when it could not be read. */
  readonly current: Binding | null
}): { ok: true } | { ok: false; code: GateCode; reason: string } {
  const { shown, approved, current } = input

  // 1. **Could the script be read?**
  if (current === null) {
    return {
      ok: false,
      code: 'SCRIPT_UNREADABLE',
      reason:
        "the project's script could not be read, so the extension cannot confirm that the approval covers what would run",
    }
  }

  // 2. **Does the command run a script at all?**
  if (current.kind === 'argv') {
    if (approved !== undefined) {
      return {
        ok: false,
        code: 'NOT_BOUND',
        reason:
          'the approval was given for a command that runs a project script, and this command runs none',
      }
    }
    if (shown.kind !== 'argv') {
      return {
        ok: false,
        code: 'NOT_BOUND',
        reason:
          'the command was shown bound to a project script, and the command does not run one',
      }
    }
    return { ok: true }
  }

  // 3. **The approval must cover the script that runs.**
  if (approved === undefined) {
    return {
      ok: false,
      code: 'NOT_BOUND',
      reason:
        "the approval does not cover the project's script this command runs, and a script nobody approved is not approved",
    }
  }
  if (shown.kind !== 'script') {
    return {
      ok: false,
      code: 'NOT_BOUND',
      reason:
        'the command was shown without a project script, and it runs one, so what was shown is not what would run',
    }
  }
  if (shown.file !== current.file || shown.name !== current.name) {
    return {
      ok: false,
      code: 'NOT_BOUND',
      reason: `the command was shown bound to ${shown.file}#${shown.name}, and it runs ${current.file}#${current.name}`,
    }
  }

  // 4. **Has the script changed?**
  if (approved !== current.digest) {
    return {
      ok: false,
      code: 'SCRIPT_CHANGED',
      reason: `the project's script ${current.file}#${current.name} changed after it was approved, so the approval no longer covers it`,
    }
  }
  if (shown.digest !== current.digest) {
    return {
      ok: false,
      code: 'SCRIPT_CHANGED',
      reason: `the project's script ${current.file}#${current.name} changed after it was shown, so what was shown is not what would run`,
    }
  }

  return { ok: true }
}

/**
 * What the person is shown.
 *
 * **The exact command, the working directory, the risk class and the reason**
 * — in that order, because that is the order a person reads them in. The
 * person is asked to approve *this text*, and the digest that binds the
 * approval is computed from the command this text describes.
 *
 * **And the script, when the command runs one** (E3-T8): the file it is in
 * and the name it has. The text itself is not printed here — the panel shows
 * it — but a person is told *which* script they are approving, because that
 * is the third thing the approval is bound to.
 */
export function approvalPrompt(proposal: Proposal): string {
  const lines = [
    `Command: ${proposal.command.argv.join(' ')}`,
    `Working directory: ${proposal.command.cwd}`,
    `Risk: ${proposal.risk}`,
    `Reason: ${proposal.reason}`,
  ]
  // **The script, when the command runs one** (E3-T8). The approval is bound
  // to it, so a person is told which script they are approving — the file it
  // is in and the name it has.
  if (proposal.binding.kind === 'script') {
    lines.push(`Script: ${proposal.binding.file}#${proposal.binding.name}`)
  }
  return lines.join('\n')
}
