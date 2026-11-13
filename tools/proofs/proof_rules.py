"""The rules both proofs share: what an anchor is, and what a run earned.

**Pure.** Nothing here runs a test, writes a file or touches the disk beyond
reading the file a mutation names. Both rules are here so that the two
proof scripts cannot drift apart — the rule that decides *whether a mutation
can be applied* is the same rule that decides *whether the proof is still
live*.

**Why this module exists.** A proof that proves nothing must not look like a
proof that passed, and there were two ways it did:

- **The exit code.** The scripts printed `NOT proved: 1` and then **exited
  0**. A chain of commands — or a person glancing at `&& echo OK` — read a
  proof that had proved nothing as a proof that had passed. **The exit code
  is now decided here, once**, and both scripts use it.
- **The stale anchor.** A mutation names a line of code by its text. When the
  code moves, the mutation cannot be applied — and the proof used to carry on
  and report a number that read like a result. **A proof that cannot be
  applied now refuses to run**, and says which mutation went stale and in
  which file.

**The two failure codes are not the same.** `EXIT_STALE` means *this proof
has gone out of date* — nothing was proved, because nothing ran.
`EXIT_NOT_PROVED` means *it ran, and something did not go red*. A caller
that only wants to know "did everything get proved" should treat both as
failure, which is what a non-zero exit does.

**How to ask this module a question.** `report()` takes the results a run
produced and answers two questions — what the summary says, and what the exit
code is — so the verdict of a run is a **function of its results** and can be
re-read without running the run again. `--verdict <file>` is that: the same
function, fed a results file.

**And a third question, asked the same way.** `classify_run()` answers *"what
did this test run earn?"* — and it is the question the four proof scripts used
to answer **four times, four different ways**. That was a false proof, and it
was found for real on 2026-11-12, on the level's door (M9-T10): a test file
that could not even be **collected** — a module that throws while it is
imported — made the runner exit non-zero, and every script read a non-zero
exit as *"the guard went red"*. So **six mutations were recorded as proved
that had proved nothing at all**.

The fix is not a wider marker but a different question. **A red is a failed
test, not a non-zero exit code**, and the two are told apart by vitest's own
report:

| what happened | vitest says | exit | the state |
|---|---|---|---|
| a test failed | `Failed Tests 1` | 1 | `RED` |
| a test threw at run time | `Failed Tests 1` | 1 | `RED` |
| a test threw a **`SyntaxError`** at run time | `Failed Tests 1` | 1 | `RED` |
| a test failed **and** the file's `afterAll` hung | `Failed Tests 1`, `Failed Suites 1` | 1 | `RED` |
| the file could not be collected | `Failed Suites 1`, `Tests  no tests` | 1 | `BROKE` |
| a module threw at import | `Failed Suites 1`, `Tests  no tests` | 1 | `BROKE` |
| a promise nobody handled | `Unhandled Errors`, `Tests  1 passed` | 1 | `ERROR` |
| everything passed | `Tests  N passed` | 0 | `GREEN` |

**The last three rows exit 1 as well**, so the exit code could never tell them
apart, and the old rule — `code != 0` means red — read a file that never ran
as a guard that failed. The rule now lives here, once, and every script asks
this module the same question.

**And the third row was found for real, on 2026-11-13, on the level's report
(M9-T12).** A guard whose *subject* is a `SyntaxError` — *"this value is not
JSON"* — proves itself by throwing one **at run time**, and the runner prints
that error at the start of a line, which is exactly where the **parse-error**
marker looks. So the rule read a mutation that had gone **red** as a mutation
that had **broken the file**, and the summary filed it under *"broken / other"*
— a red that was really there, hidden by a misreading of its own evidence.
**The failed test is the evidence, and it is asked for first**; the parse
error is only asked about when no test failed, because **a file that does not
parse never ran, and a file that never ran cannot have a failed test**.

**The third row was found for real, on the same day.** The M9 proof (M9-T10)
broke the shop's refusal of a page it has never heard of, and the shop — with
the refusal gone — **threw instead of answering**. The guarding test then
**timed out**, and the file's `afterAll` hook timed out with it, so the runner
reported a failed test **and** a failed suite. The rule as first written read
the failed suite first and called the run `BROKE` — which hid a red that was
really there. **A failed test is the evidence; a failed suite beside it is the
consequence.** So the failed test is asked for first.

---

**How to ask this module a question about a run.** `classify_run(code,
output)` is that question, and `--classify <file>` asks it of a captured run:
the file holds `{"code": …, "output": "…"}`, and the answer is one word.
"""

import json
import os
import re
import sys

# **Every mutation went red.** The only exit code that means "proved".
EXIT_ALL_RED = 0

# **Something did not go red.** The run happened; the proof is not satisfied.
EXIT_NOT_PROVED = 1

# **The proof has gone stale.** Nothing ran, because an anchor is no longer
# where the mutation expects it. **This is not a pass, and it is not a
# failure of the product** — it is the instrument telling the truth.
EXIT_STALE = 2

