#!/usr/bin/env python3
"""The rule-9 mutation proof for M6 — the stabilisation.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m6-mutation-proof.py \\
        tools/check-settings.mjs \\
        tests/unit/check-settings.test.ts

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

**The one thing this proof does differently, and why.**

The other proofs run against a **commit**: the worktree is made from `HEAD`,
so the state under proof is a commit and nothing else. This one runs against
**`HEAD` plus the working tree's uncommitted diff** for the files it is
allowed to write, because the guard it proves was written on 2026-10-29 and
has not been committed yet — and a proof of a state that does not exist would
prove nothing.

The patch is applied to the worktree with `git apply`, from the diff of the
main checkout. When the change **is** committed, the diff for those files is
empty and the worktree is simply `HEAD` — the proof behaves exactly like the
others, with no change to the script.

`ONLY=M601` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

The milestone it covers (docs/IMPLEMENTATION_PLAN.md §5):

- **M6-T1** — the full suite on the current tree.
- **M6-T2** — the clean-checkout setup test.

**And the finding that made it.** The clean checkout on 2026-10-29 found
that a **fresh clone could not run the unit suite at all**: importing
`tools/check-settings.mjs` ran its command line with it, the command read
`.claude/settings.json` — a file that is deliberately *not* in the repository,
because it holds a credential — and the missing file ended the whole test
file with `process.exit(1)` before a single test had run. The working tree
could not have caught it, because there the file happens to be present and
the mistake stays quiet. That is what a clone-to-nothing test is for.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from proof_rules import (  # noqa: E402
    EXIT_ALL_RED,
    report,
    report_stale,
    stale_anchors,
    write_results,
)

# The checkout this proof would run against. **The environment may name it
# instead**, so that a copy of this script can be run against another
# checkout — which is how the standing guard
# (`tests/unit/proof-scripts.test.ts`) proves that the rules below can fail,
# without moving anything in the real one.
MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)

# The throwaway worktree, created by `main()` and removed when it is done.
WORKTREE = None

# The bytes of each allowed file, as they were when the proof started.
PRISTINE = {}

MUTATIONS = [
    # --- the settings checker -------------------------------------------------
    ("M601", "tools/check-settings.mjs",
     "tests/unit/check-settings.test.ts",
     "importing the checker runs its command line, and a clone with no settings file dies",
     [("""if (isEntryPoint()) {
  runCli()
}""", """runCli()""")]),

    ("M602", "tools/check-settings.mjs",
     "tests/unit/check-settings.test.ts",
     "a settings file that is not there is not a failure",
     [("""    console.log(`✗ ${target} could not be read: ${error instanceof Error ? error.message : String(error)}`)
    process.exit(1)""",
       """    console.log(`✗ ${target} could not be read: ${error instanceof Error ? error.message : String(error)}`)
    return""")]),

    ("M603", "tools/check-settings.mjs",
     "tests/unit/check-settings.test.ts",
     "the command prints the token's value",
     [("""  console.log(`  token present     : ${report.token?.present ? `yes (${report.token.length} characters)` : 'no'}`)""",
       """  console.log(`  token present     : ${report.token?.present ? 'yes' : 'no'} — ${text}`)""")]),
]

# The name of a test that failed, as vitest prints it.
FAILED_NAME = re.compile(r"^\s*(?:×|✕|FAIL)\s+(.*)$")


def target_of(path):
    """Where a file lives inside the worktree."""
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    A real `git worktree`, so the checkout is never touched. The temporary
    directory lives outside the repository, so nothing this script does shows
    up in `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-m6-mutation-proof-")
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


def carry_the_working_tree(paths):
    """Put the main checkout's uncommitted work into the worktree.

    The guard this proof covers was written but not committed on 2026-10-29,
    so a worktree of `HEAD` alone would not contain the thing being proved.
    `git apply` carries it over — and once the change is committed the diff is
    empty, and this step does nothing.
    """
    patch = subprocess.run(
        ["git", "diff", "--"] + paths,
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    if patch.strip() == "":
        return False
    result = subprocess.run(
        ["git", "apply", "-"],
        cwd=WORKTREE,
        input=patch,
        capture_output=True,
        text=True,
    )
    if result.returncode != 0:
        raise RuntimeError(f"the working tree's diff did not apply to the worktree:\n{result.stderr}")
    return True


def drop_worktree(root, path):
    """Remove the worktree this script made, and the directory holding it."""
    subprocess.run(
        ["git", "worktree", "remove", "--force", path],
        cwd=MAIN,
        check=False,
        capture_output=True,
        text=True,
    )
    shutil.rmtree(root, ignore_errors=True)


def apply(mutation):
    """Break one guard, in the worktree."""
    _, path, _, _, edits = mutation
    source = PRISTINE[path].decode("utf-8")
    for old, new in edits:
        count = source.count(old)
        if count != 1:
            raise RuntimeError(f"the anchor matched {count} times, not once:\n{old}")
        source = source.replace(old, new)
    with open(target_of(path), "w", encoding="utf-8") as handle:
        handle.write(source)


def restore(path):
    """Put a file back exactly as it was."""
    with open(target_of(path), "wb") as handle:
        handle.write(PRISTINE[path])


def run(test_file):
    """Run one test file inside the worktree."""
    result = subprocess.run(
        ["npm", "run", "test:unit", "--", test_file],
        cwd=WORKTREE,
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
    a result while proving nothing (D-104).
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
    global ALLOWED, PRISTINE, WORKTREE

    # **The two modes that answer a question without running anything.**
    arguments = sys.argv[1:]
    if arguments and arguments[0] == "--verdict":
        if len(arguments) < 2:
            raise SystemExit("--verdict needs the file the results were written to")
        raise SystemExit(verdict_of(arguments[1]))
    if arguments and arguments[0] == "--preflight":
        raise SystemExit(preflight())

    # The files this proof may write are named on the command line.
    ALLOWED = [part for part in arguments if not part.startswith("--")]
    if not ALLOWED:
        raise SystemExit("name the files this proof may write")

    # **The proof must be live before it runs** (D-104). A mutation that
    # names code that has moved would report a number that reads like a
    # result while proving nothing — so the proof refuses, and says which
    # mutation went stale and in which file.
    stale = stale_anchors(MUTATIONS, MAIN)
    if stale:
        raise SystemExit(report_stale(stale))

    root, worktree = make_worktree()
    WORKTREE = worktree

    code = EXIT_ALL_RED
    try:
        code = run_proof()
    finally:
        drop_worktree(root, worktree)

    raise SystemExit(code)


def run_proof():
    carried = carry_the_working_tree(ALLOWED)
    print(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted diff" if carried else " (the change is committed)"),
        flush=True,
    )

    for path in ALLOWED:
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=M601 python3 proof/run.py <files>
    only = [part for part in os.environ.get("ONLY", "").split(",") if part.strip()]

    for mutation in MUTATIONS:
        mid, path, test_file, what, _ = mutation
        if only and mid not in only:
            continue
        if path not in ALLOWED:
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

        syntax = "SyntaxError" in output or "Transform failed" in output
        names = []
        for line in output.splitlines():
            match = FAILED_NAME.match(line)
            if match:
                name = match.group(1).strip()
                if name not in names:
                    names.append(name)

        state = "GREEN" if code == 0 else ("SYNTAX" if syntax else "RED")
        results.append({"id": mid, "state": state, "what": what, "failed": names[:4]})
        print(f"{mid} {state} {what}", flush=True)
        for name in names[:3]:
            print(f"      - {name}", flush=True)

    out = os.environ.get("PROOF_OUT")
    if out:
        write_results(out, results)

    # **The verdict is the shared one** (D-154) — the same summary, and the
    # same exit code, as every other proof — so a chain of commands cannot
    # read a proof that proved nothing as a proof that had passed.
    return report(results)


if __name__ == "__main__":
    main()
