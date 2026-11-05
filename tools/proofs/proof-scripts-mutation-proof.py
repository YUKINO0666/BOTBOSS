#!/usr/bin/env python3
"""The rule-9 mutation proof for the proof scripts themselves.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**Why this proof exists.** The instruments that measure the other proofs were
measuring nothing: the scripts printed `NOT proved: 1` and exited 0, and a
proof that had gone stale carried on and reported a number that read like a
result. Both were fixed, and **a fix that cannot be shown to fail is not a
fix** — so the guards are broken here on purpose and each one is shown to
turn the suite red.

**How to run it**

    python3 tools/proofs/proof-scripts-mutation-proof.py \\
        tools/proofs/proof_rules.py \\
        tools/proofs/e2-mutation-proof.py \\
        tools/proofs/e3-mutation-proof.py \\
        tests/unit/proof-scripts.test.ts

The list is **every file the proof may write and every file it needs to carry
into the worktree**. `proof_rules.py` and the test file are new and therefore
untracked, and a worktree of `HEAD` alone does not contain them.

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

**The exit code is the verdict.** A run where a mutation stayed green leaves
with a non-zero code, because that is the failure this whole proof was made
to stop.
"""

import json
import os
import re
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
    edit_source,
    report,
    report_stale,
    stale_anchors,
)

MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)

# **The files the mutations break.**
RULES = "tools/proofs/proof_rules.py"
E2 = "tools/proofs/e2-mutation-proof.py"
E3 = "tools/proofs/e3-mutation-proof.py"

# **The test file that holds the guards.** Every mutation names it, because
# every guard lives in one file: the standing guard, the stale refusal and
# the exit code.
TEST = "tests/unit/proof-scripts.test.ts"

# The pristine bytes of every file the proof may write.
PRISTINE = {}

# Where the throwaway worktree lives.
WORKTREE = ""

def mutation(mid, path, what, edits):
    """A mutation, in the shape the shared rule reads.

    **The same five fields the other two proofs use** — id, the file it
    breaks, the test that guards it, what it is about, and the edits. One
    shape for all three proofs, so the shared rule has one thing to read.
    """
    return (mid, path, TEST, what, edits)


MUTATIONS = [
    mutation("P101", RULES,
     "the anchor rule accepts an anchor that is no longer there",
     [('''        count = source.count(old)
        if count != 1:''',
       '''        count = source.count(old)
        if count > 1:''')]),
    mutation("P102", RULES,
     "the question asked about an anchor does not use the rule that applies it",
     [('''    try:
        edit_source(source, edits)
    except ValueError as error:
        return str(error)
    return None''',
       '''    return None''')]),
    mutation("P103", RULES,
     "a stale anchor is never reported",
     [('''        problem = check_source(source, edits)
        if problem is not None:
            stale.append({"id": mid, "file": path, "what": what, "reason": problem})
    return stale''',
       '''        problem = check_source(source, edits)
        if problem is not None:
            pass
    return stale''')]),
    mutation("P104", RULES,
     "the refusal to run a stale proof exits as though it had passed",
     [('''    write("run the proof again — do not read the number above as a result.")
    return EXIT_STALE''',
       '''    write("run the proof again — do not read the number above as a result.")
    return EXIT_ALL_RED''')]),
    mutation("P105", RULES,
     "the exit code does not follow the verdict",
     [('''    if green or other:
        return EXIT_NOT_PROVED
    return EXIT_ALL_RED''',
       '''    return EXIT_ALL_RED''')]),
    mutation("P106", E2,
     "the E2 proof's pre-flight does not ask whether it is still live",
     [('''    stale = stale_anchors(MUTATIONS, MAIN)
    if stale:
        return report_stale(stale)
    print("=== PREFLIGHT ===")''',
       '''    print("=== PREFLIGHT ===")''')]),
    mutation("P107", E3,
     "the E3 proof's pre-flight does not ask whether it is still live",
     [('''    stale = stale_anchors(MUTATIONS, MAIN)
    if stale:
        return report_stale(stale)
    print("=== PREFLIGHT ===")''',
       '''    print("=== PREFLIGHT ===")''')]),
    mutation("P108", E2,
     "the E2 proof reads a verdict and throws it away",
     [('''        raise SystemExit(verdict_of(arguments[1]))''',
       '''        raise SystemExit(EXIT_ALL_RED)''')]),
    mutation("P109", E3,
     "the E3 proof reads a verdict and throws it away",
     [('''        raise SystemExit(verdict_of(arguments[1]))''',
       '''        raise SystemExit(EXIT_ALL_RED)''')]),
    mutation("P110", E2,
     "the E2 proof grows a verdict of its own instead of the shared one",
     [('''def verdict_of(path):''',
       '''def report(results, write=print):
    """A verdict of its own — which is the whole of this mutation."""
    write("=== SUMMARY ===")
    return EXIT_ALL_RED


def verdict_of(path):''')]),
    mutation("P111", E2,
     "the E2 proof's own exit code is not the verdict",
     [('''    raise SystemExit(code)''',
       '''    raise SystemExit(EXIT_ALL_RED)''')]),
    mutation("P112", E3,
     "the E3 proof's own exit code is not the verdict",
     [('''    raise SystemExit(code)''',
       '''    raise SystemExit(EXIT_ALL_RED)''')]),
]

