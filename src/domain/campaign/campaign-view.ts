import type { RoomCopy } from '@/domain/arena/room-copy'
import { summariseRisk, type RiskSummary } from '@/domain/plans/plan'
import { ACTION_KIND_WORDS, whyTh } from '@/domain/plans/plan-words'
import type { CampaignState } from '@/domain/campaign/campaign'
import type { Lead, Look } from '@/domain/campaign/leads'
import {
  probeFactsFromPlan,
  recommendMarketProbe,
  type MarketProbeFacts,
} from '@/domain/campaign/market-recommendation'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

/**
 * The campaign, as the browser is shown it.
 *
 * One shape, built in one place, so the **route** and the **page** cannot
 * disagree: the route answers the browser's question with it, and the page
 * renders it. If there were two builders, a number could differ between the
 * JSON the page fetched and the HTML the page rendered — and a player who
 * reads both would be looking at two campaigns.
 *
 * ## What the view holds
 *
 * - **The hunt's own facts** — the pool, the shields, the waves, the clues —
 *   which are computed from the stored rows by `buildCampaignState`.
 * - **The market** — the probes on sale for the current raid, with their real
 *   price, their real risk and their real reasons. This is a fact about the
 *   **catalogue**, not about the rows.
 * - **The cards** — the failed checks a player may prove again.
 *
 * ## What the view never holds
 *
 * **The answer key.** A lead's `aimsAt` — the defect it is aimed at — is not
 * in this view, and never reaches the browser (D-023 rule 3). The market shows
 * what a probe *looks at*; the defect it hunts for is the player's job to
 * find.
 *
 * The view is pure: it takes the state, the cards and the catalogue and
 * returns plain data. It opens no database, no file and no browser.
 */

/** One probe on sale. */
export type CampaignMarketLead = {
  /** The lead's own name. */
  id: string
  /** The raid the lead belongs to. */
  missionId: string
  /** What the lead is called, in English. */
  titleEn: string
  /** What the lead is called, in Thai. */
  titleTh: string
  /** What the lead does, in English. */
  saysEn: string
  /** What the lead does, in Thai. */
  saysTh: string
  /** How many actions the lead costs. */
  cost: number
  /** Whether the lead can change the target's state at all. */
  readOnly: boolean
  /** How many steps of each risk the lead carries. */
  risk: RiskSummary
  /**
   * Why the lead does what it does — the steps' own reasons, in order.
   *
   * These are the plan's words, and they are the answer to *"why should I
   * spend twelve actions on this?"*. A probe that says only *"look at the
   * basket"* would leave the player with nothing to weigh.
   *
   * **Each reason carries the room's Thai** ✅ ✅ — the catalogue's own
   * catalogue is translated ✅ ✅ (D-173 ✅ ✅) ⇒ so a Thai reader weighs the
   * same reasons ✅ ✅ ⇒ and **absent** ✅ ✅ means the catalogue has no Thai
   * for this one ✅ ✅ ⇒ and the reason's **own English** stands alone ✅ ✅ ⇒
   * which is true ✅ ✅ ⇒ and never a **guess** ✅ ✅ ⚠️ ✅.
   */
  reasons: readonly {
    /** The plan's own sentence, in English. */
    readonly en: string
    /** The room's Thai for it — absent when the catalogue has none. */
    readonly th?: string
  }[]
}

/** One quick look. */
export type CampaignLookView = {
  id: string
  missionId: string
  titleEn: string
  titleTh: string
  saysEn: string
  saysTh: string
  /** How many actions the look costs. */
  cost: number
  /** Whether the look can change the target's state at all. */
  readOnly: boolean
  /**
   * What the look will **do** — the plan's own steps.
   *
   * **Shown before the click, because the click IS the approval** (M10-T8,
   * GAME.md §8 ข้อ G — the PM's answer: *"one click, and the button says what
   * is going to happen first"*). A one-click approval that did not show the
   * plan would be an approval of something the player never read — so the
   * plan's steps are on the card, and they are the **plan's own** steps, not
   * a copy somebody could drift from.
   */
  steps: readonly {
    readonly action: string
    readonly actionTh?: string
    readonly target?: string
    readonly why?: string
    readonly whyTh?: string
  }[]
  /**
   * How many checks the look carries.
   *
   * **Zero** ✅ ✅ — a look claims nothing (D-125 ✅ ✅), so it can never
   * become a finding ✅ ✅ — and the card says so ✅ ✅, because a player who
   * pressed a button and got a finding would be right to be surprised ✅ ✅.
   */
  checks: number
}

