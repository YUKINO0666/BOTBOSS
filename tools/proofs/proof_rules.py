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
"""

import json
import os

# **Every mutation went red.** The only exit code that means "proved".
EXIT_ALL_RED = 0

# **Something did not go red.** The run happened; the proof is not satisfied.
EXIT_NOT_PROVED = 1

# **The proof has gone stale.** Nothing ran, because an anchor is no longer
# where the mutation expects it. **This is not a pass, and it is not a
# failure of the product** — it is the instrument telling the truth.
EXIT_STALE = 2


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
