"""The rule-9 mutation proof for the arena's shared navigation bar.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m10-game-nav-mutation-proof.py \\
        src/domain/arena/doors.ts \\
        src/app/_components/game-nav.tsx \\
        src/app/layout.tsx

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, carries the working tree's uncommitted work
across, breaks one guard at a time, runs the test file that guards it, and
puts the file back after every mutation. The worktree is removed at the end,
so the checkout is never modified.

`ONLY=M1821` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary. `--preflight` answers *"is this proof still live?"* without running
anything.

**What this proof covers**

GAME.md §7.9 — *"no screen has a shared navigation bar — every screen has to
be reached from its own link."* The bar is the arena's doors: the hunt, the
missions, the level and the player's own things.

Four things are guarded here:

- **the doors are one list** ✅ — a door drawn from four pages that each
  remembered a door is a door that can be called one thing on one screen and
  another thing on another;
- **every door has a name, in both languages** ✅ — the room is bilingual, and
  the hunt's Thai is the **vocabulary's** word, because it was spelled two ways
  once;
- **the layout draws the bar** ✅ — the bar that lives in a page is the bar
  that only that page has, which is the gap this whole task closes;
- **and the bar follows the design's own rules** ✅ — movement is by link, a
  link that stands alone is a target with a 24-pixel hit area, and bold
  belongs to a title and not to a door.

**What this proof does not claim**

That the **browser** honours the wiring is not claimed here: the unit suite
runs in Node, and the bar's journey in a real browser is proved in the
**e2e**. What is proved here is that the doors are one list, and that the page
draws them.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile

# **The rules every proof shares** — what an anchor is, and what a run earned.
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

# **The test file that guards the mutations below.**
NAV_TEST = "tests/unit/game-nav.test.ts"

# The files the mutations break.
DOORS = "src/domain/arena/doors.ts"
BAR = "src/app/_components/game-nav.tsx"
LAYOUT = "src/app/layout.tsx"

MUTATIONS = [
    # --- the doors, and the one list they live in ---------------------------
    ("M1821", DOORS, NAV_TEST,
     "the hunt's door goes missing, so the bar starts with something else",
     [("  { id: 'hunt', href: '/campaign', en: 'The hunt', th: GAME_WORDS.hunt.th },\n", "")]),

    ("M1822", DOORS, NAV_TEST,
     "a door leads nowhere, because its address lost its first slash",
     [("  { id: 'inventory', href: '/inventory', en: 'Your inventory', th: 'ของที่คุณมี' },",
       "  { id: 'inventory', href: 'inventory', en: 'Your inventory', th: 'ของที่คุณมี' },")]),

    ("M1823", DOORS, NAV_TEST,
     "the hunt's Thai is spelled in the doors instead of the vocabulary's word",
     [("th: GAME_WORDS.hunt.th }", "th: 'การล่าค้น' }")]),

    ("M1824", DOORS, NAV_TEST,
     "a door loses its Thai, so half the name is all the player can read",
     [("  { id: 'missions', href: '/missions', en: 'Missions', th: 'ภารกิจ' },",
       "  { id: 'missions', href: '/missions', en: 'Missions', th: '' },")]),

    # --- the layout, and every screen it holds ----------------------------
    ("M1825", LAYOUT, NAV_TEST,
     "the layout stops drawing the bar, so every screen is reached from its own link again",
     [("        <GameNav language={language} />\n", "")]),

    # --- the bar, and what it draws ----------------------------------------
    ("M1826", BAR, NAV_TEST,
     "the bar draws one door instead of four, so most of the game is out of reach",
     [("{ARENA_DOORS.map((door) => {", "{ARENA_DOORS.slice(0, 1).map((door) => {")]),

    ("M1827", BAR, NAV_TEST,
     "a door loses its hit area, so a thumb has to find it by aiming",
     [("inline-flex min-h-6 items-center border-b-2 border-transparent text-sm text-arena-mute",
       "inline-flex items-center text-sm text-slate-400")]),

    ("M1828", BAR, NAV_TEST,
     "a door is bold, and bold belongs to a title",
     [("inline-flex min-h-6 items-center border-b-2 border-transparent text-sm text-arena-mute",
       "inline-flex min-h-6 items-center font-bold text-sm text-slate-400")]),

    ("M1829", BAR, NAV_TEST,
     "the bar writes a door's name itself instead of asking the domain for it",
     [("<Bilingual en={door.en} th={door.th} className=\"text-sm\" />",
       "<Bilingual en={door.id === 'missions' ? 'Missions' : door.en} th={door.th} className=\"text-sm\" />")]),

    ("M1830", BAR, NAV_TEST,
     "the bar drops the Thai, so the room is half a room",
     [("<Bilingual en={door.en} th={door.th} className=\"text-sm\" />",
       "<Bilingual en={door.en} th=\"\" className=\"text-sm\" />")]),

    ("M1831", BAR, NAV_TEST,
     "the bar loses the name of its landmark, so a screen reader cannot tell it from another bar",
     [("      aria-label=\"The arena's doors\"", "      aria-label=\"\"")]),

    # --- the door you are in (D-149) ----------------------------------------
    ("M1846", DOORS, NAV_TEST,
     "every door is the current one, so the bar marks the wrong door",
     [("  if (pathname === href) return true\n  return pathname.startsWith(`${href}/`)",
       "  return true")]),

    ("M1847", BAR, NAV_TEST,
     "the bar stops asking the domain which door the player is in",
     [("import { ARENA_DOORS, isCurrentDoor } from '@/domain/arena/doors'",
       "import { ARENA_DOORS } from '@/domain/arena/doors'"),
      ("          const current = isCurrentDoor(pathname, door.href)",
       "          const current = false")]),

    ("M1848", BAR, NAV_TEST,
     "the bar stops saying which door the player is in",
     [("                aria-current={current ? 'page' : undefined}\n", "")]),
]


def say(text):
    print(text, flush=True)


def target_of(path):
    """The file's place inside the worktree."""
    if WORKTREE is None:
        raise RuntimeError("the worktree is not ready yet")
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the checkout, with `node_modules` beside it.

    A real `git worktree`, so the checkout is never touched. The temporary
    directory lives outside the repository, so nothing this script does shows
    up in `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-m10-game-nav-mutation-proof-")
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
    say("=== PREFLIGHT ===")
    say(f"mutations: {len(MUTATIONS)}")
    say("every anchor is live — the proof can be applied.")
    return EXIT_ALL_RED


def verdict_of(path):
    """The exit code the results in this file earned."""
    with open(path, encoding="utf-8") as handle:
        results = json.load(handle)
    return report(results)


def normalise(paths):
    """The files, as the copy writes them."""
    normalised = []
    for path in paths:
        relative = path
        for inside in (MAIN, WORKTREE):
            if inside and relative.startswith(inside):
                relative = os.path.relpath(relative, inside)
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
                say(f"the worktree was kept: {worktree}")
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
    say(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted diff" if carried else " (the change is committed)"),
    )
    if copied:
        say(f"untracked files carried over: {len(copied)}")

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
    # ONLY=M1821 python3 tools/proofs/m10-game-nav-mutation-proof.py <files>
    only = [part for part in os.environ.get("ONLY", "").split(",") if part.strip()]

    for mutation in MUTATIONS:
        mid, path, test_file, what, _ = mutation
        if only and mid not in only:
            continue
        if path not in allowed:
            say(f"{mid} REFUSED: {path} is not on the list of files this proof may write")
            results.append({"id": mid, "state": "REFUSED", "what": what, "failed": []})
            continue
        try:
            apply(mutation)
        except RuntimeError as error:
            say(f"{mid} ANCHOR: {error}")
            results.append({"id": mid, "state": "ANCHOR", "what": what, "failed": []})
            restore(path)
            continue

        code, output = run(test_file)
        restore(path)

        if os.environ.get("PROOF_VERBOSE") == "1":
            say("--- the output of the test run ---")
            say(output)
            say("--- end of the output ---")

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

        say(f"{mid} {state} {what}")
        for name in names[:3]:
            say(f"      - {name}")

    return report(results)


if __name__ == "__main__":
    main()
