#!/usr/bin/env python3
"""The rule-9 mutation proof for M7 — the agent team.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m7-mutation-proof.py \\
        src/domain/arena/agent-role.ts \\
        src/domain/arena/squad-state.ts \\
        src/domain/arena/team-order.ts \\
        src/db/migrations.ts \\
        src/db/read-team.ts \\
        src/db/repositories/campaigns.ts \\
        src/db/repositories/runs.ts \\
        src/domain/plans/plan-view.ts \\
        src/domain/reports/records.ts \\
        src/domain/reports/team-report.ts \\
        src/domain/reports/vocabulary.ts \\
        src/runner/orchestrator/arena-runs.ts \\
        src/runner/orchestrator/arena-suggestions.ts \\
        src/runner/orchestrator/persist-run.ts \\
        src/runner/orchestrator/run-progress.ts \\
        tests/unit/m7-team.test.ts \\
        tests/unit/m7-team-report.test.ts

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

Three guards the script keeps on itself:

- **It writes only inside its own worktree**, and only to the files named on
  the command line. A mutation whose file is not on that list is refused.
- **It restores each file from the bytes it read at the start**, so no two
  mutations can land on each other, and the file goes back exactly as it was.
- **It never writes to the checkout it was run from**, at all.

**The one thing this proof does differently, and why.**

The other proofs run against a **commit**: the worktree is made from `HEAD`,
so the state under proof is a commit and nothing else. This one runs against
**`HEAD` plus the working tree's uncommitted work** — because the team was
built on 2026-11-01 and has not been committed yet, and a proof of a state
that does not exist would prove nothing.

The uncommitted work arrives two ways, and both are needed:

- a **tracked** file that has been edited arrives as a patch (`git diff` in
  the main checkout, `git apply` in the worktree);
- an **untracked** file — a file the project has never had — arrives as its
  bytes, copied across.

The second way is new here: `src/domain/arena/agent-role.ts`,
`src/domain/arena/team-order.ts`, `src/domain/reports/team-report.ts`,
`src/db/read-team.ts` and the two M7 test files did not exist at `HEAD`, and
a worktree of `HEAD` alone does not have them — so the proof would have run
against a project that has no team in it. When the change **is** committed,
the patch is empty and the copies are no-ops, and the proof behaves exactly
like the others, with no change to the script.

`ONLY=M701` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

**What this proof does not prove, and why.**

`endRun` also drops the screen's entry when the run that was on it is over.
That is **housekeeping, not a guard**: the scope is a small, fixed set of
keys, so the map cannot grow without bound, and a pointer to a finished run
answers nothing — the run itself is gone from the registry, so `runInFlight`
on that scope is `undefined` either way. There is no observable difference
between the two states, so there is no mutation that could show the cleanup
breaking. The two parts of `endRun` that **are** observable — the run
leaving the registry, and a run that ends not taking the screen from the run
that is happening now — are both proved below.

The milestone it covers (docs/IMPLEMENTATION_PLAN.md §5):

- **M7-T1** — a run carries the agent it belongs to, and the team it is in.
- **M7-T2** — the team's two runs, one after the other; the shop is one world.
- **M7-T3** — the panel reads the team, and the second run keeps the first.
- **M7-T4** — the team is a function of the stored rows.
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
    # --- M7-T1: the agent a run belongs to -------------------------------------
    ("M701", "src/runner/orchestrator/persist-run.ts",
     "tests/unit/m7-team.test.ts",
     "the agent is dropped from the run’s own row",
     [("    ...(input.agentRole === undefined ? {} : { agentRole: input.agentRole }),\n", "")]),

    ("M702", "src/runner/orchestrator/persist-run.ts",
     "tests/unit/m7-team.test.ts",
     "the team is dropped from the run’s own row",
     [("    ...(input.teamId === undefined ? {} : { teamId: input.teamId }),\n", "")]),

    ("M703", "src/db/repositories/runs.ts",
     "tests/unit/m7-team.test.ts",
     "the reader forgets which agent a run belonged to",
     [("    ...(row.agent_role === null ? {} : { agentRole: row.agent_role }),\n", "")]),

    ("M704", "src/db/repositories/runs.ts",
     "tests/unit/m7-team.test.ts",
     "the reader forgets which team a run was in",
     [("    ...(row.team_id === null ? {} : { teamId: row.team_id }),\n", "")]),

    ("M705", "src/db/repositories/runs.ts",
     "tests/unit/m7-team.test.ts",
     "the team is read from the parent link instead of the team’s own column",
     [("    `SELECT * FROM test_runs WHERE (id = ? OR team_id = ?) AND ${where.sql} ORDER BY started_at, id`,",
       "    `SELECT * FROM test_runs WHERE (id = ? OR parent_run_id = ?) AND ${where.sql} ORDER BY started_at, id`,")]),

    ("M706", "src/db/repositories/runs.ts",
     "tests/unit/m7-team.test.ts",
     "the root of the team is looked up in the wrong column",
     [("  const root = row?.team_id ?? runId", "  const root = runId")]),

    ("M707", "src/db/migrations.ts",
     "tests/unit/m7-team.test.ts",
     "the migration that gives a run its team is never applied",
     [("      `ALTER TABLE test_runs ADD COLUMN team_id TEXT`,\n", "")]),

    ("M738", "src/domain/arena/agent-role.ts",
     "tests/unit/m7-team-report.test.ts",
     "an agent nobody knows is guessed at",
     [("  if (isAgentRole(value)) return AGENT_NAMES[value]\n  return value",
       "  if (isAgentRole(value)) return AGENT_NAMES[value]\n  return 'Explorer'")]),

    # --- M7-T2: the order of the team's runs -----------------------------------
    ("M708", "src/domain/arena/team-order.ts",
     "tests/unit/m7-team.test.ts",
     "the run a suggestion follows may be forgotten",
     [("  if (!facts.parentKnown) {", "  if (false) {")]),

    ("M709", "src/domain/arena/team-order.ts",
     "tests/unit/m7-team.test.ts",
     "the run a suggestion follows may still be going",
     [("  if (facts.parentRunning) {", "  if (false) {")]),

    ("M710", "src/domain/arena/team-order.ts",
     "tests/unit/m7-team.test.ts",
     "the shop may be entered twice",
     [("  if (facts.anotherInFlight) {", "  if (false) {")]),

    ("M711", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/m7-team.test.ts",
     "the follow-up does not ask whether the run it follows is still going",
     [("      parentRunning: isRunInFlight(pending.parentRunId),", "      parentRunning: false,")]),

    ("M712", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/m7-team.test.ts",
     "the follow-up does not ask whether the shop is free",
     [("      anotherInFlight: runInFlight(shopScope) !== undefined,",
       "      anotherInFlight: false,")]),

    ("M713", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/m7-team.test.ts",
     "the follow-up does not ask whether the run it follows is still on the server",
     [("      parentKnown:\n        findRunRecord(pending.parentRunId, this.#now(), scope ?? unownedScope()) !== undefined,",
       "      parentKnown: true,")]),

    ("M714", "src/runner/orchestrator/arena-runs.ts",
     "tests/unit/m7-team.test.ts",
     "the first run does not ask whether the shop is free",
     [("    const shop = judgeShopFree({ anotherInFlight: runInFlight(shopScope) !== undefined })",
       "    const shop = judgeShopFree({ anotherInFlight: false })")]),

    ("M715", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/m7-team.test.ts",
     "the follow-up does not say which agent it is",
     [("      agentRole: pending.origin,\n", "")]),

    ("M716", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/m7-team.test.ts",
     "the follow-up does not say which team it is in",
     [("      teamId: pending.parentRunId,\n", "")]),

    ("M717", "src/db/repositories/campaigns.ts",
     "tests/unit/m7-team.test.ts",
     "the campaign’s pool counts what was spent but not what is held",
     [("      WHERE id = ? AND ${where.sql} AND actions_used + actions_reserved + ? <= action_budget`,",
       "      WHERE id = ? AND ${where.sql} AND actions_used + ? <= action_budget`,")]),

    # --- M7-T3: the panel reads the team ---------------------------------------
    ("M718", "src/runner/orchestrator/run-progress.ts",
     "tests/unit/m7-team.test.ts",
     "the runs are keyed by the screen, so the second overwrites the first",
     [("  live.set(run.runId, { scope, run, actions: [], console: [] })",
       "  live.set(scope, { scope, run, actions: [], console: [] })")]),

    ("M719", "src/runner/orchestrator/run-progress.ts",
     "tests/unit/m7-team.test.ts",
     "a run that ends takes the screen from the run that is happening now",
     [("    if (watchingRunId === runId) watching.delete(scope)", "    watching.delete(scope)")]),

    ("M720", "src/runner/orchestrator/run-progress.ts",
     "tests/unit/m7-team.test.ts",
     "a run that ends is still in flight",
     [("export function endRun(runId: string): void {\n  live.delete(runId)",
       "export function endRun(runId: string): void {\n  // the run is still in flight")]),

    ("M721", "src/runner/orchestrator/run-progress.ts",
     "tests/unit/m7-team.test.ts",
     "a run is never in flight by name",
     [("export function isRunInFlight(runId: string): boolean {\n  return live.has(runId)",
       "export function isRunInFlight(runId: string): boolean {\n  return false")]),

    ("M722", "src/domain/arena/squad-state.ts",
     "tests/unit/m7-team.test.ts",
     "the Chaos Tester’s card describes the team, not its own run",
     [("      const agent = agentOf(input, 'chaos')\n      if (agent !== undefined) return chaosWords(agent)",
       "      const agent = agentOf(input, 'chaos')\n      if (agent !== undefined && false) return chaosWords(agent)")]),

    ("M723", "src/domain/arena/squad-state.ts",
     "tests/unit/m7-team.test.ts",
     "the Explorer’s card describes the team, not its own run",
     [("      const agent = agentOf(input, 'explorer')\n      if (agent !== undefined) return explorerWords(agent)",
       "      const agent = agentOf(input, 'explorer')\n      if (agent !== undefined && false) return explorerWords(agent)")]),

    ("M724", "src/domain/arena/squad-state.ts",
     "tests/unit/m7-team.test.ts",
     "the Verifier judges one run, not the team’s checks",
     [("          if (team !== undefined && team.length > 1) {",
       "          if (team !== undefined && team.length > 99) {")]),

    ("M725", "src/domain/arena/squad-state.ts",
     "tests/unit/m7-team.test.ts",
     "an agent that ran twice is shown as one run",
     [("      if (runs > 1) {\n        return {\n          en: `Performed ${actions} actions in the browser, across ${runs} runs`,",
       "      if (runs > 99) {\n        return {\n          en: `Performed ${actions} actions in the browser, across ${runs} runs`,")]),

    ("M726", "src/domain/arena/squad-state.ts",
     "tests/unit/m7-team.test.ts",
     "the Chaos Tester is shown as done before it has run",
     [("      if (input.agents !== undefined) return 'idle'", "      if (input.agents !== undefined) return 'done'")]),

    ("M727", "src/domain/arena/squad-state.ts",
     "tests/unit/m7-team.test.ts",
     "the Chaos Tester does not say what it is waiting for",
     [("          en: 'Waiting for the Explorer to finish, so there is something to push at',",
       "          en: 'Idle — there is nothing to push at',")]),

    # --- M7-T4: the team is a function of the stored rows -----------------------
    ("M728", "src/domain/reports/team-report.ts",
     "tests/unit/m7-team-report.test.ts",
     "the team’s checks are not counted",
     [("    checks: input.checks.length,", "    checks: 0,")]),

    ("M729", "src/domain/reports/team-report.ts",
     "tests/unit/m7-team-report.test.ts",
     "the failures are not counted",
     [("  const failed = input.checks.filter((check) => check.verdict === 'fail')",
       "  const failed: StoredCheck[] = []")]),

    ("M730", "src/domain/reports/team-report.ts",
     "tests/unit/m7-team-report.test.ts",
     "a failure with nothing behind it is counted as a finding",
     [("  const findings = failed.filter((check) => isReportableFailure(classifyStoredCheck(check)))",
       "  const findings = failed")]),

    ("M731", "src/domain/reports/team-report.ts",
     "tests/unit/m7-team-report.test.ts",
     "the team takes the outcome of its first run, not its strongest",
     [("    if (STATUS_STRENGTH[member.report.status] > STATUS_STRENGTH[best.report.status]) {",
       "    if (false) {")]),

    ("M732", "src/domain/reports/team-report.ts",
     "tests/unit/m7-team-report.test.ts",
     "the team writes a summary of its own",
     [("    summary: TEAM_SUMMARIES[status].en,", "    summary: 'the team found something',")]),

    ("M733", "src/domain/reports/team-report.ts",
     "tests/unit/m7-team-report.test.ts",
     "the finding does not say whose it is",
     [("            agentName: strongest.agentName,", "            agentName: 'the team',")]),

    ("M734", "src/domain/reports/team-report.ts",
     "tests/unit/m7-team-report.test.ts",
     "a run whose report cannot be read borrows another’s",
     [("    const report = reports.find((candidate) => candidate.runId === run.id)\n    if (report === undefined) continue",
       "    const report = reports.find((candidate) => candidate.runId === run.id) ?? reports[0]\n    if (report === undefined) continue")]),

    ("M735", "src/domain/reports/team-report.ts",
     "tests/unit/m7-team-report.test.ts",
     "an agent nobody knows is counted as one of ours",
     [("  return AGENT_ORDER.filter((role) => present.has(role))", "  return AGENT_ORDER.filter(() => true)")]),

    ("M736", "src/db/read-team.ts",
     "tests/unit/m7-team-report.test.ts",
     "the team’s checks are not read back",
     [("    checks.push(...listChecks(db, run.id))\n", "")]),

    ("M737", "src/domain/reports/team-report.ts",
     "tests/unit/m7-team-report.test.ts",
     "the team writes a next step of its own",
     [("    nextStep: TEAM_NEXT_STEPS[status].en,", "    nextStep: 'have a look',")]),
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
    root = tempfile.mkdtemp(prefix="bot-boss-m7-mutation-proof-")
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

    code = EXIT_ALL_RED
    try:
        code = run_proof()
    finally:
        drop_worktree(root, worktree)

    raise SystemExit(code)


def run_proof():
    carried = carry_the_working_tree(ALLOWED)
    print(
        "the worktree is HEAD"
        + (
            " plus the main checkout's uncommitted work"
            if carried
            else " (the change is committed)"
        ),
        flush=True,
    )

    for path in ALLOWED:
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=M701 python3 proof/run.py <files>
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
