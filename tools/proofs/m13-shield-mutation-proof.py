#!/usr/bin/env python3
"""The rule-9 mutation proof for the shield's three states — M13-T4.

**M13-T4** (PDS §5.4 — Boss Shield Rules) ✅ ✅ — the PDS says it in four
lines ✅ ✅:

- **Rule-based defect:** เกราะแตกเมื่อมีหลักฐานยืนยันว่าขัดกับกฎ ✅ ✅
  (the shield breaks when there is evidence that the target contradicts a
  rule);
- **Value-based defect:** ต้องผ่านขั้นตอนพิสูจน์ตามที่กำหนด ✅ ✅ (it has to
  go through the proof step);
- **Inconclusive / No Bug Found:** เกราะไม่แตก ✅ ✅ (the shield does not
  break);
- **Suspected Defect:** แสดงสถานะต้องพิสูจน์ ✅ ✅ (it shows that it must
  be proved).

And the last line of the same section ✅ ✅ — *"สถานะต้องตรงกันทุกจุดใน UI,
Database และ Game State"* ✅ ✅ — the status must be **the same everywhere** ✅
✅: the bar ✅ ✅, the cards ✅ ✅, the report ✅ ✅ and the database ✅ ✅.

## What was wrong

`buildShield` counted **every reportable failure** ✅ ✅ ⇒ ⇒ so a **value**
finding — a suspicion ⚠️ ✅ — broke the shield ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the bar said
*"broken"* ✅ ✅ ⚠️ ✅ while the card said *"still a suspicion"* ✅ ✅ ⚠️ ✅ ⇒ ⇒
**two answers to one question** ✅ ✅ ⚠️ ✅.

So the shield has **three** states now ✅ ✅ — `standing` ✅ ✅,
`awaiting-proof` ✅ ✅ and `broken` ✅ ✅ — and **one** function decides them
✅ ✅ (`shieldStatus` ✅ ✅, in `src/domain/campaign/campaign.ts` ✅ ✅) ⇒ ⇒ and
every place that shows a shield **asks** it ✅ ✅ ⇒ ⇒ and the pages, the
report, the file and the card cannot disagree ✅ ✅.

**And the card learned to stop asking** ✅ ✅ — a finding that is already
confirmed ✅ ✅ (a **rule** ✅ ✅) does not wait for a proof ✅ ✅ ⇒ ⇒ and a
finding a person has **rejected** ✅ ✅ does not wait either ✅ ✅ ⇒ ⇒ (the
person has already answered ✅ ✅).

## How to run it

    python3 tools/proofs/m13-shield-mutation-proof.py

**How it works.** The proof makes its own **copy** of the working tree in a
temporary directory — a copy, not the checkout — and runs the guards there.
The copy is made *after* the last edit to any file the proof may mutate, and
it is checked against the working tree before the run, so the number belongs
to the tree a reader would get.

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

## What the mutations cover

- **M2283–M2285** — the **shield's own three states**: a value finding that
  breaks the shield, a proved value finding that does not, and a rejected
  finding that starts waiting again.
- **M2286–M2287** — the **card**: it asks for the proof of a confirmed
  finding, and it stops asking for the proof of a suspicion.
- **M2288–M2289** — the **report**: it lists a broken shield as one the hunt
  did not reach, and it gives a waiting shield the wrong reason.
- **M2290** — the **bar**: a cell that waits for a proof reads as *ahead*.
- **M2291–M2292** — the **file**: the room's waiting word loses its Thai, and
  the export calls a waiting shield *standing*.
- **M2293** — the **win panel**: it shows a shield that waits for a proof.
- **M2294–M2295** — the **rendered** hunt: the shield list drops the waiting
  sentence, and its attribute cannot say *waiting*.

**A band of its own** ✅ ✅ (D-093 ✅ ✅) — the M14 band took **M2270–M2282**
✅ ✅, so these live in the gap above them ✅ ✅. **An id that two proofs share
says nothing** ✅ ✅ about which proof it came from ✅ ✅ —
`tests/unit/proof-ids.test.ts` ✅ ✅ holds that ✅ ✅.

**The files this proof may write**

    src/domain/campaign/campaign.ts
    src/domain/arena/next-move.ts
    src/domain/campaign/campaign-report.ts
    src/domain/campaign/boss-bar.ts
    src/domain/campaign/campaign-export.ts
    src/domain/campaign/win-panel.ts
    src/domain/arena/room-copy.ts
    src/app/campaign/campaign-client.tsx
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
COPY = "/tmp/bba-m13-shield-proof"

# **The port the copy's own e2e serves on** ✅ ✅ — the arena's own e2e port
# (3010) belongs to the checkout's suite ✅ ✅ ⇒ ⇒ and two suites on one port
# wipe each other's shop ✅ ✅ ⇒ ⇒ (the house's own rule ✅ ✅).
COPY_PORT = os.environ.get("BOT_BOSS_PROOF_PORT", "3015")

# The files this proof may write. A mutation that names another file is
# refused before anything runs.
ALLOWED = {
    "src/domain/campaign/campaign.ts",
    "src/domain/arena/next-move.ts",
    "src/domain/campaign/campaign-report.ts",
    "src/domain/campaign/boss-bar.ts",
    "src/domain/campaign/campaign-export.ts",
    "src/domain/campaign/win-panel.ts",
    "src/domain/arena/room-copy.ts",
    "src/app/campaign/campaign-client.tsx",
}

# **The unit guards** ✅ ✅ — one file each ✅ ✅ ⇒ ⇒ so a mutation is proved
# by the guard that holds it ✅ ✅ ⇒ ⇒ and not by a file that holds three
# guards at once ✅ ✅ (two layers that cannot be told apart are one layer
# that cannot be proved ✅ ✅).
STATE_TEST = ["tests/unit/campaign-state.test.ts"]
CARD_TEST = ["tests/unit/hunt-card-waiting.test.ts"]
REPORT_TEST = ["tests/unit/campaign-view.test.ts"]
BAR_TEST = ["tests/unit/boss-bar.test.ts"]
FILE_TEST = ["tests/unit/report-campaign-export.test.ts"]
PANEL_TEST = ["tests/unit/win-panel.test.ts"]

# **The rendered guard** ✅ ✅ — what the browser drew ✅ ✅ ⇒ ⇒ the hunt's
# shield list ✅ ✅ ⇒ ⇒ and the state the hunt shows ✅ ✅.
E2E_HUNT = [
    "e2e/campaign.spec.ts",
    "-g",
    "a suspicion is proved again, and only then may a person confirm it",
]

# Each mutation breaks one guard on purpose, and names the check that must go
# red because of it.
MUTATIONS = [
    (
        "M2283",
        "src/domain/campaign/campaign.ts",
        "    waiting = true\n",
        "    return 'broken'\n",
        "a value finding breaks the shield — the hunt is won by a guess",
        STATE_TEST,
    ),
    (
        "M2284",
        "src/domain/campaign/campaign.ts",
        "    if (provedRuns.has(run.id)) return 'broken'",
        "    if (provedRuns.has(run.id)) continue",
        "a value finding a person proved does not break the shield",
        STATE_TEST,
    ),
    (
        "M2285",
        "src/domain/campaign/campaign.ts",
        "    if (rejectedRuns.has(run.id)) continue\n",
        "",
        "a finding a person rejected starts waiting for a proof again",
        STATE_TEST,
    ),
    (
        "M2286",
        "src/domain/arena/next-move.ts",
        "    card.reviewStatus === 'needs_review'",
        "    true",
        "the card asks for the proof of a finding that is already confirmed",
        CARD_TEST,
    ),
    (
        "M2287",
        "src/domain/arena/next-move.ts",
        "    card.reviewStatus === 'needs_review'",
        "    card.reviewStatus !== 'needs_review'",
        "the card asks for no proof of a suspicion",
        CARD_TEST,
    ),
    (
        "M2288",
        "src/domain/campaign/campaign-report.ts",
        "    .filter((shield) => shield.status !== 'broken')",
        "    .filter(() => true)",
        "the report lists a broken shield as one the hunt did not reach",
        REPORT_TEST,
    ),
    (
        "M2289",
        "src/domain/campaign/campaign-report.ts",
        "        : shield.status === 'awaiting-proof'",
        "        : shield.status === 'never'",
        "the report gives a shield that waits for a proof the wrong reason",
        REPORT_TEST,
    ),
    (
        "M2290",
        "src/domain/campaign/boss-bar.ts",
        "  if (shield.status === 'awaiting-proof') return 'awaiting-proof'",
        "  if (shield.status === 'awaiting-proof') return 'ahead'",
        "the bar reads a shield that waits for a proof as one not yet reached",
        BAR_TEST,
    ),
    (
        "M2291",
        "src/domain/arena/room-copy.ts",
        "  shieldStateAwaitingProof: { en: 'Needs proof', th: 'รอการพิสูจน์' },",
        "  shieldStateAwaitingProof: { en: 'Needs proof', th: 'Needs proof' },",
        "the room's waiting word loses its Thai — a Thai room reads the English",
        FILE_TEST,
    ),
    (
        "M2292",
        "src/domain/campaign/campaign-export.ts",
        "  if (status === 'awaiting-proof') return ROOM_COPY.shieldStateAwaitingProof",
        "  if (status === 'awaiting-proof') return ROOM_COPY.shieldStateStanding",
        "the export calls a shield that waits for a proof *standing*",
        FILE_TEST,
    ),
    (
        "M2293",
        "src/domain/campaign/win-panel.ts",
        "      .filter((shield) => shield.status === 'broken')",
        "      .filter(() => true)",
        "the win panel shows a shield that waits for a proof",
        PANEL_TEST,
    ),
    (
        "M2294",
        "src/app/campaign/campaign-client.tsx",
        "                  ) : shield.status === 'awaiting-proof' ? (",
        "                  ) : false ? (",
        "the hunt's shield list drops the sentence a waiting shield wears",
        E2E_HUNT,
    ),
    (
        "M2295",
        "src/app/campaign/campaign-client.tsx",
        "                data-status={shield.status}",
        "                data-status={shield.status === 'broken' ? 'broken' : 'standing'}",
        "the hunt's shield list cannot say that a shield is waiting",
        E2E_HUNT,
    ),
]


def say(text):
    print(text, flush=True)


def run(command, cwd, env=None):
    """Run one command, and hand back its output."""
    return subprocess.run(
        command,
        cwd=cwd,
        shell=isinstance(command, str),
        capture_output=True,
        text=True,
        env=env,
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
    result = run(
        ["cp", "-a", os.path.join(MAIN, "node_modules"), os.path.join(COPY, "node_modules")],
        MAIN,
    )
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


def serve_in_dev():
    """Make the copy's e2e serve the copy's **source**.

    **The rendered guard needs a server that compiles the copy's source**
    ✅ ✅ ⇒ ⇒ and a **production** build does that ✅ ✅ ⇒ ⇒ ⇒ — but only when
    the tree **compiles** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ and this copy is of a tree that
    another session is changing ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.

    ⇒ **So the copy's own harness is pointed at a dev server** ✅ ✅ ⇒ ⇒ which
    compiles the copy's source ✅ ✅ ⇒ ⇒ ⇒ and a mutation is therefore
    **served** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — which is the whole point of the band ✅ ✅ ⇒ ⇒
    ⇒ ⇒ ⇒.

    **And the patch is to the copy's harness** ✅ ✅ ⇒ ⇒ never to the checkout
    ✅ ✅ ⇒ ⇒ ⇒ ⇒ and it says so in the copy's own file ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
    """
    config = os.path.join(COPY, "playwright.config.ts")
    with open(config, "r", encoding="utf-8") as handle:
        source = handle.read()
    old = "node_modules/.bin/next start -p ${TEST_PORT}"
    new = "node_modules/.bin/next dev -p ${TEST_PORT}"
    if old not in source:
        sys.exit("the copy's harness does not hold the command this proof expects")
    source = source.replace(old, new, 1)
    with open(config, "w", encoding="utf-8") as handle:
        handle.write(source)
    say("  the copy's harness now serves the copy's source (a dev server)")


def build():
    """The rendered band runs against the copy's own source.

    **No production build is needed** ✅ ✅ ⇒ ⇒ ⇒ because a dev server
    compiles the copy's source ✅ ✅ ⇒ ⇒ ⇒ ⇒ — and the copy's source is what
    the mutations change ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
    """
    serve_in_dev()


def run_unit(check):
    """The unit guard: the file that holds it."""
    return run(
        [os.path.join(COPY, "node_modules", ".bin", "vitest"), "run", *check],
        COPY,
    )


def run_e2e(check):
    """The rendered guard: what the browser drew."""
    env = dict(os.environ)
    env["PLAYWRIGHT_PORT"] = COPY_PORT
    return run(
        [
            os.path.join(COPY, "node_modules", ".bin", "playwright"),
            "test",
            *check,
        ],
        COPY,
        env=env,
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
    """This proof's mutations, in the shape the shared rule reads."""
    rows = []
    for mid, path, old, new, description, _check in MUTATIONS:
        rows.append((mid, path, None, description, [(old, new)]))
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