# **What a test run earned.** Five states, and only one of them is a proof.
GREEN = "GREEN"
RED = "RED"
SYNTAX = "SYNTAX"
BROKE = "BROKE"
ERROR = "ERROR"

# **A syntax error, and only a syntax error.** The bare word "SyntaxError"
# can appear inside a quoted line of source in a failure message — a harness
# prints the file it broke, and that file may well mention the word — so the
# marker has to be at the start of a line, which is where a traceback and
# vitest's own report put it.
SYNTAX_MARKER = re.compile(
    r"^\s*(?:SyntaxError|\[SyntaxError\]|(?:Error:\s*)?Transform failed)",
    re.MULTILINE,
)

# **A file that never ran.** vitest says so itself, in its own report: a
# **suite** that failed to collect is a `Failed Suites` section, and the
# summary then says `Tests  no tests`. Both are checked, and both are
# anchored at the start of a line so that a quoted line of source cannot
# raise them by accident.
FAILED_SUITE_SECTION = re.compile(r"^\s*(?:⎯+\s*)?Failed Suites\s+\d+", re.MULTILINE)
NO_TESTS_LINE = re.compile(r"^\s*Tests\s+no tests", re.MULTILINE)

# **A test that failed.** This is the only thing that makes a run a proof.
FAILED_TEST_SECTION = re.compile(r"^\s*(?:⎯+\s*)?Failed Tests\s+\d+", re.MULTILINE)

# The name of a test that failed, as vitest prints it.
FAILED_NAME = re.compile(r"^\s*(?:×|✕|FAIL)\s+(.*)$")


def classify_run(code, output):
    """What a test run earned: `GREEN`, `RED`, `SYNTAX`, `BROKE` or `ERROR`.

    **A red is a failed test, not a non-zero exit code.**

    That distinction was found for real on 2026-11-12, while proving the
    level's door (M9-T10): a test file whose module throws while it is
    imported **cannot be collected**, vitest exits 1, and every proof script
    read that as *"the guard went red"*. Six mutations were recorded as
    proved that had proved nothing.

    So the question is asked in the order the evidence arrives:

    1. **Did a test fail?** vitest's own `Failed Tests` section is the proof,
       and it is asked for **first**, because a run can report it *and* other
       things at once: a test that failed while the file's `afterAll` hook
       timed out is a **red** whose suite failure is its consequence, and
       reading the suite first hid that red; a test that **threw** is a red
       too, and the error it threw is the subject of the guard — a guard
       about a value that is not JSON proves itself with a `SyntaxError`, and
       that error is printed where the parse-error marker looks, so asking
       about the parse error first called a real red a broken file.
    2. **Could the file be parsed?** A syntax error is its own state: the
       mutation itself is broken, not the guard. It is asked about **only when
       no test failed** — because a file that does not parse never ran, and a
       file that never ran cannot have a failed test.
    3. **Did the file run at all?** A failed *suite* and a summary of
       `no tests` both mean the file never ran — so nothing was proved. A
       `beforeAll` that throws lands here too: its tests are **skipped**, and
       a skipped test is not a failed one.
    4. **Did it pass?** Exit 0 with no complaint is green.
    5. **Otherwise, nothing was proved, and this rule does not say why.**
       A run that exits 1 with `1 passed` and an unhandled error is the
       case: the test passed, the run did not. That is **`ERROR`**, and it
       is its own state on purpose — a catch-all that answered `BROKE`
       would be a second answer to the same question, and **two answers
       that cannot be told apart are one answer that cannot be proved**.
    """
    if FAILED_TEST_SECTION.search(output):
        return RED
    if SYNTAX_MARKER.search(output):
        return SYNTAX
    if FAILED_SUITE_SECTION.search(output) or NO_TESTS_LINE.search(output):
        return BROKE
    if code == 0:
        return GREEN
    return ERROR


def failed_names(output, limit=None):
    """The names of the tests that failed, as vitest printed them.

    **In the order vitest printed them, without repeats** — the reader of a
    proof wants the names of the guards that went red, and a name repeated
    three times is noise.
    """
    names = []
    for line in output.splitlines():
        match = FAILED_NAME.match(line)
        if match:
            name = match.group(1).strip()
            if name not in names:
                names.append(name)
    if limit is None:
        return names
    return names[:limit]


def clear_results(path):
    """Remove a results file before a run starts.

    **A results file that outlives its run is a lie.** This was found for
    real on 2026-11-06: a proof was run with its output piped into `head`,
    the pipe closed, the run was cut short after the sixth mutation, and the
    file the next reader looked at was the **previous** run's — a full set of
    numbers that read like a result, describing a run that had not happened.

    So the file is removed *before* the work starts, and it is written again
    after every mutation (`write_results`). A run that is cut short then
    leaves behind only the mutations it actually ran.
    """
    if os.path.exists(path):
        os.remove(path)


