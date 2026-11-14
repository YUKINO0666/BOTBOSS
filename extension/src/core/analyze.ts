import { detectProject, type FileReader } from './project/detector'
import { readDiff, type DiffScope, type DiffSummary, type GitRunner } from './git/diff-reader'
import { executeApproved, type SpawnRunner } from './execution/executor'
import { analyzeImpact, type ImpactAnalysis } from './impact/radius'
import {
  digestOf,
  judgeApproval,
  type Approval,
  type Proposal,
} from './planning/gate'
import { judgeCommand, type PermittedCommand, type PolicyCode } from './planning/command-policy'
import { memoryRunLog, type RunLogWriter } from './run-log'

/**
 * The analysis (E1-T7's core).
 *
 * > The **first command** — "analyze this change" — which proposes and asks
 *
 * **The order is the design**, and it is the arena's order: **the plan is
 * judged before the executor opens anything**. So this module does three
 * things, in this order and no other:
 *
 * 1. **Read** — the diff and the project's own files.
 * 2. **Propose** — the project's own commands, each one judged by the
 *    policy. A command the policy refuses is **refused with its reason** and
 *    never becomes a proposal.
 * 3. **Ask** — and only then, on the other side of a person's approval, does
 *    the executor run anything.
 *
 * **The proposals live here, not with the caller.** The arena keeps the plan
 * on the server and the browser names it by id (D-044), because a browser
 * that could send a plan *and* its digest could send a plan of its own
 * making and the approval would be a formality. The same trick is needed
 * here: **a caller cannot invent a proposal**, and the digest an approval is
 * bound to is computed from the proposal the extension made.
 *
 * **It knows nothing about the editor.** There is no `vscode` import here —
 * the lint rule says so, and the headless entry (E1-T8) is what proves it.
 */

/** What one analysis found. */
export type Analysis = {
  /** The changes, as a structure. */
  readonly diff: DiffSummary
  /** The project the changes belong to. */
  readonly project: Awaited<ReturnType<typeof detectProject>>
  /**
   * **What the change could break** (E3-T3b).
   *
   * **It is computed here, by pure code**, from the changed files' own
   * imports — so the person is shown a radius that was *measured*, and a
   * file in a language the analyzer has no extractor for is shown as *not
   * computed* rather than as an empty radius.
   */
  readonly impact: ImpactAnalysis
  /** The commands that may be proposed — each one the policy allowed. */
  readonly proposals: readonly Proposal[]
  /** The commands the policy refused, each with the reason it gave. */
  readonly refused: readonly { readonly label: string; readonly code: PolicyCode; readonly reason: string }[]
}

/** Why an approval was refused. */
export type ApprovalCode =
  | 'NO_NAME'
  | 'RISK_NOT_COVERED'
  | 'NOT_APPROVED'
  | 'UNKNOWN_PROPOSAL'
  /** The approval, or the proposal, was not of the shape it must be. */
  | 'MALFORMED'

/** What an approval produced. */
export type ApprovalOutcome =
  | { readonly ok: true; readonly approval: Approval; readonly proposal: Proposal }
  | { readonly ok: false; readonly code: ApprovalCode; readonly reason: string }

/** What running a proposal produced. */
export type RunOutcome =
  | {
      readonly ok: true
      readonly proposal: Proposal
      readonly exitCode: number | null
      readonly stdout: string
      readonly stderr: string
      readonly durationMs: number
    }
  | { readonly ok: false; readonly code: ApprovalCode; readonly reason: string }

/**
 * The session.
 *
 * **One session is one analysis and the proposals that came out of it.** The
 * proposals are held here, and the run asks for one **by id**.
 */
export class AnalysisSession {
  /** The proposals this session made, by id. */
  readonly #proposals = new Map<string, Proposal>()

  /** Where the decisions are recorded. */
  readonly #log: RunLogWriter

  /**
   * **How the project's files are read.**
   *
   * **It is kept because the script has to be read again** (E3-T8): the
   * executor checks, at the moment of the spawn, that the project's script
   * is still the one that was approved. A session that never read the
   * project has no reader, and a script-bound command is then refused —
   * the extension does not run what it cannot confirm.
   */
  #readFile: FileReader | undefined

