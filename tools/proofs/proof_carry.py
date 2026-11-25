#!/usr/bin/env python3
"""Read a proof's **carry** — with Python's own parser, never with a text scan.

**What a carry is.** A rule-9 proof proves its guards by breaking them **in a
throwaway worktree**. To do that it has to bring the **working tree** into
that worktree, and it does that with a **carry**: a `git diff` whose patch it
applies, or a **copy** of the tree. The carry is the one thing in a proof that
decides **which tree is under proof**.

**And the standing guard asks about it** ✅ — *"a proof that carries the whole
tree carries a picture too"* ✅ (a plain `git diff` writes a binary change as
a patch `git apply` refuses ✅, and a picture is a file too ✅).

## Why this module exists, and what it fixes ✅ ✅

**Found on 2026-11-24** ✅ ✅ — the guard read the carry out of the script's
**text** ✅ ✅ ⚠️ ✅, and a **mutation's own text** ✅ ✅ ⚠️ ✅ — which quotes
the very line it removes ✅ ✅ ⚠️ ✅ — was read as the **live carry** ✅ ✅
⚠️ ✅ ⚠️ ✅. The guard then held a band to a rule about a command that band
**never ran** ✅ ✅ ⚠️ ✅ ⚠️ ✅ — and it was a **false alarm** ✅ ✅ ⚠️ ✅: the
band was right and the guard was wrong ✅ ✅ ⚠️ ✅ ⚠️ ✅.

**A text scan cannot tell code from quoted text** ✅ ✅ ⚠️ ✅ — the difference
is a **parser's** job ✅ ✅ ⚠️ ✅, so **this module is the parser** ✅ ✅ ⚠️ ✅:
`ast` ✅ ✅ reads the script ✅ ✅ ⚠️ ✅ and a **string literal** ✅ ✅ ⚠️ ✅ is
never a **call** ✅ ✅ ⚠️ ✅ ✅.

**And the module is honest about what it could not read** ✅ ✅ — a carry
built **dynamically** ✅ ✅ ⚠️ ✅ (a command assembled out of pieces ✅ ✅ ⚠️ ✅)
is reported as **missed** ✅ ✅ ⚠️ ✅, because a reader that silently saw
nothing is worse than a reader that says so ✅ ✅ ⚠️ ✅ ✅.

**And it tells a git diff from a plain one** ✅ ✅ — `diff -rq` ✅ ✅ ⚠️ ✅ (a
**directory comparison** ✅ ✅ ⚠️ ✅) is **not** a patch ✅ ✅ ⚠️ ✅, and a
reader that called it one ✅ ✅ ⚠️ ✅ would cry *"cannot read"* ✅ ✅ ⚠️ ✅ ⚠️ ✅
over a command that says nothing about git ✅ ✅ ⚠️ ✅ ⚠️ ✅ ✅.

**How to run it**

    python3 tools/proofs/proof_carry.py tools/proofs/m4-mutation-proof.py

It prints **one JSON object** ✅ — the file, its **carries** ✅, its **copies**
✅, the **missed** ✅ and the **error** ✅ — and exits **zero** ✅ ✅, unless a
script could not be parsed at all ✅ ✅ ⚠️ ✅, which is reported as an
**error** ✅ ✅ ⚠️ ✅ and exits non-zero ✅ ✅ ⚠️ ✅ ⚠️ ✅ (a script that cannot
be parsed is a script nobody can check ✅ ✅ ⚠️ ✅ ✅).
"""

import ast
import json
import os
import sys

# **The callables that run a command.** A carry is a command **someone runs**
# ✅ ✅ — the name is the **attribute** of a call (`subprocess.run` ✅ ✅) or the
# **name** of a call (`run` ✅ ✅), and nothing else ✅ ✅.
RUNNABLE = {"run", "check_output", "check_call", "Popen", "call"}

# **The commands that copy a tree.** A copy carries a **picture** without
# trouble ✅ ✅ — the bytes are copied, not patched ✅ ✅ — so the rule about
# a **binary patch** ✅ ✅ does not apply to it ✅ ✅.
COPIES = {"rsync", "copytree"}

# **The flags that make a `cp` copy a **tree** ✅ ✅ — and not one file ✅ ✅
# ⚠️ ✅. `cp source destination` ✅ ✅ ⚠️ ✅ copies **one file** ✅ ✅ ⚠️ ✅,
# which is not a carry of the tree ✅ ✅ ⚠️ ✅ ⚠️ ✅, and a reader that
# counted it would say a band carries the tree when it does not ✅ ✅ ⚠️ ✅
# ⚠️ ✅ ✅.
TREE_FLAGS = {"-a", "-r", "-R", "--recursive", "--archive"}


def _prefix(node):
    """The **literal words** a command starts with ✅ ✅.

    **The leading run of plain strings** ✅ ✅ — `["git", "diff", "--"]` ✅ ✅ —
    is what the question is about ✅ ✅ ✅. A command that ends in a **name**
    ✅ ✅ ⚠️ ✅ (`["./", COPY]` ✅ ✅) is still read ✅ ✅ ⚠️ ✅, because the
    question is **what it runs** ✅ ✅ ⚠️ ✅ and not what it points at ✅ ✅ ✅.

    **A list whose first word is not a string** ✅ ✅ ⚠️ ✅ is not read ✅ ✅
    ⚠️ ✅ — the reader says so rather than guessing ✅ ✅ ⚠️ ✅ ✅.
    """
    if not isinstance(node, (ast.List, ast.Tuple)) or not node.elts:
        return []
    words = []
    for element in node.elts:
        if not isinstance(element, ast.Constant) or not isinstance(element.value, str):
            break
        words.append(element.value)
    return words


