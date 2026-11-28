#!/usr/bin/env python3
"""The rule-9 mutation proof for the Web World's waiting state.

The state under test is the one a player sees while the arena is waiting for
the demo store: the arena says it is checking, and it stops saying it when the
store's page is really on screen.

The claim has two halves, and each half has its own guard, so each half has its
own mutations:

- **The rule** — what a frame holding means, and when the wait may end — is
  pure logic (`frameVerdict`, `src/domain/missions/web-world.ts`). Its guard is
  the unit test `tests/unit/web-world.test.ts`.
- **The wiring** — the browser looks into the frame, publishes what it found,
  draws the waiting state while it waits, and takes it away when the store
  answers. Its guard is the e2e test `e2e/states.spec.ts` → *"shows the Web
  World as still-being-checked while the arena streams in"*.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/web-world-loading-mutation-proof.py

**How it works.** The proof makes its own **copy** of the working tree in a
temporary directory — a copy, not the checkout — and runs the guard there. The
copy is made *after* the last edit to any file the proof may mutate, and it is
checked against the working tree before the run, so the number belongs to the
tree a reader would get.

Three guards the script keeps on itself:

- **It writes only inside its own copy**, and only to the files named in
  `MUTATIONS`. The checkout it was run from is never written to, at all.
- **It restores each file from the bytes it read at the start**, so no two
  mutations can land on each other and the file goes back exactly as it was.
- **It proves the copy is green before it breaks anything.** A red run means
  the mutation did it, not the copy.

The copy needs a real `node_modules` rather than a symlink: Turbopack resolves
`next/package.json` only inside the workspace root and answers *"files outside
of the workspace root are not compiled"* when it is a symlink.

The task it covers (the e2e half of the arena's loading state):

> The arena says it is checking the demo store while the browser is still
> fetching the store's page, and stops saying it when the store's page is
> really on screen. A state that outlives the check it names is a lie; a state
> that ends before the thing it waits for has arrived is the same lie the
> other way round.

**The files this proof may write**

    src/app/arena/[missionId]/page.tsx
    src/app/arena/[missionId]/web-world-live.tsx
    src/domain/missions/web-world.ts
"""

import json
import os
import shutil
import subprocess
import sys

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
MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..")
)
COPY = "/tmp/bba-webworld-proof"

# The files this proof may write. A mutation that names another file is
# refused before anything runs.
ALLOWED = {
    "src/domain/missions/web-world.ts",
    "src/app/arena/[missionId]/web-world-live.tsx",
    "src/app/arena/[missionId]/page.tsx",
}

# The unit guard: the rule about what a frame holding means.
UNIT_CHECK = ["tests/unit/web-world.test.ts"]
# The e2e guard: the browser's half — the look, the publication, the drawing
# and the taking away.
E2E_CHECK = ["e2e/states.spec.ts"]

# The waiting state is drawn by the browser, over the frame, until the store's
# page is really on screen. Each mutation breaks one guard on purpose, and
# names the test file that must go red because of it.
MUTATIONS = [
    (
        "U1",
        "src/domain/missions/web-world.ts",
        "  if (observed.href === 'about:blank') return 'waiting'",
        "  if (observed.href === 'about:blank') return 'answered'",
        "the wait ends on the frame's first, empty document — the state that was there before the fix",
        UNIT_CHECK,
    ),
    (
        "U2",
        "src/domain/missions/web-world.ts",
        "  if (observed.readyState !== 'complete') return 'waiting'",
        "  if (observed.readyState !== 'complete') return 'answered'",
        "a document that has not finished loading counts as the store's page",
        UNIT_CHECK,
    ),
    (
        "U3",
        "src/domain/missions/web-world.ts",
        "  if (!observed) return 'waiting'",
        "  if (!observed) return 'answered'",
        "a frame the browser will not let us read counts as the store's page",
        UNIT_CHECK,
    ),
    (
        "E1",
        "src/app/arena/[missionId]/web-world-live.tsx",
        "    setDecision(frameVerdict(observe(frame.current)))",
        "    setDecision('undecided')",
        "the browser never looks into the frame — the decision is never published",
        E2E_CHECK,
    ),
    (
        "E2",
        "src/app/arena/[missionId]/web-world-live.tsx",
        "      {decision === 'answered' ? null : (\n        <div className=\"pointer-events-none absolute inset-0\">{waiting}</div>\n      )}",
        "      {null}",
        "the waiting state is never drawn at all",
        E2E_CHECK,
    ),
    (
        "E3",
        "src/app/arena/[missionId]/web-world-live.tsx",
        "          if (frameVerdict(observe(frame.current)) === 'answered') setDecision('answered')",
        "          if (frameVerdict(observe(frame.current)) === 'answered') setDecision('waiting')",
        "the wait never ends — the state outlives the check it names",
        E2E_CHECK,
    ),
    (
        "E4",
        "src/app/arena/[missionId]/web-world-live.tsx",
        "        data-web-world-state={decision}",
        "        data-web-world-state=\"answered\"",
        "the published state is a fixed word, so it says the store answered before it did",
        E2E_CHECK,
    ),
    (
        "E5",
        "src/app/arena/[missionId]/page.tsx",
        "<p className=\"text-sm font-semibold text-arena-body\">\n"
        "        <RoomCopyText name=\"checkingTheDemoStore\" className=\"text-sm font-semibold text-arena-body\" />\n"
        "      </p>",
        "<p className=\"text-sm font-semibold text-arena-body\">\n"
        "        …\n"
        "      </p>",
        "the state is drawn but says nothing about what it is waiting for",
        E2E_CHECK,
    ),
]