  /**
   * **The root of the workspace** (P0).
   *
   * **It is kept because the executor asks the policy about it at the moment
   * of the spawn** — the same root the proposals were judged against, so a
   * command that would run outside it is refused again there. A session that
   * never analysed anything has no root, and the executor refuses a command
   * with no root rather than running it.
   */
  #workspaceRoot: string | undefined

  /**
   * **The commands the project declared** (P0).
   *
   * **They are kept for the same reason**: the policy is asked about the
   * project **as it is at the spawn**, so a project that withdrew a command
   * after it was proposed has its withdrawal honoured.
   */
  #permitted: readonly PermittedCommand[] | undefined

  /** How many proposals have been made — the ids are countable. */
  #counter = 0

  constructor(options: { log?: RunLogWriter } = {}) {
    this.#log = options.log ?? memoryRunLog().writer
  }

  /**
   * Read the project and propose what may be run.
   *
   * **Every command the project declared is judged**, and the ones the
   * policy refuses are reported with the policy's own words — a refusal a
   * person can read is the difference between a boundary and a shrug.
   */
  async analyze(input: {
    /** The root of the workspace. */
    cwd: string
    /** Which changes to read. */
    scope?: DiffScope
    /** The two commits, when the scope is a range. */
    range?: { from: string; to: string }
    /** How a file is read. */
    readFile: FileReader
    /** How git is run. */
    git: GitRunner
  }): Promise<Analysis> {
    const diff = await readDiff({
      cwd: input.cwd,
      scope: input.scope ?? 'working-tree',
      ...(input.range === undefined ? {} : { range: input.range }),
      runner: input.git,
    })

    const project = await detectProject({ root: input.cwd, readFile: input.readFile })

    // **The radius is computed from the diff that was just read** — the same
    // changed files, and no other source. It is deterministic: pure code,
    // no model, and the same answer every time.
    const impact = await analyzeImpact({
      root: input.cwd,
      changed: diff.files.map((file) => file.path),
      readFile: input.readFile,
    })

    // **The reader is kept** (E3-T8): the script is read again at the spawn.
    this.#readFile = input.readFile

    // **The workspace root and the project's own commands are kept** (P0):
    // the executor asks the policy about them at the moment of the spawn.
    this.#workspaceRoot = input.cwd
    this.#permitted = project.testCommands

    const proposals: Proposal[] = []
    const refused: { label: string; code: PolicyCode; reason: string }[] = []

    for (const declared of project.testCommands) {
      const verdict = judgeCommand({
        command: declared.command,
        workspaceRoot: input.cwd,
        permitted: project.testCommands,
      })
      const label = declared.command.argv.join(' ')

      if (!verdict.ok) {
        refused.push({ label, code: verdict.code, reason: verdict.reason })
        await this.#log({
          at: new Date().toISOString(),
          kind: 'refused',
          label,
          reason: verdict.reason,
        })
        continue
      }

      this.#counter += 1
      const proposal: Proposal = {
        id: `proposal-${this.#counter}`,
        command: verdict.command,
        risk: verdict.risk,
        reason: `the project declared it in ${declared.source}`,
        label,
        // **What the command is bound to** (E3-T8): the project's own script,
        // read where the declaration was read.
        binding: declared.binding,
      }
      this.#proposals.set(proposal.id, proposal)
      proposals.push(proposal)

