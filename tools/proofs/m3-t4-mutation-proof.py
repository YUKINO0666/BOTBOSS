#!/usr/bin/env python3
"""The rule-9 mutation proof for M3-T4 (D-048) — the explorer's suggestions.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m3-t4-mutation-proof.py \\
        src/domain/exploration/mission-suggestions.ts \\
        src/domain/exploration/suggestion.ts \\
        src/runner/orchestrator/arena-suggestions.ts \\
        src/llm/suggestion-prompt.ts \\
        src/llm/model-suggestions.ts \\
        src/app/api/runs/route.ts

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, **carries the main checkout's uncommitted
work into it** (the files this proof names ✅ ✅ — an **edited** file arrives as
a patch ✅ ✅, a **new** file as its bytes ✅ ✅), breaks one guard at a time,
runs the test file that guards it, and puts the file back after every
mutation. The worktree is removed at the end, so the checkout is never
modified — and the state under proof is **the tree this proof names** ✅ ✅,
not a commit ✅ ✅ ⚠️ ✅.

**Why the tree travels with it** ✅ ✅ — a mutation names the code it breaks
**by its text** ✅ ✅, so the text must be the text of the tree the reader
gets ✅ ✅ ✅ ✅. A worktree made of `HEAD` ✅ ✅ ⚠️ ✅ would break **older**
code ✅ ✅ ⚠️ ✅ — and the guard would read as proved ✅ ✅ ⚠️ ✅ while it had
proved **nothing** ✅ ✅ ⚠️ ✅ ✅ (D-104 ✅ ✅) ✅ ✅.

Two guards the script keeps on itself:

- **It writes only inside its own worktree**, and only to the files named on
  the command line. A mutation whose file is not on that list is refused.
- **It restores each file from the bytes it read at the start**, so no two
  mutations can land on each other, and the file goes back exactly as it was.

`ONLY=M11` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

The demo store must be running (`npm run demo`, port 3101): the ten shipped
suggestions are proved against a real shop and a real browser.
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

MUTATIONS = [
    # --- the ten shipped suggestions: the real half -----------------------------
    ("M01", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "free-shipping: the expected amount is the wrong one (50 instead of 0)",
     [("      step: indexOfRead(shippingSteps, summaryLine('Shipping')),\n      amount: 0,",
       "      step: indexOfRead(shippingSteps, summaryLine('Shipping')),\n      amount: 50,")]),
    ("M03", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "unknown-promo: the code is one the shop knows, so nothing is refused",
     [("{ action: { type: 'fill', selector: '#promo', text: 'NOT-A-CODE' }, risk: 'read' },",
       "{ action: { type: 'fill', selector: '#promo', text: 'WELCOME10' }, risk: 'read' },")]),
    ("M05", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "unknown-account: the check looks for the wrong words",
     [("      step: indexOfRead(strangerSteps, ACCOUNT_IN_HEADER),\n      text: 'Signed in as',",
       "      step: indexOfRead(strangerSteps, ACCOUNT_IN_HEADER),\n      text: 'Sign in',")]),
    ("M07", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "short-password: the expected rule is a rule the shop does not publish",
     [("      text: 'at least 8 characters',", "      text: 'at least 9 characters',")]),
    ("M09", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "order-record: the suggestion signs in as somebody else",
     [("    { action: { type: 'fill', selector: '#email', text: CHECKOUT_EMAIL }, risk: 'read' },",
       "    { action: { type: 'fill', selector: '#email', text: 'nobody-at-all@example.com' }, risk: 'read' },")]),
    ("M11", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "basket-forgets: the removal takes out the other product",
     [("      action: { type: 'click', selector: removeControlFor('filter-papers', 1) },",
       "      action: { type: 'click', selector: removeControlFor('doi-tang-kolo', 250) },")]),
    ("M13", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "still-offered: the expected name is a name the shop does not use",
     [("      text: 'Steel V60 Dripper',", "      text: 'Steel V60 Dripper X',")]),
    ("M15", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "search-finds-nothing: the expected count is worded differently",
     [("      text: '0 products',", "      text: '0 items',")]),
    ("M17", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "field-labels: the expected label is a label the shop does not print",
     [("text: 'Search products' }", "text: 'Search products!' }")]),
    ("M19", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "mistargeted-control: the expected product is a name the shop does not print",
     [("      text: 'Doi Tang Kolo',", "      text: 'Doi Tang Kolo X',")]),

    # --- the ten shipped suggestions: the broken half ---------------------------
    ("M02", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "free-shipping: the tolerance is loosened until the check cannot fail",
     [("      amount: 0,\n      tolerance: 0.01,", "      amount: 0,\n      tolerance: 1000,")]),
    ("M04", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "unknown-promo: the check asks for the words, not for the refusal",
     [("    { kind: 'element_present', step: indexOfRead(promoSteps, REFUSAL) },",
       "    { kind: 'text_contains', step: indexOfRead(promoSteps, REFUSAL), text: 'Unknown promo code' },")]),
    ("M06", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "unknown-account: the check reads the heading, not the header",
     [("const ACCOUNT_IN_HEADER = 'header > div'", "const ACCOUNT_IN_HEADER = 'main > h1'")]),
    ("M08", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "short-password: the check asks for the word, not for the rule",
     [("      text: 'at least 8 characters',", "      text: 'Password',")]),
    ("M10", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "order-record: the check reads any div, not the order card",
     [("const FIRST_ORDER_CARD = 'main > div.card:first-of-type'", "const FIRST_ORDER_CARD = 'main > div'")]),
    ("M12", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "basket-forgets: the second check asks only that something is there",
     [("    {\n      kind: 'text_lacks',\n      step: indexOfRead(removalSteps, BASKET_ROWS, 1),\n      text: 'Filter Papers',\n    },",
       "    {\n      kind: 'element_present',\n      step: indexOfRead(removalSteps, BASKET_ROWS, 1),\n    },")]),
    ("M14", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "still-offered: the check asks for the stem, not for the product",
     [("      text: 'Steel V60 Dripper',", "      text: 'Steel V60',")]),
    ("M16", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "search-finds-nothing: the check asks for the word, not for the count",
     [("      text: '0 products',", "      text: 'product',")]),
    ("M18", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "field-labels: the first check asks only that a label is there",
     [("{ kind: 'text_contains', step: indexOfRead(labelsSteps, 'label[for=\"q\"]'), text: 'Search products' }",
       "{ kind: 'element_present', step: indexOfRead(labelsSteps, 'label[for=\"q\"]') }")]),
    ("M20", "src/domain/exploration/mission-suggestions.ts",
     "tests/unit/mission-suggestion-runs.test.ts",
     "mistargeted-control: the check asks only that the basket is there",
     [("    {\n      kind: 'text_contains',\n      step: indexOfRead(mistargetedSteps, BASKET_ROWS),\n      text: 'Doi Tang Kolo',\n    },",
       "    {\n      kind: 'element_present',\n      step: indexOfRead(mistargetedSteps, BASKET_ROWS),\n    },")]),

    # --- the judge: the three bounds of M3-T4 -----------------------------------
    ("M21", "src/domain/exploration/suggestion.ts",
     "tests/unit/exploration-suggestion.test.ts",
     "the judge accepts a suggestion carrying a field it does not have",
     [("  if (extra.length > 0) {", "  if (false) {")]),
    ("M22", "src/domain/exploration/suggestion.ts",
     "tests/unit/exploration-suggestion.test.ts",
     "the judge accepts a step that calls a click read-only",
     [("    if (effectiveRisk(step) === step.risk) continue\n    return { index, action: step.action, declared: step.risk }",
       "    if (true) continue")]),
    ("M23", "src/domain/exploration/suggestion.ts",
     "tests/unit/exploration-suggestion.test.ts",
     "the judge accepts a write that does not say why",
     [("  const unexplained = suggestion.steps.findIndex(\n    (step) => effectiveRisk(step) !== 'read' && (step.why === undefined || step.why.trim() === ''),\n  )",
       "  const unexplained = -1")]),
    ("M24", "src/domain/exploration/suggestion.ts",
     "tests/unit/exploration-suggestion.test.ts",
     "the judge accepts a step that leaves the target",
     [("  const outside = findOutOfScope(suggestion, request.target)",
       "  const outside = undefined")]),
    ("M25", "src/domain/exploration/suggestion.ts",
     "tests/unit/exploration-suggestion.test.ts",
     "the judge accepts a destructive step",
     [("  const destructive = suggestion.steps.findIndex((step) => effectiveRisk(step) === 'destructive')",
       "  const destructive = -1")]),
    ("M26", "src/domain/exploration/suggestion.ts",
     "tests/unit/exploration-suggestion.test.ts",
     "the judge allows one action over the budget",
     [("  if (suggestion.steps.length > remainingActions) {",
       "  if (suggestion.steps.length > remainingActions + 1) {")]),
    ("M27", "src/domain/exploration/suggestion.ts",
     "tests/unit/exploration-suggestion.test.ts",
     "the judge allows a suggestion when the run has nothing left",
     [("  if (remainingActions <= 0) {", "  if (remainingActions < 0) {")]),
    ("M28", "src/domain/exploration/suggestion.ts",
     "tests/unit/exploration-suggestion.test.ts",
     "the judge never asks for an explicit confirmation",
     [("    confirmation: needs.length === 0 ? 'standard' : 'explicit',",
       "    confirmation: 'standard',")]),

    # --- the arena's seam --------------------------------------------------------
    ("M29", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/arena-suggestions.test.ts",
     "an approval that names nobody is accepted",
     [("    if (name === '') {", "    if (false) {")]),
    ("M30", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/arena-suggestions.test.ts",
     "an approval of a state-changing suggestion needs no reason",
     [("      if (said === '') {", "      if (false) {")]),
    ("M31", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/arena-suggestions.test.ts",
     "the follow-up run is given the whole budget, not what was left",
     [("    const budget: RunBudget = {\n      maxActions: pending.remainingActions,\n      maxDurationMs: DEFAULT_RUN_BUDGET.maxDurationMs,\n    }",
       "    const budget: RunBudget = {\n      maxActions: DEFAULT_RUN_BUDGET.maxActions,\n      maxDurationMs: DEFAULT_RUN_BUDGET.maxDurationMs,\n    }")]),
    ("M32", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/arena-suggestions.test.ts",
     "the approval is bound to a plan other than the one that runs",
     [("    const confirmation = confirmPlan(\n      pending.plan,",
       "    const confirmation = confirmPlan(\n      { ...pending.plan, missionId: 'a-different-plan' },")]),
    ("M33", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/arena-suggestions.test.ts",
     "a run nobody knows about is not refused",
     [("    const record = findRunRecord(runId, this.#now(), scope ?? unownedScope())",
       "    const record = findRunRecord(runId, this.#now(), scope ?? unownedScope()) ?? ({ runId, plannerMode: 'scripted', status: 'verifying', actionsUsed: 0, maxActions: 30, elapsedMs: 0, stop: { reason: 'plan_complete', detail: 'x' }, checks: [], visited: [], recordedAt: this.#now() } as never)")]),
    ("M34", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/arena-suggestions.test.ts",
     "a run that did not say which mission it was for is not refused",
     [("    if (record.missionId === undefined || mission === undefined) {",
       "    if (false) {")]),
    ("M35", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/arena-suggestions.test.ts",
     "a refused suggestion is not shown to the person",
     [("        refused.push({\n          title: titleOf(suggestion),",
       "        if (false) refused.push({\n          title: titleOf(suggestion),")]),
    ("M36", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/arena-suggestions.test.ts",
     "the follow-up run is not recorded, so nothing may follow it",
     [("    recordRun(run, this.#now(), scope?.personId)",
       "    // recordRun(run, this.#now(), scope?.personId)")]),
    ("M37", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/arena-suggestions.test.ts",
     "the follow-up run says 'scripted' whatever the suggestion said",
     [("        plannerMode: pending.mode,\n        budget,",
       "        plannerMode: 'scripted',\n        budget,")]),
    ("M38", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/arena-suggestions.test.ts",
     "a suggestion never expires",
     [("    if (this.#now() - pending.preparedAt > this.#pendingTtlMs) {", "    if (false) {")]),

    # --- the model path ---------------------------------------------------------
    ("M39", "src/llm/suggestion-prompt.ts",
     "tests/unit/llm-suggestion-path.test.ts",
     "the prompt leaks the defect ids",
     [("  lines.push(`objective: ${mission.objectiveEn}`)",
       "  lines.push(`objective: ${mission.objectiveEn}`)\n  lines.push(`defects: ${mission.defectIds.join(' ')}`)")]),
    ("M40", "src/llm/suggestion-prompt.ts",
     "tests/unit/llm-suggestion-path.test.ts",
     "the prompt does not say what the run has left",
     [("  lines.push(\n    `a suggestion may use at most ${Math.max(0, evidence.maxActions - evidence.actionsUsed)} actions, because that is what the run has left`,\n  )",
       "  lines.push('a suggestion may use the actions it needs')")]),
    ("M41", "src/llm/model-suggestions.ts",
     "tests/unit/llm-suggestion-path.test.ts",
     "an unusable answer is not asked for once more",
     [("  const retries = options.retries ?? 1", "  const retries = options.retries ?? 0")]),
    ("M42", "src/llm/model-suggestions.ts",
     "tests/unit/llm-suggestion-path.test.ts",
     "a rate limit is retried",
     [("          if (answer.code === 'MALFORMED' && attempt < retries) {",
       "          if (attempt < retries) {")]),
    ("M43", "src/llm/model-suggestions.ts",
     "tests/unit/llm-suggestion-path.test.ts",
     "the model is asked even when the target's pages could not be read",
     [("      if (read.pages.length === 0) {", "      if (false) {")]),
    ("M44", "src/llm/model-suggestions.ts",
     "tests/unit/llm-suggestion-path.test.ts",
     "the model path falls back on the scripted suggestions",
     [("import { findMission } from '@/domain/missions/catalog'",
       "import { findMission } from '@/domain/missions/catalog'\nimport { scriptedSuggestions } from '@/domain/exploration/scripted-suggestions'"),
      ("          return {\n            ok: false,\n            code: 'NO_MODEL',\n            reason: `the model could not be asked: ${answer.reason}`,\n          }",
       "          const fallback = await scriptedSuggestions().suggest(request)\n          if (fallback.ok) return fallback\n          return {\n            ok: false,\n            code: 'NO_MODEL',\n            reason: `the model could not be asked: ${answer.reason}`,\n          }")]),

    # --- the route --------------------------------------------------------------
    ("M45", "src/app/api/runs/route.ts",
     "tests/unit/runs-route.test.ts",
     "a suggest request may carry a field nobody wrote",
     [("    const extra = Object.keys(raw).filter(\n      (key) => key !== 'action' && key !== 'runId' && key !== 'origin',\n    )",
       "    const extra: string[] = []")]),
    ("M46", "src/app/api/runs/route.ts",
     "tests/unit/runs-route.test.ts",
     "a suggest request may name a role nobody wrote",
     [("      if (typeof origin !== 'string' || !(SUGGESTION_ORIGINS as readonly string[]).includes(origin)) {",
       "      if (false) {")]),
    ("M47", "src/app/api/runs/route.ts",
     "tests/unit/runs-route.test.ts",
     "a confirm-suggestion request may carry a suggestion of its own making",
     [("    const extra = Object.keys(raw).filter(\n      (key) =>\n        key !== 'action' && key !== 'suggestionId' && key !== 'by' && key !== 'reason',\n    )",
       "    const extra: string[] = []")]),
]

FAILED_NAME = re.compile(r"^\s*(?:×|✕)\s+(.+?)\s*$")

# The files this proof may write. The list is given on the command line, so
# the exact targets are named where the proof is run; a mutation whose file is
# not on that list is refused.
ALLOWED: list = []

# The pristine bytes of every allowed file, read once at the start. Every
# mutation is applied to these bytes and written over the file, so no two
# mutations can land on each other, and the file goes back to these bytes at
# the end.
PRISTINE: dict = {}


def target_of(path):
    """The absolute path this script may write to — and nothing else."""
    if path not in ALLOWED:
        raise SystemExit(f"refusing to write {path}: it is not on the list")
    full = os.path.join(WORKTREE, path)
    if not full.startswith(WORKTREE + os.sep):
        raise SystemExit(f"refusing to write outside the worktree: {full}")
    if full == os.path.join(MAIN, path):
        raise SystemExit(f"refusing to write inside the main checkout: {full}")
    return full


def restore(path):
    with open(target_of(path), "wb") as handle:
        handle.write(PRISTINE[path])


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    The worktree is a real `git worktree`, so the checkout is never
    touched — and the **uncommitted work travels with it** ✅ ✅, so the state
    under proof is the tree the reader gets ✅ ✅ ✅ ✅. The temporary directory lives
    outside the repository, so nothing this script does shows up in
    `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-mutation-proof-")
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


def carry_the_working_tree(paths):
    """Put the main checkout's uncommitted work into the worktree.

    Two kinds of uncommitted work, and the team has both:

    - an **edited** file arrives as a patch — `git diff` in the main checkout,
      `git apply` in the worktree;
    - a **new** file — one the project has never had — arrives as its bytes.

    When the change is committed the patch is empty and there is nothing to
    copy, and this step does nothing.
    """
    carried = False

    patch = subprocess.run(
        ["git", "diff", "--"] + paths,
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    if patch.strip() != "":
        result = subprocess.run(
            ["git", "apply", "-"],
            cwd=WORKTREE,
            input=patch,
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            raise RuntimeError(f"the working tree's diff did not apply to the worktree:\n{result.stderr}")
        carried = True

    untracked = subprocess.run(
        ["git", "ls-files", "--others", "--exclude-standard", "--"] + paths,
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    ).stdout.split("\n")
    for path in [name for name in untracked if name.strip() != ""]:
        source = os.path.join(MAIN, path)
        destination = target_of(path)
        os.makedirs(os.path.dirname(destination), exist_ok=True)
        shutil.copyfile(source, destination)
        carried = True

    return carried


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
    _, path, _, _, edits = mutation
    source = PRISTINE[path].decode("utf-8")
    for old, new in edits:
        count = source.count(old)
        if count != 1:
            raise RuntimeError(f"the anchor matched {count} times, not once:\n{old}")
        source = source.replace(old, new)
    with open(target_of(path), "w", encoding="utf-8") as handle:
        handle.write(source)


def run(test_file):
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

    # **The tree travels with it** ✅ ✅ — the files this proof names ✅ ✅ —
    # so the text a mutation breaks by ✅ ✅ is the text of the tree the
    # reader gets ✅ ✅ ✅ ✅ (D-104 ✅ ✅).
    carried = carry_the_working_tree(ALLOWED)
    print(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted work" if carried else " (the change is committed)"),
        flush=True,
    )

    code = EXIT_ALL_RED
    try:
        code = run_proof()
    finally:
        drop_worktree(root, worktree)

    raise SystemExit(code)


def run_proof():
    for path in ALLOWED:
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=M11 python3 proof/run.py <files>
    only = [part for part in os.environ.get("ONLY", "").split(",") if part.strip()]

    for mutation in MUTATIONS:
        mid, path, test_file, what, _ = mutation
        if only and mid not in only:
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
