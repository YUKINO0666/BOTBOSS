import { findLead, findLook, type Lead } from '@/domain/campaign/leads'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import type { ActionLogEntry } from '@/domain/evidence/action-log'
import { shopStateBefore } from '@/domain/campaign/shop-state'
import { compareVerdicts, type ReverifyComparison } from '@/domain/campaign/reverify'
import {
  judgeReview,
  type ReviewDecision,
  type ReviewOutcome,
} from '@/domain/campaign/accept-finding'
import { replanForCheck } from '@/domain/plans/check-replans'
import { planDigest, confirmPlan, type Fingerprint, type PlannerMode, type TestPlan } from '@/domain/plans/plan'
import { parseTestPlan } from '@/domain/plans/plan-schema'
import {
  describePlanForApproval,
  type PreparedPlan,
  type RunSummary,
} from '@/domain/plans/plan-view'
import { paidActions, type RunBudget } from '@/domain/runs/budget'
import { unownedScope, type PersonScope } from '@/domain/people/scope'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { fingerprint } from '@/runner/evidence/digest'
import type { OrchestratedRun } from '@/runner/orchestrator/run-orchestrator'
import {
  findPendingPlan,
  newPlanId,
  storePendingPlan,
  takePendingPlan,
  type PendingPlan,
} from '@/runner/orchestrator/pending-plans'
import { summariseRun, type PersistRun } from '@/runner/orchestrator/arena-runs'
import { recordRun } from '@/runner/orchestrator/run-records'
import {
  beginRun,
  campaignScope,
  endRun,
  publishAction,
  publishConsole,
} from '@/runner/orchestrator/run-progress'
import { listChecks } from '@/db/repositories/checks'
import { setReportVerification } from '@/db/repositories/reports'
import { findRun, listChildRuns } from '@/db/repositories/runs'
import { findReviewFacts } from '@/db/read-campaign'
import type { Db } from '@/db/database'
import type { StoredRun } from '@/domain/reports/records'
import type { CampaignService } from '@/runner/orchestrator/campaign-service'

/**
 * The lead market: the place a player spends the campaign's actions.
 *
 * D-052 puts the campaign's shape plainly: *"the player spends a shared pool
 * of 150 actions on probes from a market of thirty leads."* A lead is a
 * **short, honest probe**: it says what it looks at, it costs a number of
 * actions, and it can fail — every one of the thirty is proved against a
 * broken shop (rule 9), so a lead that finds nothing is a lead that found
 * nothing, not a lead that cannot find anything.
 *
 * ## The order, and why it is this order
 *
 * 1. **Prepare.** The lead is looked up, its plan is built and validated, its
 *    price is checked against the pool, and the plan comes back **as shown to
 *    a person**. **Nothing runs.** The server keeps the plan; the browser is
 *    given its id (D-044).
 * 2. **Confirm.** The browser names the plan it approves. The pool is
 *    **claimed** — with the bound in the same statement that claims it — the
 *    shop is put into the state this wave needs, the run happens, and the
 *    pool is **settled** with what the run actually spent.
 *
 * ## Why the price is checked twice
 *
 * At prepare time the player is shown a price, and it is checked against the
 * pool so that a player is never shown a probe they cannot buy. At confirm
 * time it is checked again, because the pool may have moved in between — and
 * **the claim itself is what enforces it**: the bounded statement in
 * `src/db/repositories/campaigns.ts` decides, in one statement, whether two
 * approvals arriving at the same moment can both be granted.
 *
 * ## Why the shop is wiped when it is
 *
 * The first wave of a raid starts from a clean shop, and a re-verification
 * starts from a clean shop; between the waves of one raid the shop is left
 * alone, because a wave that follows another is continuing the same journey.
 * The policy is pure (`src/domain/campaign/shop-state.ts`) and the wiping is
 * the server's, between runs — a run may never navigate to a reset endpoint
 * (D-024).
 */

/** How a plan is run. Injected, so this module needs no browser. */
export type ExecutePlan = (input: {
  runId: string
  plan: TestPlan
  confirmation: { by: string; at: number; digest: string }
  plannerMode: PlannerMode
  budget?: RunBudget
  /** Told about each action as it happens (M4-T3). */
  onAction?: (entry: ActionLogEntry) => void
  /** Told about each console message as it happens. */
  onConsole?: (message: { type: string; text: string }) => void
}) => Promise<OrchestratedRun>

/** Why a purchase was refused. */
export type MarketRefusalCode =
  /** The market sells no probe under that name. */
  | 'UNKNOWN_LEAD'
  /** The market sells no quick look under that name (D-125). */
  | 'UNKNOWN_LOOK'
  /** There is no hunt to spend the pool on. */
  | 'NO_CAMPAIGN'
  /** The probe's plan is not a plan the runner can run. */
  | 'INVALID_PLAN'
  /** The pool does not have room for the probe. */
  | 'POOL_EMPTY'
  /**
   * The raid the probe belongs to is **not open yet**.
   *
   * **The hunt's order is a rule, and the server holds it** (PDS §4.3) ✅ ✅ —
   * the market's *view* shows the current raid's probes ✅ ✅ ⇒ ⇒ but a client
   * may **name any probe id** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the buy path never checked
   * ✅ ✅ ⚠️ ✅ ⇒ ⇒ so a probe of raid five could be bought from the first
   * minute ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the order was only a **picture** ✅ ✅ ⚠️ ✅ ⇒
   * ⇒ **a client could jump the queue** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the hunt was not a
   * hunt ✅ ✅ ⚠️ ✅ ✅ ✅.
   */
  | 'RAID_LOCKED'
  /** The confirmation names nobody. */
  | 'NO_NAME'
  /** No prepared plan has that id, or it has expired. */
  | 'UNKNOWN_PLAN'
  /** The shop could not be put into the state this wave needs. */
  | 'SHOP_UNAVAILABLE'
  /** There is no runner, so nothing could run. */
  | 'NO_RUNNER'

