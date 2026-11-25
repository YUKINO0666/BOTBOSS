#!/usr/bin/env python3
"""The rule-9 mutation proof for M3-T5 and M3-T7 (D-049, D-050).

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m3-t5-t7-mutation-proof.py \\
        src/domain/verification/checks.ts \\
        src/domain/verification/verifier.ts \\
        src/domain/plans/plan-schema.ts \\
        src/domain/actions/action-outcome.ts \\
        src/runner/executor/executor.ts \\
        src/llm/plan-schema.ts \\
        src/domain/evidence/plan-record.ts \\
        src/domain/evidence/action-log.ts \\
        src/domain/evidence/secret-scan.ts \\
        src/runner/evidence/secret-scan.ts \\
        src/runner/orchestrator/run-orchestrator.ts \\
        src/llm/redact.ts \\
        src/llm/anthropic.ts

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

`ONLY=T07` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

Two halves, and both are here:

- **T01–T19 — the security catalogue (M3-T5).** The split between a rule and
  a value, the answerability refusals, the seven judges, the refused chain,
  the plan record and the model's wire mapping.
- **L01–L15 — the secret-leak scan (M3-T7).** The policy, the runner's half,
  the orchestrator, the model's answer and the action log.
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
    # --- M3-T5: the security catalogue -----------------------------------------
    ("T01", "src/domain/verification/checks.ts",
     "tests/unit/security-checks.test.ts",
     "the one rule is demoted to a value, so a target may contradict itself and call it a guess",
     [("    case 'cookie_secure_on_https':\n      return 'rule'",
       "    case 'cookie_secure_on_https':\n      return 'value'")]),

    ("T02", "src/domain/verification/checks.ts",
     "tests/unit/security-checks.test.ts",
     "a header check may be answered by a step that reads the text",
     [("  header_present: {\n    action: 'read_response',",
       "  header_present: {\n    action: 'read_text',")]),

    ("T03", "src/domain/verification/checks.ts",
     "tests/unit/security-checks.test.ts",
     "a document check may be answered by a read around a needle",
     [("    wholeDocument: true,\n", "")]),

    ("T04", "src/domain/verification/verifier.ts",
     "tests/unit/security-checks.test.ts",
     "the header check passes whether the header is there or not",
     [("        verdict: 'fail',\n        reason: `the response carried no \\`${check.header}\\` header`,",
       "        verdict: 'pass',\n        reason: `the response carried no \\`${check.header}\\` header`,")]),

    ("T05", "src/domain/verification/verifier.ts",
     "tests/unit/security-checks.test.ts",
     "the header's value is quoted in the reason, and a value may be a credential",
     [("      reason: `the response carried the header \\`${check.header}\\`, which it must not carry`,",
       "      reason: `the response carried the header \\`${check.header}\\`, which it must not carry: ${value}`,")]),

    ("T06", "src/domain/verification/verifier.ts",
     "tests/unit/security-checks.test.ts",
     "the status check passes whatever the response answered",
     [("  if (read.response.status === check.status) {", "  if (true) {")]),

    ("T07", "src/domain/verification/verifier.ts",
     "tests/unit/security-checks.test.ts",
     "the Secure rule passes a cookie that may travel in the clear",
     [("  const insecure = cookies.filter(\n    (cookie) => !cookie.attributes.some((attribute) => attribute.toLowerCase() === 'secure'),\n  )",
       "  const insecure = cookies.filter(() => false)")]),

    ("T08", "src/domain/verification/verifier.ts",
     "tests/unit/security-checks.test.ts",
     "the flag check passes a cookie that carries no flag",
     [("  const carries = check.flag === 'HttpOnly' ? cookie.httpOnly : cookie.secure",
       "  const carries = true")]),

    ("T09", "src/domain/verification/verifier.ts",
     "tests/unit/security-checks.test.ts",
     "the SameSite check passes a cookie that says something else",
     [("  if (cookie.sameSite.toLowerCase() === check.sameSite.toLowerCase()) {",
       "  if (true) {")]),

    ("T10", "src/domain/verification/verifier.ts",
     "tests/unit/security-checks.test.ts",
     "a document that was cut short is judged anyway — a false all-clear",
     [("  if (read.source.truncated) {", "  if (false) {")]),

    ("T11", "src/domain/verification/verifier.ts",
     "tests/unit/security-checks.test.ts",
     "a document read around a needle is judged as if it were the document",
     [("  if (read.source.found !== undefined) {", "  if (false) {")]),

    ("T12", "src/domain/verification/verifier.ts",
     "tests/unit/security-checks.test.ts",
     "the refused chain is ignored, so an open redirect is never seen",
     [("  } else if (view.outcome.chain !== undefined) {", "  } else if (false) {")]),

    ("T13", "src/runner/executor/executor.ts",
     "tests/unit/executor.test.ts",
     "a refused navigation does not say where the page wanted to go",
     [("      chain: [refusal.url],\n", "")]),

    ("T14", "src/runner/executor/executor.ts",
     "tests/unit/security-scan-fixture.test.ts",
     "a prevented chain is not kept, so the open redirect is never seen",
     [("      // The chain is kept: it is where the browser was going, and the last\n"
       "      // hop is the one the guard refused. A security check reads it to see\n"
       "      // whether the target tried to send the browser somewhere else.\n"
       "      chain: chain.hops,\n",
       "")]),

    ("T15", "src/domain/evidence/plan-record.ts",
     "tests/unit/plan-record.test.ts",
     "the document check's text is written down, and a check may name a secret on purpose",
     [("    case 'source_lacks':\n      return {\n        kind: check.kind,\n        steps: [check.step],\n        text: { length: check.text.length, fingerprint: fingerprint(check.text) },\n      }",
       "    case 'source_lacks':\n      return {\n        kind: check.kind,\n        steps: [check.step],\n        text: { length: check.text.length, fingerprint: fingerprint(check.text), text: check.text },\n      }")]),

    ("T16", "src/domain/evidence/plan-record.ts",
     "tests/unit/plan-record.test.ts",
     "the header's name is dropped from the record",
     [("      return { kind: check.kind, steps: [check.step], header: check.header }",
       "      return { kind: check.kind, steps: [check.step] }")]),

    ("T17", "src/llm/plan-schema.ts",
     "tests/unit/llm-plan-schema.test.ts",
     "the wire mapping drops the header a check is about",
     [("  header_present: ['step', 'header'],", "  header_present: ['step'],")]),

    ("T18", "src/llm/plan-schema.ts",
     "tests/unit/llm-plan-schema.test.ts",
     "the wire mapping lets a check carry a field its kind does not have",
     [("  const stray = Object.keys(candidate).filter((key) => key !== 'kind' && !allowed.includes(key))",
       "  const stray = Object.keys(candidate).filter(() => false)")]),

    ("T19", "src/domain/plans/plan-schema.ts",
     "tests/unit/security-checks.test.ts",
     "the refusal of a check that could never be judged is gone",
     [("      if (\n        needs.wholeDocument === true &&\n        step.action.type === 'read_source' &&\n        step.action.contains !== undefined\n      ) {",
       "      if (false) {")]),

    # --- M3-T7: the secret-leak scan --------------------------------------------
    ("L01", "src/domain/evidence/secret-scan.ts",
     "tests/unit/secret-scan.test.ts",
     "the scan finds nothing, whatever the evidence holds",
     [("    if (occurrences === 0) continue", "    if (true) continue")]),

    ("L02", "src/domain/evidence/secret-scan.ts",
     "tests/unit/secret-scan.test.ts",
     "the finding carries the secret itself, and a report about a leak is a second copy",
     [("    findings.push({ place, secret: secret.label, occurrences })",
       "    findings.push({ place, secret: secret.value, occurrences })")]),

    ("L03", "src/domain/evidence/secret-scan.ts",
     "tests/unit/secret-scan.test.ts",
     "a secret shorter than four characters is looked for",
     [("    if (needle.length < MIN_SECRET_LENGTH) continue", "    if (false) continue")]),

    ("L04", "src/runner/evidence/secret-scan.ts",
     "tests/unit/secret-leak-scan.test.ts",
     "the action log is not scanned",
     [("  if (actionLog !== undefined) places.push({ place: 'the action log', text: actionLog })",
       "  if (false) places.push({ place: 'the action log', text: actionLog })")]),

    ("L05", "src/runner/evidence/secret-scan.ts",
     "tests/unit/secret-leak-scan.test.ts",
     "the console log is not scanned",
     [("  if (consoleLog !== undefined) places.push({ place: 'the console log', text: consoleLog })",
       "  if (false) places.push({ place: 'the console log', text: consoleLog })")]),

    ("L06", "src/runner/evidence/secret-scan.ts",
     "tests/unit/secret-leak-scan.test.ts",
     "the plan record is not scanned",
     [("  if (plan !== undefined) places.push({ place: 'the plan record', text: plan })",
       "  if (false) places.push({ place: 'the plan record', text: plan })")]),

    ("L07", "src/runner/evidence/secret-scan.ts",
     "tests/unit/secret-leak-scan.test.ts",
     "the verification report is not scanned",
     [("  if (verification !== undefined) places.push({ place: 'the verification report', text: verification })",
       "  if (false) places.push({ place: 'the verification report', text: verification })")]),

    ("L08", "src/runner/evidence/secret-scan.ts",
     "tests/unit/secret-leak-scan.test.ts",
     "a screenshot's bytes are not scanned",
     [("    places.push({ place: 'a screenshot', text: shot.bytes.toString('latin1') })\n", "")]),

    ("L09", "src/runner/evidence/secret-scan.ts",
     "tests/unit/secret-leak-scan.test.ts",
     "an artefact's name is not scanned",
     [("    places.push({ place: 'an artefact name', text: shot.path })\n", "")]),

    ("L10", "src/runner/evidence/secret-scan.ts",
     "tests/unit/secret-leak-scan.test.ts",
     "a scan that could not be done says it worked",
     [("    ok: true,\n    watched: secrets.length,", "    ok: false,\n    watched: secrets.length,")]),

    ("L11", "src/runner/orchestrator/run-orchestrator.ts",
     "tests/unit/secret-leak-scan.test.ts",
     "a scan that failed is reported as a clean scan",
     [("        ok: false,\n        watched: this.#secrets.length,", "        ok: true,\n        watched: this.#secrets.length,")]),

    ("L12", "src/runner/orchestrator/run-orchestrator.ts",
     "tests/unit/secret-leak-scan.test.ts",
     "the run does not scan its evidence at all",
     [("    const leakScan = await this.#scan(request.runId)", "    const leakScan = undefined")]),

    ("L13", "src/llm/anthropic.ts",
     "tests/unit/llm-provider.test.ts",
     "the model's answer is not scrubbed, and an answer becomes a plan",
     [("          value: redactAnswer(parsed, secrets),", "          value: parsed,")]),

    ("L14", "src/llm/redact.ts",
     "tests/unit/llm-redact.test.ts",
     "only the top of the answer is scrubbed, and a plan's words are nested",
     [("  if (value !== null && typeof value === 'object') {\n"
       "    const out: Record<string, unknown> = {}\n"
       "    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {\n"
       "      out[key] = redactAnswer(item, secrets)\n"
       "    }\n"
       "    return out as T\n"
       "  }",
       "  if (value !== null && typeof value === 'object') {\n    return value\n  }")]),

    ("L15", "src/domain/evidence/action-log.ts",
     "tests/unit/action-log.test.ts",
     "the needle a scan looks for is written down, and the needle may be the credential",
     [("                fingerprint: fingerprint(action.contains),",
       "                fingerprint: action.contains,")]),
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
    # ONLY=T07 python3 proof/run.py <files>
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
