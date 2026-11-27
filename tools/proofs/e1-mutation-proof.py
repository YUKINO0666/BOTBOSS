#!/usr/bin/env python3
"""The rule-9 mutation proof for E1 — the extension's consent boundary.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/e1-mutation-proof.py \\
        eslint.config.mjs \\
        extension/src/commands/analyze-change.ts \\
        extension/src/core/analyze.ts \\
        extension/src/core/execution/executor.ts \\
        extension/src/core/git/diff-reader.ts \\
        extension/src/core/git/git-runner.ts \\
        extension/src/core/headless.ts \\
        extension/src/core/planning/command-policy.ts \\
        extension/src/core/planning/gate.ts \\
        extension/src/core/planning/judge-factory.ts \\
        extension/src/core/planning/model-judgement-prompt.ts \\
        extension/src/core/planning/model-judgement-schema.ts \\
        extension/src/core/planning/model-judgement.ts \\
        extension/src/core/project/detector.ts \\
        extension/src/core/project/file-reader.ts \\
        extension/src/core/run-log.ts \\
        extension/src/headless-cli.ts \\
        extension/src/headless.ts \\
        extension/test/analyze.test.ts \\
        extension/test/command-policy.test.ts \\
        extension/test/d204-too-large-diff.test.ts \\
        extension/test/detector.test.ts \\
        extension/test/diff-reader.test.ts \\
        extension/test/e1-exit-criterion.test.ts \\
        extension/test/executor-policy.test.ts \\
        extension/test/executor.test.ts \\
        extension/test/file-reader.test.ts \\
        extension/test/fixtures \\
        extension/test/gate.test.ts \\
        extension/test/git-runner.test.ts \\
        extension/test/headless.test.ts \\
        extension/test/run-log.test.ts \\
        tests/unit/extension-lint-rules.test.ts

The list is **every file the proof may write and every file it needs to
carry into the worktree** — the extension's E1 code is untracked, and a
worktree of `HEAD` alone does not contain it.

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

**Why it carries the working tree, and how.**

The extension's E1 code has **not been committed**, so a worktree of `HEAD`
alone would not contain the thing being proved — and a proof of a state that
does not exist would prove nothing. Two things are carried over:

- **tracked files** are carried with `git apply`, from the diff of the main
  checkout. When the change is committed the diff is empty and this step
  does nothing.
- **untracked files** are copied, because `git diff` cannot carry a file the
  repository has never heard of. The whole of E1's core is untracked.

`ONLY=E108` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.
`PROOF_KEEP=1` keeps the throwaway worktree and prints its path, so a person
can look at what a mutation broke; the worktree is removed otherwise.

The milestone it covers (docs/EXTENSION_PLAN.md §4):

- **E1-T1** — the lint rules, proved against code that breaks them.
- **E1-T2** — the diff reader.
- **E1-T3** — the project detector.
- **E1-T4** — the command policy.
- **E1-T5** — the gate.
- **E1-T6** — the executor and the run log.
- **E1-T7** — the analysis session and the command.
- **E1-T8** — the core's headless entry.

**What is proved, in one line each.**

- The **approval is bound to the command** (E101): an approval of one command
  cannot be spent on another, and cannot be spent in another workspace.
- The **approval has a name on it** (E102), and it **covers the risk** (E103).
- The **allowlist is an allowlist** (E104): a shape the extension does not
  know is refused, and so is a **destructive** command (E107).
- The command **stays inside the workspace** (E105) and its **arguments do
  too** (E106).
- The **executor asks the gate** (E108), **runs only read-only git**
  (E109), **runs git itself** (E110) and **bounds the output** (E111).
- A **failed git is not an empty diff** (E112), a **failed refusal is not a
  crash** (E119), and the **log holds no output** (E120).
- The **reader stays inside the workspace** (E113), and the **detector offers
  only what the project declared** (E114).
- The **headless path needs a name** (E115), an **approval needs a proposal
  that exists** (E116), and the **command asks before it runs** (E117) and
  **shows what is about to run** (E118).
- The **shapes are applied, not merely written down**: the approval's shape
  is checked (E126), the command's shape is checked (E127), the approval's
  schema is **strict** (E128) and the proposal's shape is checked (E129).
  These four exist because the schemas were once written down and **never
  parsed** — a schema nobody applies is a decoration, and the arena's rule
  about checks that cannot fail applies to it too.
- The **numbers belong to the file they are on** (E130): git writes the line
  counts and the path in the **same** record, and a rename's two paths are the
  **next** two. This one exists because the reader got it wrong and a
  **fixture written from the same guess** kept the suite green over a wrong
  answer — so the guard is a test against **real git**, not a recording.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile

# **The rules every proof shares** — what an anchor is, and what a run earned.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from proof_rules import (  # noqa: E402
    EXIT_ALL_RED,
    EXIT_NOT_PROVED,
    EXIT_STALE,
    classify_run,
    clear_results,
    edit_source,
    failed_names,
    report,
    report_stale,
    stale_anchors,
    write_results,
)

# The checkout this script was run from: `tools/proofs/<this file>`.
MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)

# The throwaway worktree, created by `main()` and removed when it is done.
WORKTREE = None

# The bytes of each allowed file, as they were when the proof started.
PRISTINE = {}

# The test file that guards each mutation.
GATE_TEST = "extension/test/gate.test.ts"
POLICY_TEST = "extension/test/command-policy.test.ts"
EXECUTOR_TEST = "extension/test/executor.test.ts"
EXECUTOR_POLICY_TEST = "extension/test/executor-policy.test.ts"
DIFF_TEST = "extension/test/diff-reader.test.ts"
DIFF_REAL_TEST = "extension/test/diff-reader-real-git.test.ts"
RUNNER_TEST = "extension/test/git-runner.test.ts"
READER_TEST = "extension/test/file-reader.test.ts"
DETECTOR_TEST = "extension/test/detector.test.ts"
HEADLESS_TEST = "extension/test/headless.test.ts"
ANALYZE_TEST = "extension/test/analyze.test.ts"
LOG_TEST = "extension/test/run-log.test.ts"
LINT_TEST = "tests/unit/extension-lint-rules.test.ts"
TOO_LARGE_TEST = "extension/test/d204-too-large-diff.test.ts"

MUTATIONS = [
    # --- the gate: the approval is bound to the command ------------------------
    ("E101", "extension/src/core/planning/gate.ts", GATE_TEST,
     "the approval is no longer bound to the command it was given for",
     [("""  const digest = digestOf(parsedProposal.data.command)
  if (parsedApproval.data.digest !== digest) {
    return {
      ok: false,
      code: 'NOT_BOUND',
      reason:
        'this approval is for a different command, and an approval covers exactly the command it was given for',
    }
  }""",
       """  const digest = digestOf(parsedProposal.data.command)""")]),

    ("E102", "extension/src/core/planning/gate.ts", GATE_TEST,
     "an approval with nobody's name on it is accepted",
     [("""  if (parsedApproval.data.name.trim() === '') {
    return {
      ok: false,
      code: 'NO_NAME',
      reason: 'the approval names nobody, and an approval with nobody on it is not one',
    }
  }""",
       """  // the name is not checked""")]),

    ("E103", "extension/src/core/planning/gate.ts", GATE_TEST,
     "an approval that does not cover the risk is accepted",
     [("""  if (!riskAtLeast(parsedApproval.data.covers, parsedProposal.data.risk)) {
    return {
      ok: false,
      code: 'RISK_NOT_COVERED',
      reason: `the approval covers "${parsedApproval.data.covers}", and this command may "${parsedProposal.data.risk}"`,
    }
  }""",
       """  // the risk is not checked""")]),

    # --- the shapes are applied, not merely written down -----------------------
    ("E126", "extension/src/core/planning/gate.ts", GATE_TEST,
     "the approval's shape is no longer checked",
     [("""  const parsedApproval = ApprovalSchema.safeParse(approval)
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
  }""",
       """  const parsedApproval = { success: true, data: approval }""")]),

    ("E127", "extension/src/core/planning/command-policy.ts", POLICY_TEST,
     "the command's shape is no longer checked",
     [("""  const parsed = CommandSchema.safeParse(input.command)
  if (!parsed.success) {
    return {
      ok: false,
      code: 'MALFORMED',
      reason:
        'the command does not have the shape a command may have, and a command the extension cannot read is a command it will not run',
    }
  }
  const command = parsed.data""",
       """  const command = input.command""")]),

    ("E128", "extension/src/core/planning/gate.ts", GATE_TEST,
     "the approval's schema lost its strictness",
     # **Re-aimed** (2026-11-14): the anchor named the approval's `covers`
     # field and the `.strict()` that followed it — and E3-T8 put the script
     # digest between them, so the anchor matched nothing and the mutation read
     # as `ANCHOR` rather than as a red. The **guard** is the same one: the
     # approval's schema is strict, so a field nobody wrote is refused.
     [("""    scriptDigest: z.string().min(1).optional(),
  })
  .strict()""",
       """    scriptDigest: z.string().min(1).optional(),
  })""")]),

    ("E129", "extension/src/core/planning/gate.ts", GATE_TEST,
     "the proposal's shape is no longer checked",
     [("""  const parsedProposal = ProposalSchema.safeParse(proposal)
  if (!parsedProposal.success) {
    return {
      ok: false,
      code: 'MALFORMED',
      reason:
        'the proposal is not the shape a proposal may be, and nothing that was not shown may run',
    }
  }""",
       """  const parsedProposal = { success: true, data: proposal }""")]),

    # --- the policy: the allowlist and the workspace --------------------------
    ("E104", "extension/src/core/planning/command-policy.ts", POLICY_TEST,
     "the allowlist accepts a shape the extension does not know",
     [("""  const shape = ALLOWED_SHAPES.find((candidate) => candidate.matches(command.argv))""",
       """  const shape =
    ALLOWED_SHAPES.find((candidate) => candidate.matches(command.argv)) ??
    ({ id: 'any-shape', label: 'any', risk: 'read', matches: () => true } as CommandShape)""")]),

    ("E105", "extension/src/core/planning/command-policy.ts", POLICY_TEST,
     "a command whose working directory is outside the workspace is accepted",
     [("""  if (!isInside(workspaceRoot, command.cwd)) {
    return {
      ok: false,
      code: 'OUTSIDE_WORKSPACE',
      reason: 'the command would run outside the workspace, and the extension runs nothing outside it',
    }
  }""",
       """  // the working directory is not checked""")]),

    ("E106", "extension/src/core/planning/command-policy.ts", POLICY_TEST,
     "an argument that points outside the workspace is accepted",
     [("""    if (!isInside(workspaceRoot, path.resolve(command.cwd, argument))) {""",
       """    if (false) {""")]),

    ("E107", "extension/src/core/planning/command-policy.ts", POLICY_TEST,
     "the destructive shapes stopped matching",
     [("""    const destructive = KNOWN_DESTRUCTIVE_SHAPES.find((candidate) =>
      candidate.label.split(' ').every((word, index) => command.argv[index] === word),
    )""",
       """    const destructive = KNOWN_DESTRUCTIVE_SHAPES.find(
      (candidate) => candidate.id.split(' ')[0] === command.argv[0],
    )""")]),

    # --- the executor: only what the gate approved ----------------------------
    ("E108", "extension/src/core/execution/executor.ts", EXECUTOR_TEST,
     "the executor runs without asking the gate",
     # **Both** calls are broken, and that is the finding from the first run:
     # the executor asks the gate **twice** — once against the proposal's own
     # claim of the risk, and once (the policy's call, P0) against the risk the
     # policy says the command may really do. Breaking only the first left the
     # second one to catch the command, so the mutation **stayed green** while
     # the guard it named was gone. One guard, both of the places that hold it.
     [("""  const verdict = judgeApproval(input.proposal, input.approval)
  if (!verdict.ok) {
    return { status: 'refused', code: 'NOT_APPROVED', reason: verdict.reason }
  }""",
       """  // the gate is not asked"""),
      ("""  const risk = judgeApproval({ ...input.proposal, risk: verdict.risk }, input.approval)
  if (!risk.ok) {
    return {
      code: risk.code === 'RISK_NOT_COVERED' ? 'RISK_NOT_COVERED' : 'NOT_APPROVED',
      reason: risk.reason,
    }
  }""",
       """  // the gate is not asked here either""")]),

    ("E109", "extension/src/core/execution/executor.ts", EXECUTOR_TEST,
     "git may run any subcommand, including one that talks to a remote",
     [("""  const subcommand = input.args[0]
  if (subcommand === undefined || !READ_ONLY_GIT.includes(subcommand)) {
    return {
      status: 'refused',
      code: 'GIT_NOT_READ_ONLY',
      reason: `git ${subcommand ?? ''} is not a read-only command, and the extension runs only the ones that read`,
    }
  }""",
       """  const subcommand = input.args[0]""")]),

    ("E110", "extension/src/core/execution/executor.ts", EXECUTOR_TEST,
     "the program is not git — the subcommand is run as the program",
     [("""    argv: ['git', ...input.args],""",
       """    argv: [...input.args],""")]),

    ("E111", "extension/src/core/execution/executor.ts", EXECUTOR_TEST,
     "the output is not bounded",
     [("""function bounded(result: ProcessResult): ProcessResult {
  return {
    ...result,
    stdout: bound(result.stdout),
    stderr: bound(result.stderr),
  }
}""",
       """function bounded(result: ProcessResult): ProcessResult {
  return result
}""")]),

    # --- the reader: a failed git is not an empty diff -------------------------
    ("E112", "extension/src/core/git/diff-reader.ts", DIFF_TEST,
     "a failed git reads as a diff with no changes",
     [("""    if (result.code !== 0) {
      throw new Error(
        `git could not give ${question} (exit code ${result.code}): ${result.stderr.trim()}`,
      )
    }""",
       """    // the failure is not noticed""")]),

    ("E119", "extension/src/core/git/git-runner.ts", RUNNER_TEST,
     "a refused git becomes an empty diff instead of a failure",
     [("""    return { code: 1, stdout: '', stderr: outcome.reason }""",
       """    return { code: 0, stdout: '', stderr: '' }""")]),

    # --- the project: the reader and the detector -----------------------------
    ("E113", "extension/src/core/project/file-reader.ts", READER_TEST,
     "the reader reads outside the workspace",
     [("""    if (!isInside(base, file)) return null""",
       """    // the path is not checked""")]),

    ("E114", "extension/src/core/project/detector.ts", DETECTOR_TEST,
     "a script the extension cannot read is offered anyway",
     # **Re-aimed** (2026-11-14): the detector's `riskOfScript` became
     # `familyOfScript` — the family carries the risk **and** the kind — so the
     # old anchor matched nothing and the mutation read as `ANCHOR`. The
     # **guard** is the same one: a script the extension cannot read is not
     # offered at all.
     [("""      const family = familyOfScript(name)
      if (family === null) continue""",
       """      const family = familyOfScript(name) ?? { risk: 'write', kind: 'test' }
      if (false) continue""")]),

    # --- the headless path ----------------------------------------------------
    ("E115", "extension/src/core/headless.ts", HEADLESS_TEST,
     "the headless path runs without a name",
     [("""  if (options.approve === undefined || options.approve.trim() === '') {
    const reason = 'nobody approved a command, and nothing runs without a yes'
    await session.refuse({ label: proposal.label, reason })
    lines.push(`refused: ${reason}`)
    return { exitCode: HEADLESS_EXIT.refused, lines }
  }""",
       """  // the name is not needed"""),
      ("""    name: options.approve,""",
       """    name: options.approve ?? 'nobody',""")]),

    # --- the session and the command -----------------------------------------
    ("E116", "extension/src/core/analyze.ts", ANALYZE_TEST,
     "an approval for a proposal the session never made is accepted",
     [("""    const proposal = this.#proposals.get(input.proposalId)
    if (proposal === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_PROPOSAL',
        reason: 'there is no proposal with this id, and an approval for nothing approves nothing',
      }
    }""",
       """    const proposal =
      this.#proposals.get(input.proposalId) ??
      ({
        id: input.proposalId,
        command: { argv: ['npm', 'test'], cwd: '/workspace/project' },
        risk: 'write',
        reason: 'invented',
        label: 'npm test',
      } as Proposal)
    if (proposal === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_PROPOSAL',
        reason: 'there is no proposal with this id, and an approval for nothing approves nothing',
      }
    }""")]),

    ("E117", "extension/src/commands/analyze-change.ts", ANALYZE_TEST,
     "the command runs when the person types no name",
     [("""  const name = await editor.askName(
    `Type your name to approve "${proposal.label}", or press Escape to refuse.`,
  )
  if (name === undefined || name.trim() === '') {""",
       """  const name = (await editor.askName(
    `Type your name to approve "${proposal.label}", or press Escape to refuse.`,
  )) ?? 'nobody'
  if (name.trim() === '') {""")]),

    ("E118", "extension/src/commands/analyze-change.ts", ANALYZE_TEST,
     "the command does not show the person what is about to run",
     [("""  editor.showInformation(`BOT BOSS ARENA — this command will run:\\n${approvalPrompt(proposal)}`)""",
       """  // the person is not shown the command""")]),

    # --- the lint rules (E1-T1) ------------------------------------------------
    ("E121", "eslint.config.mjs", LINT_TEST,
     "the core may spawn a process — the child-process rule stopped existing",
     [("""const NO_RAW_CHILD_PROCESS_IN_CORE = {
  group: ['child_process', 'node:child_process'],""",
       """const NO_RAW_CHILD_PROCESS_IN_CORE = {
  group: ['child-process-is-banned'],""")]),

    ("E122", "eslint.config.mjs", LINT_TEST,
     "the extension may import Playwright — the rule stopped existing",
     [("""const EXTENSION_NO_PLAYWRIGHT = {
  group: ['playwright', 'playwright-core', '@playwright/test'],""",
       """const EXTENSION_NO_PLAYWRIGHT = {
  group: ['playwright-is-banned'],""")]),

    ("E123", "eslint.config.mjs", LINT_TEST,
     "a module may touch the database anywhere — the rule stopped existing",
     [("""const NO_SQLITE_OUTSIDE_STORES = {
  group: ['node:sqlite'],""",
       """const NO_SQLITE_OUTSIDE_STORES = {
  group: ['node:sqlite-is-banned'],""")]),

    ("E124", "eslint.config.mjs", LINT_TEST,
     "a module may read the tooling credential — the rule stopped existing",
     [("""const TOOLING_SECRET_PATH = /\\.claude.*settings\\.json/""",
       """const TOOLING_SECRET_PATH = /never-matches-anything/""")]),

    ("E125", "eslint.config.mjs", LINT_TEST,
     "the headless entry may import the editor — the rule stopped existing",
     [("""const EXTENSION_NO_VSCODE_IN_HEADLESS = {
  group: ['vscode'],""",
       """const EXTENSION_NO_VSCODE_IN_HEADLESS = {
  group: ['vscode-is-banned'],""")]),

    # --- the log --------------------------------------------------------------
    ("E120", "extension/src/core/run-log.ts", LOG_TEST,
     "the log carries the command's output as well as the decision",
     [("""      `${JSON.stringify(entry)}\\n`,""",
       """      `${JSON.stringify({ ...entry, stdout: 'the output of the command' })}\\n`,""")]),

    # --- the reader, against real git -----------------------------------------
    #
    # This one exists because of a defect that was **found**, not because of a
    # defect that was imagined: the reader read git's line counts from one
    # record and the path from the next, so every count after the first file
    # belonged to the wrong file, and every file after the sixth showed no
    # change at all. The recorded fixture agreed with the parser — both were
    # written from the same guess — so the whole suite was green over a wrong
    # answer. The guard is therefore a test against **real git**.
    ("E130", "extension/src/core/git/diff-reader.ts", DIFF_REAL_TEST,
     "the line counts are read from the wrong record, so every file after the first shows another file's numbers",
     [("""    // The path was already in this record. A **rename** is the exception: its
    // path field is empty and the two paths follow as records of their own.
    if (hasTwoPaths[entry] === true) index += 2""",
       """    index += hasTwoPaths[entry] === true ? 2 : 1""")]),

    # --- the executor asks the policy for itself (P0) --------------------------
    #
    # **The executor is the thing that touches the machine.** It asked the
    # **gate** (*is this approval of this command?*) and the **script binding**
    # (*is the script still the one that was shown?*) — and it did **not** ask
    # the **policy** (*may this command be run at all?*). So a caller that
    # built a proposal **by hand**, with a matching digest and an approval that
    # covered `destructive`, got the command spawned.
    #
    # These four are the guard the executor now holds over itself, and the
    # fifth is the **timing**: the policy is asked **now**, so a project that
    # withdrew a command after the approval was given has its withdrawal
    # honoured.
    ("E131", "extension/src/core/execution/executor.ts", EXECUTOR_POLICY_TEST,
     "the executor does not ask the policy at all",
     [("""  const refusal = policyRefusal({
    command: input.proposal.command,
    workspaceRoot: input.workspaceRoot,
    permitted: input.permitted,
    proposal: input.proposal,
    approval: input.approval,
  })
  if (refusal !== undefined) {
    return { status: 'refused', code: refusal.code, reason: refusal.reason }
  }""",
       """  // the policy is not asked""")]),

    ("E132", "extension/src/core/execution/executor.ts", EXECUTOR_POLICY_TEST,
     "a caller that leaves the workspace root out is not refused for it",
     [("""  if (typeof input.workspaceRoot !== 'string' || input.workspaceRoot.trim() === '') {""",
       """  if (false) {""")]),

    ("E133", "extension/src/core/execution/executor.ts", EXECUTOR_POLICY_TEST,
     "a caller that leaves the project's own commands out is not refused for it",
     [("""  if (!Array.isArray(input.permitted)) {""",
       """  if (false) {""")]),

    ("E134", "extension/src/core/execution/executor.ts", EXECUTOR_POLICY_TEST,
     "the approval is measured against the proposal's own claim of the risk",
     [("""  const risk = judgeApproval({ ...input.proposal, risk: verdict.risk }, input.approval)""",
       """  const risk = judgeApproval(input.proposal, input.approval)""")]),

    ("E135", "extension/src/core/execution/executor.ts", EXECUTOR_POLICY_TEST,
     "the policy is asked about a list of commands that is not the project's own",
     [("""    permitted: input.permitted,
    proposal: input.proposal,
    approval: input.approval,
  })""",
       """    permitted: [],
    proposal: input.proposal,
    approval: input.approval,
  })""")]),

    # --- the change that is too large to read (D-204) -------------------------
    #
    # **A change worth analysing is often megabytes of text**, and the
    # reader's buffer was two megabytes — so a real change was stopped
    # mid-answer. Worse, the two ways of stopping (a buffer that overflowed
    # and a process that ran out of time) were the same number, and the
    # reason a reader saw blamed **git** for what was the reader's own bound.
    #
    # These four break the four guards that hold that in place.
    ("E136", "extension/src/core/execution/executor.ts", TOO_LARGE_TEST,
     "a git answer that does not fit is cut instead of refused — a diff cut in half names half the files",
     [("""function gitAnswer(result: ProcessResult): ProcessResult {
  if (Buffer.byteLength(result.stdout, 'utf8') <= MAX_GIT_OUTPUT_BYTES) return result""",
       """function gitAnswer(result: ProcessResult): ProcessResult {
  if (true) return result""")]),

    ("E137", "extension/src/core/execution/executor.ts", TOO_LARGE_TEST,
     "an answer that did not fit is told apart from a process that ran out of time no longer",
     [("""  if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return 'output_limit'""",
       """  if (false) return 'output_limit'""")]),

    ("E138", "extension/src/core/execution/executor.ts", TOO_LARGE_TEST,
     "the git answer gets the command's bound, so a change bigger than it is stopped mid-answer",
     [("""    maxBufferBytes: MAX_GIT_OUTPUT_BYTES,""",
       """    maxBufferBytes: MAX_OUTPUT_CHARS * 2,""")]),

    ("E139", "extension/src/core/git/git-runner.ts", TOO_LARGE_TEST,
     "the reason blames git for what was the reader's own bound",
     [("""    return `git printed more than the reader allows (${MAX_GIT_OUTPUT_BYTES} bytes), so its answer is not one — the change is too large to read.`""",
       """    return 'git was killed before it answered, so its answer is not one.'""")]),
]

