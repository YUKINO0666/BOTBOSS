import type { Action } from '@/domain/actions/action-schema'
import type { AgentRole } from '@/domain/arena/agent-role'
import type { PlannerMode, RiskClass, RiskSummary, TestPlan } from '@/domain/plans/plan'
import { effectiveRisk, summariseRisk } from '@/domain/plans/plan'
import type { RunStatus } from '@/domain/runs/run-status'
import type { RetentionOutcome } from '@/domain/runs/retention'
import { publicItem } from '@/domain/rogue/item/public-item'
import { itemGives } from '@/domain/rogue/item/wording'
import { ACTION_KIND_WORDS, whyTh } from '@/domain/plans/plan-words'
import { checkStrength, describeCheck, type PlanCheck, type PlanCheckKind } from '@/domain/verification/checks'

/**
 * The plan, as a person is shown it before they approve it.
 *
 * D-035 puts the plan in front of the user on purpose: *"the plan is shown to
 * the user before anything is executed, and the run does not start until the
 * user confirms it."* So the plan has to be **showable**, and showing it means
 * deciding what the browser is allowed to see.
 *
 * **The text a plan types is not in this view.** D-036 keeps it out of the
 * evidence for a reason that applies here too, and more strongly: the thing a
 * plan types into a login form is a password, and this view travels to the
 * browser. So a `fill` step shows its field and says that the text is not
 * shown — the person approving the plan is told there is a value, and told
 * that it is not one they can read here, rather than being handed a secret
 * through the UI. The *target's own words* — what a read brought back — are
 * kept: those are the evidence, and they are the target's, not the plan's.
 *
 * The view is pure data with no behaviour, so both the server that builds it
 * and the client that renders it agree on the shape without either of them
 * owning it.
 */

/** One step, as the person approving the plan sees it. */
export type PreparedStep = {
  /** The step's index — the same index the checks name. */
  index: number
  /** The action's type, e.g. `navigate`, `click`, `read_text`. */
  action: string
  /**
   * The same word in Thai ✅ ✅ — the action kind's own name ✅ ✅, in the
   * room's vocabulary ✅ ✅ ⇒ in both languages ✅ ✅.
   */
  actionTh?: string
  /**
   * What the step acts on: the URL for a navigation, the selector for
   * anything that acts on an element.
   */
  target?: string
  /** The risk the step really carries. */
  risk: RiskClass
  /** Why the step is there, when the step says. */
  why?: string
  /**
   * The same sentence in Thai ✅ ✅ — when the room's catalogue has one ✅ ✅.
   *
   * **Absent when it does not** ✅ ✅ ⇒ and then the step's own English
   * stands alone ✅ ✅ ⇒ which is **true** ✅ ✅ ⇒ and it happens when the
   * **model** wrote the plan ✅ ✅ ⇒ because the model's words are the
   * **model's** ✅ ✅ ⇒ and a plan the room cannot translate must not be
   * **guessed at** ✅ ✅ ⚠️ ✅.
   */
  whyTh?: string
  /**
   * A note the step needs in order to be read honestly — e.g. that the text it
   * types is not shown here.
   */
  note?: string
}

/** One check, as the person approving the plan sees it. */
export type PreparedCheck = {
  /** The check's index in the plan's list. */
  index: number
  /** What kind of check it is. */
  kind: PlanCheckKind
  /**
   * Whether a failure of this check is the target contradicting itself
   * (`rule`) or the target differing from something the plan wrote down
   * (`value`). The strength is a property of the kind, in code — a plan
   * cannot promote its own guess into a confirmed bug.
   */
  strength: 'rule' | 'value'
  /** What the check says, in words. */
  says: string
  /** The step the check is about, when it is about one step. */
  step?: number
}

/**
 * The item the run carries, as a person is shown it before they approve.
 *
 * **The item's own words**, and nothing about the family that drops it (D-072
 * §5): the boundary is the line the item stays inside, and it is what the
 * person is asked to accept.
 */
export type PreparedItem = {
  /** The item's id. */
  id: string
  /** The item's name. */
  name: string
  /** What the item gives — or, when the arena will not use that effect, why. */
  gives: string
  /** What the item does **not** do. */
  boundary: string
}