/**
 * One card: a failed check a player may prove again.
 *
 * A card is a **question**, not a finding. It names the run that raised it,
 * the check within that run, and what the check was about.
 */
export type CampaignCard = {
  /** The run that raised it. */
  runId: string
  /** The raid the run belonged to. */
  raidId?: string
  /** The lead that was bought, when the run came from the market. */
  leadId?: string
  /** The check's place in the plan, counted from zero. */
  checkIndex: number
  /** What kind of check it was. */
  kind: string
  /** `rule` or `value`. */
  strength: string
  /** What the check was about, when the row says. */
  says?: string
  /** What the check found. */
  reason: string
  /**
   * The **headline** of what the check found ✅ ✅ — the target's own words,
   * up to the point where the technical detail begins ✅ ✅.
   *
   * **The same words, shorter** ✅ ✅ — nothing is rewritten ✅ ✅, only cut ✅
   * ✅ ⚠️ ✅ ⇒ the **whole** reason ✅ ✅ is still on the hunt ✅ ✅ (behind a
   * disclosure ✅ ✅) and in the **run's report** ✅ ✅ ⇒ this is a **shorter
   * way to read** ✅ ✅, never a **different answer** ✅ ✅ ⚠️ ✅ ✅.
   */
  reasonHeadline: string
  /**
   * Who approved the run that raised this finding.
   *
   * That person is the one who may reject it — the one who owns the first
   * word about it — and their name is already in the rows.
   */
  raisedBy?: string
}

/**
 * One card, as the browser is shown it.
 */
export type CampaignCardView = CampaignCard & {
  /** The run that raised it. */
  runId: string
  /** The raid the run belonged to. */
  raidId?: string
  /** The lead that was bought, when the run came from the market. */
  leadId?: string
  /** The check's place in the plan, counted from zero. */
  checkIndex: number
  /** What kind of check it was. */
  kind: string
  /** `rule` or `value`. */
  strength: string
  /** What the check was about, when the row says. */
  says?: string
  /** What the check found. */
  reason: string
  /**
   * May this card be proved again?
   *
   * A card whose run came from the market names its lead, and the catalogue
   * can rebuild that lead's plan — so it can be proved. A run that did not
   * come from the market names no lead, and the arena does not keep the plan
   * (the text a plan types is never written down — D-036), so it cannot be
   * rebuilt. The page says so rather than offering a button that cannot work.
   */
  canProveAgain: boolean
  /**
   * How the finding stands with a person (M4-T4).
   *
   * `needs_review` — a suspected defect, waiting for somebody to look at it.
   * `verified` — confirmed, either because the target contradicted itself
   * (a failed **rule**) or because a person confirmed it after a proof.
   * `rejected` — a person looked at it and said it is not a bug.
   */
  reviewStatus?: string
  /** The run that proved it again, when there is one. */
  proofRunId?: string
  /** What the proof found — `fail` when it reproduced. */
  proofVerdict?: string
  /** Who approved the proof's plan — the person who may conclude it. */
  proofApprovedBy?: string
  /** Who approved the run that raised the finding — the person who may reject it. */
  raisedBy?: string
  /**
   * May a person confirm this finding now?
   *
   * The evidence is judged by the same rule the accept action uses
   * (`src/domain/campaign/accept-finding.ts`), so a card never offers a
   * button that would be refused.
   */
  canConfirm: boolean
  /**
   * Why it cannot be confirmed, when it cannot.
   *
   * **Both languages** ✅ ✅ — the room draws one language at a time ✅ ✅
   * (D-159 ✅ ✅) ⇒ a card that showed only the English ✅ ✅ ⚠️ ✅ would
   * show a Thai player a sentence they cannot read ✅ ✅ ⚠️ ✅.
   */
  whyNot?: RoomCopy
  /** May a person reject this finding? */
  canReject: boolean
}

