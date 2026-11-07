import type { Db } from '@/db/database'
import {
  completeCampaign,
  findActiveCampaign,
  findCampaign,
  releaseCampaignActions,
  reserveCampaignActions,
  saveCampaign,
  settleCampaignActions,
} from '@/db/repositories/campaigns'
import { readCampaignState } from '@/db/read-campaign'
import {
  CAMPAIGN_ACTION_BUDGET,
  canAfford,
  poolState,
  type CampaignState,
  type PoolState,
} from '@/domain/campaign/campaign'
import type { PersonScope } from '@/domain/people/scope'
import type { StoredCampaign } from '@/domain/reports/records'

/**
 * The campaign, on the server.
 *
 * The arena hunts **one** campaign at a time: a pool of 150 actions, five
 * raids, and the runs that made up the hunt. This class is where the campaign
 * lives while it is being hunted — it starts the hunt, it holds the pool, and
 * it reads the state back from the rows the runs wrote.
 *
 * ## The pool is the bound, not a number on a panel
 *
 * D-034 says the budget is hard, and D-052 says the campaign has 150 actions
 * to spend. So the pool is a **ledger in the database**, and the claim is made
 * with a statement that carries the bound:
 *
 * ```
 * UPDATE campaigns SET actions_reserved = actions_reserved + ?
 *  WHERE id = ? AND actions_used + actions_reserved + ? <= action_budget
 * ```
 *
 * The check and the claim are the same statement, so two approvals that
 * arrive at the same moment cannot both be granted. A caller that read the
 * pool a moment ago and then tried to spend it is refused by SQLite, not by
 * the caller's memory of the number.
 *
 * ## The hunt is a chain
 *
 * A run names the campaign it belongs to and the run it follows, so the hunt
 * is a chain of waves rather than a list of runs. The chain is what the
 * campaign's state is computed from (`src/domain/campaign/campaign.ts`).
 *
 * ## A campaign is one person's hunt (M8-T2, D-071)
 *
 * Every method that touches a campaign's rows takes the **scope** of the
 * person asking. The scope is not decoration: it is carried into the
 * `WHERE` clause of the claim, the settle, the release and the completion, so
 * a person who names somebody else's campaign cannot spend its pool, settle
 * its books, release its hold or close it — even by knowing its id.
 *
 * On loopback the operator's scope also covers the rows written before the
 * room existed, so the hunt that is already in the database is still theirs.
 */

/** How the campaign service is set up. */
export type CampaignServiceOptions = {
  /** Where the campaign's rows live. */
  db: Db
  /** The clock. */
  now?: () => number
  /** How a campaign's id is made. */
  id?: () => string
}

/** What a claim on the pool came to. */
export type ClaimOutcome =
  | { ok: true }
  | { ok: false; reason: string }

/** The campaign service. */
export class CampaignService {
  readonly #db: Db
  readonly #now: () => number
  readonly #id: () => string

  constructor(options: CampaignServiceOptions) {
    this.#db = options.db
    this.#now = options.now ?? Date.now
    this.#id = options.id ?? (() => `campaign-${this.#now().toString(36)}-${randomSuffix()}`)
  }