def write_results(path, results):
    """Write the results a run has produced so far.

    Written after **every** mutation, not once at the end, so an interrupted
    run leaves a file that says how far it got — and says nothing about the
    mutations it never reached.
    """
    with open(path, "w", encoding="utf-8") as handle:
        json.dump(results, handle, indent=2, ensure_ascii=False)


def edit_source(source, edits):
    """Apply the edits to the source, and return the new source.

    **The rule is that an anchor must match exactly once.** A mutation that
    matched twice would break a file it was not written for, and one that
    matched nothing is a mutation that has gone stale — both are refused.

    **Raises** `ValueError` with the reason, which is the same text the
    caller shows a person.
    """
    for old, new in edits:
        count = source.count(old)
        if count != 1:
            raise ValueError(f"the anchor matched {count} times, not once:\n{old}")
        source = source.replace(old, new)
    return source


def check_source(source, edits):
    """Ask the same rule as a question: what is wrong, if anything.

    **None** when the mutation can be applied; the reason when it cannot.
    This is `edit_source` without the edit, so the two cannot disagree about
    what a live anchor is.
    """
    try:
        edit_source(source, edits)
    except ValueError as error:
        return str(error)
    return None


def stale_anchors(mutations, root):
    """The mutations whose anchor is no longer in the file they name.

    **Each entry says which mutation, which file, and what is wrong** — never
    the whole file, and never the code that was supposed to be broken.

    The file is read from `root`, which is the checkout the proof will run
    against, so the question is asked *before* the worktree is made.
    """
    stale = []
    for mutation in mutations:
        mid, path, _, what, edits = mutation
        try:
            with open(os.path.join(root, path), encoding="utf-8") as handle:
                source = handle.read()
        except OSError:
            stale.append(
                {
                    "id": mid,
                    "file": path,
                    "what": what,
                    "reason": "the file this mutation names is not there",
                }
            )
            continue
        problem = check_source(source, edits)
        if problem is not None:
            stale.append({"id": mid, "file": path, "what": what, "reason": problem})
    return stale


def summarise(results):
    """Split the results into the three the summary names."""
    red = [row for row in results if row.get("state") == "RED"]
    green = [row for row in results if row.get("state") == "GREEN"]
    other = [row for row in results if row.get("state") not in ("RED", "GREEN")]
    return red, green, other


def report(results, write=print):
    """Print the summary and **return the exit code the run earned**.

    The exit code is the point of this function: a run that proved everything
    exits 0, and **anything else exits non-zero** — a mutation that stayed
    green, one that broke the file, and one that could not be applied at all.
    """
    red, green, other = summarise(results)
    write("")
    write("=== SUMMARY ===")
    write(f"mutations run:   {len(results)}")
    write(f"proved (red):    {len(red)}")
    write(f"NOT proved:      {len(green)}")
    write(f"broken / other:  {len(other)}")
    for row in other:
        write(f"  {row['id']} {row['state']}: {row['what']}")
    for row in green:
        write(f"  {row['id']} stayed green: {row['what']}")
    if green or other:
        return EXIT_NOT_PROVED
    return EXIT_ALL_RED


def report_stale(stale, write=print):
    """Say which mutations have gone stale, and return the exit code.

    **The message says what to do.** "This proof has gone stale" with a list
    of the mutations and the files they name is a personable sentence; a
    number that reads like a result is not.
    """
    write("")
    write("=== THIS PROOF HAS GONE STALE ===")
    write(
        "A mutation names the code it breaks by its text. The code moved, so "
        "the mutation cannot be applied — and a proof that cannot be applied "
        "must not report a number that reads like a result."
    )
    write(f"mutations that can no longer be applied: {len(stale)}")
    for row in stale:
        write(f"  {row['id']} — {row['what']}")
        write(f"      file:   {row['file']}")
        write(f"      reason: {row['reason'].splitlines()[0]}")
    write("")
    write("**Nothing was proved.** Fix the anchor, or fix the mutation, and")
    write("run the proof again — do not read the number above as a result.")
    return EXIT_STALE


def classify_of(path):
    """The state a captured test run earned.

    **The capture holds both the exit code and the output**, because the
    exit code is half the question: a run that exited 1 with a failed *test*
    is a proof, and a run that exited 1 with a failed *suite* is not, and
    the difference is only in the output — but the code is still needed for
    the green case.
    """
    with open(path, encoding="utf-8") as handle:
        capture = json.load(handle)
    return classify_run(int(capture["code"]), str(capture["output"]))


def main():
    """Ask this module a question from the command line.

    `--classify <file>` answers *"what did this run earn?"* about a captured
    run, so that a reader — a person or a test — can ask the **same** rule
    the scripts ask, rather than a copy of it.
    """
    arguments = sys.argv[1:]
    if arguments and arguments[0] == "--classify":
        if len(arguments) < 2:
            raise SystemExit("--classify needs the file the run was captured to")
        print(classify_of(arguments[1]))
        return EXIT_ALL_RED
    raise SystemExit("ask for --classify <file>, or nothing at all")


if __name__ == "__main__":
    main()
