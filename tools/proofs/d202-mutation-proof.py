#!/usr/bin/env python3
"""The rule-9 mutation proof for D-202 — the panel's first frame and the index's reads.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/d202-mutation-proof.py \\
        extension/src/ui/panel.ts \\
        extension/src/ui/panel-document.ts \\
        extension/src/core/impact/dependents.ts \\
        extension/src/core/impact/resolve.ts \\
        extension/src/core/project/parallel.ts \\
        extension/test/d202-panel-and-index.test.ts \\
        extension/test/stubs/fake-dom.ts \\
        extension/test/stubs/vscode.ts \\
        extension/test/setup-model-off.ts \\
        extension/vitest.config.mts

The list is **every file the proof may write and every file it needs to carry
into the worktree** — and the second half matters as much as the first.

`ONLY=D2021` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.
`PROOF_KEEP=1` keeps the throwaway worktree and prints its path.

**What is proved, in one line each.**

- **The panel is never a black rectangle**: the first frame is drawn, the
  document is handed over every time, the webview announces itself, and the
  announcement's shape is checked.
- **A message sent before the webview is ready is not lost**: it waits, and it
  arrives.
- **The index reads only what can hold an import edge**: the evidence file is
  never asked for, the source file is, the answer is the same, and the bound
  is still a promise.
- **The pool keeps the order and keeps the limit**: the results come back in
  the order the items went in, and a limit of one is one at a time.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile

# **The rules every proof shares** — what an anchor is, and what a run earned.
# The module lives beside this script, so it is found however the script is
# run (and a copy of the pair can be run from anywhere).
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from proof_rules import (  # noqa: E402
    EXIT_ALL_RED,
    EXIT_NOT_PROVED,
    EXIT_STALE,
    classify_run,
    edit_source,
    failed_names,
    report,
    report_stale,
    stale_anchors,
)

# The checkout this script was run from: `tools/proofs/<this file>`.
#
# **The environment may name it instead**, so that a copy of this script can
# be run against another checkout.
MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)

# The throwaway worktree, created by `main()` and removed when it is done.
WORKTREE = None

# The bytes of each allowed file, as they were when the proof started.
PRISTINE = {}

# The test file that guards each mutation.
PANEL_TEST = "extension/test/d202-panel-and-index.test.ts"

MUTATIONS = [
    # --- the panel's first frame is drawn --------------------------------------
    ("D2021", "extension/src/ui/panel-document.ts", PANEL_TEST,
     "the panel's first frame is drawn by the script",
     [("""  showWorking();""",
       """  // **the working state is not drawn**""")]),

    ("D2022", "extension/src/ui/panel-document.ts", PANEL_TEST,
     "the working state draws something",
     [("""    root.appendChild(el('h1', '', 'BOT BOSS ARENA'));
    const working = section(root, 'Working');""",
       """    const working = section(root, 'Working');""")]),

    # --- the webview announces itself ------------------------------------------
    ("D2023", "extension/src/ui/panel-document.ts", PANEL_TEST,
     "the webview says it is ready",
     [("""  vscode.postMessage({ type: 'ready' });""",
       """  // **the webview never says it is ready**""")]),

    ("D2024", "extension/src/ui/panel.ts", PANEL_TEST,
     "the shape of the announcement is checked",
     [("""  return (value as { type?: unknown }).type === 'ready'""",
       """  return typeof value === 'object' && value !== null""")]),

    # --- the waiting -----------------------------------------------------------
    ("D2025", "extension/src/ui/panel.ts", PANEL_TEST,
     "a message sent before the webview is ready waits for it",
     [("""      if (state !== undefined && !state.isReady()) {
        state.waiting.push(message)
        return
      }""",
       """      // **the message is sent straight away, and lost**""")]),

    # --- the document is handed over once --------------------------------------
    # **Two edits, and the reason is here** — the mutation **moves** the
    # document from where the panel is made to where the panel is opened ✅ ✅
    # ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — so a panel that is **opened again** is handed the
    # document **again** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    # ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    ("D2026", "extension/src/ui/panel.ts", PANEL_TEST,
     "the panel is handed the document once, and keeps what it showed",
     [("""    panel.webview.html = panelDocument()
    panel.onDidDispose(() => {""",
       """    panel.onDidDispose(() => {"""),
      ("""  const panel = current
  const state = panelState.get(panel)""",
       """  const panel = current
  const state = panelState.get(panel)
  panel.webview.html = panelDocument()""")]),

    # --- the panel listens before it says it is ready --------------------------
    # **One edit, and the reason is here** — the mutation puts an
    # **announcement** before the listener ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    # ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the panel's **first** announcement is then sent
    # before the panel is listening ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    # ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    ("D2033", "extension/src/ui/panel-document.ts", PANEL_TEST,
     "the panel is listening before it says it is ready",
     [("""  window.addEventListener('message', (event) => {""",
       """  vscode.postMessage({ type: 'ready' });
  window.addEventListener('message', (event) => {""")]),

    # --- the index reads only what can hold an edge ----------------------------
    ("D2027", "extension/src/core/impact/dependents.ts", PANEL_TEST,
     "the index never asks for a file that cannot hold an import edge",
     [("""  const candidates = ordered.filter((relative) => languageOf(relative) !== 'unknown')""",
       """  const candidates = ordered""")]),

    ("D2028", "extension/src/core/impact/dependents.ts", PANEL_TEST,
     "the bound is still a promise about the work",
     [("""      if (read.length >= maxFiles) {""",
       """      if (false) {""")]),

    ("D2029", "extension/src/core/impact/dependents.ts", PANEL_TEST,
     "the index still finds the test that reads the change",
     [("""      for (const target of result.targets) {
        const list = dependents[target] ?? []""",
       """      for (const target of [] as readonly string[]) {
        const list = dependents[target] ?? []""")]),

    # --- the pool ---------------------------------------------------------------
    # **Two edits, and the reason is here** — the first form of this mutation
    # replaced one line with another, and the array it wrote into was
    # **pre-sized**, so the results landed in **holes** and the guard failed
    # for the **wrong reason** (a broken array rather than a wrong order).
    # **A mutation that breaks something other than what it names proves
    # nothing about that thing** — so the mutation now takes away the
    # pre-sizing as well, and the only thing left is the order.
    ("D2030", "extension/src/core/project/parallel.ts", PANEL_TEST,
     "the pool returns the results in the order the items went in",
     [("""  const results = new Array<R>(items.length)""",
       """  const results: R[] = []"""),
      ("""      results[index] = await fn(item, index)""",
       """      results.push(await fn(item, index))""")]),

    ("D2031", "extension/src/core/project/parallel.ts", PANEL_TEST,
     "a limit of one is one at a time",
     [("""  const width = Math.max(1, Math.min(limit, items.length))""",
       """  const width = Math.max(1, Math.min(items.length, 9999))""")]),

    # --- the walk ---------------------------------------------------------------
    ("D2032", "extension/src/core/impact/dependents.ts", PANEL_TEST,
     "the walk returns the list in the same order",
     [("""  return found.sort()""",
       """  return found""")]),
]


