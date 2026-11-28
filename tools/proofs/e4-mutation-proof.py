#!/usr/bin/env python3
"""The rule-9 mutation proof for E4 — the workspace, the discovery, the
history and the comparison.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/e4-mutation-proof.py \\
        extension/src/commands/compare.ts \\
        extension/src/commands/panel.ts \\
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
        extension/src/core/headless.ts \\
        extension/src/core/hook.ts \\
        extension/src/core/impact/dependents.ts \\
        extension/src/core/planning/gate.ts \\
        extension/src/core/planning/judge-factory.ts \\
        extension/src/core/planning/model-judgement-prompt.ts \\
        extension/src/core/planning/model-judgement-schema.ts \\
        extension/src/core/planning/model-judgement.ts \\
        extension/src/core/project/context.ts \\
        extension/src/core/project/parallel.ts \\
        extension/src/core/project/test-files.ts \\
        extension/src/core/project/workspace.ts \\
        extension/src/core/reports/build-report.ts \\
        extension/src/core/reports/compare.ts \\
        extension/src/core/reports/excerpt.ts \\
        extension/src/core/reports/export.ts \\
        extension/src/core/reports/limitations.ts \\
        extension/src/core/reports/numbers.ts \\
        extension/src/core/reports/problems.ts \\
        extension/src/core/run/journey.ts \\
        extension/src/core/run/plan-runner.ts \\
        extension/src/core/run/verification-journey.ts \\
        extension/src/core/team/in-flight.ts \\
        extension/src/core/team/progress.ts \\
        extension/src/core/team/roles.ts \\
        extension/src/headless.ts \\
        extension/src/store/own-files.ts \\
        extension/src/store/records.ts \\
        extension/src/ui/panel-document.ts \\
        extension/test/e4-compare.test.ts \\
        extension/test/e4-context.test.ts \\
        extension/test/e4-dependents.test.ts \\
        extension/test/e4-history.test.ts \\
        extension/test/e4-panel.test.ts \\
        extension/test/e4-report.test.ts \\
        extension/test/e4-workspace.test.ts

The list is **every file the proof may write and every file it needs to
carry into the worktree** — and the second half matters as much as the first.

- The extension's **E4 code is untracked**, and a worktree of `HEAD` alone
  does not contain it, so every E4 file is on the list and is copied across.
- The files the E4 work **changed** — the report, the export, the runner,
  the store and the panel — are on the list for the same reason: a file left
  off it would be proved against the **old** version of the code the E4 work
  sits on.

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

**Why it carries the working tree, and how.**

The extension's E4 code has **not been committed**, so a worktree of `HEAD`
alone would not contain the thing being proved — and a proof of a state that
does not exist would prove nothing. Two things are carried over:

- **tracked files** are carried with `git apply`, from the diff of the main
  checkout. When the change is committed the diff is empty and this step
  does nothing.
- **untracked files** are copied, because `git diff` cannot carry a file the
  repository has never heard of.

`ONLY=E701` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.
`PROOF_KEEP=1` keeps the throwaway worktree and prints its path, so a person
can look at what a mutation broke; the worktree is removed otherwise.

The tasks it covers (docs/EXTENSION_PLAN.md §7 — **E4-T1**, **E4-T2**,
**E4-T3**, **E4-T4** and **E4-T5**):

> **Multi-root and monorepo** — a workspace with several packages; each
> package's own commands

> **Test discovery** — the project's existing tests, identified by **what
> they read**, never by counting

> **History** — per project, keyed by the workspace root (Q4)

> **Comparison** — two runs of the same project, side by side: what changed
> in the statuses, not just in the output

> A change with **no discoverable test** says so, rather than inventing one

**What is proved, in one line each.**

- The **workspace** (E701–E706): the checkout is a package of its own; a
  package that does not exist is not offered; a shape this build does not
  read is **said**; the **deepest** package holds the change; a package does
  not own a file whose name merely starts with its own; and the repository's
  own root is asked for.
- The **discovery** (E710–E715): a test is found by **what it reads**; a
  module that reads the change is not a test; the **bound is reported**; a
  framework this build does not know is **said**; the closed list of skipped
  directories is skipped; and the index stops at its bound.
- The **answer's words** (E720–E722): *"no test reads this change"* is said
  only when the extension may say it — never when the answer may be short,
  and never when this build cannot say which files are tests.
- The **history** (E730–E732): the read is **scoped** to the project; it is
  **newest first**; and a run is filed under the **checkout**, not under the
  package.
- The **comparison** (E740–E746): two different projects are refused; a run
  is not compared with itself; a step is matched by **what it is** — its
  command **and** the directory it ran in — and never by counting; the
  columns are ordered by the time the runs started; and the command refuses
  anything but two runs, and a run that is not in this project's history.
- The **report, the export and the panel** (E750–E761, E770): the discovery
  is carried and its absence is absence; a step says where it ran; the plan
  says which package it is for and carries the discovery; and the panel
  shows the comparison.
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
# be run against another checkout.
MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)

# The throwaway worktree, created by `main()` and removed when it is done.
WORKTREE = None

# The bytes of each allowed file, as they were when the proof started.
PRISTINE = {}

# The test file that guards each mutation.
WORKSPACE_TEST = "extension/test/e4-workspace.test.ts"
CONTEXT_TEST = "extension/test/e4-context.test.ts"
DEPENDENTS_TEST = "extension/test/e4-dependents.test.ts"
HISTORY_TEST = "extension/test/e4-history.test.ts"
COMPARE_TEST = "extension/test/e4-compare.test.ts"
REPORT_TEST = "extension/test/e4-report.test.ts"
PANEL_TEST = "extension/test/e4-panel.test.ts"

MUTATIONS = [
    # --- the workspace (E4-T1) ----------------------------------------------
    ("E701", "extension/src/core/project/workspace.ts", WORKSPACE_TEST,
     "the checkout is not a package of its own",
     [("""    packages.push(await aPackage(root, input.readFile))""",
       """    packages.push(...([] as WorkspacePackage[]))""")]),

    ("E702", "extension/src/core/project/workspace.ts", WORKSPACE_TEST,
     "the change is held by the first package, not by the deepest",
     [("""  for (const file of changedFiles) {
    const owner = deepestPackageFor(workspace, file)
    if (owner === undefined) continue""",
       """  for (const file of changedFiles) {
    const owner = workspace.packages.find((candidate) => isInside(candidate.root, file))
    if (owner === undefined) continue""")]),

    ("E703", "extension/src/core/project/workspace.ts", WORKSPACE_TEST,
     "a package owns a file whose name merely starts with its own",
     [("""    if (!isInside(candidate.root, file)) continue""",
       """    if (false) continue""")]),

    ("E704", "extension/src/core/project/workspace.ts", WORKSPACE_TEST,
     "a shape this build does not read is not said",
     [("""        unreadable.push({
          pattern,""",
       """        unreadable.push({
          pattern: 'a shape this build does not read',""")]),

    ("E705", "extension/src/core/git/diff-reader.ts", PANEL_TEST,
     "the repository's own root is not asked for",
     [("""  const result = await input.runner(['rev-parse', '--show-toplevel'], input.cwd)""",
       """  const result = await input.runner(['rev-parse', '--show-prefix'], input.cwd)""")]),

    ("E706", "extension/src/core/project/context.ts", CONTEXT_TEST,
     "a package that is not one of the workspace's is chosen anyway",
     [("""    if (found === undefined) {""",
       """    if (false) {""")]),

    # --- the discovery (E4-T2) ---------------------------------------------
    ("E710", "extension/src/core/impact/dependents.ts", DEPENDENTS_TEST,
     "a module that reads the change is offered as a test",
     [("""      if (verdict && !tests.includes(dependent)) tests.push(dependent)""",
       """      if (!tests.includes(dependent)) tests.push(dependent)""")]),

    ("E711", "extension/src/core/impact/dependents.ts", DEPENDENTS_TEST,
     "the bound is not reported",
     [("""    complete: !input.index.limit.reached,""",
       """    complete: true,""")]),

    ("E712", "extension/src/core/impact/dependents.ts", DEPENDENTS_TEST,
     "a framework this build does not know is counted as no test",
     [("""      if (verdict === undefined) {""",
       """      if (false) {""")]),

    ("E713", "extension/src/core/project/test-files.ts", DEPENDENTS_TEST,
     "a framework this build does not know is read as one that says no",
     [("""  if (shapes === undefined) return undefined""",
       """  if (shapes === undefined) return false""")]),

    ("E714", "extension/src/core/impact/dependents.ts", DEPENDENTS_TEST,
     "the closed list of directories is not skipped",
     [("""      if (skipped.includes(child.name)) continue""",
       """      if (false) continue""")]),

    ("E715", "extension/src/core/impact/dependents.ts", DEPENDENTS_TEST,
     "the index does not stop at its bound",
     [("""    if (read.length >= maxFiles) {""",
       """    if (false) {""")]),

    # --- the answer's words (E4-T5) ---------------------------------------
    ("E720", "extension/src/core/impact/dependents.ts", DEPENDENTS_TEST,
     "the answer says no test reads this change when the answer may be short",
     [("""  if (!discovery.complete) {""",
       """  if (false) {""")]),

    ("E721", "extension/src/core/impact/dependents.ts", DEPENDENTS_TEST,
     "the answer says no test reads this change when this build cannot say",
     [("""  if (discovery.unknown) {""",
       """  if (false) {""")]),

    ("E722", "extension/src/core/impact/dependents.ts", DEPENDENTS_TEST,
     "the answer names no test when it found some",
     [("""  if (discovery.tests.length === 0) {""",
       """  if (true) {""")]),

    # --- the history (E4-T3) -----------------------------------------------
    ("E730", "extension/src/store/records.ts", HISTORY_TEST,
     "the history is not scoped to the project",
     [("""      'SELECT * FROM runs WHERE project_root = ? ORDER BY started_at DESC',""",
       """      'SELECT * FROM runs ORDER BY started_at DESC',""")]),

    ("E731", "extension/src/store/records.ts", HISTORY_TEST,
     "the history is not newest first",
     [("""      'SELECT * FROM runs WHERE project_root = ? ORDER BY started_at DESC',""",
       """      'SELECT * FROM runs WHERE project_root = ? ORDER BY started_at ASC',""")]),

    ("E732", "extension/src/core/run/plan-runner.ts", HISTORY_TEST,
     "the run is filed under the package, not under the checkout",
     [("""    projectRoot: input.workspaceRoot,""",
       """    projectRoot: project.root,""")]),

    # --- the comparison (E4-T4) --------------------------------------------
    ("E740", "extension/src/core/reports/compare.ts", COMPARE_TEST,
     "two different projects are compared anyway",
     [("""  if (first.run.projectRoot !== second.run.projectRoot) {""",
       """  if (false) {""")]),

    ("E741", "extension/src/core/reports/compare.ts", COMPARE_TEST,
     "a run is compared with itself",
     [("""  if (first.run.id === second.run.id) {""",
       """  if (false) {""")]),

    ("E742", "extension/src/core/reports/compare.ts", COMPARE_TEST,
     "the steps are matched by their number, not by what they are",
     [("""    key: `${cwd ?? ''}\\u0000${label}`,""",
       """    key: `${cwd ?? ''}\\u0000`,""")]),

    ("E743", "extension/src/core/reports/compare.ts", COMPARE_TEST,
     "the directory a command ran in is not part of its identity",
     [("""    key: `${cwd ?? ''}\\u0000${label}`,""",
       """    key: `${label}`,""")]),

    ("E744", "extension/src/core/reports/compare.ts", COMPARE_TEST,
     "the columns are not ordered by the time the runs started",
     [("""    first.run.startedAt <= second.run.startedAt ? [first, second] : [second, first]""",
       """    first.run.startedAt <= second.run.startedAt ? [second, first] : [first, second]""")]),

    ("E745", "extension/src/commands/compare.ts", COMPARE_TEST,
     "one run is a comparison",
     [("""  if (chosen.length !== 2) {""",
       """  if (false) {""")]),

    ("E746", "extension/src/commands/compare.ts", COMPARE_TEST,
     "a run that is not in this project's history is compared",
     [("""  const second = history.find((run) => run.run.id === chosen[1])""",
       """  const second = history[0]""")]),

    # --- the report, the export and the panel ------------------------------
    ("E750", "extension/src/core/reports/build-report.ts", REPORT_TEST,
     "the report does not carry the discovery",
     [("""    ...(run.discovery === undefined
      ? {}""",
       """    ...(true
      ? {}""")]),

    ("E751", "extension/src/core/reports/build-report.ts", REPORT_TEST,
     "the report's step does not say where it ran",
     [("""    ...(step.cwd === undefined ? {} : { cwd: step.cwd }),""",
       """    ...(step.cwd === undefined ? {} : {}),""")]),

    ("E752", "extension/src/core/reports/export.ts", REPORT_TEST,
     "the export does not carry the discovery",
     [("""    ...(report.discovery === undefined
      ? {}""",
       """    ...(true
      ? {}""")]),

    # **Re-aimed in E6** — the package is the **journey's** answer ✅ ✅, and
    # it is said only when there is one ✅ ✅.
    ("E760", "extension/src/commands/panel.ts", PANEL_TEST,
     "the plan does not say which package it is for",
     [("""    ...(preparation.packageRoot === undefined
      ? {}
      : { packageRoot: preparation.packageRoot }),""",
       """    ...(true
      ? {}
      : { packageRoot: preparation.packageRoot }),""")]),

    # **Re-aimed in E6** — the discovery is the **journey's** ✅ ✅.
    ("E761", "extension/src/commands/panel.ts", PANEL_TEST,
     "the plan does not carry the discovery",
     [("""    ...(preparation.discovery === undefined
      ? {}""",
       """    ...(true
      ? {}""")]),

    ("E770", "extension/src/ui/panel-document.ts", PANEL_TEST,
     "the panel does not show the comparison",
     [("""    if (message.type === 'comparison') showComparison(message);""",
       """    // the comparison is not shown""")]),
]


def target_of(path):
    """Where a file lives inside the worktree."""
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    A real `git worktree`, so the checkout is never touched. The temporary
    directory lives outside the repository, so nothing this script does shows
    up in `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-e4-mutation-proof-")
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

    `git diff` cannot carry an untracked file, and the extension's whole E4
    code is untracked — so without this the worktree would not contain the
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

    The extension's E4 code has not been committed, so a worktree of `HEAD`
    alone would not contain the thing being proved. `git apply` carries the
    tracked changes over — and once they are committed the diff is empty, and
    this step does nothing. The untracked files are copied.

    The diff is taken against **`HEAD`** and not against the index. An index
    is not always `HEAD` — another session may have staged work that is not
    committed yet — and a patch taken against the index names lines `HEAD`
    does not have, so `git apply` refuses it and the proof cannot start.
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
    """The exit code the results in this file earned.

    **The same function a run uses** — `report` — fed a results file instead
    of a fresh run.
    """
    with open(path, encoding="utf-8") as handle:
        results = json.load(handle)
    return report(results)


def normalise(paths):
    """The files this proof may write, as paths **inside the checkout**.

    **A person may name a file by its absolute path or by its path inside the
    repository** — and the proof compares the names it was given with the
    names its mutations carry, so the two have to be in the same shape.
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
        # **A directory is carried, not written.**
        if os.path.isdir(target_of(path)):
            continue
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=E701 python3 tools/proofs/e4-mutation-proof.py <files>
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