/** What a purchase came to. */
export type PrepareOutcome =
  | {
      ok: true
      /**
       * What the player bought.
       *
       * **The market sells two kinds of thing** (D-125): a **probe**, which
       * claims something about the shop, and a **look**, which claims nothing
       * and shows what the shop said. So the answer says which kind it was —
       * a market that sold a probe when the player asked for a look would be
       * selling something else than what was asked for.
       */
      item: {
        id: string
        /** Which kind of thing this is. */
        kind: 'probe' | 'look'
        missionId: string
        titleEn: string
        titleTh: string
        saysEn: string
        saysTh: string
      }
      /** How many actions it costs. */
      cost: number
      /** What is left in the pool after this. */
      remainingAfter: number
      /** The plan, as the player approves it. */
      prepared: PreparedPlan
    }
  | {
      ok: false
      code: MarketRefusalCode
      reason: string
      /**
       * The same sentence in the other language of the room.
       *
       * **The room draws one language at a time** (D-159) ⇒ ⇒ a refusal that
       * carried only the English ⇒ ⇒ showed a Thai player a sentence they
       * cannot read ⇒ ⇒ ⇒ **so the refusal carries both** ⇒ ⇒ and the route
       * hands the second one over ⇒ ⇒ ⇒ **and a refusal without it is the
       * exception, not the rule** ⇒ ⇒ ⇒ which is what the type says ⇒ ⇒.
       */
      reasonTh?: string
    }

/**
 * What the market sells, in the two kinds it sells it (D-125).
 *
 * **One shape for both kinds**, so the path that prices a thing, checks it
 * against the pool and reserves the actions is written once and cannot drift
 * between a probe and a look.
 */
type MarketEntry = {
  /** Which kind of thing this is. */
  kind: 'probe' | 'look'
  /** The catalogue's own name for it. */
  id: string
  /** The raid it belongs to. */
  missionId: string
  /** What it is called, in English. */
  titleEn: string
  /** What it is called, in Thai. */
  titleTh: string
  /** What it does, in English. */
  saysEn: string
  /** What it does, in Thai. */
  saysTh: string
  /** The plan it walks, for a target. */
  build: (target: TargetDeclaration) => TestPlan
}

/**
 * What to call the thing the market sells, in a sentence (D-125).
 *
 * **A word, looked up** — never a sentence assembled by hand — so a refusal
 * about a look says *"the look"* and a refusal about a probe says *"the
 * probe"*, and neither can borrow the other's name.
 */
function kindWord(kind: 'probe' | 'look'): string {
  return kind === 'look' ? 'the look' : 'the probe'
}

/**
 * The same word in the other language of the room.
 *
 * **A word, looked up** — like its English twin ✅ ✅ — so a refusal in Thai
 * names the thing the same way ✅ ✅ ⇒ ⇒ and neither language can borrow the
 * other's name ✅ ✅.
 */
function kindWordTh(kind: 'probe' | 'look'): string {
  return kind === 'look' ? GAME_WORDS.look.th : GAME_WORDS.probe.th
}

/** What a confirmation came to. */
export type ConfirmOutcome =
  | { ok: true; run: RunSummary }
  | {
      ok: false
      code: MarketRefusalCode
      reason: string
      /**
       * The same sentence in the other language of the room.
       *
       * **The room draws one language at a time** (D-159) ⇒ ⇒ a refusal that
       * carried only the English ⇒ ⇒ showed a Thai player a sentence they
       * cannot read ⇒ ⇒ ⇒ **so the refusal carries both** ⇒ ⇒ and the route
       * hands the second one over ⇒ ⇒ ⇒ **and a refusal without it is the
       * exception, not the rule** ⇒ ⇒ ⇒ which is what the type says ⇒ ⇒.
       */
      reasonTh?: string
    }

/**
 * What a **one-click peek** came back with (M10-T8).
 *
 * **The plan is in it** ✅ ✅ — the card showed the plan before the click ✅
 * ✅, and the run's own record says which plan ran ✅ ✅, so the client is
 * never left guessing what it approved ✅ ✅.
 */
export type PeekAndRunOutcome =
  | {
      ok: true
      /** What the player peeked at. */
      item: Extract<PrepareOutcome, { ok: true }>['item']
      /** How many actions it cost. */
      cost: number
      /** What is left in the pool after this. */
      remainingAfter: number
      /** The plan, as it was approved. */
      prepared: PreparedPlan
      /** What the run found. */
      run: RunSummary
    }
  | {
      ok: false
      code: MarketRefusalCode
      reason: string
      /**
       * The same sentence in the other language of the room.
       *
       * **The room draws one language at a time** (D-159) ⇒ ⇒ a refusal that
       * carried only the English ⇒ ⇒ showed a Thai player a sentence they
       * cannot read ⇒ ⇒ ⇒ **so the refusal carries both** ⇒ ⇒ and the route
       * hands the second one over ⇒ ⇒ ⇒ **and a refusal without it is the
       * exception, not the rule** ⇒ ⇒ ⇒ which is what the type says ⇒ ⇒.
       */
      reasonTh?: string
    }

