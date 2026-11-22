#!/usr/bin/env python3
"""The rule-9 mutation proof for E0 — the extension's ground.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/e0-mutation-proof.py \\
        extension/src/commands/ids.ts \\
        extension/src/extension.ts \\
        extension/package.json \\
        eslint.config.mjs \\
        extension/test/extension.test.ts \\
        tests/unit/extension-lint-rules.test.ts

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

**Why it carries the working tree, and how.**

The extension was written on 2026-11-01 and **has not been committed**, so a
worktree of `HEAD` alone would not contain the thing being proved — and a
proof of a state that does not exist would prove nothing. Two things are
carried over:

- **tracked files** are carried with `git apply`, from the diff of the main
  checkout. When the change is committed the diff is empty and this step
  does nothing.
- **untracked files** are copied, because `git diff` cannot carry a file the
  repository has never heard of. The extension is entirely untracked, and so
  is its test.

`ONLY=E003` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

The milestone it covers (docs/EXTENSION_PLAN.md §2):

- **E0-T5** — the skeleton, and the test that proves the command is
  **registered** rather than merely declared.
- **E0-T6** — the lint rules, and the test that runs the repository's real
  ESLint config against sample code.

**What is proved, in one line each.**

- The **palette** (`package.json`'s `contributes.commands`) and the
  **handler** (`activate()`) cannot drift apart.
- A command that appears in the palette but is **not registered** is caught.
- A command that **claims** it did something it did not do is caught.
- The manifest cannot promise an editor whose host cannot run `node:sqlite`.
- The manifest cannot point at a bundle nobody builds.
- The lint rule that keeps the core away from the editor's API cannot be
  deleted without the suite noticing.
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

# Where the extension's own test lives, and where the arena's lint test lives.
EXTENSION_TEST = "extension/test/extension.test.ts"
ARENA_LINT_TEST = "tests/unit/extension-lint-rules.test.ts"

MUTATIONS = [
    # --- the skeleton ------------------------------------------------------------
    ("E001", "extension/src/commands/ids.ts", EXTENSION_TEST,
     "the palette and the handler no longer agree on the command's id",
     [("id: 'botBossArena.analyzeChange',", "id: 'botBossArena.someOtherThing',")]),

    ("E002", "extension/src/extension.ts", EXTENSION_TEST,
     "a command in the palette that nothing handles",
     [("""    context.subscriptions.push(
      vscode.commands.registerCommand(command.id, () => handler(context)),
    )""",
       """    // nothing is registered""")]),

    ("E003", "extension/src/commands/ids.ts", EXTENSION_TEST,
     "the command promises more than it does",
     [("promise: 'BOT BOSS ARENA: nothing runs without a name.',",
       "promise: 'BOT BOSS ARENA: the change is analysed.',")]),

    ("E004", "extension/package.json", EXTENSION_TEST,
     "the manifest promises an editor whose host cannot run node:sqlite",
     [('"vscode": "^1.102.0"', '"vscode": "^1.100.0"')]),

    ("E005", "extension/package.json", EXTENSION_TEST,
     "the manifest points at a bundle nobody builds",
     [('"main": "./dist/extension.js"', '"main": "./dist/extension.cjs"')]),

    ("E007", "extension/package.json", EXTENSION_TEST,
     "the manifest lets the extension run in a folder nobody trusts, with no limit on it",
     [('"supported": "limited"', '"supported": true')]),

    # --- the lint rules ----------------------------------------------------------
    ("E006", "eslint.config.mjs", ARENA_LINT_TEST,
     "the core may import the editor's API, because the rule stopped existing",
     [("""          patterns: [
            EXTENSION_NO_VSCODE_IN_CORE,
            EXTENSION_NO_PLAYWRIGHT,
            EXTENSION_NO_NEXT,
            NO_TOOLING_SECRETS,
            NO_SQLITE_OUTSIDE_STORES,
            NO_RAW_CHILD_PROCESS_IN_CORE,
          ],""",
       """          patterns: [
            EXTENSION_NO_PLAYWRIGHT,
            EXTENSION_NO_NEXT,
            NO_TOOLING_SECRETS,
            NO_SQLITE_OUTSIDE_STORES,
            NO_RAW_CHILD_PROCESS_IN_CORE,
          ],"""),
      ("""            NO_SECOND_PLAN_MAKER,
            EXTENSION_NO_VSCODE_IN_CORE,""",
       """            NO_SECOND_PLAN_MAKER,"""),
      ("""          patterns: [
            EXTENSION_NO_VSCODE_IN_CORE,
            EXTENSION_NO_PLAYWRIGHT,
            EXTENSION_NO_NEXT,
            NO_TOOLING_SECRETS,
            NO_SQLITE_OUTSIDE_STORES,
          ],""",
       """          patterns: [
            EXTENSION_NO_PLAYWRIGHT,
            EXTENSION_NO_NEXT,
            NO_TOOLING_SECRETS,
            NO_SQLITE_OUTSIDE_STORES,
          ],""")]),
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
    root = tempfile.mkdtemp(prefix="bot-boss-e0-mutation-proof-")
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

    `git diff` cannot carry an untracked file, and the extension is entirely
    untracked — so without this the worktree would not contain the thing
    being proved. Gitignored files (`node_modules`, `dist`) are left alone:
    `git ls-files --others --exclude-standard` does not list them.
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

    The extension was written on 2026-11-01 and has not been committed, so a
    worktree of `HEAD` alone would not contain the thing being proved.
    `git apply` carries the tracked changes over — and once they are
    committed the diff is empty, and this step does nothing.

    **The diff is taken against `HEAD` and not against the index.** An index
    is not always `HEAD` — another session may have staged work that is not
    committed yet — and a patch taken against the index names lines `HEAD`
    does not have, so `git apply` refuses it and the proof cannot start. The untracked
    files are copied.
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

    The extension's own test runs under the extension's own vitest config;
    the arena's lint test runs under the arena's. The two are different
    projects with different configs, and running one under the other's
    config would prove something else.

    **Only the named file is run**, so a failure names the guard that broke
    rather than whichever test happened to be near it.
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
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # **The results file is cleared before the run starts.** A file left over
    # from an earlier run must never be read as this run's result.
    out = os.environ.get("PROOF_OUT")
    if out:
        clear_results(out)

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=E003 python3 tools/proofs/e0-mutation-proof.py <files>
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
