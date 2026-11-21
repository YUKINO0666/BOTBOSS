#!/usr/bin/env python3
"""The rule-9 mutation proof for M10-T3 — the command area asks before it spends.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m10-t3-mutation-proof.py \\
        src/domain/arena/command-confirm.ts \\
        src/app/_components/command-area.tsx

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, carries the working tree's uncommitted work
across, breaks one guard at a time, runs the test file that guards it, and
puts the file back after every mutation. The worktree is removed at the end,
so the checkout is never modified.

`ONLY=M1730` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary. `--preflight` answers *"is this proof still live?"* without running
anything.

**What this proof covers**

M10-T3 — the **confirmation step** (GAME.md §8 ข้อ 0.3). The hunt's
*"Investigate this element"* command buys a probe from the market, and
pressing it used to start the buy straight away: the player never saw what
they were about to get, and the pool was already smaller by the time they
understood what they had pressed.

The guards here are the ones that make the step real:

- a command that **spends** asks, and no other command does;
- a command that **cannot be used** asks nothing — there is nothing to
  confirm;
- the panel **names** the probe and **says what it costs**, in the market's
  own numbers and in both languages;
- the panel is **fail-closed**: a caller who could not say the price gets a
  shorter panel, never no panel — a buy that went through because the price
  was missing would be a buy behind the player's back;
- the panel is about the **command**, and never says the plan is approved —
  the plan still goes through the gate (D-035);
- the area **obeys** the domain's rule and runs the command only after the
  answer, and the panel it draws is the one the domain built.

**What this proof does not claim**

The browser's own journey — a person pressing the command and seeing the
panel, then refusing it — is proved by the e2e suite, not here. What this
proof holds about the browser is that the panel is drawn and that the command
waits for the answer: those are facts about the source, and they are checked
as ones.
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
CONFIRM_TEST = "tests/unit/command-confirm.test.ts"

# The files the mutations break.
CONFIRM = "src/domain/arena/command-confirm.ts"
COMMAND_AREA = "src/app/_components/command-area.tsx"

MUTATIONS = [
    # --- which commands ask --------------------------------------------------
    ("M1730", CONFIRM, CONFIRM_TEST,
     "the command that spends does not ask",
     [("""  if (!command.available) return false
  return CONFIRMED_WORKFLOWS.includes(command.workflow)""",
       """  if (!command.available) return false
  return false""")]),

    ("M1731", CONFIRM, CONFIRM_TEST,
     "the command that cannot be used asks anyway",
     [("""  if (!command.available) return false
  return CONFIRMED_WORKFLOWS.includes(command.workflow)""",
       """  return CONFIRMED_WORKFLOWS.includes(command.workflow)""")]),

    ("M1732", CONFIRM, CONFIRM_TEST,
     "a command that does not spend asks as well",
     [("""export const CONFIRMED_WORKFLOWS: readonly CommandWorkflow[] = ['buy-probe']""",
       """export const CONFIRMED_WORKFLOWS: readonly CommandWorkflow[] = ['buy-probe', 'prepare-plan']""")]),

    ("M1733", CONFIRM, CONFIRM_TEST,
     "the confirmation is never built",
     [("""  if (!needsConfirmation(command)) return undefined""",
       """  return undefined""")]),

    # --- what the panel says -------------------------------------------------
    ("M1734", CONFIRM, CONFIRM_TEST,
     "the panel does not name the probe that is about to be bought",
     [("""          en: `You are about to buy: ${buy.title.en}`,
          th: `คุณกำลังจะซื้อ: ${buy.title.th}`,""",
       """          en: 'You are about to buy a probe from the market.',
          th: 'คุณกำลังจะซื้อเบาะจากตลาด',""")]),

    ("M1735", CONFIRM, CONFIRM_TEST,
     "the panel does not say what the probe costs",
     [("""          en: `It costs ${buy.cost} action${buy.cost === 1 ? '' : 's'}, and ${buy.remaining} will be left in the pool.`,""",
       """          en: 'It costs something out of the pool.',""")]),

    ("M1736", CONFIRM, CONFIRM_TEST,
     "the panel disappears when the price is missing",
     [("""  const what =
    buy === undefined
      ? {
          en: `You are about to buy a ${GAME_WORDS.probe.en} from the market.`,
          th: `คุณกำลังจะซื้อ${GAME_WORDS.probe.th}จากตลาด`,
        }
      : {""",
       """  if (buy === undefined) return undefined
  const what =
    buy === undefined
      ? {
          en: `You are about to buy a ${GAME_WORDS.probe.en} from the market.`,
          th: `คุณกำลังจะซื้อ${GAME_WORDS.probe.th}จากตลาด`,
        }
      : {""")]),

    ("M1737", CONFIRM, CONFIRM_TEST,
     "the panel claims the plan is approved",
     [("""      ? {
          en: `You are about to buy a ${GAME_WORDS.probe.en} from the market.`,
          th: `คุณกำลังจะซื้อ${GAME_WORDS.probe.th}จากตลาด`,
        }""",
       """      ? {
          en: `You are about to buy a ${GAME_WORDS.probe.en} from the market. The plan is approved.`,
          th: `คุณกำลังจะซื้อ${GAME_WORDS.probe.th}จากตลาด แผนได้รับการอนุมัติแล้ว`,
        }""")]),

    # --- the area obeys the rule ---------------------------------------------
    ("M1738", COMMAND_AREA, CONFIRM_TEST,
     "the area runs the command without asking",
     [("""                if (confirmFor !== undefined && needsConfirmation(command)) {
                  setPending(command)
                  return
                }
""",
       "")]),

    ("M1739", COMMAND_AREA, CONFIRM_TEST,
     "the panel the domain built is never drawn",
     [("""      {pending === undefined || confirmation === undefined ? null : (
        <CommandConfirm
          confirmation={confirmation}
          onAccept={() => {
            handlers[pending.workflow]()
            setPending(undefined)
          }}
          onCancel={() => {
            setPending(undefined)
          }}
        />
      )}
""",
       "")]),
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
    root = tempfile.mkdtemp(prefix="bot-boss-m10-t3-mutation-proof-")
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
    worktree without half the arena.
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
            os.dup2(devnull, os.stdout.fileno())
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
    # ONLY=M1730 python3 tools/proofs/m10-t3-mutation-proof.py <files>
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