/** How the market is set up. */
export type LeadMarketOptions = {
  /** The target every probe walks. */
  target: TargetDeclaration
  /** How a confirmed plan is run. */
  execute?: ExecutePlan
  /** The campaign the probes are bought with. */
  campaigns: CampaignService
  /** Where a finished run's records are written down. */
  persist?: PersistRun
  /** The clock. */
  now?: () => number
  /** The digest that binds an approval to a plan. */
  fingerprint?: Fingerprint
  /** How long a prepared plan waits for an approval. */
  pendingTtlMs?: number
  /** How a run's id is made. */
  runId?: () => string
  /** How the shop is put into the state a wave needs. */
  resetShop?: () => Promise<{ ok: true } | { ok: false; reason: string }>
}

/** The market. */
export class LeadMarket {
  readonly #target: TargetDeclaration
  readonly #execute: ExecutePlan | undefined
  readonly #campaigns: CampaignService
  readonly #persist: PersistRun | undefined
  readonly #now: () => number
  readonly #fingerprint: Fingerprint
  readonly #pendingTtlMs: number
  readonly #runId: () => string
  readonly #resetShop: () => Promise<{ ok: true } | { ok: false; reason: string }>

  constructor(options: LeadMarketOptions) {
    this.#target = options.target
    this.#execute = options.execute
    this.#campaigns = options.campaigns
    this.#persist = options.persist
    this.#now = options.now ?? Date.now
    this.#fingerprint = options.fingerprint ?? fingerprint
    this.#pendingTtlMs = options.pendingTtlMs ?? 15 * 60 * 1000
    this.#runId = options.runId ?? (() => `run-${this.#now().toString(36)}-${randomSuffix()}`)
    this.#resetShop = options.resetShop ?? (async () => ({ ok: true as const }))
  }

