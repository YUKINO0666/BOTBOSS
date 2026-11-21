"""The rule-9 mutation proof for the plan a **click in the shop** becomes.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m10-click-plan-mutation-proof.py \\
        src/domain/arena/click-plan.ts \\
        src/app/api/runs/route.ts \\
        src/runner/orchestrator/arena-runs.ts

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, carries the working tree\'s uncommitted work
across, breaks one guard at a time, runs the test file that guards it, and
puts the file back after every mutation. The worktree is removed at the end,
so the checkout is never modified.

`ONLY=M1851` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary. `--preflight` answers *"is this proof still live?"* without running
anything.

**What this proof covers**

GAME.md §7.7 — *"the shop in the iframe is not playable: clicking in it does
nothing"* ✅ ✅. The PM\'s answer ✅ ✅ (D-152 ✅ ✅): **the click becomes a
proposal** ✅ ✅ — the arena builds a plan from the click ✅ ✅, shows it the way
it shows every plan ✅ ✅, and the person confirms it before anything runs ✅ ✅
(D-035 ✅ ✅).

So the guards here are:

- **the plan says what the click was** ✅ ✅ — the page ✅ ✅, the element ✅ ✅
  and a reason that says a person asked for it ✅ ✅;
- **it claims nothing** ✅ ✅ — no checks ✅ ✅, so a peek can never come back
  with a finding ✅ ✅ (the market\'s look follows the same rule ✅ ✅ — D-125
  ✅ ✅);
- **it says where it came from** ✅ ✅ — `player` ✅ ✅ and not `scripted` ✅ ✅,
  because a reader told *"this was scripted"* would think the arena chose to
  click that ✅ ✅ (rule 8 ✅ ✅);
- **it does not widen the permitted actions** ✅ ✅ — `navigate`, `click` and
  `screenshot` ✅ ✅, all three of which the runner already had ✅ ✅;
- **the shop\'s own path is the path** ✅ ✅ — the arena serves the shop under
  its own prefix ✅ ✅ (D-071 §4 ✅ ✅) and the runner goes to the shop\'s own
  address ✅ ✅ (D-024 ✅ ✅);
- **a click outside the target\'s own declaration is refused** ✅ ✅, with the
  reason ✅ ✅, before anybody is shown a plan ✅ ✅;
- **the selector names the element** ✅ ✅ — by its own attributes ✅ ✅ first,
  and only then by its place in the page ✅ ✅;
- **and the request is strict** ✅ ✅ — a click that carries anything else ✅ ✅
  is refused ✅ ✅, and a request that asks for an item and a click at once ✅ ✅
  is refused ✅ ✅.

**What this proof does not claim**

The **browser half** ✅ ✅ — the click the browser caught ✅ ✅, the selector it
built ✅ ✅ — is not proved here ✅ ✅: the unit suite runs in Node ✅ ✅ and the
browser\'s own half of the journey is the **e2e**\'s job ✅ ✅. What is proved
here is that the plan the click became is the plan the rules say it is ✅ ✅,
and that each of those rules can fail ✅ ✅.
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

# **The test files that guard the mutations below.**
CLICK_TEST = "tests/unit/click-plan.test.ts"
ARENA_TEST = "tests/unit/arena-runs.test.ts"
ROUTE_TEST = "tests/unit/runs-route.test.ts"

# The files the mutations break.
CLICK_PLAN = "src/domain/arena/click-plan.ts"
ROUTE = "src/app/api/runs/route.ts"
ARENA_RUNS = "src/runner/orchestrator/arena-runs.ts"

MUTATIONS = [
    # --- the plan, and what it says ----------------------------------------
    ("M1851", CLICK_PLAN, CLICK_TEST,
     "the plan says it was written down in the source, so a reader thinks the arena chose to click that",
     [("    mode: 'player',", "    mode: 'scripted',")]),

    ("M1852", CLICK_PLAN, CLICK_TEST,
     "the plan claims something, so a peek could come back with a finding",
     [("      checks: [],", "      checks: [{ kind: 'text_contains', step: 1, text: 'x' }],")]),

    ("M1853", CLICK_PLAN, CLICK_TEST,
     "the step that may change the target loses its reason",
     [("          risk: 'write',\n          why,\n        },", "          risk: 'write',\n        },")]),

    ("M1854", CLICK_PLAN, CLICK_TEST,
     "the shop's own path is not the path, so the run goes to the arena's window instead of the shop",
     [("  if (path.startsWith(`${SHOP_PREFIX}/`)) return path.slice(SHOP_PREFIX.length)",
       "  if (path.startsWith(`${SHOP_PREFIX}/`)) return path")]),

    ("M1855", CLICK_PLAN, CLICK_TEST,
     "the click is not asked whether the page is one the target declared",
     [("  const scope = checkPath(path, target)",
       "  const scope = { ok: true } as const")]),

    # --- the selector, and how it names an element --------------------------
    ("M1856", CLICK_PLAN, CLICK_TEST,
     "the selector stops naming an element by its own id",
     [("  if (part.id !== undefined && part.id !== '') return `${part.tag}#${part.id}`",
       "  if (false) return `${part.tag}#${part.id}`")]),

    ("M1857", CLICK_PLAN, CLICK_TEST,
     "the selector stops naming an element by its own name and value",
     [("  if (part.name !== undefined && part.name !== '') {",
       "  if (false) {")]),

    ("M1858", CLICK_PLAN, CLICK_TEST,
     "the selector stops naming an element by its place in the page",
     [("  if (part.index !== undefined && part.sameTag !== undefined && part.sameTag > 1) {",
       "  if (false) {")]),

    # --- the request, and what it may carry ---------------------------------
    ("M1859", ROUTE, ROUTE_TEST,
     "the request accepts a click that carries something else",
     [("        (key) => key !== 'path' && key !== 'selector',",
       "        (key) => key !== 'path' && key !== 'selector' && key !== 'plan',")]),

    ("M1860", ROUTE, ROUTE_TEST,
     "the request accepts an item and a click at once",
     [("      if (itemId !== undefined) {", "      if (false) {")]),

    ("M1861", ROUTE, ROUTE_TEST,
     "the request accepts a click that does not say what was clicked",
     [("      if (typeof carried.selector !== 'string' || carried.selector.trim() === '') {",
       "      if (false) {")]),

    # --- the arena, and the plan it hands the person -----------------------
    ("M1862", ARENA_RUNS, ARENA_TEST,
     "the arena asks the planner for the click's plan, so the click is not what the person approves",
     [("    if (click !== undefined) {\n      return this.#prepareClick(missionId, scope, click)\n    }",
       "    if (false && click !== undefined) {\n      return this.#prepareClick(missionId, scope, click)\n    }")]),
]


def say(text):
    print(text, flush=True)


def target_of(path):
    """The file's place inside the worktree."""
    if WORKTREE is None:
        raise RuntimeError("the worktree is not ready yet")
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the checkout, with `node_modules` beside it.

    A real `git worktree`, so the checkout is never touched. The temporary
    directory lives outside the repository, so nothing this script does shows
    up in `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-m10-probe-word-mutation-proof-")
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

    `git diff` cannot carry an untracked file, and without this the worktree
    would not contain the thing being proved.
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

    **The patch is taken against `HEAD`, and not against the index** — the
    index of a shared checkout is not always `HEAD`, and a patch that names
    lines `HEAD` does not have is refused by `git apply`.

    **The whole tree travels, and not only the files the proof names.** A test
    file imports what it imports; carrying only the named files left the
    worktree without half the arena, and the missing module made the test file
    fail to **collect** — a broken proof that reads like a red one.

    **The patch is a binary one** (`--binary`) — a **picture** is a file too,
    and a plain `git diff` writes a binary change as *"cannot apply binary
    patch"*, which **stops the whole proof** — not one mutation, the **entire
    run**.
    """
    patch = subprocess.run(
        ["git", "diff", "HEAD", "--binary"],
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
    copied = copy_untracked(["."])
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
    """Run one test file inside the worktree."""
    command = [
        "node",
        os.path.join(WORKTREE, "node_modules", "vitest", "vitest.mjs"),
        "run",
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
    """Is this proof still live? 0 when it is, and the stale code when it is not.

    **Nothing is run.** The question is whether every mutation could still be
    applied to the checkout the proof would run against.
    """
    stale = stale_anchors(MUTATIONS, MAIN)
    if stale:
        return report_stale(stale)
    say("=== PREFLIGHT ===")
    say(f"mutations: {len(MUTATIONS)}")
    say("every anchor is live — the proof can be applied.")
    return EXIT_ALL_RED


def verdict_of(path):
    """The exit code the results in this file earned."""
    with open(path, encoding="utf-8") as handle:
        results = json.load(handle)
    return report(results)


def normalise(paths):
    """The files, as the copy writes them."""
    normalised = []
    for path in paths:
        relative = path
        for inside in (MAIN, WORKTREE):
            if inside and relative.startswith(inside):
                relative = os.path.relpath(relative, inside)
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
    cut_short = False
    try:
        code = run_proof(allowed)
    except BrokenPipeError:
        # **The output pipe closed — the run was cut short.** The results file
        # was then read by the next person — and it was the **previous** run's
        # file, a full set of numbers describing a run that had not happened.
        sys.stderr.write("\n=== THE RUN WAS CUT SHORT ===\n")
        sys.stderr.write(
            "The output pipe closed while the proof was running, so the run "
            "did not finish.\n"
        )
        sys.stderr.write(
            "**Nothing is proved.** Re-run the proof without piping its "
            "output into something that closes early.\n"
        )
        try:
            devnull = os.open(os.devnull, os.O_WRONLY)
            os.dup2(devnull, sys.stdout.fileno())
        except OSError:
            pass
        code = EXIT_NOT_PROVED
        cut_short = True
    finally:
        if os.environ.get("PROOF_KEEP") == "1":
            try:
                say(f"the worktree was kept: {worktree}")
            except BrokenPipeError:
                sys.stderr.write(f"the worktree was kept: {worktree}\n")
        else:
            drop_worktree(root, worktree)

    if cut_short:
        sys.stderr.flush()
        os._exit(code)

    raise SystemExit(code)


def run_proof(allowed):
    carried, copied = carry_the_working_tree(allowed)
    say(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted diff" if carried else " (the change is committed)"),
    )
    if copied:
        say(f"untracked files carried over: {len(copied)}")

    for path in allowed:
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
    # ONLY=M1851 python3 tools/proofs/m10-click-plan-mutation-proof.py <files>
    only = [part for part in os.environ.get("ONLY", "").split(",") if part.strip()]

    for mutation in MUTATIONS:
        mid, path, test_file, what, _ = mutation
        if only and mid not in only:
            continue
        if path not in allowed:
            say(f"{mid} REFUSED: {path} is not on the list of files this proof may write")
            results.append({"id": mid, "state": "REFUSED", "what": what, "failed": []})
            continue
        try:
            apply(mutation)
        except RuntimeError as error:
            say(f"{mid} ANCHOR: {error}")
            results.append({"id": mid, "state": "ANCHOR", "what": what, "failed": []})
            restore(path)
            continue

        code, output = run(test_file)
        restore(path)

        if os.environ.get("PROOF_VERBOSE") == "1":
            say("--- the output of the test run ---")
            say(output)
            say("--- end of the output ---")

        # **One rule, asked of every run.** The state a run earned is decided
        # in `proof_rules`: a file that could not be **collected** is a broken
        # proof, not a guard that went red, and a non-zero exit on its own
        # proves nothing.
        state = classify_run(code, output)
        names = failed_names(output)
        results.append({"id": mid, "state": state, "what": what, "failed": names[:4]})
        # **Written before the line is printed**, so an interrupted run leaves
        # a file that says how far it got.
        if out:
            write_results(out, results)

        say(f"{mid} {state} {what}")
        for name in names[:3]:
            say(f"      - {name}")

    return report(results)


if __name__ == "__main__":
    main()
