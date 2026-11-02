import { approvalPrompt, type Proposal } from '../core/planning/gate'
import type { FileReader } from '../core/project/detector'
import type { GitRunner } from '../core/git/diff-reader'
import type { SpawnRunner } from '../core/execution/executor'
import type { AnalysisSession } from '../core/analyze'

/**
 * The command — "analyze this change" (E1-T7).
 *
 * > The **first command** — "analyze this change" — which proposes and asks
 *
 * **It proposes and asks. It does not run.** The running is the executor's
 * job, and the executor asks the gate again before it spawns — so the order
 * here is the same order the arena runs in: **read, propose, ask, and only
 * then, on the other side of a yes, run.**
 *
 * **It does not import the editor's API.** The editor is reached through a
 * **port** (`EditorPort`), which is what makes this module testable without
 * an editor and what keeps the only `vscode` import in the extension's one
 * entry file.
 *
 * **A refusal is a normal outcome.** The person may dismiss the picker, type
 * nothing, or say a name that is not a name — and in each case **nothing
 * runs**, and the refusal is **recorded with its reason**.
 */

/** One proposal, as the person chooses between them. */
export type ProposalChoice = {
  /** The proposal's id. */
  readonly id: string
  /** The command, as a person reads it. */
  readonly label: string
  /** The risk and the reason, in one line. */
  readonly detail: string
}

/**
 * The editor, as this module needs it.
 *
 * **A small port, on purpose.** The extension's entry file builds it from
 * `vscode`; a test builds it from a record. The module never learns which.
 */
export type EditorPort = {
  /** The workspace's root, or `undefined` when no folder is open. */
  workspaceRoot(): string | undefined
  /** Something went well. */
  showInformation(message: string): void
  /** Something was refused, and the person should know why. */
  showWarning(message: string): void
  /** Something broke. */
  showError(message: string): void
  /** The command's captured output. */
  showOutput(text: string): void
  /** Let the person choose one of the proposals. */
  chooseProposal(choices: readonly ProposalChoice[]): Promise<string | undefined>
  /** Ask for the person's name — the approval is worthless without it. */
  askName(prompt: string): Promise<string | undefined>
}

/** What the command did. */
export type AnalyzeOutcome =
  /** No folder is open, so there is no project to analyse. */
  | { readonly status: 'no-workspace' }
  /** The project declared nothing the extension may run. */
  | { readonly status: 'nothing-to-propose'; readonly refused: readonly { readonly label: string; readonly reason: string }[] }
  /** A command was proposed and **nobody said yes**. */
  | { readonly status: 'refused'; readonly label: string; readonly reason: string }
  /** The analysis itself failed — git could not answer, most likely. */
  | { readonly status: 'failed'; readonly reason: string }
  /** A command ran, because a person said yes. */
  | {
      readonly status: 'ran'
      readonly proposal: Proposal
      readonly exitCode: number | null
      readonly stdout: string
      readonly stderr: string
      readonly durationMs: number
    }

/** The choices, as the picker shows them. */
function choicesOf(proposals: readonly Proposal[]): ProposalChoice[] {
  return proposals.map((proposal) => ({
    id: proposal.id,
    label: proposal.label,
    detail: `${proposal.risk} — ${proposal.reason}`,
  }))
}

/** What the analysis found, in one line. */
function summaryOf(files: number, additions: number, deletions: number): string {
  return `${files} file(s) changed (+${additions} −${deletions})`
}

/**
 * Analyse the change, propose, and ask.
 *
 * **The order is the design.** Nothing runs until a person has said yes, by
 * name, to the exact command that was shown.
 */