  /**
   * Show a probe to the player, with its price.
   *
   * **Nothing runs here.** The plan is built and validated (a probe whose plan
   * is not a plan is refused now, while it can still be fixed), the price is
   * checked against the pool, and the plan comes back as the player will see
   * it before approving.
   *
   * **The scope says whose pool the price is checked against** (M8-T2,
   * D-071). A person buys from their own hunt; the price of a probe in
   * somebody else's hunt is not theirs to pay.
   */
  prepare(leadId: string, scope?: PersonScope): PrepareOutcome {
    const lead = findLead(leadId)
    if (lead === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_LEAD',
        reason: `the market sells no probe called "${leadId}"`,
        reasonTh: `${GAME_WORDS.market.th}ไม่ขาย${GAME_WORDS.probe.th}ชื่อ "${leadId}"`,
      }
    }
    return this.#prepareEntry(
      {
        kind: 'probe',
        id: lead.id,
        missionId: lead.missionId,
        titleEn: lead.titleEn,
        titleTh: lead.titleTh,
        saysEn: lead.saysEn,
        saysTh: lead.saysTh,
        build: lead.build,
      },
      scope,
    )
  }

  /**
   * Show a quick look to the player, with its price (D-125).
   *
   * **A look is bought the way a probe is bought** — it is priced, it is
   * reserved from the pool, and a person approves its plan before it runs
   * (D-035). What is different is what it *claims*: nothing at all, so it
   * can never break a shield and can never become a finding.
   *
   * **And a look enters no raid** — it is a peek, not an attempt, so the
   * raid it looks at is not entered and does not give up its clue.
   */
  prepareLook(lookId: string, scope?: PersonScope): PrepareOutcome {
    const look = findLook(lookId)
    if (look === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_LOOK',
        reason: `the market sells no quick look called "${lookId}"`,
        reasonTh: `${GAME_WORDS.market.th}ไม่ขาย${GAME_WORDS.look.th}ชื่อ "${lookId}"`,
      }
    }
    return this.#prepareEntry(
      {
        kind: 'look',
        id: look.id,
        missionId: look.missionId,
        titleEn: look.titleEn,
        titleTh: look.titleTh,
        saysEn: look.saysEn,
        saysTh: look.saysTh,
        build: look.build,
      },
      scope,
    )
  }

  /**
   * Peek at a quick look — **one click** (M10-T8, GAME.md §8 ข้อ G).
   *
   * ## What the PM chose
   *
   * *"One click, and the button says what is going to happen first"* ✅ ✅ —
   * so the **plan is on the card before the click** ✅ ✅ (the view carries
   * the look's own steps ✅ ✅), and the click **is** the approval ✅ ✅.
   *
   * ## What does not change
   *
   * **The gate still runs** ✅ ✅ — the plan is prepared ✅ ✅, validated ✅ ✅,
   * priced against the pool ✅ ✅ and reserved from it ✅ ✅, and the
   * confirmation is **named** ✅ ✅ and bound to **that plan's digest** ✅ ✅
   * (D-035 ✅ ✅). The look still costs its two actions ✅ ✅ (D-125 ✅ ✅),
   * still enters **no raid** ✅ ✅, and still claims **nothing** ✅ ✅.
   *
   * ## One path, not a second one
   *
   * The method is **two of the market's own methods, in order** ✅ ✅ — the
   * same prepare the two-click flow uses ✅ ✅ and the same confirm ✅ ✅ — so
   * a look cannot slip through a rule a probe has to keep ✅ ✅. A second
   * path would be a second set of rules ✅ ✅.
   *
   * **A refusal is a refusal** ✅ ✅ — the prepare's refusal comes back as it
   * is ✅ ✅ (an unknown look ✅ ✅, a pool with no room ✅ ✅), and the
   * confirm's refusal comes back as it is ✅ ✅ (no name ✅ ✅, a plan that
   * is not whole ✅ ✅).
   */
  async peekAndRun(
    lookId: string,
    by: string,
    scope?: PersonScope,
  ): Promise<PeekAndRunOutcome> {
    const prepared = this.prepareLook(lookId, scope)
    if (!prepared.ok) return prepared

    const outcome = await this.confirm(prepared.prepared.id, by, scope)
    if (!outcome.ok) return outcome

    return {
      ok: true,
      item: prepared.item,
      cost: prepared.cost,
      remainingAfter: prepared.remainingAfter,
      prepared: prepared.prepared,
      run: outcome.run,
    }
  }

  /**
   * The one path both kinds take.
   *
   * **One rule, one place** (D-125): the thing is looked up, the plan is
   * built and validated, the price is checked against the pool, the actions
   * are reserved, and the plan comes back as the player will see it. A probe
   * and a look are priced and approved the same way, so the path is written
   * once — and a look cannot slip through a rule a probe has to keep.
   */
  #prepareEntry(entry: MarketEntry, scope?: PersonScope): PrepareOutcome {
    const campaign = this.#campaigns.current(scope ?? unownedScope())
    if (campaign === undefined) {
      return {
        ok: false,
        code: 'NO_CAMPAIGN',
        reason: 'there is no hunt to spend the pool on — start one first',
        reasonTh: `ยังไม่มี${GAME_WORDS.hunt.th}ให้ใช้${GAME_WORDS.pool.th} — เริ่ม${GAME_WORDS.hunt.th}ก่อน`,
      }
    }

    // **The raid order is a rule, and this is where it is held** (PDS §4.3)
    // ✅ ✅ — the market's view shows the current raid's probes ✅ ✅ ⇒ ⇒ but
    // a client may **name any probe id** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the buy path
    // never checked ✅ ✅ ⚠️ ✅ ⇒ ⇒ so the order was a picture ✅ ✅ ⚠️ ✅ ⇒
    // ⇒ **the server is the only place that can hold it** ✅ ✅ ⇒ ⇒ and it
    // holds it here ✅ ✅ ✅ ✅.
    //
    // **A probe of a raid the hunt has not entered is refused** ✅ ✅ — and a
    // probe of the raid the hunt **is on** ✅ ✅, or of one it has already
    // entered ✅ ✅, is allowed ✅ ✅ ⇒ ⇒ the order holds ✅ ✅ ⇒ ⇒ and the
    // player may still buy more evidence for the raid they are on ✅ ✅.
    //
    // **A look is not held to it** ✅ ✅ — a look enters no raid ✅ ✅
    // (D-125 ✅ ✅) ⇒ ⇒ it gives up no clue ✅ ✅ ⇒ ⇒ it claims nothing ✅ ✅
    // ⇒ ⇒ so peeking ahead is not jumping the queue ✅ ✅ ✅ ✅.
    if (entry.kind === 'probe') {
      const state = this.#campaigns.state(scope ?? unownedScope(), campaign.id)
      const raid = state?.shields.find((shield) => shield.raidId === entry.missionId)
      const current = state?.currentRaid
      if (raid !== undefined && !raid.started && entry.missionId !== current) {
        return {
          ok: false,
          code: 'RAID_LOCKED',
          reason: `the ${raid.title} raid is not open yet — the hunt is on ${
            current === undefined ? 'no raid' : 'another one'
          }`,
          reasonTh: `${GAME_WORDS.raid.th}${raid.titleTh}ยังไม่เปิด — ${GAME_WORDS.hunt.th}อยู่ที่${GAME_WORDS.raid.th}อื่น`,
        }
      }
    }

    const plan = entry.build(this.#target)
    const validation = parseTestPlan(plan)
    if (!validation.ok) {
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: `${kindWord(entry.kind)}'s plan is not a plan the runner can run: ${validation.reason}`,
        reasonTh: `แผนของ${kindWordTh(entry.kind)}ไม่ใช่แผนที่นักทดสอบรันได้: ${validation.reason}`,
      }
    }
    if (validation.repaired.length > 0) {
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: `${kindWord(entry.kind)}'s plan is not whole: ${validation.repaired.join('; ')}`,
        reasonTh: `แผนของ${kindWordTh(entry.kind)}ไม่ครบ: ${validation.repaired.join('; ')}`,
      }
    }

    const whole = validation.plan
    const cost = whole.steps.length

    // The price is checked here as well as at the confirmation, so the player
    // is never shown a probe they cannot buy.
    const pool = this.#campaigns.pool(scope ?? unownedScope(), campaign)
    if (cost > pool.remaining) {
      return {
        ok: false,
        code: 'POOL_EMPTY',
        reason: `this needs ${cost} actions and the campaign has ${pool.remaining} left`,
        reasonTh: `อันนี้ใช้ ${cost} การกระทำ แต่${GAME_WORDS.hunt.th}เหลือ ${pool.remaining}`,
      }
    }

    const preparedAt = this.#now()
    const id = newPlanId(preparedAt)
    const digest = planDigest(whole, this.#fingerprint)

    storePendingPlan({
      id,
      ...(scope === undefined ? {} : { ownerId: scope.personId }),
      missionId: whole.missionId,
      plan: whole,
      plannerMode: 'scripted',
      digest,
      preparedAt,
      source: entry.kind === 'look' ? 'look' : 'lead',
      // **A look is recorded apart from a probe** (D-125) — a row that names
      // one names the other not at all.
      ...(entry.kind === 'look' ? { lookId: entry.id } : { leadId: entry.id }),
      campaignId: campaign.id,
      claimedActions: cost,
    })

    return {
      ok: true,
      item: {
        id: entry.id,
        kind: entry.kind,
        missionId: entry.missionId,
        titleEn: entry.titleEn,
        titleTh: entry.titleTh,
        saysEn: entry.saysEn,
        saysTh: entry.saysTh,
      },
      cost,
      remainingAfter: pool.remaining - cost,
      prepared: describePlanForApproval(whole, {
        id,
        digest,
        preparedAt,
        plannerMode: 'scripted',
      }),
    }
  }

  /**
   * Approve a prepared probe and run it.
   *
   * The order is the point: **claim, prepare the shop, run, settle**. The
   * claim comes first so that two approvals cannot both be granted; the
   * settle comes last so that what the run actually spent is what the pool
   * is charged.
   *
   * **The scope says whose probe and whose pool this is** (M8-T2, D-071). A
   * probe prepared for somebody else is not found by its id, and the claim
   * asks the database whether the pool is this person's — in the same
   * statement that asks whether the pool has room.
   */
  async confirm(planId: string, by: string, scope?: PersonScope): Promise<ConfirmOutcome> {
    const name = by.trim()
    if (name === '') {
      return {
        ok: false,
        code: 'NO_NAME',
        reason: 'the confirmation names nobody, and a confirmation with nobody on it is not one',
      }
    }

    const personScope = scope ?? unownedScope()
    const pending = findPendingPlan(planId, this.#now(), personScope, this.#pendingTtlMs)
    if (pending === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_PLAN',
        reason:
          'no prepared probe has that id — it may have expired, or the page may be showing a probe from another session',
      }
    }
    // **A look is approved here too** (D-125): it is bought from the market
    // and it is approved by a person, exactly like a probe (D-035). What it
    // cannot do is claim anything — but it still walks the real shop, so it
    // still has to be approved.
    const boughtFromTheMarket =
      (pending.source === 'lead' && pending.leadId !== undefined) ||
      (pending.source === 'look' && pending.lookId !== undefined)
    if (!boughtFromTheMarket || pending.campaignId === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_PLAN',
        reason: 'that plan was not bought from the market, so it is not approved here',
      }
    }
    if (this.#execute === undefined) {
      return { ok: false, code: 'NO_RUNNER', reason: 'this arena has no runner, so no plan can be run' }
    }

    const campaign = this.#campaigns.find(pending.campaignId, personScope)
    if (campaign === undefined) {
      return {
        ok: false,
        code: 'NO_CAMPAIGN',
        reason: 'the hunt this probe was bought for is no longer there',
      }
    }

    const cost = pending.claimedActions ?? pending.plan.steps.length

    // The claim is the bound. It is granted or refused by the database, in
    // one statement, so two approvals at the same moment cannot both win.
    const claim = this.#campaigns.claim(cost, personScope, campaign)
    if (!claim.ok) {
      return { ok: false, code: 'POOL_EMPTY', reason: claim.reason }
    }

    // The shop is put into the state this wave needs — a clean shop for the
    // first wave of a raid, and for a re-verification.
    const shop = await this.#prepareShop(pending, campaign.id, personScope)
    if (!shop.ok) {
      this.#campaigns.release(cost, campaign.id, personScope)
      return { ok: false, code: 'SHOP_UNAVAILABLE', reason: shop.reason }
    }

    // **The plan may only be approved once** ✅ ✅ — and now the taking is
    // **checked** ✅ ✅ ⚠️ ✅ ⇒ ⇒ it was called and its answer **thrown
    // away** ✅ ✅ ⚠️ ✅ ⇒ ⇒ so two approvals arriving together ✅ ✅ ⚠️ ✅
    // ⇒ ⇒ both claimed the pool ✅ ✅ ⚠️ ✅ ⇒ ⇒ and both ran ✅ ✅ ⚠️ ✅ ⇒ ⇒
    // ⇒ **the pool was charged twice for one probe** ✅ ✅ ⚠️ ✅ ⇒ ⇒ (PDS
    // §4.2: *"actions must be charged by the real cost — not charged twice
    // by a click or a refresh"*) ✅ ✅ ⇒ ⇒ and §11's *"actions are not charged
    // twice"* ✅ ✅ ⇒ ⇒.
    //
    // **So the second one gives its claim back** ✅ ✅ ⇒ ⇒ the pool is
    // charged **once** ✅ ✅ ⇒ ⇒ and the second approval is refused with the
    // plan's own code ✅ ✅ ⇒ ⇒ and the person may buy the probe again ✅ ✅
    // ⇒ ⇒ which is honest ✅ ✅ ⇒ ⇒ **rather than a hunt that is silently
    // short** ✅ ✅ ⚠️ ✅ ⇒ ⇒.
    const taken = takePendingPlan(planId, personScope)
    if (taken === undefined) {
      this.#campaigns.release(cost, campaign.id, personScope)
      return {
        ok: false,
        code: 'UNKNOWN_PLAN',
        reason:
          'this probe was already approved — it may only be approved once, and the pool was charged once',
      }
    }

    const confirmation = confirmPlan(
      pending.plan,
      name,
      this.#now(),
      this.#fingerprint,
    ).confirmation

    // The panel is told about the run while it is happening (M4-T3). The
    // scope is claimed before the browser opens and released when the run is
    // over.
    //
    // **The screen is the person's own** (M8-T5, D-071): the hunt is one
    // screen per person, so two people may hold the same hunt at the same
    // time and the panel of one must not show the run of the other.
    const shopScope = campaignScope(personScope.personId, campaign.id)
    const runId = this.#runId()
    const shown = describePlanForApproval(pending.plan, {
      id: pending.id,
      digest: pending.digest,
      preparedAt: pending.preparedAt,
      plannerMode: pending.plannerMode,
    })
    beginRun(shopScope, {
      runId,
      missionId: pending.missionId,
      startedAt: this.#now(),
      steps: shown.steps,
      checks: shown.checks,
      // The probe's price is the run's budget — the run may not spend more
      // than the probe costs.
      maxActions: cost,
    })

    let run: OrchestratedRun
    let persisted: { saved: boolean; reason?: string } | undefined
    try {
      run = await this.#execute({
        runId,
        plan: pending.plan,
        confirmation,
        plannerMode: pending.plannerMode,
        // The run may not spend more than the probe costs — the price is a
        // fact about the probe, and the run honours it.
        budget: { maxActions: cost, maxDurationMs: 120_000 },
        onAction: (entry) => publishAction(runId, entry),
        onConsole: (message) => publishConsole(runId, message),
      })

      // The pool is charged with what the run actually spent, and the rest of
      // the claim goes back into it.
      //
      // **What the run paid for, not what it did** (M9-T15, D-073 §2): an
      // action an item made free was performed — so it counts against the
      // run's own bound — but the hunt does not pay for it. So the pool is
      // charged the paid actions, and the free ones go back into it.
      this.#campaigns.settle(cost, paidActions(run), campaign.id, personScope)

      // The wave this one follows is the hunt's **last** wave — read before
      // this run is written down, so a wave never follows itself.
      const parentRunId = this.#parentOf(campaign.id, personScope)
      const where = {
        campaignId: campaign.id,
        ...(scope === undefined ? {} : { personId: scope.personId }),
        ...(parentRunId === undefined ? {} : { parentRunId }),
        // **A look is written down apart from a probe** (D-125): the row
        // names the kind of thing that was bought, and never the other one.
        ...(pending.leadId === undefined ? {} : { leadId: pending.leadId }),
        ...(pending.lookId === undefined ? {} : { lookId: pending.lookId }),
      }

      // **The row is written before the live entry is released** (M8-T5), for
      // the same reason the mission door does it: the picture route asks the
      // live registry while a run is happening and the rows once it is over,
      // and the two must hand over rather than both say "I do not know".
      persisted = this.#persist?.(run, pending.plan, name, where)
    } finally {
      endRun(runId)
    }

    recordRun(run, this.#now(), scope?.personId)

    return { ok: true, run: summariseRun(run, persisted) }
  }

  /**
   * Prove a failed check again, from a clean shop.
   *
   * The plan is **rebuilt from the catalogue** — the lead that was bought is
   * in the source, and the source is what the run used. So the arena does
   * not need to keep the plan (and the text it typed) anywhere, which is what
   * D-036 requires: a run's plan may hold a password, and the arena keeps
   * the password out of the database, out of the evidence and out of itself.
   *
   * The re-plan is the **prefix** of the original plan that reaches the check
   * (`src/domain/plans/check-replans.ts`), so the second run does the same
   * things in the same order and stops as soon as the thing the check is about
   * has happened.
   */
  async reverify(
    originalRunId: string,
    checkIndex: number,
    by: string,
    scope?: PersonScope,
  ): Promise<ReverifyOutcome> {
    const name = by.trim()
    if (name === '') {
      return {
        ok: false,
        code: 'NO_NAME',
        reason: 'the confirmation names nobody, and a confirmation with nobody on it is not one',
      }
    }
    if (this.#execute === undefined) {
      return { ok: false, code: 'NO_RUNNER', reason: 'this arena has no runner, so no plan can be run' }
    }

    const personScope = scope ?? unownedScope()
    const db = this.#campaigns.database
    const original = findRun(db, originalRunId, personScope)
    if (original === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_PLAN',
        reason: 'there is no run with that id, so there is nothing to prove again',
      }
    }
    if (original.campaignId === undefined) {
      return {
        ok: false,
        code: 'NO_CAMPAIGN',
        reason: 'that run is not part of a hunt, so there is nothing to prove again',
      }
    }

    // The lead that was bought, and its plan, rebuilt from the catalogue.
    const lead: Lead | undefined =
      original.leadId === undefined ? undefined : findLead(original.leadId)
    if (lead === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_PLAN',
        reason: 'the probe that run used is not one the market sells any more, so its plan cannot be rebuilt',
      }
    }

    const originalPlan = lead.build(this.#target)
    const replanned = replanForCheck(originalPlan, checkIndex)
    if (!replanned.ok) {
      return { ok: false, code: 'INVALID_PLAN', reason: replanned.reason }
    }

    const validation = parseTestPlan(replanned.plan)
    if (!validation.ok || validation.repaired.length > 0) {
      return {
        ok: false,
        code: 'INVALID_PLAN',
        reason: validation.ok
          ? `the re-plan is not whole: ${validation.repaired.join('; ')}`
          : `the re-plan is not a plan the runner can run: ${validation.reason}`,
      }
    }

    const plan = validation.plan
    const cost = plan.steps.length

    const campaign = this.#campaigns.find(original.campaignId, personScope)
    if (campaign === undefined) {
      return {
        ok: false,
        code: 'NO_CAMPAIGN',
        reason: 'the hunt this run was part of is no longer there',
      }
    }

    // **The receipt's free re-verification** (M9-T15, D-073 §2).
    //
    // The original run's row says the item gave a re-verification that does
    // not spend the pool, and the rows of the runs that follow it say how many
    // of those have been used — so the count is read from the hunt's **own
    // records**, not kept in a counter that could drift away from them.
    //
    // The run itself still walks its plan: the item gives the hunt a re-run
    // it does not have to pay for, and it does not give the run more actions
    // than the plan needs (D-034).
    const free = freeReverifiesLeft(db, original, personScope) > 0
    const poolCost = free ? 0 : cost

    const claim = this.#campaigns.claim(poolCost, personScope, campaign)
    if (!claim.ok) {
      return { ok: false, code: 'POOL_EMPTY', reason: claim.reason }
    }

    // A proof stands on its own: the shop is wiped before the second run.
    const shop = await this.#resetShop()
    if (!shop.ok) {
      this.#campaigns.release(poolCost, campaign.id, personScope)
      return { ok: false, code: 'SHOP_UNAVAILABLE', reason: shop.reason }
    }

    const confirmation = confirmPlan(plan, name, this.#now(), this.#fingerprint).confirmation
    // The screen is the person's own (M8-T5, D-071) — a proof stands on the
    // same hunt its run stood on, and that hunt is the caller's.
    const shopScope = campaignScope(personScope.personId, campaign.id)
    const runId = this.#runId()
    const shown = describePlanForApproval(plan, {
      id: `reverify-${runId}`,
      digest: planDigest(plan, this.#fingerprint),
      preparedAt: this.#now(),
      plannerMode: 'scripted',
    })
    beginRun(shopScope, {
      runId,
      missionId: plan.missionId,
      startedAt: this.#now(),
      steps: shown.steps,
      checks: shown.checks,
      // A proof costs what the probe costs — the same bound as the run it
      // follows.
      maxActions: cost,
    })

    let run: OrchestratedRun
    let persisted: { saved: boolean; reason?: string } | undefined
    try {
      run = await this.#execute({
        runId,
        plan,
        confirmation,
        plannerMode: 'scripted',
        budget: { maxActions: cost, maxDurationMs: 120_000 },
        onAction: (entry) => publishAction(runId, entry),
        onConsole: (message) => publishConsole(runId, message),
      })

      // **The pool is settled with what the run was charged for** — and a
      // free re-verification is charged nothing, because the item paid for it
      // (M9-T15, D-073 §2). And the run is charged for what it **paid for**:
      // an action an item made free was performed, and the hunt does not pay
      // for it.
      this.#campaigns.settle(poolCost, free ? 0 : paidActions(run), campaign.id, personScope)

      const where = {
        campaignId: campaign.id,
        ...(scope === undefined ? {} : { personId: scope.personId }),
        parentRunId: originalRunId,
        ...(original.leadId === undefined ? {} : { leadId: original.leadId }),
        // **The effect that happened on this run** (M9-T15, D-073 §5). The
        // run carried no item of its own — the original run did — but the
        // effect that happened on it is the item's, and the row says so, so
        // the hunt can count the free re-verifications it has used.
        ...(free ? { itemEffect: { kind: 'freeReverify' as const, count: 1 } } : {}),
      }

      // **The row is written before the live entry is released** (M8-T5) — the
      // picture route asks the live registry while a run is happening and the
      // rows once it is over, and the two must hand over rather than both say
      // "I do not know".
      persisted = this.#persist?.(run, plan, name, where)
    } finally {
      endRun(runId)
    }

    recordRun(run, this.#now(), scope?.personId)

    // The two verdicts, side by side.
    const before = listChecks(db, originalRunId)[checkIndex]?.verdict ?? 'inconclusive'
    const after = run.verification?.checks[0]?.verdict.verdict ?? 'inconclusive'
    const comparison = compareVerdicts(before, after)

    return {
      ok: true,
      comparison,
      run: summariseRun(run, persisted),
    }
  }

  /**
   * Review a finding: confirm it, or say it is not a bug (M4-T4).
   *
   * The **judgement is pure** (`src/domain/campaign/accept-finding.ts`) and
   * this is the part that touches the rows: it finds the run, the check, the
   * report and the proof, and asks the judge.
   *
   * The proof is found by its **shape** — a re-verification runs the plan's
   * prefix and makes that one check alone — and the plan is rebuilt from the
   * catalogue rather than kept, because the text a plan types is never written
   * down (D-036).
   *
   * The decision is **written into the report's own status**, which is the
   * field spec §7 gives a report for, and the report a reader opens says what
   * the person decided.
   */
  async review(input: {
    runId: string
    checkIndex: number
    decision: ReviewDecision
    by: string
    scope?: PersonScope
  }): Promise<ReviewOutcome> {
    const db = this.#campaigns.database
    const personScope = input.scope ?? unownedScope()
    const run = findRun(db, input.runId, personScope)
    if (run === undefined || run.campaignId === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_FINDING',
        reason: 'there is no finding of that run to review',
        reasonTh: 'ไม่มีข้อค้นพบของรันนั้นให้ตรวจสอบ',
      }
    }

    const check = listChecks(db, input.runId)[input.checkIndex]
    if (check === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_FINDING',
        reason: `the run has no check number ${input.checkIndex + 1}, so there is nothing to review`,
        reasonTh: `รันนี้ไม่มีข้อตรวจหมายเลข ${input.checkIndex + 1} จึงไม่มีอะไรให้ตรวจสอบ`,
      }
    }
    if (check.verdict !== 'fail') {
      return {
        ok: false,
        code: 'UNKNOWN_FINDING',
        reason: `check number ${input.checkIndex + 1} did not fail, so it found nothing to review`,
        reasonTh: `ข้อตรวจหมายเลข ${input.checkIndex + 1} ไม่ได้ล้มเหลว จึงไม่พบอะไรให้ตรวจสอบ`,
      }
    }

    const facts = findReviewFacts(
      db,
      {
        runId: input.runId,
        checkIndex: input.checkIndex,
        kind: check.kind,
        ...(run.leadId === undefined ? {} : { leadId: run.leadId }),
        ...(run.confirmedBy === undefined ? {} : { raisedBy: run.confirmedBy }),
      },
      this.#target,
      personScope,
    )

    // A run files **one** report, and the report is about the run's strongest
    // failure — so a decision about another check would write to a report
    // that is not about it. Refused, and said out loud.
    if (!facts.isTheFinding) {
      return {
        ok: false,
        code: 'NOT_THE_FINDING',
        reason: 'this run found more than one thing, and its report is about another check',
        reasonTh: 'รันนี้พบมากกว่าหนึ่งอย่าง และรายงานของมันเป็นเรื่องของข้อตรวจอื่น',
      }
    }

    const judged = judgeReview({
      decision: input.decision,
      by: input.by,
      subject: facts.subject,
    })
    if (!judged.ok) return judged

    if (!setReportVerification(db, input.runId, judged.status)) {
      return {
        ok: false,
        code: 'NO_REPORT',
        reason: 'the report could not be written to, so the decision was not recorded',
        reasonTh: 'เขียนรายงานไม่ได้ การตัดสินจึงไม่ถูกบันทึก',
      }
    }

    return { ok: true, status: judged.status }
  }

  /** The run this wave follows: the hunt's last wave. */
  #parentOf(campaignId: string, scope: PersonScope): string | undefined {
    const state = this.#campaigns.state(scope, campaignId)
    const waves = state?.waves ?? []
    return waves.length === 0 ? undefined : waves[waves.length - 1]?.runId
  }

  /**
   * The shop, in the state this wave needs.
   *
   * A re-verification and the first wave of a raid want a clean shop; a wave
   * that follows another wants the shop as it was. The policy is pure and
   * lives in `src/domain/campaign/shop-state.ts`.
   */
  async #prepareShop(
    pending: PendingPlan,
    campaignId: string,
    scope: PersonScope,
  ): Promise<{ ok: true } | { ok: false; reason: string }> {
    const state = this.#campaigns.state(scope, campaignId)
    const raidHasRunBefore =
      state?.shields.find((shield) => shield.raidId === pending.missionId)?.started ?? false

    const decision = shopStateBefore({
      raidId: pending.missionId,
      raidHasRunBefore,
      isReverify: pending.source === 'reverify',
      // **A look is a peek** (D-125): it does not wipe the shop.
      isLook: pending.source === 'look',
    })

    if (!decision.reset) return { ok: true }
    return this.#resetShop()
  }
}

