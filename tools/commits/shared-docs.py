#!/usr/bin/env python3
"""Prepare the two shared documents for a commit that carries only this session's work.

The other session is working in the same checkout, and two of the documents we
both touched (`docs/DECISIONS.md` and `docs/PROGRESS.md`) hold **their**
section as well as ours. The house rule is that a commit never carries another
session's pending work, so this script writes the two documents as
**`HEAD` plus our own section** — theirs stays in the working tree, for them to
commit.

Usage:  python3 tools/commits/shared-docs.py <out-dir> [decision-heading] [progress-heading]

The headings name **our own section** in each document — and they are
arguments ✅ ✅ because **two sessions commit in this checkout** ✅ ✅ ✅: each
one has its own decision number ✅ ✅, so a hard-coded heading would be
**right for one and wrong for the other** ✅ ⚠️ ✅ ✅. The defaults are the
session that wrote this script's ✅ ✅.
"""

import os
import subprocess
import sys

MAIN = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

# The documents we share, and the heading that starts our own section in each.
DECISION_HEADING = "## D-160 — "
PROGRESS_HEADING = "## 2026-11-22 — D-160: "


def documents(decision_heading: str, progress_heading: str):
    return [
        ("docs/DECISIONS.md", decision_heading),
        ("docs/PROGRESS.md", progress_heading),
    ]


def main() -> int:
    out = sys.argv[1] if len(sys.argv) > 1 else "/tmp/bba-commit-docs"
    os.makedirs(out, exist_ok=True)

    decision_heading = sys.argv[2] if len(sys.argv) > 2 else DECISION_HEADING
    progress_heading = sys.argv[3] if len(sys.argv) > 3 else PROGRESS_HEADING

    for relative, our_heading in documents(decision_heading, progress_heading):
        working = open(os.path.join(MAIN, relative), encoding="utf-8").read()
        head = subprocess.run(
            ["git", "show", f"HEAD:{relative}"],
            cwd=MAIN,
            check=True,
            capture_output=True,
            text=True,
        ).stdout

        if our_heading not in working:
            raise SystemExit(f"{relative}: our section is not in the working tree")

        # **Our section** — everything from our heading to the end of the file.
        ours = working[working.index(our_heading) :]

        # **Their section** — whatever sits between `HEAD` and our heading.
        theirs = working[len(head) : working.index(our_heading)]
        if theirs.strip() == "":
            raise SystemExit(f"{relative}: there is no other session's section to leave out")

        # **The commit's copy**: `HEAD` plus our section, and nothing of theirs.
        path = os.path.join(out, relative.replace("/", "__"))
        with open(path, "w", encoding="utf-8") as handle:
            handle.write(head.rstrip("\n") + "\n\n" + ours)
        print(f"{relative}: {len(theirs)} characters of the other session's work left out")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
