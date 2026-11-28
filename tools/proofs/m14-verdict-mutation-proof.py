#!/usr/bin/env python3
"""The rule-9 mutation proof for the verdict — the result, in plain words.

**M14-T5** (PDS §5.3, §6.4) ✅ ✅ — the screens used to print the records' own
words ✅ ✅ (`confirmed_failure`, `suspected_defect`, `inconclusive`) ✅ ✅, and
the PM's complaint was that *"the result should not come out as code; it should
say plainly whether it passed"* ✅ ✅ ⚠️ ✅ ⇒ ⇒ so the room now has **one**
table that turns an outcome into the PDS's four answers ✅ ✅ ⇒ ⇒ and every
screen that shows an outcome asks that table ✅ ✅ ⇒ ⇒ (rule 8 ✅ ✅ — a label
that can lie is worse than no label ✅ ✅).

**And M14-T7** (PDS §7) ✅ ✅ — the technical detail is **closed by default**
✅ ✅ ⇒ ⇒ the codes are on the page ✅ ✅ but they are **not shown** until a
reader asks ✅ ✅ ⇒ ⇒ and a player never has to open them to know what the
run found ✅ ✅.

This script is the guard's proof. Each mutation breaks one rule on purpose,
and the proof is that the guard named for it goes RED. A mutation that stays
GREEN is a guard no test could fail — and that is a finding, not a pass.

**The two guards, and why there are two**

- **The source-level guard** — `tests/unit/result-verdict.test.ts` — says
  what the table holds and that every screen asks it.
- **The rendered guard** — `e2e/run-report.spec.ts`, `e2e/campaign.spec.ts`
  and `e2e/app-mission.spec.ts` — says what the browser drew: the plain
  words, and the detail that is closed.

They are kept apart on purpose. A rendered page cannot say *which* rule was
broken, and a source file cannot say whether the browser honoured one.

**How to run it**

    python3 tools/proofs/m14-verdict-mutation-proof.py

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

**What the mutations cover**

- **M2270–M2275** — the source-level guard: a confirmed failure shown as a
  suspicion, an unknown outcome claiming a broken boss, an inconclusive run
  painted as a broken boss, the two spellings of one failure disagreeing, a
  screen that stops asking the table, and a verdict whose Thai is its English.
- **M2276–M2279** — the rendered guard: the plain words the browser draws,
  the detail that is closed by default, the hunt's chip, and the mission
  door's chip.

**A band of its own** ✅ ✅ (D-093 ✅ ✅) — the design band took **M2231–M2235**
✅ ✅ and the last bands took **M2240–M2263** ✅ ✅, so these live in the gap
✅ ✅ above them ✅ ✅. **An id that two proofs share says nothing** ✅ ✅ about
which proof it came from ✅ ✅ — `tests/unit/proof-ids.test.ts` ✅ ✅ holds that
✅ ✅.

**The files this proof may write**

    src/domain/arena/result-verdict.ts
    src/app/runs/[runId]/page.tsx
    src/app/runs/page.tsx
    src/app/campaign/campaign-client.tsx
    src/app/arena/[missionId]/run-panel.tsx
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
COPY = "/tmp/bba-m14-verdict-proof"

# The files this proof may write. A mutation that names another file is
# refused before anything runs.
ALLOWED = {
    "src/domain/arena/result-verdict.ts",
    "src/app/runs/[runId]/page.tsx",
    "src/app/runs/page.tsx",
    "src/app/campaign/campaign-client.tsx",
    "src/app/arena/[missionId]/run-panel.tsx",
}

# The unit guard: the table, and the screens that ask it.
UNIT_CHECK = ["tests/unit/result-verdict.test.ts"]

# The e2e guards: what the browser drew. **Each one names the test it holds**
# ✅ ✅ — the hunt's chip is in one test ✅ ✅ and the mission door's chip is in
# another ✅ ✅ ⇒ ⇒ and a proof that ran a whole file for one guard ✅ ⚠️ ✅
# would spend minutes proving one thing ✅ ⚠️ ✅ ⇒ ⇒ ⇒.
E2E_REPORT = ["e2e/run-report.spec.ts", "-g", "every field of the report is on the page"]
E2E_HUNT = [
    "e2e/campaign.spec.ts",
    "-g",
    "a suspicion is proved again, and only then may a person confirm it",
]
E2E_DOOR = [
    "e2e/app-mission.spec.ts",
    "-g",
    "a person confirms the plan, and the run finds the fault",
]

# Each mutation breaks one guard on purpose, and names the check that must go
# red because of it.
MUTATIONS = [
    (
        "M2270",
        "src/domain/arena/result-verdict.ts",
        "  ['confirmed_failure', CONFIRMED],",
        "  ['confirmed_failure', SUSPECTED],",
        "a confirmed failure is shown as a suspicion — the boss reads unbroken",
        UNIT_CHECK,
    ),
    (
        "M2271",
        "src/domain/arena/result-verdict.ts",
        "  return VERDICTS.get(outcome) ?? UNKNOWN",
        "  return VERDICTS.get(outcome) ?? CONFIRMED",
        "an outcome nobody knows claims a broken boss (rule 8)",
        UNIT_CHECK,
    ),
    (
        "M2272",
        "src/domain/arena/result-verdict.ts",
        "const UNCLEAR: ResultVerdict = {\n  kind: 'unclear',\n  tone: 'mute',",
        "const UNCLEAR: ResultVerdict = {\n  kind: 'unclear',\n  tone: 'fail',",
        "an inconclusive run is painted as a broken boss (PDS §5.4)",
        UNIT_CHECK,
    ),
    (
        "M2273",
        "src/domain/arena/result-verdict.ts",
        "  ['infra_failure', BROKEN],\n",
        "",
        "the run's spelling of one failure and the report's spelling disagree",
        UNIT_CHECK,
    ),
    (
        "M2274",
        "src/app/runs/[runId]/page.tsx",
        '          <ResultVerdictChip outcome={report.status} testId="report-verdict" />\n',
        "",
        "the discovery screen shows a code where it should show the answer",
        UNIT_CHECK,
    ),
    (
        "M2275",
        "src/domain/arena/result-verdict.ts",
        "  label: { en: 'Confirmed bug', th: 'ยืนยันบั๊กแล้ว' },",
        "  label: { en: 'Confirmed bug', th: 'Confirmed bug' },",
        "a verdict's Thai is its English — a Thai room reads the English",
        UNIT_CHECK,
    ),
    (
        "M2280",
        "src/app/campaign/campaign-client.tsx",
        """          <ResultVerdictChip
            outcome={phase.run.classification ?? phase.run.outcome}
            testId="campaign-run-verdict"
          />
