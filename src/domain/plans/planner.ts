import { missionPlan } from '@/domain/plans/mission-plans'
import type { PlannerMode, TestPlan } from '@/domain/plans/plan'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import type { ObjectiveBrief } from '@/domain/objectives/brief'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * Where a plan comes from.
 *
 * M3-T2 is the **no-key path**: *"Without any API key, a full mission plan is
 * produced; `plannerMode === 'scripted'`."* This module is that path, and it
 * is the seam the model planner (M3-T1) will slot into.
 *
 * The seam is a **type**, not a class, and it is deliberately narrow: a
 * planner is asked for a plan and answers with either a plan or a reason. It
 * does not run anything, it does not open a browser and it does not decide
 * whether a plan may run — that is the gate's job (D-035), and it is still in
 * front.
 *
 * Two rules shape it:
 *
 * 1. **Every plan leaves here validated.** The planner is the boundary
 *    between "something wrote a plan down" and "the runner will execute a
 *    plan", so the plan it hands over has been through `parseTestPlan`
 *    (M3-T3). A plan that does not survive that is not handed over at all.
 * 2. **A planner says which it is** (rule 8). `mode` is on the planner and on
 *    every outcome, so a run can never be labelled `scripted` when a model
 *    wrote it, or the other way round.
 *
 * Pure: no I/O, no framework imports. The model planner lives in `src/llm/`
 * (server-only); this module only names the shape it has.
 */

/** What a planner is asked for. */
export type PlannerRequest =
  | {
      /**
       * The plan is for a **mission** the project ships.
       *
       * The mission's own objective and its own success criteria are the
       * brief; the plan is the one the project wrote and tested.
       */
      kind: 'mission'
      /** Which mission the plan is for. */
      missionId: string
      /** The target the plan may go to. */
      target: TargetDeclaration
    }
  | {
      /**
       * The plan is for **the objective a person wrote** (M11-T1).
       *
       * The brief is the person's own words. The **model** planner writes
       * the plan for it; the scripted one refuses (rule 8 — see
       * `scriptedPlanner` below).
       */
      kind: 'objective'
      /** The question, and what the person expects. */
      brief: ObjectiveBrief
      /** The target the plan may go to. */
      target: TargetDeclaration
    }

/** Why a planner could not produce a plan. */
export type PlannerRefusalCode =
  /** The project ships no plan for this mission. */
  | 'NO_PLAN'
  /** The plan that exists is not a plan the runner can run. */
  | 'INVALID_PLAN'
  /** There is no model to ask, or the model could not be reached. */
  | 'NO_MODEL'
  /** The target could not be reached, so nothing could be planned against it. */
  | 'TARGET_UNREACHABLE'

/** What a planner answered. */
export type PlannerOutcome =
  | {
      ok: true
      /** Where the plan came from. */
      mode: PlannerMode
      /** The plan, validated. */
      plan: TestPlan
      /**
       * What had to be filled in to make the plan whole.
       *
       * Empty when the shipped plan was already whole — which is the case
       * today, and the case a test pins.
       */
      repaired: readonly string[]
    }
  | {
      ok: false
      code: PlannerRefusalCode
      /** Why, in words a person can be shown. */
      reason: string
    }

/**
 * A planner.
 *
 * The method is async because the model planner will have to wait for a
 * network; the scripted one answers immediately and says so.
 */
export type Planner = {
  /** Where this planner's plans come from. */
  mode: PlannerMode
  /** Make a plan for a mission. */
  plan(request: PlannerRequest): Promise<PlannerOutcome>
}

/**
 * The scripted planner — the path that needs no API key.
 *
 * It produces the plan the project ships for a mission and then **validates
 * it** (M3-T3). The validation is not ceremony: the shipped plans are written
 * by hand, with checks that name their steps by number, and a plan whose
 * check points at the wrong step is a plan that would report a finding about
 * the wrong line. So the shipped plan goes through the same validator every
 * plan from a model would go through, and a broken one is refused here rather
 * than in the middle of a run.
 */
export function scriptedPlanner(): Planner {
  return {
    mode: 'scripted',
    async plan(request: PlannerRequest): Promise<PlannerOutcome> {
      // **An objective the person wrote has no shipped plan** (M11-T1). The
      // scripted planner answers for the **project's** five missions and for
      // nothing else — and rule 8 says a plan must say where it came from,
      // so a scripted plan wearing the label of another one would be a lie
      // the report would carry to the reader. So the scripted path
      // **refuses**, and says why.
      if (request.kind === 'objective') {
        return {
          ok: false,
          code: 'NO_PLAN',
          reason:
            'the project ships no plan for an objective someone wrote — the model planner writes one, and this arena is running the scripted planner',
        }
      }

      const plan = missionPlan(request.missionId, request.target)

      if (plan === undefined) {
        return {
          ok: false,
          code: 'NO_PLAN',
          reason: `the project ships no plan for the mission "${request.missionId}"`,
        }
      }

      const validation = parseTestPlan(plan)
      if (!validation.ok) {
        return {
          ok: false,
          code: 'INVALID_PLAN',
          reason: `the shipped plan for "${request.missionId}" is not a plan the runner can run: ${validation.reason}`,
        }
      }

      return {
        ok: true,
        mode: 'scripted',
        plan: validation.plan,
        repaired: validation.repaired,
      }
    },
  }
}

/**
 * The model planner lives in `src/llm/`.
 *
 * It cannot live here: this module is pure, and the model planner talks to a
 * network and holds a credential. What lives here is the **seam** — the type
 * a planner has — and the model planner implements it (M3-T1). The arena
 * chooses between the two in `src/runner/orchestrator/planner-factory.ts`,
 * from the environment, before a run starts.
 *
 * The rule that shape exists to protect is rule 8: every run says where its
 * plan came from, and the label is a fact rather than a choice. That is why
 * the model planner **refuses** rather than falling back to the scripted plan
 * — a run that said `llm` while the plan was written in the source would be
 * a lie the report would carry to the reader.
 */

/**
 * The planner the arena uses when nothing else is chosen.
 *
 * The scripted one, because it is the one that works without a key — which
 * is what M3-T2 asks for.
 */
export function defaultPlanner(): Planner {
  return scriptedPlanner()
}
