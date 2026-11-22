#!/usr/bin/env python3
"""The rule-9 mutation proof for M11 — the objective a person writes.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m11-mutation-proof.py \\
        src/domain/objectives/brief.ts \\
        src/domain/plans/planner.ts \\
        src/llm/plan-prompt.ts \\
        src/llm/model-planner.ts \\
        src/app/api/runs/route.ts \\
        src/app/api/runs/progress/route.ts \\
        src/runner/orchestrator/arena-runs.ts \\
        src/runner/orchestrator/pending-plans.ts \\
        src/runner/orchestrator/run-progress.ts \\
        src/domain/reports/build-report.ts \\
        src/db/migrations.ts

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

**The one thing this proof does differently, and why.**

The other proofs run against a **commit**: the worktree is made from `HEAD`,
so the state under proof is a commit and nothing else. This one runs against
**`HEAD` plus the working tree's uncommitted diff** for the files it is
allowed to write, because the door it proves was written and not yet
committed — and a proof of a state that does not exist would prove nothing.

The patch is applied to the worktree with `git apply`, from the diff of the
main checkout. When the change **is** committed, the diff for those files is
empty and the worktree is simply `HEAD` — the proof behaves exactly like the
others, with no change to the script.

`ONLY=M601` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

The milestone it covers (docs/IMPLEMENTATION_PLAN.md §5):

- **M11-T1** — the objective a person writes (the PM's answer, 2026-11-22).

**And what it holds to.** The objective is **the person's own words** ✅ — so
the guards are the ones that keep them ✅: the brief's bounds ✅, the strict
body ✅, the refusal when a request names **two** questions ✅, the prompt
that carries the words ✅, the plan that says what it is for ✅, the row that
keeps the question ✅, and the report that names it ✅.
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
    # --- the brief: the person's own words -----------------------------------
    ("M2101", "src/domain/objectives/brief.ts",
     "tests/unit/objective-brief.test.ts",
     "an objective that says nothing is accepted",
     [("    objective: z.string().trim().min(1).max(MAX_OBJECTIVE_CHARS),",
       "    objective: z.string().trim().max(MAX_OBJECTIVE_CHARS),")]),

    ("M2102", "src/domain/objectives/brief.ts",
     "tests/unit/objective-brief.test.ts",
     "the objective's bound is lifted, and a page becomes a wall of text",
     [("    objective: z.string().trim().min(1).max(MAX_OBJECTIVE_CHARS),",
       "    objective: z.string().trim().min(1),")]),

    ("M2103", "src/domain/objectives/brief.ts",
     "tests/unit/objective-brief.test.ts",
     "a field nobody asked for rides along with the objective",
     [("""  })
  .strict()""",
       """  })""")]),

    ("M2104", "src/domain/objectives/brief.ts",
     "tests/unit/objective-brief.test.ts",
     "an expectation that says nothing is kept",
     [("""  return brief.expectations.filter((expectation) => expectation.trim() !== '')""",
       """  return brief.expectations""")]),

    # --- the planner: no fallback, and the words in the prompt ----------------
    ("M2105", "src/domain/plans/planner.ts",
     "tests/unit/planner.test.ts",
     "the scripted planner answers for an objective nobody wrote a plan for",
     [("""      if (request.kind === 'objective') {
        return {
          ok: false,
          code: 'NO_PLAN',
          reason:
            'the project ships no plan for an objective someone wrote — the model planner writes one, and this arena is running the scripted planner',
        }
      }

""", "")]),

    ("M2106", "src/llm/plan-prompt.ts",
     "tests/unit/llm-model-planner.test.ts",
     "the model is not shown the question the person wrote",
     [("""    lines.push('THE OBJECTIVE (written by the person who will read the report)')
    lines.push(`objective: ${brief.brief.objective}`)""",
       """    lines.push('THE OBJECTIVE (written by the person who will read the report)')""")]),

    ("M2107", "src/llm/model-planner.ts",
     "tests/unit/llm-model-planner.test.ts",
     "the plan does not say what question it is for",
     [("""        missionId = objectiveMissionId(
          request.brief,
          options.fingerprint ?? ((value: string) => value),
        )""",
       """        missionId = 'objective'""")]),

    # --- the route: one question, and a strict body --------------------------
    ("M2108", "src/app/api/runs/route.ts",
     "tests/unit/runs-route.test.ts",
     "a request names a mission and an objective at once",
     [("""      if (raw.missionId !== undefined) {
        return {
          ok: false,
          reason:
            'the request names a mission and an objective, and a run is for one question or the other',
        }
      }
