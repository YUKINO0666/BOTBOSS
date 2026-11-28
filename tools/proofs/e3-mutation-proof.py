#!/usr/bin/env python3
"""The rule-9 mutation proof for E3 — the script binding, the Impact
Analyzer, and the AI Planner Adapter.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/e3-mutation-proof.py \\
        eslint.config.mjs \\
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
        extension/src/core/planning/model-hypothesis-planner.ts \\
        extension/src/core/planning/model-hypothesis-prompt.ts \\
        extension/src/core/planning/model-hypothesis-schema.ts \\
        extension/src/core/planning/model-judgement-prompt.ts \\
        extension/src/core/planning/model-judgement-schema.ts \\
        extension/src/core/planning/model-judgement.ts \\
        extension/src/core/planning/model-plan-schema.ts \\
        extension/src/core/planning/model-planner.ts \\
        extension/src/core/planning/model-prompt.ts \\
        extension/src/core/planning/plan-for-approval.ts \\
        extension/src/core/planning/plan-validator.ts \\
        extension/src/core/planning/planner-factory.ts \\
        extension/src/core/planning/prompt-secret-scan.ts \\
        extension/src/core/planning/script-binding.ts \\
        extension/src/core/planning/scripted-planner.ts \\
        extension/src/core/project/context.ts \\
        extension/src/core/project/detector.ts \\
        extension/src/core/project/env-secrets.ts \\
        extension/src/core/project/file-reader.ts \\
        extension/src/core/project/parallel.ts \\
        extension/src/core/project/test-files.ts \\
        extension/src/core/project/workspace.ts \\
        extension/src/core/reports/build-report.ts \\
        extension/src/core/reports/excerpt.ts \\
        extension/src/core/reports/export.ts \\
        extension/src/core/reports/fix-prompt.ts \\
        extension/src/core/reports/limitations.ts \\
        extension/src/core/reports/numbers.ts \\
        extension/src/core/reports/problems.ts \\
        extension/src/core/run/hypothesis-rows.ts \\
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
        extension/src/ui/panel-document.ts \\
        extension/src/ui/panel.ts \\
        extension/test/analyze.test.ts \\
        extension/test/command-policy.test.ts \\
        extension/test/detector.test.ts \\
        extension/test/e2-exit-criterion.test.ts \\
        extension/test/e2-headless-verify.test.ts \\
        extension/test/e2-plan-runner.test.ts \\
        extension/test/e2-scripted-planner.test.ts \\
        extension/test/e2-store.test.ts \\
        extension/test/e3-llm-provider.test.ts \\
        extension/test/e3-model-plan.test.ts \\
        extension/test/e3-plan-validator.test.ts \\
        extension/test/e3-planner-factory.test.ts \\
        extension/test/e3-prompt-secret-scan.test.ts \\
        extension/test/e3-risk-hypotheses.test.ts \\
        extension/test/e3-script-binding.test.ts \\
        extension/test/e3-script-gate.test.ts \\
        extension/test/e3-script-report.test.ts \\
        extension/test/executor.test.ts \\
        extension/test/fixtures/script-binding.ts \\
        extension/test/impact-imports.test.ts \\
        extension/test/impact-radius.test.ts
        src/llm/anthropic.ts \\
        tests/unit/extension-lint-rules.test.ts
        extension/src/core/planning/gate.ts \\
        extension/src/core/planning/judged-commands.ts \\
        extension/src/core/planning/llm-provider.ts \\
        extension/src/core/planning/model-hypothesis-planner.ts \\
        extension/src/core/planning/model-hypothesis-prompt.ts \\
        extension/src/core/planning/model-hypothesis-schema.ts \\
        extension/src/core/planning/model-plan-schema.ts \\
        extension/src/core/planning/model-planner.ts \\
        extension/src/core/planning/model-prompt.ts \\
        extension/src/core/planning/plan-for-approval.ts \
        extension/src/core/planning/plan-validator.ts \
        extension/src/core/planning/planner-factory.ts \\
        extension/src/core/planning/prompt-secret-scan.ts \\
        extension/src/core/planning/script-binding.ts \\
        extension/src/core/planning/scripted-planner.ts \\
        extension/src/core/project/detector.ts \\
        extension/src/core/project/env-secrets.ts \\
        extension/src/core/project/file-reader.ts \\
        extension/src/core/reports/build-report.ts \\
        extension/src/core/reports/limitations.ts \\
        extension/src/core/reports/export.ts \\
        extension/src/commands/panel.ts \\
        extension/src/core/reports/fix-prompt.ts \\
        extension/src/core/run/journey.ts \\
        extension/src/ui/panel-document.ts \\
        extension/src/ui/panel.ts \\
        extension/src/core/run/hypothesis-rows.ts \\
        extension/src/core/run/plan-runner.ts \\
        extension/src/core/run/verification-run.ts \\
        extension/src/core/verification/status.ts \\
        extension/src/core/verification/verifier.ts \\
        extension/src/store/database.ts \\
        extension/src/store/evidence-files.ts \\
        extension/src/store/file-probe.ts \\
        extension/src/store/migrations.ts \\
        extension/src/store/records.ts \\
        extension/src/store/report.ts \\
        extension/src/core/evidence/collector.ts \\
        extension/src/core/impact/import-edges.ts \\
        extension/src/core/impact/resolve.ts \\
        extension/src/core/impact/radius.ts \\
        extension/src/core/impact/dependents.ts \\
        extension/src/core/project/context.ts \\
        extension/src/core/project/test-files.ts \\
        extension/src/core/project/workspace.ts \\
        extension/test/analyze.test.ts \\
        extension/test/command-policy.test.ts \
        extension/test/detector.test.ts \\
        extension/test/e2-headless-verify.test.ts \\
        extension/test/e2-plan-runner.test.ts \\
        extension/test/e2-exit-criterion.test.ts \\
        extension/test/e2-scripted-planner.test.ts \\
        extension/test/e2-store.test.ts \\
        extension/test/e3-llm-provider.test.ts \\
        extension/test/e3-model-plan.test.ts \\
        extension/test/e3-plan-validator.test.ts \
        extension/test/e3-planner-factory.test.ts \\
        extension/test/e3-prompt-secret-scan.test.ts \\
        extension/test/e3-risk-hypotheses.test.ts \\
        extension/test/e3-script-binding.test.ts \\
        extension/test/e3-script-gate.test.ts \\
        extension/test/e3-script-report.test.ts \\
        extension/test/executor.test.ts \\
        extension/test/impact-imports.test.ts \\
        extension/test/impact-radius.test.ts \\
        extension/test/fixtures/script-binding.ts \\
        extension/src/core/facade.ts \
        extension/src/core/hook.ts \
        extension/src/core/run/verification-journey.ts \
        extension/src/core/team/progress.ts \\
        extension/src/core/team/roles.ts \\
        extension/src/headless.ts \
        src/llm/anthropic.ts \\
        eslint.config.mjs \\
        tests/unit/extension-lint-rules.test.ts

The list is **every file the proof may write and every file it needs to
carry into the worktree** — and the second half matters as much as the first.

- The extension's **E2 and E3 code is untracked**, and a worktree of `HEAD`
  alone does not contain it, so every E2 and E3 file is on the list and is
  copied across.
- The extension's **E1 files are tracked and modified**, so their diff has to
  be carried too — `analyze.ts`, `executor.ts`, `detector.ts` and `gate.ts`
  are on the list for that reason, and a file left off it would be proved
  against the **old** version of the code the E3 work sits on.
- `verification-run.ts` and `plan-runner.ts` are on the list because **the
  approval is built there**, and the proof breaks it.
- **E3-T4's own files** are on the list for the same reason — the validator
  (`plan-validator.ts`), the door in front of it (`plan-for-approval.ts`), the
  policy they both judge by (`command-policy.ts`) and the two test files that
  guard them. `command-policy.ts` is **tracked and unmodified**, so it needs
  no diff carried — but the proof writes it, and a file the proof may not
  write is a file the proof may not break.

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

**Why it carries the working tree, and how.**

The extension's E2 and E3 code has **not been committed**, so a worktree of
`HEAD` alone would not contain the thing being proved — and a proof of a
state that does not exist would prove nothing. Two things are carried over:

- **tracked files** are carried with `git apply`, from the diff of the main
  checkout. When the change is committed the diff is empty and this step
  does nothing.
- **untracked files** are copied, because `git diff` cannot carry a file the
  repository has never heard of.

`ONLY=E301` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.
`PROOF_KEEP=1` keeps the throwaway worktree and prints its path, so a person
can look at what a mutation broke; the worktree is removed otherwise.

The tasks it covers (docs/EXTENSION_PLAN.md §6.1, **E3-T8**, **E3-T3b** and
**E3-T4**):

> **the argv, the cwd, and the text of the project script the command came
> from**

and

> **a whole plan, validated before it is shown and again before it runs; only
> omissions are repaired, and only upwards**

**What is proved, in one line each.**

- The **script a command runs is derived from its argv** (E301–E305): a
  command that runs no script must not be read as running one, and a command
  that runs one must not be read as running none.
- The **script's own text** is what is bound (E306–E311): the whole file is
  not the script, another target's recipe is not this one's, and the digest
  says which file, which name and which text it is of.
- The **binding cannot be confirmed** (E312) — a script that is not there is
  not a command that runs none.
- The **binding's shape** is refused (E313–E315): a field of its own, a
  missing digest, and a name that is not written down.
- The **gate** refuses a script that cannot be read (E316), an approval that
  covers a different script (E317–E321) and a script that changed (E322,
  E323) — and the **person is told which script** they are approving (E324).
- The **executor** re-checks the script at the spawn (E325–E329): it does
  not take the caller's word for what the command runs, and every way of
  failing to read the script refuses rather than runs.
- The **binding is read where the declaration was read** (E330–E331), and it
  **travels with the step** (E350) and **onto the approval** (E334, E339).
- The **runner** records how the command was bound (E332–E333) and the
  **refusal's reason survives to the row** (E337–E338).
- The **report** says which commands were bound how (E342–E346), and the
  **store** keeps it (E347–E349).

**And the Impact Analyzer (E3-T3b), which the plan asks for by name:**

> **a radius computed from the wrong file, or from the model instead of from
> the code, goes red too — and break each of the two import extractors on its
> own.**

- **The two extractors are proved apart** (E401–E408): each language's
  extractor has its own file of cases, and breaking one does not make the
  other's file go red. **Text that is not code is not an import** — a message,
  a comment, a docstring — and a language with no extractor is not JavaScript.
- **The resolver** (E409–E415) turns a name into a file the way the project
  does: TypeScript's `.js`-for-`.ts` convention, the index file, the alias
  the project declared, a package that is outside, an import that walks out
  of the project, and Python's dots and names.
- **The radius** (E416–E428): it is computed **from the changed file**, and
  from no other; a radius that was not computed **says so**; an edge that
  leads nowhere is **recorded**; the path to a file is kept; a cycle does not
  put the changed file in its own radius; the bound is **reported**; the
  schema is **strict**; and **no model is anywhere near it**.
- **The analysis carries it** (E427) — the radius is part of the product's
  answer, not a side experiment.

**And the AI Planner Adapter (E3-T1), which the plan asks for by name:**

> the arena's `LlmProvider` seam, imported: the Zod schema travels with the
> request, the failures are **named**, the credential never travels back out

- **The adapter** (E430–E437): the refusal's reason is **scrubbed**; the
  scrubber is **told the secret it was given** (E431 — and this one needed a
  *new* test, because every secret the file used wore a credential's shape,
  so the shape rules could have caught it on their own); the model and the
  base URL come **from the environment**; the refusal's code is **named**; the
  key is **not on the shape that comes back**; the provider's switch is read
  by the **one** reader (E436); and the refusal's reason is **looked up**,
  not written.
- **The factory** (E438–E442): a configured model is **not** answered with
  the scripted plan (E438, E439); the refusal's reason survives (E440); it
  says **which** provider was configured (E441); and the scripted planner's
  reason is the **reader's own words** (E442).
- **The journey** (E443–E445): the refusal **exits with the refusal's code**,
  it is **written into the log**, and its **reason survives to the row**.
- **The run** (E446–E447): a plan that was never chosen is **refused**, and
  the refusal's **reason survives**.
- **The webview** (E448): the rule that keeps the LLM adapter out of the
  webview is the arena's own lint rule, and it is **proved able to go red**
  here — in the arena's own suite, because that is where the rule lives.

**And the prompt's own secret scan (D-090), which the PM asked for by name:**

> before the prompt leaves the machine, it is scanned for the credentials it
> must not carry — the extension's own, and the project's own; a credential
> in it means **nothing is sent**

- **The scan** (E479–E481): it finds a credential; a secret too short to be
  one is **not watched for**; and a finding carries the **label**, never the
  value.
- **The planner** (E482–E485): a credential in the prompt stops the request;
  a prompt that could not be checked stops it too; the refusal says what was
  **not sent**; and **the text that is checked is the text that is sent**.
- **The factory** (E486–E487): the project's own secrets **and** the
  extension's own key are both watched for.
- **The project's own files** (E488–E491): a secret file that cannot be read
  is **not** a file that is not there; the list of files is **closed**; a
  quoted value ends at its closing quote; and the label is never the value.
- **The reader** (E492–E494): a path outside the workspace is not read; a
  file that is not there is not an unreadable one; and an unreadable one is
  not an absent one.
- **The journey** (E495): the reader reaches the factory.
- **The extension's own** (E496–E497): the base URL is watched for, and so
  is **the token inside its query string** — the arena's scrubber learned
  that the hard way.

**And the risk hypotheses (E3-T3), which the PM asked for by name:**

> a reason, an evidence reference into the diff, and an explicit list of
> unknowns — **and a hypothesis is never a finding**

- **The answer's shape** (E501–E510): a stray field is refused; an **empty
  list is refused** (the PM's rule — the tool does not report that nothing is
  wrong); a blank reason, a blank unknown, a path outside the diff, a
  declaration that was not among the changed lines, a step the plan does not
  have and a second hypothesis about the same place are all refused; and the
  **rank is the model's own order**, counted from one.
- **The prompt** (E511–E514): the files a hypothesis may point at are shown
  and are **never cut**; the plan's steps are shown; a cut **announces
  itself**; and the complaint from a refused answer **travels** into the
  second ask.
- **The ask** (E515–E520): the prompt is **scanned immediately above the
  request** and **nothing is sent** when it would carry a credential or when
  there is nothing to watch for; the complaint is carried into the retry; a
  rate limit is **not** asked again; and a change that cannot be read is
  named as such.
- **The two asks** (E521–E523): the change is read **once** for both; the
  plan is asked **first**; and the scripted path says **why there is nobody
  to ask**.
- **The rows** (E524–E527): the hypotheses are written and read back, the
  unknowns come back whole, the reason rides on the run row, and a row
  carries the model's own sentences.
- **The report and the export** (E528–E533): the hypotheses are a list of
  their own and never the finding; the basis says **guess** where the radius
  was not measured; the reason is carried; and the export **never** says
  "no risk was found".
- **The plan validator** (E535–E562): a plan that is not a plan, a plan that
  carries a field of its own, a plan that does not say which planner made it,
  a plan that does not say what it is, a plan that does not carry a list of
  steps, a refusal that is not a refusal, a refusal that carries a field of
  its own and a refusal that does not say why are all refused; a step that is
  not a step, a step that does not say what kind it is, a step that carries a
  field its kind does not have, a step with no id, two steps with one id, a
  step with no reason and a step with no label are all refused; a command the
  project did not declare, a command that would run outside the workspace, a
  command of the wrong shape, an expectation that is not the declaration's, a
  strength that is not the kind's, a binding that is not the declaration's
  and a label that is not the command are all refused; a risk that is not a
  risk class, a risk **below the floor** and a `destructive` step are refused
  — **a claim is not an omission**; and the **one** repair is a missing risk,
  filled in with the least the command can carry and **said out loud**.
- **An artefact step that could never be judged** (E563–E576): an artefact
  step that follows nothing, that follows a later step, that follows another
  artefact step, that names no command to follow, that says no expectation, that
  says no strength, whose label is not the artefact, and an artefact that is
  not an artefact, that carries a field of its own, that does not say what
  kind it is or that does not say where it is — are all refused; and the
  artefact must be **the one the command asked for**.
- **The door, and the runner** (E577–E581): a plan that is not a plan is
  refused at the door and **before it runs**; a plan that is **not whole** is
  refused at the door and **before it runs** — a repair now would be a change
  to the plan the person said yes to; and a label that lies about the path
  that made it is refused.
- **The policy's own gap** (E582): a command the project did not declare is
  refused by the policy itself — the guard E1 never broke, proved here.

**One of these mutations exists because the guard it breaks was proved to be
unbreakable, and that is a finding, not a pass:**

- **E416** — the first attempt broke the line that checks *whether the
  changed file is there*, and **stayed green**: the radius is built from the
  walk's own read, so that line does not decide it. **The mutation was
  re-aimed at the walk's read** — where the decision is — and a second guard
  was added (E429) for the existence check, so neither line is unguarded.

**One of these mutations exists because a defect was found while writing the
tests**, and it is marked in the list below:

- **E337** — the refusal's reason was **dropped** on the way to the row: the
  verifier carried the reason for a machine that broke, but not for a step
  the gate refused, and a reader was told *"the step was declined, so nobody
  looked at it"* — with no reason at all. **This was a real defect**, found
  and fixed before this proof was written.

**Three of E3-T4's mutations (E560, E565 and E580) also make the file's types
complain, and that is on purpose:**

- Each of them breaks a guard whose **line is what TypeScript's narrowing is
  for**: the validator refuses what the policy refuses, the artefact step may
  only follow a command step, and the runner refuses what the validator
  refuses. A condition that can be **skipped** cannot also narrow — the two
  are the same line — so **no form of this mutation leaves the types
  unchanged**. The mutation is written as `if (!guard) { … } && false` inside
  the condition, so the **runtime** no longer enters the block.
- The proof runs the **tests**, not the typechecker, and the point of these
  three is that the guard's line **no longer decides**. The other forty-five
  mutations of this task are type-clean, and the extension's own
  `npm run typecheck` is what holds the other half.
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
BINDING_TEST = "extension/test/e3-script-binding.test.ts"
GATE_TEST = "extension/test/e3-script-gate.test.ts"
REPORT_TEST = "extension/test/e3-script-report.test.ts"
EXECUTOR_TEST = "extension/test/executor.test.ts"
DETECTOR_TEST = "extension/test/detector.test.ts"
ANALYZE_TEST = "extension/test/analyze.test.ts"
RUNNER_TEST = "extension/test/e2-plan-runner.test.ts"
CRITERION_TEST = "extension/test/e2-exit-criterion.test.ts"
STORE_TEST = "extension/test/e2-store.test.ts"
PLANNER_TEST = "extension/test/e2-scripted-planner.test.ts"
HEADLESS_TEST = "extension/test/e2-headless-verify.test.ts"
PROMPT_TEST = "extension/test/gate.test.ts"
IMPACT_EDGES_TEST = "extension/test/impact-imports.test.ts"
IMPACT_RADIUS_TEST = "extension/test/impact-radius.test.ts"
LLM_PROVIDER_TEST = "extension/test/e3-llm-provider.test.ts"
MODEL_PLAN_TEST = "extension/test/e3-model-plan.test.ts"
FACTORY_TEST = "extension/test/e3-planner-factory.test.ts"
SCAN_TEST = "extension/test/e3-prompt-secret-scan.test.ts"
HYPOTHESIS_TEST = "extension/test/e3-risk-hypotheses.test.ts"
VALIDATOR_TEST = "extension/test/e3-plan-validator.test.ts"
POLICY_TEST = "extension/test/command-policy.test.ts"
LINT_TEST = "tests/unit/extension-lint-rules.test.ts"
NO_FALLBACK_TEST = "extension/test/e3-no-fallback.test.ts"
FIX_PROMPT_TEST = "extension/test/e3-fix-prompt.test.ts"
PANEL_TEST = "extension/test/e3-panel.test.ts"

MUTATIONS = [
    # --- the script a command runs, derived from the argv --------------------
    ("E301", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "a command that runs a script is read as running none",
     [("""    if (argv.length === 2 && argv[1] === 'test') {""",
       """    if (argv.length === 2 && argv[1] === 'never-a-script') {""")]),

    ("E302", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "the name of the script a command runs is dropped",
     [("""      return { file: 'package.json', name: argv[2] ?? '' }""",
       """      return { file: 'package.json', name: '' }""")]),

    ("E303", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "a Makefile target is read as running no script",
     [("""  if (program === 'make' && argv.length === 2) {""",
       """  if (false) {""")]),

    ("E304", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "a command that runs no script is read as running the project's script",
     [("""  if (program === 'make' && argv.length === 2) {
    return { file: 'Makefile', name: argv[1] ?? '' }
  }
  return null
}""",
       """  if (program === 'make' && argv.length === 2) {
    return { file: 'Makefile', name: argv[1] ?? '' }
  }
  return { file: 'package.json', name: 'test' }
}""")]),

    ("E305", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "`npm test --watch` is read as `npm test`",
     [("""    if (argv.length === 2 && argv[1] === 'test') {""",
       """    if (argv.length >= 2 && argv[1] === 'test') {""")]),

    # --- the text of the script ---------------------------------------------
    ("E306", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "the whole file is bound as the script's own text",
     [("""  const text = (scripts as Record<string, unknown>)[name]
  if (typeof text !== 'string') return null
  return text""",
       """  const text = (scripts as Record<string, unknown>)[name]
  if (typeof text !== 'string') return null
  return fileText""")]),

    ("E307", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "a script that is not there is bound as an empty script",
     [("""  if (typeof text !== 'string') return null""",
       """  if (typeof text !== 'string') return ''""")]),

    ("E308", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "another target's recipe is bound as this target's script",
     [("""      if (!recipeLine.startsWith('\\t')) break""",
       """      if (false) break""")]),

    ("E309", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "the digest does not say which script it is of",
     [("""  const canonical = `${pointer.file}\\n${pointer.name}\\n${text}`""",
       """  const canonical = `${pointer.file}\\n${text}`""")]),

    ("E310", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "the digest does not say which file it is of",
     [("""  const canonical = `${pointer.file}\\n${pointer.name}\\n${text}`""",
       """  const canonical = `${pointer.name}\\n${text}`""")]),

    ("E311", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "the digest is the same whatever the script says",
     [("""  const canonical = `${pointer.file}\\n${pointer.name}\\n${text}`""",
       """  const canonical = `${pointer.file}\\n${pointer.name}`""")]),

    ("E312", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "a script that cannot be confirmed is bound as a command that runs none",
     [("""  if (text === null) return null""",
       """  if (text === null) return { kind: 'argv' }""")]),

    # --- the shape of the binding -------------------------------------------
    ("E313", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "a binding may carry a field of its own",
     [("""    })
    .strict(),
])""",
       """    }),
])""")]),

    ("E314", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "a script binding may carry no digest at all",
     [("""      digest: z.string().min(1),""",
       """      digest: z.string().optional(),""")]),

    ("E315", "extension/src/core/planning/script-binding.ts", BINDING_TEST,
     "the script a command is bound to is not written down",
     [("""  if (binding.kind !== 'script') return undefined
  return `${binding.file}#${binding.name}`""",
       """  return undefined""")]),

    # --- the gate's judgment ------------------------------------------------
    ("E316", "extension/src/core/planning/gate.ts", GATE_TEST,
     "a script that could not be read is accepted",
     [("""  if (current === null) {""",
       """  if (false) {""")]),

    ("E317", "extension/src/core/planning/gate.ts", GATE_TEST,
     "an approval that carries a script for a command that runs none is accepted",
     [("""    if (approved !== undefined) {""",
       """    if (false) {""")]),

    ("E318", "extension/src/core/planning/gate.ts", GATE_TEST,
     "a command shown bound to a script that runs none is accepted",
     [("""    if (shown.kind !== 'argv') {""",
       """    if (false) {""")]),

    ("E319", "extension/src/core/planning/gate.ts", GATE_TEST,
     "an approval that says nothing about the script is accepted",
     [("""  if (approved === undefined) {""",
       """  if (false) {""")]),

    ("E320", "extension/src/core/planning/gate.ts", GATE_TEST,
     "a command shown without a script that runs one is accepted",
     [("""  if (shown.kind !== 'script') {""",
       """  if (false) {""")]),

    ("E321", "extension/src/core/planning/gate.ts", GATE_TEST,
     "a command shown bound to another script is accepted",
     [("""  if (shown.file !== current.file || shown.name !== current.name) {""",
       """  if (false) {""")]),

    ("E322", "extension/src/core/planning/gate.ts", GATE_TEST,
     "a script that changed after it was approved is accepted",
     [("""  if (approved !== current.digest) {""",
       """  if (false) {""")]),

    ("E323", "extension/src/core/planning/gate.ts", GATE_TEST,
     "what was shown is not compared with what the script says now",
     [("""  if (shown.digest !== current.digest) {""",
       """  if (false) {""")]),

    ("E324", "extension/src/core/planning/gate.ts", PROMPT_TEST,
     "the person is not told which script they are approving",
     [("""  if (proposal.binding.kind === 'script') {
    lines.push(`Script: ${proposal.binding.file}#${proposal.binding.name}`)
  }
""",
       ''),]),

    # --- the executor, at the moment of the spawn ---------------------------
    ("E325", "extension/src/core/execution/executor.ts", EXECUTOR_TEST,
     "the executor does not check the script at all",
     [("""  if (!binding.ok) {""",
       """  if (false) {""")]),

    ("E326", "extension/src/core/execution/executor.ts", EXECUTOR_TEST,
     "the executor takes the caller's word for what the command runs",
     [("""  const current = await currentBinding(input.proposal.command, input.readFile)""",
       """  const current = input.proposal.binding""")]),

    ("E327", "extension/src/core/execution/executor.ts", EXECUTOR_TEST,
     "no reader at all means the command runs no script",
     [("""  if (readFile === undefined) return null""",
       """  if (readFile === undefined) return { kind: 'argv' }""")]),

    ("E328", "extension/src/core/execution/executor.ts", EXECUTOR_TEST,
     "a file that cannot be read means the command runs no script",
     [("""  if (fileText === null) return null""",
       """  if (fileText === null) return { kind: 'argv' }""")]),

    ("E329", "extension/src/core/execution/executor.ts", EXECUTOR_TEST,
     "a script that is not in the file means the command runs no script",
     [("""  if (text === null) return null""",
       """  if (text === null) return { kind: 'argv' }""")]),

    # --- where the binding is read ------------------------------------------
    ("E330", "extension/src/core/project/detector.ts", DETECTOR_TEST,
     "the binding is not read where the declaration was read",
     [("""      const binding = bindingFor(pointer, value)""",
       """      const binding = bindingFor(null, value)""")]),

    ("E331", "extension/src/core/project/detector.ts", DETECTOR_TEST,
     "a Makefile target is bound by its argv alone",
     [("""    const binding = bindingFor(pointer, scriptTextIn(pointer, makeText))""",
       """    const binding = bindingFor(null, scriptTextIn(pointer, makeText))""")]),

    # --- the runner and the row ---------------------------------------------
    ("E332", "extension/src/core/run/plan-runner.ts", RUNNER_TEST,
     "the row does not say how the command was bound",
     [("""    bindingKind: step.binding.kind,
    ...(step.binding.kind === 'script'
      ? { bindingRef: bindingReference(step.binding) }
      : {}),""",
       """    bindingKind: undefined,""")]),

    ("E333", "extension/src/core/run/plan-runner.ts", RUNNER_TEST,
     "the proposal the runner builds carries no binding",
     [("""      binding: step.binding,""",
       """      binding: { kind: 'argv' },""")]),

    ("E334", "extension/src/core/run/verification-run.ts", CRITERION_TEST,
     "the approval carries no script digest",
     [("""      ...(step.binding.kind === 'script' ? { scriptDigest: step.binding.digest } : {}),""",
       """      ...{},""")]),

    ("E335", "extension/src/core/run/verification-run.ts", CRITERION_TEST,
     "the verification runs with no reader at all",
     [("""    ...(input.readFile === undefined
      ? { readFile: fileReader(input.project.root) }
      : { readFile: input.readFile }),""",
       """    ...{},""")]),

    # --- the reason reaches the row -----------------------------------------
    # **Re-aimed in E6** — the headless's verification now goes through the
    # **shared journey** ✅ ✅, so the reader is handed to the journey ✅ ✅
    # and the journey hands it to the runner ✅ ✅.
    ("E336", "extension/src/core/headless.ts", HEADLESS_TEST,
     "the headless journey does not hand the reader to the verification",
     [("""    journey: {
      workspaceRoot: options.cwd,
      readFile: input.readFile,""",
       """    journey: {
      workspaceRoot: options.cwd,
      // the reader is not handed to the verification""")]),

    ("E337", "extension/src/core/verification/status.ts", RUNNER_TEST,
     "the refusal's reason is dropped on the way to the row",
     [("""    return reason === undefined
      ? 'the step was declined, so nobody looked at it'
      : `the step was declined: ${reason}`""",
       """    return 'the step was declined, so nobody looked at it'""")]),

    ("E338", "extension/src/core/verification/verifier.ts", RUNNER_TEST,
     "the verifier does not pass the refusal's reason on",
     [("""        // **The reason is the evidence** (E3-T8, E5-T3): why the machine
        // failed, why the gate refused the step, or **why the step was never
        // reached**. A row that said only *"the step was never run"* would
        // tell a reader that something did not happen and not what.
        reason: result.reason,""",
       """        // **The reason is the evidence** (E3-T8, E5-T3): why the machine
        // failed, why the gate refused the step, or **why the step was never
        // reached**. A row that said only *"the step was never run"* would
        // tell a reader that something did not happen and not what.
        reason: '',""")]),

    # --- the session ---------------------------------------------------------
    ("E339", "extension/src/core/analyze.ts", ANALYZE_TEST,
     "the approval the session makes carries no script digest",
     [("""      ...(proposal.binding.kind === 'script'
        ? { scriptDigest: proposal.binding.digest }
        : {}),""",
       """      ...{},""")]),

    ("E340", "extension/src/core/analyze.ts", ANALYZE_TEST,
     "the session does not hand its reader to the executor",
     [("""      ...(this.#readFile === undefined ? {} : { readFile: this.#readFile }),""",
       """      ...{},""")]),

    ("E341", "extension/src/core/analyze.ts", ANALYZE_TEST,
     "the proposal carries no binding",
     [("""        binding: declared.binding,""",
       """        binding: { kind: 'argv' },""")]),

    # --- the report and the export ------------------------------------------
    ("E342", "extension/src/core/reports/build-report.ts", REPORT_TEST,
     "the report drops the binding",
     [("""    ...(step.bindingKind === undefined ? {} : { binding: step.bindingKind }),""",
       """    ...{},""")]),

    ("E343", "extension/src/core/reports/build-report.ts", REPORT_TEST,
     "a row that says nothing is read as a command bound by its argv alone",
     [("""  const kind = step.binding ?? 'none'""",
       """  const kind = step.binding ?? 'argv'""")]),

    ("E344", "extension/src/core/reports/build-report.ts", REPORT_TEST,
     "the report drops the binding's reference",
     [("""    ...(step.bindingRef === undefined ? {} : { bindingRef: step.bindingRef }),""",
       """    ...{},""")]),

    ("E345", "extension/src/core/reports/export.ts", REPORT_TEST,
     "the exported table has no column for the binding",
     [("""  lines.push('| # | Step | Status | Why it was chosen | Bound by | Ran in | What came of it |')""",
       """  lines.push('| # | Step | Status | Why it was chosen | Ran in | What came of it |')""")]),

    ("E346", "extension/src/core/reports/export.ts", REPORT_TEST,
     "the exported JSON drops the binding",
     [("""      ...(step.binding === undefined ? {} : { binding: step.binding }),""",
       """      ...{},""")]),

    # --- the store -----------------------------------------------------------
    ("E347", "extension/src/store/records.ts", STORE_TEST,
     "the row does not carry the binding into the database",
     [("""          step.bindingKind ?? null,""",
       """          null,""")]),

    ("E348", "extension/src/store/records.ts", STORE_TEST,
     "the binding is not read back out of the database",
     [("""      ...(row.binding_kind === null || row.binding_kind === undefined
        ? {}
        : { bindingKind: String(row.binding_kind) }),""",
       """      ...{},""")]),

    ("E349", "extension/src/store/migrations.ts", STORE_TEST,
     "the migration does not add the binding's columns",
     [("""      `ALTER TABLE steps ADD COLUMN binding_kind TEXT`,""",
       """      `SELECT 1`,""")]),

    # --- the planner ---------------------------------------------------------
    ("E350", "extension/src/core/planning/scripted-planner.ts", PLANNER_TEST,
     "the step does not carry the binding the declaration came with",
     [("""      binding: declared.binding,""",
       """      binding: { kind: 'argv' },""")]),

    # --- the Impact Analyzer: the extractors (E3-T3b) -------------------------
    #
    # **The two extractors are proved apart.** Every mutation in this block
    # breaks one language's extractor, and the *other* language's file of
    # cases stays green — which is what "break each of the two import
    # extractors on its own" means.

    ("E401", "extension/src/core/impact/import-edges.ts", IMPACT_EDGES_TEST,
     "a language with no extractor is read as JavaScript",
     [("""  if (PYTHON_EXTENSIONS.some((ending) => lower.endsWith(ending))) return 'python'
  return 'unknown'""",
       """  if (PYTHON_EXTENSIONS.some((ending) => lower.endsWith(ending))) return 'python'
  return 'javascript'""")]),

    ("E402", "extension/src/core/impact/import-edges.ts", IMPACT_EDGES_TEST,
     "the JavaScript extractor does not read the `from` form",
     [(r"""  pattern(String.raw`\b(?:import|export)\b[^;=~]*?\bfrom\s*~(\d+)~`),""",
       r"""  pattern(String.raw`\b(?:import|export)\b[^;=~]*?\bfromX\s*~(\d+)~`),""")]),

    ("E403", "extension/src/core/impact/import-edges.ts", IMPACT_EDGES_TEST,
     "the JavaScript extractor does not read a dynamic import",
     [(r"""  pattern(String.raw`\bimport\s*\(\s*~(\d+)~`),""",
       r"""  pattern(String.raw`\bimportX\s*\(\s*~(\d+)~`),""")]),

    ("E404", "extension/src/core/impact/import-edges.ts", IMPACT_EDGES_TEST,
     "a string that mentions an import is read as an import",
     [("""  const { code, literals } = blankText(text, { hashComments: false })""",
       """  const { code, literals } = { code: text, literals: [] as readonly string[] }"""),
      (r"""  pattern(String.raw`\b(?:import|export)\b[^;=~]*?\bfrom\s*~(\d+)~`),""",
       r"""  pattern(String.raw`\b(?:import|export)\b[^;=]*?\bfrom\s*['"]([^'"]+)['"]`),"""),
      ("""      const literal = literals[number] ?? ''""",
       """      const literal = match[1] ?? ''""")]),

    ("E405", "extension/src/core/impact/import-edges.ts", IMPACT_EDGES_TEST,
     "the Python extractor does not keep the dot that says which package",
     [("""      level: dots.length,""",
       """      level: 0,""")]),

    ("E406", "extension/src/core/impact/import-edges.ts", IMPACT_EDGES_TEST,
     "the Python extractor does not keep the names it brought",
     [("""      names: importedNames(code, tail, tailAt),""",
       """      names: [],""")]),

    ("E407", "extension/src/core/impact/import-edges.ts", IMPACT_EDGES_TEST,
     "a Python docstring that shows an example is read as code",
     [("""    if (triple === '\"\"\"' || triple === \"'''\") {""",
       """    if (false) {""")]),

    ("E408", "extension/src/core/impact/import-edges.ts", IMPACT_EDGES_TEST,
     "a commented-out import is read as an import",
     [("""    if (char === '/' && text[index + 1] === '/') {""",
       """    if (false) {""")]),

    # --- the Impact Analyzer: the resolver ------------------------------------
    ("E409", "extension/src/core/impact/resolve.ts", IMPACT_RADIUS_TEST,
     "the TypeScript convention of writing \".js\" for a \".ts\" file is lost",
     [("""  const substitutions = TYPESCRIPT_SUBSTITUTIONS[extension]""",
       """  const substitutions = undefined as readonly string[] | undefined""")]),

    ("E410", "extension/src/core/impact/resolve.ts", IMPACT_RADIUS_TEST,
     "the index file beside an import is not looked for",
     [("""      ...JAVASCRIPT_EXTENSIONS.map((ending) => `${base}/index${ending}`),""",
       """      ...([] as string[]),""")]),

    ("E411", "extension/src/core/impact/resolve.ts", IMPACT_RADIUS_TEST,
     "the alias the project declared is not followed",
     [("""  const aliased = matchAlias(specifier, input.config.paths)""",
       """  const aliased = null as string | null""")]),

    ("E412", "extension/src/core/impact/resolve.ts", IMPACT_RADIUS_TEST,
     "an import of a package is read as an internal one",
     [("""  return { kind: 'external' }""",
       """  return { kind: 'unresolved', reason: 'not a project file' }""")]),

    ("E413", "extension/src/core/impact/resolve.ts", IMPACT_RADIUS_TEST,
     "an import that points outside the project is followed",
     [("""    const base = path.posix.join(path.posix.dirname(input.from), specifier)
    if (base.startsWith('..')) {
      return { kind: 'unresolved', reason: 'the import points outside the project' }
    }""",
       """    const base = path.posix.join(path.posix.dirname(input.from), specifier)""")]),

    ("E414", "extension/src/core/impact/resolve.ts", IMPACT_RADIUS_TEST,
     "two dots in a Python import do not mean one directory above",
     [("""  for (let step = 1; step < statement.level; step += 1) {""",
       """  for (let step = 1; step < statement.level - 1; step += 1) {""")]),

    ("E415", "extension/src/core/impact/resolve.ts", IMPACT_RADIUS_TEST,
     "the names a Python import brought are not tried as modules",
     [("""    candidates.push(`${base}/${name}.py`, `${base}/${name}/__init__.py`)""",
       """    candidates.push(...([] as string[]))""")]),

    # --- the Impact Analyzer: the radius --------------------------------------
    ("E416", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "the radius of every changed file is computed from the first one",
     [("""      const text = await readOne(path.join(input.root, current.path))""",
       """      const text = await readOne(path.join(input.root, input.changed[0] ?? current.path))""")]),

    ("E417", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "a language with no extractor is given a radius anyway",
     [("""        path: changedPath,
        language,
        computed: false,
        radius: [],
        reason:
          'the radius was not computed for this language — the analyzer has no extractor for it',""",
       """        path: changedPath,
        language,
        computed: true,
        radius: [],
        reason:
          'the radius was not computed for this language — the analyzer has no extractor for it',""")]),

    ("E418", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "a file that is not in the working tree is given a radius anyway",
     [("""        computed: false,
        radius: [],
        reason:
          'the file is not in the working tree, so its imports could not be read',""",
       """        computed: true,
        radius: [],
        reason:
          'the file is not in the working tree, so its imports could not be read',""")]),

    ("E419", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "an edge that leads nowhere is dropped instead of recorded",
     [("""          edges.push({
            from: current.path,
            specifier: statement.specifier,
            to: null,
            kind: resolution.kind,
            reason: resolution.kind === 'unresolved' ? resolution.reason : null,
          })
          continue""",
       """          continue""")]),

    ("E420", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "the path to a reached file is not kept",
     [("""          const via = [...current.via, target]""",
       """          const via = [target]""")]),

    ("E421", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "a cycle puts the changed file in its own radius",
     [("""          if (visited.has(target)) continue""",
       """          if (visited.has(target) && target !== changedPath) continue""")]),

    ("E422", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "the bound on the walk is applied without saying so",
     [("""            reason = `the radius stops after ${maxFiles} files — the change may reach further`""",
       """            reason = null""")]),

    ("E423", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "the configuration that could not be read is not reported",
     [("""    problems: [...configuration.problems],""",
       """    problems: [],""")]),

    ("E424", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "the schema stops refusing a field of its own",
     [("""    /** The things that could not be done, each with its reason. */
    problems: z.array(z.string()),
  })
  .strict()""",
       """    /** The things that could not be done, each with its reason. */
    problems: z.array(z.string()),
  })""")]),

    ("E425", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "the radius is not built from the file's own imports",
     [("""      const statements: ExtractedImport[] =
        language === 'python' ? pythonImports(text) : javascriptImports(text)""",
       """      const statements: ExtractedImport[] =
        language === 'python' ? pythonImports(text) : []""")]),

    ("E426", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "a model is imported into the analyzer",
     [("""import {
  javascriptImports,
  languageOf,
  pythonImports,
  type ExtractedImport,
  type ImpactLanguage,
} from './import-edges'""",
       """import { readLlmConfig } from '@/llm/provider'
import {
  javascriptImports,
  languageOf,
  pythonImports,
  type ExtractedImport,
  type ImpactLanguage,
} from './import-edges'""")]),

    ("E427", "extension/src/core/analyze.ts", IMPACT_RADIUS_TEST,
     "the analysis does not carry the radius of the change",
     [("""    const impact = await analyzeImpact({
      root: input.cwd,
      changed: diff.files.map((file) => file.path),
      readFile: input.readFile,
    })""",
       """    const impact = await analyzeImpact({
      root: input.cwd,
      changed: [],
      readFile: input.readFile,
    })""")]),

    ("E428", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "the files that were read are not recorded",
     [("""    if (text !== null && !readSet.has(absolute)) {
      readSet.add(absolute)
      read.push(path.relative(input.root, absolute).split(path.sep).join('/'))
    }""",
       """    if (text !== null && !readSet.has(absolute)) {
      readSet.add(absolute)
    }""")]),

    ("E429", "extension/src/core/impact/radius.ts", IMPACT_RADIUS_TEST,
     "a deleted file is read as if another file were there",
     [("""    const source = await readOne(path.join(input.root, changedPath))""",
       """    const source = await readOne(path.join(input.root, input.changed[0] ?? changedPath))""")]),

    # --- the AI Planner Adapter: the adapter (E3-T1) --------------------------
    ("E430", "extension/src/core/planning/llm-provider.ts", LLM_PROVIDER_TEST,
     "the refusal's reason is not scrubbed",
     [("""      reason: redactSecrets(config.reason, [llmKeyFrom(env)]),""",
       """      reason: config.reason,""")]),

    ("E431", "src/llm/anthropic.ts", LLM_PROVIDER_TEST,
     "the scrubber is no longer told the secret it was given",
     [("""  const secrets = [options.apiKey, options.baseUrl]""",
       """  const secrets = [options.baseUrl]""")]),

    ("E432", "extension/src/core/planning/llm-provider.ts", LLM_PROVIDER_TEST,
     "the model does not come from the environment",
     [("""      model: config.model,""",
       """      model: 'claude-opus-5-5',""")]),

    ("E433", "extension/src/core/planning/llm-provider.ts", LLM_PROVIDER_TEST,
     "the base URL does not come from the environment",
     [("""      ...(config.baseUrl === undefined ? {} : { baseUrl: config.baseUrl }),""",
       """      ...(config.baseUrl === undefined ? {} : { baseUrl: 'http://127.0.0.1:1' }),""")]),

    ("E434", "extension/src/core/planning/llm-provider.ts", LLM_PROVIDER_TEST,
     "the refusal's code is renamed",
     [("""      code: 'NO_PROVIDER',""",
       """      code: 'NO_MODEL',""")]),

    ("E435", "extension/src/core/planning/llm-provider.ts", LLM_PROVIDER_TEST,
     "the key is put on the shape the chooser hands back",
     [("""  return {
    ok: true,
    provider: anthropicProvider({""",
       """  return {
    ok: true,
    apiKey: config.apiKey,
    provider: anthropicProvider({""")]),

    ("E436", "extension/src/core/planning/llm-provider.ts", LLM_PROVIDER_TEST,
     "the provider's switch is read by a second reader, and that reader cannot switch it off",
     # **The anchor names the function it breaks.** The line it used to name
     # appears twice now — the same reader is called in two places — and a
     # mutation that matches twice cannot be applied at all. The switch is
     # read in `chooseModel`, so the anchor says so.
     [(""": ModelChoice {
  const config = readLlmConfig(env)""",
       """: ModelChoice {
  const config = readLlmConfig({ ...env, BOT_BOSS_LLM_PROVIDER: 'anthropic' })""")]),

    ("E437", "extension/src/core/planning/llm-provider.ts", LLM_PROVIDER_TEST,
     "the refusal's reason is written here instead of looked up",
     [("""      reason: redactSecrets(config.reason, [llmKeyFrom(env)]),""",
       """      reason: redactSecrets('there is no model in this environment', [llmKeyFrom(env)]),""")]),

    # --- the AI Planner Adapter: the factory (E3-T1) -------------------------
    ("E438", "extension/src/core/planning/planner-factory.ts", FACTORY_TEST,
     "a configured model is answered with the scripted plan",
     [("""  if (!model.ok) {""",
       """  if (model.ok || !model.ok) {""")]),

    ("E439", "extension/src/core/planning/planner-factory.ts", FACTORY_TEST,
     "the model's presence is not checked",
     [("""  if (!model.ok) {""",
       """  if (model.ok) {""")]),

    ("E440", "extension/src/core/planning/planner-factory.ts", FACTORY_TEST,
     "the refusal's reason is replaced by a word",
     [("""      reason:
        'the change could not be read, so a plan would be a guess — there is no way to read it',""",
       """      reason: 'the model path is unavailable',""")]),

    ("E441", "extension/src/core/planning/planner-factory.ts", FACTORY_TEST,
     "the refusal does not say which provider was configured",
     [("""    reason: `a model is configured (${model.provider.name}), and it wrote this plan`,""",
       """    reason: 'a model is configured, and it wrote this plan',""")]),

    ("E442", "extension/src/core/planning/planner-factory.ts", FACTORY_TEST,
     "the scripted planner's reason is not the reader's own words",
     [("""      reason: model.reason,""",
       """      reason: 'the scripted planner was chosen',""")]),

    # --- the AI Planner Adapter: the journey (E3-T1) -------------------------
    # **Re-aimed in E6** — the preparation is the **journey's** now ✅ ✅, and
    # the refusal is the journey's refusal ✅ ✅.
    ("E443", "extension/src/core/headless.ts", FACTORY_TEST,
     "the refusal leaves with the wrong exit code",
     [("""    return { exitCode: HEADLESS_EXIT.refused, lines }
  }

  const plan = preparation.plan""",
       """    return { exitCode: HEADLESS_EXIT.analysisFailed, lines }
  }

  const plan = preparation.plan""")]),

    # **Re-aimed in E6** — the refusal is written through **one helper** ✅ ✅,
    # so the headless and the panel say the same thing ✅ ✅.
    ("E444", "extension/src/core/headless.ts", FACTORY_TEST,
     "the refusal is not written into the log",
     [("""    await logRefusal(input.log, preparation.reason)
""",
       "")]),

    # **Re-aimed in E6** — the reason travels through the helper ✅ ✅.
    ("E445", "extension/src/core/headless.ts", FACTORY_TEST,
     "the refusal's reason is dropped on the way to the log",
     [("""    label: 'the plan',
    reason,
  })""",
       """    label: 'the plan',
    reason: 'refused',
  })""")]),

    # --- the AI Planner Adapter: the run (E3-T1) -----------------------------
    ("E446", "extension/src/core/run/verification-run.ts", FACTORY_TEST,
     "a plan that was never chosen is replaced by an empty one",
     [("""  const plan = input.plan""",
       """  let plan = input.plan"""),
      ("""  if (!plan) {
    throw new NoPlanError(
      'no plan was given, and this module does not build one: the caller chooses the planner (E3-T1)',
    )
  }""",
       """  if (!plan) {
    plan = { plannerMode: 'scripted', steps: [], refused: [], summary: '' }
  }""")]),

    ("E447", "extension/src/core/run/verification-run.ts", FACTORY_TEST,
     "the refusal's reason is dropped",
     [("""      'no plan was given, and this module does not build one: the caller chooses the planner (E3-T1)',""",
       """      'no plan',""")]),

    # --- the AI Planner Adapter: the webview (E3-T1) -------------------------
    ("E448", "eslint.config.mjs", LINT_TEST,
     "the webview may reach the LLM adapter",
     [("""const EXTENSION_NO_LLM_IN_UI = {
  group: ['@/llm', '@/llm/*'],""",
       """const EXTENSION_NO_LLM_IN_UI = {
  group: ['@/llm-is-banned'],""")]),

    # --- the prompt and the answer schema: the mapping (E3-T2) ----------------
    ("E449", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "a risk below the command's own floor is accepted",
     [("""  } else if (!riskAtLeast(candidate.risk, floor)) {""",
       """  } else if (false) {""")]),

    ("E450", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "a destructive step is accepted",
     [("""  } else if (candidate.risk === 'destructive') {""",
       """  } else if (false) {""")]),

    ("E451", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "a missing risk is repaired downwards, to 'read'",
     [("""    risk = floor
    repaired.push(""",
       """    risk = 'read'
    repaired.push(""")]),

    ("E452", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "a command step may carry a field its kind does not have",
     [("""  const stray = Object.keys(candidate).filter(
    (key) => key !== 'kind' && !COMMAND_FIELDS.includes(key),
  )""",
       """  const stray = Object.keys(candidate).filter(
    (key) => key !== 'kind' && true,
  )""")]),

    ("E453", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "an artefact step may carry a field its kind does not have",
     [("""  const stray = Object.keys(candidate).filter(
    (key) => key !== 'kind' && !ARTEFACT_FIELDS.includes(key),
  )""",
       """  const stray = Object.keys(candidate).filter(
    (key) => key !== 'kind' && true,
  )""")]),

    ("E454", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "a command the project never declared is looked up among the ones it did",
     [("""  const matches = judged.allowed.filter((entry) => entry.declared.id === id)""",
       """  const matches = judged.allowed""")]),

    ("E455", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "the same command may be run twice",
     [("""  if (named.has(id)) {""",
       """  if (false) {""")]),

    ("E456", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "a step with no reason is accepted",
     [("""    risk = candidate.risk
  }

  const why = candidate.why.trim()
  if (why === '') {""",
       """    risk = candidate.risk
  }

  const why = candidate.why.trim()
  if (false) {""")]),

    ("E457", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "an answer with no steps is accepted",
     [("""  if (wire.data.steps.length === 0) {""",
       """  if (false) {""")]),

    ("E458", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "a step may carry a field the answer's shape does not have",
     [("""    /** Why the step is there. */
    why: z.string(),
  })
  .strict()""",
       """    /** Why the step is there. */
    why: z.string(),
  })""")]),

    ("E459", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "the answer may carry a field of its own",
     [("""    /** The steps, in the order they will be run. */
    steps: z.array(ModelStepWireSchema),
  })
  .strict()""",
       """    /** The steps, in the order they will be run. */
    steps: z.array(ModelStepWireSchema),
  })""")]),

    ("E460", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "an artefact step may follow a command no earlier step runs",
     [("""  if (stepId === undefined) {""",
       """  if (stepId === undefined && false) {""")]),

    ("E461", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "a command that asked for no artefact is read as if it had",
     [("""  const artefact = artefactAskedForBy(context.project, entry.verdict.command.argv)""",
       """  const artefact = artefactAskedForBy(context.project, [
    ...entry.verdict.command.argv,
    '--coverage',
  ])""")]),

    ("E462", "extension/src/core/planning/model-plan-schema.ts", MODEL_PLAN_TEST,
     "an artefact step is attached to the wrong step",
     [("""      stepIdByCommandId.set(built.commandId, `step-${steps.length}`)""",
       """      stepIdByCommandId.set(built.commandId, `step-${steps.length + 1}`)""")]),

    # --- the prompt and the answer schema: the prompt (E3-T2) -----------------
    ("E463", "extension/src/core/planning/model-prompt.ts", MODEL_PLAN_TEST,
     "the complaint is not carried into the retry",
     [("""    lines.push(context.complaint)""",
       """    lines.push('the answer was refused')""")]),

    ("E464", "extension/src/core/planning/model-prompt.ts", MODEL_PLAN_TEST,
     "a cut that is not announced is made",
     [("""    cut(facts.join('\\n'), MAX_PROMPT_CHARS),""",
       """    facts.join('\\n'),""")]),

    ("E465", "extension/src/core/planning/model-prompt.ts", MODEL_PLAN_TEST,
     "a radius that was not computed is read as a radius that reaches nothing",
     [("""    if (!changed.computed) {""",
       """    if (false) {""")]),

    ("E466", "extension/src/core/planning/model-prompt.ts", MODEL_PLAN_TEST,
     "a file with no declaration among its changed lines says nothing",
     [("""    const symbols =
      file.symbols.length === 0 ? '(none seen among the changed lines)' : file.symbols.join(', ')""",
       """    const symbols = file.symbols.join(', ')""")]),

    ("E467", "extension/src/core/planning/model-prompt.ts", MODEL_PLAN_TEST,
     "the scripted plan's own words are handed to the model",
     [("""      `- ${entry.declared.id} — "${entry.verdict.command.argv.join(' ')}" — risk: ${entry.verdict.risk} — kind: ${entry.verdict.kind} — declared in ${entry.declared.source}`,""",
       """      `- ${entry.declared.id} — "${entry.verdict.command.argv.join(' ')}" — risk: ${entry.verdict.risk} — kind: ${entry.verdict.kind} — the project declared it in ${entry.declared.source}`,""")]),

    # --- the prompt and the answer schema: the planner (E3-T2) ----------------
    ("E468", "extension/src/core/planning/model-planner.ts", MODEL_PLAN_TEST,
     "an answer that is not a plan is not asked for again",
     [("""        if (attempt < retries) {
          complaint = mapping.reason
          continue
        }""",
       """        if (false) {
          complaint = mapping.reason
          continue
        }""")]),

    ("E469", "extension/src/core/planning/model-planner.ts", MODEL_PLAN_TEST,
     "the complaint does not say what was wrong",
     [("""          complaint = mapping.reason
          continue""",
       """          complaint = 'the answer was refused'
          continue""")]),

    ("E470", "extension/src/core/planning/model-planner.ts", MODEL_PLAN_TEST,
     "a model that could not be asked is asked again",
     [("""          if (answer.code === 'MALFORMED' && attempt < retries) {""",
       """          if (attempt < retries) {""")]),

    ("E471", "extension/src/core/planning/model-planner.ts", MODEL_PLAN_TEST,
     "an unreadable change is not named",
     [("""          code: 'CHANGE_UNREADABLE',""",
       """          code: 'NO_MODEL',""")]),

    ("E472", "extension/src/core/planning/model-planner.ts", MODEL_PLAN_TEST,
     "a project with nothing to choose from is asked anyway",
     [("""      if (judged.allowed.length === 0) {""",
       """      if (false) {""")]),

    # --- the prompt and the answer schema: the judgement (E3-T2) --------------
    ("E473", "extension/src/core/planning/judged-commands.ts", MODEL_PLAN_TEST,
     "a command the policy refused is dropped instead of refused",
     [("""    if (!verdict.ok) {
      refused.push({ label, code: verdict.code, reason: verdict.reason })
      continue
    }""",
       """    if (!verdict.ok) {
      continue
    }""")]),

    ("E474", "extension/src/core/planning/judged-commands.ts", MODEL_PLAN_TEST,
     "the declaration does not travel with the verdict",
     [("""    allowed.push({ verdict, declared })""",
       """    allowed.push({ verdict, declared: { ...declared, id: 'somebody-elses-command' } })""")]),

    # --- the prompt and the answer schema: the journey (E3-T2) ---------------
    # **Re-aimed in E6** — the repairs are the journey's ✅ ✅.
    ("E475", "extension/src/core/headless.ts", FACTORY_TEST,
     "a repair is not shown to the person",
     [("""  for (const repair of preparation.repaired) {
    lines.push(`  repaired: ${repair}`)
  }""",
       "")]),

    # **Re-aimed in E6** — the planner's mode is on the **plan** ✅ ✅ (the
    # journey carries the plan ✅ ✅), and the reason is the journey's ✅ ✅.
    ("E476", "extension/src/core/headless.ts", FACTORY_TEST,
     "which planner made the plan is not said",
     [("""  lines.push(
    plan.plannerMode === 'scripted'
      ? `the model path is off — ${preparation.reason}`
      : `the model path is on — ${preparation.reason}`,
  )""",
       """  lines.push(`the model path is off — ${preparation.reason}`)""")]),

    # --- the prompt and the answer schema: the scripted plan (E3-T2) ----------
    ("E477", "extension/src/core/planning/scripted-planner.ts", PLANNER_TEST,
     "a check no longer comes before a test",
     [("""  const ordered = [...checks, ...rest]""",
       """  const ordered = [...rest, ...checks]""")]),

    ("E478", "extension/src/core/planning/scripted-planner.ts", PLANNER_TEST,
     "the scripted plan claims a model wrote it",
     [("""  return {
    plannerMode: 'scripted',""",
       """  return {
    plannerMode: 'llm',""")]),

    # --- the prompt's own secret scan (D-090) ---------------------------------
    ("E479", "extension/src/core/planning/prompt-secret-scan.ts", SCAN_TEST,
     "the scan finds nothing",
     [("""    const occurrences = countOccurrences(prompt, needle)""",
       """    const occurrences = 0""")]),

    ("E480", "extension/src/core/planning/prompt-secret-scan.ts", SCAN_TEST,
     "a secret that is too short is watched for anyway",
     [("""    if (needle.length < MIN_SECRET_LENGTH) {""",
       """    if (needle.length < 0) {""")]),

    ("E481", "extension/src/core/planning/prompt-secret-scan.ts", SCAN_TEST,
     "the finding carries the value instead of the label",
     [("""    findings.push({
      secret: secret.label,""",
       """    findings.push({
      secret: secret.value,""")]),

    ("E482", "extension/src/core/planning/model-planner.ts", MODEL_PLAN_TEST,
     "a credential in the prompt is ignored",
     [("""        if (scan.findings.length > 0) {""",
       """        if (false) {""")]),

    ("E483", "extension/src/core/planning/model-planner.ts", MODEL_PLAN_TEST,
     "a prompt that could not be checked is sent anyway",
     [("""        if (scan.watched === 0) {""",
       """        if (false) {""")]),

    ("E484", "extension/src/core/planning/model-planner.ts", MODEL_PLAN_TEST,
     "the refusal says nothing about what was not sent",
     [("""            reason: `the prompt would have carried a credential, so nothing was sent — ${describeFindings(scan.findings)}`,""",
       """            reason: 'the prompt was refused',""")]),

    ("E485", "extension/src/core/planning/model-planner.ts", MODEL_PLAN_TEST,
     "the system prompt is scanned instead of the one that is sent",
     [("""        const scan = scanPrompt(prompt.user, options.secrets)""",
       """        const scan = scanPrompt(prompt.system, options.secrets)""")]),

    ("E486", "extension/src/core/planning/planner-factory.ts", FACTORY_TEST,
     "the project's own secrets are not watched for",
     [("""  const planner = modelPlanner({
    provider: model.provider,
    project: input.project,
    workspaceRoot: input.workspaceRoot,
    readChange,
    secrets: [...watched, ...envSecrets.secrets],
  })""",
       """  const planner = modelPlanner({
    provider: model.provider,
    project: input.project,
    workspaceRoot: input.workspaceRoot,
    readChange,
    secrets: [...watched],
  })""")]),

    ("E487", "extension/src/core/planning/planner-factory.ts", FACTORY_TEST,
     "the extension's own key is not watched for",
     [("""  const watched = watchedSecretsFromEnvironment(input.env ?? process.env)""",
       """  const watched = []""")]),

    ("E488", "extension/src/core/project/env-secrets.ts", SCAN_TEST,
     "a secret file that cannot be read is treated as one that is not there",
     [("""    if (!result.ok) {
      return { ok: false, reason: `${name} could not be read — ${result.reason}` }
    }""",
       """    if (!result.ok) {
      continue
    }""")]),

    ("E489", "extension/src/core/project/env-secrets.ts", SCAN_TEST,
     "the closed list of secret files is widened",
     [("""export const ENV_FILES = ['.env', '.env.local'] as const""",
       """export const ENV_FILES = ['.env', '.env.local', '.env.production'] as const""")]),

    ("E490", "extension/src/core/project/env-secrets.ts", SCAN_TEST,
     "a quoted value does not end at its closing quote",
     [("""    if (end !== -1) return trimmed.slice(1, end)""",
       """    if (end !== -1) return trimmed.slice(1)""")]),

    ("E491", "extension/src/core/project/env-secrets.ts", SCAN_TEST,
     "the finding's label is the value",
     [("""    secrets.push({ label: `the value of ${key} in ${file}`, value })""",
       """    secrets.push({ label: value, value })""")]),

    ("E492", "extension/src/core/project/file-reader.ts", SCAN_TEST,
     "a path outside the workspace is read",
     [("""    if (!isInside(base, file)) {
      return { ok: false, reason: 'the path is outside the workspace' }
    }""",
       """    if (false) {
      return { ok: false, reason: 'the path is outside the workspace' }
    }""")]),

    ("E493", "extension/src/core/project/file-reader.ts", SCAN_TEST,
     "a file that is not there is treated as one that cannot be read",
     [("""      if (code === 'ENOENT') return null""",
       """      if (false) return null""")]),

    ("E494", "extension/src/core/project/file-reader.ts", SCAN_TEST,
     "a file that cannot be read is treated as one that is not there",
     [("""      if (code === 'ENOENT') return null""",
       """      return null""")]),

    ("E495", "extension/src/core/headless.ts", FACTORY_TEST,
     "the reader of the project's secret files is not handed to the factory",
     [("""    ...(input.readSecretFile === undefined
      ? {}
      : { readSecretFile: input.readSecretFile }),""",
       """    ...(input.readSecretFile === undefined
      ? {}
      : { readSecretFile: undefined }),""")]),

    ("E496", "extension/src/core/planning/llm-provider.ts", SCAN_TEST,
     "the base URL is not watched for",
     [("""    secrets.push({
      label: "the model provider's base URL",
      value: config.baseUrl,
    })""",
       """    secrets.push({
      label: "the model provider's base URL",
      value: 'not-the-base-url',
    })""")]),

    ("E497", "extension/src/core/planning/llm-provider.ts", SCAN_TEST,
     "the token inside the base URL is not watched for",
     [("""      secrets.push({
        label: "a token in the model provider's base URL",
        value: part,
      })""",
       """      secrets.push({
        label: "a token in the model provider's base URL",
        value: 'not-the-token',
      })""")]),

    # --- the risk hypotheses (E3-T3) -----------------------------------------
    #
    # **The answer's shape** — a hypothesis is a guess about what could break,
    # it is never a finding, and it may only point into the diff.
    ("E501", "extension/src/core/planning/model-hypothesis-schema.ts", HYPOTHESIS_TEST,
     "a hypothesis with a field the shape does not have is accepted",
     [("""    /** The step that would show it, when the plan has one. */
    addresses: z.string().optional(),
  })
  .strict()""",
       """    /** The step that would show it, when the plan has one. */
    addresses: z.string().optional(),
  })
  .passthrough()""")]),

    ("E502", "extension/src/core/planning/model-hypothesis-schema.ts", HYPOTHESIS_TEST,
     "an empty list of hypotheses is accepted",
     [("""  if (wire.data.hypotheses.length === 0) {""",
       """  if (wire.data.hypotheses.length === -1) {""")]),

    ("E503", "extension/src/core/planning/model-hypothesis-schema.ts", HYPOTHESIS_TEST,
     "a hypothesis with no reason is accepted",
     [("""    const reason = candidate.reason.trim()
    if (reason === '') {""",
       """    const reason = candidate.reason.trim()
    if (reason === 'never') {""")]),

    ("E504", "extension/src/core/planning/model-hypothesis-schema.ts", HYPOTHESIS_TEST,
     "a hypothesis that points at a file that did not change is accepted",
     [("""    if (!changedPaths.has(path)) {""",
       """    if (!changedPaths.has(path) && path === '') {""")]),

    ("E505", "extension/src/core/planning/model-hypothesis-schema.ts", HYPOTHESIS_TEST,
     "a hypothesis that points at a declaration that did not change is accepted",
     [("""      if (!symbols.includes(symbol)) {""",
       """      if (!symbols.includes(symbol) && symbol === 'never') {""")]),

    ("E506", "extension/src/core/planning/model-hypothesis-schema.ts", HYPOTHESIS_TEST,
     "an unknown with nothing in it is accepted",
     [("""      if (text === '') {""",
       """      if (text === 'never') {""")]),

    ("E507", "extension/src/core/planning/model-hypothesis-schema.ts", HYPOTHESIS_TEST,
     "a hypothesis that hides what the radius could not say is accepted",
     [("""    if (!radiusWasMeasured(context.impact, path) && unknowns.length === 0) {""",
       """    if (!radiusWasMeasured(context.impact, path) && unknowns.length === -1) {""")]),

    ("E508", "extension/src/core/planning/model-hypothesis-schema.ts", HYPOTHESIS_TEST,
     "a hypothesis that points at a step the plan does not have is accepted",
     [("""    if (addresses !== undefined && addresses !== '' && !stepIds.has(addresses)) {""",
       """    if (addresses !== undefined && addresses !== '' && !stepIds.has(addresses) && addresses === 'never') {""")]),

    ("E509", "extension/src/core/planning/model-hypothesis-schema.ts", HYPOTHESIS_TEST,
     "two hypotheses about the same place are accepted",
     [("""    if (seenEvidence.has(reference)) {""",
       """    if (seenEvidence.has(reference) && reference === 'never') {""")]),

    ("E510", "extension/src/core/planning/model-hypothesis-schema.ts", HYPOTHESIS_TEST,
     "the rank is not the model's own order",
     [("""      rank: hypotheses.length + 1,""",
       """      rank: 1,""")]),

    # --- the prompt ----------------------------------------------------------
    ("E511", "extension/src/core/planning/model-hypothesis-prompt.ts", HYPOTHESIS_TEST,
     "the files a hypothesis may point at are not shown",
     [("""  const lines: string[] = [
    cut(facts.join('\\n'), MAX_HYPOTHESIS_PROMPT_CHARS),
    '',
    'THE FILES A HYPOTHESIS MAY POINT AT',
  ]""",
       """  const lines: string[] = [
    cut(facts.join('\\n'), MAX_HYPOTHESIS_PROMPT_CHARS),
    '',
  ]""")]),

    ("E512", "extension/src/core/planning/model-hypothesis-prompt.ts", HYPOTHESIS_TEST,
     "the plan's steps are not shown, so a hypothesis may name no step",
     [("""    ...planLines(context.plan),""",
       """    'THE PLAN THAT WILL RUN (a hypothesis may point at one of these steps)',""")]),

    ("E513", "extension/src/core/planning/model-hypothesis-prompt.ts", HYPOTHESIS_TEST,
     "a cut does not announce itself",
     [(r"""  return `${text.slice(0, limit)}\n\n[... cut here: what the model was given is longer than ${limit} characters ...]`""",
       r"""  return text.slice(0, limit)""")]),

    ("E514", "extension/src/core/planning/model-hypothesis-prompt.ts", HYPOTHESIS_TEST,
     "the complaint from a refused answer does not travel into the second ask",
     [("""  if (context.complaint !== undefined) {
    lines.push('')
    lines.push('YOUR PREVIOUS ANSWER WAS REFUSED')
    lines.push(context.complaint)
    lines.push('Answer again, fixing that.')
  }""",
       """  if (context.complaint !== undefined) {
    lines.push('')
  }""")]),

    # --- the ask -------------------------------------------------------------
    ("E515", "extension/src/core/planning/model-hypothesis-planner.ts", HYPOTHESIS_TEST,
     "the scan looks at the system prompt, and not at the text that is sent",
     [("""        const scan = scanPrompt(prompt.user, options.secrets)""",
       """        const scan = scanPrompt(prompt.system, options.secrets)""")]),

    ("E516", "extension/src/core/planning/model-hypothesis-planner.ts", HYPOTHESIS_TEST,
     "the prompt is not scanned at all",
     [("""        const scan = scanPrompt(prompt.user, options.secrets)""",
       """        const scan = { watched: 1, unwatched: [], findings: [] }""")]),

    ("E517", "extension/src/core/planning/model-hypothesis-planner.ts", HYPOTHESIS_TEST,
     "a prompt that could not be checked is sent anyway",
     [("""        if (scan.watched === 0) {""",
       """        if (scan.watched === -1) {""")]),

    ("E518", "extension/src/core/planning/model-hypothesis-planner.ts", HYPOTHESIS_TEST,
     "the complaint is not carried into the retry",
     [("""        if (attempt < retries) {
          complaint = mapping.reason
          continue
        }""",
       """        if (attempt < retries) {
          continue
        }""")]),

    ("E519", "extension/src/core/planning/model-hypothesis-planner.ts", HYPOTHESIS_TEST,
     "a rate limit is asked again",
     [("""          if (answer.code === 'MALFORMED' && attempt < retries) {""",
       """          if (attempt < retries) {""")]),

    ("E520", "extension/src/core/planning/model-hypothesis-planner.ts", HYPOTHESIS_TEST,
     "a change that could not be read is not named as such",
     [("""          code: 'CHANGE_UNREADABLE',
          reason: `the change could not be read, so a hypothesis would be a guess about a change nobody saw — ${message(error)}`,""",
       """          code: 'NO_MODEL',
          reason: `the change could not be read, so a hypothesis would be a guess about a change nobody saw — ${message(error)}`,""")]),

    # --- the two asks --------------------------------------------------------
    ("E521", "extension/src/core/planning/planner-factory.ts", HYPOTHESIS_TEST,
     "the change is read twice, once for each ask",
     [("""  const readChange = readChangeOnce(input.readChange)""",
       """  const readChange = input.readChange""")]),

    ("E522", "extension/src/core/planning/planner-factory.ts", HYPOTHESIS_TEST,
     "the model is never asked about the risk",
     [("""  const hypotheses: HypothesesChoice = hypothesisOutcome.ok
    ? { ok: true, mode: 'llm', hypotheses: hypothesisOutcome.hypotheses }
    : { ok: false, code: hypothesisOutcome.code, reason: hypothesisOutcome.reason }""",
       """  const hypotheses: HypothesesChoice = {
    ok: false,
    code: 'NO_MODEL',
    reason: 'never asked',
  }""")]),

    ("E523", "extension/src/core/planning/planner-factory.ts", HYPOTHESIS_TEST,
     "the scripted path does not say why there is nobody to ask",
     [("""        reason: `${model.reason} — and the risk hypotheses are the model's own words, so there is nobody to ask`,""",
       """        reason: 'there is nobody to ask',""")]),

    # --- the rows ------------------------------------------------------------
    ("E524", "extension/src/store/records.ts", HYPOTHESIS_TEST,
     "the hypotheses are not written",
     [("""    for (const hypothesis of input.hypotheses ?? []) {""",
       """    for (const hypothesis of [] as readonly StoredHypothesis[]) {""")]),

    ("E525", "extension/src/store/records.ts", HYPOTHESIS_TEST,
     "the unknowns are not stored",
     [("""          JSON.stringify(hypothesis.unknowns),""",
       """          JSON.stringify([]),""")]),

    ("E526", "extension/src/store/records.ts", HYPOTHESIS_TEST,
     "the reason for having no hypotheses is not written on the run row",
     [("""      run.hypothesesReason ?? null,""",
       """      null,""")]),

    ("E527", "extension/src/core/run/hypothesis-rows.ts", HYPOTHESIS_TEST,
     "the row drops the unknowns",
     [("""    unknowns: hypothesis.unknowns,""",
       """    unknowns: [],""")]),

    # --- the report and the export -------------------------------------------
    ("E528", "extension/src/core/reports/build-report.ts", HYPOTHESIS_TEST,
     "the basis does not say that an unmeasured reason is a guess",
     [("""  unmeasured:
    'the blast radius was not measured for this file, so this reason is a guess and not a measurement',""",
       """  unmeasured:
    'the blast radius was not measured for this file',""")]),

    ("E529", "extension/src/core/reports/build-report.ts", HYPOTHESIS_TEST,
     "the report drops the hypotheses",
     [("""    hypotheses: hypotheses.map(describeStoredHypothesis),""",
       """    hypotheses: [],""")]),

    ("E530", "extension/src/core/reports/build-report.ts", HYPOTHESIS_TEST,
     "the report drops the reason for having no hypotheses",
     [("""    ...(run.hypothesesReason === undefined ? {} : { hypothesesReason: run.hypothesesReason }),""",
       """    ...(run.hypothesesReason === undefined ? {} : {}),""")]),

    ("E531", "extension/src/core/reports/export.ts", HYPOTHESIS_TEST,
     "the hypotheses are not printed in the markdown",
     [("""  if (report.hypotheses.length === 0) {""",
       """  if (report.hypotheses.length >= 0) {""")]),

    ("E532", "extension/src/core/reports/export.ts", HYPOTHESIS_TEST,
     "the export says \"no risk was found\" when nobody was asked",
     [("""    lines.push(
      report.hypothesesReason === undefined
        ? HYPOTHESES_NOT_ASKED
        : `there are none — ${report.hypothesesReason}`,
    )""",
       """    lines.push('no risk was found')""")]),

    ("E533", "extension/src/core/reports/export.ts", HYPOTHESIS_TEST,
     "the json drops the hypotheses",
     [("""    hypotheses: report.hypotheses.map((hypothesis) => ({""",
       """    hypotheses: report.hypotheses.slice(0, 0).map((hypothesis) => ({""")]),

    ("E534", "extension/src/core/planning/planner-factory.ts", HYPOTHESIS_TEST,
     "the hypotheses' ask is checked against nothing",
     [("""  const hypothesisOutcome = await modelHypothesisPlanner({
    provider: model.provider,
    project: input.project,
    readChange,
    plan: outcome.plan,
    secrets: [...watched, ...envSecrets.secrets],
  }).hypotheses()""",
       """  const hypothesisOutcome = await modelHypothesisPlanner({
    provider: model.provider,
    project: input.project,
    readChange,
    plan: outcome.plan,
    secrets: [],
  }).hypotheses()""")]),

    # --- the plan validator (E3-T4) ------------------------------------------
    # **The shape of the plan** ------------------------------------------------
    ("E535", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a plan that is not an object is accepted",
     [("""): PlanValidation {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {""",
       """): PlanValidation {
  if (false) {""")]),

    ("E536", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a plan may carry a field of its own",
     [("""  const extra = Object.keys(raw).filter((key) => !PLAN_FIELDS.includes(key))""",
       """  const extra: string[] = []""")]),

    ("E537", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the plan does not have to say which planner made it",
     [("""  const plannerMode = raw.plannerMode
  if (plannerMode !== 'scripted' && plannerMode !== 'llm') {""",
       """  const plannerMode = raw.plannerMode === 'llm' ? 'llm' : 'scripted'
  if (false) {""")]),

    ("E538", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the plan does not have to say what it is",
     [("""  const summary = raw.summary
  if (typeof summary !== 'string' || summary.trim() === '') {""",
       """  const summary = typeof raw.summary === 'string' ? raw.summary : 'a plan'
  if (false) {""")]),

    ("E539", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the plan does not have to say which commands the policy refused",
     [("""  if (!Array.isArray(input)) {
    return {
      ok: false,
      reason: 'the plan does not say which commands the policy refused',
    }
  }""",
       """  if (!Array.isArray(input)) {
    return { ok: true, refused: [] }
  }""")]),

    ("E540", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a refusal may carry a field of its own",
     [("""    const extra = Object.keys(raw).filter(
      (key) => key !== 'label' && key !== 'code' && key !== 'reason',
    )""",
       """    const extra: string[] = []""")]),

    ("E541", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a refusal does not have to say its label, its code and its reason",
     [("""      if (typeof value !== 'string' || value.trim() === '') {""",
       """      if (typeof value === 'string' && value.trim() === '') {""")]),

    # **The shape of the step** -----------------------------------------------
    ("E542", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a step that is not a step is accepted",
     [("""): { ok: true; step: PlannedStep } | { ok: false; reason: string } {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {""",
       """): { ok: true; step: PlannedStep } | { ok: false; reason: string } {
  if (false) {""")]),

    ("E543", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a step does not have to say what kind of step it is",
     [("""  const kind = raw.kind
  if (!isStepKind(kind)) {""",
       """  const kind = raw.kind
  if (false) {""")]),

    ("E544", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a step may carry a field its kind does not have",
     [("""  const extra = Object.keys(raw).filter((key) => !allowed.includes(key))""",
       """  const extra: string[] = []""")]),

    ("E545", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a step does not have to have an id",
     [("""  const id = raw.id
  if (typeof id !== 'string' || id.trim() === '') {""",
       """  const id = typeof raw.id === 'string' ? raw.id : 'step-with-no-id'
  if (false) {""")]),

    ("E546", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "two steps may share one id",
     [("""  if (ids.has(id)) {""",
       """  if (false) {""")]),

    ("E547", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a step does not have to have a reason",
     [("""  const reason = raw.reason
  if (typeof reason !== 'string' || reason.trim() === '') {""",
       """  const reason = typeof raw.reason === 'string' ? raw.reason : ''
  if (false) {""")]),

    ("E548", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a step does not have to have a label",
     [("""  const label = raw.label
  if (typeof label !== 'string' || label.trim() === '') {""",
       """  const label = typeof raw.label === 'string' ? raw.label : ''
  if (false) {""")]),

    # **What the command may claim** ------------------------------------------
    ("E549", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "any risk is a risk class",
     [("""function isRiskClass(input: unknown): input is RiskClass {
  return input === 'read' || input === 'write' || input === 'destructive'
}""",
       """function isRiskClass(input: unknown): input is RiskClass {
  return true
}""")]),

    ("E550", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a risk below the floor is accepted",
     [("""  } else if (!riskAtLeast(raw.risk, floor)) {""",
       """  } else if (!riskAtLeast(raw.risk, raw.risk)) {""")]),

    ("E551", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a destructive step is accepted",
     [("""  if (risk === 'destructive') {""",
       """  if (false) {""")]),

    ("E552", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the step's own expectation is not read",
     [("""  // --- the expectation ---------------------------------------------------
  const expects = ExpectationSchema.safeParse(raw.expects)""",
       """  // --- the expectation ---------------------------------------------------
  const expects = ExpectationSchema.safeParse({ kind: 'exit_code', success: 0 })""")]),

    ("E553", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the expectation does not have to be the declaration's",
     [("""  if (expects.data.kind !== own.kind || expects.data.success !== own.success) {""",
       """  if (false) {""")]),

    ("E554", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a step does not have to say how strong a failure of it is",
     [("""  // --- the strength ------------------------------------------------------
  const strength = raw.strength
  if (strength === undefined) {""",
       """  // --- the strength ------------------------------------------------------
  const strength = raw.strength
  if (false) {""")]),

    ("E555", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "a command step's strength does not have to be a rule",
     [("""  if (strength !== 'rule') {""",
       """  if (false) {""")]),

    ("E556", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the step's own binding is not read",
     [("""  // --- the binding -------------------------------------------------------
  const binding = BindingSchema.safeParse(raw.binding)""",
       """  // --- the binding -------------------------------------------------------
  const binding = BindingSchema.safeParse({ kind: 'argv' })""")]),

    ("E557", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the binding does not have to be the declaration's",
     [("""  if (declaredBinding === undefined || !sameBinding(binding.data, declaredBinding)) {""",
       """  if (false) {""")]),

    ("E558", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the label does not have to be the command",
     [("""  if (label !== verdict.command.argv.join(' ')) {""",
       """  if (false) {""")]),

    # **The policy's verdict** -------------------------------------------------
    ("E559", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the policy judges another command, not the one the plan carries",
     [("""  const verdict = judgeCommand({
    command: command.data,""",
       """  const verdict = judgeCommand({
    command: context.project.testCommands[0]?.command ?? command.data,""")]),

    ("E560", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the policy's refusal is not honoured",
     [("""  if (!verdict.ok) {
    return {
      ok: false,
      reason: `step ${index} carries a command the policy refuses: ${verdict.reason}`,
    }
  }""",
       """  if (!verdict.ok && false) {
    return {
      ok: false,
      reason: `step ${index} carries a command the policy refuses: ${verdict.reason}`,
    }
  }""")]),

    # **The one repair** --------------------------------------------------------
    ("E561", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the repair is filled in downwards",
     [("""    risk = floor""",
       """    risk = 'read'""")]),

    ("E562", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the repair is not said out loud",
     [("""    repaired.push(
      `step ${index} had no risk class, so it was given the least the command can carry ("${risk}")`,
    )""",
       """    repaired.push('')""")]),

    # --- an artefact step that could never be judged ----------------------------
    ("E563", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "an artefact step does not have to name the command to follow",
     [("""  const after = raw.after
  if (typeof after !== 'string' || after.trim() === '') {""",
       """  const after = typeof raw.after === 'string' ? raw.after : ''
  if (false) {""")]),

    ("E564", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the command it follows does not have to come earlier in the plan",
     [("""  const owner = built.find((step) => step.id === after)""",
       """  const owner =
    built.find((step) => step.id === after) ??
    built.find((step) => step.kind === 'command')""")]),

    ("E565", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the step it follows does not have to be a command step",
     [("""  if (owner.kind !== 'command') {""",
       """  if (owner.kind !== 'command' && false) {""")]),

    ("E566", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the command does not have to have asked for an artefact",
     [("""  const asked = artefactAskedForBy(context.project, owner.command.argv)""",
       """  const asked =
    artefactAskedForBy(context.project, owner.command.argv) ?? {
      kind: 'coverage' as const,
      relativePath: 'coverage',
    }""")]),

    ("E567", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the artefact does not have to be the one the command asked for",
     [("""  if (
    artefact.artefact.kind !== asked.kind ||
    artefact.artefact.relativePath !== asked.relativePath
  ) {""",
       """  if (false) {""")]),

    ("E568", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the artefact's own expectation is not read",
     [("""  const expects = ExpectationSchema.safeParse(raw.expects)
  if (!expects.success) {
    return {
      ok: false,
      reason: `step ${index} does not say what it expects of the artefact`,
    }
  }""",
       """  const expects = ExpectationSchema.safeParse({ kind: 'exit_code', success: 0 })
  if (!expects.success) {
    return {
      ok: false,
      reason: `step ${index} does not say what it expects of the artefact`,
    }
  }""")]),

    ("E569", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "an artefact step does not have to expect the command's own exit code",
     [("""  if (expects.data.kind !== 'exit_code' || expects.data.success !== 0) {""",
       """  if (false) {""")]),

    ("E570", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "an artefact step does not have to say how strong a failure of it is",
     [("""  const strength = raw.strength
  if (strength === undefined) {
    return {
      ok: false,
      reason: `step ${index} does not say how strong a failure of it is`,
    }
  }
  if (strength !== 'value') {""",
       """  const strength = raw.strength
  if (false) {
    return {
      ok: false,
      reason: `step ${index} does not say how strong a failure of it is`,
    }
  }
  if (strength !== 'value') {""")]),

    ("E571", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "an artefact step's strength does not have to be a value",
     [("""  if (strength !== 'value') {""",
       """  if (false) {""")]),

    ("E572", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "the artefact step's label does not have to be the artefact",
     [("""  if (label !== asked.relativePath) {""",
       """  if (false) {""")]),

    # **The artefact itself** ----------------------------------------------------
    ("E573", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "an artefact that is not an artefact is accepted",
     [("""  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, reason: 'the step does not carry an artefact, but ' + describe(input) }
  }""",
       """  if (false) {
    return { ok: false, reason: 'the step does not carry an artefact, but ' + describe(input) }
  }""")]),

    ("E574", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "an artefact may carry a field of its own",
     [("""  const extra = Object.keys(raw).filter((key) => key !== 'kind' && key !== 'relativePath')""",
       """  const extra: string[] = []""")]),

    ("E575", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "an artefact does not have to say what kind it is",
     [("""  const kind = raw.kind
  const relativePath = raw.relativePath
  if (typeof kind !== 'string' || kind.trim() === '') {""",
       """  const kind = typeof raw.kind === 'string' ? raw.kind : 'coverage'
  const relativePath = raw.relativePath
  if (false) {""")]),

    ("E576", "extension/src/core/planning/plan-validator.ts", VALIDATOR_TEST,
     "an artefact does not have to say where it is",
     [("""  const relativePath = raw.relativePath""",
       """  const relativePath = typeof raw.relativePath === 'string' ? raw.relativePath : 'coverage'""")]),

    # --- the door, and the runner -----------------------------------------------
    ("E577", "extension/src/core/planning/plan-for-approval.ts", VALIDATOR_TEST,
     "the door hands over a plan that is not a plan",
     [("""  if (!validation.ok) {
    return {
      ok: false,
      reason: `the plan is not a plan the runner can run: ${validation.reason}`,
    }
  }""",
       """  if (!validation.ok) {
    return {
      ok: true,
      plan: input.plan,
      repaired: [...input.repaired],
    }
  }""")]),

    ("E578", "extension/src/core/planning/plan-for-approval.ts", VALIDATOR_TEST,
     "the door hands over a plan that is not whole",
     [("""  if (validation.repaired.length > 0) {""",
       """  if (false) {""")]),

    ("E579", "extension/src/core/planning/plan-for-approval.ts", VALIDATOR_TEST,
     "the door hands over a plan whose label lies",
     [("""  if (validation.plan.plannerMode !== input.mode) {""",
       """  if (false) {""")]),

    ("E580", "extension/src/core/run/verification-run.ts", VALIDATOR_TEST,
     "the runner runs a plan that is not a plan",
     [("""  if (!validation.ok) {
    throw new NotWholePlanError(
      `the plan is not a plan the runner can run: ${validation.reason}`,
    )
  }""",
       """  if (!validation.ok && false) {
    throw new NotWholePlanError(
      `the plan is not a plan the runner can run: ${validation.reason}`,
    )
  }""")]),

    ("E581", "extension/src/core/run/verification-run.ts", VALIDATOR_TEST,
     "the runner runs a plan that is not whole",
     [("""  if (validation.repaired.length > 0) {""",
       """  if (false) {""")]),

    # --- the policy's own guard, which E1 never broke --------------------------
    ("E582", "extension/src/core/planning/command-policy.ts", POLICY_TEST,
     "a command the project did not declare is accepted",
     [("""  const declared = permitted.find(
    (entry) =>
      entry.command.argv.length === command.argv.length &&
      entry.command.argv.every((argument, index) => argument === command.argv[index]),
  )""",
       """  const declared = permitted.find(
    (entry) =>
      entry.command.argv.length === command.argv.length &&
      entry.command.argv.every((argument, index) => argument === command.argv[index]),
  ) ?? permitted[0]""")]),

    # --- the no-fallback rule (E3-T7) ----------------------------------------
    #
    # The rule is: **a model path that cannot produce a plan refuses**, and
    # it never quietly produces the scripted plan and calls itself `llm`.
    #
    # The factory's own guards were proved in E3-T1 (E438). **These are the
    # journey's** — the one door both the headless entry and the editor's
    # panel come through — and the **structure** that makes the rule
    # possible: only the factory may build a plan at all.
    #
    # - the journey's refusal (E601–E603) — it carries the factory's own
    #   code and reason, and it carries **no plan**;
    # - the ceiling (E604–E606) — the one a person states, the one that is
    #   not a risk class, and the default that must never claim it was
    #   stated;
    # - the runner's own door (E607) — the extension ships JavaScript, so
    #   the runner judges the ceiling again;
    # - the rule as a **lint rule** (E608) — a second place that builds a
    #   plan is a second place a fallback could hide.

    ("E601", "extension/src/core/run/journey.ts", NO_FALLBACK_TEST,
     "the journey answers a refusal with a plan it was never given",
     [("""  if (!choice.ok) {""",
       """  if (false) {""")]),

    ("E602", "extension/src/core/run/journey.ts", NO_FALLBACK_TEST,
     "the refusal's code is renamed on the way through the journey",
     [("""    return { ok: false, code: choice.code, reason: choice.reason }""",
       """    return { ok: false, code: 'NO_MODEL', reason: choice.reason }""")]),

    ("E603", "extension/src/core/run/journey.ts", NO_FALLBACK_TEST,
     "the refusal's reason is dropped on the way through the journey",
     [("""    return { ok: false, code: choice.code, reason: choice.reason }""",
       """    return { ok: false, code: choice.code, reason: '' }""")]),

    ("E604", "extension/src/core/run/journey.ts", NO_FALLBACK_TEST,
     "the ceiling the person states is ignored",
     [("""  return { ok: true, ceiling: stated, stated: true }""",
       """  return { ok: true, ceiling: strongestRiskIn(plan), stated: true }""")]),

    ("E605", "extension/src/core/run/journey.ts", NO_FALLBACK_TEST,
     "a ceiling that is not a risk class is accepted",
     [("""  if (!CEILINGS.includes(stated)) {""",
       """  if (false) {""")]),

    ("E606", "extension/src/core/run/journey.ts", NO_FALLBACK_TEST,
     "the default says the person stated it",
     [("""    return { ok: true, ceiling: strongestRiskIn(plan), stated: false }""",
       """    return { ok: true, ceiling: strongestRiskIn(plan), stated: true }""")]),

    ("E607", "extension/src/core/run/verification-run.ts", NO_FALLBACK_TEST,
     "the runner accepts a ceiling that is not a risk class",
     [("""  if (!chosen.ok) {
    throw new InvalidCeilingError(chosen.reason)
  }""",
       """  if (false) {
    throw new InvalidCeilingError(chosen.reason)
  }""")]),

    ("E608", "eslint.config.mjs", LINT_TEST,
     "a second place may build a plan",
     [("""            NO_SECOND_PLAN_MAKER,
""", "")]),

    # --- the fix prompt (E3-T5) ----------------------------------------------
    #
    # FR-08: for a failed check, a prompt the developer can hand to an AI
    # coding agent — the failing check, the evidence, the diff context, the
    # reason.
    #
    # - the reason (E611, E612) — a prompt with no reason is refused, and the
    #   reason is in the prompt;
    # - the evidence (E613) — carried by reference, never as text;
    # - the change (E614) — carried as its shape, and the prompt says when
    #   there was none;
    # - the report (E615, E616) — only a failed check gets a prompt, and a
    #   refusal is carried rather than hidden;
    # - the export (E617, E618) — the same prompt leaves the arena.

    ("E611", "extension/src/core/reports/fix-prompt.ts", FIX_PROMPT_TEST,
     "a prompt with no reason is accepted",
     [("""  if (reason === '') {""",
       """  if (false) {""")]),

    ("E612", "extension/src/core/reports/fix-prompt.ts", FIX_PROMPT_TEST,
     "the reason is dropped from the prompt",
     [("""  lines.push(reason)""",
       """  lines.push('the reason')""")]),

    ("E613", "extension/src/core/reports/fix-prompt.ts", FIX_PROMPT_TEST,
     "the evidence is not carried by reference",
     [(r"""        `- ${item.kind} — \`${item.reference}\` (${item.bytes} bytes, digest \`${item.digest}\`${cut})`,""",
       r"""        `- ${item.kind} — (${item.bytes} bytes)`,""")]),

    ("E614", "extension/src/core/reports/fix-prompt.ts", FIX_PROMPT_TEST,
     "the change's shape is dropped from the prompt",
     [("""  if (input.change === undefined || input.change.files.length === 0) {""",
       """  if (true) {""")]),

    ("E615", "extension/src/core/reports/build-report.ts", FIX_PROMPT_TEST,
     "a check that did not fail gets a prompt",
     [("""    if (step.status !== 'failed') continue""",
       """    if (false) continue""")]),

    ("E616", "extension/src/core/reports/build-report.ts", FIX_PROMPT_TEST,
     "the refusal is not carried by the report",
     [("""    refusals.push({ stepId: step.id, label: step.label, reason: built.reason })""",
       """    refusals.length = 0""")]),

    ("E617", "extension/src/core/reports/export.ts", FIX_PROMPT_TEST,
     "the export does not carry the fix prompt",
     [("""  if (report.fixPrompts.length === 0) {""",
       """  if (true) {""")]),

    ("E618", "extension/src/core/reports/export.ts", FIX_PROMPT_TEST,
     "the exported json drops the fix prompt",
     [("""    fixPrompts: report.fixPrompts.map((prompt) => ({
      stepId: prompt.stepId,
      label: prompt.label,
      text: prompt.text,
    })),""",
       """    fixPrompts: [],""")]),

    # --- the arena panel (E3-T6) ---------------------------------------------
    #
    # The panel shows the plan, the person states the risk ceiling and says
    # a name, and only then does anything run.
    #
    # - the plan is shown (E621, E627) — before anything runs, and with the
    #   ceiling the plan carries by default;
    # - the approval (E622, E623, E624) — it is the person's own name, it
    #   is under the ceiling they stated, and a ceiling that is not a risk
    #   class is refused;
    # - the surface (E625, E626) — the data is text and never markup, and a
    #   message the panel did not send is dropped;
    # - the report (E628) — the fix prompt reaches the panel;
    # - the boundary (E629) — the panel does not know the core.

    ("E621", "extension/src/commands/panel.ts", PANEL_TEST,
     "the plan is not shown before anything runs",
     [("""  input.panel.post({
    type: 'plan',""",
       """  input.panel.post({
    type: 'not-a-plan',""")]),

    ("E622", "extension/src/commands/panel.ts", PANEL_TEST,
     "the approval is made by somebody else",
     [("""    approve: approved.name,""",
       """    approve: 'somebody',""")]),

    ("E623", "extension/src/commands/panel.ts", PANEL_TEST,
     "the ceiling the person stated is ignored",
     [("""    covers: chosen.ceiling,""",
       """    covers: 'destructive',""")]),

    ("E624", "extension/src/commands/panel.ts", PANEL_TEST,
     "a ceiling that is not a risk class is accepted",
     [("""  if (!chosen.ok) {""",
       """  if (false) {""")]),

    ("E625", "extension/src/ui/panel-document.ts", PANEL_TEST,
     "the document builds markup out of the data",
     [("""    if (value !== undefined) node.appendChild(text(value));""",
       """    if (value !== undefined) node.innerHTML = String(value);""")]),

    ("E626", "extension/src/ui/panel.ts", PANEL_TEST,
     "a message the panel did not send is acted upon",
     # **Re-aimed** (2026-11-28): the panel's approval check was rewritten
     # when it became **strict** (E8-T4), so the anchor followed the code to
     # its new home.
     [("""    message.type !== 'approve' ||""",
       """    message.type === undefined ||""")]),

    ("E627", "extension/src/commands/panel.ts", PANEL_TEST,
     "the ceiling the plan carries by default is not shown",
     # **Re-aimed** (2026-11-28): the Explorer's own plan post (E8-T4) made
     # this anchor ambiguous -- it matched twice -- so the anchor now names
     # the **first** post, by the line only that post has.
     [("""      : { hypothesesReason: preparation.hypotheses.reason }),
    ceilings: ['read', 'write', 'destructive'],
    defaultCeiling: defaultCeiling.ok ? defaultCeiling.ceiling : 'read',""",
       """      : { hypothesesReason: preparation.hypotheses.reason }),
    ceilings: ['read', 'write', 'destructive'],
    defaultCeiling: 'read',""")]),

    ("E628", "extension/src/commands/panel.ts", PANEL_TEST,
     "the fix prompt does not reach the panel",
     [("""    fixPrompts: report.fixPrompts.map((prompt) => ({
      stepId: prompt.stepId,
      label: prompt.label,
      text: prompt.text,
    })),""",
       """    fixPrompts: [],""")]),

    ("E629", "eslint.config.mjs", LINT_TEST,
     "the panel may reach the core",
     [("""            EXTENSION_NO_CORE_IN_UI,
""", "")]),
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
    root = tempfile.mkdtemp(prefix="bot-boss-e3-mutation-proof-")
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
    and E3 core is untracked — so without this the worktree would not contain
    the thing being proved. Gitignored files (`node_modules`, `dist`) are left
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

    The extension's E2 and E3 code has not been committed, so a worktree of
    `HEAD` alone would not contain the thing being proved. `git apply` carries
    the tracked changes over — and once they are committed the diff is empty,
    and this step does nothing. The untracked files are copied.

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

    **A test that belongs to the arena runs under the arena's config.** The
    lint rules are the arena's — the extension's boundaries live in the
    arena's `eslint.config.mjs` — so a rule that guards the extension is
    still proved in the arena's own suite, with the arena's own runner.
    """
    if test_file.startswith("extension/"):
        relative = test_file[len("extension/"):]
        config = os.path.join(WORKTREE, "extension", "vitest.config.mts")
        cwd = os.path.join(WORKTREE, "extension")
    else:
        relative = test_file
        config = os.path.join(WORKTREE, "vitest.config.mts")
        cwd = WORKTREE
    command = [
        "node",
        os.path.join(WORKTREE, "node_modules", "vitest", "vitest.mjs"),
        "run",
        "--config",
        config,
        relative,
    ]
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
    # ONLY=E325 python3 tools/proofs/e3-mutation-proof.py <files>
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