def target_of(path):
    """Where a file lives inside the worktree."""
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    A real `git worktree`, so the checkout is never touched. The temporary
    directory lives outside the repository, so nothing this script does shows
    up in `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-d202-proof-")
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
    os.symlink(
        os.path.join(MAIN, "extension", "node_modules"),
        os.path.join(path, "extension", "node_modules"),
    )
    return root, path


def copy_untracked(paths):
    """Copy the files the repository has never heard of into the worktree.

    `git diff` cannot carry an untracked file, and the extension's newest
    code is untracked — so without this the worktree would not contain the
    thing being proved. Gitignored files (`node_modules`, `dist`) are left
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

    The change this proof covers has not been committed, so a worktree of
    `HEAD` alone would not contain the thing being proved. `git apply` carries
    the tracked changes over — and once they are committed the diff is empty,
    and this step does nothing. The untracked files are copied.

    The diff is taken against **`HEAD`** and not against the index. An index
    is not always `HEAD` — another session may have staged work that is not
    committed yet — and a patch taken against the index names lines `HEAD`
    does not have, so `git apply` refuses it and the proof cannot start.
    """
    patch = subprocess.run(
        ["git", "diff", "HEAD", "--"] + paths,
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
    copied = copy_untracked(paths)
    return carried, copied


def drop_worktree(root, path):
    """Remove the worktree this script made, and the directory holding it.

    **The directory is removed only if it is empty.** `os.rmdir` refuses to
    remove a directory that still holds anything, so this step cannot delete a
    file it did not create — it is the opposite of a recursive delete.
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
    """Run one test file inside the worktree.

    The extension's own test runs under the extension's own vitest config,
    with the arena's `src` reached the same way the extension reaches it.
    """
    if test_file.startswith("extension/"):
        relative = test_file[len("extension/"):]
        config = os.path.join(WORKTREE, "extension", "vitest.config.mts")
        cwd = os.path.join(WORKTREE, "extension")
    else:
        relative = test_file
        config = os.path.join(WORKTREE, "vitest.config.mts")
        cwd = WORKTREE
    command = [
        "node",
        os.path.join(WORKTREE, "node_modules", "vitest", "vitest.mjs"),
        "run",
        "--config",
        config,
        relative,
    ]
    result = subprocess.run(
        command,
        cwd=cwd,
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

    **A person may name a file by its absolute path or by its path inside the
    repository** — and the proof compares the names it was given with the
    names its mutations carry, so the two have to be in the same shape.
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
    try:
        code = run_proof(allowed)
    finally:
        if os.environ.get("PROOF_KEEP") == "1":
            # **The worktree is kept, and its path is printed.** A person can
            # then look at what the mutation broke, and the removal is a
            # decision rather than a side effect.
            print(f"the worktree was kept: {worktree}", flush=True)
        else:
            drop_worktree(root, worktree)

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
        # **A directory is carried, not written.**
        if os.path.isdir(target_of(path)):
            continue
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=D2021 python3 tools/proofs/d202-mutation-proof.py <files>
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
        print(f"{mid} {state} {what}", flush=True)
        for name in names[:3]:
            print(f"      - {name}", flush=True)

    out = os.environ.get("PROOF_OUT")
    if out:
        with open(out, "w", encoding="utf-8") as handle:
            json.dump(results, handle, indent=2, ensure_ascii=False)

    # **The verdict is a function of the results, and the exit code IS the
    # verdict.** A proof that proved nothing must not look like a proof that
    # passed — so anything that is not RED leaves with a non-zero code.
    return report(results)


if __name__ == "__main__":
    main()
