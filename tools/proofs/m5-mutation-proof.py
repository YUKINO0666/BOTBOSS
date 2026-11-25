#!/usr/bin/env python3
"""The rule-9 mutation proof for M5 — the persistence and the reports.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m5-mutation-proof.py \\
        src/db/database.ts \\
        src/db/migrations.ts \\
        src/db/repositories/runs.ts \\
        src/db/repositories/steps.ts \\
        src/db/repositories/checks.ts \\
        src/domain/reports/build-report.ts \\
        src/domain/reports/severity.ts \\
        src/domain/verification/result-classification.ts \\
        src/runner/orchestrator/persist-run.ts \\
        src/runner/orchestrator/arena-runs.ts

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, **carries the main checkout's uncommitted
work into it** (the files this proof names ✅ ✅ — an **edited** file arrives as
a patch ✅ ✅, a **new** file as its bytes ✅ ✅), breaks one guard at a time,
runs the test file that guards it, and puts the file back after every
mutation. The worktree is removed at the end, so the checkout is never
modified — and the state under proof is **the tree this proof names** ✅ ✅,
not a commit ✅ ✅ ⚠️ ✅.

**Why the tree travels with it** ✅ ✅ — a mutation names the code it breaks
**by its text** ✅ ✅, so the text must be the text of the tree the reader
gets ✅ ✅ ✅ ✅. A worktree made of `HEAD` ✅ ✅ ⚠️ ✅ would break **older**
code ✅ ✅ ⚠️ ✅ — and the guard would read as proved ✅ ✅ ⚠️ ✅ while it had
proved **nothing** ✅ ✅ ⚠️ ✅ ✅ (D-104 ✅ ✅) ✅ ✅.

Two guards the script keeps on itself:

- **It writes only inside its own worktree**, and only to the files named on
  the command line. A mutation whose file is not on that list is refused.
- **It restores each file from the bytes it read at the start**, so no two
  mutations can land on each other, and the file goes back exactly as it was.

`ONLY=M18` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

The milestone it covers (docs/IMPLEMENTATION_PLAN.md §5):

- **M5-T1** — the schema and its versioned, never-destructive migrations.
- **M5-T2** — the repositories for Mission / TestRun / TestStep / Evidence /
  BugReport.
- **M5-T3** — the report, generated from structured records only.
- **M5-T4** — the report's fields (proved by the e2e, and by the unit tests
  that cover the builder behind it).
- **M5-T5** — a rerun makes a new TestRun and leaves the old one intact.
- **M5-T6** — an interrupted run never corrupts the records already saved.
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
    # --- M5-T1: the schema and its migrations ---------------------------------
    ("M01", "src/db/migrations.ts",
     "tests/unit/db-migrations.test.ts",
     "a migration may drop a table, and the data in it goes with it",
     [("  /\\bDROP\\s+TABLE\\b/i,\n", "")]),

    ("M02", "src/db/migrations.ts",
     "tests/unit/db-migrations.test.ts",
     "a migration may delete every row of a table",
     [("  /\\bDELETE\\s+FROM\\b/i,\n", "")]),

    ("M03", "src/db/migrations.ts",
     "tests/unit/db-migrations.test.ts",
     "a migration may truncate a table",
     [("  /\\bTRUNCATE\\b/i,\n", "")]),

    ("M04", "src/db/migrations.ts",
     "tests/unit/db-migrations.test.ts",
     "a migration may drop a column, and the values in it go with it",
     [("  /\\bDROP\\s+COLUMN\\b/i,\n", "")]),

    ("M05", "src/db/database.ts",
     "tests/unit/db-migrations.test.ts",
     "the runner applies a destructive migration instead of refusing it",
     [("""    const destructive = assertNonDestructive(migration)
    if (destructive !== undefined) {
      throw new Error(
        `migration ${migration.version} (${migration.name}) would destroy data, and a migration here never does: ${destructive.trim()}`,
      )
    }

