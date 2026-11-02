import { createHash } from 'node:crypto'
import path from 'node:path'

import { z } from 'zod'

import { CommandSchema, riskAtLeast, type Command } from './command-policy'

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

/** What the gate decided. */
export type GateVerdict =
  | { ok: true; digest: string }
  | { ok: false; code: GateCode; reason: string }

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
 * What the person is shown.
 *
 * **The exact command, the working directory, the risk class and the reason**
 * — in that order, because that is the order a person reads them in. The
 * person is asked to approve *this text*, and the digest that binds the
 * approval is computed from the command this text describes.
 */
export function approvalPrompt(proposal: Proposal): string {
  return [
    `Command: ${proposal.command.argv.join(' ')}`,
    `Working directory: ${proposal.command.cwd}`,
    `Risk: ${proposal.risk}`,
    `Reason: ${proposal.reason}`,
  ].join('\n')
}