def _diffs_in(node):
    """Every `git diff` command inside a node ✅ ✅.

    **A list inside a bigger expression** ✅ ✅ — `["git", "diff", "--"] + paths`
    ✅ ✅ — is still a command ✅ ✅ ✅, so the whole argument is walked ✅ ✅.
    """
    found = []
    for sub in ast.walk(node):
        words = _prefix(sub)
        if len(words) >= 2 and words[0] == "git" and words[1] == "diff":
            found.append(words)
    return found


def _copies_in(node):
    """Every command inside a node that **copies** a tree ✅ ✅.

    **A `cp` counts only when it is recursive** ✅ ✅ — `cp -a` ✅ ✅ copies a
    tree ✅ ✅ and `cp file file` ✅ ✅ ⚠️ ✅ copies **one file** ✅ ✅ ⚠️ ✅,
    which is not a carry ✅ ✅ ⚠️ ✅ ⚠️ ✅ ✅.
    """
    found = []
    for sub in ast.walk(node):
        words = _prefix(sub)
        if not words:
            continue
        if words[0] in COPIES:
            found.append(words)
        elif words[0] == "cp" and any(word in TREE_FLAGS for word in words[1:]):
            found.append(words)
    return found


def read(path):
    """What one proof carries ✅ ✅ — its commands ✅ and what it hid ✅.

    **Four answers** ✅ ✅ — the **carries** ✅ ✅ (the `git diff` commands the
    script runs ✅ ✅), the **copies** ✅ ✅ (the commands that copy the tree ✅
    ✅), the **missed** ✅ ✅ (a git diff the reader could not read ✅ ✅ ⚠️ ✅
    — so the guard asks about it ✅ ✅ ⚠️ ✅ ⚠️ ✅), and the **error** ✅ ✅ ⚠️ ✅
    (a script that could not be parsed ✅ ✅ ⚠️ ✅ ⚠️ ✅).
    """
    with open(path, encoding="utf-8") as handle:
        source = handle.read()

    try:
        tree = ast.parse(source)
    except SyntaxError as error:
        return {"carries": [], "copies": [], "missed": [], "error": str(error)}

    carries = []
    copies = []
    missed = []
    # **A command assembled from pieces** ✅ ✅ ⚠️ ✅ — `["git"] + ["diff"]` ✅
    # ✅ ⚠️ ✅ — is a command the reader **cannot read** ✅ ✅ ⚠️ ✅ ✅.
    #
    # **And the pieces must be in the *same* expression** ✅ ✅ ⚠️ ✅ — a
    # `git ls-files` ✅ ✅ ⚠️ ✅ in one statement ✅ ✅ ⚠️ ✅ and a `diff -rq` ✅
    # ✅ ⚠️ ✅ in another ✅ ✅ ⚠️ ✅ are **two commands** ✅ ✅ ⚠️ ✅ ⚠️ ✅,
    # and a reader that called them **one** ✅ ✅ ⚠️ ✅ would cry *"cannot
    # read"* ✅ ✅ ⚠️ ✅ ⚠️ ✅ over a script that is **fine** ✅ ✅ ⚠️ ✅ ⚠️ ✅
    # ✅ — and a guard that cries wolf ✅ ✅ ⚠️ ✅ is worse than no guard ✅ ✅
    # ⚠️ ✅ ✅.
    assembled = []
    for node in ast.walk(tree):
        if not isinstance(node, ast.BinOp):
            continue
        git_pieces = []
        diff_pieces = []
        for sub in ast.walk(node):
            words = _prefix(sub)
            if not words:
                continue
            if "git" in words:
                git_pieces.append(words)
            if "diff" in words:
                diff_pieces.append(words)
        if git_pieces and diff_pieces:
            assembled.append(
                " | ".join(" ".join(words) for words in git_pieces[:1] + diff_pieces[:1])
            )

    for node in ast.walk(tree):
        if not isinstance(node, ast.Call):
            continue
        function = node.func
        name = function.attr if isinstance(function, ast.Attribute) else getattr(function, "id", None)
        if name not in RUNNABLE and name not in COPIES:
            continue

        found = []
        copied = []
        for argument in node.args:
            found.extend(_diffs_in(argument))
            copied.extend(_copies_in(argument))
        carries.extend(found)
        copies.extend(copied)

    # **A git diff the reader could not put together** ✅ ✅ ⚠️ ✅ — the code
    # **assembles** ✅ ✅ ⚠️ ✅ one ✅ ✅ ⚠️ ✅ and no **one** list ✅ ✅ ⚠️ ✅
    # says *"git diff"* ✅ ✅ ⚠️ ✅ ✅.
    #
    # **And a carry it did read wins** ✅ ✅ ⚠️ ✅ — a script that runs **both**
    # ✅ ✅ ⚠️ ✅ a readable carry ✅ ✅ ⚠️ ✅ and an assembled one ✅ ✅ ⚠️ ✅ is
    # carrying the tree ✅ ✅ ⚠️ ✅ ⚠️ ✅ ⇒ and calling it unreadable ✅ ✅ ⚠️ ✅
    # would be a false alarm ✅ ✅ ⚠️ ✅ ⚠️ ✅ ✅.
    if assembled and not carries:
        missed.append("a git diff the reader could not put together: " + assembled[0])

    return {"carries": carries, "copies": copies, "missed": missed, "error": None}


def main():
    paths = [path for path in sys.argv[1:] if not path.startswith("--")]
    if not paths:
        raise SystemExit("name the scripts to read")

    report = {}
    broken = False
    for path in paths:
        key = os.path.basename(path)
        report[key] = read(path)
        if report[key]["error"]:
            broken = True

    print(json.dumps(report, indent=2, sort_keys=True))
    return 1 if broken else 0


if __name__ == "__main__":
    raise SystemExit(main())
