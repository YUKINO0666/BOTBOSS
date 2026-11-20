#!/usr/bin/env python3
"""The rule-9 mutation proof for M8 — the public room.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m8-mutation-proof.py \\
        src/proxy.ts \\
        src/runner/http/deployment.ts \\
        src/runner/http/session.ts \\
        src/runner/http/person.ts \\
        src/runner/http/rate-limit.ts \\
        src/domain/people/account.ts \\
        src/domain/people/scope.ts \\
        src/domain/people/forgotten-password.ts \\
        src/domain/arena/not-found.ts \\
        src/domain/campaign/board-store.ts \\
        src/domain/campaign/campaign-report.ts \\
        src/domain/shop/world.ts \\
        src/domain/runs/isolation.ts \\
        src/db/repositories/people.ts \\
        src/db/repositories/runs.ts \\
        src/db/repositories/campaigns.ts \\
        src/db/repositories/items.ts \\
        src/db/read-report.ts \\
        src/db/read-campaign.ts \\
        src/db/scope.ts \\
        src/db/migrations.ts \\
        src/app/api/session/route.ts \\
        src/app/not-found.tsx \\
        src/app/api/runs/route.ts \\
        src/app/api/runs/progress/route.ts \\
        src/app/api/evidence/screenshot/route.ts \\
        src/runner/browser/run-context.ts \\
        src/runner/orchestrator/pending-plans.ts \\
        src/runner/orchestrator/run-records.ts \\
        src/runner/orchestrator/run-orchestrator.ts \\
        src/runner/orchestrator/run-progress.ts \\
        src/runner/orchestrator/run-ownership.ts \\
        src/runner/orchestrator/arena-runs.ts \\
        src/runner/orchestrator/lead-market.ts \\
        src/runner/orchestrator/shop-worlds.ts \\
        src/runner/orchestrator/arena-suggestions.ts \\
        src/domain/shop/store-paths.ts \\
        src/domain/shop/shop-links.ts \\
        src/runner/shop/shop-proxy.ts \\
        src/app/shop/[[...path]]/route.ts \\
        demo/server.mjs \\
        tools/run.mjs \\
        tests/unit/decision-citations.test.ts \\
        tests/unit/proof-ids.test.ts \\
        tools/proofs/m8-mutation-proof.py

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

**Why the working tree is carried over**

M8's code is **not committed** — it is in the working tree, and some of it is
untracked (the accounts, the session, the door) and some of it is a **rename**
that is staged (`src/middleware.ts` → `src/proxy.ts`). A worktree of `HEAD`
alone would not contain any of it, so the proof carries the **whole** diff
against `HEAD` (`git diff HEAD`, which covers the staged rename as well as the
unstaged edits) and copies the untracked files across. Once M8 is committed,
the diff is empty and this step does nothing.

Two guards the script keeps on itself:

- **It writes only inside its own worktree**, and only to the files named on
  the command line. A mutation whose file is not on that list is refused.
- **It restores each file from the bytes it read at the start**, so no two
  mutations can land on each other, and the file goes back exactly as it was.

`ONLY=M871` runs a single mutation, for re-proving one case on its own.
`PROOF_KEEP=1` keeps the throwaway worktree and prints its path, so a person
can look at what a mutation broke; the worktree is removed otherwise.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

**Every id in this file names one mutation, and one mutation only.**
An id that two proofs both use says nothing about which proof it came from,
and a citation of the wrong one sends a reader to a guard that was never
broken. The M9 proof (`tools/proofs/m9-mutation-proof.py`) was written
alongside this one and **reused** the M9xx numbers, so this file's ids were
renumbered into bands of their own: **M801–M892** (M8-T1), **M996–M1006**
(M8-T5), **M1007–M1016** (the board, the report and the 404), **M1101–M1149**
(M8-T2, M8-T3 and M8-T4), **M1150–M1154** (the five mutations that break
the id guard and the citation guard on purpose) and **M1155–M1159** (the five
mutations that break the decision-number guard on purpose). **No other proof
uses any of them** — and `tests/unit/proof-ids.test.ts` says so, so a collision
cannot land silently again. The nine mutations at the end of this file break
those guards on purpose, which is why the proof may write **its own source**
(in the throwaway worktree, and only there).

The milestone it covers (docs/IMPLEMENTATION_PLAN.md §5):

- **M8-T1** — the identity: the accounts, the signed session, the door, the
  door's honest answer for a forgotten password, the gate in front of the
  pages, and the deployment's own refusals.
- **M8-T2** — the rows are scoped: the one predicate every read is narrowed
  by, the repositories that use it, the two readers that pass it on, and the
  process-wide stores that ask who owns the thing they are holding.
- **M8-T3** — the shop is per session: the world's name and who may choose
  it, the store's adoption of the name the arena gave it, the seeded context
  that holds the world's cookie and nothing else, the registry that remembers
  which world a run stood in, and the follow-up run that carries on in it.
- **M8-T4** — the shop's window: the paths the arena publishes and the ones
  it does not, the links and the cookies the shop's own pages are rewritten
  with, the headers the window does not carry upstream, the world's name as the
  server's, the shop's door and its limit, and the wiring that stands a person
  in a shop of their own.
- **M8-T5** — the pages are per person: the screen a run is on belongs to a
  person, the two read routes that show a live run ask who is calling and
  whose run it is, the two authorities (the live registry and the rows) hand
  over to each other without a gap, and the empty owner id means the same
  thing to both of them.
- **the board** — the detective's board is per person in the same browser:
  the key names the person as well as the hunt, the parts of the key cannot
  be made ambiguous, the board that was kept before is adopted rather than
  left behind, and a caller that belongs to nobody keeps no board at all.
- **the report** — the hunt's report does not contradict itself: a hunt that
  ran **no wave at all** does not claim that every wave found something, and
  a hunt that ran a wave and found something in it says so. The defect was
  found by hand, in the room's own rehearsal.
- **the 404** — one page answers for a path, a mission, a hunt and a run, and
  it says the same true thing for all four: the words live in the domain and
  the page renders them, the rulebook holds the copy to what it may not say,
  and the page never says whose the thing was. The defect was found by hand,
  in the room's own rehearsal.
- **the decision numbers** — one number, one decision: the room's world
  decision and the roguelike's level decision were both written as **D-077**,
  in two sessions writing in the same tree, and the renumbering that settled
  the collision **did not carry its citations** — forty-five places went on
  naming a decision about something else. The guard holds the numbering, the
  citations, the milestone each decision declares, and the fact that every
  file the sweep reads is **readable as text**: one of the files that carried
  a stale citation held a raw NUL byte, and every text tool skipped it.
"""

import json
import os
import subprocess
import sys
import tempfile

# The rules both proofs share: what an anchor is, and what a run earned.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from proof_rules import (  # noqa: E402
    EXIT_ALL_RED,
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
#
# **The environment may name it instead**, so that a copy of this script can
# be run against another checkout — which is how the standing guard
# (`tests/unit/proof-scripts.test.ts`) proves that the rules below can fail,
# without moving anything in the real one.
MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)

# The throwaway worktree, created by `main()` and removed when it is done.
WORKTREE = None

# The bytes of each allowed file, as they were when the proof started.
PRISTINE = {}
# **The state a run earned is decided in `proof_rules`, once.** The markers
# that tell a failed *test* from a file that never ran are not written here
# again: four scripts that each read a non-zero exit as "the guard went red"
# is how six mutations were once recorded as proved that had proved nothing
# (found on 2026-11-12, on the level's door — M9-T10).

