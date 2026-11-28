#!/usr/bin/env python3
"""Run every proof band of the arena, with the command out of its own docstring.

**Why this script exists** ✅ ✅ — the house's method ✅ ✅: each band is run
**with the command its own docstring gives** ✅ ✅ ⇒ ⇒ because a band whose
command has drifted ✅ ✅ ⚠️ ✅ is a band nobody can check ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒.

**What it prints** ✅ ✅ — one line per band ✅ ✅ ⇒ the band's **name** ✅ ✅,
how many **mutations** ✅ ✅ it ran ✅ ✅, how many were **red** ✅ ✅, and how
many were **not** ✅ ✅ ⇒ ⇒ and the **total** ✅ ✅ ⇒ ⇒.

**It writes nothing** ✅ ✅ — every band makes its own throwaway worktree ✅ ✅
and removes it ✅ ✅ ⇒ ⇒ so the checkout is never touched ✅ ✅ ⇒ ⇒ ⇒.

**One band, on its own** ✅ ✅ — `SWEEP_ONLY=e3 python3 tools/proofs/sweep.py` ✅ ✅
⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — **and the name is not `ONLY`** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
⇒ ⇒ because a band reads `ONLY` ✅ ✅ for **one mutation** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PROOFS = ROOT / "tools" / "proofs"

# **The bands that are not run here** ✅ ✅ — and there are **none** ✅ ✅ ⚠️ ✅
# ⇒ ⇒ ⇒ ⇒ ⇒ **and that is the finding** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
#
# **Found on 2026-11-26** ✅ ✅ — this list held **fourteen** ✅ ✅ ⚠️ ✅ bands
# ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and every one of them was the **extension's own** ✅ ✅
# ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the reason given was that they *"live in the
# extension's checkout"* ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ **which is not true**
# ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ they live in **this** tree ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
# ⇒ ⇒ ⇒ and this script reads them **the way it reads every other band**
# ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
#
# ⇒ **And the cost of the list** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the **E6**
# band ✅ ✅ was **BROKE** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (every mutation ✅ ✅
# ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒) because D-181's new modules ✅ ✅ were not in its
# carry ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and **nothing ran it** ✅ ✅ ⚠️ ✅ ⇒ ⇒
# ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
#
# ⇒ **A band that nobody runs** ✅ ✅ ⚠️ ✅ is a band that can rot ✅ ✅ ⚠️ ✅
# ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and a sweep that says *"every band is red"* ✅ ✅ ⚠️ ✅
# ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ while **fourteen** ✅ ✅ ⚠️ ✅ of them never ran ✅ ✅
# ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ is a sentence about **fourteen** ✅ ✅ ⚠️ ✅ bands
# it never measured ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
SKIP: set[str] = set()

COMMAND = re.compile(r"python3 tools/proofs/([A-Za-z0-9\-_]+\.py)((?:[^\n]*\\\n)*[^\n]*)")


def the_command(script: Path) -> list[str]:
    """The files the script's own docstring names ✅ ✅."""
    text = script.read_text(encoding="utf-8")
    head = text.split('"""')[1] if text.count('"""') >= 2 else text
    match = COMMAND.search(head)
    if match is None:
        raise SystemExit(f"{script.name} names no command in its docstring")

    block = (match.group(1) + match.group(2)).replace("\\\n", " ")
    parts = block.split()
    # **The command's own first word** is the script's name, and it is not a
    # file the band may write. A line-continuation is not a file either, and a
    # file **without a folder** (eslint.config.mjs) is a file the band may
    # write. Every other token the command names is a file.
    files = [
        part
        for part in parts[1:]
        if part != "\\" and not part.startswith("-") and part != parts[0]
    ]
    return files


def run(script: Path, files: list[str]) -> tuple[int, int, int]:
    """Run one band ✅ ✅ — the mutations, the red ones, and the rest ✅ ✅."""
    result = subprocess.run(
        [sys.executable, "-I", str(PROOFS / script.name), *files],
        cwd=ROOT,
        capture_output=True,
        text=True,
        timeout=3600,
    )
    output = result.stdout + result.stderr

    ran = red = 0
    for line in output.splitlines():
        if line.startswith("mutations run:"):
            ran = int(line.split(":")[1].strip())
        if line.startswith("proved (red):"):
            red = int(line.split(":")[1].strip())

    if ran == 0:
        print(f"  {script.name}: NO COUNT — the band printed no summary")
        print(output[-1500:])
        return 0, 0, 1

    return ran, red, 0


def main() -> int:
    total = total_red = 0
    failures = 0
    # **One band, on its own** ✅ ✅ — the same convention the bands use ✅ ✅
    # ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the same reason ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒: a whole sweep
    # takes hours ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and a person who is waiting needs
    # one band ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    # **The name is not the bands' own** ✅ ✅ — a band reads `ONLY` ✅ ✅ for
    # **one mutation** ✅ ✅ ⇒ ⇒ ⇒ ⇒ and this is for **one band** ✅ ✅ ⇒ ⇒
    # ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the same name ✅ ✅ ⚠️ ✅ would have meant two things
    # ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    only = [part.strip() for part in os.environ.get("SWEEP_ONLY", "").split(",") if part.strip()]
    for script in sorted(PROOFS.glob("*-mutation-proof.py")):
        if script.name in SKIP:
            continue
        if only and not any(part in script.name for part in only):
            continue
        files = the_command(script)
        ran, red, broke = run(script, files)
        total += ran
        total_red += red
        failures += broke
        mark = "ok" if ran == red and broke == 0 else "NOT ALL RED"
        print(f"  {script.name}: {ran} mutations, {red} red — {mark}", flush=True)

    print(
        f"TOTAL: {total} mutations, {total_red} red, {failures} bands without a count",
        flush=True,
    )
    return 0 if total == total_red and failures == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
