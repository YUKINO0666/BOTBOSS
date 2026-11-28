#!/usr/bin/env python3
"""The rule-9 mutation proof for M4 — the campaign, the hunt and the review.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m4-mutation-proof.py \\
        src/app/api/campaigns/route.ts \\
        src/app/api/evidence/screenshot/route.ts \\
        src/app/api/runs/progress/route.ts \\
        src/db/read-campaign.ts \\
        src/db/read-report.ts \\
        src/db/repositories/campaigns.ts \\
        src/db/repositories/reports.ts \\
        src/db/repositories/runs.ts \\
        src/domain/arena/commands.ts \\
        src/domain/arena/evidence-view.ts \\
        src/domain/arena/squad-state.ts \\
        src/domain/campaign/accept-finding.ts \\
        src/domain/campaign/campaign-report.ts \\
        src/domain/campaign/campaign-view.ts \\
        src/domain/campaign/campaign.ts \\
        src/domain/campaign/proof.ts \\
        src/domain/campaign/reverify.ts \\
        src/domain/campaign/shop-state.ts \\
        src/domain/plans/check-replans.ts \\
        src/domain/reports/build-report.ts \\
        src/runner/http/same-origin.ts \\
        src/runner/orchestrator/campaign-service.ts \\
        src/runner/orchestrator/lead-market.ts \\
        src/runner/orchestrator/pending-plans.ts \\
        src/runner/orchestrator/run-progress.ts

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

`ONLY=M18` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

## What this proof does not claim

Three guards in M4 are **redundant**, and this proof says so rather than
pretending otherwise. A guard that stands behind another guard cannot be
made to fail on its own, so it is not listed here:

- `isStepIndex`'s `typeof value === 'number'` half — `Number.isInteger('five')`
  is already `false`, so dropping the `typeof` half changes nothing. The
  `Number.isInteger` half and the `value >= 0` half are both listed.
- `isSameOrigin`'s `if (origin === null || host === null) return false` — both
  callers pass `?? ''`, and `new URL(null)` throws into the catch below it, so
  the line changes nothing observable.
- `readReview`'s `verificationStatusFor(classifyStoredCheck(strongest)) !==
  'needs_review'` — redundant with the `ownStatus === 'needs_review'` guard in
  the report builder, and it stands **in front** of it: the reading layer
  refuses to hand the builder a decision at all, so a test that goes through
  the database cannot tell the two apart — the same shape of hole D-047
  found in the planner's mapping, where the project schema refused what the
  mapping also refused. The builder's guard is the one that decides what a
  report **says**, so it is proved on its own: the decision is handed to
  `buildRunReport` directly (`tests/unit/report-builder.test.ts`).

Some mutations make the code **throw** rather than return a wrong answer (a
missing check, a missing plan, a `by` that is not a string). A throw is still
RED: the test fails, and that is the point — the guard was load-bearing. A
mutation whose file does not **transform** is a different thing: the test
could not have measured anything, so it is reported as `SYNTAX` and not as a
proof.

The milestone it covers (docs/IMPLEMENTATION_PLAN.md §5):

- **M4-T1** — the campaign's shape: the pool, the five shields, the waves.
- **M4-T2** — the player's commands, and the reason each one is dark.
- **M4-T3** — the run in flight, and the panel that shows it.
- **M4-T4** — the review: what a person may conclude, and who may say it.
- **M4-T5** — the server keeps the plan; the browser names it by id.
- **M4-T6** — the market: a probe's price, risk and reasons are its own.
- **M4-T7** — the re-plan and the re-verification, from a clean shop.
- **M4-T8** — the rows, and the campaign report that is a function of them.
- **M4-T9** — the hunt's state, computed from the rows.
- **M4-T10** — the hunt's screens and the routes that read them.
- **M4-T11** — the hunt's own report, and what it did not reach.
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
    # --- M4-T1 / M4-T9: the campaign and the hunt's state ------------------------
    ("M01", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "a run of another campaign is counted as one of this hunt's waves",
     [("  const runs = input.runs.filter((run) => run.campaignId === campaign.id)",
       "  const runs = input.runs")]),

    ("M02", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "the checks of a run that is not in the campaign are counted",
     [("  const checks = input.checks.filter((check) => runIds.has(check.runId))",
       "  const checks = input.checks")]),

    ("M03", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "the reports of a run that is not in the campaign are counted",
     [("  const reports = input.reports.filter((report) => runIds.has(report.runId))",
       "  const reports = input.reports")]),

    ("M04", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "a check that passed breaks a shield",
     [("    if (check.verdict !== 'fail') continue",
       "    if (check.verdict !== 'fail' && check.verdict === 'fail') continue")]),

    ("M05", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "a check that established nothing breaks a shield",
     [("    if (!isReportableFailure(classification)) continue",
       "    if (!isReportableFailure(classification) && isReportableFailure(classification)) continue")]),

    ("M06", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "the waves are read newest first, and the chain is upside down",
     [("    .sort((a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id))",
       "    .sort((a, b) => b.startedAt - a.startedAt || a.id.localeCompare(b.id))")]),

    ("M07", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "every wave is the first of its chain",
     [("""      const depth =
        parent === undefined || !depthByRun.has(parent) ? 1 : (depthByRun.get(parent) ?? 0) + 1""",
       "      const depth = 1")]),

    ("M08", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "the hunt's own pool shows a negative number of actions left",
     [("""    budget: {
      total,
      spent,
      reserved,
      remaining: Math.max(0, total - spent - reserved),
    },""",
       """    budget: {
      total,
      spent,
      reserved,
      remaining: total - spent - reserved,
    },""")]),

    ("M09", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "the hunt is won when a single shield falls",
     [("    complete: broken === shields.length,", "    complete: broken > 0,")]),

    ("M10", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "every shield is broken from the start",
     [("    status: shieldStatus(own, kindsByRun, provedRuns, rejectedRuns),", "    status: 'broken',")]),

    ("M11", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "every shield says it has been entered",
     [("    started: own.length > 0,", "    started: true,")]),

    ("M12", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "the hunt gives up a clue for a raid it never entered",
     [("    if (!shield.started) continue",
       "    if (!shield.started && shield.started) continue")]),

    ("M13", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "the hunt gives up a clue for a raid that found something",
     [("    if (shield.findings > 0) continue",
       "    if (shield.findings > 0 && shield.findings === 0) continue")]),

    ("M14", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "the pool's own number goes below zero",
     [("""export function poolState(total: number, spent: number, reserved: number): PoolState {
  return {
    total,
    spent,
    reserved,
    remaining: Math.max(0, total - spent - reserved),
  }
}""",
       """export function poolState(total: number, spent: number, reserved: number): PoolState {
  return {
    total,
    spent,
    reserved,
    remaining: total - spent - reserved,
  }
}""")]),

    ("M15", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "a probe that costs one action more than the pool has is bought anyway",
     [("  if (cost <= pool.remaining) return { ok: true }",
       "  if (cost <= pool.remaining + 1) return { ok: true }")]),

    ("M16", "src/domain/campaign/campaign.ts",
     "tests/unit/campaign-state.test.ts",
     "the hunt moves to the raid it has already broken",
     [("  const firstUnbroken = shields.find((shield) => shield.status !== 'broken')",
       "  const firstUnbroken = shields.find((shield) => shield.status === 'broken')")]),

    # --- M4-T2: the player's commands -----------------------------------------
    ("M17", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "the hunt asks the planner for a plan it does not have",
     [("    workflow: (mode === 'campaign' ? 'buy-probe' : 'prepare-plan') as CommandWorkflow,",
       "    workflow: 'prepare-plan' as CommandWorkflow,")]),

    ("M18", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "the hunt offers the Explorer, which lives on the mission door",
     [("  if (mode === 'campaign') {", "  if (mode === 'campaign' && mode !== 'campaign') {")]),

    ("M19", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "the Explorer is offered before a run has finished",
     [("  if (!facts.canAskSuggestions) {", "  if (!facts.canAskSuggestions && facts.canAskSuggestions) {")]),

    ("M20", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "the mission door says \"no check has failed\" about a card it cannot prove",
     [("    if (mode === 'campaign' && facts.cardsUnprovable === true) {",
       "    if (facts.cardsUnprovable === true) {")]),

    ("M21", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "a plan may be skipped when there is no plan on the table",
     [("  if (!facts.prepared) {", "  if (!facts.prepared && facts.prepared) {")]),

    ("M22", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "the raid may end before anything has run",
     [("  if (!facts.reportReady) {", "  if (!facts.reportReady && facts.reportReady) {")]),

    ("M23", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "the hunt offers a probe when the market has nothing on sale",
     [("  if (!facts.canInvestigate) {", "  if (!facts.canInvestigate && facts.canInvestigate) {")]),

    ("M24", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "the hunt offers a probe when every shield is broken",
     [("    if (facts.huntComplete) {", "    if (facts.huntComplete && !facts.huntComplete) {")]),

    ("M25", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "the hunt offers a probe when the pool is empty",
     [("    if (facts.actionsLeft <= 0) {", "    if (facts.actionsLeft <= 0 && facts.actionsLeft > 0) {")]),

    ("M26", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "a second probe may be bought while a run is happening",
     [("""    workflow: (mode === 'campaign' ? 'buy-probe' : 'prepare-plan') as CommandWorkflow,
  }

  if (facts.running) {""",
       """    workflow: (mode === 'campaign' ? 'buy-probe' : 'prepare-plan') as CommandWorkflow,
  }

  if (facts.running && !facts.running) {""")]),

    ("M27", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "the Explorer is offered while a run is happening on the mission door",
     [("""    workflow: 'ask-suggestions' as CommandWorkflow,
  }

  if (facts.running) {""",
       """    workflow: 'ask-suggestions' as CommandWorkflow,
  }

  if (facts.running && !facts.running) {""")]),

    ("M28", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "a suspicion may be proved while a run is happening",
     [("""    workflow: 'verify-suspected' as CommandWorkflow,
  }

  if (facts.running) {""",
       """    workflow: 'verify-suspected' as CommandWorkflow,
  }

  if (facts.running && !facts.running) {""")]),

    ("M29", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "the raid may end while a run is happening",
     [("""    workflow: 'open-report' as CommandWorkflow,
  }

  if (facts.running) {""",
       """    workflow: 'open-report' as CommandWorkflow,
  }

  if (facts.running && !facts.running) {""")]),

    ("M30", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "the previous action is offered before any run has finished",
     [("  if (!facts.hasRun) {", "  if (!facts.hasRun && facts.hasRun) {")]),

    ("M31", "src/domain/arena/commands.ts",
     "tests/unit/commands.test.ts",
     "a suspicion may be proved when no check has failed",
     [("  if (!facts.hasCard) {", "  if (!facts.hasCard && facts.hasCard) {")]),

    # --- M4-T3: the panel, the squad and the run in flight ----------------------
    ("M32", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the Chaos Tester claims it offered something when it did not",
     [("      if ((input.suggestions?.chaos ?? 0) > 0) return 'done'",
       "      if ((input.suggestions?.chaos ?? 0) > 0 && (input.suggestions?.chaos ?? 0) === 0) return 'done'")]),

    ("M33", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the Explorer does not say it is working while the run is going",
     [("    case 'explorer': {\n      const agent = agentOf(input, 'explorer')\n      if (agent !== undefined) return agentStatus(agent)\n      if (input.phase === 'failed') return 'refused'\n      if (input.phase === 'running') return 'working'\n      if (input.phase === 'done') return 'done'",
       "    case 'explorer': {\n      const agent = agentOf(input, 'explorer')\n      if (agent !== undefined) return agentStatus(agent)\n      if (input.phase === 'failed') return 'refused'\n      if (input.phase === 'running' && input.phase !== 'running') return 'working'\n      if (input.phase === 'done') return 'done'")]),

    ("M34", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the verifier does not say it is working while the run is going",
     [("""    case 'verifier':
      if (input.phase === 'failed') return 'refused'
      if (input.phase === 'running') return 'working'""",
       """    case 'verifier':
      if (input.phase === 'failed') return 'refused'
      if (input.phase === 'running' && input.phase !== 'running') return 'working'""")]),

    ("M35", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the planner does not say a plan was refused",
     [("""    case 'planner':
      if (input.phase === 'failed') return 'refused'""",
       """    case 'planner':
      if (input.phase === 'failed' && input.phase !== 'failed') return 'refused'""")]),

    ("M36", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the planner's card says nothing while a plan waits for the player",
     [("      if (input.phase === 'prepared' || input.phase === 'running' || input.phase === 'done') {",
       "      if (input.phase === 'running' || input.phase === 'done') {")]),

    ("M37", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the planner says \"1 steps\"",
     [("            en: `Proposed the plan of ${steps} step${steps === 1 ? '' : 's'} that ran`,",
       "            en: `Proposed the plan of ${steps} steps that ran`,")]),

    ("M38", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the Explorer says \"1 actions\"",
     [("            en: `Performed ${actions} action${actions === 1 ? '' : 's'} in the browser`,",
       "            en: `Performed ${actions} actions in the browser`,")]),

    ("M39", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the verifier says \"1 checks\" when none of them failed",
     [("              en: `Judged ${checks} check${checks === 1 ? '' : 's'} — none of them failed`,",
       "              en: `Judged ${checks} checks — none of them failed`,")]),

    ("M40", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the sentence that names a failure says \"1 checks\"",
     [("""            en: `Judged ${checks} check${checks === 1 ? '' : 's'} — ${failed} failed${
              input.classification === undefined ? '' : `, and the run is a ${input.classification}`
            }`,""",
       """            en: `Judged ${checks} checks — ${failed} failed${
              input.classification === undefined ? '' : `, and the run is a ${input.classification}`
            }`,""")]),

    ("M41", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "a plan with no checks is judged anyway",
     [("          if (checks === 0) {", "          if (checks === 0 && checks !== 0) {")]),

    ("M42", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the Chaos Tester says \"1 explorations\"",
     [("""        en: `Offered ${explorer} exploration${explorer === 1 ? '' : 's'} and ${chaos} edge case${
          chaos === 1 ? '' : 's'
        }`,""",
       """        en: `Offered ${explorer} explorations and ${chaos} edge case${
          chaos === 1 ? '' : 's'
        }`,""")]),

    ("M43", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the Chaos Tester talks when nothing was offered",
     [("      if (chaos === 0 && explorer === 0) {", "      if (chaos === 0 && explorer === 0 && chaos !== 0) {")]),

    ("M44", "src/domain/arena/squad-state.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the idle planner card claims a plan is on the table",
     [("            en: 'Idle — waiting for a confirmed plan',", "            en: 'Idle',")]),

    ("M45", "src/domain/arena/evidence-view.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the actions are numbered from zero",
     [("""      : (input.run?.steps ?? []).map((step, index): EvidenceAction => ({
          index: index + 1,""",
       """      : (input.run?.steps ?? []).map((step, index): EvidenceAction => ({
          index: index,""")]),

    ("M46", "src/domain/arena/evidence-view.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the panel lists the actions that worked",
     [("    .filter((action) => action.status === 'failed')",
       "    .filter((action) => action.status !== 'failed')")]),

    ("M47", "src/domain/arena/evidence-view.ts",
     "tests/unit/arena-panel-state.test.ts",
     "what the plan expected is numbered from zero",
     [("""  const expected = (input.plan?.checks ?? []).map((check) => ({
    index: check.index + 1,""",
       """  const expected = (input.plan?.checks ?? []).map((check) => ({
    index: check.index,""")]),

    ("M48", "src/domain/arena/evidence-view.ts",
     "tests/unit/arena-panel-state.test.ts",
     "what came of it is numbered from zero",
     [("""  const actual = (input.run?.checks ?? []).map((check) => ({
    index: check.index + 1,""",
       """  const actual = (input.run?.checks ?? []).map((check) => ({
    index: check.index,""")]),

    ("M49", "src/domain/arena/evidence-view.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the panel does not show the browser's next step while the run is going",
     [("  if (input.phase === 'running') {", "  if (input.phase === 'running' && input.phase !== 'running') {")]),

    ("M50", "src/domain/arena/evidence-view.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the panel shows the step that has already happened as the next one",
     [("    const next = input.plan?.steps[history.length]",
       "    const next = input.plan?.steps[history.length - 1]")]),

    ("M51", "src/domain/arena/evidence-view.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the panel shows the needle it was told to look for",
     [("    return `a needle of ${String(needle.length ?? 0)} characters`",
       "    return JSON.stringify(holder.contains)")]),

    ("M52", "src/domain/arena/evidence-view.ts",
     "tests/unit/arena-panel-state.test.ts",
     "the panel shows a value the plan typed",
     [("  if (typeof holder.label === 'string') return holder.label",
       """  if (typeof holder.label === 'string') return holder.label
  if (typeof holder.value === 'string') return holder.value""")]),

    ("M53", "src/domain/arena/evidence-view.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the run in flight is numbered from zero",
     [("  return entries.map((entry, index) => actionFromEntry(entry, index + 1))",
       "  return entries.map((entry, index) => actionFromEntry(entry, index))")]),

    ("M54", "src/runner/orchestrator/run-progress.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the panel keeps answering after the run is over",
     [("export function endRun(runId: string): void {\n  live.delete(runId)\n  for (const [scope, watchingRunId] of watching) {\n    if (watchingRunId === runId) watching.delete(scope)\n  }\n}",
       "export function endRun(runId: string): void {\n  for (const [scope, watchingRunId] of watching) {\n    if (watchingRunId === runId) watching.set(scope, runId)\n  }\n}")]),

    ("M55", "src/runner/orchestrator/run-progress.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the actions the browser took are not shown while it takes them",
     [("export function publishAction(runId: string, entry: ActionLogEntry): void {\n  const current = live.get(runId)\n  if (current === undefined) return\n  current.actions.push(entry)\n}",
       "export function publishAction(runId: string, entry: ActionLogEntry): void {\n  const current = live.get(runId)\n  if (current === undefined) return\n}")]),

    # --- M4-T4: the review ------------------------------------------------------
    ("M56", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a finding with nothing filed about it can be confirmed",
     [("""  const report = subject.report
  if (report === undefined) {
    return {
      ok: false,
      code: 'NO_REPORT',
      reason: 'nothing was filed about this finding, so there is nothing to confirm',
      reasonTh: 'ไม่มีรายงานถูกยื่นเกี่ยวกับข้อค้นพบนี้ จึงไม่มีอะไรให้ยืนยัน',
    }
  }""",
       """  const report = subject.report ?? ({ verificationStatus: 'needs_review' } as NonNullable<typeof subject.report>)
  if (report === undefined) {
    return {
      ok: false,
      code: 'NO_REPORT',
      reason: 'nothing was filed about this finding, so there is nothing to confirm',
      reasonTh: 'ไม่มีรายงานถูกยื่นเกี่ยวกับข้อค้นพบนี้ จึงไม่มีอะไรให้ยืนยัน',
    }
  }""")]),

    ("M57", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a finding a person already confirmed can be confirmed again",
     [("""  if (standing === 'verified') {
    return {
      ok: false,
      code: 'ALREADY_VERIFIED',
      reason: 'this finding is already confirmed — the run’s own evidence settled it',""",
       """  if (standing === 'never') {
    return {
      ok: false,
      code: 'ALREADY_VERIFIED',
      reason: 'this finding is already confirmed — the run’s own evidence settled it',""")]),

    ("M58", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a finding a person already rejected can be confirmed",
     [("""      reason: 'this finding is already confirmed — the run’s own evidence settled it',
      reasonTh: 'ข้อค้นพบนี้ถูกยืนยันแล้ว — หลักฐานของรันนั้นเองตัดสินไปแล้ว',
    }
  }
  if (standing === 'rejected') {""",
       """      reason: 'this finding is already confirmed — the run’s own evidence settled it',
      reasonTh: 'ข้อค้นพบนี้ถูกยืนยันแล้ว — หลักฐานของรันนั้นเองตัดสินไปแล้ว',
    }
  }
  if (standing === 'never') {""")]),

    ("M59", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a finding that is not waiting for a person can be confirmed",
     [("""  if (standing !== 'needs_review') {
    return {
      ok: false,
      code: 'NOT_A_SUSPICION',
      reason: 'this finding is not waiting for a person to look at it',
      reasonTh: 'ข้อค้นพบนี้ไม่ได้รอคนมาดูอยู่',
    }
  }

  if (subject.proof === undefined) {""",
       """  if (standing === 'never') {
    return {
      ok: false,
      code: 'NOT_A_SUSPICION',
      reason: 'this finding is not waiting for a person to look at it',
      reasonTh: 'ข้อค้นพบนี้ไม่ได้รอคนมาดูอยู่',
    }
  }

  if (subject.proof === undefined) {""")]),

    ("M60", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a suspicion that was never proved again can be confirmed",
     [("""  if (subject.proof === undefined) {
    return {
      ok: false,
      code: 'NO_PROOF',
      reason: 'this suspicion has not been proved again yet, so it cannot be marked confirmed',
      reasonTh: 'ข้อสงสัยนี้ยังไม่เคยถูกพิสูจน์ซ้ำ จึงยืนยันไม่ได้',
    }
  }""",
       """  if (subject.proof === undefined) {
    return { ok: true }
  }""")]),

    ("M61", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a second run that did not reproduce the finding is still a proof",
     [("  if (subject.proof.verdict !== 'fail') {", "  if (subject.proof.verdict === 'never') {")]),

    ("M62", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a finding with nothing filed about it can be rejected",
     [("""  const report = subject.report
  if (report === undefined) {
    return {
      ok: false,
      code: 'NO_REPORT',
      reason: 'nothing was filed about this finding, so there is nothing to reject',
      reasonTh: 'ไม่มีรายงานถูกยื่นเกี่ยวกับข้อค้นพบนี้ จึงไม่มีอะไรให้ปฏิเสธ',
    }
  }""",
       """  const report = subject.report ?? ({ verificationStatus: 'needs_review' } as NonNullable<typeof subject.report>)
  if (report === undefined) {
    return {
      ok: false,
      code: 'NO_REPORT',
      reason: 'nothing was filed about this finding, so there is nothing to reject',
      reasonTh: 'ไม่มีรายงานถูกยื่นเกี่ยวกับข้อค้นพบนี้ จึงไม่มีอะไรให้ปฏิเสธ',
    }
  }""")]),

    ("M63", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a finding a person already confirmed can be rejected",
     [("""  if (standing === 'verified') {
    return {
      ok: false,
      code: 'ALREADY_VERIFIED',
      reason: 'this finding is already confirmed, so it cannot be rejected',""",
       """  if (standing === 'never') {
    return {
      ok: false,
      code: 'ALREADY_VERIFIED',
      reason: 'this finding is already confirmed, so it cannot be rejected',""")]),

    ("M64", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a finding a person already rejected can be rejected again",
     [("""      reason: 'this finding is already confirmed, so it cannot be rejected',
      reasonTh: 'ข้อค้นพบนี้ถูกยืนยันแล้ว จึงปฏิเสธไม่ได้',
    }
  }
  if (standing === 'rejected') {""",
       """      reason: 'this finding is already confirmed, so it cannot be rejected',
      reasonTh: 'ข้อค้นพบนี้ถูกยืนยันแล้ว จึงปฏิเสธไม่ได้',
    }
  }
  if (standing === 'never') {""")]),

    ("M65", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a finding that is not waiting for a person can be rejected",
     [("""  if (standing !== 'needs_review') {
    return {
      ok: false,
      code: 'NOT_A_SUSPICION',
      reason: 'this finding is not waiting for a person to look at it',
      reasonTh: 'ข้อค้นพบนี้ไม่ได้รอคนมาดูอยู่',
    }
  }

  if (subject.raisedBy === undefined) {""",
       """  if (standing === 'never') {
    return {
      ok: false,
      code: 'NOT_A_SUSPICION',
      reason: 'this finding is not waiting for a person to look at it',
      reasonTh: 'ข้อค้นพบนี้ไม่ได้รอคนมาดูอยู่',
    }
  }

  if (subject.raisedBy === undefined) {""")]),

    ("M66", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a finding nobody approved may be rejected by anybody",
     [("  if (subject.raisedBy === undefined) {", "  if (subject.raisedBy === undefined && subject.raisedBy !== undefined) {")]),

    ("M67", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a decision may name nobody",
     [("""  const name = input.by.trim()
  if (name === '') {""",
       """  const name = input.by.trim()
  if (name === '' && name !== '') {""")]),

    ("M68", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "anybody may reject a finding somebody else approved",
     [("    if (raisedBy !== name) {", "    if (raisedBy !== name && raisedBy === name) {")]),

    ("M69", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "a finding nobody approved the proof of may be confirmed",
     [("""  const approver = proof?.confirmedBy?.trim() ?? ''
  if (approver === '') {""",
       """  const approver = proof?.confirmedBy?.trim() ?? ''
  if (approver === '' && approver !== '') {""")]),

    ("M70", "src/domain/campaign/accept-finding.ts",
     "tests/unit/campaign-review.test.ts",
     "anybody may confirm a finding somebody else approved the proof of",
     [("  if (approver !== name) {", "  if (approver !== name && approver === name) {")]),

    ("M71", "src/domain/campaign/proof.ts",
     "tests/unit/campaign-review.test.ts",
     "a run that follows nothing is a proof",
     [("    .filter((run) => run.parentRunId === input.runId && run.maxActions === input.expectedSteps)",
       "    .filter((run) => run.maxActions === input.expectedSteps)")]),

    ("M72", "src/domain/campaign/proof.ts",
     "tests/unit/campaign-review.test.ts",
     "a wave is a proof",
     [("    .filter((run) => run.parentRunId === input.runId && run.maxActions === input.expectedSteps)",
       "    .filter((run) => run.parentRunId === input.runId)")]),

    ("M73", "src/domain/campaign/proof.ts",
     "tests/unit/campaign-review.test.ts",
     "the oldest proof counts, not the latest",
     [("    .sort((a, b) => b.startedAt - a.startedAt)", "    .sort((a, b) => a.startedAt - b.startedAt)")]),

    ("M74", "src/domain/campaign/proof.ts",
     "tests/unit/campaign-review.test.ts",
     "a run that made more than one check is a proof",
     [("    if (own.length !== 1) continue", "    if (own.length === 0) continue")]),

    ("M75", "src/domain/campaign/proof.ts",
     "tests/unit/campaign-review.test.ts",
     "a run that proved something else is a proof",
     [("    if (check.kind !== input.expectedKind) continue", "    if (check.kind === input.expectedKind) continue")]),

    # --- M4-T5 / M4-T7: the market, the plan and the run ------------------------
    ("M76", "src/domain/plans/check-replans.ts",
     "tests/unit/check-replans.test.ts",
     "a re-plan is built for a check the plan does not have",
     [("  const check = plan.checks[checkIndex]", "  const check = plan.checks[0]")]),

    ("M77", "src/domain/plans/check-replans.ts",
     "tests/unit/check-replans.test.ts",
     "a check that names no step at all is re-planned anyway",
     [("  if (needed.length === 0) {", "  if (needed.length === 0 && needed.length !== 0) {")]),

    ("M78", "src/domain/plans/check-replans.ts",
     "tests/unit/check-replans.test.ts",
     "a check that names a step the plan does not have is re-planned anyway",
     [("  if (last >= plan.steps.length) {", "  if (last >= plan.steps.length && last < plan.steps.length) {")]),

    ("M79", "src/domain/plans/check-replans.ts",
     "tests/unit/check-replans.test.ts",
     "the re-plan stops one step short of what the check needs",
     [("  const steps = plan.steps.slice(0, last + 1)", "  const steps = plan.steps.slice(0, last)")]),

    ("M80", "src/domain/plans/check-replans.ts",
     "tests/unit/check-replans.test.ts",
     "the re-plan carries every check of the original plan",
     [("      checks: [check],", "      checks: [],")]),

    ("M81", "src/domain/plans/check-replans.ts",
     "tests/unit/check-replans.test.ts",
     "a rule whose total is not a step names a step anyway",
     [("      if (!isStepIndex(check.total)) return []", "      if (!isStepIndex(check.total) && isStepIndex(check.total)) return []")]),

    ("M82", "src/domain/plans/check-replans.ts",
     "tests/unit/check-replans.test.ts",
     "a rule whose line is not a whole number names a step anyway",
     [("      if (!terms.every(isStepIndex)) return []", "      if (!terms.every(isStepIndex) && terms.every(isStepIndex)) return []")]),

    ("M83", "src/domain/plans/check-replans.ts",
     "tests/unit/check-replans.test.ts",
     "a negative number is a step index",
     [("  return typeof value === 'number' && Number.isInteger(value) && value >= 0",
       "  return typeof value === 'number' && Number.isInteger(value)")]),

    ("M84", "src/domain/campaign/shop-state.ts",
     "tests/unit/lead-market-server.test.ts",
     "the shop is not wiped before a re-verification",
     [("  if (wave.isReverify) {", "  if (wave.isReverify && !wave.isReverify) {")]),

    ("M85", "src/domain/campaign/shop-state.ts",
     "tests/unit/lead-market-server.test.ts",
     "the shop is not wiped before the first wave of a raid",
     [("  if (!wave.raidHasRunBefore) {", "  if (!wave.raidHasRunBefore && wave.raidHasRunBefore) {")]),

    ("M86", "src/domain/campaign/shop-state.ts",
     "tests/unit/lead-market-server.test.ts",
     "the shop is wiped between the waves of one raid",
     [("  return {\n    reset: false,\n    reason: 'this wave continues the raid, so the shop is left as the last wave left it',",
       "  return {\n    reset: true,\n    reason: 'this wave continues the raid, so the shop is left as the last wave left it',")]),

    ("M87", "src/domain/campaign/reverify.ts",
     "tests/unit/lead-market-server.test.ts",
     "a first run that did not fail is compared all the same",
     [("  if (before !== 'fail') {", "  if (before !== 'fail' && before === 'fail') {")]),

    ("M88", "src/domain/campaign/reverify.ts",
     "tests/unit/lead-market-server.test.ts",
     "a second run that failed again is not a reproduction",
     [("  if (after === 'fail') {", "  if (after === 'fail' && after !== 'fail') {")]),

    ("M89", "src/domain/campaign/reverify.ts",
     "tests/unit/lead-market-server.test.ts",
     "a second run that passed is not a failure to reproduce",
     [("  if (after === 'pass') {", "  if (after === 'pass' && after !== 'pass') {")]),

    ("M90", "src/domain/campaign/reverify.ts",
     "tests/unit/lead-market-server.test.ts",
     "a check that could not be judged says it was not reproduced",
     [("""  return {
    status: 'inconclusive',
    reason: 'the check could not be judged this time either — nothing was established, either way',""",
       """  return {
    status: 'not_reproduced',
    reason: 'the check could not be judged this time either — nothing was established, either way',""")]),

    ("M91", "src/runner/orchestrator/pending-plans.ts",
     "tests/unit/lead-market-server.test.ts",
     "a plan never expires",
     [("  if (now - pending.preparedAt > ttlMs) {", "  if (now - pending.preparedAt > ttlMs * 1000) {")]),

    ("M92", "src/runner/orchestrator/pending-plans.ts",
     "tests/unit/lead-market-server.test.ts",
     "a plan may be approved twice",
     [("export function takePendingPlan(\n  id: string,\n  scope: PersonScope = unownedScope(),\n): PendingPlan | undefined {\n  const store = pendingStore()\n  const pending = store.get(id)\n  if (pending === undefined) return undefined\n  if (!scopeOwns(scope, pending.ownerId)) return undefined\n  store.delete(id)\n  return pending",
       "export function takePendingPlan(\n  id: string,\n  scope: PersonScope = unownedScope(),\n): PendingPlan | undefined {\n  const store = pendingStore()\n  const pending = store.get(id)\n  if (pending === undefined) return undefined\n  if (!scopeOwns(scope, pending.ownerId)) return undefined\n  return pending")]),

    ("M93", "src/runner/orchestrator/lead-market.ts",
     "tests/unit/lead-market-server.test.ts",
     "an approval may name nobody",
     [("  async confirm(planId: string, by: string, scope?: PersonScope): Promise<ConfirmOutcome> {\n    const name = by.trim()\n    if (name === '') {",
       "  async confirm(planId: string, by: string, scope?: PersonScope): Promise<ConfirmOutcome> {\n    const name = by.trim()\n    if (name === '' && name !== '') {")]),

    ("M94", "src/runner/orchestrator/lead-market.ts",
     "tests/unit/lead-market-server.test.ts",
     "the market approves a plan it never sold",
     [("    if (!boughtFromTheMarket || pending.campaignId === undefined) {",
       "    if (boughtFromTheMarket && pending.campaignId === undefined) {")]),

    ("M95", "src/runner/orchestrator/lead-market.ts",
     "tests/unit/lead-market-server.test.ts",
     "the claim is made for nothing, so the pool is not bound at the confirmation",
     [("    // The claim is the bound. It is granted or refused by the database, in\n    // one statement, so two approvals at the same moment cannot both win.\n    const claim = this.#campaigns.claim(cost, personScope, campaign)\n    if (!claim.ok) {",
       "    // The claim is the bound. It is granted or refused by the database, in\n    // one statement, so two approvals at the same moment cannot both win.\n    const claim = this.#campaigns.claim(0, personScope, campaign)\n    if (!claim.ok) {")]),

    ("M96", "src/runner/orchestrator/lead-market.ts",
     "tests/unit/lead-market-server.test.ts",
     "the claimed actions are not given back when the shop could not be prepared",
     [("    const shop = await this.#prepareShop(pending, campaign.id, personScope)\n    if (!shop.ok) {\n      this.#campaigns.release(cost, campaign.id, personScope)\n      return { ok: false, code: 'SHOP_UNAVAILABLE', reason: shop.reason }\n    }",
       "    const shop = await this.#prepareShop(pending, campaign.id, personScope)\n    if (!shop.ok) {\n      return { ok: false, code: 'SHOP_UNAVAILABLE', reason: shop.reason }\n    }")]),

    ("M97", "src/runner/orchestrator/lead-market.ts",
     "tests/unit/lead-market-server.test.ts",
     "a plan may be approved twice",
     # **Re-aimed** ✅ ✅ — the claim was given a name ✅ ✅ (the second
     # approval now **gives its claim back** ✅ ✅ — M13-T7 ✅ ✅) ⇒ ⇒ so the
     # anchor reads the line as it is ✅ ✅ ⇒ ⇒ and the mutation still takes
     # the **claim** away ✅ ✅ ⇒ ⇒ so the plan may be approved twice ✅ ✅.
     [("    const taken = takePendingPlan(planId, personScope)",
       "    const taken = pending")]),

    ("M98", "src/runner/orchestrator/lead-market.ts",
     "tests/unit/lead-market-server.test.ts",
     "the run may spend more than the probe costs",
     [("""        // The run may not spend more than the probe costs — the price is a
        // fact about the probe, and the run honours it.
        budget: { maxActions: cost, maxDurationMs: 120_000 },""",
       """        // The run may not spend more than the probe costs — the price is a
        // fact about the probe, and the run honours it.
        budget: { maxActions: 30, maxDurationMs: 120_000 },""")]),

    ("M99", "src/runner/orchestrator/lead-market.ts",
     "tests/unit/lead-market-server.test.ts",
     "the pool is charged the whole claim, whatever the run spent",
     [("      this.#campaigns.settle(cost, paidActions(run), campaign.id, personScope)",
       "      this.#campaigns.settle(cost, cost, campaign.id, personScope)")]),

    ("M100", "src/runner/orchestrator/lead-market.ts",
     "tests/unit/campaign-review.test.ts",
     "a decision may be made about a check the run does not have",
     [("""    const check = listChecks(db, input.runId)[input.checkIndex]
    if (check === undefined) {""",
       """    const check = listChecks(db, input.runId)[input.checkIndex] ?? { verdict: 'fail', kind: 'text_is', index: input.checkIndex + 1, strength: 'value', reason: 'a check that is not there', evidenceCount: 1 }
    if (check === undefined) {""")]),

    ("M101", "src/runner/orchestrator/lead-market.ts",
     "tests/unit/campaign-review.test.ts",
     "a decision may be made about a check that did not fail",
     [("    if (check.verdict !== 'fail') {", "    if (check.verdict !== 'fail' && check.verdict === 'fail') {")]),

    ("M102", "src/runner/orchestrator/lead-market.ts",
     "tests/unit/campaign-review.test.ts",
     "a decision may be made about a run that is not part of a hunt",
     [("    if (run === undefined || run.campaignId === undefined) {",
       "    if (run === undefined || run.campaignId === 'never') {")]),

    ("M103", "src/runner/orchestrator/lead-market.ts",
     "tests/unit/campaign-review.test.ts",
     "a decision may be made about a check the report is not about",
     [("    if (!facts.isTheFinding) {", "    if (!facts.isTheFinding && facts.isTheFinding) {")]),

    ("M104", "src/runner/orchestrator/campaign-service.ts",
     "tests/unit/lead-market-server.test.ts",
     "a claim of a negative number of actions is granted",
     [("    if (cost < 0) {", "    if (cost < 0 && cost >= 0) {")]),

    ("M105", "src/runner/orchestrator/campaign-service.ts",
     "tests/unit/lead-market-server.test.ts",
     "the hunt that was going is never finished",
     [("    const existing = this.current(scope)\n    if (existing !== undefined) {\n      completeCampaign(this.#db, existing.id, this.#now(), scope)\n    }",
       "    const existing = this.current(scope)\n    if (existing !== undefined) {\n      void existing\n    }")]),

    ("M106", "src/runner/orchestrator/campaign-service.ts",
     "tests/unit/lead-market-server.test.ts",
     "a claimed amount is still in the pool",
     [("    return poolState(fresh.actionBudget, fresh.actionsUsed, fresh.actionsReserved)",
       "    return poolState(fresh.actionBudget, fresh.actionsUsed, 0)")]),

    ("M107", "src/domain/campaign/campaign.ts",
     "tests/unit/lead-market-server.test.ts",
     "a refusal does not say how many actions are left",
     [("  return {\n    ok: false,\n    reason: `this needs ${cost} actions and the campaign has ${pool.remaining} left`,\n  }",
       "  return {\n    ok: false,\n    reason: 'this campaign does not have enough actions left',\n  }")]),

    ("M108", "src/db/repositories/campaigns.ts",
     "tests/unit/lead-market-server.test.ts",
     "settling a claim leaves it reserved",
     [("""        SET actions_used = actions_used + ?,
            actions_reserved = actions_reserved - ?""",
       """        SET actions_used = actions_used + ?,
            actions_reserved = actions_reserved + ?""")]),

    ("M109", "src/db/repositories/campaigns.ts",
     "tests/unit/lead-market-server.test.ts",
     "a released claim is not given back",
     [("    'UPDATE campaigns SET actions_reserved = actions_reserved - ? WHERE id = ? AND ' + where.sql,",
       "    'UPDATE campaigns SET actions_reserved = actions_reserved + ? WHERE id = ? AND ' + where.sql,")]),

    ("M110", "src/db/repositories/campaigns.ts",
     "tests/unit/lead-market-server.test.ts",
     "a finished hunt is not finished",
     [("    'UPDATE campaigns SET status = \\'complete\\', completed_at = ? WHERE id = ? AND ' + where.sql,",
       "    'UPDATE campaigns SET status = \\'active\\', completed_at = ? WHERE id = ? AND ' + where.sql,")]),

    # --- M4-T6 / M4-T11: the market and the report ------------------------------
    ("M111", "src/domain/campaign/campaign-view.ts",
     "tests/unit/campaign-view.test.ts",
     "the market sells probes from every raid",
     [("  const market =\n    raid === undefined\n      ? []\n      : input.leads\n          .filter((lead) => lead.missionId === raid)",
       "  const market =\n    raid === undefined\n      ? []\n      : input.leads\n          .filter(() => true)")]),

    ("M112", "src/domain/campaign/campaign-view.ts",
     "tests/unit/campaign-view.test.ts",
     "the quick looks are of every raid",
     [("          .filter((look) => look.missionId === raid)", "          .filter(() => true)")]),

    ("M113", "src/domain/campaign/campaign-view.ts",
     "tests/unit/campaign-view.test.ts",
     "a probe's price is not its own step count",
     [("""    cost: plan.steps.length,
    readOnly: summariseRisk(plan).write === 0 && summariseRisk(plan).destructive === 0,""",
       """    cost: 1,
    readOnly: summariseRisk(plan).write === 0 && summariseRisk(plan).destructive === 0,""")]),

    ("M114", "src/domain/campaign/campaign-view.ts",
     "tests/unit/campaign-view.test.ts",
     "every probe on sale is read-only",
     [("""    cost: plan.steps.length,
    readOnly: summariseRisk(plan).write === 0 && summariseRisk(plan).destructive === 0,""",
       """    cost: plan.steps.length,
    readOnly: true,""")]),

    ("M115", "src/domain/campaign/campaign-view.ts",
     "tests/unit/campaign-view.test.ts",
     "the market does not say why a probe costs what it costs",
     [("""    reasons: plan.steps
      .map((step) => step.why)
      .filter((why): why is string => why !== undefined && why !== '')
      .map((why) => ({ en: why, th: whyTh(why) })),""",
       "    reasons: [],")]),

    ("M116", "src/domain/campaign/campaign-view.ts",
     "tests/unit/campaign-view.test.ts",
     "a quick look's price is not its own step count",
     [("""              cost: plan.steps.length,
              readOnly: summariseRisk(plan).write === 0 && summariseRisk(plan).destructive === 0,""",
       """              cost: 1,
              readOnly: summariseRisk(plan).write === 0 && summariseRisk(plan).destructive === 0,""")]),

    ("M117", "src/domain/campaign/campaign-view.ts",
     "tests/unit/campaign-view.test.ts",
     "every quick look is said to change the shop",
     [("""              cost: plan.steps.length,
              readOnly: summariseRisk(plan).write === 0 && summariseRisk(plan).destructive === 0,""",
       """              cost: plan.steps.length,
              readOnly: false,""")]),

    ("M118", "src/domain/campaign/campaign-report.ts",
     "tests/unit/campaign-view.test.ts",
     "the report counts the runs of another hunt",
     [("  const runIds = new Set(input.runs.filter((run) => run.campaignId === input.campaign.id).map((run) => run.id))",
       "  const runIds = new Set(input.runs.map((run) => run.id))")]),

    ("M119", "src/domain/campaign/campaign-report.ts",
     "tests/unit/campaign-view.test.ts",
     "the report counts the checks of a run that is not in the hunt",
     [("    .filter((check) => runIds.has(check.runId))", "    .filter(() => true)")]),

    ("M120", "src/domain/campaign/campaign-report.ts",
     "tests/unit/campaign-view.test.ts",
     "the report counts a check that passed as a finding",
     [("    .filter((check) => check.verdict === 'fail')", "    .filter(() => true)")]),

    ("M121", "src/domain/campaign/campaign-report.ts",
     "tests/unit/campaign-view.test.ts",
     "the report counts a finding that established nothing",
     [("    .filter((finding) => isReportableFailure(finding.classification))", "    .filter(() => true)")]),

    ("M122", "src/domain/campaign/campaign-report.ts",
     "tests/unit/campaign-view.test.ts",
     "the report counts the reports of another hunt",
     [("    .filter((report) => runIds.has(report.runId))", "    .filter(() => true)")]),

    ("M123", "src/domain/campaign/campaign-report.ts",
     "tests/unit/campaign-view.test.ts",
     "the report says the hunt never reached a raid whose shield fell",
     [("    .filter((shield) => shield.status !== 'broken')", "    .filter(() => true)")]),

    ("M124", "src/domain/campaign/campaign-report.ts",
     "tests/unit/campaign-view.test.ts",
     "the report lists a wave that found something as one that found nothing",
     [("    .filter((wave) => (findingsByRun.get(wave.runId) ?? 0) === 0)", "    .filter(() => true)")]),

    ("M125", "src/domain/campaign/campaign-report.ts",
     "tests/unit/campaign-view.test.ts",
     "the report does not say that the pool was spent",
     [("""    en: 'the whole pool was spent',""", """    en: 'the pool was spent',""")]),

    ("M126", "src/domain/campaign/campaign-report.ts",
     "tests/unit/campaign-view.test.ts",
     "the report says a raid was never entered when it was",
     # **Re-aimed on 2026-11-25** ✅ ✅ (D-175 ✅ ✅) — the reasons are now
     # **looked up** ✅ ✅ ⇒ so the builder picks one ✅ ✅ ⇒ and the mutation
     # is **the same** ✅ ✅: the report says a raid was never entered when it
     # was ✅ ✅. **No test was weakened** ✅ ✅.
     [("      const reason = !shield.started", "      const reason = shield.started")]),

    # --- M4-T8: the rows, the report and the review ----------------------------
    ("M127", "src/db/read-campaign.ts",
     "tests/unit/campaign-review.test.ts",
     "a card whose probe is not sold any more may be proved again",
     [("  const canProveAgain = lead !== undefined", "  const canProveAgain = true")]),

    ("M128", "src/db/read-campaign.ts",
     "tests/unit/campaign-review.test.ts",
     "a card about another check says the report is about another check",
     [("  const whyNot = !facts.isTheFinding", "  const whyNot = facts.isTheFinding")]),

    ("M129", "src/db/read-campaign.ts",
     "tests/unit/campaign-review.test.ts",
     "a card offers a confirmation the accept action would refuse",
     [("    canConfirm: facts.isTheFinding && confirmation.ok,", "    canConfirm: facts.isTheFinding,")]),

    ("M130", "src/db/read-campaign.ts",
     "tests/unit/campaign-review.test.ts",
     "a card offers a rejection the accept action would refuse",
     [("    canReject: facts.isTheFinding && rejection.ok,", "    canReject: facts.isTheFinding,")]),

    ("M131", "src/db/read-campaign.ts",
     "tests/unit/campaign-review.test.ts",
     "any failed check is the one the report is about",
     [("  return strongest !== undefined && strongest.index === checkIndex + 1",
       "  return strongest !== undefined")]),

    ("M132", "src/db/read-campaign.ts",
     "tests/unit/campaign-review.test.ts",
     "a card is numbered from one",
     [("    checkIndex: row.check_index - 1,", "    checkIndex: row.check_index,")]),

    ("M133", "src/domain/reports/build-report.ts",
     "tests/unit/report-builder.test.ts",
     "a rule's own verdict is called a person's decision",
     [("  const decided = review !== undefined && ownStatus === 'needs_review' ? review.status : undefined",
       "  const decided = review !== undefined ? review.status : undefined")]),

    ("M134", "src/domain/reports/build-report.ts",
     "tests/unit/campaign-review.test.ts",
     "the report does not say a person decided the finding",
     [("    verificationStatus: decided ?? ownStatus,", "    verificationStatus: ownStatus,")]),

    ("M135", "src/domain/reports/build-report.ts",
     "tests/unit/campaign-review.test.ts",
     "the report does not say what the person's decision was",
     [("""    ...(decided === undefined
      ? {}
      : { reviewNote: REVIEW_PHRASES[decided].en, reviewNoteTh: REVIEW_PHRASES[decided].th }),""", "")]),

    ("M136", "src/domain/reports/build-report.ts",
     "tests/unit/campaign-review.test.ts",
     "the report does not name the person who decided",
     [("    ...(decided === undefined || review?.by === undefined ? {} : { reviewedBy: review.by }),", "")]),

    ("M137", "src/db/read-report.ts",
     "tests/unit/campaign-review.test.ts",
     "a rejected finding is read as a confirmed one",
     [("  if (status !== 'verified' && status !== 'rejected') return undefined",
       "  if (status !== 'verified') return undefined")]),

    ("M138", "src/db/read-report.ts",
     "tests/unit/campaign-review.test.ts",
     "the report does not name the person who confirmed the finding",
     [("  return proof?.confirmedBy === undefined ? { status } : { status, by: proof.confirmedBy }",
       "  return proof?.confirmedBy === undefined ? { status } : { status }")]),

    ("M139", "src/db/read-report.ts",
     "tests/unit/campaign-review.test.ts",
     "the report does not name the person who rejected the finding",
     [("    return run.confirmedBy === undefined ? { status } : { status, by: run.confirmedBy }",
       "    return run.confirmedBy === undefined ? { status } : { status }")]),

    ("M140", "src/db/repositories/reports.ts",
     "tests/unit/campaign-review.test.ts",
     "the decision is never written into the report",
     [("  const result = db.run('UPDATE bug_reports SET verification_status = ? WHERE run_id = ?', [",
       "  const result = db.run('UPDATE bug_reports SET verification_status = ? WHERE run_id = ? AND 1 = 0', [")]),

    ("M141", "src/db/repositories/runs.ts",
     "tests/unit/campaign-review.test.ts",
     "a run does not remember the wave it follows",
     [("""      run.campaignId ?? null,
      run.parentRunId ?? null,""",
       """      run.campaignId ?? null,
      null,""")]),

    ("M142", "src/db/repositories/runs.ts",
     "tests/unit/campaign-review.test.ts",
     "a run does not remember the hunt it belongs to",
     [("""      run.campaignId ?? null,
      run.parentRunId ?? null,""",
       """      null,
      run.parentRunId ?? null,""")]),

    ("M143", "src/db/repositories/runs.ts",
     "tests/unit/campaign-review.test.ts",
     "a run does not remember the probe it bought",
     [("""      run.parentRunId ?? null,
      run.leadId ?? null,""",
       """      run.parentRunId ?? null,
      null,""")]),

    # --- M4-T10: the routes -----------------------------------------------------
    ("M144", "src/app/api/campaigns/route.ts",
     "tests/unit/campaign-route.test.ts",
     "the market answers a request from another site",
     [("""    const guard = checkLocalRequest(request)
    if (!guard.ok) {""",
       """    const guard = checkLocalRequest(request)
    if (!guard.ok && guard.ok) {""")]),

    ("M145", "src/app/api/campaigns/route.ts",
     "tests/unit/campaign-route.test.ts",
     "a start request may carry a field nobody asked for",
     [("    const extra = Object.keys(raw).filter((key) => key !== 'action' && key !== 'name')",
       "    const extra: string[] = []")]),

    ("M146", "src/app/api/campaigns/route.ts",
     "tests/unit/campaign-route.test.ts",
     "a hunt may be started without a name",
     [("""    const name = raw.name
    if (typeof name !== 'string') {""",
       """    const name = raw.name
    if (typeof name !== 'string' && typeof name === 'string') {""")]),

    ("M147", "src/app/api/campaigns/route.ts",
     "tests/unit/campaign-route.test.ts",
     "a probe may be bought without naming it",
     [("""    const leadId = raw.leadId
    if (typeof leadId !== 'string' || leadId.trim() === '') {""",
       """    const leadId = raw.leadId
    if ((typeof leadId !== 'string' || leadId.trim() === '') && typeof leadId === 'string') {""")]),

    ("M148", "src/app/api/campaigns/route.ts",
     "tests/unit/campaign-route.test.ts",
     "a probe may be approved without an approver",
     [("""    const by = raw.by
    if (typeof by !== 'string') {
      return { ok: false, reason: 'the request does not say who approves the probe' }
    }""",
       """    const by = raw.by
    if (typeof by !== 'string' && typeof by === 'string') {
      return { ok: false, reason: 'the request does not say who approves the probe' }
    }""")]),

    ("M149", "src/app/api/campaigns/route.ts",
     "tests/unit/campaign-route.test.ts",
     "a check number that is not one may be proved",
     [("    if (typeof checkIndex !== 'number' || !Number.isInteger(checkIndex) || checkIndex < 0) {",
       "    if (typeof checkIndex !== 'number' || !Number.isInteger(checkIndex)) {")]),

    ("M150", "src/app/api/campaigns/route.ts",
     "tests/unit/campaign-route.test.ts",
     "a decision may be made without naming who is deciding",
     [("""    const by = raw.by
    if (typeof by !== 'string') {
      return { ok: false, reason: 'the request does not say who approves the proof' }
    }""",
       """    const by = raw.by
    if (typeof by !== 'string' && typeof by === 'string') {
      return { ok: false, reason: 'the request does not say who approves the proof' }
    }""")]),

    ("M151", "src/runner/http/same-origin.ts",
     "tests/unit/campaign-route.test.ts",
     "a cross-site request is accepted when its Origin looks right",
     [("  if (site === 'cross-site') return false", "  if (site === 'cross-site' && site === 'same-origin') return false")]),

    ("M152", "src/runner/http/same-origin.ts",
     "tests/unit/campaign-route.test.ts",
     "a request from another site is accepted",
     [("  if (originHost === host.toLowerCase()) return true",
       "  if (originHost !== host.toLowerCase()) return true")]),

    ("M153", "src/runner/http/same-origin.ts",
     "tests/unit/campaign-route.test.ts",
     "a request addressed to another machine is accepted",
     [("export function checkLocalRequest(\n  request: Request,\n  config: Deployment = deployment(),\n): LocalRequestVerdict {\n  const host = request.headers.get('host') ?? ''\n  if (config.mode === 'local' && !isLoopbackHost(host)) {\n    return {",
       "export function checkLocalRequest(\n  request: Request,\n  config: Deployment = deployment(),\n): LocalRequestVerdict {\n  const host = request.headers.get('host') ?? ''\n  if (config.mode === 'local' && !isLoopbackHost(host) && isLoopbackHost(host)) {\n    return {")]),

    ("M154", "src/app/api/runs/progress/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the run in flight answers a request from another site",
     [("    const guard = checkLocalRead(request)\n    if (!guard.ok) {",
       "    const guard = checkLocalRead(request)\n    if (!guard.ok && guard.ok) {")]),

    ("M155", "src/app/api/runs/progress/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "a request that does not say which run to look at is answered",
     [("    if (named.length === 0) {",
       "    if (named.length === 0 && named.length > 0) {")]),

    ("M156", "src/app/api/runs/progress/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "a request that names both a mission and a campaign is answered",
     [("    if (named.length > 1) {",
       "    if (named.length > 1 && named.length === 1) {")]),

    ("M157", "src/app/api/runs/progress/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the route answers about a run that is not in flight",
     [("    const run = runInFlight(scope)\n    if (run === undefined) {",
       "    const run = runInFlight(scope) ?? { runId: 'run-none', missionId: 'unknown', startedAt: 0, steps: [], checks: [], maxActions: 0 }\n    if (run === undefined) {")]),

    ("M158", "src/app/api/evidence/screenshot/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "a picture is served to a request from another site",
     [("""    const guard = checkLocalRead(request)
    if (!guard.ok) {""",
       """    const guard = checkLocalRead(request)
    if (!guard.ok && guard.ok) {""")]),

    ("M159", "src/app/api/evidence/screenshot/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "a picture is served without being asked which run and which picture",
     [("    if (run === null || path === null) {", "    if ((run === null || path === null) && run === path) {")]),

    ("M160", "src/app/api/evidence/screenshot/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "a picture of another run is served",
     [("    if (!path.startsWith(expectedPrefix)) {", "    if (!path.startsWith(expectedPrefix) && path.startsWith(expectedPrefix)) {")]),

    ("M161", "src/app/api/evidence/screenshot/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "a file of the run that is not a picture is served",
     [("    if (!path.startsWith(`${expectedPrefix}${SCREENSHOT_DIR}/`)) {",
       "    if (!path.startsWith(`${expectedPrefix}${SCREENSHOT_DIR}/`) && path.startsWith(`${expectedPrefix}${SCREENSHOT_DIR}/`)) {")]),

    ("M162", "src/app/api/evidence/screenshot/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the picture is served as something the browser may run",
     [("        'content-type': 'image/png',", "        'content-type': 'text/html',")]),

    ("M163", "src/app/api/evidence/screenshot/route.ts",
     "tests/unit/arena-read-routes.test.ts",
     "the picture is served without the nosniff header",
     [("        'x-content-type-options': 'nosniff',", "        'x-content-type-options': 'off',")]),
]

# The name of a test that failed, as vitest prints it.
FAILED_NAME = re.compile(r"^\s*(?:×|✕|FAIL)\s+(.*)$")


def target_of(path):
    """Where a file lives inside the worktree."""
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    The worktree is a real `git worktree`, so the state under proof is a
    commit and the checkout is never touched. The temporary directory lives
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
    # ONLY=M18 python3 proof/run.py <files>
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

        # A **syntax error in the mutated file** is not a proof: the mutation
        # did not compile, so no test could have measured the guard. A test
        # that throws a `SyntaxError` of its own — a JSON parse of a body the
        # guard let through, say — **is** a proof: the guard broke and the
        # test noticed. So the marker is the transformer's own message, not
        # the word "SyntaxError" anywhere in the output.
        syntax = "Transform failed" in output or "Failed to parse source" in output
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