/** The plan, ready to be shown and approved. */
export type PreparedPlan = {
  /** The plan's id — the handle the confirmation comes back with. */
  id: string
  /** Which mission the plan is for. */
  missionId: string
  /** Where the plan came from (rule 8). */
  plannerMode: PlannerMode
  /** When the plan was prepared, in milliseconds since the epoch. */
  preparedAt: number
  /** The digest of the plan — what the approval is bound to. */
  digest: string
  /** Where the run will go. */
  origin: string
  /** Whether the plan can change the target's state at all. */
  readOnly: boolean
  /** How many steps of each risk the plan has. */
  risk: RiskSummary
  /** The steps. */
  steps: PreparedStep[]
  /** The checks the plan expects to make. */
  checks: PreparedCheck[]
  /**
   * The item the run carries, when it carries one (M9-T14, D-073 §3, D-100).
   *
   * A person approves the plan **with** the item, so the item has to be
   * visible here — and it is **inside the digest**, so what is shown is what
   * the approval covers.
   */
  item?: PreparedItem
}

/** One step of a run, as the arena shows it afterwards. */
export type RunStepSummary = {
  /** The step's index. */
  index: number
  /** The action's type. */
  action: string
  /**
   * The same word in Thai ✅ ✅ — when the room knows the kind ✅ ✅ ⇒ and a
   * row may hold a kind from a newer build ✅ ✅ ⇒ so it may be **absent**
   * ✅ ✅ ⇒ and then the kind's own English stands alone ✅ ✅ ⇒ which is
   * **true** ✅ ✅.
   */
  actionTh?: string
  /** What the step acted on. */
  target?: string
  /** Whether the action did what it was asked to do. */
  status: 'ok' | 'failed'
  /** Why it failed, when it failed. */
  reason?: string
  /**
   * What the step brought back — the target's own words.
   *
   * Cut to a length that says so: a page can print a lot, and the arena shows
   * a summary. A `fill` never appears here; the text a plan types is not the
   * target's word and not the reader's business (D-036).
   */
  text?: string
  /** Whether the text was cut short. */
  truncated?: boolean
}

/** One check's result, as the arena shows it. */
export type RunCheckSummary = {
  /** The check's index. */
  index: number
  /** What kind of check it was. */
  kind: PlanCheckKind
  /** Whether a failure of it is a rule or a value. */
  strength: 'rule' | 'value'
  /** What it said. */
  says: string
  /** What came of it. */
  verdict: 'pass' | 'fail' | 'inconclusive'
  /** Why it came out that way. */
  reason: string
  /** How many observations the verdict was drawn from. */
  evidenceCount: number
}

/** A run, as the arena shows it afterwards. */
export type RunSummary = {
  /** The run's name. */
  runId: string
  /** Which mission it was for, when it said. */
  missionId?: string
  /**
   * Which agent made the run (M7, D-061).
   *
   * `explorer` or `chaos` — the two agents that act. Absent for a run that
   * belongs to no team: the arena must not guess an agent for it.
   */
  agentRole?: AgentRole
  /** Where the plan came from (rule 8). */
  plannerMode: PlannerMode
  /** Where the run got to. */
  status: RunStatus
  /** Why the run stopped. */
  stopReason: string
  /** Why the run stopped, in words. */
  stopDetail: string
  /** How many actions the run performed. */
  actionsUsed: number
  /** How many actions the run was allowed. */
  maxActions: number
  /** How long the run took, in milliseconds. */
  elapsedMs: number
  /** What the verification stage found. */
  outcome: 'no_finding' | 'finding' | 'inconclusive'
  /**
   * The classification, when there is one.
   *
   * Absent for a run that found nothing: the vocabulary of §6 stage 5 is a
   * vocabulary of failures, and a run that found no failure has nothing to
   * classify.
   */
  classification?: string
  /** One sentence a report can quote. */
  summary: string
  /** What each check came to. */
  checks: RunCheckSummary[]
  /** What the run did, step by step. */
  steps: RunStepSummary[]
  /** What the evidence store was told. */
  evidence: {
    plan: { saved: boolean; path?: string; reason?: string }
    verification: { saved: boolean; path?: string; reason?: string }
    logged: number
    refused: number
    /**
     * The artefacts the store holds for this run — where they are, not what is
     * in them.
     *
     * The panel needs to point at the evidence it is showing, and the
     * artefacts stay on disk under the store's quota (D-036), so the run
     * carries their **paths**. A file that is not there is not evidence, so a
     * path is a pointer and not a promise.
     */
    items?: { kind: string; path: string }[]
  }
  /**
   * Whether the run's records were written down (M5).
   *
   * Absent when the arena was not asked to write them. Present when it was:
   * `saved` says whether they were, and `reason` says why not — a run whose
   * records could not be written has to say so rather than let the reader
   * look for a report that is not there.
   */
  persisted?: {
    /** Whether the records were written. */
    saved: boolean
    /** Why they were not, when they were not. */
    reason?: string
  }
  /**
   * What the **bound** did (D-143).
   *
   * The arena keeps the newest runs of each person and prunes the rest, so
   * the database cannot grow without end. Absent when the arena was not asked
   * to prune — and present when it was, even if it pruned nothing, because a
   * prune that could not run must say so rather than be quietly forgotten.
   */
  retention?: RetentionOutcome
  /**
   * What the secret-leak scan found (M3-T7).
   *
   * Absent when the run kept no evidence, so there was nothing to scan. A
   * finding names **which** secret and **where** — never the secret itself.
   */
  leakScan?: {
    /** Whether the scan could be done at all. */
    ok: boolean
    /** How many secrets were watched for. */
    watched: number
    /** What turned up. */
    findings: { place: string; secret: string; occurrences: number }[]
    /** Why the scan could not be done, when it could not be done. */
    reason?: string
  }
}

