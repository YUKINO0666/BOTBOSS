#!/usr/bin/env python3
"""The rule-9 mutation proof for M10-T6 — the win panel.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m10-t6-mutation-proof.py \\
        src/domain/campaign/win-panel.ts \\
        src/app/campaigns/[campaignId]/page.tsx

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, carries the working tree's uncommitted work
across, breaks one guard at a time, runs the test file that guards it, and
puts the file back after every mutation. The worktree is removed at the end,
so the checkout is never modified.

`ONLY=M1720` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary. `--preflight` answers *"is this proof still live?"* without running
anything.

**What this proof covers**

M10-T6 — the **win panel** (GAME.md §8 ข้อ F). The hunt's win moment: the
shields that broke, the reports that were filed as loot, and the numbers. The
guards here are the ones that make that true:

- the panel shows **only the shields that broke**, the loot is **the reports
  that were filed**, and every number it shows is one the rows **counted**;
- the panel says it is a win **only when the hunt is one**, and its headline
  is honest either way;
- the panel **speaks both languages** — every word it shows has a Thai side;
- the finding a shield names is the **rows' own words**, not a sentence the
  panel invented, and the count beside it is the count the rows hold;
- the page **mounts** the panel, shows it **only when the hunt is won**, and
  adds **none of its own words**.

**What this proof does not claim**

The browser's own journey — a person reading the win panel — is proved by the
e2e suite, not here. The one thing this proof holds about the browser is that
the page's own source carries the panel, and that is a fact about the source,
and it is checked as one.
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
WIN_TEST = "tests/unit/win-panel.test.ts"

# The files the mutations break.
WIN_PANEL = "src/domain/campaign/win-panel.ts"
CAMPAIGN_PAGE = "src/app/campaigns/[campaignId]/page.tsx"

MUTATIONS = [
    # --- the panel shows what the hunt really did ----------------------------
    ("M1720", WIN_PANEL, WIN_TEST,
     "the panel shows a shield the hunt never broke",
     [("""    shields: report.shields
      .filter((shield) => shield.status === 'broken')
      .map((shield) => buildShield(shield, report, raidOfRun)),""",
       """    shields: report.shields
      .filter(() => true)
      .map((shield) => buildShield(shield, report, raidOfRun)),""")]),

    ("M1721", WIN_PANEL, WIN_TEST,
     "the panel claims the hunt is won whatever the report says",
     [("""  const won = report.won""",
       """  const won = true""")]),

    ("M1722", WIN_PANEL, WIN_TEST,
     "the headline is the won one whatever happened",
     [("""    headline: won ? WIN_PANEL_WORDS.won : WIN_PANEL_WORDS.notWon,""",
       """    headline: WIN_PANEL_WORDS.won,""")]),

    ("M1723", WIN_PANEL, WIN_TEST,
     "the panel stops speaking both languages",
     [("""    th: `ทุก${GAME_WORDS.shield.th}ถูกทะลุแล้ว ${GAME_WORDS.hunt.th}ชนะแล้ว`,""",
       """    th: 'Every shield is broken. The hunt is won.',"""),
      ("""    titleTh: mission?.titleTh ?? shield.title,""",
       """    titleTh: shield.title,"""),
      ("""    high: { en: 'High severity', th: 'ความรุนแรงระดับสูง' },""",
       """    high: { en: 'High severity', th: 'High severity' },""")]),

    ("M1724", WIN_PANEL, WIN_TEST,
     "the summary numbers are not the report's own",
     [("""    { id: 'actionsUsed', label: WIN_PANEL_WORDS.labels.actionsUsed, value: report.budget.spent },""",
       """    { id: 'actionsUsed', label: WIN_PANEL_WORDS.labels.actionsUsed, value: report.budget.total },"""),
      ("""    { id: 'findings', label: WIN_PANEL_WORDS.labels.findings, value: report.findings.length },""",
       """    { id: 'findings', label: WIN_PANEL_WORDS.labels.findings, value: 0 },""")]),

    ("M1725", WIN_PANEL, WIN_TEST,
     "the loot is the findings, not the reports that were filed",
     [("""    loot: report.reports.map((row) => buildLoot(row)),""",
       """    loot: report.findings.map((row) =>
      buildLoot(row as unknown as CampaignReport['reports'][number]),
    ),""")]),

    ("M1726", WIN_PANEL, WIN_TEST,
     "the shield's own words are invented, not the rows'",
     [("""    ...(finding === undefined ? {} : { finding: finding.reason }),""",
       """    finding: 'the page disagreed with itself',""")]),

    ("M1727", WIN_PANEL, WIN_TEST,
     "the shield's count is not the count the rows hold",
     [("""    findings: shield.findings,""",
       """    findings: 0,""")]),

    # --- the page mounts the panel -------------------------------------------
    ("M1728", CAMPAIGN_PAGE, WIN_TEST,
     "the page does not mount the win panel at all",
     [("""      {panel.won ? (
        <section className="arena-panel p-5" data-testid="win-panel">
          <h2 className="text-sm font-semibold" data-testid="win-panel-heading">
            <Bilingual en={panel.heading.en} th={panel.heading.th} />
          </h2>
          <p
            className="mt-2 max-w-md text-sm font-semibold text-arena-ink"
            data-testid="win-panel-headline"
          >
            <Bilingual en={panel.headline.en} th={panel.headline.th} />
          </p>

          <h3 className="mt-4 text-xs font-semibold text-arena-body" data-testid="win-panel-shields-heading">
            <Bilingual en={panel.shieldsHeading.en} th={panel.shieldsHeading.th} />
          </h3>
          <ul className="mt-2 space-y-2" data-testid="win-panel-shield-list">
            {panel.shields.map((shield) => (
              <li
                key={shield.raidId}
                className="rounded-lg border border-arena-border p-2"
                data-testid="win-panel-shield"
              >
                <p className="text-xs font-semibold text-arena-strong" data-testid="win-panel-shield-raid">
                  <Bilingual en={shield.titleEn} th={shield.titleTh} />
                </p>
                <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="win-panel-shield-says">
                  <Bilingual en={shield.says.en} th={shield.says.th} />
                </p>
                {shield.finding === undefined ? null : (
                  <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="win-panel-shield-finding">
                    {shield.finding}
                  </p>
                )}
              </li>
            ))}
          </ul>

          <h3 className="mt-4 text-xs font-semibold text-arena-body" data-testid="win-panel-loot-heading">
            <Bilingual en={panel.lootHeading.en} th={panel.lootHeading.th} />
          </h3>
          <ul className="mt-2 space-y-2" data-testid="win-panel-report-list">
            {panel.loot.map((row) => (
              <li
                key={row.reportId}
                className="rounded-lg border border-arena-border p-2"
                data-testid="win-panel-report"
              >
                <Link
                  href={`/runs/${row.runId}`}
                  className="text-xs font-semibold text-arena-ink hover:underline"
                  data-testid={`win-panel-report-link-${row.reportId}`}
                >
                  {row.title}
                </Link>
                <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="win-panel-report-facts">
                  <Bilingual en={row.severitySays.en} th={row.severitySays.th} />
                  {' · '}
                  <Bilingual en={panel.confidenceLabel.en} th={panel.confidenceLabel.th} />
                  {' '}
                  {row.confidence}
                </p>
              </li>
            ))}
          </ul>

          <h3 className="mt-4 text-xs font-semibold text-arena-body" data-testid="win-panel-numbers-heading">
            <Bilingual en={panel.numbersHeading.en} th={panel.numbersHeading.th} />
          </h3>
          <dl className="mt-2 grid grid-cols-2 gap-4 text-xs sm:grid-cols-4" data-testid="win-panel-numbers">
            {panel.numbers.map((number) => (
              <div key={number.id} data-testid={`win-panel-number-${number.id}`}>
                <dt className="text-arena-mute">
                  <Bilingual en={number.label.en} th={number.label.th} />
                </dt>
                <dd className="mt-1 font-semibold">{number.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}
""",
       "")]),

    ("M1729", CAMPAIGN_PAGE, WIN_TEST,
     "the page shows the panel even when the hunt is not won",
     [("""      {panel.won ? (""",
       """      {true ? (""")]),
]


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
    root = tempfile.mkdtemp(prefix="bot-boss-m10-t6-mutation-proof-")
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
    # ONLY=M1720 python3 tools/proofs/m10-t6-mutation-proof.py <files>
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
