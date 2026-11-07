#!/usr/bin/env python3
"""The rule-9 mutation proof for the Web World's waiting state.

The guard under test is `e2e/states.spec.ts` — *"shows the Web World as
still-being-checked while the arena streams in"*. The state it guards is the
one a player sees while the arena is waiting for the demo store: the arena
says it is checking, and it stops saying it when the store's page is really on
screen.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/web-world-loading-mutation-proof.py

**How it works.** The proof makes its own **copy** of the working tree in a
temporary directory — a copy, not the checkout — and builds and runs the e2e
there. The copy is made *after* the last edit to any file the proof may
mutate, and it is checked against the working tree before the run, so the
number belongs to the tree a reader would get.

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
"""

import os
import shutil
import subprocess
import sys
import time

MAIN = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
COPY = "/tmp/bba-webworld-proof"

# The files this proof may write. A mutation that names another file is
# refused before anything runs.
ALLOWED = {
    "src/app/arena/[missionId]/web-world-live.tsx",
    "src/app/arena/[missionId]/page.tsx",
}

# The waiting state is drawn by the browser, over the frame, until the store's
# page is really on screen. Each mutation breaks one half of that contract.
MUTATIONS = [
    (
        "W1",
        "src/app/arena/[missionId]/web-world-live.tsx",
        "    return typeof href === 'string' && href !== 'about:blank'",
        "    return typeof href === 'string'",
        "the wait ends on the frame's first, empty document — the state that was there before the fix",
    ),
    (
        "W2",
        "src/app/arena/[missionId]/web-world-live.tsx",
        "      {answered ? null : <div className=\"pointer-events-none absolute inset-0\">{waiting}</div>}",
        "      {null}",
        "the waiting state is never drawn at all",
    ),
    (
        "W3",
        "src/app/arena/[missionId]/web-world-live.tsx",
        "setAnswered(true)",
        "setAnswered(false)",
        "the wait never ends — the state outlives the check it names",
    ),
    (
        "W4",
        "src/app/arena/[missionId]/page.tsx",
        "<p className=\"text-sm font-semibold text-slate-300\">Checking the demo store…</p>",
        "<p className=\"text-sm font-semibold text-slate-300\">…</p>",
        "the state is drawn but says nothing about what it is waiting for",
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
    return result


def run_the_test():
    """The e2e file that guards the waiting state."""
    return run(
        [os.path.join(COPY, "node_modules", ".bin", "playwright"), "test", "e2e/states.spec.ts"],
        COPY,
    )


def failed_tests(output):
    """The names of the tests that failed, as Playwright prints them."""
    names = []
    for line in output.splitlines():
        line = line.strip()
        if line.startswith("✘") or line.startswith("✗"):
            names.append(line)
    return names


def main():
    say(f"the copy is {COPY}")
    make_copy()
    check_the_copy()

    pristine = {}
    for _, path, _, _, _ in MUTATIONS:
        full = os.path.join(COPY, path)
        if path not in ALLOWED:
            sys.exit(f"the proof may not write {path}")
        with open(full, "r", encoding="utf-8") as handle:
            pristine[path] = handle.read()

    say("")
    say("baseline — the copy, unmutated")
    build()
    baseline = run_the_test()
    tail = [line for line in baseline.stdout.splitlines() if "passed" in line or "failed" in line]
    say("  " + (tail[-1] if tail else "(no summary)"))
    if baseline.returncode != 0:
        say("  THE BASELINE IS NOT GREEN — the copy itself is broken, so a red run later would prove nothing")
        say(baseline.stdout[-4000:])
        sys.exit(1)

    rows = []
    for mutation_id, path, old, new, description in MUTATIONS:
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
            build()
            result = run_the_test()
            failures = failed_tests(result.stdout)
            red = result.returncode != 0
            tail = [line for line in result.stdout.splitlines() if "passed" in line or "failed" in line]
            say("  " + (tail[-1] if tail else "(no summary)"))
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
    green = [row for row in rows if row[2].startswith("GREEN")]
    if green:
        say(f"{len(green)} mutation(s) stayed GREEN — a guard no test could fail")
        sys.exit(1)
    say(f"{len(rows)} mutations, {len(rows)} red")


if __name__ == "__main__":
    main()
