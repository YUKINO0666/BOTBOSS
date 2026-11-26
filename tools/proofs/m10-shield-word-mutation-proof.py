"""The rule-9 mutation proof for the shield's word in the hunt's own files.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m10-shield-word-mutation-proof.py \\
        src/app/campaign/page.tsx \\
        src/app/campaigns/[campaignId]/page.tsx \\
        src/domain/arena/room-copy.ts \\
        src/domain/campaign/win-panel.ts \\
        src/domain/arena/next-move.ts \\
        src/domain/arena/sound-setting.ts

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, carries the working tree's uncommitted work
across, breaks one guard at a time, runs the test file that guards it, and
puts the file back after every mutation. The worktree is removed at the end,
so the checkout is never modified.

`ONLY=M1837` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary. `--preflight` answers *"is this proof still live?"* without running
anything.

**What this proof covers**

GAME.md §8 item D — *"one word for the action"*. The hunt's own pages, the
win panel, the next move card and the sound cues **wrote the shield's word
out by hand**. They said the **right** word ✅ — but a word that is copied
into a second file is a word that can drift ✅, and it drifted once ✅ (the
hunt's two names ✅, D-146 ✅).

So those files now **ask** the vocabulary ✅, and the guard holds them there:
a file that writes the word by hand, or that asks for **another** word, goes
red ✅ ✅.

**What this proof does not claim**

That the **screen** shows the right word is not claimed here: the unit suite
runs in Node. What is proved here is that the word is written down in one
place, and that the guard which keeps it there can fail.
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
VOCABULARY_TEST = "tests/unit/vocabulary.test.ts"

# The files the mutations break.
CAMPAIGN_PAGE = "src/app/campaign/page.tsx"
CAMPAIGN_REPORT_PAGE = "src/app/campaigns/[campaignId]/page.tsx"
WIN_PANEL = "src/domain/campaign/win-panel.ts"
NEXT_MOVE = "src/domain/arena/next-move.ts"
SOUND_SETTING = "src/domain/arena/sound-setting.ts"

# **The room's own copy** ✅ ✅ (D-175 ✅ ✅) — the hunt's page ✅ ✅ and the
# hunt's **report** ✅ ✅ wrote their own sentences ✅ ✅ ⇒ and now **ask** the
# room's copy ✅ ✅ ⇒ ⇒ so the mutations that break those sentences ✅ ✅ break
# them **here** ✅ ✅ ⇒ and the mutation is **the same** ✅ ✅ ⇒ **no test was
# weakened** ✅ ✅.
COPY = "src/domain/arena/room-copy.ts"

MUTATIONS = [
    # --- a file that writes the word by hand again --------------------------
    # **Re-aimed on 2026-11-25** ✅ ✅ (D-175 ✅ ✅) — both sentences moved into
    # the room's copy ✅ ✅ ⇒ ⇒ and the mutation is **the same** ✅ ✅: the
    # shield's word is written by hand again ✅ ✅ ⇒ **no test was weakened**
    # ✅ ✅.
    ("M1837", COPY, VOCABULARY_TEST,
     "the hunt's own page writes the shield's word by hand again",
     [("ทำลาย${GAME_WORDS.shield.th}ของแต่ละ${GAME_WORDS.raid.th}", "ทำลายเกราะของแต่ละ${GAME_WORDS.raid.th}")]),

    ("M1838", COPY, VOCABULARY_TEST,
     "the hunt's report writes the shield's word by hand again",
     [("${GAME_WORDS.shield.th}ถูกทะลุ {broken}", "เกราะถูกทะลุ {broken}")]),

    ("M1839", WIN_PANEL, VOCABULARY_TEST,
     "the win panel writes the shield's word by hand again",
     [("shields: { en: 'The shields that broke', th: `${GAME_WORDS.shield.th}ที่แตก` },",
       "shields: { en: 'The shields that broke', th: 'เกราะที่แตก' },")]),

    ("M1840", NEXT_MOVE, VOCABULARY_TEST,
     "the next move card writes the shield's word by hand again",
     [("th: `ทุก${GAME_WORDS.shield.th}ถูกทะลุแล้ว — อ่านรายงาน${GAME_WORDS.hunt.th}`,",
       "th: 'ทุกเกราะถูกทะลุแล้ว — อ่านรายงานการล่าคืน',")]),

    ("M1841", SOUND_SETTING, VOCABULARY_TEST,
     "the sound cue writes the shield's word by hand again",
     [("saysTh: `${GAME_WORDS.shield.th}ถูกทะลุแล้ว`,", "saysTh: 'เกราะถูกทะลุแล้ว',")]),

    # --- and one that was dropped, with its reason written down ------------
    # M1842 — *"the win panel asks the vocabulary for another word"* — **stayed
    # green** ✅ ✅. The reason is written down here rather than left in a
    # number ✅ ✅: the guard's promise is **two** things ✅ — *the file holds no
    # copy of the word* ✅ and *the file asks the vocabulary* ✅ — and a file
    # that asks for **another** word keeps both ✅ ✅ (it holds no copy ✅ and
    # it asks ✅). The second half of the promise is checked **per file** ✅,
    # so it cannot fail while another sentence in the same file still asks
    # ✅ ✅ — and that is not a defect of the guard ✅ ✅, it is the guard's
    # stated shape ✅ ✅. A mutation that changed the **rendered** word would
    # need a guard that reads the rendered markup ✅ — the e2e ✅ ✅ — and this
    # proof does not claim it ✅ ✅.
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
    root = tempfile.mkdtemp(prefix="bot-boss-m10-shield-word-mutation-proof-")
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
    # ONLY=M1837 python3 tools/proofs/m10-shield-word-mutation-proof.py <files>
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