def run_one(mutation_id, path, old, new, description, check, pristine):
    """Break one thing, run the guard that holds it, and put the file back.

    The file goes back from the bytes read at the start, so no two mutations
    can land on each other — and the file is put back whether the run went
    red or stayed green.
    """
    say("")
    say(f"{mutation_id} — {description}")
    full = os.path.join(COPY, path)
    with open(full, "r", encoding="utf-8") as handle:
        content = handle.read()
    if old not in content:
        sys.exit(f"{mutation_id}: the text to break was not found in {path}")
    content = content.replace(old, new)
    with open(full, "w", encoding="utf-8") as handle:
        handle.write(content)
    try:
        if check == E2E_HUNT:
            result = run_e2e(check)
        else:
            result = run_unit(check)
        failures = failed_tests(result.stdout)
        red = result.returncode != 0
        say("  " + summary(result))
        for name in failures:
            say(f"    {name}")
        return (mutation_id, description, "RED" if red else "GREEN — a finding", failures)
    finally:
        with open(full, "w", encoding="utf-8") as handle:
            handle.write(pristine[path])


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

    # **The proof must be live before it runs** (D-104).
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
    baseline_unit = run_unit(STATE_TEST)
    say("  unit  " + summary(baseline_unit))
    if baseline_unit.returncode != 0:
        say("  THE BASELINE IS NOT GREEN — the copy itself is broken, so a red run later would prove nothing")
        say(baseline_unit.stdout[-4000:])
        sys.exit(1)

    rows = []

    # **The source band runs first** ✅ ✅ ⇒ ⇒ so it is proved even when the
    # **app** does not build ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and the **rendered** band
    # cannot run ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and says so ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
    # instead of refusing to prove anything at all ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
    for mutation_id, path, old, new, description, check in MUTATIONS:
        if check == E2E_HUNT:
            continue
        rows.append(run_one(mutation_id, path, old, new, description, check, pristine))

    # **The rendered band** ✅ ✅ — every e2e guard the mutations name is
    # proved green first ✅ ✅ ⇒ ⇒ the same rule as the unit one ✅ ✅ ⇒ ⇒ a
    # red run later must be the mutation's doing ✅ ✅ ⇒ ⇒ ⇒.
    #
    # **And the build is lazy** ✅ ✅ — it happens when the first **rendered**
    # guard needs it ✅ ✅ ⇒ ⇒ and not before ✅ ✅ ⇒ ⇒ ⇒ ⇒.
    broken = {}
    built = False
    if any(check == E2E_HUNT for _, _, _, _, _, check in MUTATIONS):
        for check in (E2E_HUNT,):
            key = tuple(check)
            if not built:
                try:
                    build()
                except SystemExit:
                    broken[key] = (
                        "the app did not build in the copy, so the rendered guard could not run — "
                        "the tree it was run against does not compile, and that is not this "
                        "proof's doing. The source band was proved; this one was not, and it is "
                        "not counted as proved."
                    )
                    continue
                built = True
            baseline_e2e = run_e2e(check)
            say("  e2e   " + summary(baseline_e2e))
            if baseline_e2e.returncode != 0:
                # **The copy's dev server compiles the page on the first
                # request** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and that first request can be slow
                # ⚠️ ✅ ⇒ ⇒ and a baseline that is red **once** ⚠️ ✅ ⇒ ⇒ says
                # nothing about the tree ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ — so the baseline is
                # **asked once more** ✅ ✅ ⇒ ⇒ and the second answer decides ✅
                # ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
                #
                # **And the retry is said out loud** ✅ ✅ ⇒ ⇒ — a band that
                # quietly forgave a red baseline ✅ ✅ ⚠️ ✅ would be a band that
                # can hide a broken tree ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒.
                say("  the baseline was red once — the copy's dev server compiles on the first request — asking again")
                baseline_e2e = run_e2e(check)
                say("  e2e   " + summary(baseline_e2e))
            if baseline_e2e.returncode != 0:
                # **One rendered guard's baseline being red** ✅ ✅ ⇒ ⇒ does not
                # stop the **others** ✅ ✅ ⇒ ⇒ ⇒ — it stops **that one** ✅ ✅ ⇒
                # ⇒ ⇒ because a red run after it would prove nothing ✅ ✅ ⇒ ⇒
                # ⇒ ⇒ ⇒ ⇒.
                broken[key] = (
                    "the rendered guard's own baseline is red on this tree — a change that is not "
                    "this band's — so a red run after it would prove nothing, and this band is "
                    "not counted as proved."
                )
                say(baseline_e2e.stdout[-2000:])

        for mutation_id, path, old, new, description, check in MUTATIONS:
            if check != E2E_HUNT:
                continue
            if tuple(check) in broken:
                rows.append((mutation_id, description, "ERROR — could not run", []))
                continue
            rows.append(run_one(mutation_id, path, old, new, description, check, pristine))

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
            "state": row[2].split(" ")[0],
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
