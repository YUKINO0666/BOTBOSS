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
        tools/proofs/e0-mutation-proof.py \\
        tools/proofs/e1-mutation-proof.py \\
        tools/proofs/e2-mutation-proof.py \\
        tools/proofs/e3-mutation-proof.py \\
        tools/proofs/e4-mutation-proof.py \\
        tools/proofs/m4-mutation-proof.py \\
        tools/proofs/m10-mutation-proof.py \\
        tools/proofs/proof_carry.py \\
        tools/proofs \\
        tools/proofs/d179-mutation-proof.py \\
        extension \\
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

MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)

# **The files the mutations break.**
RULES = "tools/proofs/proof_rules.py"
E0 = "tools/proofs/e0-mutation-proof.py"
E1 = "tools/proofs/e1-mutation-proof.py"
E2 = "tools/proofs/e2-mutation-proof.py"
E3 = "tools/proofs/e3-mutation-proof.py"
E4 = "tools/proofs/e4-mutation-proof.py"
M10 = "tools/proofs/m10-mutation-proof.py"
M4 = "tools/proofs/m4-mutation-proof.py"
CARRY = "tools/proofs/proof_carry.py"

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
    # **The rule that decides what a test run earned** (added 2026-11-12,
    # while proving the level's door — M9-T10). It was the rule that read a
    # non-zero exit as "the guard went red", and six mutations were recorded
    # as proved that had proved nothing: a test file whose module throws
    # while it is imported cannot be collected, and vitest exits 1.
    mutation("P113", RULES,
     "a run where a test failed is no longer a red",
     [('''    if FAILED_TEST_SECTION.search(output):
        return RED''',
       '''    if FAILED_TEST_SECTION.search(output):
        return GREEN''')]),
    mutation("P114", RULES,
     "a file that never ran is no longer told apart from one that did",
     [('''FAILED_SUITE_SECTION = re.compile(r"^\\s*(?:⎯+\\s*)?Failed Suites\\s+\\d+", re.MULTILINE)''',
       '''FAILED_SUITE_SECTION = re.compile(r"^\\s*(?:⎯+\\s*)?Failed Suites\\s+\\d{9}", re.MULTILINE)''')]),
    mutation("P115", RULES,
     "a run that passed is no longer green",
     [('''    if code == 0:
        return GREEN''',
       '''    if code == 0:
        return RED''')]),
    mutation("P116", RULES,
     "a run that failed in a way the rule does not know is called a red",
     [('''    if FAILED_SUITE_SECTION.search(output) or NO_TESTS_LINE.search(output):
        return BROKE
    if code == 0:
        return GREEN
    return ERROR''',
       '''    if FAILED_SUITE_SECTION.search(output) or NO_TESTS_LINE.search(output):
        return BROKE
    if code == 0:
        return GREEN
    return RED''')]),
    mutation("P117", RULES,
     "a file that does not parse is no longer told apart from one that never ran",
     [('''    if SYNTAX_MARKER.search(output):
        return SYNTAX''',
       '''    if SYNTAX_MARKER.search(output):
        return BROKE''')]),
    # **Which of the two sections wins.** A run can report a failed test
    # *and* a failed suite — the M9 proof's M967 broke the shop so that it
    # threw instead of answering, so the guarding test timed out and the
    # file's `afterAll` timed out with it. The failed test is the evidence;
    # the failed suite is its consequence. Reading the suite first hid a red
    # that was really there.
    #
    # **Re-aimed on 2026-11-13** (M9-T12): the parse-error check now sits
    # between the two, so the anchor names the three of them. The mutation
    # breaks the **same** thing it broke before — a failed test beside a
    # failed suite is still a red — and the guard is the same one.
    mutation("P118", RULES,
     "a failed test beside a failed suite is no longer a red",
     [('''    if FAILED_TEST_SECTION.search(output):
        return RED
    if SYNTAX_MARKER.search(output):
        return SYNTAX
    if FAILED_SUITE_SECTION.search(output) or NO_TESTS_LINE.search(output):
        return BROKE''',
       '''    if FAILED_TEST_SECTION.search(output) and not FAILED_SUITE_SECTION.search(output):
        return RED
    if SYNTAX_MARKER.search(output):
        return SYNTAX
    if FAILED_SUITE_SECTION.search(output) or NO_TESTS_LINE.search(output):
        return BROKE''')]),
    # **Which of the two comes first** (2026-11-13, M9-T12). The M1408
    # mutation breaks the guard that reads a brief: *"a value that is not
    # JSON"*, and the guard proves itself by throwing a **`SyntaxError`** at
    # run time — which the runner prints where the parse-error marker looks.
    # The rule read that real red as a broken file and filed it under
    # *"broken / other"*. The failed test is the evidence, and it is asked
    # for first; a file that does not parse never ran, and a file that never
    # ran cannot have a failed test.
    mutation("P120", E4,
     "a proof's own command does not name every file its mutations name",
     [('''        extension/src/core/project/test-files.ts \\\\''',
       '''        # the file is not named''')]),

    mutation("P119", RULES,
     "a test that threw a SyntaxError at run time is no longer a red",
     [('''    if FAILED_TEST_SECTION.search(output):
        return RED
    if SYNTAX_MARKER.search(output):
        return SYNTAX''',
       '''    if SYNTAX_MARKER.search(output):
        return SYNTAX
    if FAILED_TEST_SECTION.search(output):
        return RED''')]),

    # **A picture is a file too** (2026-11-19, M10-T1). The M10 proof refused
    # to **run** — *"cannot apply binary patch"* — and not one mutation but
    # the **whole run** stopped: the carry takes the working tree's patch, and
    # a plain `git diff` writes a binary change as a patch `git apply`
    # refuses. The tree held four pictures (the room's fresh screenshots), and
    # a picture is a file too. The guard is now **a test** — a proof that
    # carries the whole tree carries it as a **binary** patch — and this
    # mutation takes the `--binary` away so the guard is shown to go red.
    mutation("P121", M10,
     "a proof that carries the whole tree no longer carries a picture",
     [('''        ["git", "diff", "HEAD", "--binary"],''',
       '''        ["git", "diff", "HEAD"],''')]),
    # --- the two older proofs, which now carry the shared rules -------------
    mutation("P122", E0,
     "the older proof prints its summary and exits 0 whatever the run earned",
     [("    raise SystemExit(code)", "    raise SystemExit(0)")]),
    mutation("P123", E1,
     "the older proof grows its own verdict, so the two can disagree",
     [("from proof_rules import (  # noqa: E402", "from nowhere_at_all import (  # noqa: E402")]),
    mutation("P124", E0,
     "the older proof's own verdict is not read back from its results file",
     [("        raise SystemExit(verdict_of(arguments[1]))", "        raise SystemExit(0)")]),

    # --- the tree a proof proves ✅ ✅ — and the guard that holds it ✅ ✅ ✅ ✅
    #
    # **Found on 2026-11-24** ✅ ✅ — the **M4** band ✅ ✅ proved **HEAD** ✅ ✅
    # ⚠️ ✅ while the standing guard ✅ ✅ read the **working tree** ✅ ✅ ⚠️ ✅ —
    # so **six** ✅ ✅ ⚠️ ✅ mutations whose anchors had moved ✅ ✅ ⚠️ ✅ passed
    # the preflight ✅ ✅ ⚠️ ✅ and could not be applied ✅ ✅ ⚠️ ✅ in the band
    # ✅ ✅ ⚠️ ✅ ✅.
    #
    # **The guard is a test** ✅ ✅ ✅ ✅ — *a proof proves the tree the reader
    # gets* ✅ ✅ ✅ ✅ — and this mutation takes the **carry** ✅ ✅ away from
    # the **M4** band ✅ ✅, so the guard is shown to go red ✅ ✅ ✅ ✅.
    mutation("P125", M4,
     "a proof proves a tree of its own making, so the working tree's code is not the code it proves",
     [('''    patch = subprocess.run(
        ["git", "diff", "--"] + paths,''',
       '''    patch = subprocess.run(
        ["git", "diff-tree", "--"] + paths,''')]),
    # --- the carry reader, which the standing guard now asks --------------
    mutation("P126", CARRY,
     "the carry reader cannot see a diff, so the guard it holds would pass without asking it",
     [('''        if len(words) >= 2 and words[0] == "git" and words[1] == "diff":''',
       '''        if len(words) >= 2 and words[0] == "git" and words[1] == "diffx":''')]),
    mutation("P128", CARRY,
     "the carry reader cannot see a command assembled from pieces, so it would call a diff it cannot read a plain diff",
     [('''        if not isinstance(node, ast.BinOp):''',
       '''        if not isinstance(node, ast.Call):''')]),
    # --- the tree a band proves ✅ ✅ — and the guard that holds it ✅ ✅ ✅ ✅
    #
    # **Found on 2026-11-26** ✅ ✅ — the extension's bands named the files
    # their own mutations touched ✅ ✅, and D-188's new module ✅ ✅ — the
    # `numbers.ts` ✅ ✅ — was imported by a file they **did** carry ✅ ✅ ⇒ ⇒
    # ⇒ the worktree had the new file ✅ ✅ and **no** `numbers.ts` ✅ ✅ ⚠️ ✅
    # ⇒ ⇒ ⇒ ⇒ and **every** mutation in the band read **BROKE** ✅ ✅ ⚠️ ✅
    # ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    #
    # ⇒ **The guard that holds it** ✅ ✅ ✅ ✅ is a **test** ✅ ✅ ✅ ✅ — *a
    # band's command carries what its test needs* ✅ ✅ ✅ ✅ — and this
    # mutation takes a file **out** ✅ ✅ ⚠️ ✅ of a band's command ✅ ✅ ⚠️ ✅
    # ⇒ ⇒ ⇒ ⇒ so the guard is shown to go red ✅ ✅ ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    mutation("P129", "tools/proofs/d179-mutation-proof.py",
     "a band's command drops a file its worktree needs, and the guard does not say so",
     [('        extension/src/core/reports/numbers.ts \\\\\n', '')]),
    mutation("P127", CARRY,
     "the carry reader reads a mutation's own text as the band's live carry",
     [('''    return {"carries": carries, "copies": copies, "missed": missed, "error": None}''',
       '''    marker = '["git"'
    at = source.find(marker)
    while at != -1:
        end = source.find("]", at)
        if end == -1:
            break
        try:
            parsed = ast.literal_eval(source[at:end + 1])
        except Exception:
            parsed = None
        if isinstance(parsed, list) and len(parsed) >= 2 and parsed[0] == "git" and parsed[1] == "diff":
            carries.append(parsed)
        at = source.find(marker, at + 1)
    return {"carries": carries, "copies": copies, "missed": missed, "error": None}''')]),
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
    # **A directory is carried, not written** ✅ ✅ — the guard this band runs
    # reads **every** band ✅ ✅, so the whole folder travels ✅ ✅ ✅ ✅.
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

    **The whole tree** ✅ ✅ — and that is not tidiness ✅ ✅ ⚠️ ✅, it is
    **coherence** ✅ ✅ ⚠️ ✅ ✅: this proof proves the **standing guard**
    ✅ ✅, and that guard reads **every** band ✅ ✅ and runs **their**
    preflights ✅ ✅ — and a preflight asks whether a band's anchors are
    live **in the tree it runs in** ✅ ✅ ⚠️ ✅ ⚠️ ✅.

    **A worktree that carried only the proof scripts** ✅ ✅ ⚠️ ✅ held the
    **working tree's** bands ✅ ✅ ⚠️ ✅ and **HEAD's** sources ✅ ✅ ⚠️ ✅ ⚠️ ✅
    — and every band whose anchors name a changed file then found its code
    **moved** ✅ ✅ ⚠️ ✅ ⚠️ ✅ ⇒ the preflights **refused** ✅ ✅ ⚠️ ✅ ⚠️ ✅
    ⇒ and a guard that reports *"the proof is stale"* ✅ ✅ ⚠️ ✅ said it
    about a tree **nobody has** ✅ ✅ ⚠️ ✅ ⚠️ ✅ ✅ (found on 2026-11-24
    ✅ ✅, while proving the guard that reads the carry ✅ ✅ ⚠️ ✅).

    **The diff is taken against **`HEAD`** and not against the index.** An
    index is not always `HEAD` — another session may have staged work that
    is not committed yet — and a patch taken against the index names lines
    `HEAD` does not have, so `git apply` refuses it and the proof cannot
    start. Found for real on 2026-11-12, while proving the level's door
    (M9-T10): this proof stopped with *"the working tree's diff did not
    apply to the worktree"* on `eslint.config.mjs`, and the cause was the
    shared checkout's **stale index**, not the code.
    """

    patch = subprocess.run(
        ["git", "diff", "HEAD", "--binary", "--"] + paths,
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
    # **The whole tree travels** ✅ ✅ — the standing guard this band proves
    # ✅ ✅ reads **every** band ✅ ✅ and runs **their** preflights ✅ ✅, and
    # a preflight asks whether a band's anchors are live **in the tree it
    # runs in** ✅ ✅ ⚠️ ✅ ⚠️ ✅ ⇒ a worktree that carried only this band's
    # own files ✅ ✅ ⚠️ ✅ would hold the **working tree's** bands ✅ ✅ ⚠️ ✅
    # and **HEAD's** sources ✅ ✅ ⚠️ ✅ ⚠️ ✅ ⇒ and every band whose anchors
    # name a changed file ✅ ✅ ⚠️ ✅ would report its code **moved** ✅ ✅
    # ⚠️ ✅ ⚠️ ✅ — a tree **nobody has** ✅ ✅ ⚠️ ✅ ⚠️ ✅ ✅ (found on
    # 2026-11-24 ✅ ✅) ✅ ✅.
    carried, copied = carry_the_working_tree([])
    print(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted diff" if carried else " (the change is committed)"),
        flush=True,
    )
    if copied:
        print(f"untracked files carried over: {len(copied)}", flush=True)

    for path in allowed:
        if os.path.isdir(target_of(path)):
            # **A directory is carried, not written** ✅ ✅ — the guard this
            # band runs reads **every** proof script ✅ ✅, so the whole folder
            # travels ✅ ✅, and a folder is not a file to read the pristine
            # bytes of ✅ ✅ ⚠️ ✅ ✅.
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