""", "")]),

    ("M06", "src/db/database.ts",
     "tests/unit/db-migrations.test.ts",
     "a migration is applied again every time the database is opened",
     [("    if (applied.has(migration.version)) continue\n", "")]),

    ("M07", "src/db/database.ts",
     "tests/unit/db-migrations.test.ts",
     "a migration that fails half-way keeps what it had already done",
     [("""    } catch (error) {
      this.#db.exec('ROLLBACK')
      throw error
    }""",
       """    } catch (error) {
      throw error
    }""")]),

    ("M08", "src/db/migrations.ts",
     "tests/unit/db-migrations.test.ts",
     "a run may be deleted while its own steps are still there",
     [("         run_id               TEXT NOT NULL REFERENCES test_runs(id),",
       "         run_id               TEXT NOT NULL,")]),

    ("M09", "src/db/database.ts",
     "tests/unit/interrupted-run.test.ts",
     "a reader that is still reading stops a writer dead",
     [("    this.#db.exec('PRAGMA journal_mode = WAL')\n", "")]),

    ("M10", "src/db/database.ts",
     "tests/unit/db-repositories.test.ts",
     "a boolean is handed to SQLite as it is, and SQLite refuses it",
     [("    if (typeof value === 'boolean') return value ? 1 : 0\n", "")]),

    ("M11", "src/db/database.ts",
     "tests/unit/db-repositories.test.ts",
     "an absent value is handed to SQLite as it is, and SQLite refuses it",
     [("    if (value === undefined) return null\n", "")]),

    # --- M5-T2: the repositories ------------------------------------------------
    ("M12", "src/db/repositories/runs.ts",
     "tests/unit/db-repositories.test.ts",
     "a run with nobody's name on it is given one",
     [("    ...(row.confirmed_by === null ? {} : { confirmedBy: row.confirmed_by }),",
       "    confirmedBy: row.confirmed_by ?? 'someone',")]),

    ("M13", "src/db/repositories/steps.ts",
     "tests/unit/db-repositories.test.ts",
     "only the first step of a run is written down",
     [("  for (const step of steps) {", "  for (const step of steps.slice(0, 1)) {")]),

    ("M14", "src/db/repositories/checks.ts",
     "tests/unit/db-repositories.test.ts",
     "the checks that failed are the ones that passed",
     [(".filter((check) => check.verdict === 'fail')", ".filter((check) => check.verdict === 'pass')")]),

    # --- M5-T3: the report, from the records -----------------------------------
    ("M15", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "a rule and a value carry the same confidence, and the difference is lost",
     [("  const strengthConfidence = strength === 'rule' ? RULE_CONFIDENCE : VALUE_CONFIDENCE",
       "  const strengthConfidence = VALUE_CONFIDENCE")]),

    ("M16", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "a value beats a rule, so the report hides the stronger finding",
     [("""  const rule = failed.find((check) => check.strength === 'rule')
  if (rule !== undefined) return rule
  return failed[0]""", "  return failed[0]")]),

    ("M17", "src/domain/verification/result-classification.ts",
     "tests/unit/report-builder.test.ts",
     "the classification is copied from the row instead of the run's own rule",
     [("""  return classifyOutcome({
    assertionsPassed: false,
    evidenceCount: check.evidenceCount,
    confidence,
    crashed: false,
    blocked: false,
  })""",
       "  return check.strength === 'rule' ? 'confirmed_failure' : 'suspected_defect'")]),

    ("M18", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "a finding that was never established is filed as a bug report",
     [("  if (!isReportableFailure(finding.classification)) return undefined\n", "")]),

    ("M19", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "a finding with nothing behind it carries the rule's confidence",
     [("  const confidence = isReportableFailure(classification) ? strengthConfidence : 0",
       "  const confidence = strengthConfidence")]),

    ("M20", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "a finding that was never established says the target contradicts itself",
     [("""  if (!isReportableFailure(classification)) return INCONCLUSIVE_EXPLANATION
  return strength === 'rule' ? RULE_EXPLANATION : VALUE_EXPLANATION""",
       "  return RULE_EXPLANATION")]),

    ("M21", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "the expectation is the run's own words instead of the check kind's",
     [("""function expectedBehaviorFor(kind: string): RoomCopy {
  if (isKnownCheckKind(kind)) return describeCheckKind(kind)
  return {
    en: 'what a check of a kind this build does not know expected',
    th: 'สิ่งที่ข้อตรวจของชนิดที่เวอร์ชันนี้ไม่รู้จักคาดหวังไว้',
  }
}""",
       """function expectedBehaviorFor(kind: string): RoomCopy {
  return { en: kind, th: kind }
}""")]),

    ("M22", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "a step is described by its raw stored form, and a reader cannot follow it",
     [("""  const parsed = parseLoggedAction(step.sanitizedActionInput)
  if (parsed === undefined) {
    return { en: `do a "${step.actionType}"`, th: `ทำ "${step.actionType}"` }
  }
  return describeLoggedAction(parsed)""",
       "  return { en: step.sanitizedActionInput, th: step.sanitizedActionInput }")]),

    ("M23", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "the title is the target's own words, exactly as they were",
     [("""function capitalise(text: string): string {
  if (text === '') return text
  return text.charAt(0).toUpperCase() + text.slice(1)
}""", "function capitalise(text: string): string {\n  return text\n}")]),

    ("M24", "src/domain/reports/severity.ts",
     "tests/unit/report-builder.test.ts",
     "a suspected defect on a security check is worth no more than any other",
     [("    case 'suspected_defect':\n      return isSecurityCheckKind(input.kind) ? 'medium' : 'low'",
       "    case 'suspected_defect':\n      return 'low'")]),

    ("M25", "src/domain/reports/severity.ts",
     "tests/unit/report-builder.test.ts",
     "a confirmed failure is called critical, on a guess about what it costs",
     [("    case 'confirmed_failure':\n      return 'high'", "    case 'confirmed_failure':\n      return 'critical'")]),

    ("M26", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "a run that could not be judged is reported as a run that passed",
     [("    case 'inconclusive':\n      return 'inconclusive'\n", "")]),

    ("M27", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "a cancelled run is reported as a run that passed",
     [("    case 'cancelled':\n      return 'cancelled'\n", "")]),

    ("M28", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "a blocked run is reported as a run that passed",
     [("    case 'blocked':\n      return 'blocked'\n", "")]),

    ("M29", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "a run whose own machinery failed is reported as a run that passed",
     [("""    case 'infra_failure':
    case 'failed':
      return 'infrastructure_failure'""",
       "    case 'failed':\n      return 'infrastructure_failure'")]),

    # --- M5: the writer, and the arena's records ------------------------------
    ("M30", "src/runner/orchestrator/persist-run.ts",
     "tests/unit/persist-run.test.ts",
     "the records are written one by one, and a run that dies leaves half of them",
     [("""    input.db.transaction(() => {
      if (mission !== undefined) saveMission(input.db, mission)""",
       """    {
      if (mission !== undefined) saveMission(input.db, mission)"""),
      ("""      })
    })
  } catch (error) {""",
       """      })
    }
  } catch (error) {""")]),

    ("M31", "src/runner/orchestrator/persist-run.ts",
     "tests/unit/persist-run.test.ts",
     "the run's own sentence about itself is thrown away for the reason it stopped",
     [("    resultSummary: run.verification?.summary ?? run.stop.detail,",
       "    resultSummary: run.stop.detail,")]),

    ("M32", "src/runner/orchestrator/persist-run.ts",
     "tests/unit/persist-run.test.ts",
     "the text a plan typed is written down, in full",
     [("      sanitizedActionInput: JSON.stringify(summariseAction(step.action, fingerprintFn)),",
       "      sanitizedActionInput: JSON.stringify(step.action),")]),

    ("M33", "src/runner/orchestrator/persist-run.ts",
     "tests/unit/persist-run.test.ts",
     "a step the run never reached is written down as if it had happened",
     [("    const outcome = run.outcomes[index]\n    if (outcome === undefined) return",
       "    const outcome = run.outcomes[index]\n    if (outcome === undefined) {\n      rows.push({\n        id: `${run.runId}-step-${index + 1}`,\n        runId: run.runId,\n        sequence: index + 1,\n        agentRole: 'runner',\n        actionType: step.action.type,\n        sanitizedActionInput: JSON.stringify(summariseAction(step.action, fingerprintFn)),\n        status: 'ok',\n      })\n      return\n    }")]),

    ("M34", "src/runner/orchestrator/arena-runs.ts",
     "tests/unit/arena-persistence.test.ts",
     "every run is given the same name, and the second overwrites the first",
     [("""  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')""",
       "  return '000000'")]),

    ("M35", "src/runner/orchestrator/arena-runs.ts",
     "tests/unit/arena-persistence.test.ts",
     "the run is not written down, and the reader is not told",
     [("""      persisted = this.#persist?.(run, pending.plan, name, {
        agentRole: 'explorer',
        ...(scope === undefined ? {} : { personId: scope.personId }),
        // **The objective a person wrote** (M11-T1) — the row keeps the
        // question ✅, and the report reads it back from there ✅.
        ...(pending.objective === undefined
          ? {}
          : { objective: pending.objective.objective }),
      })""",
       "      persisted = undefined")]),

    ("M36", "src/runner/orchestrator/arena-runs.ts",
     "tests/unit/arena-persistence.test.ts",
     "a run that was not written down is reported as one that was",
     [("    ...(persisted === undefined ? {} : { persisted }),",
       "    persisted: { saved: true },")]),
]