# The name of a test that failed, as vitest prints it.

def target_of(path):
    """Where a file lives inside the worktree."""
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    A real `git worktree`, so the checkout is never touched. The temporary
    directory lives outside the repository, so nothing this script does shows
    up in `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-e1-mutation-proof-")
    path = os.path.join(root, "worktree")
    subprocess.run(
        ["git", "worktree", "add", "--detach", path, "HEAD"],
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    )
    # The worktree has no `node_modules` of its own and the tests need one. A
    # symlink is enough, and it costs nothing.
    os.symlink(os.path.join(MAIN, "node_modules"), os.path.join(path, "node_modules"))
    return root, path


def copy_untracked(paths):
    """Copy the files the repository has never heard of into the worktree.

    `git diff` cannot carry an untracked file, and the extension's whole E1
    core is untracked — so without this the worktree would not contain the
    thing being proved. Gitignored files (`node_modules`, `dist`) are left
    alone: `git ls-files --others --exclude-standard` does not list them.
    """
    listed = subprocess.run(
        ["git", "ls-files", "--others", "--exclude-standard", "--"] + paths,
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    ).stdout.split("\n")
    copied = []
    for relative in [line.strip() for line in listed if line.strip()]:
        source = os.path.join(MAIN, relative)
        if os.path.isdir(source):
            continue
        destination = target_of(relative)
        os.makedirs(os.path.dirname(destination), exist_ok=True)
        shutil.copy2(source, destination)
        copied.append(relative)
    return copied


def carry_the_working_tree(paths):
    """Put the main checkout's uncommitted work into the worktree.

    The extension's E1 code has not been committed, so a worktree of `HEAD`
    alone would not contain the thing being proved. `git apply` carries the
    tracked changes over — and once they are committed the diff is empty, and
    this step does nothing. The untracked files are copied.
    """
    patch = subprocess.run(
        ["git", "diff", "--"] + paths,
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    carried = False
    if patch.strip() != "":
        result = subprocess.run(
            ["git", "apply", "-"],
            cwd=WORKTREE,
            input=patch,
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            raise RuntimeError(
                f"the working tree's diff did not apply to the worktree:\n{result.stderr}"
            )
        carried = True
    copied = copy_untracked(paths)
    return carried, copied


def drop_worktree(root, path):
    """Remove the worktree this script made, and the directory holding it.

    **The directory is removed only if it is empty.** `os.rmdir` refuses to
    remove a directory that still holds anything, so this step cannot delete
    a file it did not create — it is the opposite of a recursive delete.
    """
    subprocess.run(
        ["git", "worktree", "remove", "--force", path],
        cwd=MAIN,
        check=False,
        capture_output=True,
        text=True,
    )
    try:
        os.rmdir(root)
    except OSError:
        # Something is still in it — leave it alone rather than delete it.
        pass


def apply(mutation):
    """Break one guard, in the worktree.

    **The rule that decides whether a mutation can be applied lives in
    `proof_rules`** — the same one the pre-flight asks — so the proof can
    never report a mutation as applied when it was not.
    """
    _, path, _, _, edits = mutation
    source = PRISTINE[path].decode("utf-8")
    try:
        broken = edit_source(source, edits)
    except ValueError as error:
        raise RuntimeError(str(error)) from error
    with open(target_of(path), "w", encoding="utf-8") as handle:
        handle.write(broken)


def restore(path):
    """Put a file back exactly as it was."""
    with open(target_of(path), "wb") as handle:
        handle.write(PRISTINE[path])


def run(test_file):
    """Run one test file inside the worktree.

    The extension's own test runs under the extension's own vitest config;
    the arena's lint test runs under the arena's. The two are different
    projects with different configs, and running one under the other's
    config would prove something else.
    """
    if test_file.startswith("extension/"):
        relative = test_file[len("extension/"):]
        command = [
            "node",
            os.path.join(WORKTREE, "node_modules", "vitest", "vitest.mjs"),
            "run",
            "--config",
            os.path.join(WORKTREE, "extension", "vitest.config.mts"),
            relative,
        ]
        cwd = os.path.join(WORKTREE, "extension")
    else:
        command = [
            "node",
            os.path.join(WORKTREE, "node_modules", "vitest", "vitest.mjs"),
            "run",
            test_file,
        ]
        cwd = WORKTREE
    result = subprocess.run(
        command,
        cwd=cwd,
        capture_output=True,
        text=True,
        timeout=900,
    )
    return result.returncode, result.stdout + result.stderr


def preflight():
    """Is this proof still live? 0 when it is, and the stale code when it is not.

    **Nothing is run.** The question is whether every mutation could still be
    applied to the checkout the proof would run against.
    """
    stale = stale_anchors(MUTATIONS, MAIN)
    if stale:
        return report_stale(stale)
    print("=== PREFLIGHT ===")
    print(f"mutations: {len(MUTATIONS)}")
    print("every anchor is live — the proof can be applied.")
    return EXIT_ALL_RED


def verdict_of(path):
    """The exit code the results in this file earned."""
    with open(path, encoding="utf-8") as handle:
        results = json.load(handle)
    return report(results)


def main():
    global PRISTINE, WORKTREE

    # **The two modes that answer a question without running anything.**
    arguments = sys.argv[1:]
    if arguments and arguments[0] == "--verdict":
        if len(arguments) < 2:
            raise SystemExit("--verdict needs the file the results were written to")
        raise SystemExit(verdict_of(arguments[1]))
    if arguments and arguments[0] == "--preflight":
        raise SystemExit(preflight())

    # The files this proof may write are named on the command line.
    allowed = [part for part in arguments if not part.startswith("--")]
    if not allowed:
        raise SystemExit("name the files this proof may write")

    # **The proof must be live before it runs.** A mutation that names code
    # that has moved would report a number that reads like a result while
    # proving nothing — so the proof refuses, and says which mutation went
    # stale and in which file (D-104).
    stale = stale_anchors(MUTATIONS, MAIN)
    if stale:
        raise SystemExit(report_stale(stale))

    root, worktree = make_worktree()
    WORKTREE = worktree

    code = EXIT_ALL_RED
    try:
        code = run_proof(allowed)
    finally:
        if os.environ.get("PROOF_KEEP") == "1":
            # **The worktree is kept, and its path is printed.** A person can
            # then look at what the mutation broke, and the removal is a
            # decision rather than a side effect.
            print(f"the worktree was kept: {worktree}", flush=True)
        else:
            drop_worktree(root, worktree)

    raise SystemExit(code)


def run_proof(allowed):
    carried, copied = carry_the_working_tree(allowed)
    print(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted diff" if carried else " (the change is committed)"),
        flush=True,
    )
    if copied:
        print(f"untracked files carried over: {len(copied)}", flush=True)

    for path in allowed:
        # **A directory is carried, not written.** The list may name a folder
        # of fixtures — the files inside it are copied into the worktree, and
        # the proof never writes to any of them — so there are no pristine
        # bytes to keep for the folder itself.
        if os.path.isdir(target_of(path)):
            continue
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # **The results file is cleared before the run starts.** A file left over
    # from an earlier run must never be read as this run's result.
    out = os.environ.get("PROOF_OUT")
    if out:
        clear_results(out)

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=E108 python3 tools/proofs/e1-mutation-proof.py <files>
    only = [part for part in os.environ.get("ONLY", "").split(",") if part.strip()]

    for mutation in MUTATIONS:
        mid, path, test_file, what, _ = mutation
        if only and mid not in only:
            continue
        if path not in allowed:
            print(f"{mid} REFUSED: {path} is not on the list of files this proof may write")
            results.append({"id": mid, "state": "REFUSED", "what": what, "failed": []})
            continue
        try:
            apply(mutation)
        except RuntimeError as error:
            print(f"{mid} ANCHOR: {error}", flush=True)
            results.append({"id": mid, "state": "ANCHOR", "what": what, "failed": []})
            restore(path)
            continue

        code, output = run(test_file)
        restore(path)

        # **One rule, asked of every run.** The state a run earned is decided
        # in `proof_rules`: a file that could not be **collected** is a broken
        # proof, not a guard that went red, and a non-zero exit on its own
        # proves nothing. **The failed test is asked for first** (D-106).
        state = classify_run(code, output)
        names = failed_names(output)
        results.append({"id": mid, "state": state, "what": what, "failed": names[:4]})
        # **Written before the line is printed**, so an interrupted run leaves
        # a file that says how far it got.
        if out:
            write_results(out, results)
        print(f"{mid} {state} {what}", flush=True)
        for name in names[:3]:
            print(f"      - {name}", flush=True)

    return report(results)


if __name__ == "__main__":
    main()
