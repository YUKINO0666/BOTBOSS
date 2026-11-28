#!/usr/bin/env python3
"""The rule-9 mutation proof for the room's door, and the journey through it.

**What this is.** The room (D-071, M8-T1) has a door: in room mode a request
that carries no signed session is sent to the sign-in page. The **journey
through** that door — a visitor who signs in and ends up **in the room** — is
a browser's own behaviour, because it lives in the **client Router Cache**,
and only a browser can show it.

The guard is `e2e/room-door.spec.ts` → *"a visitor who signs in ends up in the
room"*.

**The defect it proves.** The door answers an unsigned request for `/` with a
redirect to `/signin`, and Next.js keeps that answer in the client Router
Cache, keyed by `/`. So after signing in, the form's `router.push('/')` found
a *matching prefetch* and **replayed the old answer**: the visitor was sent
straight back to the sign-in page they had just left, and read it as a door
that refused them. The fix is that after the session changes, the browser
**asks the server again** — a request that does not read the cache.

**How to run it**

    python3 tools/proofs/room-door-mutation-proof.py

`ONLY=R1` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

**How it works.** The proof makes its own **copy** of the working tree in a
temporary directory — a copy, not the checkout — and runs the guard there. The
copy is made *after* the last edit to any file the proof may mutate, and it
is checked against the working tree before the run, so the number belongs to
the tree a reader would get.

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

**The files this proof may write**

    src/app/_components/sign-in-form.tsx
    src/proxy.ts

**And the two mutations, and why there are two**

- **R1** breaks the **journey**: the form navigates with the client router
  again, the door's own cached redirect is replayed, and the visitor never
  gets in. **Three edits** — the router has to come with it — and still
  **one mutation**: one guard, one reason.
- **R2** breaks the **door**: the proxy asks the people who are already
  inside, and lets everybody else walk in. Without it the e2e could be
  green while the door was not a door at all — the journey's *second* half
  was the only half with a guard.

**A mutation that stayed green, and what it was**

The first form of **R2** broke the form's **order** — the browser left the
page *before* the door had answered. It **stayed green**, and that is a
finding rather than a pass: the mutation was a **race**, not a defect. The
fetch it started was still in flight when the navigation was queued, so the
session was usually already there when the browser asked for the room —
the mutation broke the product **only sometimes**, and a guard that only
sometimes fails is not a guard. So the mutation was **re-aimed** at the
door itself, where the defect is certain — and the guard's other half got
a way to fail that it did not have before.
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
# checkout.
MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..")
)
COPY = "/tmp/bba-room-door-proof"

# The files this proof may write. A mutation that names another file is
# refused before anything runs.
ALLOWED = {
    "src/app/_components/sign-in-form.tsx",
    "src/proxy.ts",
}

# The e2e guard: the browser's half — the door, the form, and the journey
# through it.
E2E_CHECK = ["e2e/room-door.spec.ts"]

# The sign-in form's own navigation, as it stands.
THE_NAVIGATION = "      window.location.replace('/')"

# The mutations. Each one breaks the journey on purpose, and names the guard
# that must go red because of it.
#
# **R1 is the defect itself, restored** — and it takes **three edits** to put
# the defect back, because the router it used has to come with it. That is
# still **one mutation**: one guard, three edits, one reason — and the house's
# own history has the shape (a fix that had to be re-aimed at its new home).
MUTATIONS = [
    (
        "R1",
        "src/app/_components/sign-in-form.tsx",
        [
            (
                "import { useState } from 'react'",
                "import { useRouter } from 'next/navigation'\nimport { useState } from 'react'",
            ),
            (
                "export function SignInForm({ language }: { language: RoomLanguage }) {\n"
                "  const [name, setName] = useState('')",
                "export function SignInForm({ language }: { language: RoomLanguage }) {\n"
                "  const router = useRouter()\n"
                "  const [name, setName] = useState('')",
            ),
            (
                THE_NAVIGATION,
                "      router.push('/')\n      router.refresh()",
            ),
        ],
        "the form navigates with the client router again — the door's own cached redirect is replayed and the visitor never gets in",
    ),
    (
        "R2",
        "src/proxy.ts",
        [
            (
                "  if (pathname !== '/signin' && door.needs && !door.signedIn) {",
                "  if (pathname !== '/signin' && door.signedIn && !door.needs) {",
            ),
        ],
        "the door asks the wrong question — it asks the people who are already inside, and lets everybody else walk in",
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
    for mid, path, edits, description in MUTATIONS:
        rows.append((mid, path, None, description, edits))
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

    only = None
    for argument in arguments:
        if argument.startswith("ONLY="):
            only = argument.split("=", 1)[1]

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
    for _, path, _, _ in MUTATIONS:
        full = os.path.join(COPY, path)
        if path not in ALLOWED:
            sys.exit(f"the proof may not write {path}")
        with open(full, "r", encoding="utf-8") as handle:
            pristine[path] = handle.read()

    say("")
    say("baseline — the copy, unmutated")
    build()
    baseline_e2e = run_e2e()
    say("  e2e   " + summary(baseline_e2e))
    if baseline_e2e.returncode != 0:
        say("  THE BASELINE IS NOT GREEN — the copy itself is broken, so a red run later would prove nothing")
        say(baseline_e2e.stdout[-4000:])
        sys.exit(1)

    rows = []
    for mutation_id, path, edits, description in MUTATIONS:
        if only is not None and mutation_id != only:
            continue
        say("")
        say(f"{mutation_id} — {description}")
        full = os.path.join(COPY, path)
        with open(full, "r", encoding="utf-8") as handle:
            content = handle.read()
        for old, new in edits:
            if content.count(old) != 1:
                sys.exit(f"{mutation_id}: the text to break was not found exactly once in {path}")
            content = content.replace(old, new)
        with open(full, "w", encoding="utf-8") as handle:
            handle.write(content)
        try:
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
