"""The rule-9 proof for the blocking test file (`extension/test/destructive-block.test.ts`).

**What this proves.** The extension's own answer to *"may this command run?"*
has three answers — BLOCK, CONFIRM, ALLOW — and the repository's rule is that
**a check that cannot fail is not a check** (D-047's method). So each guard the
new test file leans on is broken **one at a time**, in a throwaway git
worktree, and the file is shown to go **red** — with the name of the test that
caught it.

**The method (D-047).**

- The proof makes its own **throwaway git worktree** in a temporary directory
  outside the repository, so **the checkout it was run from is never touched**.
- `node_modules` is **symlinked** into the worktree — the worktree has none of
  its own and the tests need one.
- The working tree's **uncommitted work is carried across** (the new test file
  is untracked, and a worktree of `HEAD` alone would not contain the thing
  being proved).
- **One guard is broken at a time**, the file is run, the file is **restored
  from its pristine bytes**, and the next mutation begins.
- **A mutation that cannot be applied is refused**, not counted: an anchor
  must match **exactly once**, so a mutation that matched twice would break a
  file it was not written for, and one that matched nothing has gone stale.
- **The exit code is the verdict** (`proof_rules.report`), so a proof that
  proved nothing cannot look like a proof that passed.

**What is broken, and what it must turn red.**

| id | what is broken | what must go red |
|---|---|---|
| `D1` | the policy's list of known destructive shapes loses `rm` | `rm -rf /` is no longer called destructive |
| `D2` | the argument check is removed | an argument outside the workspace is allowed |
| `D3` | the declaration check falls back to the first declared command | a command the project never declared is accepted |
| `D4` | the allowlist gains `find` | a command the extension cannot read is allowed |
| `D5` | the plan validator stops asking the policy | a plan carrying `rm -rf /` is not refused by the policy |
| `D6` | the executor never spawns | the control — *nothing was spawned* would mean nothing |
| `D7` | the executor refuses a destructive command | the canary flips: the gap closes and the file says so |

**`D6` and `D7` are the two that make the other five mean something.** Without
`D6`, "the spawner was never called" would be true of every test in the file,
including a broken one. And `D7` closes the gap the file names — so the
`it.fails` canary underneath it **passes**, and vitest reports *"expected to
fail, but passed"*, which is the file going red in the other direction.

**How to run it.**

    python3 tools/proofs/destructive-block-mutation-proof.py \
        extension/test/destructive-block.test.ts \
        extension/src/core/planning/command-policy.ts \
        extension/src/core/planning/plan-validator.ts \
        extension/src/core/execution/executor.ts

`PROOF_OUT=<file>` writes the results as JSON, `ONLY=D1,D2` re-proves one
mutation on its own, `PROOF_VERBOSE=1` prints each test run's own output, and
`PROOF_KEEP=1` keeps the throwaway worktree and prints its path.
"""

import os
import re
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from proof_rules import (  # noqa: E402
    EXIT_ALL_RED,
    EXIT_STALE,
    clear_results,
    edit_source,
    report,
    report_stale,
    stale_anchors,
    write_results,
)

# The checkout the proof runs against — the repository this script lives in.
#
# **The environment may name it instead** ✅ ✅ — the same seam the other proofs
# carry ✅ ✅ ✅ — and that is how the standing guard
# (`tests/unit/proof-scripts.test.ts`) proves that this proof can **refuse** ✅
# ✅ ✅: without the seam ✅ ✅ ✅ it read the **real** checkout ✅ ✅ ✅ — where
# every anchor is live ✅ ✅ ✅ — so the guard's own test could not make it
# stale ✅ ✅ ✅ ✅ ✅ ✅ (found on 2026-11-19 ✅ ✅ ✅ ✅ ✅ ✅).
MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.abspath(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
)

# The worktree the proof made, and the pristine bytes of the files it may write.
WORKTREE = ""
PRISTINE = {}

# The test file every mutation is proved against: **the guards under proof live
# in this one file**, so this is the file that must go red.
THE_TEST = "extension/test/destructive-block.test.ts"

# The name of a test that failed, as vitest prints it.
FAILED_NAME = re.compile(r"^\s*(?:×|✕|FAIL)\s+(.*)$")

# **A syntax error, and only a syntax error.** The bare word "SyntaxError" can
# appear inside a quoted line of source in a failure message — this harness
# prints the file it broke, and that file may well mention the word — so the
# marker has to be at the start of a line.
SYNTAX_MARKER = re.compile(
    r"^\s*(?:SyntaxError|\[SyntaxError\]|(?:Error:\s*)?Transform failed)",
    re.MULTILINE,
)

# **A file that could not be loaded, and only that.** A missing module makes the
# test file fail to collect, and that is a broken proof, not a proved one.
BROKEN_MARKER = re.compile(
    r"^\s*(?:Failed to load|Cannot find module|Failed to resolve import)",
    re.MULTILINE,
)

# --- the mutations ---------------------------------------------------------
#
# **Each one names the file it breaks, the test file that must catch it, and
# the edits.** The edits are `(old, new)` pairs and the anchor must match
# **exactly once** (see `proof_rules.edit_source`).