def say(text):
    print(text, flush=True)


def run(command, cwd):
    """Run one command, and hand back its output."""
    return subprocess.run(
        command,
        cwd=cwd,
        shell=isinstance(command, str),
        capture_output=True,
        text=True,
    )


def make_copy():
    """A copy of the working tree, with a real `node_modules`."""
    if os.path.exists(COPY):
        shutil.rmtree(COPY)
    os.makedirs(COPY)
    result = run(
        [
            "rsync",
            "-a",
            "--exclude=node_modules",
            "--exclude=.next",
            "--exclude=.git",
            "--exclude=test-results",
            "--exclude=playwright-report",
            "--exclude=storage",
            "--exclude=*.vsix",
            "./",
            COPY,
        ],
        MAIN,
    )
    if result.returncode != 0:
        sys.exit(f"the copy failed:\n{result.stderr}")
    say("copying node_modules (a real copy: Turbopack will not build through a symlink) …")
    result = run(["cp", "-a", os.path.join(MAIN, "node_modules"), os.path.join(COPY, "node_modules")], MAIN)
    if result.returncode != 0:
        sys.exit(f"the node_modules copy failed:\n{result.stderr}")
    say("the copy is made")


def check_the_copy():
    """The copy must be the working tree, byte for byte."""
    result = run(
        [
            "diff",
            "-rq",
            "--exclude=node_modules",
            "--exclude=.next",
            "--exclude=.git",
            "--exclude=test-results",
            "--exclude=playwright-report",
            "--exclude=storage",
            "--exclude=*.vsix",
            MAIN,
            COPY,
        ],
        MAIN,
    )
    if result.returncode != 0:
        sys.exit(f"the copy is not the working tree:\n{result.stdout}\n{result.stderr}")
    say("the copy is byte for byte the working tree")


def build():
    result = run(["npm", "run", "build"], COPY)
    if result.returncode != 0:
        sys.exit(f"the build failed:\n{result.stdout[-4000:]}\n{result.stderr[-4000:]}")


def run_unit():
    """The unit guard for the rule."""
    return run(
        [os.path.join(COPY, "node_modules", ".bin", "vitest"), "run", *UNIT_CHECK],
        COPY,
    )


def run_e2e():
    """The e2e guard for the browser's half."""
    return run(
        [os.path.join(COPY, "node_modules", ".bin", "playwright"), "test", *E2E_CHECK],
        COPY,
    )


def failed_tests(output):
    """The names of the tests that failed, as the runner prints them."""
    names = []
    for line in output.splitlines():
        line = line.strip()
        if line.startswith("✘") or line.startswith("✗") or line.startswith("×"):
            names.append(line)
    return names


def summary(result):
    """The runner's own count, on one line."""
    tail = [
        line.strip()
        for line in (result.stdout + result.stderr).splitlines()
        if " passed" in line or " failed" in line or "Tests " in line
    ]
    return tail[-1] if tail else "(no summary)"



def the_shared_rule():
    """This proof's mutations, in the shape the shared rule reads.

    The shared rule (`proof_rules`) asks one question — *can this mutation
    still be applied?* — and it reads a mutation as *(id, file, test, what,
    edits)*.  This proof's entries hold the old and the new text in fields of
    their own, so they are handed over in the shape it reads.  The rule is
    asked **before** the copy is made, so a proof that cannot be applied
    refuses instead of reporting a number that reads like a result (D-104).
    """
    rows = []
    for mid, path, old, new, description, _check in MUTATIONS:
        old_text = old if isinstance(old, str) else globals()[old]
        new_text = new if isinstance(new, str) else globals()[new]
        rows.append((mid, path, None, description, [(old_text, new_text)]))
    return rows


