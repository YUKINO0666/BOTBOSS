#!/usr/bin/env python3
"""The rule-9 mutation proof for M11-T3 — the room's own identity.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m11-t3-mutation-proof.py \\
        src/domain/arena/brand.ts \\
        src/runner/http/deployment.ts \\
        src/app/globals.css \\
        src/app/layout.tsx \\
        src/app/_components/landing-content.tsx \\
        src/domain/reports/export.ts \\
        src/domain/campaign/campaign-export.ts

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

**The one thing this proof does differently, and why.**

The other proofs run against a **commit**: the worktree is made from `HEAD`,
so the state under proof is a commit and nothing else. This one runs against
**`HEAD` plus the working tree's uncommitted diff** for the files it is
allowed to write, because the identity it proves was written and not yet
committed — and a proof of a state that does not exist would prove nothing.

The patch is applied to the worktree with `git apply`, from the diff of the
main checkout. When the change **is** committed, the diff for those files is
empty and the worktree is simply `HEAD` — the proof behaves exactly like the
others, with no change to the script.

`ONLY=M601` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

The milestone it covers (docs/IMPLEMENTATION_PLAN.md §5):

- **M11-T3** — the limited white-label: the room's own identity.

**And what it holds to.** The identity is **the deployment's** ✅ — so the
guards are the ones that keep it ✅: the default when nothing is named ✅, the
name the deployment gives ✅, the Thai fallback ✅, the refusals ✅ (a name too
long ✅, a name with a control character ✅, an accent the room does not wear
✅), the deployment's own refusal ✅, the stylesheet's rule for **every**
accent ✅ ✅, the pages asking the brand ✅, and the files that leave carrying
the room's name ✅.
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
    # --- the brand: the deployment's own identity ----------------------------
    ("M2117", "src/domain/arena/brand.ts",
     "tests/unit/arena-brand.test.ts",
     "the room wears the wrong name when the deployment names none",
     [("""export const DEFAULT_BRAND_NAME_EN = 'BOT BOSS ARENA'""",
       """export const DEFAULT_BRAND_NAME_EN = 'BOT BOSS ARENAA'""")]),

    ("M2118", "src/domain/arena/brand.ts",
     "tests/unit/arena-brand.test.ts",
     "the deployment's own name is ignored",
     [("""  const nameEn = readName(env['BOT_BOSS_ARENA_NAME'], DEFAULT_BRAND_NAME_EN)""",
       """  const nameEn = readName(undefined, DEFAULT_BRAND_NAME_EN)""")]),

    ("M2119", "src/domain/arena/brand.ts",
     "tests/unit/arena-brand.test.ts",
     "the Thai name does not fall back to the English one",
     [("""  const nameTh = readName(env['BOT_BOSS_ARENA_NAME_TH'], nameEn.value)""",
       """  const nameTh = readName(env['BOT_BOSS_ARENA_NAME_TH'], DEFAULT_BRAND_NAME_EN)""")]),

    ("M2120", "src/domain/arena/brand.ts",
     "tests/unit/arena-brand.test.ts",
     "a name that is too long is accepted",
     [("""  if (trimmed.length > MAX_BRAND_NAME_CHARS) {""",
       """  if (false) {""")]),

    ("M2121", "src/domain/arena/brand.ts",
     "tests/unit/arena-brand.test.ts",
     "a name that carries a control character is accepted",
     [("""  if (/[\\u0000-\\u001f\\u007f]/.test(trimmed)) {""",
       """  if (false) {""")]),

    ("M2122", "src/domain/arena/brand.ts",
     "tests/unit/arena-brand.test.ts",
     "an accent the room does not wear is accepted",
     [("""  const known = BRAND_ACCENTS.find((accent) => accent === trimmed)
  if (known === undefined) {""",
       """  const known = BRAND_ACCENTS.find((accent) => accent === trimmed)
  if (false) {""")]),

    # --- the deployment: it refuses to start on an identity it cannot wear ----
    ("M2123", "src/runner/http/deployment.ts",
     "tests/unit/m8-deployment.test.ts",
     "the room starts on an accent it does not wear",
     [("""  const brand = parseBrand(env)
  if (!brand.ok) {
    throw new DeploymentError(brand.reason)
  }""",
       """  const brand = parseBrand(env)
  if (!brand.ok) {
    brand.brand
  }""")]),

    # --- the room: the stylesheet wears every accent -------------------------
    ("M2124", "src/app/globals.css",
     "tests/unit/arena-brand.test.ts",
     "the room names an accent it has no rule for",
     [("""html[data-accent='rose'] {
  --color-arena-accent: #fb7185;
  --color-arena-accent-dim: #be123c;
  --arena-accent-rgb: 251 113 133;
}""",
       """html[data-accent='rose'] {
  --color-arena-accent: #fb7185;
  --color-arena-accent-dim: #be123c;
  --arena-accent-rgb: 251 113 133;
}
html[data-accent='crimson'] {
  --color-arena-accent: #dc2626;
  --color-arena-accent-dim: #7f1d1d;
  --arena-accent-rgb: 220 38 38;
}""")]),

    # --- the pages: they ask the brand ---------------------------------------
    ("M2125", "src/app/_components/landing-content.tsx",
     "tests/unit/arena-brand.test.ts",
     "the landing page carries a name of its own",
     [("""<span lang="en">{brand.nameEn}</span>""",
       """<span lang="en">BOT BOSS ARENA</span>""")]),

    # --- the files that leave: they carry the room's name --------------------
    ("M2126", "src/domain/reports/export.ts",
     "tests/unit/arena-brand.test.ts",
     "the file that leaves does not carry the room's name",
     [("""export function runExportTitle(name: string, language: RoomLanguage): string {
  return `${name} — ${forTheReader('run report', 'รายงานรอบ', language)}`
}""",
       """export function runExportTitle(name: string, language: RoomLanguage): string {
  return 'BOT BOSS ARENA — run report'
}""")]),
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
    root = tempfile.mkdtemp(prefix="bot-boss-m6-mutation-proof-")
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


SKIP_DIRECTORIES = (
    ".impeccable/",
    "screenshots/",
    "storage/",
    "docs/",
    ".next/",
)


def copy_untracked(paths):
    """Copy the files the repository has never heard of into the worktree.

    `git diff` cannot carry an untracked file, and M8's accounts, session and
    door are untracked — so without this the worktree would not contain the
    thing being proved. Gitignored files (`node_modules`, `.next`) are left
    alone: `git ls-files --others --exclude-standard` does not list them.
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
        if relative.startswith(SKIP_DIRECTORIES):
            continue
        source = os.path.join(MAIN, relative)
        if os.path.isdir(source):
            continue
        destination = target_of(relative)
        os.makedirs(os.path.dirname(destination), exist_ok=True)
        subprocess.run(["cp", source, destination], check=True)
        copied.append(relative)
    return copied


def carry_the_working_tree():
    """Put the main checkout's uncommitted work into the worktree.

    M8's code has not been committed, and some of it is a **staged rename**
    (`src/middleware.ts` → `src/proxy.ts`), so the diff is taken against
    `HEAD` rather than against the index: that carries the rename as well as
    the unstaged edits. The untracked files are copied.

    **The whole tree travels, not only the files the proof names.** A test
    file imports what it imports: `tests/unit/m8-session-route.test.ts` reaches
    `@/app/api/session/route`, and that route lives in `src/app/api/session/`
    — a folder that no mutation names. Carrying only the named files left the
    worktree without it, and the missing module made the test file fail to
    collect: a **broken** proof that looks like a red one. The list of files
    the proof may **write** is a different thing from the tree it must **see**,
    and only the first is a command-line argument.

    **The patch is a binary one** (`--binary`) ✅ — a **picture** is a file
    too ✅ ✅, and a plain `git diff` writes a binary change as *"cannot
    apply binary patch"* ✅ ✅, which stops the **whole proof** ✅ ✅ ✅. Found
    for real on 2026-11-19 ✅ ✅, when the room's fresh screenshots reached
    the tree ✅ ✅ ✅ (M10-T1 ✅ ✅ ✅).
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
    carried, copied = carry_the_working_tree()
    print(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted diff" if carried else " (the change is committed)"),
        flush=True,
    )
    if copied:
        print(f"untracked files carried over: {len(copied)}", flush=True)

    for path in ALLOWED:
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=M601 python3 proof/run.py <files>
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
