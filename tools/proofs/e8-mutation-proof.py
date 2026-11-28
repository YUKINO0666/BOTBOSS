#!/usr/bin/env python3
"""
The rule-9 mutation proof for E8 — the extension's Explorer.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**What this band holds**

The Explorer asks **what else could be tried** (D-205): a command **from the
project's own declarations**, a **why**, a **risk class**, and what it would
cost.

The guards this band proves are:

- **a suggestion names a command the project declared** — and one that does
  not is refused;
- **the risk is the tool's own** — a suggestion may not make a command look
  cheaper than it is, and a **missing** risk is repaired **upwards**;
- **a suggestion says why, and says what it is about** — the files of the
  change;
- **the approval's scope is the scope** — and no approval covers a
  destructive command;
- **the Explorer looks for what the run did not look at**;
- **the source is chosen once** — and a model that cannot answer refuses;
  it never falls back to the scripted ones;
- **the panel names a suggestion by its id** — and the request that names it
  is **strict**;
- **the rows keep the suggestion** — and the refusals with their reasons.

**How to run it**

    python3 tools/proofs/e8-mutation-proof.py \
        extension/src/commands/panel.ts \
        extension/src/core/exploration/judgement.ts \
        extension/src/core/exploration/model-source.ts \
        extension/src/core/exploration/model-suggestion-prompt.ts \
        extension/src/core/exploration/scripted-source.ts \
        extension/src/core/exploration/suggested-plan.ts \
        extension/src/core/exploration/suggestion-factory.ts \
        extension/src/core/exploration/suggestion.ts \
        extension/src/core/planning/judge-factory.ts \
        extension/src/core/planning/model-judgement-prompt.ts \
        extension/src/core/planning/model-judgement-schema.ts \
        extension/src/core/planning/model-judgement.ts \
        extension/src/core/project/parallel.ts \
        extension/src/core/reports/excerpt.ts \
        extension/src/core/reports/numbers.ts \
        extension/src/core/reports/problems.ts \
        extension/src/core/run/plan-runner.ts \
        extension/src/core/team/in-flight.ts \
        extension/src/core/team/order.ts \
        extension/src/core/team/progress.ts \
        extension/src/core/team/roles.ts \
        extension/src/store/migrations.ts \
        extension/src/store/own-files.ts \
        extension/src/store/records.ts \
        extension/src/ui/panel-document.ts \
        extension/src/ui/panel.ts \
        extension/test/e7-team.test.ts \
        extension/test/e8-explorer.test.ts \
        extension/test/stubs/fake-dom.ts

The list is **every file the proof may write and every file it needs to carry
into the worktree** — and the second half matters as much as the first.

**And the second half is longer than it looks.** The extension's own newer
modules are **untracked**, and the code this band proves **imports them** — so
a worktree without them cannot even *collect* the test file, and a file that
cannot be collected is **not** a guard that went red (D-104, D-106).

**And the migrations are on it too** — the rows carry the team's columns and
the suggestions' own table, and a worktree whose migrations stop short would
fail the store's own guard for **the wrong reason**.

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

**Why it carries the working tree, and how.**

The work is **not committed**, so a worktree of `HEAD` alone would not contain
the thing being proved. Two things are carried over:

- **tracked files** are carried with `git apply`, from the diff of the main
  checkout. When the change is committed the diff is empty and this step does
  nothing.
- **untracked files** are copied, because `git diff` cannot carry a file the
  repository has never heard of.

`ONLY=E1401` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.
`PROOF_KEEP=1` keeps the throwaway worktree and prints its path, so a person
can look at what a mutation broke; the worktree is removed otherwise.
"""


import json
import os
import shutil
import subprocess
import sys
import tempfile

# **The rules every proof shares** — what an anchor is, and what a run earned.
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
RUNNER_TEST = "extension/test/e2-plan-runner.test.ts"
STORE_TEST = "extension/test/e2-store.test.ts"
PANEL_TEST = "extension/test/e3-panel.test.ts"
HYPOTHESES_TEST = "extension/test/e3-risk-hypotheses.test.ts"
TEAM_TEST = "extension/test/e7-team.test.ts"
EXPLORER_TEST = "extension/test/e8-explorer.test.ts"