def preflight():
    """Is this proof still live? 0 when it is, and the stale code when it is not.

    **Nothing is run.** The question is whether every mutation could still be
    applied to the checkout the proof would run against — because a mutation
    that names a line of code that has moved reports a number that reads like
    a result while proving nothing (D-104).
    """
    stale = stale_anchors(the_shared_rule(), MAIN)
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
    # **The two modes that answer a question without running anything.**
    arguments = sys.argv[1:]
    if arguments and arguments[0] == "--verdict":
        if len(arguments) < 2:
            raise SystemExit("--verdict needs the file the results were written to")
        raise SystemExit(verdict_of(arguments[1]))
    if arguments and arguments[0] == "--preflight":
        raise SystemExit(preflight())

    # **The proof must be live before it runs** (D-104). A mutation that
    # names code that has moved would report a number that reads like a
    # result while proving nothing — so the proof refuses, and says which
    # mutation went stale and in which file.
    stale = stale_anchors(the_shared_rule(), MAIN)
    if stale:
        raise SystemExit(report_stale(stale))

    say(f"the copy is {COPY}")
    make_copy()
    check_the_copy()

    pristine = {}
    for _, path, _, _, _, _ in MUTATIONS:
        full = os.path.join(COPY, path)
        if path not in ALLOWED:
            sys.exit(f"the proof may not write {path}")
        with open(full, "r", encoding="utf-8") as handle:
            pristine[path] = handle.read()

    say("")
    say("baseline — the copy, unmutated")
    build()
    baseline_unit = run_unit()
    say("  unit  " + summary(baseline_unit))
    if baseline_unit.returncode != 0:
        say("  THE BASELINE IS NOT GREEN — the copy itself is broken, so a red run later would prove nothing")
        say(baseline_unit.stdout[-4000:])
        sys.exit(1)
    baseline_e2e = run_e2e()
    say("  e2e   " + summary(baseline_e2e))
    if baseline_e2e.returncode != 0:
        say("  THE BASELINE IS NOT GREEN — the copy itself is broken, so a red run later would prove nothing")
        say(baseline_e2e.stdout[-4000:])
        sys.exit(1)

    rows = []
    for mutation_id, path, old, new, description, check in MUTATIONS:
        say("")
        say(f"{mutation_id} — {description}")
        full = os.path.join(COPY, path)
        with open(full, "r", encoding="utf-8") as handle:
            content = handle.read()
        if old not in content:
            sys.exit(f"{mutation_id}: the text to break was not found in {path}")
        with open(full, "w", encoding="utf-8") as handle:
            handle.write(content.replace(old, new))
        try:
            if check == UNIT_CHECK:
                result = run_unit()
            else:
                build()
                result = run_e2e()
            failures = failed_tests(result.stdout)
            red = result.returncode != 0
            say("  " + summary(result))
            for name in failures:
                say(f"    {name}")
            rows.append((mutation_id, description, "RED" if red else "GREEN — a finding", failures))
        finally:
            # The file goes back exactly as it was, from the bytes read at the
            # start, so no two mutations can land on each other.
            with open(full, "w", encoding="utf-8") as handle:
                handle.write(pristine[path])

    say("")
    say("the proof")
    say("-" * 78)
    for mutation_id, description, verdict, failures in rows:
        say(f"  {mutation_id}  {verdict:<24} {description}")
        for name in failures:
            say(f"        {name[:150]}")
    say("-" * 78)
    # **The verdict is the shared one** (D-154) — the same summary, and the
    # same exit code, as every other proof — so a chain of commands cannot
    # read a proof that proved nothing as a proof that had passed.
    results = [
        {
            "id": row[0],
            "state": "RED" if row[2].startswith("RED") else "GREEN",
            "what": row[1],
        }
        for row in rows
    ]

    # **The results are written out** ✅ ✅ — so `--verdict` can read back the
    # run's own answer ✅ ✅, without a second run ✅ ✅.
    out = os.environ.get("PROOF_OUT")
    if out:
        write_results(out, results)

    return report(results)


if __name__ == "__main__":
    code = main()
    raise SystemExit(code)
