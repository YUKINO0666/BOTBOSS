import type { Action } from '@/domain/actions/action-schema'
import { confirmPlan, riskFloor, type PlanRequest, type RiskClass, type TestPlan } from '@/domain/plans/plan'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { PlanCheck } from '@/domain/verification/checks'
import { fingerprint } from '@/runner/evidence/digest'
import { DEMO_TARGET } from '@/runner/target/target-url'

/**
 * A plan the gate will let through.
 *
 * The gate (D-035) is not optional furniture: a plan that was never confirmed
 * does not run at all, so every test that wants a run has to *confirm* one.
 * This helper does the confirming the way the arena does it — the digest is
 * computed from the plan, so the confirmation is bound to exactly this plan.
 *
 * The steps carry their own risk floor: a `click` is a `write` whatever the
 * plan says, and a `write` needs a reason. A test that wants a click to run
 * says why it is there, which is what the real plans do.
 */
export function confirmedRequest(
  steps: readonly Action[],
  options: {
    missionId?: string
    target?: TargetDeclaration
    authorisesDestructive?: boolean
    /**
     * The risk the steps **declare**, whatever their action can carry.
     *
     * The floor is what a step may not go below; this is the other way round
     * — a step may declare more than its action can carry, and a test that
     * wants a destructive step says so here.
     */
    risk?: RiskClass
    /** What the plan expects to find. Empty by default. */
    checks?: readonly PlanCheck[]
  } = {},
): PlanRequest {
  const plan: TestPlan = {
    missionId: options.missionId ?? 'test-mission',
    target: options.target ?? DEMO_TARGET,
    steps: steps.map((action) => ({
      action,
      risk: options.risk ?? riskFloor(action),
      why: (options.risk ?? riskFloor(action)) === 'read' ? undefined : 'the test needs the page to change',
    })),
    checks: options.checks ?? [],
    ...(options.authorisesDestructive === undefined
      ? {}
      : { authorisesDestructive: options.authorisesDestructive }),
  }

  return confirmPlan(plan, 'the test', 1_700_000_000_000, fingerprint)
}