      await this.#log({
        at: new Date().toISOString(),
        kind: 'proposed',
        proposalId: proposal.id,
        label,
        risk: proposal.risk,
        reason: proposal.reason,
      })
    }

    return { diff, project, impact, proposals, refused }
  }

  /** The proposal with this id, if the session made one. */
  proposal(id: string): Proposal | undefined {
    return this.#proposals.get(id)
  }

  /**
   * Record a person's approval.
   *
   * **The digest is computed here**, from the proposal the session made — so
   * an approval can only ever be bound to a command the extension itself
   * proposed, and the gate still has the last word on it.
   */
  async approve(input: {
    /** Which proposal. */
    proposalId: string
    /** **The person's name.** */
    name: string
    /** The strongest thing they are agreeing to. */
    covers: Proposal['risk']
  }): Promise<ApprovalOutcome> {
    const proposal = this.#proposals.get(input.proposalId)
    if (proposal === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_PROPOSAL',
        reason: 'there is no proposal with this id, and an approval for nothing approves nothing',
      }
    }

    const approval: Approval = {
      digest: digestOf(proposal.command),
      name: input.name,
      covers: input.covers,
      // **The script's digest, when the command runs one** (E3-T8). This is
      // the third thing the approval is bound to, and it is the digest of the
      // script's text — never the text itself.
      ...(proposal.binding.kind === 'script'
        ? { scriptDigest: proposal.binding.digest }
        : {}),
    }

    const verdict = judgeApproval(proposal, approval)
    if (!verdict.ok) {
      await this.#log({
        at: new Date().toISOString(),
        kind: 'refused',
        proposalId: proposal.id,
        label: proposal.label,
        reason: verdict.reason,
        name: input.name,
      })
      return { ok: false, code: verdict.code as ApprovalCode, reason: verdict.reason }
    }

    await this.#log({
      at: new Date().toISOString(),
      kind: 'approved',
      proposalId: proposal.id,
      label: proposal.label,
      risk: proposal.risk,
      name: input.name,
    })
    return { ok: true, approval, proposal }
  }

  /**
   * Record a refusal that happened **outside** the gate.
   *
   * The person may dismiss the picker or type nothing at all — and in both
   * cases a command was proposed and **did not run**. That is a refusal, and
   * it belongs in the log with its reason: *"the refusal is recorded with
   * its reason"* is the whole of what E1 promises about a refusal.
   */
  async refuse(input: { label: string; reason: string }): Promise<void> {
    await this.#log({
      at: new Date().toISOString(),
      kind: 'refused',
      label: input.label,
      reason: input.reason,
    })
  }

  /**
   * Run a proposal — **if the approval holds**.
   *
   * The executor asks the gate again before it spawns, so this method's own
   * check is belt and braces: **a refusal here is a refusal there too.**
   */
  async run(input: {
    /** Which proposal. */
    proposalId: string
    /** The person's approval. */
    approval: Approval | undefined
    /** How the process is spawned. */
    spawn?: SpawnRunner
  }): Promise<RunOutcome> {
    const proposal = this.#proposals.get(input.proposalId)
    if (proposal === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_PROPOSAL',
        reason: 'there is no proposal with this id, and nothing runs that was never proposed',
      }
    }

    const outcome = await executeApproved({
      proposal,
      approval: input.approval,
      // **The policy, asked at the spawn** (P0) — the root the proposals were
      // judged against, and the project's own commands as they stand now. A
      // session that never analysed a project has neither, and an empty root
      // is refused by the executor rather than run.
      workspaceRoot: this.#workspaceRoot ?? '',
      permitted: this.#permitted ?? [],
      ...(input.spawn === undefined ? {} : { spawn: input.spawn }),
      // **The reader, so the script can be re-checked** (E3-T8). Without it a
      // script-bound command is refused rather than run unchecked.
      ...(this.#readFile === undefined ? {} : { readFile: this.#readFile }),
    })

    if (outcome.status === 'refused') {
      await this.#log({
        at: new Date().toISOString(),
        kind: 'refused',
        proposalId: proposal.id,
        label: proposal.label,
        reason: outcome.reason,
      })
      return { ok: false, code: 'NOT_APPROVED', reason: outcome.reason }
    }

    await this.#log({
      at: new Date().toISOString(),
      kind: 'ran',
      proposalId: proposal.id,
      label: proposal.label,
      exitCode: outcome.result.code,
      durationMs: outcome.result.durationMs,
    })

    return {
      ok: true,
      proposal,
      exitCode: outcome.result.code,
      stdout: outcome.result.stdout,
      stderr: outcome.result.stderr,
      durationMs: outcome.result.durationMs,
    }
  }
}