""", "")]),

    ("M2109", "src/app/api/runs/route.ts",
     "tests/unit/runs-route.test.ts",
     "the objective is not one of the fields a prepare request may carry",
     [("""        key !== 'objective' &&
""", "")]),

    ("M2110", "src/app/api/runs/route.ts",
     "tests/unit/runs-route.test.ts",
     "expectations that are not a list of lines are accepted",
     [("""      if (expectations !== undefined && !Array.isArray(expectations)) {
        return { ok: false, reason: 'the request carries expectations that are not a list' }
      }
""", "")]),

    # --- the seam: the plan keeps the question --------------------------------
    ("M2111", "src/runner/orchestrator/arena-runs.ts",
     "tests/unit/arena-runs.test.ts",
     "the plan for an objective is not kept with the question",
     [("""      ...(extra.objective === undefined ? {} : { objective: extra.objective }),
""", "")]),

    ("M2112", "src/runner/orchestrator/arena-runs.ts",
     "tests/unit/arena-runs.test.ts",
     "the run's row does not keep the question",
     [("""        ...(pending.objective === undefined
          ? {}
          : { objective: pending.objective.objective }),
""", "")]),

    # --- the row and the report ----------------------------------------------
    ("M2113", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "the report does not name the question the person wrote",
     [("    mission?.objective ?? level?.objective ?? run.objective ?? NO_OBJECTIVE",
       "    mission?.objective ?? level?.objective ?? NO_OBJECTIVE")]),

    ("M2114", "src/db/migrations.ts",
     "tests/unit/db-migrations.test.ts",
     "the migration throws the rows away",
     [("`ALTER TABLE test_runs ADD COLUMN objective TEXT`",
       "`ALTER TABLE test_runs DROP COLUMN objective`")]),

    # --- the screen ----------------------------------------------------------
    ("M2115", "src/app/api/runs/progress/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the objective's screen is not the screen the run is on",
     [("""          : objective !== null
            ? objectiveScope(person)
            : levelScope(person, level as string)""",
       """          : levelScope(person, level as string)""")]),

    ("M2116", "src/runner/orchestrator/run-progress.ts",
     "tests/unit/arena-read-routes.test.ts",
     "two people's objective doors are one screen",
     [("""export function objectiveScope(personId: string): ScreenScope {
  return { personId, kind: 'objective', id: 'own' }
}""",
       """export function objectiveScope(personId: string): ScreenScope {
  return { personId: '', kind: 'objective', id: 'own' }
}""")]),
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


SKIP_DIRECTORIES = (
    ".impeccable/",
    "screenshots/",
    "storage/",
    "docs/",
    ".next/",
)


def copy_untracked(paths):
    """Copy the files the repository has never heard of into the worktree.

    `git diff` cannot carry an untracked file, and M8's accounts, session and
    door are untracked — so without this the worktree would not contain the
    thing being proved. Gitignored files (`node_modules`, `.next`) are left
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
        if relative.startswith(SKIP_DIRECTORIES):
            continue
        source = os.path.join(MAIN, relative)
        if os.path.isdir(source):
            continue
        destination = target_of(relative)
        os.makedirs(os.path.dirname(destination), exist_ok=True)
        subprocess.run(["cp", source, destination], check=True)
        copied.append(relative)
    return copied


def carry_the_working_tree():
    """Put the main checkout's uncommitted work into the worktree.

    M8's code has not been committed, and some of it is a **staged rename**
    (`src/middleware.ts` → `src/proxy.ts`), so the diff is taken against
    `HEAD` rather than against the index: that carries the rename as well as
    the unstaged edits. The untracked files are copied.

    **The whole tree travels, not only the files the proof names.** A test
    file imports what it imports: `tests/unit/m8-session-route.test.ts` reaches
    `@/app/api/session/route`, and that route lives in `src/app/api/session/`
    — a folder that no mutation names. Carrying only the named files left the
    worktree without it, and the missing module made the test file fail to
    collect: a **broken** proof that looks like a red one. The list of files
    the proof may **write** is a different thing from the tree it must **see**,
    and only the first is a command-line argument.

    **The patch is a binary one** (`--binary`) ✅ — a **picture** is a file
    too ✅ ✅, and a plain `git diff` writes a binary change as *"cannot
    apply binary patch"* ✅ ✅, which stops the **whole proof** ✅ ✅ ✅. Found
    for real on 2026-11-19 ✅ ✅, when the room's fresh screenshots reached
    the tree ✅ ✅ ✅ (M10-T1 ✅ ✅ ✅).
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
    carried, copied = carry_the_working_tree()
    print(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted diff" if carried else " (the change is committed)"),
        flush=True,
    )
    if copied:
        print(f"untracked files carried over: {len(copied)}", flush=True)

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