/** How much of a step's own words the arena shows. */
export const RUN_TEXT_LIMIT = 200

/**
 * The plan, as a person is shown it.
 *
 * The `id` and the `digest` come from the caller: the id is the handle the
 * approval comes back with, and the digest is what the approval is bound to
 * (D-035). Both are facts about *this* preparation, not about the plan.
 */
export function describePlanForApproval(
  plan: TestPlan,
  facts: { id: string; digest: string; preparedAt: number; plannerMode: PlannerMode },
): PreparedPlan {
  return {
    id: facts.id,
    missionId: plan.missionId,
    plannerMode: facts.plannerMode,
    preparedAt: facts.preparedAt,
    digest: facts.digest,
    origin: plan.target.origin,
    readOnly: summariseRisk(plan).write === 0 && summariseRisk(plan).destructive === 0,
    risk: summariseRisk(plan),
    steps: plan.steps.map((step, index) => ({
      index,
      action: step.action.type,
      ...describeActionTarget(step.action),
      risk: effectiveRisk(step),
      ...(step.why === undefined ? {} : { why: step.why }),
      // **The Thai, when the room's catalogue has one** ✅ ✅ ⇒ and the
      // **action kind's** own name ✅ ✅ ⇒ which the room's vocabulary holds
      // ✅ ✅ ⇒ in both languages ✅ ✅.
      ...(step.why === undefined || whyTh(step.why) === undefined
        ? {}
        : { whyTh: whyTh(step.why) as string }),
      actionTh: ACTION_KIND_WORDS[step.action.type].th,
    })),
    checks: plan.checks.map((check, index) => describeCheckForApproval(check, index)),
    ...describeItemForApproval(plan),
  }
}

/**
 * The item the plan carries, as the person approving it sees it.
 *
 * **Nothing when the plan carries no item** — and nothing when the plan names
 * an item this build does not know. A plan is written down by the server and
 * a row may hold a value this version of the code does not know, so the view
 * shows what it can and says nothing about what it cannot (the same rule the
 * records follow: a reader that hid history would be a reader that lied).
 */
function describeItemForApproval(plan: TestPlan): { item?: PreparedItem } {
  if (plan.itemId === undefined) return {}

  const known = publicItem(plan.itemId)
  if (known === undefined) return {}

  return {
    item: {
      id: known.id,
      name: known.nameEn,
      gives: itemGives(known).en,
      boundary: known.boundary.en,
    },
  }
}

/** One check, as a person is shown it. */
export function describeCheckForApproval(check: PlanCheck, index: number): PreparedCheck {
  return {
    index,
    kind: check.kind,
    strength: checkStrength(check),
    says: describeCheck(check),
    ...(check.kind === 'amounts_match' ? {} : { step: check.step }),
  }
}

/**
 * What a step acts on, and what it does not show.
 *
 * A `fill` names its field and says that the text is not shown; a `read_source`
 * names its needle, because a needle is what to look for and not a secret.
 */
export function describeActionTarget(action: Action): {
  target?: string
  note?: string
} {
  switch (action.type) {
    case 'navigate':
      return { target: String(action.url ?? '') }
    case 'click':
    case 'read_text':
    case 'select':
      return { target: String(action.selector ?? '') }
    case 'fill':
      return {
        target: String(action.selector ?? ''),
        note: 'the text this step types is not shown here, and is never written down',
      }
    case 'wait_for':
      return action.selector === undefined
        ? { target: 'a fixed wait' }
        : { target: String(action.selector) }
    case 'screenshot':
      return { target: action.label === undefined ? 'a picture' : String(action.label) }
    default:
      return {}
  }
}
