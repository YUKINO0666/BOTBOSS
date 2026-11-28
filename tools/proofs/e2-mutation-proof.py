#!/usr/bin/env python3
"""The rule-9 mutation proof for E2 — the extension's evidence spine.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/e2-mutation-proof.py \\
        extension/src/commands/panel.ts \\
        extension/src/core/analyze.ts \\
        extension/src/core/evidence/collector.ts \\
        extension/src/core/execution/executor.ts \\
        extension/src/core/execution/refusal-codes.ts \\
        extension/src/core/exploration/judgement.ts \\
        extension/src/core/exploration/model-source.ts \\
        extension/src/core/exploration/model-suggestion-prompt.ts \\
        extension/src/core/exploration/scripted-source.ts \\
        extension/src/core/exploration/suggested-plan.ts \\
        extension/src/core/exploration/suggestion-factory.ts \\
        extension/src/core/exploration/suggestion.ts \\
        extension/src/core/facade.ts \\
        extension/src/core/git/diff-reader.ts \\
        extension/src/core/git/git-runner.ts \\
        extension/src/core/headless.ts \\
        extension/src/core/hook.ts \\
        extension/src/core/impact/dependents.ts \\
        extension/src/core/impact/import-edges.ts \\
        extension/src/core/impact/radius.ts \\
        extension/src/core/impact/resolve.ts \\
        extension/src/core/planning/command-policy.ts \\
        extension/src/core/planning/gate.ts \\
        extension/src/core/planning/judge-factory.ts \\
        extension/src/core/planning/judged-commands.ts \\
        extension/src/core/planning/llm-provider.ts \\
        extension/src/core/planning/model-judgement-prompt.ts \\
        extension/src/core/planning/model-judgement-schema.ts \\
        extension/src/core/planning/model-judgement.ts \\
        extension/src/core/planning/model-plan-schema.ts \\
        extension/src/core/planning/model-planner.ts \\
        extension/src/core/planning/model-prompt.ts \\
        extension/src/core/planning/planner-factory.ts \\
        extension/src/core/planning/script-binding.ts \\
        extension/src/core/planning/scripted-planner.ts \\
        extension/src/core/project/context.ts \\
        extension/src/core/project/detector.ts \\
        extension/src/core/project/file-reader.ts \\
        extension/src/core/project/parallel.ts \\
        extension/src/core/project/test-files.ts \\
        extension/src/core/project/workspace.ts \\
        extension/src/core/reports/build-report.ts \\
        extension/src/core/reports/excerpt.ts \\
        extension/src/core/reports/export.ts \\
        extension/src/core/reports/limitations.ts \\
        extension/src/core/reports/numbers.ts \\
        extension/src/core/reports/problems.ts \\
        extension/src/core/run-log.ts \\
        extension/src/core/run/journey.ts \\
        extension/src/core/run/plan-runner.ts \\
        extension/src/core/run/verification-journey.ts \\
        extension/src/core/run/verification-run.ts \\
        extension/src/core/team/in-flight.ts \\
        extension/src/core/team/progress.ts \\
        extension/src/core/team/roles.ts \\
        extension/src/core/verification/status.ts \\
        extension/src/core/verification/verifier.ts \\
        extension/src/headless.ts \\
        extension/src/store/database.ts \\
        extension/src/store/evidence-files.ts \\
        extension/src/store/file-probe.ts \\
        extension/src/store/migrations.ts \\
        extension/src/store/own-files.ts \\
        extension/src/store/records.ts \\
        extension/src/store/report.ts \\
        extension/test/command-policy.test.ts \\
        extension/test/e2-build-report.test.ts \\
        extension/test/e2-collector.test.ts \\
        extension/test/e2-exit-criterion.test.ts \\
        extension/test/e2-export.test.ts \\
        extension/test/e2-file-probe.test.ts \\
        extension/test/e2-headless-verify.test.ts \\
        extension/test/e2-plan-runner.test.ts \\
        extension/test/e2-scripted-planner.test.ts \\
        extension/test/e2-status.test.ts \\
        extension/test/e2-store.test.ts \\
        extension/test/e2-verifier.test.ts \\
        extension/test/executor-gate.test.ts \\
        extension/test/executor.test.ts \\
        extension/test/fixtures/script-binding.ts
        src/db/database.ts \\
        src/db/migrations.ts
        extension/src/core/evidence/collector.ts \
        extension/src/core/execution/executor.ts \
        extension/src/core/execution/refusal-codes.ts \
        extension/src/core/git/diff-reader.ts \
        extension/src/core/git/git-runner.ts \
        extension/src/core/headless.ts \
        extension/src/core/impact/import-edges.ts \
        extension/src/core/impact/radius.ts \
        extension/src/core/impact/dependents.ts \
        extension/src/core/project/context.ts \
        extension/src/core/project/test-files.ts \
        extension/src/core/project/workspace.ts \
        extension/src/core/impact/resolve.ts \
        extension/src/core/planning/command-policy.ts \
        extension/src/core/planning/gate.ts \
        extension/src/core/planning/judged-commands.ts \
        extension/src/core/planning/llm-provider.ts \
        extension/src/core/planning/model-plan-schema.ts \
        extension/src/core/planning/model-planner.ts \
        extension/src/core/planning/model-prompt.ts \
        extension/src/core/planning/planner-factory.ts \
        extension/src/core/planning/script-binding.ts \
        extension/src/core/planning/scripted-planner.ts \
        extension/src/core/project/detector.ts \
        extension/src/core/project/file-reader.ts \
        extension/src/core/reports/build-report.ts \
        extension/src/core/reports/limitations.ts \
        extension/src/core/reports/export.ts \
        extension/src/core/run-log.ts \
        extension/src/core/run/plan-runner.ts \
        extension/src/core/run/verification-run.ts \
        extension/src/core/verification/status.ts \
        extension/src/core/verification/verifier.ts \
        extension/src/headless.ts \
        extension/src/store/database.ts \
        extension/src/store/evidence-files.ts \
        extension/src/store/file-probe.ts \
        extension/src/store/migrations.ts \
        extension/src/store/records.ts \
        extension/src/store/report.ts \
        extension/test/command-policy.test.ts \
        extension/test/e2-build-report.test.ts \
        extension/test/e2-collector.test.ts \
        extension/test/e2-exit-criterion.test.ts \
        extension/test/e2-export.test.ts \
        extension/test/e2-file-probe.test.ts \
        extension/test/e2-headless-verify.test.ts \
        extension/test/e2-plan-runner.test.ts \
        extension/test/e2-scripted-planner.test.ts \
        extension/test/e2-status.test.ts \
        extension/test/e2-store.test.ts \
        extension/test/e2-verifier.test.ts \
        extension/test/executor.test.ts \
        extension/test/executor-gate.test.ts \
        extension/test/fixtures/script-binding.ts \
        extension/src/core/facade.ts \
        extension/src/core/hook.ts \
        extension/src/core/run/journey.ts \
        extension/src/core/run/verification-journey.ts \
        extension/src/core/team/progress.ts \\
        extension/src/core/team/roles.ts \\
        extension/src/commands/panel.ts \
        src/db/database.ts \
        src/db/migrations.ts \

The list is **every file the proof may write and every file it needs to
carry into the worktree** — and the second half matters as much as the first.

- The extension's **E2 code is untracked**, and a worktree of `HEAD` alone does
  not contain it, so every E2 file is on the list and is copied across.
- The extension's **E1 files are tracked and modified**, so their diff has to
  be carried too — `command-policy.ts` and `detector.ts` are on the list for
  that reason, and a file left off it would be proved against the **old**
  version of the code the E2 work sits on.
- `executor.ts` is on the list because **the consent boundary lives there**,
  and the proof breaks it.

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

**Why it carries the working tree, and how.**

The extension's E2 code has **not been committed**, so a worktree of `HEAD`
alone would not contain the thing being proved — and a proof of a state that
does not exist would prove nothing. Two things are carried over:

- **tracked files** are carried with `git apply`, from the diff of the main
  checkout. When the change is committed the diff is empty and this step
  does nothing.
- **untracked files** are copied, because `git diff` cannot carry a file the
  repository has never heard of. The whole of E2's core is untracked.

`ONLY=E208` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.
`PROOF_KEEP=1` keeps the throwaway worktree and prints its path, so a person
can look at what a mutation broke; the worktree is removed otherwise.

The milestone it covers (docs/EXTENSION_PLAN.md §4):

- **E2-T1** — the scripted planner.
- **E2-T2** — the evidence collector and the project's own probe.
- **E2-T3** — the six statuses and the verifier.
- **E2-T4** — the records, the store and the evidence directory.
- **E2-T5** — the report.
- **E2-T6** — the export.
- **E2-T7** — the headless journey.

**What is proved, in one line each.**

- The **six statuses** are a machine, and **every transition of it** is
  broken one at a time (E201–E215): a check that never ran must not read as
  `passed`, a machine that broke must not read as a failure of the project,
  and a strength must not be claimed by a kind that has none.
- The **verifier** judges the outcome before the artefact (E216), a killed
  process is the machine's failure (E217), a silent test runner is
  inconclusive (E218), and an artefact is the one that was asked for (E219).
- The **plan runner** stops when the machine breaks (E220), the **executor**
  spawns without asking the gate (E221), records the output **only when it
  was written** (E222), and judges an artefact from its own command (E223).
- The **scripted planner** orders a check before a test (E224), asks for a
  coverage report only when the command asked for one (E225), refuses what
  the policy refuses (E226), keeps its `scripted` label (E227), asks a test
  for its output (E228) and does not promote an artefact to a rule (E229).
- The **collector** scrubs the output (E230), says when it was cut (E231),
  looks only for the tools the project declares (E232) and refuses a path
  that would leave the project (E233).
- The **report** recomputes the status (E234), looks the strength up from
  the kind (E235), checks the status of the strongest failure itself (E236),
  holds all six counts (E237) and takes the confidence from the strength
  (E238).
- The **export** escapes a pipe (E239), carries the counts (E240) and writes
  a check that never ran as *Not Verified* (E241).
- The **store** writes as one unit (E242), sanitises a name (E243), refuses
  to write outside the run's directory (E244), refuses a destructive
  migration (E245), and answers *nothing* for a run that is not there
  (E246).
- The **probe** does not follow a link (E247, E248) and answers `null` for a
  path that is not there (E249).
- The **journey** runs nothing without a name (E250, E251), shows the plan
  before anything runs (E252), and a run that did not pass does not pass
  (E253).
- The **door** reads the third mode (E254) and the format (E255).
- The **approval** is bound to its own command (E256) and covers the risk
  the plan may reach (E257), and the report is built from the rows and from
  the rows only (E258, E259).

**Five of these mutations exist because a defect was found while writing
the tests or while running this proof**, and they are marked in the list
below:

- **E219** — the artefact check accepted *any* artefact. The guard was
  right; this proves it can fail.
- **E224** — the planner ordered the steps by the policy's risk instead of
  the declared kind, and `npm run <script>` has a risk floor of `write`, so
  a typecheck never sorted first. **This was a real defect**, found and
  fixed before this proof was written.
- **E247** — the probe measured the path it was given with `stat`, and
  `stat` **follows** a link. A project holding a link named `coverage`
  pointing outside itself would have had that file read by the extension.
  **This was a real defect**, found by the test that E247 now proves.
- **E221** — **this proof found a real defect on its first run.** The runner
  judged the approval against the proposal **and** handed the very same
  proposal and approval to the executor, which judged them again — two
  identical checks one line apart, and **neither could be shown to fail**,
  because the other caught whatever it let through. The runner's copy was
  removed: the runner now asks *was this step approved at all*, and the
  executor asks *does that approval cover this command*. **Two questions,
  two layers, each one able to fail on its own.**
- **E211** — the first run also showed that `findingFor` had **two** guards
  in a row, and breaking one of them left the other standing. The mutation
  now breaks the guard as a whole, because **the guard is the pair**.
- **E251** — **the same shape as E221, in a different place.** The seam that
  builds the approvals refused to build one without a name, and the **gate**
  refuses an unnamed approval too — so the run came out the same either way,
  and the seam's guard could not be shown to fail. The two are **different
  questions** and both must hold, so the seam's own promise (*without a name
  there are no approvals*) now has **a test of its own**: the map is empty,
  not merely unhelpful. **No test was weakened.**
- **E221 and E241 — found again on 2026-11-05, when E3-T8 landed on top of
  this proof.** E3-T8 gave the executor a **second** refusal path — the
  script's text is re-read at the spawn — and that path **masked** the
  coverage check in the test file this mutation named. The approvals in
  `e2-plan-runner.test.ts` are written by hand and carry **no
  `scriptDigest`**, so with the gate neutered the *binding* check refused
  first and the test still passed: **E221 stayed green**, and it was no
  longer proving what it said. The guard was never lost — the executor's own
  test (`extension/test/executor.test.ts`) writes its approvals with the
  digest, so the binding check lets them through and **the coverage check is
  the only thing left standing** — and E221 now names that file. The second
  finding was a **stale anchor**: E3-T8 added a column to the exported table,
  so E241's line no longer existed and the mutation could not be applied at
  all (**ANCHOR**, not a failure). Both are the same shape as the finding
  above — *a mutation that cannot fail is a finding* — and both were **fixed
  in the proof, not in the test**: **no test was weakened, and no guard was
  touched.**
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile

# **The rules both proofs share** — what an anchor is, and what a run earned.
# The module lives beside this script, so it is found however the script is
# run (and a copy of the pair can be run from anywhere).
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from proof_rules import (  # noqa: E402
    EXIT_ALL_RED,
    EXIT_NOT_PROVED,
    EXIT_STALE,
    check_source,
    classify_run,
    edit_source,
    failed_names,
    report,
    report_stale,
    stale_anchors,
)

# The checkout this script was run from: `tools/proofs/<this file>`.
#
# **The environment may name it instead**, so that a copy of this script can
# be run against another checkout — which is how the tests prove that the
# rules below can fail, without moving anything in the real one.
MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)

# The throwaway worktree, created by `main()` and removed when it is done.
WORKTREE = None

# The bytes of each allowed file, as they were when the proof started.
PRISTINE = {}

# The test file that guards each mutation.
STATUS_TEST = "extension/test/e2-status.test.ts"
VERIFIER_TEST = "extension/test/e2-verifier.test.ts"
RUNNER_TEST = "extension/test/e2-plan-runner.test.ts"
# **The gate's own file.** The executor asks the gate **twice**, and the two
# questions are not the same: the first measures the approval against the
# **proposal's claim**, and the policy's gate measures it against the
# **policy's risk** for the command. A proposal that *overstates* what a
# command may do is caught by the first gate alone — so the first gate needs
# a test that can fail it, and it needs its **own file**: two guards in one
# file cannot be told apart.
GATE_TEST = "extension/test/executor-gate.test.ts"
PLANNER_TEST = "extension/test/e2-scripted-planner.test.ts"
COLLECTOR_TEST = "extension/test/e2-collector.test.ts"
REPORT_TEST = "extension/test/e2-build-report.test.ts"
EXPORT_TEST = "extension/test/e2-export.test.ts"
STORE_TEST = "extension/test/e2-store.test.ts"
PROBE_TEST = "extension/test/e2-file-probe.test.ts"
HEADLESS_TEST = "extension/test/e2-headless-verify.test.ts"
CRITERION_TEST = "extension/test/e2-exit-criterion.test.ts"

MUTATIONS = [
    # --- the six statuses: the machine, one transition at a time -------------
    ("E201", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a check that never ran reads as passed",
     [("""    case 'never_ran':
      return 'not_verified'""",
       """    case 'never_ran':
      return 'passed'""")]),

    ("E202", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a check that was declined on purpose reads as passed",
     [("""    case 'declined':
      return 'skipped'""",
       """    case 'declined':
      return 'passed'""")]),

    ("E203", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a machine that broke reads as a failure of the project",
     [("""    case 'machine_failed':
      return 'infrastructure_failure'""",
       """    case 'machine_failed':
      return 'failed'""")]),

    ("E204", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a result that could not be judged reads as passed",
     [("""      if (!outcome.judged) return 'inconclusive'""",
       """      if (!outcome.judged) return 'passed'""")]),

    ("E205", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a command that failed reads as passed",
     [("""      return outcome.exitCode === 0 ? 'passed' : 'failed'""",
       """      return 'passed'""")]),

    ("E206", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a check that never ran counts as something established about the project",
     [("""  return status === 'passed' || status === 'failed' || status === 'inconclusive'""",
       """  return status !== 'skipped' && status !== 'infrastructure_failure'""")]),

    ("E207", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a result that could not be judged counts as a failure",
     [("""export function isFailure(status: Status): boolean {
  return status === 'failed'
}""",
       """export function isFailure(status: Status): boolean {
  return status === 'failed' || status === 'inconclusive'
}""")]),

    ("E208", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a failed value is filed as a confirmed failure — the strength is ignored",
     [("""    case 'failed':
      return strength === 'rule' ? 'confirmed_failure' : 'suspected_defect'""",
       """    case 'failed':
      return 'confirmed_failure'""")]),

    ("E209", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a check that never verified is given a classification",
     [("""    case 'not_verified':
      return undefined""",
       """    case 'not_verified':
      return 'confirmed_failure'""")]),

    ("E210", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a check that never ran says it is verified",
     [("""    case 'not_verified':
      return 'unverified'""",
       """    case 'not_verified':
      return 'verified'""")]),

    ("E211", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a check that never ran is filed as a finding",
     [("""  if (!isFailure(status)) return undefined
  const classification = classificationFor(status, strength)
  if (classification === undefined) return undefined
  return { classification, confidence: confidenceFor(strength) }""",
       """  const classification = classificationFor(status, strength) ?? 'confirmed_failure'
  return { classification, confidence: confidenceFor(strength) }""")]),

    ("E212", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a value carries the confidence of a rule",
     [("""  return strength === 'rule' ? RULE_CONFIDENCE : VALUE_CONFIDENCE""",
       """  return RULE_CONFIDENCE""")]),

    ("E213", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a step that never ran is described as a step that passed",
     [("""  if (status === 'not_verified') {
    // **And the reason, when there is one** (E5-T3): a check that was never
    // run has to say **why** it was never run — *"the plan stopped before
    // this step"* — because "the checks that were never run, each with why"
    // is the whole of E5-T3, and a row that said only *"the step was never
    // run"* would answer half the question.
    return reason === undefined
      ? 'the step was never run, so nothing was established about the project'
      : `the step was never run: ${reason}`
  }""",
       """  if (status === 'not_verified') {
    return 'the command exited with 0, which is the code the project says means success'
  }""")]),

    ("E214", "extension/src/core/verification/status.ts", STATUS_TEST,
     "an expectation the build has never seen is guessed at",
     [("""    EXPECTED_BEHAVIOUR[`${kind}:${expects}`] ??
    'what was expected of this step, in a way this build does not know'""",
       """    EXPECTED_BEHAVIOUR[`${kind}:${expects}`] ??
    'the command exits with 0'""")]),

    ("E215", "extension/src/core/verification/status.ts", STATUS_TEST,
     "a declined step is classified as a confirmed failure",
     [("""    case 'skipped':
      return 'blocked'
    case 'not_verified':
      return undefined""",
       """    case 'skipped':
      return 'confirmed_failure'
    case 'not_verified':
      return undefined""")]),

    # --- the verifier --------------------------------------------------------
    ("E216", "extension/src/core/verification/verifier.ts", VERIFIER_TEST,
     "the artefact is judged before the question of whether it ran at all",
     [("""  if (result.kind !== 'ran') {""",
       """  if (result.kind !== 'ran' && step.kind !== 'artefact') {""")]),

    ("E217", "extension/src/core/verification/verifier.ts", VERIFIER_TEST,
     "a killed process reads as a failure of the project",
     [("""  if (result.exitCode === null) {""",
       """  if (false) {""")]),

    ("E218", "extension/src/core/verification/verifier.ts", VERIFIER_TEST,
     "a test command that said nothing reads as passed",
     [("""  const judged = !needsOutput || result.exitCode !== step.expects.success || saidSomething""",
       """  const judged = true""")]),

    ("E219", "extension/src/core/verification/verifier.ts", VERIFIER_TEST,
     "any artefact at all counts as the one the command asked for",
     [("""    const found = (input.artefacts ?? []).some(
      (artefact) => artefact.relativePath === wanted,
    )""",
       """    const found = (input.artefacts ?? []).length > 0""")]),

    # --- the plan runner ----------------------------------------------------
    ("E220", "extension/src/core/run/plan-runner.ts", RUNNER_TEST,
     "the plan does not stop when the machine breaks",
     [("""    if (verdict.status === 'infrastructure_failure') stopped = true""",
       """    // the machine breaking does not stop the plan""")]),

    ("E221", "extension/src/core/execution/executor.ts", GATE_TEST,
     "the executor spawns without asking the gate",
     [("""  const verdict = judgeApproval(input.proposal, input.approval)""",
       """  const verdict = { ok: true as const, code: '', reason: '' }""")]),

    ("E222", "extension/src/core/run/plan-runner.ts", RUNNER_TEST,
     "a row of evidence is written for output that was never written down",
     [("""    if (input.writeOutput !== undefined) {""",
       """    if (true) {"""),
      ("""        const written = await input.writeOutput({
          runId,
          name: `${step.id}.${kind}.txt`,
          text,
        })""",
       """        const written = await (input.writeOutput ?? (async () => ({
          reference: `${runId}/${step.id}.${kind}.txt`,
          bytes: 0,
          digest: '0000000000000000',
        })))({
          runId,
          name: `${step.id}.${kind}.txt`,
          text,
        })""")]),

    ("E223", "extension/src/core/run/plan-runner.ts", RUNNER_TEST,
     "an artefact is judged from another command's artefacts",
     [("""          ? { artefacts: artefactsByCommand.get(step.after) ?? [] }""",
       """          ? { artefacts: artefactsByCommand.get(step.id) ?? [] }""")]),

    # --- the scripted planner ------------------------------------------------
    ("E224", "extension/src/core/planning/scripted-planner.ts", PLANNER_TEST,
     "the steps are ordered by the policy's risk instead of the declared kind, so a typecheck never sorts first",
     [("""  const checks = allowed.filter((entry) => entry.verdict.kind === 'check')
  const rest = allowed.filter((entry) => entry.verdict.kind !== 'check')
  const ordered = [...checks, ...rest]""",
       """  const ordered = [...allowed].sort((left, right) =>
    left.verdict.risk === 'read' ? -1 : right.verdict.risk === 'read' ? 1 : 0,
  )""")]),

    ("E225", "extension/src/core/planning/scripted-planner.ts", PLANNER_TEST,
     "a coverage report is asked for even when the command did not ask for one",
     [("""    const asked = artefactAskedForBy(project, verdict.command.argv)""",
       """    const asked =
      artefactAskedForBy(project, verdict.command.argv) ??
      ({ kind: 'coverage' as const, relativePath: 'coverage' })""")]),

    ("E226", "extension/src/core/planning/judged-commands.ts", PLANNER_TEST,
     "a command the policy refused is put into the plan anyway",
     [("""    if (!verdict.ok) {
      refused.push({ label, code: verdict.code, reason: verdict.reason })
      continue
    }""",
       """    if (!verdict.ok) {
      refused.push({ label, code: verdict.code, reason: verdict.reason })
      allowed.push({
        verdict: {
          ok: true as const,
          command: declared.command,
          risk: declared.risk,
          shape: { id: 'injected', label: 'injected', risk: 'read' as const, matches: () => true },
          id: declared.id,
          kind: declared.kind,
        },
        declared,
      })
      continue
    }""")]),

    ("E227", "extension/src/core/planning/scripted-planner.ts", PLANNER_TEST,
     "the plan claims a planner it was not made by",
     [("""  return {
    plannerMode: 'scripted',""",
       """  return {
    plannerMode: 'llm',""")]),

    ("E228", "extension/src/core/planning/scripted-planner.ts", PLANNER_TEST,
     "a test command is asked for its exit code alone",
     [("""        kind: declared.kind === 'test' ? 'exit_code_and_output' : 'exit_code',""",
       """        kind: 'exit_code',""")]),

    ("E229", "extension/src/core/planning/scripted-planner.ts", PLANNER_TEST,
     "an artefact step is promoted to a rule",
     [("""        strength: 'value',""",
       """        strength: 'rule',""")]),

    # --- the collector -------------------------------------------------------
    ("E230", "extension/src/core/evidence/collector.ts", COLLECTOR_TEST,
     "the output is not scrubbed before it is stored",
     [("""  const stdout = bound(redactCredentialShaped(result.stdout))
  const stderr = bound(redactCredentialShaped(result.stderr))""",
       """  const stdout = bound(result.stdout)
  const stderr = bound(result.stderr)""")]),

    ("E231", "extension/src/core/evidence/collector.ts", COLLECTOR_TEST,
     "the cut of the output is not said",
     [("""  const truncated = result.stdout.length > MAX_OUTPUT_CHARS || result.stderr.length > MAX_OUTPUT_CHARS""",
       """  const truncated = false""")]),

    ("E232", "extension/src/core/evidence/collector.ts", COLLECTOR_TEST,
     "a report of a tool the project does not declare is looked for anyway",
     [("""    if (!candidate.appliesTo(project)) continue""",
       """    // the tool the project declares is not checked""")]),

    ("E233", "extension/src/core/evidence/collector.ts", COLLECTOR_TEST,
     "a path that would leave the project is not refused",
     [("""export function isInside(root: string, candidate: string): boolean {
  const relative = path.relative(path.resolve(root), path.resolve(candidate))
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}""",
       """export function isInside(root: string, candidate: string): boolean {
  return true
}""")]),

    # --- the report ----------------------------------------------------------
    ("E234", "extension/src/core/reports/build-report.ts", REPORT_TEST,
     "the report's status is copied from the run's row instead of recomputed",
     [("""  const status = runStatusFor(steps)""",
       """  const status = run.status as Status""")]),

    ("E235", "extension/src/core/reports/build-report.ts", REPORT_TEST,
     "the strength is not looked up from the kind, so a row can claim one",
     [("""export function strengthFor(kind: string): Strength {
  return kind === 'command' ? 'rule' : 'value'
}""",
       """export function strengthFor(kind: string): Strength {
  return 'rule'
}""")]),

    ("E236", "extension/src/core/reports/build-report.ts", REPORT_TEST,
     "the strongest failure is not checked against the status itself",
     [("""  const actual = failed.filter((step) => step.status === 'failed')""",
       """  const actual = failed""")]),

    ("E237", "extension/src/core/reports/build-report.ts", REPORT_TEST,
     "the counts hold only the statuses that happened, so a zero is invisible",
     [("""  const counts: Record<Status, number> = {
    passed: 0,
    failed: 0,
    inconclusive: 0,
    skipped: 0,
    infrastructure_failure: 0,
    not_verified: 0,
  }
  for (const step of steps) {
    if (counts[step.status as Status] === undefined) continue
    counts[step.status as Status] += 1
  }
  return counts""",
       """  const counts = {} as Record<Status, number>
  for (const step of steps) {
    counts[step.status as Status] = (counts[step.status as Status] ?? 0) + 1
  }
  return counts""")]),

    ("E238", "extension/src/core/reports/build-report.ts", REPORT_TEST,
     "the confidence of a finding is not looked up from the strength",
     [("""    confidence: confidenceFor(strength),""",
       """    confidence: 1,""")]),

    # --- the export ----------------------------------------------------------
    ("E239", "extension/src/core/reports/export.ts", EXPORT_TEST,
     "a pipe in a label breaks the table",
     [("""  return text.replace(/\\|/g, '\\\\|').replace(/\\r?\\n/g, ' ')""",
       """  return text""")]),

    ("E240", "extension/src/core/reports/export.ts", EXPORT_TEST,
     "the export does not carry the counts",
     [("""    counts: { ...report.counts },""",
       """    counts: {},""")]),

    ("E241", "extension/src/core/reports/export.ts", EXPORT_TEST,
     "a check that never ran is written as a check that passed",
     [("""      `| ${step.sequence} | \\`${escapeCell(step.label)}\\` | **${step.statusLabel}** | ${escapeCell(step.reason)} | ${escapeCell(bindingPhrase(step))} | ${step.cwd === undefined ? '—' : `\\`${escapeCell(step.cwd)}\\``} | ${escapeCell(step.detail)} |`,""",
       """      `| ${step.sequence} | \\`${escapeCell(step.label)}\\` | **Passed** | ${escapeCell(step.reason)} | ${escapeCell(bindingPhrase(step))} | ${step.cwd === undefined ? '—' : `\\`${escapeCell(step.cwd)}\\``} | ${escapeCell(step.detail)} |`,""")]),

    # --- the store -----------------------------------------------------------
    ("E242", "extension/src/store/records.ts", STORE_TEST,
     "the write is not one unit, so a run is left half-written",
     [("""  db.transaction(() => {
    insertRun(db, input.run)""",
       """  (() => {
    insertRun(db, input.run)"""),
      ("""    }
  })
}

/** The run with this id. */""",
       """    }
  })()
}

/** The run with this id. */""")]),

    ("E243", "extension/src/store/evidence-files.ts", STORE_TEST,
     "a name is not sanitised, so it can walk out of the directory",
     [("""  const cleaned = name.replace(/[^A-Za-z0-9.-]+/g, '-').replace(/^-+|-+$/g, '')""",
       """  const cleaned = name""")]),

    ("E244", "extension/src/store/evidence-files.ts", STORE_TEST,
     "a file may be written outside the directory of its run",
     [("""  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))""",
       """  return true""")]),

    ("E245", "extension/src/store/migrations.ts", STORE_TEST,
     "a destructive migration is not refused",
     [("""export function refuseDestructive(migration: Migration): string | undefined {
  return assertNonDestructive(migration)
}""",
       """export function refuseDestructive(migration: Migration): string | undefined {
  return undefined
}""")]),

    ("E246", "extension/src/store/report.ts", CRITERION_TEST,
     "a run that was never written is given an empty report",
     [("""  const run = readRun(db, runId)
  if (run === undefined) return undefined""",
       """  const run = readRun(db, runId)
  if (run === undefined) {
    return buildRunReport({
      run: {
        id: runId,
        projectRoot: '',
        plannerMode: 'scripted',
        status: 'passed',
        startedAt: 0,
        durationMs: 0,
        summary: '',
      },
      steps: [],
      evidence: [],
    })
  }""")]),

    # --- the probe -----------------------------------------------------------
    ("E247", "extension/src/store/file-probe.ts", PROBE_TEST,
     "the path the probe was given is measured with stat, which follows a link out of the project",
     [("""import { lstat, readdir, readFile } from 'node:fs/promises'""",
       """import { lstat, readdir, readFile, stat } from 'node:fs/promises'"""),
      ("""  const stats = await lstat(absolute).catch(() => null)
  if (stats === null) return null
  if (stats.isSymbolicLink()) return null""",
       """  const stats = await stat(absolute).catch(() => null)
  if (stats === null) return null""")]),

    ("E248", "extension/src/store/file-probe.ts", PROBE_TEST,
     "a link inside a directory is opened",
     [("""import { lstat, readdir, readFile } from 'node:fs/promises'""",
       """import { lstat, readdir, readFile, stat } from 'node:fs/promises'"""),
      ("""      const info = await lstat(absolute).catch(() => null)""",
       """      const info = await stat(absolute).catch(() => null)""")]),

    ("E249", "extension/src/store/file-probe.ts", PROBE_TEST,
     "a path that is not there is answered with something",
     [("""  const stats = await lstat(absolute).catch(() => null)
  if (stats === null) return null""",
       """  const stats = await lstat(absolute).catch(() => null)
  if (stats === null) return { kind: 'file', bytes: 0, digest: '0000000000000000' }""")]),

    # --- the journey ---------------------------------------------------------
    ("E250", "extension/src/core/headless.ts", HEADLESS_TEST,
     "the verify mode runs without a name, and says nothing about it",
     [("""  if (options.approve === undefined || options.approve.trim() === '') {
    lines.push(`nothing ran: ${NO_APPROVAL_REASON}.`)
    return { exitCode: HEADLESS_EXIT.refused, lines }
  }""",
       """  if (options.approve === undefined || options.approve.trim() === '') {
    // the plan runs without a name, and the refusal is not said
  }""")]),

    ("E251", "extension/src/core/run/verification-run.ts", CRITERION_TEST,
     "a name is not needed for the approvals to exist",
     [("""  if (name === undefined || name.trim() === '') return approvals""",
       """  // the name is not needed""")]),

    ("E252", "extension/src/core/headless.ts", HEADLESS_TEST,
     "the plan is not shown to the person before anything runs",
     [("""  for (const step of plan.steps) {
    if (step.kind === 'command') {
      lines.push(`  [${step.id}] ${step.label}  (${step.risk}) — ${step.reason}`)
    } else {
      lines.push(`  [${step.id}] check for "${step.label}" — ${step.reason}`)
    }
  }""",
       """  for (const step of plan.steps) {
    void step
  }""")]),

    ("E253", "extension/src/core/headless.ts", HEADLESS_TEST,
     "a run that did not pass passes anyway",
     [("""export function exitCodeForReport(report: RunReport): number {
  if (report.status === 'passed') return 0
  if (report.status === 'skipped') return HEADLESS_EXIT.refused
  return HEADLESS_EXIT.analysisFailed
}""",
       """export function exitCodeForReport(report: RunReport): number {
  return 0
}""")]),

    # --- the door ------------------------------------------------------------
    # **Re-aimed in E6** — the CLI's modes are **four** now ✅ ✅ (the hook's
    # own door ✅ ✅), so the guard's text names the mode it refuses ✅ ✅.
    ("E254", "extension/src/headless.ts", HEADLESS_TEST,
     "the verify mode is not read",
     [("""  if (mode !== 'analyze' && mode !== 'run' && mode !== 'verify' && mode !== 'hook') {""",
       """  if (mode !== 'analyze' && mode !== 'run' && mode !== 'hook') {""")]),

    ("E255", "extension/src/headless.ts", HEADLESS_TEST,
     "the format of the report is not read",
     [("""        read.format = value
        break""",
       """        break""")]),

    # --- the approval, and the report's source -------------------------------
    ("E256", "extension/src/core/run/verification-run.ts", CRITERION_TEST,
     "the approval is not bound to the command it was given for",
     [("""      digest: digestOf(step.command),""",
       """      digest: digestOf({ argv: [], cwd: '' }),""")]),

    ("E257", "extension/src/core/run/verification-run.ts", CRITERION_TEST,
     "the approval does not cover the risk the plan may reach",
     [("""  const ceiling = chosen.ceiling""",
       """  const ceiling = 'read'""")]),

    ("E258", "extension/src/core/run/verification-run.ts", CRITERION_TEST,
     "the report is built from something other than the rows the run produced",
     [("""      steps: result.steps,""",
       """      steps: [],""")]),

    ("E259", "extension/src/store/report.ts", CRITERION_TEST,
     "the report read out of the database drops the steps",
     [("""    steps: readSteps(db, runId),""",
       """    steps: [],""")]),
]
# **The state a run earned is decided in `proof_rules`, once.** The markers
# that tell a failed *test* from a file that never ran are not written here
# again: four scripts that each read a non-zero exit as "the guard went red"
# is how six mutations were once recorded as proved that had proved nothing
# (found on 2026-11-12, on the level's door — M9-T10).


def target_of(path):
    """Where a file lives inside the worktree."""
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    A real `git worktree`, so the checkout is never touched. The temporary
    directory lives outside the repository, so nothing this script does shows
    up in `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-e2-mutation-proof-")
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
    os.symlink(
        os.path.join(MAIN, "extension", "node_modules"),
        os.path.join(path, "extension", "node_modules"),
    )
    return root, path


def copy_untracked(paths):
    """Copy the files the repository has never heard of into the worktree.

    `git diff` cannot carry an untracked file, and the extension's whole E2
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

    The extension's E2 code has not been committed, so a worktree of `HEAD`
    alone would not contain the thing being proved. `git apply` carries the
    tracked changes over — and once they are committed the diff is empty, and
    this step does nothing. The untracked files are copied.

    The diff is taken against **`HEAD`** and not against the index. An index
    is not always `HEAD` — another session may have staged work that is not
    committed yet — and a patch taken against the index names lines `HEAD`
    does not have, so `git apply` refuses it and the proof cannot start.
    Found for real on 2026-11-12, while proving the level's door (M9-T10):
    this proof stopped with *"the working tree's diff did not apply to the
    worktree"* on `eslint.config.mjs`, and the cause was the shared
    checkout's **stale index**, not the code.
    """

    patch = subprocess.run(
        ["git", "diff", "HEAD", "--"] + paths,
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

    The extension's own test runs under the extension's own vitest config,
    with the arena's `src` reached the same way the extension reaches it.
    """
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
    applied to the checkout the proof would run against — because a mutation
    that names a line of code that has moved reports a number that reads like
    a result while proving nothing.
    """
    stale = stale_anchors(MUTATIONS, MAIN)
    if stale:
        return report_stale(stale)
    print("=== PREFLIGHT ===")
    print(f"mutations: {len(MUTATIONS)}")
    print("every anchor is live — the proof can be applied.")
    return EXIT_ALL_RED


def verdict_of(path):
    """The exit code the results in this file earned.

    **The same function a run uses** — `report` — fed a results file instead
    of a fresh run. So the verdict of a run can be re-read without running it
    again, and the rule lives in one place.
    """
    with open(path, encoding="utf-8") as handle:
        results = json.load(handle)
    return report(results)


def normalise(paths):
    """The files this proof may write, as paths **inside the checkout**.

    **A person may name a file by its absolute path or by its path inside the
    repository** — and the proof compares the names it was given with the
    names its mutations carry, so the two have to be in the same shape. A
    refusal to apply a mutation because the list was written the other way
    would be a refusal about spelling, not about safety.
    """
    normalised = []
    for path in paths:
        if os.path.isabs(path):
            try:
                inside = os.path.relpath(path, MAIN)
            except ValueError:
                inside = path
            if not inside.startswith(".."):
                path = inside
        normalised.append(path.replace(os.sep, "/"))
    return normalised


def main():
    global PRISTINE, WORKTREE

    # **The two modes that answer a question without running anything.**
    # `--verdict <file>` re-reads the results a run produced and exits with
    # the code that run earned; `--preflight` asks whether the proof is still
    # live, and refuses when it is not.
    arguments = sys.argv[1:]
    if arguments and arguments[0] == "--verdict":
        if len(arguments) < 2:
            raise SystemExit("--verdict needs the file the results were written to")
        raise SystemExit(verdict_of(arguments[1]))
    if arguments and arguments[0] == "--preflight":
        raise SystemExit(preflight())

    # The files this proof may write are named on the command line.
    allowed = normalise([part for part in arguments if not part.startswith("--")])
    if not allowed:
        raise SystemExit("name the files this proof may write")

    # **The proof must be live before it runs.** A mutation that names code
    # that has moved would report a number that reads like a result while
    # proving nothing — so the proof refuses, and says which mutation went
    # stale and in which file.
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

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=E220 python3 tools/proofs/e2-mutation-proof.py <files>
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

        if os.environ.get("PROOF_VERBOSE") == "1":
            print("--- the output of the test run ---", flush=True)
            print(output, flush=True)
            print("--- end of the output ---", flush=True)

        # **One rule, asked of every run.** The state a run earned is decided
        # in `proof_rules`: a file that could not be **collected** is a broken
        # proof, not a guard that went red, and a non-zero exit on its own
        # proves nothing.
        state = classify_run(code, output)
        names = failed_names(output)
        results.append({"id": mid, "state": state, "what": what, "failed": names[:4]})
        print(f"{mid} {state} {what}", flush=True)
        for name in names[:3]:
            print(f"      - {name}", flush=True)

    out = os.environ.get("PROOF_OUT")
    if out:
        with open(out, "w", encoding="utf-8") as handle:
            json.dump(results, handle, indent=2, ensure_ascii=False)

    # **The verdict is a function of the results, and the exit code IS the
    # verdict.** A proof that proved nothing must not look like a proof that
    # passed — so anything that is not RED leaves with a non-zero code.
    return report(results)


if __name__ == "__main__":
    main()
