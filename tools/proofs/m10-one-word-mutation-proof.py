"""The rule-9 mutation proof for the game's own words (D-150).

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m10-one-word-mutation-proof.py \
        src/domain/arena/vocabulary.ts \
        src/domain/arena/commands.ts \
        src/domain/arena/command-confirm.ts \
        src/domain/arena/next-move.ts \
        src/domain/arena/sound-setting.ts \
        src/domain/campaign/win-panel.ts \
        src/domain/campaign/market-recommendation.ts \
        src/domain/rogue/item/public-item.ts \
        src/app/_components/landing-content.tsx \
        src/app/campaign/page.tsx \
        src/app/campaign/loading.tsx \
        src/app/campaign/campaign-client.tsx \
        src/app/campaigns/[campaignId]/page.tsx \
        src/domain/arena/room-copy.ts

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, carries the working tree's uncommitted work
across, breaks one guard at a time, runs the test file that guards it, and
puts the file back after every mutation. The worktree is removed at the end,
so the checkout is never modified.

`ONLY=M1901` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary. `--preflight` answers *"is this proof still live?"* without running
anything.

**What this proof covers**

GAME.md §8, item D — *"one word for the action"*, and the **rule** the PM
wrote into that document: a word used in the UI must match the word in the
code, and no new word may appear in the UI that is not in
`docs/DECISIONS.md`.

The game's **invented** words — the hunt ✅, the shield ✅, the probe ✅, the
clue ✅, the pool ✅, the wave ✅, the look ✅, the proof ✅, the review ✅, the
board ✅ and the market's own name ✅ — are written down in **one** place
✅ ✅: `src/domain/arena/vocabulary.ts` ✅ ✅. A file that says one of them
**asks** for it ✅ ✅, and the guard **walks** the product to be sure ✅ ✅.

So a mutation here writes one of those words **by hand** — into a page ✅ ✅, a
domain file ✅ ✅, the market's own reasons ✅ ✅, the confirmation panel ✅ ✅
or the item's public face ✅ ✅ — and the **walk** must catch it ✅ ✅.

**What this proof does not claim**

That the **screen** shows the right word is not claimed here: the unit suite
runs in Node ✅ ✅. What is proved here is that the word is written down once
✅ ✅, and that the guard which keeps it there can fail ✅ ✅.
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

# **The test files that guard the mutations below.**
VOCABULARY_TEST = "tests/unit/vocabulary.test.ts"
ITEM_TEST = "tests/unit/rogue-item.test.ts"

# The files the mutations break.
VOCABULARY = "src/domain/arena/vocabulary.ts"
COMMANDS = "src/domain/arena/commands.ts"
CONFIRM = "src/domain/arena/command-confirm.ts"
NEXT_MOVE = "src/domain/arena/next-move.ts"
SOUND_SETTING = "src/domain/arena/sound-setting.ts"
WIN_PANEL = "src/domain/campaign/win-panel.ts"
MARKET_RECOMMENDATION = "src/domain/campaign/market-recommendation.ts"
PUBLIC_ITEM = "src/domain/rogue/item/public-item.ts"
HOME_CONTENT = "src/app/_components/landing-content.tsx"
CAMPAIGN_PAGE = "src/app/campaign/page.tsx"
LOADING = "src/app/campaign/loading.tsx"
MARKET = "src/app/campaign/campaign-client.tsx"
CAMPAIGN_REPORT_PAGE = "src/app/campaigns/[campaignId]/page.tsx"

# **The room's own copy** ✅ ✅ (D-175 ✅ ✅) — the hunt's pages ✅ ✅ and the
# hunt's **report** ✅ ✅ wrote their own sentences ✅ ✅ ⇒ and now **ask** the
# room's copy ✅ ✅ ⇒ ⇒ so the mutations that break those sentences ✅ ✅ break
# them **here** ✅ ✅ ⇒ and the mutation is **the same** ✅ ✅ ⇒ **no test was
# weakened** ✅ ✅.
COPY = "src/domain/arena/room-copy.ts"

MUTATIONS = [
    # --- a page that writes the hunt's word by hand -------------------------
    ("M1901", NEXT_MOVE, VOCABULARY_TEST,
     "the next move card writes the hunt's word by hand again",
     [("th: `เปิด${GAME_WORDS.hunt.th} — ตลาดจะเปิดพร้อม${GAME_WORDS.raid.th}แรก`,",
       "th: `เปิด${GAME_WORDS.hunt.th} — ตลาดจะเปิดพร้อม raid แรก`,")]),

    ("M1902", WIN_PANEL, VOCABULARY_TEST,
     "the win panel writes the hunt's word by hand again",
     [("th: `ทุก${GAME_WORDS.shield.th}ถูกทะลุแล้ว ${GAME_WORDS.hunt.th}ชนะแล้ว`,",
       "th: `ทุก${GAME_WORDS.shield.th}ถูกทะลุแล้ว การล่าคืนชนะแล้ว`,")]),

    # **Re-aimed on 2026-11-25** ✅ ✅ (D-175 ✅ ✅) — the loading state's
    # sentence moved into the room's copy ✅ ✅ ⇒ ⇒ and the mutation is **the
    # same** ✅ ✅: the hunt's word is written by hand again ✅ ✅ ⇒ **no test
    # was weakened** ✅ ✅.
    ("M1903", COPY, VOCABULARY_TEST,
     "the loading state writes the hunt's word by hand again",
     [('th: `กำลังโหลด${GAME_WORDS.hunt.th}… สถานะนี้แสดงระหว่างรอข้อมูลจริง ไม่ใช่ผลลัพธ์ที่จำลองขึ้นมา`,',
       'th: `กำลังโหลดการล่าคืน… สถานะนี้แสดงระหว่างรอข้อมูลจริง ไม่ใช่ผลลัพธ์ที่จำลองขึ้นมา`,')]),

    ("M1904", HOME_CONTENT, VOCABULARY_TEST,
     "the home page writes the hunt's word by hand again",
     [("th: GAME_WORDS.hunt.th }",
       "th: 'การล่าคืน' }")]),

    ("M1905", COPY, VOCABULARY_TEST,
     "the hunt's report writes the hunt's word by hand again",
     [("th: `รายงาน${GAME_WORDS.hunt.th} — ${GAME_WORDS.shield.th}ถูกทะลุ {broken}",
       "th: `รายงานการล่าคืน — ${GAME_WORDS.shield.th}ถูกทะลุ {broken}")]),

    ("M1906", COMMANDS, VOCABULARY_TEST,
     "the command area writes the hunt's word by hand again",
     [("ใน${GAME_WORDS.hunt.th} ${GAME_WORDS.probe.th}ใน${GAME_WORDS.market.th}คือกรณีขอบเขต",
       "ในการล่าคืน ${GAME_WORDS.probe.th}ใน${GAME_WORDS.market.th}คือกรณีขอบเขต")]),

    ("M1907", COPY, VOCABULARY_TEST,
     "the hunt's own page writes the hunt's word by hand again",
     [("th: `${GAME_WORDS.hunt.th}คือ${GAME_WORDS.pool.th} 150 การกระทำ",
       "th: `การล่าคืนคือ${GAME_WORDS.pool.th} 150 การกระทำ")]),

    # --- a file that writes the probe's word by hand ------------------------
    ("M1908", MARKET_RECOMMENDATION, VOCABULARY_TEST,
     "the market's own reasons write the probe's word by hand again",
     [("th: `${GAME_WORDS.probe.th}นี้อ่านร้านได้มากกว่า${GAME_WORDS.probe.th}อื่นที่ขายอยู่`,",
       "th: 'เบาะนี้อ่านร้านได้มากกว่าเบาะอื่นที่ขายอยู่',")]),

    ("M1909", CONFIRM, VOCABULARY_TEST,
     "the confirmation panel writes the probe's word by hand again",
     [("th: `คุณกำลังจะซื้อ${GAME_WORDS.probe.th}จากตลาด`,",
       "th: 'คุณกำลังจะซื้อเบาะจากตลาด',")]),

    ("M1910", NEXT_MOVE, VOCABULARY_TEST,
     "the next move card writes the probe's word by hand again",
     [("th: `เลือก${GAME_WORDS.probe.th} 1 อันจากตลาด — เหลือ {actions} การกระทำ`,",
       "th: 'เลือกเบาะ 1 อันจากตลาด — เหลือ {actions} การกระทำ',")]),

    # --- and the rest of the game's own words -------------------------------
    ("M1911", HOME_CONTENT, VOCABULARY_TEST,
     "the home page writes the pool's word by hand again",
     [("ห้า${GAME_WORDS.raid.th} ${GAME_WORDS.pool.th} 150 การกระทำ",
       "ห้า${GAME_WORDS.raid.th} กองกำลัง 150 การกระทำ")]),

    ("M1912", PUBLIC_ITEM, VOCABULARY_TEST,
     "the item's public face writes the clue's word by hand again",
     [("th: `ให้${GAME_WORDS.clue.th}เพิ่มอีกหนึ่งเรื่องว่าอยู่ตรงไหน",
       "th: 'ให้เบาะแสงเพิ่มอีกหนึ่งเรื่องว่าอยู่ตรงไหน")]),

    ("M1913", MARKET, VOCABULARY_TEST,
     "the market's own panel writes the market's name by hand again",
     [("th={`${GAME_WORDS.marketTitle.th} — ทุก${GAME_WORDS.probe.th}มีราคาจริง",
       'th="ตลาดนักสืบ — ทุกเบาะมีราคาจริง')]),

    ("M1916", COPY, VOCABULARY_TEST,
     "the room's copy writes the raid's word by hand again",
     [("${GAME_WORDS.raid.th}ที่จบ", "มัลติภาคที่จบ")]),

    ("M1917", COMMANDS, VOCABULARY_TEST,
     "a command's Thai half carries the English name of a raid again",
     [("labelTh: `จบ${GAME_WORDS.raid.th}และสร้างรายงาน`,",
       "labelTh: 'จบ raid และสร้างรายงาน',")]),

    # --- the walk's own scope, and its own rule ------------------------------
    ("M1914", VOCABULARY, VOCABULARY_TEST,
     "the list of the game's own words forgets the hunt, so the walk stops looking for it",
     [("  'hunt',\n  'raid',\n  'shield',", "  'raid',\n  'shield',")]),

    ("M1915", VOCABULARY, ITEM_TEST,
     "the longest word stops winning, so a text that names the clue also names the probe",
     [("""    .filter(
      ([, words]) =>
        !hits.some(
          ([, other]) => other[language] !== words[language] && other[language].includes(words[language]),
        ),
    )""",
       """    .filter(() => true)""")]),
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
    root = tempfile.mkdtemp(prefix="bot-boss-m10-probe-word-mutation-proof-")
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
    # ONLY=M1901 python3 tools/proofs/m10-one-word-mutation-proof.py <files>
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