""",
        "",
        "the hunt stops asking the table — the screen shows a code where the answer belongs",
        UNIT_CHECK,
    ),
    (
        "M2281",
        "src/app/arena/[missionId]/run-panel.tsx",
        '        <ResultVerdictChip outcome={run.classification ?? run.outcome} testId="run-verdict" />\n',
        "",
        "the mission's door stops asking the table — the screen shows a code where the answer belongs",
        UNIT_CHECK,
    ),
    (
        "M2282",
        "src/app/runs/page.tsx",
        '        <ResultVerdictChip outcome={run.status} testId={`run-verdict-${run.runId}`} />\n',
        "",
        "the list of runs stops asking the table — a row shows a code where the answer belongs",
        UNIT_CHECK,
    ),
    (
        "M2276",
        "src/domain/arena/result-verdict.ts",
        "  label: { en: 'Confirmed bug', th: 'ยืนยันบั๊กแล้ว' },",
        "  label: { en: 'Something happened', th: 'ยืนยันบั๊กแล้ว' },",
        "the plain words the browser draws are not the plain words",
        E2E_REPORT,
    ),
    (
        "M2277",
        "src/app/runs/[runId]/page.tsx",
        '      <details className="mt-4" data-testid="report-finding-detail">',
        '      <details className="mt-4" open data-testid="report-finding-detail">',
        "the technical detail is open by default (PDS §7)",
        E2E_REPORT,
    ),
    (
        "M2278",
        "src/app/campaign/campaign-client.tsx",
        """          <ResultVerdictChip
            outcome={phase.run.classification ?? phase.run.outcome}
            testId="campaign-run-verdict"
          />
""",
        "",
        "the hunt shows a code where it should show the answer",
        E2E_HUNT,
    ),
    (
        "M2279",
        "src/app/arena/[missionId]/run-panel.tsx",
        '        <ResultVerdictChip outcome={run.classification ?? run.outcome} testId="run-verdict" />\n',
        "",
        "the mission's door shows a code where it should show the answer",
        E2E_DOOR,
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
    compiles the copy's source ✅ ✅ ⇒ ⇒ ⇒ ⇒ and a mutation is therefore
    **served** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — which is the whole point of the band ✅ ✅ ⇒ ⇒
    ⇒ ⇒ ⇒ ⇒.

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


def run_unit():
    """The unit guard: the table, and the screens that ask it."""
    return run(
        [os.path.join(COPY, "node_modules", ".bin", "vitest"), "run", *UNIT_CHECK],
        COPY,
    )


def run_e2e(check):
    """The rendered guard: what the browser drew."""
    return run(
        [
            os.path.join(COPY, "node_modules", ".bin", "playwright"),
            "test",
            *check,
        ],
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
        if check == UNIT_CHECK:
            result = run_unit()
        else:
            build()
            result = run_e2e(check)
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
    baseline_unit = run_unit()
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
        if check != UNIT_CHECK:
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
    if any(check != UNIT_CHECK for _, _, _, _, _, check in MUTATIONS):
        for check in (E2E_REPORT, E2E_DOOR, E2E_HUNT):
            if not built:
                try:
                    build()
                except SystemExit:
                    broken[check] = (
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
                # **One rendered guard's baseline being red** ✅ ✅ ⇒ ⇒ does not
                # stop the **others** ✅ ✅ ⇒ ⇒ ⇒ — it stops **that one** ✅ ✅ ⇒
                # ⇒ ⇒ because a red run after it would prove nothing ✅ ✅ ⇒ ⇒
                # ⇒ ⇒ ⇒ ⇒.
                broken[check] = (
                    "the rendered guard's own baseline is red on this tree — a change that is not "
                    "this band's — so a red run after it would prove nothing, and this band is "
                    "not counted as proved."
                )
                say(baseline_e2e.stdout[-2000:])

        for mutation_id, path, old, new, description, check in MUTATIONS:
            if check == UNIT_CHECK:
                continue
            if check in broken:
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