  /**
   * The campaign being hunted, when there is one.
   *
   * It is found in the database rather than held in a variable, so the hunt
   * survives a restart of the arena: a player who comes back finds the
   * campaign they left.
   *
   * **One hunt per person.** In the room, two people may each be hunting, and
   * neither sees the other's.
   */
  current(scope: PersonScope): StoredCampaign | undefined {
    return findActiveCampaign(this.#db, scope)
  }

  /**
   * The database the campaign's rows live in.
   *
   * Exposed so that a seam which needs to read a run's own rows — the
   * re-verify, which compares the first run's verdict with the second's — can
   * do so without opening a second connection to the same file.
   */
  get database(): Db {
    return this.#db
  }

  /** A campaign, by its id — when it is the scope's own. */
  find(id: string, scope: PersonScope): StoredCampaign | undefined {
    return findCampaign(this.#db, id, scope)
  }

  /**
   * Start a hunt.
   *
   * A hunt that is already going is **finished** first: there is one active
   * campaign at a time, and two active campaigns would each have a pool of
   * 150 and each would look like the whole hunt.
   */
  start(name: string, scope: PersonScope): StoredCampaign {
    const existing = this.current(scope)
    if (existing !== undefined) {
      completeCampaign(this.#db, existing.id, this.#now(), scope)
    }

    const campaign: StoredCampaign = {
      id: this.#id(),
      personId: scope.personId,
      name: name.trim() === '' ? 'the hunt' : name.trim(),
      startedAt: this.#now(),
      actionBudget: CAMPAIGN_ACTION_BUDGET,
      actionsUsed: 0,
      actionsReserved: 0,
      status: 'active',
    }

    saveCampaign(this.#db, campaign)
    return campaign
  }

  /**
   * The pool, as it stands right now.
   *
   * The numbers are read from the row, not from the object the caller was
   * holding: the pool is the database's number, and a caller that read it a
   * moment ago is holding a number that may since have moved.
   */
  pool(scope: PersonScope, campaign: StoredCampaign = this.requireCurrent(scope)): PoolState {
    const fresh = findCampaign(this.#db, campaign.id, scope) ?? campaign
    return poolState(fresh.actionBudget, fresh.actionsUsed, fresh.actionsReserved)
  }

  /**
   * The campaign's whole state, computed from the rows the runs wrote.
   *
   * `undefined` when there is no campaign — the caller decides what that
   * means.
   */
  state(scope: PersonScope, campaignId?: string): CampaignState | undefined {
    const id = campaignId ?? this.current(scope)?.id
    if (id === undefined) return undefined
    return readCampaignState(this.#db, id, scope)
  }

  /**
   * Claim actions from the pool.
   *
   * The claim is **granted or refused by the database**, in one statement, so
   * two claims at the same moment cannot both be granted. A refusal carries
   * the number that is left, because a player who is told "you have 3 actions
   * left" can decide what to do about it.
   */
  claim(
    cost: number,
    scope: PersonScope,
    campaign: StoredCampaign = this.requireCurrent(scope),
  ): ClaimOutcome {
    if (cost < 0) {
      return { ok: false, reason: 'a plan cannot cost a negative number of actions' }
    }

    // The pool as it stands *now* — the reservation may have changed since
    // the caller read it, and the number in the refusal has to be the real
    // one.
    const fresh = findCampaign(this.#db, campaign.id, scope) ?? campaign
    const pool = poolState(fresh.actionBudget, fresh.actionsUsed, fresh.actionsReserved)

    const affordable = canAfford(pool, cost)
    if (!affordable.ok) return { ok: false, reason: affordable.reason }

    const granted = reserveCampaignActions(this.#db, fresh.id, cost, scope)
    if (!granted) {
      // Somebody else claimed it in between — or it is not this person's
      // campaign at all. The number is read again, so the refusal is honest.
      const after = findCampaign(this.#db, fresh.id, scope) ?? fresh
      const left = Math.max(0, after.actionBudget - after.actionsUsed - after.actionsReserved)
      return {
        ok: false,
        reason: `this needs ${cost} actions and the campaign has ${left} left`,
      }
    }

    return { ok: true }
  }

  /**
   * Settle a claim: what the run spent becomes spent, the rest goes back.
   *
   * A claim is a **hold**, not a charge: a run that stopped early did not use
   * the whole claim, and the difference belongs to the pool.
   */
  settle(reserved: number, spent: number, campaignId: string, scope: PersonScope): void {
    settleCampaignActions(this.#db, campaignId, reserved, spent, scope)
  }

  /**
   * Give a claim back without spending any of it.
   *
   * Used when a run never started — the actions were claimed, and the run
   * did not happen, so the hold is released.
   */
  release(reserved: number, campaignId: string, scope: PersonScope): void {
    releaseCampaignActions(this.#db, campaignId, reserved, scope)
  }

  /**
   * Finish the hunt.
   *
   * Called when the last shield falls. The campaign's row is marked complete,
   * and the next hunt may begin.
   */
  complete(campaignId: string, scope: PersonScope): void {
    completeCampaign(this.#db, campaignId, this.#now(), scope)
  }

  /** The campaign being hunted, or a refusal that says there is none. */
  requireCurrent(scope: PersonScope): StoredCampaign {
    const campaign = this.current(scope)
    if (campaign === undefined) {
      throw new Error('there is no campaign to hunt')
    }
    return campaign
  }
}

/** A few characters that make an id unique. */
function randomSuffix(): string {
  const bytes = new Uint8Array(3)
  globalThis.crypto.getRandomValues(bytes)
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