/** The whole campaign, as the browser is shown it. */
export type CampaignView = {
  /** The campaign's own name. */
  id: string
  /** The name the player gave it. */
  name: string
  /** When the hunt began. */
  startedAt: number
  /** When it ended, when it has. */
  completedAt?: number
  /** The pool. */
  budget: CampaignState['budget']
  /** The boss: how many shields, and how many are broken. */
  boss: CampaignState['boss']
  /** The shields, in the order the raids come. */
  shields: CampaignState['shields']
  /** The waves, oldest first. */
  waves: CampaignState['waves']
  /** The raid the campaign is on. */
  currentRaid?: string
  /** The raids the campaign has not entered yet. */
  untouched: readonly string[]
  /** How many findings the campaign produced. */
  findings: number
  /** How many bug reports were filed. */
  reports: number
  /** The clues the campaign has given up. */
  clues: CampaignState['clues']
  /** Is the hunt over? */
  complete: boolean
  /** The raids, in the order the campaign takes them. */
  raids: readonly string[]
  /** The probes on sale for the current raid. */
  market: readonly CampaignMarketLead[]
  /** The quick looks for the current raid. */
  looks: readonly CampaignLookView[]
  /**
   * The probe the market recommends, and the one line of why.
   *
   * **Absent when the market has nothing to compare** ✅ ✅ — an empty
   * market ✅ ✅, a market of one ✅ ✅, or a market whose probes do not say
   * how many checks they carry ✅ ✅ — and a market with no opinion says
   * none ✅ ✅ (a badge that named a probe the market cannot weigh would be
   * an opinion the market does not have ✅ ✅).
   *
   * **It is a recommendation, never a choice** ✅ ✅ — every probe on sale
   * keeps its own button ✅ ✅, and this says which one the market would
   * pick ✅ ✅ (GAME.md §8 ข้อ J ✅ ✅).
   */
  recommendation?: {
    /** The probe's own id. */
    leadId: string
    /** The reason, in both languages. */
    reason: { readonly en: string; readonly th: string }
  }
  /** The cards — the failed checks a player may prove again. */
  cards: readonly CampaignCardView[]
}

/**
 * The view, from the state, the cards and the catalogue.
 *
 * The **market is the current raid's market**: a probe for a raid the
 * campaign has not reached is not for sale yet, and a probe for a raid whose
 * shield is already broken is not for sale either — the player has what that
 * raid was for.
 */