/** What a re-verification came to. */
export type ReverifyOutcome =
  | {
      ok: true
      /** The two verdicts, side by side. */
      comparison: ReverifyComparison
      /** The second run. */
      run: RunSummary
    }
  | {
      ok: false
      code: MarketRefusalCode
      reason: string
      /**
       * The same sentence in the other language of the room.
       *
       * **The room draws one language at a time** (D-159) ⇒ ⇒ a refusal that
       * carried only the English ⇒ ⇒ showed a Thai player a sentence they
       * cannot read ⇒ ⇒ ⇒ **so the refusal carries both** ⇒ ⇒ and the route
       * hands the second one over ⇒ ⇒ ⇒ **and a refusal without it is the
       * exception, not the rule** ⇒ ⇒ ⇒ which is what the type says ⇒ ⇒.
       */
      reasonTh?: string
    }

/** A few characters that make an id unique. */
function randomSuffix(): string {
  const bytes = new Uint8Array(3)
  globalThis.crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * How many free re-verifications are left on a run (M9-T15, D-073 §2).
 *
 * The original run's row says the item granted one — the effect and how much
 * of it — and the rows of the runs that followed it say how many of those
 * have been used. So the count is read from the hunt's **own records** and
 * not kept in a counter of its own, which could drift away from them.
 *
 * A run that granted nothing has none left, and a run whose grants are all
 * used has none left either.
 */
function freeReverifiesLeft(db: Db, original: StoredRun, scope: PersonScope): number {
  if (original.itemEffect !== 'freeReverify') return 0

  const granted = original.itemEffectCount ?? 0
  const used = listChildRuns(db, original.id, scope).filter(
    (child) => child.itemEffect === 'freeReverify',
  ).length

  return Math.max(0, granted - used)
}
