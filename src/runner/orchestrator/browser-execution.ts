import { chromium } from 'playwright'

import { DEFAULT_RUN_BUDGET, type RunBudget } from '@/domain/runs/budget'
import type { ActionLogEntry } from '@/domain/evidence/action-log'
import type { Fingerprint, PlanConfirmation, PlannerMode, TestPlan } from '@/domain/plans/plan'
import { RunBrowser } from '@/runner/browser/run-context'
import { fingerprint } from '@/runner/evidence/digest'
import { EvidenceStore } from '@/runner/evidence/evidence-store'
import { watchedSecrets } from '@/runner/evidence/secret-scan'
import { RunOrchestrator, type OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'

/**
 * Running a confirmed plan, for real.
 *
 * This is the only place in the application that opens a browser **because a
 * person in the arena asked for it** — every other browser in the project
 * belongs to a test. It is deliberately the whole job in one function, so that
 * everything a run leaves behind is closed in the same place:
 *
 * - the browser is launched, and closed whatever happens;
 * - the contexts it opened are closed with it (D-032);
 * - the evidence store is opened and closed, so the quota is accounted for;
 * - the orchestrator does the rest — validate, gate, write the plan down,
 *   run, judge, write the verdict down (D-035, D-036, D-041).
 *
 * **The plan the person confirmed is the plan that runs.** The confirmation is
 * made here from the server's own copy of the plan, so the digest the gate
 * checks is the digest of exactly that plan.
 *
 * Server-only, like everything in `src/runner/`.
 */

/** How a confirmed plan is run. */
export type BrowserExecutionOptions = {
  /** The limits the run works inside. */
  budget?: RunBudget
  /** Where the evidence goes. */
  evidenceRoot?: string
  /** The clock. */
  now?: () => number
  /** The digest used to bind the approval to the plan. */
  digest?: Fingerprint
}

/**
 * Run a confirmed plan against the target, in a browser of its own.
 *
 * Never throws for anything the run could meet: a browser that will not open
 * is an `infra_failure` the orchestrator records, and a plan that cannot run
 * is a `blocked` run. The function's job is to hand the orchestrator a
 * working browser and to take it away afterwards.
 */
export async function browserExecution(
  input: {
    runId: string
    plan: TestPlan
    confirmation: PlanConfirmation
    plannerMode: PlannerMode
    /**
     * The limits this run works inside.
     *
     * Absent means the default. A **follow-up run** — the run that carries out
     * a suggestion — passes the budget the run it follows had left (M3-T4).
     */
    budget?: RunBudget
    /**
     * The shop's world this run stands in (D-079).
     *
     * Absent means the run gets a world of its own. A **follow-up run** — the
     * run that carries out a suggestion — passes the world of the run it
     * follows, so it can see what that run left behind.
     */
    shop?: {
      /** The world's name. */
      worldId: string
    }
    /** Told about each action as it happens (M4-T3). */
    onAction?: (entry: ActionLogEntry) => void
    /** Told about each console message as it happens. */
    onConsole?: (message: { type: string; text: string }) => void
  },
  options: BrowserExecutionOptions = {},
): Promise<OrchestratedRun> {
  const digest = options.digest ?? fingerprint
  const budget = input.budget ?? options.budget ?? DEFAULT_RUN_BUDGET

  const browser = await chromium.launch()
  const runBrowser = new RunBrowser(browser)

  try {
    const evidence = await EvidenceStore.open(
      options.evidenceRoot === undefined ? {} : { root: options.evidenceRoot },
    )

    try {
      const orchestrator = new RunOrchestrator({
        browser: runBrowser,
        evidence,
        budget,
        ...(options.now === undefined ? {} : { now: options.now }),
        fingerprint: digest,
        // The arena's own credentials, so that the run's evidence can be
        // checked against them afterwards (M3-T7).
        secrets: watchedSecrets(),
        // The panel is told about the run while it is happening (M4-T3).
        ...(input.onAction === undefined ? {} : { onAction: input.onAction }),
        ...(input.onConsole === undefined ? {} : { onConsole: input.onConsole }),
      })

      return await orchestrator.run({
        runId: input.runId,
        request: { plan: input.plan, confirmation: input.confirmation },
        plannerMode: input.plannerMode,
        budget,
        ...(input.shop === undefined ? {} : { shop: input.shop }),
      })
    } finally {
      await evidence.close()
    }
  } finally {
    await runBrowser.closeAll()
    await browser.close()
  }
}