MUTATIONS = [
    # --- a suggestion names a command the project declared ------------------------
    ("E1401", "extension/src/core/exploration/judgement.ts", EXPLORER_TEST,
     "a command the project never declared is not refused",
     [("""  const declared = input.permitted.find((entry) => entry.id === candidate.commandId)""",
       """  const declared = input.permitted[0]""")]),

    # --- the risk is the tool's own ------------------------------------------------
    ("E1402", "extension/src/core/exploration/judgement.ts", EXPLORER_TEST,
     "a missing risk is not repaired upwards",
     [("""    repaired.push(`the risk was missing and was set to "${floor}", the least this command can carry`)""",
       """    repaired.push('')""")]),

    ("E1403", "extension/src/core/exploration/judgement.ts", EXPLORER_TEST,
     "a risk below the floor is not refused",
     [("""    if (RISK_ORDER.indexOf(floor) > RISK_ORDER.indexOf(candidate.risk)) {""",
       """    if (false) {""")]),

    # --- a suggestion says why, and says what it is about ---------------------------
    ("E1404", "extension/src/core/exploration/judgement.ts", EXPLORER_TEST,
     "a suggestion with no reason is not refused",
     [("""  if (reason === '') {""",
       """  if (false) {""")]),

    ("E1405", "extension/src/core/exploration/judgement.ts", EXPLORER_TEST,
     "a suggestion that names no file is not refused",
     [("""  if (candidate.files.length === 0) {""",
       """  if (false) {""")]),

    ("E1406", "extension/src/core/exploration/judgement.ts", EXPLORER_TEST,
     "a file that did not change is not refused",
     [("""    if (!changed.has(path)) {""",
       """    if (false) {""")]),

    # --- the approval's scope is the scope ------------------------------------------
    ("E1407", "extension/src/core/exploration/judgement.ts", EXPLORER_TEST,
     "the approval's scope is not checked",
     [("""  if (!riskAtLeast(input.ceiling, risk)) {""",
       """  if (false) {""")]),

    ("E1408", "extension/src/core/exploration/judgement.ts", EXPLORER_TEST,
     "a destructive command is not refused",
     [("""  if (risk === 'destructive') {""",
       """  if (false) {""")]),

    # --- the Explorer looks for what the run did not look at -------------------------
    ("E1409", "extension/src/core/exploration/judgement.ts", EXPLORER_TEST,
     "a command the run already ran is not refused",
     [("""  if (ran) {""",
       """  if (false) {""")]),

    ("E1410", "extension/src/core/exploration/suggestion.ts", EXPLORER_TEST,
     "the name of a suggestion is not derived",
     [("""  return `suggestion:${runId}:${commandId}`""",
       """  return `suggestion:${commandId}`""")]),

    # --- the panel names a suggestion by its id --------------------------------------
    ("E1411", "extension/src/core/exploration/suggested-plan.ts", EXPLORER_TEST,
     "the request is not strict",
     [("""    suggestionId: z.string().min(1),
  })
  .strict()""",
       """    suggestionId: z.string().min(1),
  })""")]),

    ("E1412", "extension/src/core/exploration/suggested-plan.ts", EXPLORER_TEST,
     "a request naming a suggestion this run does not have is not refused",
     [("""  if (suggestion === undefined) {""",
       """  if (false) {""")]),

    ("E1413", "extension/src/core/exploration/scripted-source.ts", EXPLORER_TEST,
     "the source proposes a command the run already ran",
     [("""      ranArgvs: input.ranArgvs,""",
       """      ranArgvs: [],""")]),

    ("E1414", "extension/src/core/exploration/suggestion-factory.ts", EXPLORER_TEST,
     "the model path falls back to the scripted suggestions",
     [("""  if (!outcome.ok) {
    // **Never the scripted suggestions in its place.**
    return { ok: false, code: outcome.code, reason: outcome.reason }
  }""",
       """  if (!outcome.ok) {
    const scripted = scriptedSuggestions({
      runId: input.runId,
      permitted: input.permitted,
      workspaceRoot: input.workspaceRoot,
      ceiling: input.ceiling,
      ranArgvs: input.ranArgvs,
      changedFiles: input.changedFiles,
      costMs: input.costMs,
    })
    return {
      ok: true,
      mode: 'scripted',
      suggestions: scripted.suggestions,
      refused: scripted.refused,
      reason: 'the model could not be asked',
    }
  }""")]),

    ("E1415", "extension/src/core/exploration/scripted-source.ts", EXPLORER_TEST,
     "the reason is not the project's own words",
     [("""  return `the project declared "${label}" in ${source}, and the change touched ${files.join(', ')}`""",
       """  return `a command worth trying`""")]),

    # --- the rows keep the suggestion -------------------------------------------------
    ("E1416", "extension/src/store/records.ts", EXPLORER_TEST,
     "the refusal's own reason is not written down",
     [("""           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,""",
       """           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,""")]),

    # --- the panel shows the suggestions ----------------------------------------------
    ("E1417", "extension/src/ui/panel-document.ts", EXPLORER_TEST,
     "the panel does not show the suggestions",
     [("""    if (message.type === 'suggestions') showSuggestions(message);""",
       """    if (message.type === 'suggestions') showRefusal(message);""")]),

    ("E1418", "extension/src/ui/panel-document.ts", EXPLORER_TEST,
     "the panel does not name the suggestion by its id",
     [("""        vscode.postMessage({ type: 'approve', name: who, ceiling: ceiling.value, suggestionId: suggestion.id });""",
       """        vscode.postMessage({ type: 'approve', name: who, ceiling: ceiling.value });""")]),

    ("E1419", "extension/src/ui/panel.ts", EXPLORER_TEST,
     "an approval carrying a field it does not have is not dropped",
     [("""    if (key !== 'type' && key !== 'name' && key !== 'ceiling' && key !== 'suggestionId') {""",
       """    if (false) {""")]),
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
    root = tempfile.mkdtemp(prefix="bot-boss-extension-rehearsal-proof-")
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

    `git diff` cannot carry an untracked file, and the extension's whole E6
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

    The extension's E6 code has not been committed, so a worktree of `HEAD`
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
    remove a directory that still holds anything, so this step cannot delete a
    file it did not create — it is the opposite of a recursive delete.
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
    # ONLY=E901 python3 tools/proofs/extension-rehearsal-mutation-proof.py <files>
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