# The name of a test that failed, as vitest prints it.
FAILED_NAME = re.compile(r"^\s*(?:×|✕|FAIL)\s+(.*)$")

# **A syntax error, and only a syntax error.** The bare word "SyntaxError"
# can appear inside a quoted line of source in a failure message — this
# harness prints the file it broke, and that file may well mention the word
# — and a bare search for it would call a test that had gone red for the
# right reason a *broken file* instead. So the marker has to be at the start
# of a line, which is where a traceback and vitest's own report put it.
SYNTAX_MARKER = re.compile(
    r"^\s*(?:SyntaxError|\[SyntaxError\]|(?:Error:\s*)?Transform failed)",
    re.MULTILINE,
)

# **A file that could not be loaded, and only that.** The same care as the
# syntax marker: this harness prints the file it broke, and the file may
# well name the very strings being looked for — so the markers have to be at
# the start of a line, which is where vitest's own report puts them.
BROKEN_MARKER = re.compile(
    r"^\s*(?:Failed to load|Cannot find module|Failed to resolve import)",
    re.MULTILINE,
)


def target_of(path):
    """Where a file lives inside the worktree."""
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    A real `git worktree`, so the checkout is never touched. The temporary
    directory lives outside the repository, so nothing this script does shows
    up in `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-proof-scripts-mutation-proof-")
    path = os.path.join(root, "worktree")
    subprocess.run(
        ["git", "worktree", "add", "--detach", path, "HEAD"],
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    )
    # The worktree has no `node_modules` of its own and the tests need one.
    # A symlink is enough, and it costs nothing — the arena's own vitest
    # follows it.
    os.symlink(os.path.join(MAIN, "node_modules"), os.path.join(path, "node_modules"))
    return root, path


def copy_untracked(paths):
    """Copy the files the repository has never heard of into the worktree.

    `git diff` cannot carry an untracked file, and the rules module and the
    test file are new — so without this the worktree would not contain the
    thing being proved.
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

    The rules and the test are new and untracked, and the two scripts are
    tracked and modified — so both halves have to be carried, or the proof
    would run against the old version of the thing it is proving.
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
    remove a directory that still holds anything, so this step cannot delete a
    file it did not create.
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
        pass


def apply(mutation):
    """Break one guard, in the worktree.

    **The rule that decides whether a mutation can be applied lives in
    `proof_rules`** — the same one the pre-flight asks.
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

    **The arena's own vitest**, with the repository's own config — so the
    suite that runs is the suite the project ships.
    """
    command = [
        "node",
        os.path.join(WORKTREE, "node_modules", "vitest", "vitest.mjs"),
        "run",
        "--config",
        os.path.join(WORKTREE, "vitest.config.mts"),
        test_file,
    ]
    result = subprocess.run(
        command,
        cwd=WORKTREE,
        capture_output=True,
        text=True,
        timeout=900,
    )
    return result.returncode, result.stdout + result.stderr


def preflight():
    """Is this proof still live? 0 when it is, and the stale code when it is not."""
    stale = stale_anchors(MUTATIONS, MAIN)
    if stale:
        return report_stale(stale)
    print("=== PREFLIGHT ===")
    print(f"mutations: {len(MUTATIONS)}")
    print("every anchor is live — the proof can be applied.")
    return EXIT_ALL_RED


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
        if os.path.isdir(target_of(path)):
            continue
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=P105 python3 tools/proofs/proof-scripts-mutation-proof.py <files>
    only = [part for part in os.environ.get("ONLY", "").split(",") if part.strip()]

    for mutation in MUTATIONS:
        mid, path, _, what, edits = mutation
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

        code, output = run(TEST)
        restore(path)

        if os.environ.get("PROOF_VERBOSE") == "1":
            print("--- the output of the test run ---", flush=True)
            print(output, flush=True)
            print("--- end of the output ---", flush=True)

        syntax = bool(SYNTAX_MARKER.search(output))
        # **A file that could not even be loaded is not a guard that went
        # red.** It gets its own state and it never counts as RED.
        broken = bool(BROKEN_MARKER.search(output))
        names = []
        for line in output.splitlines():
            match = FAILED_NAME.match(line)
            if match:
                name = match.group(1).strip()
                if name not in names:
                    names.append(name)

        if code == 0:
            state = "GREEN"
        elif syntax:
            state = "SYNTAX"
        elif broken:
            state = "BROKE"
        else:
            state = "RED"
        results.append({"id": mid, "state": state, "what": what, "failed": names[:4]})
        print(f"{mid} {state} {what}", flush=True)
        for name in names[:3]:
            print(f"      - {name}", flush=True)

    out = os.environ.get("PROOF_OUT")
    if out:
        with open(out, "w", encoding="utf-8") as handle:
            json.dump(results, handle, indent=2, ensure_ascii=False)

    # **The verdict is a function of the results, and the exit code IS the
    # verdict.**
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
    global WORKTREE

    if "--preflight" in sys.argv[1:]:
        raise SystemExit(preflight())

    # The files this proof may write are named on the command line.
    allowed = normalise([part for part in sys.argv[1:] if not part.startswith("--")])
    if not allowed:
        raise SystemExit("name the files this proof may write")

    # **The proof must be live before it runs.**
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
            print(f"the worktree was kept: {worktree}", flush=True)
        else:
            drop_worktree(root, worktree)

    raise SystemExit(code)


if __name__ == "__main__":
    main()