export function buildCampaignView(input: {
  state: CampaignState
  cards: readonly CampaignCardView[]
  leads: readonly Lead[]
  looks: readonly Look[]
  raids: readonly string[]
  target: TargetDeclaration
}): CampaignView {
  const { state } = input
  const raid = state.currentRaid

  const market =
    raid === undefined
      ? []
      : input.leads
          .filter((lead) => lead.missionId === raid)
          .map((lead) => describeMarketLead(lead, input.target))

  const looks =
    raid === undefined
      ? []
      : input.looks
          .filter((look) => look.missionId === raid)
          .map((look) => {
            const plan = look.build(input.target)
            return {
              id: look.id,
              missionId: look.missionId,
              titleEn: look.titleEn,
              titleTh: look.titleTh,
              saysEn: look.saysEn,
              saysTh: look.saysTh,
              cost: plan.steps.length,
              readOnly: summariseRisk(plan).write === 0 && summariseRisk(plan).destructive === 0,
              // **The plan's own steps** ✅ ✅ — the click approves them, so
              // they are shown first ✅ ✅ (GAME.md §8 ข้อ G ✅ ✅).
              steps: plan.steps.map((step) => ({
                action: step.action.type,
                // **The action kind's own name** ✅ ✅ — in the room's
                // vocabulary ✅ ✅ ⇒ in both languages ✅ ✅.
                actionTh: ACTION_KIND_WORDS[step.action.type].th,
                ...(step.action.type === 'navigate' ? { target: step.action.url } : {}),
                ...(step.why === undefined ? {} : { why: step.why }),
                // **The why's Thai** ✅ ✅ — when the room's catalogue has one
                // ✅ ✅ ⇒ and **not** otherwise ✅ ✅ ⇒ because a plan the
                // room cannot translate must not be **guessed at** ✅ ✅ ⚠️ ✅.
                ...(step.why === undefined || whyTh(step.why) === undefined
                  ? {}
                  : { whyTh: whyTh(step.why) as string }),
              })),
              // **And how many checks it carries** ✅ ✅ — a look claims
              // nothing ✅ ✅ (D-125 ✅ ✅), so this is zero ✅ ✅.
              checks: plan.checks.length,
            }
          })

  // **The market's advice** ✅ ✅ — one probe out of the ones on sale ✅ ✅,
  // and the one line of why ✅ ✅. The advice is **weighed from facts the
  // market really has** ✅ ✅ — how many checks a probe carries ✅ ✅ and how
  // strong a failure of it would be ✅ ✅ (a property of the check's **kind**
  // ✅ ✅, D-041 ✅ ✅) — and **never from the answer key** ✅ ✅ (the defect a
  // probe is aimed at is not in this view ✅ ✅, D-023 rule 3 ✅ ✅).
  const recommendation = recommendMarketProbe(
    raid === undefined
      ? []
      : input.leads
          .filter((lead) => lead.missionId === raid)
          .map((lead) => weighable(lead, input.target)),
  )

  return {
    id: state.id,
    name: state.name,
    startedAt: state.startedAt,
    ...(state.completedAt === undefined ? {} : { completedAt: state.completedAt }),
    budget: state.budget,
    boss: state.boss,
    shields: state.shields,
    waves: state.waves,
    ...(state.currentRaid === undefined ? {} : { currentRaid: state.currentRaid }),
    untouched: state.untouched,
    findings: state.findings,
    reports: state.reports,
    clues: state.clues,
    complete: state.complete,
    raids: input.raids,
    market,
    looks,
    cards: input.cards,
    ...(recommendation === undefined ? {} : { recommendation }),
  }
}

/**
 * One probe on sale, in the facts the recommendation weighs.
 *
 * **The plan is the probe's own** ✅ ✅ — the same plan that would run ✅ ✅ —
 * so the count of checks and the strength of them are the probe's own
 * numbers ✅ ✅, not a copy somebody could drift from ✅ ✅.
 */
function weighable(lead: Lead, target: TargetDeclaration): MarketProbeFacts {
  const plan = lead.build(target)

  return {
    id: lead.id,
    titleEn: lead.titleEn,
    titleTh: lead.titleTh,
    cost: plan.steps.length,
    ...probeFactsFromPlan(plan),
  }
}

/**
 * One probe on sale, with its real price, its real risk and its real
 * reasons.
 *
 * The price is the plan's own step count — the number of actions the run
 * will be allowed — and the risk and the reasons come from the same plan, so
 * what the market shows is what would run.
 */
function describeMarketLead(
  lead: Lead,
  target: TargetDeclaration,
): CampaignMarketLead {
  const plan = lead.build(target)

  return {
    id: lead.id,
    missionId: lead.missionId,
    titleEn: lead.titleEn,
    titleTh: lead.titleTh,
    saysEn: lead.saysEn,
    saysTh: lead.saysTh,
    cost: plan.steps.length,
    readOnly: summariseRisk(plan).write === 0 && summariseRisk(plan).destructive === 0,
    risk: summariseRisk(plan),
    reasons: plan.steps
      .map((step) => step.why)
      .filter((why): why is string => why !== undefined && why !== '')
      .map((why) => ({ en: why, th: whyTh(why) })),
  }
}
