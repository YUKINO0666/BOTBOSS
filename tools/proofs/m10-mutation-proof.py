#!/usr/bin/env python3
"""The rule-9 mutation proof for M10 — the game's layer.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m10-mutation-proof.py \\
        src/domain/campaign/leads.ts \\
        src/domain/campaign/shop-state.ts \\
        src/domain/campaign/campaign.ts \\
        src/runner/orchestrator/lead-market.ts \\
        src/runner/orchestrator/pending-plans.ts \\
        src/runner/orchestrator/persist-run.ts \\
        src/app/api/campaigns/route.ts \\
        src/app/campaign/campaign-client.tsx \\
        src/db/migrations.ts \\
        src/db/repositories/runs.ts

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, carries the working tree's uncommitted work
across, breaks one guard at a time, runs the test file that guards it, and
puts the file back after every mutation. The worktree is removed at the end,
so the checkout is never modified.

`ONLY=M1601` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary. `--preflight` answers *"is this proof still live?"* without running
anything.

**What this proof covers**

M10-T1 — the **quick look** (D-125). A look was on sale with a price and no
way to buy it; now it is bought the way a probe is bought, it claims nothing,
and it enters no raid. The guards here are the ones that make that true:

- the two catalogues answer for themselves and never for each other;
- the market sells a look as a look, refuses one it does not sell, and
  refuses one the pool cannot pay for;
- the plan still goes through the gate — a person approves it, and the row
  records **the look** and not a lead;
- a look enters no raid: the shield does not count it, the raid gives up no
  clue, and the wave names the look and no raid;
- a look never wipes the shop — a two-action peek that emptied the basket
  would cost more than it says.

**What this proof does not claim**

The browser's own journey — a person clicking the button and seeing the plan
— is proved by the e2e suite, not here. The one thing this proof holds about
the browser is that **the button exists** and that the browser says which
kind of thing it wants; that is a fact about the source, and it is checked as
one.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile

# **The rules both proofs share** — what an anchor is, and what a run earned.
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

# **The test file that guards every mutation below.**
LOOK_TEST = "tests/unit/quick-look.test.ts"

# The files the mutations break.
LEADS = "src/domain/campaign/leads.ts"
SHOP_STATE = "src/domain/campaign/shop-state.ts"
CAMPAIGN = "src/domain/campaign/campaign.ts"
LEAD_MARKET = "src/runner/orchestrator/lead-market.ts"
PENDING_PLANS = "src/runner/orchestrator/pending-plans.ts"
PERSIST_RUN = "src/runner/orchestrator/persist-run.ts"
CAMPAIGN_ROUTE = "src/app/api/campaigns/route.ts"
CAMPAIGN_CLIENT = "src/app/campaign/campaign-client.tsx"
MIGRATIONS = "src/db/migrations.ts"
RUNS = "src/db/repositories/runs.ts"

MUTATIONS = [
    # --- the two catalogues answer for themselves ----------------------------
    ("M1601", LEADS, LOOK_TEST,
     "the look's lookup answers for a probe as well",
     [("""export function findLook(id: string): Look | undefined {
  return LOOKS.find((look) => look.id === id)
}""",
       """export function findLook(id: string): Look | undefined {
  return LOOKS.find((look) => look.id === id) ?? LEADS.find((lead) => lead.id === id)
}""")]),

    ("M1602", LEADS, LOOK_TEST,
     "the probe's lookup answers for a look as well",
     [("""export function findLead(id: string): Lead | undefined {
  return LEADS.find((lead) => lead.id === id)
}""",
       """export function findLead(id: string): Lead | undefined {
  return LEADS.find((lead) => lead.id === id) ?? LOOKS.find((look) => look.id === id)
}""")]),

    # --- the market sells a look as a look ----------------------------------
    ("M1603", LEAD_MARKET, LOOK_TEST,
     "the market answers with a probe when a look was bought",
     [("""      item: {
        id: entry.id,
        kind: entry.kind,""",
       """      item: {
        id: entry.id,
        kind: 'probe',""")]),

    ("M1604", LEAD_MARKET, LOOK_TEST,
     "the market no longer refuses a look it does not sell",
     [("""    const look = findLook(lookId)
    if (look === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_LOOK',
        reason: `the market sells no quick look called "${lookId}"`,
      }
    }
""",
       """    const look = findLook(lookId)
""")]),

    ("M1605", LEAD_MARKET, LOOK_TEST,
     "the plan of a look is not approved by a person",
     [("""    const boughtFromTheMarket =
      (pending.source === 'lead' && pending.leadId !== undefined) ||
      (pending.source === 'look' && pending.lookId !== undefined)""",
       """    const boughtFromTheMarket =
      (pending.source === 'lead' && pending.leadId !== undefined)""")]),

    ("M1606", LEAD_MARKET, LOOK_TEST,
     "the plan of a look is recorded as a probe's",
     [("""      ...(entry.kind === 'look' ? { lookId: entry.id } : { leadId: entry.id }),""",
       """      ...(entry.kind === 'look' ? { leadId: entry.id } : { leadId: entry.id }),""")]),

    ("M1607", LEAD_MARKET, LOOK_TEST,
     "the plan of a look is no longer remembered as a look's",
     [("""      source: entry.kind === 'look' ? 'look' : 'lead',""",
       """      source: 'lead',""")]),

    # --- the shop is not wiped by a peek -------------------------------------
    ("M1608", SHOP_STATE, LOOK_TEST,
     "a quick look wipes the shop",
     [("""  if (wave.isLook) {
    return {
      reset: false,""",
       """  if (false) {
    return {
      reset: false,""")]),

    ("M1609", LEAD_MARKET, LOOK_TEST,
     "the market asks the shop the wrong question about a look",
     [("""      isLook: pending.source === 'look',""",
       """      isLook: false,""")]),

    # --- a look enters no raid ----------------------------------------------
    ("M1610", CAMPAIGN, LOOK_TEST,
     "the shield counts a look as one of the raid's own runs",
     [("""  const own = runs.filter((run) => run.missionId === raidId && run.lookId === undefined)""",
       """  const own = runs.filter((run) => run.missionId === raidId)""")]),

    ("M1611", CAMPAIGN, LOOK_TEST,
     "the wave of a look names the raid instead of the look",
     [("""        ...(run.lookId === undefined
          ? run.missionId === undefined
            ? {}
            : { raidId: run.missionId }
          : { lookId: run.lookId }),""",
       """        ...(run.missionId === undefined ? {} : { raidId: run.missionId }),""")]),

    # --- the row names the look ----------------------------------------------
    ("M1612", PERSIST_RUN, LOOK_TEST,
     "the row does not name the look that was bought",
     [("""    ...(input.lookId === undefined ? {} : { lookId: input.lookId }),""",
       """    ...(input.lookId === undefined ? {} : {}),""")]),

    ("M1613", RUNS, LOOK_TEST,
     "the row does not carry the look to the database",
     [("""      run.lookId ?? null,""",
       """      null,""")]),

    ("M1614", RUNS, LOOK_TEST,
     "the row does not read the look back",
     [("""    ...(row.look_id === null ? {} : { lookId: row.look_id }),\n""",
       "")]),

    ("M1615", MIGRATIONS, LOOK_TEST,
     "the database has no column for the look",
     [("""    statements: [`ALTER TABLE test_runs ADD COLUMN look_id TEXT`],""",
       """    statements: [],""")]),

    # --- the route and the browser -------------------------------------------
    ("M1616", CAMPAIGN_ROUTE, LOOK_TEST,
     "the route buys a probe when a look is asked for",
     [("""      const outcome = theMarket.prepareLook(parsed.body.lookId, scope)""",
       """      const outcome = theMarket.prepare(parsed.body.lookId, scope)""")]),

    ("M1617", CAMPAIGN_ROUTE, LOOK_TEST,
     "the route lets a field ride along with a peek request",
     [("""  if (raw.action === 'peek') {
    const extra = Object.keys(raw).filter((key) => key !== 'action' && key !== 'lookId')""",
       """  if (raw.action === 'peek') {
    const extra: string[] = []""")]),

    ("M1618", CAMPAIGN_CLIENT, LOOK_TEST,
     "the look has no button, so it cannot be bought at all",
     [("""      <button
        type="button"
        onClick={() => void onBuy({ id: look.id, kind: 'look' })}
        disabled={busy}
        className="arena-action mt-2 rounded-lg border border-arena-accent px-3 py-1.5 text-xs font-semibold text-arena-accent disabled:opacity-50"
        data-testid={`look-buy-${look.id}`}
      >
        Peek at this
      </button>
""",
       "")]),

    ("M1619", CAMPAIGN_CLIENT, LOOK_TEST,
     "the browser buys a look as if it were a probe",
     [("""        body: JSON.stringify(
          item.kind === 'look'
            ? { action: 'peek', lookId: item.id }
            : { action: 'buy', leadId: item.id },
        ),""",
       """        body: JSON.stringify({ action: 'buy', leadId: item.id }),""")]),
]

# **The one guard this proof does not claim.**
#
# The pending plan's `source` is a **type** — `source: 'mission' | 'lead' |
# 'look' | 'reverify' | 'level'` — and **a type is held by `tsc`, not by a
# test run**. Take `'look'` out of that union and nothing changes at run time
# at all: the file still compiles, the code still stores `'look'`, and the
# three places that read it are unchanged. So a mutation that removes it is a
# mutation that **changes nothing**, and listing it would be listing a check
# that cannot fail — the same finding the M4 proof made about its three
# redundant guards, and the same rule: *a guard that stands behind another
# guard cannot be made to fail on its own, so it is not listed here*.
#
# The union is still held: `npm run typecheck` refuses the code that stores a
# source the union does not name ✅ — and the three places that **read** it at
# run time are M1605 (the plan of a look is not approved without a look's
# name), M1607 (the plan is no longer remembered as a look's) and M1609 (the
# market asks the shop the wrong question about a look) ✅ ✅ ✅ — and each of
# those is proved here.


# **The state a run earned is decided in `proof_rules`, once.** The markers
# that tell a failed *test* from a file that never ran are not written here
# again.


def target_of(path):
    """Where a file lives inside the worktree."""
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    A real `git worktree`, so the checkout is never touched. The temporary
    directory lives outside the repository, so nothing this script does shows
    up in `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-m10-mutation-proof-")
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

    **The patch is a binary one** (`--binary`) ✅ — a **picture** is a file
    too ✅ ✅, and a plain `git diff` writes a binary change as *"cannot apply
    binary patch"* ✅ ✅, which **stops the whole proof** ✅ ✅ — not one
    mutation, the **entire run** ✅ ✅. That is not a thing this proof could
    have found by itself ✅ ✅: it needs a **binary file in the tree** ✅ ✅,
    and the room's fresh screenshots are one ✅ ✅.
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
    print("=== PREFLIGHT ===")
    print(f"mutations: {len(MUTATIONS)}")
    print("every anchor is live — the proof can be applied.")
    return EXIT_ALL_RED


def verdict_of(path):
    """The exit code the results in this file earned.

    **The same function a run uses** — `report` — fed a results file instead
    of a fresh run.
    """
    with open(path, encoding="utf-8") as handle:
        results = json.load(handle)
    return report(results)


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
                print(f"the worktree was kept: {worktree}", flush=True)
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
    print(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted diff" if carried else " (the change is committed)"),
        flush=True,
    )
    if copied:
        print(f"untracked files carried over: {len(copied)}", flush=True)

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
    # ONLY=M1601 python3 tools/proofs/m10-mutation-proof.py <files>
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

        print(f"{mid} {state} {what}", flush=True)
        for name in names[:3]:
            print(f"      - {name}", flush=True)

    return report(results)


if __name__ == "__main__":
    main()