MUTATIONS = [
    (
        "D1",
        "extension/src/core/planning/command-policy.ts",
        THE_TEST,
        "the policy's list of known destructive shapes loses `rm`",
        [("  { id: 'rm', label: 'rm' },\n", "")],
    ),
    (
        "D2",
        "extension/src/core/planning/command-policy.ts",
        THE_TEST,
        "the argument check is removed, so a path outside the workspace is allowed",
        [
            (
                "    if (!isInside(workspaceRoot, path.resolve(command.cwd, argument))) {",
                "    if (false) {",
            )
        ],
    ),
    (
        "D3",
        "extension/src/core/planning/command-policy.ts",
        THE_TEST,
        "the declaration check falls back to the first declared command",
        [
            (
                """  const declared = permitted.find(
    (entry) =>
      entry.command.argv.length === command.argv.length &&
      entry.command.argv.every((argument, index) => argument === command.argv[index]),
  )""",
                """  const declared = permitted.find(
    (entry) =>
      entry.command.argv.length === command.argv.length &&
      entry.command.argv.every((argument, index) => argument === command.argv[index]),
  ) ?? permitted[0]""",
            )
        ],
    ),
    (
        "D4",
        "extension/src/core/planning/command-policy.ts",
        THE_TEST,
        "the allowlist gains `find`, so a command the extension cannot read is allowed",
        [
            (
                "export const ALLOWED_SHAPES: readonly CommandShape[] = [\n",
                """export const ALLOWED_SHAPES: readonly CommandShape[] = [
  { id: 'find', label: 'find', risk: 'write', matches: (argv) => argv[0] === 'find' },
""",
            )
        ],
    ),
    (
        "D5",
        "extension/src/core/planning/plan-validator.ts",
        THE_TEST,
        "the plan validator stops asking the policy about the command the plan carries",
        [
            (
                """  if (!verdict.ok) {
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
  }""",
            )
        ],
    ),
    (
        "D6",
        "extension/src/core/execution/executor.ts",
        THE_TEST,
        "the executor never spawns — so 'nothing was spawned' would mean nothing",
        [
            (
                """  const spawn = input.spawn ?? spawnWithExecFile
  const result = await spawn({
    argv: input.proposal.command.argv,
    cwd: input.proposal.command.cwd,
    timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  })
  return { status: 'ran', result: bounded(result) }""",
                """  const spawn = input.spawn ?? spawnWithExecFile
  void spawn
  return {
    status: 'refused',
    code: 'NOT_APPROVED',
    reason: 'the executor never spawns',
  }""",
            )
        ],
    ),
    (
        "D7",
        "extension/src/core/execution/executor.ts",
        THE_TEST,
        "the executor refuses a destructive command — the gap closes, and the canary says so",
        [
            (
                """  const verdict = judgeApproval(input.proposal, input.approval)
  if (!verdict.ok) {
    return { status: 'refused', code: 'NOT_APPROVED', reason: verdict.reason }
  }""",
                """  const verdict = judgeApproval(input.proposal, input.approval)
  if (!verdict.ok) {
    return { status: 'refused', code: 'NOT_APPROVED', reason: verdict.reason }
  }

  if (input.proposal.risk === 'destructive') {
    return {
      status: 'refused',
      code: 'NOT_APPROVED',
      reason: 'a destructive command is refused, and only a person may run one',
    }
  }""",
            )
        ],
    ),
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
    root = tempfile.mkdtemp(prefix="bot-boss-destructive-block-proof-")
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

    `git diff` cannot carry an untracked file, and **the test file being proved
    is untracked** — so without this the worktree would not contain the thing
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

    `git apply` carries the tracked changes over — and once they are committed
    the diff is empty, and this step does nothing. The untracked files are
    copied.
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
        # Something is still in it — leave it alone rather than delete it.
        pass


def apply(mutation):
    """Break one guard, in the worktree.

    **The rule that decides whether a mutation can be applied lives in
    `proof_rules`** — the same one the pre-flight asks — so the proof can never
    report a mutation as applied when it was not.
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


def normalise(paths):
    """The files this proof may write, as paths **inside the checkout**.

    A person may name a file by its absolute path or by its path inside the
    repository — and the proof compares the names it was given with the names
    its mutations carry, so the two have to be in the same shape.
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

    arguments = sys.argv[1:]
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
        # the proof never writes to any of them.
        if os.path.isdir(target_of(path)):
            continue
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []
    out = os.environ.get("PROOF_OUT")
    if out:
        # **A results file that outlives its run is a lie** — so it is removed
        # before the work starts, and written again after every mutation.
        clear_results(out)

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=D3 python3 tools/proofs/destructive-block-mutation-proof.py <files>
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

        syntax = bool(SYNTAX_MARKER.search(output))
        # **A file that could not even be loaded is not a guard that went
        # red.** A missing module makes the test file fail to collect, and
        # that is a broken proof, not a proved one.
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
        if out:
            write_results(out, results)

    if out:
        write_results(out, results)

    # **The verdict is a function of the results, and the exit code IS the
    # verdict.** A proof that proved nothing must not look like a proof that
    # passed.
    return report(results)


if __name__ == "__main__":
    main()