# (id, file, test file, what the mutation breaks, the edits that break it)
MUTATIONS = [
    # --- M8-T1: the deployment's own refusals ---------------------------------
    ("M801", "src/runner/http/deployment.ts",
     "tests/unit/m8-deployment.test.ts",
     "a room with no key is opened anyway",
     [("  if (mode === 'room' && (configured === undefined || configured.length === 0)) {",
       "  if (mode === 'room' && false) {")]),

    ("M802", "src/runner/http/deployment.ts",
     "tests/unit/m8-deployment.test.ts",
     "the arena binds every address at once",
     [("  if (bindHost === '0.0.0.0' || bindHost === '::' || bindHost === '[::]') {",
       "  if (false) {")]),

    ("M803", "src/runner/http/deployment.ts",
     "tests/unit/m8-deployment.test.ts",
     "an empty bind address is accepted",
     [("  if (bindHost.length === 0) {", "  if (false) {")]),

    ("M804", "src/runner/http/deployment.ts",
     "tests/unit/m8-deployment.test.ts",
     "a lifetime that is not a number of hours is accepted",
     [("  if (!Number.isFinite(hours) || hours <= 0) {", "  if (false) {")]),

    ("M805", "src/runner/http/deployment.ts",
     "tests/unit/m8-deployment.test.ts",
     "an origin that is not an http address is accepted",
     [("  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {",
       "  if (false) {")]),

    # --- M8-T1: the account ---------------------------------------------------
    ("M811", "src/domain/people/account.ts",
     "tests/unit/m8-account.test.ts",
     "a password that is not the right one is accepted",
     [("  return timingSafeEqual(actual, expected)", "  return true")]),

    ("M812", "src/domain/people/account.ts",
     "tests/unit/m8-account.test.ts",
     "a name with a control character in it is accepted",
     [("  if (/[\\u0000-\\u001f\\u007f]/.test(name)) {", "  if (false) {")]),

    ("M813", "src/domain/people/account.ts",
     "tests/unit/m8-account.test.ts",
     "a password that is too short is accepted",
     [("  if (password.length < PASSWORD_MIN_LENGTH) {", "  if (false) {")]),

    # --- M8-T1: the people ----------------------------------------------------
    ("M821", "src/db/repositories/people.ts",
     "tests/unit/m8-people.test.ts",
     "the local operator appears in the list of accounts",
     [("'SELECT * FROM people WHERE is_local = 0 ORDER BY created_at, name'",
       "'SELECT * FROM people ORDER BY created_at, name'")]),

    ("M822", "src/db/repositories/people.ts",
     "tests/unit/m8-people.test.ts",
     "two people may take the same name",
     [("    if (isUniqueViolation(error)) {", "    if (false) {")]),

    ("M823", "src/db/repositories/people.ts",
     "tests/unit/m8-people.test.ts",
     "the local operator can be signed in as",
     [("  if (person.isLocal) return false",
       "  if (person.isLocal) return verifyPassword(password, '', hashPassword(password, ''))")]),

    # --- M8-T1: the session ---------------------------------------------------
    ("M831", "src/runner/http/session.ts",
     "tests/unit/m8-session.test.ts",
     "a cookie the arena did not sign is accepted",
     [("  if (!sameSignature(signature(secret, payload), givenSignature)) {",
       "  if (false) {")]),

    ("M832", "src/runner/http/session.ts",
     "tests/unit/m8-session.test.ts",
     "a cookie that has run out is accepted",
     [("  if (expiresAt <= now) return { ok: false, reason: 'EXPIRED' }",
       "  if (expiresAt <= 0) return { ok: false, reason: 'EXPIRED' }")]),

    ("M833", "src/runner/http/session.ts",
     "tests/unit/m8-session.test.ts",
     "a cookie that appears twice is resolved to one of them",
     [("  if (found.length > 1) return null", "  if (found.length > 99) return null")]),

    ("M834", "src/runner/http/session.ts",
     "tests/unit/m8-session.test.ts",
     "the signature is checked after the expiry, so a forged cookie reads as expired",
     [("  if (!sameSignature(signature(secret, payload), givenSignature)) {\n"
       "    return { ok: false, reason: 'BAD_SIGNATURE' }\n  }\n\n"
       "  if (expiresAt <= now) return { ok: false, reason: 'EXPIRED' }",
       "  if (expiresAt <= now) return { ok: false, reason: 'EXPIRED' }\n\n"
       "  if (!sameSignature(signature(secret, payload), givenSignature)) {\n"
       "    return { ok: false, reason: 'BAD_SIGNATURE' }\n  }")]),

    # --- M8-T1: the rate limiter ----------------------------------------------
    ("M841", "src/runner/http/rate-limit.ts",
     "tests/unit/m8-rate-limit.test.ts",
     "a failure is not counted",
     [("  current.count += 1", "  current.count += 0")]),

    ("M842", "src/runner/http/rate-limit.ts",
     "tests/unit/m8-rate-limit.test.ts",
     "the window never ends, so a locked-out account stays locked out",
     [("  if (current === undefined || now - current.startedAt >= current.windowMs) {\n"
       "    return { ok: true, failures: 0 }",
       "  if (current === undefined) {\n    return { ok: true, failures: 0 }")]),

    # --- M8-T1: the door ------------------------------------------------------
    ("M851", "src/app/api/session/route.ts",
     "tests/unit/m8-session-route.test.ts",
     "a request from another site is accepted",
     [("    const guard = checkLocalRequest(request, current)\n"
       "    if (!guard.ok) {\n"
       "      return json({ ok: false, reason: guard.reason }, guard.status)\n"
       "    }\n\n"
       "    let body: unknown",
       "    const guard = checkLocalRequest(request, current)\n"
       "    if (false) {\n"
       "      return json({ ok: false, reason: guard.reason }, guard.status)\n"
       "    }\n\n"
       "    let body: unknown")]),

    ("M852", "src/app/api/session/route.ts",
     "tests/unit/m8-session-route.test.ts",
     "an account that is locked out is let in anyway",
     [("      const verdict = checkRateLimit(key, limit, clock())\n      if (!verdict.ok) {",
       "      const verdict = checkRateLimit(key, limit, clock())\n      if (false) {")]),

    ("M853", "src/app/api/session/route.ts",
     "tests/unit/m8-session-route.test.ts",
     "a wrong password says which of the two was wrong",
     [("    if (person === undefined || !checkPersonPassword(database, person, password)) {",
       "    if (person === undefined) {\n"
       "      recordFailure(accountKey, FAILURE_WINDOW_MS, clock())\n"
       "      recordFailure(clientKey, FAILURE_WINDOW_MS, clock())\n"
       "      return json({ ok: false, reason: 'that name is not in the room' }, 401)\n"
       "    }\n"
       "    if (!checkPersonPassword(database, person, password)) {")]),

    ("M854", "src/app/api/session/route.ts",
     "tests/unit/m8-session-route.test.ts",
     "a body with a key nobody wrote is accepted",
     [("  })\n  .strict()\n", "  })\n")]),

    ("M855", "src/domain/people/forgotten-password.ts",
     "tests/unit/m8-forgotten-password.test.ts",
     "the door says nothing when the password is forgotten",
     [("export function forgottenPasswordAdvice(mode: DoorMode): ForgottenPasswordAdvice | null {\n"
       "  if (mode === 'unconfigured') return null",
       "export function forgottenPasswordAdvice(mode: DoorMode): ForgottenPasswordAdvice | null {\n"
       "  if (mode !== 'local') return null")]),

    # --- M8-T1: who is calling ------------------------------------------------
    ("M861", "src/runner/http/person.ts",
     "tests/unit/m8-session-route.test.ts",
     "a request with no session is the local operator even in a room",
     [("  if (config.mode === 'local') {",
       "  if (true) {")]),

    ("M862", "src/runner/http/person.ts",
     "tests/unit/m8-person.test.ts",
     "a cookie that names an account that is gone is still a person",
     [("      const person = findPersonById(db(), verdict.personId)",
       "      const person = findPersonById(db(), verdict.personId) ?? "
       "{ id: verdict.personId, name: 'ghost', isLocal: false, createdAt: 0 }")]),

    ("M863", "src/runner/http/person.ts",
     "tests/unit/m8-person.test.ts",
     "a cookie that names the local operator is still a person",
     [("      if (person !== undefined && !person.isLocal) {",
       "      if (person !== undefined) {")]),

    # --- M8-T1: the gate in front of the pages --------------------------------
    ("M871", "src/proxy.ts",
     "tests/unit/m8-proxy.test.ts",
     "the room's door does not lock",
     [("  const needsSession = config === null || config.mode === 'room'",
       "  const needsSession = false")]),

    ("M872", "src/proxy.ts",
     "tests/unit/m8-proxy.test.ts",
     "a deployment that cannot be read opens the door",
     [("  const needsSession = config === null || config.mode === 'room'",
       "  const needsSession = config !== null && config.mode === 'room'")]),

    ("M873", "src/proxy.ts",
     "tests/unit/m8-proxy.test.ts",
     "an unknown mission is not a 404",
     [("      return NextResponse.rewrite(new URL('/not-found', request.url), { status: 404 })",
       "      return NextResponse.next()")]),

    # --- M8-T1: the gate in front of the routes -------------------------------
    ("M891", "src/app/api/runs/route.ts",
     "tests/unit/m8-caller-gate.test.ts",
     "a request from nobody drives a browser",
     [("    const caller = identify(request)\n    if (caller === null) {",
       "    const caller = identify(request)\n    if (false) {")]),

    # --- M8-T1: the runner's own refusals -------------------------------------
    ("M881", "tools/run.mjs",
     "tests/unit/m8-room-refusals.test.ts",
     "the wildcard address is accepted",
     [("  if (REFUSED_BIND_HOSTS.includes(trimmed)) {", "  if (false) {")]),

    ("M882", "tools/run.mjs",
     "tests/unit/m8-room-refusals.test.ts",
     "a room without a key starts",
     [("  if (secret === undefined || secret.trim().length === 0) {", "  if (false) {")]),

    # --- M8-T1: the migration -------------------------------------------------
    ("M892", "src/db/migrations.ts",
     "tests/unit/db-migrations.test.ts",
     "the room has no built-in operator",
     [("      `INSERT OR IGNORE INTO people (id, name, password_hash, password_salt, is_local, created_at)\n"
       "         VALUES ('local', 'local', '', '', 1, 0)`,",
       "      `INSERT OR IGNORE INTO people (id, name, password_hash, password_salt, is_local, created_at)\n"
       "         VALUES ('local', 'local', '', '', 0, 0)`,")]),

    # --- M8-T2: the predicate every read is narrowed by ------------------------
    ("M1101", "src/db/scope.ts",
     "tests/unit/m8-scope.test.ts",
     "the predicate narrows nothing, so every scope sees every row",
     [("  return { sql: `${column} = ?`, params: [scope.personId] }",
       "  return { sql: '1 = 1', params: [] }")]),

    ("M1102", "src/db/scope.ts",
     "tests/unit/m8-scope.test.ts",
     "a person in the room sees the rows that belong to nobody",
     [("  if (scope.includesUnowned) {", "  if (true) {")]),

    ("M1103", "src/db/scope.ts",
     "tests/unit/m8-scope.test.ts",
     "the operator on loopback loses the rows written before the room existed",
     [("  if (scope.includesUnowned) {", "  if (false) {")]),

    # --- M8-T2: the runs ------------------------------------------------------
    ("M1104", "src/db/repositories/runs.ts",
     "tests/unit/m8-scope.test.ts",
     "a run is read by anybody who names its id",
     [("  const row = db.get<RunRow>(\n"
       "    `SELECT * FROM test_runs WHERE id = ? AND ${where.sql}`,\n"
       "    [id, ...where.params],\n"
       "  )",
       "  const row = db.get<RunRow>(\n"
       "    `SELECT * FROM test_runs WHERE id = ?`,\n"
       "    [id],\n"
       "  )")]),

    ("M1105", "src/db/repositories/runs.ts",
     "tests/unit/m8-scope.test.ts",
     "the count on the panel includes another person's runs",
     [("    `SELECT COUNT(*) AS count FROM test_runs WHERE ${where.sql}`,\n"
       "    [...where.params],",
       "    `SELECT COUNT(*) AS count FROM test_runs`,\n"
       "    [],")]),

    ("M1106", "src/db/repositories/runs.ts",
     "tests/unit/m8-scope.test.ts",
     "the list of runs includes another person's runs",
     [("      `SELECT * FROM test_runs WHERE ${where.sql} ORDER BY started_at DESC, id DESC LIMIT ?`,\n"
       "      [...where.params, limit],",
       "      `SELECT * FROM test_runs ORDER BY started_at DESC, id DESC LIMIT ?`,\n"
       "      [limit],")]),

    ("M1107", "src/db/repositories/runs.ts",
     "tests/unit/m8-scope.test.ts",
     "the waves that follow a run include another person's waves",
     [("    `SELECT * FROM test_runs WHERE parent_run_id = ? AND ${where.sql} ORDER BY started_at, id`,\n"
       "    [parentRunId, ...where.params],",
       "    `SELECT * FROM test_runs WHERE parent_run_id = ? ORDER BY started_at, id`,\n"
       "    [parentRunId],")]),

    # --- M8-T2: the hunt ------------------------------------------------------
    ("M1108", "src/db/repositories/campaigns.ts",
     "tests/unit/m8-scope.test.ts",
     "a hunt is read by anybody who names its id",
     [("  const row = db.get<CampaignRow>(\n"
       "    `SELECT * FROM campaigns WHERE id = ? AND ${where.sql}`,\n"
       "    [id, ...where.params],\n"
       "  )",
       "  const row = db.get<CampaignRow>(\n"
       "    `SELECT * FROM campaigns WHERE id = ?`,\n"
       "    [id],\n"
       "  )")]),

    ("M1109", "src/db/repositories/campaigns.ts",
     "tests/unit/m8-scope.test.ts",
     "the list of hunts includes another person's hunts",
     [("      `SELECT * FROM campaigns WHERE ${where.sql} ORDER BY started_at DESC, id DESC LIMIT ?`,\n"
       "      [...where.params, limit],",
       "      `SELECT * FROM campaigns ORDER BY started_at DESC, id DESC LIMIT ?`,\n"
       "      [limit],")]),

    ("M1110", "src/db/repositories/campaigns.ts",
     "tests/unit/m8-scope.test.ts",
     "the hunt being hunted is another person's",
     [("    `SELECT * FROM campaigns WHERE status = 'active' AND ${where.sql} ORDER BY started_at DESC, id DESC LIMIT 1`,\n"
       "    [...where.params],",
       "    `SELECT * FROM campaigns WHERE status = 'active' ORDER BY started_at DESC, id DESC LIMIT 1`,\n"
       "    [],")]),

    ("M1111", "src/db/repositories/campaigns.ts",
     "tests/unit/m8-scope.test.ts",
     "a stranger spends another person's pool",
     [("      WHERE id = ? AND ${where.sql} AND actions_used + actions_reserved + ? <= action_budget`,\n"
       "    [actions, id, ...where.params, actions],",
       "      WHERE id = ? AND actions_used + actions_reserved + ? <= action_budget`,\n"
       "    [actions, id, actions],")]),

    ("M1112", "src/db/repositories/campaigns.ts",
     "tests/unit/m8-scope.test.ts",
     "a stranger settles another person's ledger",
     [("      WHERE id = ? AND ${where.sql}`,\n"
       "    [spent, reserved, id, ...where.params],",
       "      WHERE id = ?`,\n"
       "    [spent, reserved, id],")]),

    ("M1113", "src/db/repositories/campaigns.ts",
     "tests/unit/m8-scope.test.ts",
     "a stranger gives another person's claim back",
     [("    'UPDATE campaigns SET actions_reserved = actions_reserved - ? WHERE id = ? AND ' + where.sql,\n"
       "    [reserved, id, ...where.params],",
       "    'UPDATE campaigns SET actions_reserved = actions_reserved - ? WHERE id = ?',\n"
       "    [reserved, id],")]),

    ("M1114", "src/db/repositories/campaigns.ts",
     "tests/unit/m8-scope.test.ts",
     "a stranger finishes another person's hunt",
     [("    'UPDATE campaigns SET status = \\'complete\\', completed_at = ? WHERE id = ? AND ' + where.sql,\n"
       "    [at, id, ...where.params],",
       "    'UPDATE campaigns SET status = \\'complete\\', completed_at = ? WHERE id = ?',\n"
       "    [at, id],")]),

    # --- M8-T2: the two readers ----------------------------------------------
    ("M1115", "src/db/read-campaign.ts",
     "tests/unit/m8-scope.test.ts",
     "a hunt shows the runs of a person who does not own it",
     [("    `SELECT * FROM test_runs WHERE campaign_id = ? AND ${where.sql} ORDER BY started_at, id`,\n"
       "    [campaignId, ...where.params],",
       "    `SELECT * FROM test_runs WHERE campaign_id = ? ORDER BY started_at, id`,\n"
       "    [campaignId],")]),

    ("M1116", "src/db/read-campaign.ts",
     "tests/unit/m8-scope.test.ts",
     "the cards on the board are another person's",
     [("      WHERE r.campaign_id = ? AND c.verdict = 'fail' AND ${where.sql}\n"
       "      ORDER BY r.started_at, c.check_index, c.id`,\n"
       "    [campaignId, ...where.params],",
       "      WHERE r.campaign_id = ? AND c.verdict = 'fail'\n"
       "      ORDER BY r.started_at, c.check_index, c.id`,\n"
       "    [campaignId],")]),

    ("M1117", "src/db/read-report.ts",
     "tests/unit/m8-scope.test.ts",
     "the report of a run is read without asking who is asking",
     [("export function readRunReport(\n",
       "function unscopedRun(db: Db, runId: string): StoredRun | undefined {\n"
       "  const row = db.get<{\n"
       "    id: string\n"
       "    mission_id: string | null\n"
       "    target_url: string\n"
       "    status: string\n"
       "    started_at: number\n"
       "    action_count: number\n"
       "    result_summary: string\n"
       "    planner_mode: string\n"
       "    stop_reason: string\n"
       "    stop_detail: string\n"
       "    max_actions: number\n"
       "    elapsed_ms: number\n"
       "    confirmed_by: string | null\n"
       "  }>('SELECT * FROM test_runs WHERE id = ?', [runId])\n"
       "  if (row === undefined) return undefined\n"
       "  return {\n"
       "    id: row.id,\n"
       "    ...(row.mission_id === null ? {} : { missionId: row.mission_id }),\n"
       "    targetUrl: row.target_url,\n"
       "    status: row.status,\n"
       "    startedAt: row.started_at,\n"
       "    actionCount: row.action_count,\n"
       "    resultSummary: row.result_summary,\n"
       "    plannerMode: row.planner_mode,\n"
       "    stopReason: row.stop_reason,\n"
       "    stopDetail: row.stop_detail,\n"
       "    maxActions: row.max_actions,\n"
       "    elapsedMs: row.elapsed_ms,\n"
       "    ...(row.confirmed_by === null ? {} : { confirmedBy: row.confirmed_by }),\n"
       "  }\n"
       "}\n"
       "\n"
       "export function readRunReport(\n"),
      ("  const run = findRun(db, runId, scope)",
       "  const run = findRun(db, runId, scope) ?? unscopedRun(db, runId)")]),

    # --- M8-T2: the stores that hold values, not rows -------------------------
    ("M1118", "src/runner/orchestrator/pending-plans.ts",
     "tests/unit/m8-scope.test.ts",
     "a prepared plan is found by somebody who did not prepare it",
     [("  if (!scopeOwns(scope, pending.ownerId)) return undefined\n"
       "\n"
       "  return pending",
       "  return pending")]),

    ("M1119", "src/runner/orchestrator/pending-plans.ts",
     "tests/unit/m8-scope.test.ts",
     "a prepared plan is taken by somebody who did not prepare it",
     [("  if (!scopeOwns(scope, pending.ownerId)) return undefined\n"
       "  store.delete(id)",
       "  store.delete(id)")]),

    ("M1120", "src/runner/orchestrator/run-records.ts",
     "tests/unit/m8-scope.test.ts",
     "a run's record is found by somebody who did not make the run",
     [("  if (!scopeOwns(scope, record.ownerId)) return undefined\n"
       "\n"
       "  return record",
       "  return record")]),

    ("M1121", "src/domain/people/scope.ts",
     "tests/unit/m8-scope.test.ts",
     "every scope owns everything",
     [("  if (ownerId === undefined || ownerId === '') return scope.includesUnowned\n"
       "  return ownerId === scope.personId",
       "  if (ownerId === undefined || ownerId === '') return scope.includesUnowned\n"
       "  return true")]),

    ("M1122", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/arena-suggestions.test.ts",
     "a prepared suggestion is approved by somebody who did not get it",
     [("    if (!scopeOwns(scope ?? unownedScope(), pending.ownerId)) return undefined",
       "    if (false && !scopeOwns(scope ?? unownedScope(), pending.ownerId)) return undefined")]),

    # --- M8-T3: the shop is per session ---------------------------------------
    ("M1123", "demo/server.mjs",
     "tests/unit/demo-store.test.ts",
     "the store trusts a world name a client could have chosen",
     [("  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i",
       "  /^.{1,64}$/")]),

    ("M1124", "demo/server.mjs",
     "tests/unit/demo-store.test.ts",
     "a world the arena named is not adopted",
     [("    const named = freshWorld(asked)", "    const named = freshWorld(randomUUID())")]),

    ("M1125", "src/domain/shop/world.ts",
     "tests/unit/shop-worlds.test.ts",
     "a world name that is not a uuid is accepted",
     [("  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i",
       "  /^.{1,64}$/")]),

    ("M1126", "src/domain/runs/isolation.ts",
     "tests/unit/isolation.test.ts",
     "a context that never got the world's cookie is accepted",
     [("  if (!snapshot.cookies.some(isSeed)) {", "  if (false) {")]),

    ("M1127", "src/domain/runs/isolation.ts",
     "tests/unit/isolation.test.ts",
     "a context holding a cookie as well is accepted",
     [("  for (const cookie of snapshot.cookies) {\n    if (isSeed(cookie)) continue",
       "  for (const cookie of snapshot.cookies) {\n    if (true) continue")]),

    ("M1128", "src/runner/browser/run-context.ts",
     "tests/unit/run-context.test.ts",
     "the world's cookie is never put into the context",
     [("      await context.addCookies([{ name: seed.name, value: seed.value, url: seed.origin }])",
       "      // the cookie was never put into the context")]),

    ("M1129", "src/runner/browser/run-context.ts",
     "tests/unit/run-context.test.ts",
     "the context is not checked after the seed",
     [("      if (seedBreaches.length > 0) {", "      if (false) {")]),

    ("M1130", "src/runner/orchestrator/shop-worlds.ts",
     "tests/unit/shop-worlds.test.ts",
     "a name the shop would reject is remembered anyway",
     [("  if (!isWorldName(worldId)) return", "  if (false) return")]),

    ("M1131", "src/runner/orchestrator/shop-worlds.ts",
     "tests/unit/shop-worlds.test.ts",
     "a world that has expired is handed out anyway",
     [("  if (age > ttlMs) return undefined", "  if (false) return undefined")]),

    ("M1132", "src/runner/orchestrator/run-orchestrator.ts",
     "tests/unit/mission-plan-runs.test.ts",
     "the run is not remembered as standing in its world",
     [("    rememberWorld(request.runId, worldId, startedAt)", "    void worldId")]),

    ("M1133", "src/runner/orchestrator/run-orchestrator.ts",
     "tests/unit/mission-plan-runs.test.ts",
     "the world the arena gave the run is ignored",
     [("    const worldId = request.shop?.worldId ?? nameWorld()",
       "    const worldId = nameWorld()")]),

    ("M1134", "src/runner/orchestrator/arena-suggestions.ts",
     "tests/unit/arena-suggestions.test.ts",
     "the follow-up run is put in a shop of its own",
     [("        ...(parentWorld === undefined ? {} : { shop: { worldId: parentWorld } }),",
       "        ...(parentWorld === undefined\n"
       "          ? {}\n"
       "          : { shop: { worldId: 'not-the-world-the-run-followed' } }),")]),

    # --- M8-T4: the shop's window --------------------------------------------
    ("M1135", "src/domain/shop/store-paths.ts",
     "tests/unit/m8-shop-window.test.ts",
     "the back door is not told apart from any other path",
     [("    return { ok: false, status: 404, reason: BACK_DOOR_REASON }",
       "    return { ok: false, status: 404, reason: 'the shop does not publish that path' }")]),

    # **M1136 was re-aimed on 2026-11-21** ✅ ✅ — and the reason is written
    # down here, because a re-aim is only honest if the reader can see what
    # moved ✅ ✅.
    #
    # **What it used to break** ✅ ✅: the shop window's **third** lock ✅ ✅ —
    # *a path the shop publishes but does not answer* ✅ ✅ — which reads
    # `if (routes.length === 0)` ✅ ✅. **That subject cannot arise** ✅ ✅ ⚠️ ✅:
    # the paths the room publishes are **built** from the app kinds' own reach
    # tables ✅ ✅ (D-085 ✅ ✅, D-094 ✅ ✅), and every path those tables name
    # is in the store's own list of methods ✅ ✅ ✅ — so the lock is a **last
    # line** ✅ ✅ ✅, and **no test could walk it** ✅ ✅ ⚠️ ✅. The mutation
    # **stayed green** ✅ ✅ ⚠️ ✅ — and a mutation that stays green is a guard
    # no test could fail ✅ ✅ ⚠️ ✅, which is a **finding** ✅ ✅, not a pass ✅
    # ✅.
    #
    # **What it breaks now** ✅ ✅ — the same question, at the code that
    # **decides** it ✅ ✅: the window refuses a path the shop does not serve
    # ✅ ✅ in **two** places ✅ ✅ (the path is not published ✅ ✅, and it
    # belongs to another app's world ✅ ✅), and the third lock is the net
    # under them ✅ ✅. So the mutation takes **all three** away ✅ ✅ — one
    # guard, **three** edits ✅ ✅ (the house's own method ✅ ✅: the subject is
    # brought into being **and** the protection is taken away ✅ ✅) — and a
    # path the shop does not serve is then **answered** ✅ ✅ ⚠️ ✅ (*method not
    # allowed* ✅ ✅) instead of being **not found** ✅ ✅.
    ("M1136", "src/domain/shop/store-paths.ts",
     "tests/unit/m8-shop-window.test.ts",
     "a path the shop does not serve is answered instead of refused",
     [("  const published: PublishedPath | undefined = publishedPath(normalised)",
       "  const published: PublishedPath | undefined = publishedPath(normalised) ?? { app: DEFAULT_APP, kind: 'exact' }"),
      ("  if (!pathBelongsToApp(normalised, app)) {", "  if (false) {"),
      ("  if (routes.length === 0) {", "  if (false) {")]),

    ("M1137", "src/domain/shop/store-paths.ts",
     "tests/unit/m8-shop-window.test.ts",
     "a segment that walks out of the window is cleaned up instead of refused",
     [("    if (value.length === 0 || value === '.' || value === '..' || value.includes('/')) {",
       "    if (false) {")]),

    ("M1138", "src/domain/shop/shop-links.ts",
     "tests/unit/m8-shop-window.test.ts",
     "the shop's links are left pointing at the arena's own pages",
     [("    return `${attribute}=\"${prefix}${path === '/' ? '' : path}\"`",
       "    return `${attribute}=\"${path}\"`")]),

    ("M1139", "src/domain/shop/shop-links.ts",
     "tests/unit/m8-shop-window.test.ts",
     "the world's name is handed to the browser",
     [("  if (name === 'world') return null", "  if (false) return null")]),

    ("M1140", "src/domain/shop/shop-links.ts",
     "tests/unit/m8-shop-window.test.ts",
     "the shop's cookie is not kept inside the shop",
     [("  return [`${name}=${value}`, ...withoutPath, `Path=${prefix}`].join('; ')",
       "  return [`${name}=${value}`, ...withoutPath, 'Path=/'].join('; ')")]),

    ("M1141", "src/runner/shop/shop-proxy.ts",
     "tests/unit/m8-shop-window.test.ts",
     "the client's own headers are carried to the shop",
     [("  const headers = new Headers()", "  const headers = new Headers(request.headers)")]),

    ("M1142", "src/runner/shop/shop-proxy.ts",
     "tests/unit/m8-shop-window.test.ts",
     "the client chooses which shop it walks into",
     [("  headers.set('cookie', cookieHeader(request, viewer.worldId))",
       "  headers.set('cookie', request.headers.get('cookie') ?? '')")]),

    ("M1143", "src/runner/shop/shop-proxy.ts",
     "tests/unit/m8-shop-window.test.ts",
     "the arena's own session cookie is carried to the shop",
     [("    .filter((part) => !part.startsWith(`${SESSION_COOKIE}=`))",
       "    .filter((part) => true)")]),

    ("M1144", "src/runner/shop/shop-proxy.ts",
     "tests/unit/m8-shop-window.test.ts",
     "the shop's own door is not limited",
     [("  if (judged.method === 'POST' && CREDENTIAL_PATHS.includes(judged.path)) {",
       "  if (false) {")]),

    ("M1145", "src/runner/shop/shop-proxy.ts",
     "tests/unit/m8-shop-window.test.ts",
     "the shop's redirect is left pointing outside the window",
     [("  if (location !== null) out.set('location', rewriteShopLocation(location))",
       "  if (location !== null) out.set('location', location)")]),

    ("M1146", "src/runner/orchestrator/shop-worlds.ts",
     "tests/unit/m8-shop-window.test.ts",
     "a person's shop is filed under a run's name",
     [("  rememberWorldFor(`${PERSON_NAMESPACE}${personId}`, worldId, namedAt)",
       "  rememberWorldFor(`${RUN_NAMESPACE}${personId}`, worldId, namedAt)")]),

    ("M1147", "src/runner/orchestrator/shop-worlds.ts",
     "tests/unit/m8-shop-window.test.ts",
     "the window does not slide",
     [("  entry.namedAt = now", "  entry.namedAt = entry.namedAt")]),

    ("M1148", "src/app/shop/[[...path]]/route.ts",
     "tests/unit/m8-shop-window.test.ts",
     "a request that belongs to nobody is let in",
     [("    const person = resolvePerson(request, deps.db, deps.config())",
       "    const person = resolvePerson(request, deps.db, deps.config())\n"
       "      ?? { id: 'nobody', name: 'nobody', isLocal: false }")]),

    ("M1149", "src/app/shop/[[...path]]/route.ts",
     "tests/unit/m8-shop-window.test.ts",
     "every caller shares one door's budget",
     [("  return request.headers.get('host') ?? 'unknown'",
       "  return 'one-caller-for-the-whole-room'")]),

    # --- M8-T5: the pages are per person --------------------------------------
    ("M996", "src/app/api/runs/progress/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the screen forgets whose it is",
     [("    const person = scopeOf(caller).personId",
       "    const person = ''")]),

    ("M997", "src/app/api/runs/progress/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the progress route has no door",
     [("    const caller = identify(request)\n"
       "    if (caller === null) {\n"
       "      return json({ ok: false, reason: 'sign in first' }, 401)\n"
       "    }",
       "    const caller = identify(request) ?? { id: 'local', name: 'the operator', isLocal: true }")]),

    ("M998", "src/app/api/evidence/screenshot/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the picture route refuses only the operator",
     [("    if (!owned) {",
       "    if (!owned && scopeOf(caller).includesUnowned) {")]),

    ("M999", "src/app/api/evidence/screenshot/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the picture route has no door",
     [("    const caller = identify(request)\n"
       "    if (caller === null) {\n"
       "      return json({ ok: false, reason: 'sign in first' }, 401)\n"
       "    }",
       "    const caller = identify(request) ?? { id: 'local', name: 'the operator', isLocal: true }")]),

    ("M1000", "src/domain/people/scope.ts",
     "tests/unit/m8-scope.test.ts",
     "the empty id is a real owner id",
     [("  if (ownerId === undefined || ownerId === '') return scope.includesUnowned",
       "  if (ownerId === undefined) return scope.includesUnowned")]),

    ("M1001", "src/domain/people/scope.ts",
     "tests/unit/m8-scope.test.ts",
     "the empty id belongs to everybody",
     [("  if (ownerId === undefined || ownerId === '') return scope.includesUnowned",
       "  if (ownerId === undefined || ownerId === '') return true")]),

    ("M1002", "src/runner/orchestrator/run-ownership.ts",
     "tests/unit/m8-run-ownership.test.ts",
     "the live registry is not the authority",
     [("    // The run is happening now: the registry is the authority.\n"
       "    return scopeOwns(scope, live)",
       "    // The run is happening now: the registry is the authority.\n"
       "    return findRun(db(), runId, scope) !== undefined")]),

    ("M1003", "src/runner/orchestrator/run-ownership.ts",
     "tests/unit/m8-run-ownership.test.ts",
     "the rows are not the authority",
     [("  return findRun(db(), runId, scope) !== undefined",
       "  return true")]),

    ("M1004", "src/runner/orchestrator/run-progress.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the screen key drops the person",
     [("  return `${scope.kind}:${scope.personId}:${scope.id}`",
       "  return `${scope.kind}:${scope.id}`")]),

    ("M1005", "src/runner/orchestrator/arena-runs.ts",
     "tests/unit/arena-runs.test.ts",
     "the run is released before its row is written",
     [("      persisted = this.#persist?.(run, pending.plan, name, {\n"
       "        agentRole: 'explorer',",
       "      endRun(runId)\n"
       "      persisted = this.#persist?.(run, pending.plan, name, {\n"
       "        agentRole: 'explorer',")]),

    ("M1006", "src/runner/orchestrator/lead-market.ts",
     "tests/unit/lead-market-server.test.ts",
     "the hunt's screen drops the person",
     [("    const shopScope = campaignScope(personScope.personId, campaign.id)\n"
       "    const runId = this.#runId()\n"
       "    const shown = describePlanForApproval(pending.plan, {",
       "    const shopScope = campaignScope('', campaign.id)\n"
       "    const runId = this.#runId()\n"
       "    const shown = describePlanForApproval(pending.plan, {"),
      ("    const shopScope = campaignScope(personScope.personId, campaign.id)\n"
       "    const runId = this.#runId()\n"
       "    const shown = describePlanForApproval(plan, {",
       "    const shopScope = campaignScope('', campaign.id)\n"
       "    const runId = this.#runId()\n"
       "    const shown = describePlanForApproval(plan, {")]),

    # --- M8: the detective's board is per person (the PM's answer) -----------
    ("M1007", "src/domain/campaign/board-store.ts",
     "tests/unit/m8-board-store.test.ts",
     "the board's key drops the person",
     [("  return `bot-boss-arena:board:${encodeURIComponent(personId)}:${encodeURIComponent(campaignId)}`",
       "  return `bot-boss-arena:board:${encodeURIComponent(campaignId)}`")]),

    ("M1008", "src/domain/campaign/board-store.ts",
     "tests/unit/m8-board-store.test.ts",
     "the key's parts are not encoded, so two pairs can share a board",
     [("  return `bot-boss-arena:board:${encodeURIComponent(personId)}:${encodeURIComponent(campaignId)}`",
       "  return `bot-boss-arena:board:${personId}:${campaignId}`")]),

    ("M1009", "src/domain/campaign/board-store.ts",
     "tests/unit/m8-board-store.test.ts",
     "the board that was kept before is read before the person's own",
     [("  const current = readRaw(storage, boardStorageKey(personId, campaignId))\n"
       "  if (current !== null) return parseBoard(current)\n"
       "\n"
       "  const legacy = readRaw(storage, legacyBoardStorageKey(campaignId))\n"
       "  if (legacy !== null) return parseBoard(legacy)",
       "  const legacy = readRaw(storage, legacyBoardStorageKey(campaignId))\n"
       "  if (legacy !== null) return parseBoard(legacy)\n"
       "\n"
       "  const current = readRaw(storage, boardStorageKey(personId, campaignId))\n"
       "  if (current !== null) return parseBoard(current)")]),

    ("M1010", "src/domain/campaign/board-store.ts",
     "tests/unit/m8-board-store.test.ts",
     "the board is written to a key two people share",
     [("    storage.setItem(boardStorageKey(personId, campaignId), JSON.stringify(board))",
       "    storage.setItem(legacyBoardStorageKey(campaignId), JSON.stringify(board))")]),

    ("M1011", "src/domain/campaign/board-store.ts",
     "tests/unit/m8-board-store.test.ts",
     "nobody is given a board of their own",
     [("  if (storage === null || personId === '') return EMPTY_BOARD",
       "  if (storage === null) return EMPTY_BOARD"),
      ("  if (storage === null) return { kept: false, reason: 'no_storage' }\n"
       "  if (personId === '') return { kept: false, reason: 'no_person' }\n"
       "\n"
       "  try {",
       "  if (storage === null) return\n"
       "\n"
       "  try {")]),

    # --- M8: the report does not contradict itself --------------------------
    #
    # **This defect was found by hand**, in the room's rehearsal
    # (`tools/room-rehearsal.mjs`): a hunt that had run no wave was
    # photographed saying *both* "The hunt never ran a wave" *and* "Every wave
    # found something". The first is true and the second is not.
    ("M1012", "src/domain/campaign/campaign-report.ts",
     "tests/unit/campaign-view.test.ts",
     "the report claims every wave found something when no wave ran",
     [("  const emptyWavesSentence =\n"
       "    state.waves.length === 0\n"
       "      ? 'No wave ran, so there was nothing to find.'\n"
       "      : emptyWaves.length === 0\n"
       "        ? 'Every wave found something.'\n"
       "        : 'Some waves found nothing.'",
       "  const emptyWavesSentence = 'Every wave found something.'")]),

    ("M1013", "src/domain/campaign/campaign-report.ts",
     "tests/unit/campaign-view.test.ts",
     "the report claims no wave ran when waves ran and found something",
     [("  const emptyWavesSentence =\n"
       "    state.waves.length === 0\n"
       "      ? 'No wave ran, so there was nothing to find.'\n"
       "      : emptyWaves.length === 0\n"
       "        ? 'Every wave found something.'\n"
       "        : 'Some waves found nothing.'",
       "  const emptyWavesSentence =\n"
       "    state.waves.length === 0\n"
       "      ? 'No wave ran, so there was nothing to find.'\n"
       "      : emptyWaves.length === 0\n"
       "        ? 'No wave ran, so there was nothing to find.'\n"
       "        : 'Some waves found nothing.'")]),

    # --- the third fact: a hunt whose waves were mixed ---------------------
    #
    # **The third sentence** ✅ ✅ — D-089's two sentences ✅ ✅ covered the
    # hunt that ran **no** wave ✅ and the hunt whose **every** wave found
    # something ✅ ✅, but not the hunt that ran a wave ✅ and another that
    # found **nothing** ✅ ✅. There the sentence that said *"every wave found
    # something"* ✅ ✅ **contradicted the list right above it** ✅ ✅ ✅ — and
    # the export ✅ ✅ carried that contradiction **out of the room** ✅ ✅ ✅.
    ("M1017", "src/domain/campaign/campaign-report.ts",
     "tests/unit/campaign-view.test.ts",
     "the report claims every wave found something when one of them found nothing",
     [("  const emptyWavesSentence =\n"
       "    state.waves.length === 0\n"
       "      ? 'No wave ran, so there was nothing to find.'\n"
       "      : emptyWaves.length === 0\n"
       "        ? 'Every wave found something.'\n"
       "        : 'Some waves found nothing.'",
       "  const emptyWavesSentence =\n"
       "    state.waves.length === 0\n"
       "      ? 'No wave ran, so there was nothing to find.'\n"
       "      : 'Every wave found something.'")]),

    # --- M8: the 404 says one true thing for every subject ----------------
    #
    # **This defect was found by hand**, in the room's rehearsal
    # (`tools/room-rehearsal.mjs`): a person asked for another person's hunt
    # and was told *"No mission is registered under that id"* — true for a
    # mission, false for a path, a hunt and a run.
    ("M1014", "src/domain/arena/not-found.ts",
     "tests/unit/m8-not-found.test.ts",
     "the 404 claims no mission is registered under that id",
     [("    'There is nothing to show for that id here. The missions are a fixed set, and the rest of the arena is made as you play — ' +",
       "    'No mission is registered under that id. The missions are a fixed set, and the rest of the arena is made as you play — ' +")]),

    ("M1015", "src/domain/arena/not-found.ts",
     "tests/unit/m8-not-found.test.ts",
     "the rulebook forgets the phrase that named the kind the id might not be",
     [("  {\n"
       "    phrase: 'a mission that no longer ships',\n"
       "    why:\n"
       "      'It names the kind the id might not be, and it claims a change to the catalogue that the reader cannot see.',\n"
       "    misleadingFor: ['path', 'hunt', 'run'],\n"
       "  },\n",
       "")]),

    ("M1016", "src/app/not-found.tsx",
     "tests/unit/m8-not-found.test.ts",
     "the page writes its own words instead of the module's",
     [("          en={NOT_FOUND_COPY.english}",
       "          en=\"There is nothing to show for that id here.\"")]),

    # --- M8: an id must mean one thing ---------------------------------------
    #
    # **These three break the proof's own subject** — the ids in the proof
    # scripts — and the file they write is **this script**, in the throwaway
    # worktree and nowhere else. The run is the guard's own: it reads the
    # scripts in the worktree, and the worktree's copy of this one is the
    # broken one.
    #
    # **The two ids they reach for are in `m4`'s**, which is **tracked**: a
    # proof that depends on an untracked file is a proof that stops proving
    # the day somebody else renames it.
    #
    # **The anchors are one occurrence each** in the file as it stands. The
    # anchor is the mutation's own text, and this file *is* the file it
    # breaks — so the anchor holds **real newlines** while the literal it is
    # written as holds the two characters `\n`, and the two cannot match each
    # other. An anchor of one line would match twice: once in the tuple and
    # once in the literal that names it.
    ("M1150", "tools/proofs/m8-mutation-proof.py",
     "tests/unit/proof-ids.test.ts",
     "a fourth proof reaches into the band the three old ones share",
     [('("M1104", "src/db/repositories/runs.ts",\n'
       '     "tests/unit/m8-scope.test.ts",\n'
       '     "a run is read by anybody who names its id",',
       '("M01", "src/db/repositories/runs.ts",\n'
       '     "tests/unit/m8-scope.test.ts",\n'
       '     "a run is read by anybody who names its id",')]),

    ("M1151", "tools/proofs/m8-mutation-proof.py",
     "tests/unit/proof-ids.test.ts",
     "two proofs share an id outside the shared band",
     [('("M1105", "src/db/repositories/runs.ts",\n'
       '     "tests/unit/m8-scope.test.ts",\n'
       '     "the count on the panel includes another person\'s runs",',
       '("M100", "src/db/repositories/runs.ts",\n'
       '     "tests/unit/m8-scope.test.ts",\n'
       '     "the count on the panel includes another person\'s runs",')]),

    ("M1152", "tools/proofs/m8-mutation-proof.py",
     "tests/unit/proof-ids.test.ts",
     "one proof names the same id twice",
     [('("M1106", "src/db/repositories/runs.ts",\n'
       '     "tests/unit/m8-scope.test.ts",\n'
       '     "the list of runs includes another person\'s runs",',
       '("M1107", "src/db/repositories/runs.ts",\n'
       '     "tests/unit/m8-scope.test.ts",\n'
       '     "the list of runs includes another person\'s runs",')]),

    # --- the citation guard: a citation must reach a guard -------------------
    #
    # These two break the guard's own source, because the guard watches the
    # citations and a citation that reaches no guard is what it watches for.
    # One breaks the **extraction** (the pattern stops seeing a short id) and
    # one breaks the **judgement** (the id is reported only when it is known),
    # so neither half of the guard is left unproved.

    ("M1153", "tests/unit/proof-ids.test.ts",
     "tests/unit/proof-ids.test.ts",
     "a citation that reaches no guard is not noticed",
     [("const CITATION = /\\b([ME]\\d{2,4})\\b/g",
       "const CITATION = /\\b([ME]\\d{4,})\\b/g")]),

    ("M1154", "tests/unit/proof-ids.test.ts",
     "tests/unit/proof-ids.test.ts",
     "a citation that reaches no guard is reported only when it reaches one",
     [("    if (!known.has(id)) rows.push({ id, files: [...files].sort() })",
       "    if (known.has(id)) rows.push({ id, files: [...files].sort() })")]),

    # --- the decision numbers: the decision-level twin of the id guard ------
    #
    # The room's world decision and the roguelike's level decision were both
    # written as D-077, in two sessions writing in the same tree. The
    # collision was settled by renumbering the world to D-079, and **the
    # renumbering did not carry its citations**: forty-five places kept
    # naming D-077, which was by then a decision about something else.
    #
    # The guard `tests/unit/decision-citations.test.ts` holds the four rules
    # that would have caught it, and **each rule is broken on purpose here** —
    # a guard that cannot fail is not a check (rule 9), and a rule that has
    # never been broken is a rule nobody knows is broken.

    ("M1155", "tests/unit/decision-citations.test.ts",
     "tests/unit/decision-citations.test.ts",
     "two decisions that share a number are not noticed",
     [("    if (seen.has(number)) twice.push(number)",
       "    if (seen.has(number) && false) twice.push(number)")]),

    ("M1156", "tests/unit/decision-citations.test.ts",
     "tests/unit/decision-citations.test.ts",
     "a citation that reaches no decision is not noticed",
     [("    if (!known.has(id)) rows.push({ id, files: [...files_].sort() })",
       "    if (known.has(id)) rows.push({ id, files: [...files_].sort() })")]),

    ("M1157", "tests/unit/decision-citations.test.ts",
     "tests/unit/decision-citations.test.ts",
     "a decision that does not say which milestone it belongs to is not noticed",
     [("    if (!MILESTONE.test(section)) rows.push(number)",
       "    if (MILESTONE.test(section)) rows.push(number)")]),

    ("M1158", "tests/unit/decision-citations.test.ts",
     "tests/unit/decision-citations.test.ts",
     "a file no text tool can read is not noticed",
     [("  return !bytes.includes(0)",
       "  return true")]),

    ("M1159", "tests/unit/decision-citations.test.ts",
     "tests/unit/decision-citations.test.ts",
     "two headings that share a number are not noticed",
     [("  return duplicatedNumbers([...text.matchAll(HEADING)].map((match) => match[1] ?? ''))",
       "  return duplicatedNumbers([...new Set([...text.matchAll(HEADING)].map((match) => match[1] ?? ''))])")]),

    # --- the hunt's report: what the waves earned (M9-T30) ------------------
    #
    # **The rows decide** ✅ ✅ ✅ — the PM's answer ✅ ✅ ✅ ✅ — and the rows
    # are **a person's own** ✅ ✅ ✅ (M8-T2 ✅ ✅ ✅). So the read that answers
    # *"what did this hunt's waves earn?"* ✅ ✅ asks for **the runs' ids** ✅ ✅
    # ✅ and **the owner** ✅ ✅ ✅ in **one** statement ✅ ✅ ✅ — and a
    # stranger's row cannot answer ✅ ✅ ✅ ✅.
    ("M1018", "src/db/repositories/items.ts",
     "tests/unit/m8-scope.test.ts",
     "the earned items are read without asking whose rows they are",
     [("      WHERE unlocked_by_run_id IN (${placeholders}) AND ${where.sql}",
       "      WHERE unlocked_by_run_id IN (${placeholders})")]),

    ("M1019", "src/db/read-campaign.ts",
     "tests/unit/m8-scope.test.ts",
     "the hunt's report does not read what its waves earned",
     [("""    items: items.flatMap((item) =>
      item.unlockedByRunId === undefined ? [] : [{ runId: item.unlockedByRunId, itemId: item.itemId }],
    ),""",
       """    items: [],""")]),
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
    root = tempfile.mkdtemp(prefix="bot-boss-m8-mutation-proof-")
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


# The directories that are **not** code, and that the proof has no business
# carrying: they are large, they are not imported by anything, and copying
# them would only make the proof slow. `node_modules` and `.next` are
# gitignored and never listed in the first place.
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
    """Break one guard, in the worktree."""
    _, path, _, _, edits = mutation
    source = PRISTINE[path].decode("utf-8")
    broken = edit_source(source, edits)
    with open(target_of(path), "w", encoding="utf-8") as handle:
        handle.write(broken)


def restore(path):
    """Put a file back exactly as it was."""
    with open(target_of(path), "wb") as handle:
        handle.write(PRISTINE[path])


def run(test_file):
    """Run one test file inside the worktree.

    The arena's own vitest, with the arena's own config — the same command
    `npm run test:unit` runs, pointed at one file.
    """
    command = [
        "node",
        os.path.join(WORKTREE, "node_modules", "vitest", "vitest.mjs"),
        "run",
        "--config",
        os.path.join(WORKTREE, "vitest.config.mts"),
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
    applied to the checkout the proof would run against — because a mutation
    that names a line of code that has moved reports a number that reads like
    a result while proving nothing.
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
    of a fresh run. So the verdict of a run can be re-read without running it
    again, and the rule lives in one place.
    """
    with open(path, encoding="utf-8") as handle:
        results = json.load(handle)
    return report(results)


def normalise(paths):
    """The files this proof may write, as paths **inside the checkout**.

    A person may name a file by its absolute path or by its path inside the
    repository — and the proof compares the names it was given with the names
    its mutations carry, so the two have to be in the same shape.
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

    # **The proof must be live before it runs.**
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
    # **The whole tree is carried.** The proof runs a test file inside the
    # worktree, and a test file imports what it imports — the route under
    # `src/app/api/session/` is imported by a test, and no mutation names it.
    # So the worktree gets the checkout as it is, and the list of files the
    # proof may **write** stays what it is: the command line. The proof never
    # *writes* a test file; it only reads the result of running one.
    carried, copied = carry_the_working_tree()
    print(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted diff" if carried else " (the change is committed)"),
        flush=True,
    )
    if copied:
        print(f"untracked files carried over: {len(copied)}", flush=True)

    for path in allowed:
        # **A directory is carried, not written.** The list may name a folder
        # of fixtures — the files inside it are copied into the worktree, and
        # the proof never writes to any of them.
        if os.path.isdir(target_of(path)):
            continue
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=M871 python3 tools/proofs/m8-mutation-proof.py <files>
    only = [part for part in os.environ.get("ONLY", "").split(",") if part.strip()]

    out = os.environ.get("PROOF_OUT")
    if out:
        clear_results(out)

    for mutation in MUTATIONS:
        mid, path, test_file, what, _ = mutation
        if only and mid not in only:
            continue

        apply(mutation)
        code, output = run(test_file)
        restore(path)

        # **One rule, asked of every run.** The state a run earned is decided
        # in `proof_rules`: a file that could not be **collected** is a broken
        # proof, not a guard that went red, and a non-zero exit on its own
        # proves nothing.
        state = classify_run(code, output)
        names = failed_names(output)

        results.append(
            {
                "id": mid,
                "file": path,
                "test": test_file,
                "what": what,
                "state": state,
                "output": output[-4000:],
            }
        )

        print(f"{mid} {state} {what}", flush=True)
        for name in names[:3]:
            print(f"      - {name}", flush=True)

        if out:
            write_results(out, results)

    return report(results)


if __name__ == "__main__":
    main()