export async function analyzeChange(input: {
  /** The editor, as a port. */
  editor: EditorPort
  /** The session that holds the proposals. */
  session: AnalysisSession
  /** How a file is read. */
  readFile: FileReader
  /** How git is run. */
  git: GitRunner
  /** How a process is spawned — the seam, so a test need not start one. */
  spawn?: SpawnRunner
}): Promise<AnalyzeOutcome> {
  const { editor, session } = input

  const cwd = editor.workspaceRoot()
  if (cwd === undefined) {
    editor.showWarning(
      'BOT BOSS ARENA: open a folder first — there is no project to analyse without one.',
    )
    return { status: 'no-workspace' }
  }

  let analysis
  try {
    analysis = await session.analyze({ cwd, readFile: input.readFile, git: input.git })
  } catch (error) {
    // **A failure to read is not an absence of changes.** The reader throws
    // when git could not answer, and the person is told so — because a
    // silent "nothing changed here" is a statement about the world that
    // nothing checked.
    const reason = error instanceof Error ? error.message : String(error)
    editor.showError(`BOT BOSS ARENA: the analysis failed — ${reason}`)
    return { status: 'failed', reason }
  }

  editor.showInformation(
    `BOT BOSS ARENA: ${summaryOf(analysis.diff.files.length, analysis.diff.additions, analysis.diff.deletions)}`,
  )

  if (analysis.proposals.length === 0) {
    const reasons = analysis.refused
      .map((entry) => `${entry.label}: ${entry.reason}`)
      .join('\n')
    editor.showWarning(
      `BOT BOSS ARENA: nothing here may be run.\n${reasons || 'the project declared no command the extension knows.'}`,
    )
    return {
      status: 'nothing-to-propose',
      refused: analysis.refused.map((entry) => ({ label: entry.label, reason: entry.reason })),
    }
  }

  const chosenId = await editor.chooseProposal(choicesOf(analysis.proposals))
  if (chosenId === undefined) {
    const reason = 'the person chose nothing to approve, and nothing runs without a yes'
    await session.refuse({
      label: analysis.proposals.map((proposal) => proposal.label).join(', '),
      reason,
    })
    editor.showWarning(`BOT BOSS ARENA: ${reason}`)
    return {
      status: 'refused',
      label: analysis.proposals.map((proposal) => proposal.label).join(', '),
      reason,
    }
  }

  const proposal = session.proposal(chosenId)
  if (proposal === undefined) {
    // The picker offered a proposal the session does not have. That cannot
    // happen through the editor, and the gate would refuse it anyway.
    return {
      status: 'refused',
      label: chosenId,
      reason: 'there is no proposal with this id, and nothing runs that was never proposed',
    }
  }

  editor.showInformation(`BOT BOSS ARENA — this command will run:\n${approvalPrompt(proposal)}`)

  const name = await editor.askName(
    `Type your name to approve "${proposal.label}", or press Escape to refuse.`,
  )
  if (name === undefined || name.trim() === '') {
    const reason = 'the person did not type a name, and an approval with nobody on it is not one'
    await session.refuse({ label: proposal.label, reason })
    editor.showWarning(`BOT BOSS ARENA: ${reason}`)
    return { status: 'refused', label: proposal.label, reason }
  }

  const approval = await session.approve({
    proposalId: proposal.id,
    name,
    covers: proposal.risk,
  })
  if (!approval.ok) {
    editor.showWarning(`BOT BOSS ARENA: ${approval.reason}`)
    return { status: 'refused', label: proposal.label, reason: approval.reason }
  }

  const run = await session.run({
    proposalId: proposal.id,
    approval: approval.approval,
    ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
  })
  if (!run.ok) {
    editor.showWarning(`BOT BOSS ARENA: ${run.reason}`)
    return { status: 'refused', label: proposal.label, reason: run.reason }
  }

  editor.showOutput(
    [
      `$ ${run.proposal.command.argv.join(' ')}`,
      `exit code: ${run.exitCode === null ? 'none' : run.exitCode}`,
      `duration: ${run.durationMs} ms`,
      '',
      run.stdout,
      run.stderr === '' ? '' : `--- stderr ---\n${run.stderr}`,
    ].join('\n'),
  )
  editor.showInformation(
    `BOT BOSS ARENA: ${run.proposal.label} finished — exit code ${run.exitCode === null ? 'none' : run.exitCode}.`,
  )

  return {
    status: 'ran',
    proposal: run.proposal,
    exitCode: run.exitCode,
    stdout: run.stdout,
    stderr: run.stderr,
    durationMs: run.durationMs,
  }
}