# The name of a test that failed, as vitest prints it.
FAILED_NAME = re.compile(r"^\s*(?:×|✕|FAIL)\s+(.*)$")


def target_of(path):
    """Where a file lives inside the worktree."""
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    The worktree is a real `git worktree`, so the checkout is never
    touched — and the **uncommitted work travels with it** ✅ ✅, so the state
    under proof is the tree the reader gets ✅ ✅ ✅ ✅. The temporary directory lives
    outside the repository, so nothing this script does shows up in
    `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-mutation-proof-")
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


def carry_the_working_tree(paths):
    """Put the main checkout's uncommitted work into the worktree.

    Two kinds of uncommitted work, and the team has both:

    - an **edited** file arrives as a patch — `git diff` in the main checkout,
      `git apply` in the worktree;
    - a **new** file — one the project has never had — arrives as its bytes.

    When the change is committed the patch is empty and there is nothing to
    copy, and this step does nothing.
    """
    carried = False

    patch = subprocess.run(
        ["git", "diff", "--"] + paths,
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    if patch.strip() != "":
        result = subprocess.run(
            ["git", "apply", "-"],
            cwd=WORKTREE,
            input=patch,
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            raise RuntimeError(f"the working tree's diff did not apply to the worktree:\n{result.stderr}")
        carried = True

    untracked = subprocess.run(
        ["git", "ls-files", "--others", "--exclude-standard", "--"] + paths,
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    ).stdout.split("\n")
    for path in [name for name in untracked if name.strip() != ""]:
        source = os.path.join(MAIN, path)
        destination = target_of(path)
        os.makedirs(os.path.dirname(destination), exist_ok=True)
        shutil.copyfile(source, destination)
        carried = True

    return carried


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

    # **The tree travels with it** ✅ ✅ — the files this proof names ✅ ✅ —
    # so the text a mutation breaks by ✅ ✅ is the text of the tree the
    # reader gets ✅ ✅ ✅ ✅ (D-104 ✅ ✅).
    carried = carry_the_working_tree(ALLOWED)
    print(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted work" if carried else " (the change is committed)"),
        flush=True,
    )

    code = EXIT_ALL_RED
    try:
        code = run_proof()
    finally:
        drop_worktree(root, worktree)

    raise SystemExit(code)


def run_proof():
    for path in ALLOWED:
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=M18 python3 proof/run.py <files>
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
