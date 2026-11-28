import { MISSIONS } from '@/domain/missions/catalog'
import type {
  StoredBugReport,
  StoredCampaign,
  StoredCheck,
  StoredRun,
} from '@/domain/reports/records'
import { classifyStoredCheck, isReportableFailure } from '@/domain/verification/result-classification'

/**
 * The campaign: a pool of actions, five raids, and the hunt through them.
 *
 * This module is the campaign's **state**, computed from the rows the arena
 * stored. It is pure: it reads rows and returns a state, and it never opens a
 * file, a database or a browser.
 *
 * ## Why the state is computed and not stored
 *
 * A campaign is a chain of runs, and everything a player sees about it —
 * which shields are broken, how many actions are left, which raid is next —
 * is a fact about those runs. If those facts were stored as well, there would
 * be two copies of every number and they would drift: a run written without
 * its shield, a pool that says 40 while the runs add up to 52. So the rows
 * are the truth and this module is the reading of them.
 *
 * The one exception is the **pool's ledger** (`campaigns.actions_used`), which
 * is stored, because it is a counter the server moves *at the moment a run
 * ends* — and a counter that is recomputed from the runs cannot be checked
 * against the pool before the run happens.
 *
 * ## The five shields
 *
 * There is **one shield per raid**, and the campaign is won when all five are
 * broken.
 *
 * It is tempting to make a shield per *defect* — the shop has nine live
 * defects, and a shield per defect would be a finer game. It is also
 * impossible: the set of defects that are switched on lives in the demo
 * store's registry (`demo/defects.mjs`), and `src/` may not import it —
 * `tests/unit/demo-defects.test.ts` enforces the ban, because the registry
 * holds the answers and the arena must not be able to read them.
 *
 * So the arena cannot know how many defects the shop has switched on, and a
 * game whose win condition depends on that number would have to break the
 * ban to know whether it had been won. **A raid's shield is the honest
 * unit**: a shield is broken when the raid produced a finding that could be
 * filed, and the campaign is won when every raid has broken its shield.
 *
 * ## What a shield breaking means
 *
 * Only a **reportable** failure breaks one: a `confirmed_failure` or a
 * `suspected_defect`. An `inconclusive` check, a blocked run and a run whose
 * machinery fell over break nothing — they say that **nothing was
 * established**, and a shield that broke on those would be a shield that
 * breaks when the tester cannot reach the shop.
 */

/** The campaign's whole action pool. */
export const CAMPAIGN_ACTION_BUDGET = 150

/**
 * The raids, in the order the campaign takes them.
 *
 * Ordered by the catalogue's own difficulty: easy, medium, medium, hard,
 * hard. The order is written down rather than taken from the catalogue's
 * order, because the catalogue is a list and a campaign is a sequence — and
 * because a campaign that gets harder as it goes is the shape a player
 * expects.
 */
export const RAID_ORDER = [
  'm1-price-check',
  'm1-guard-the-gate',
  'm1-invisible-inventory',
  'm1-double-charge',
  'm1-indistinguishable-buttons',
] as const

export type RaidId = (typeof RAID_ORDER)[number]

/** Is this a raid of the campaign? */
export function isRaid(missionId: string): boolean {
  return (RAID_ORDER as readonly string[]).includes(missionId)
}

/**
 * Where a shield stands (PDS §5.4 — Boss Shield Rules).
 *
 * **Three states, not two** ✅ ✅ — and the PDS names all three ✅ ✅:
 *
 * - a **rule**-based finding breaks the shield ✅ ✅ (the target contradicts
 *   itself, and nothing outside it has to be right for it to be a defect —
 *   D-041 ✅ ✅);
 * - a **value**-based finding **must pass the proof step** ✅ ✅ ⇒ ⇒ so until
 *   a person has proved it ✅ ✅ the shield **does not break** ✅ ✅;
 * - a **suspected defect** shows the state **"needs proof"** ✅ ✅.
 *
 * **So a shield has three states** ✅ ✅ — and the one that used to be there
 * (`broken` ✅ ✅ or not ✅ ✅) was **two** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the second one
 * said the same thing twice ✅ ✅ ⚠️ ✅ ⇒ ⇒ and a raid whose finding was still
 * a suspicion ✅ ✅ ⚠️ ✅ read as **broken** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the hunt was
 * **won by a guess** ✅ ✅ ⚠️ ✅ ⇒ ⇒ (PDS §5.3: *"ห้ามนับ Suspected Defect
 * หรือ Inconclusive เป็น Confirmed Bug"* ✅ ✅).
 */
export type ShieldStatus =
  /** Nothing has broken it, and nothing is waiting to be proved. */
  | 'standing'
  /**
   * A suspicion is waiting for a person to prove it.
   *
   * **The shield does not break** ✅ ✅ — and the hunt is **not won** ✅ ✅
   * ⇒ ⇒ because the victory condition is every shield broken ✅ ✅.
   */
  | 'awaiting-proof'
  /** The shield has fallen. */
  | 'broken'

/**
 * One shield — one raid's standing.
 *
 * A shield is broken when the raid produced a **rule**-based finding ✅ ✅,
 * or a **value**-based finding that a person has **proved** ✅ ✅.
 */
export type CampaignShield = {
  /** The raid the shield belongs to. */
  raidId: string
  /** The raid's title, in English. */
  title: string
  /**
   * The raid's title, in Thai ✅ ✅.
   *
   * **The raid's own names come from the catalogue** ✅ ✅ (`titleEn` ✅ ✅
   * and `titleTh` ✅ ✅) ⇒ the hunt's two places that name a raid ✅ ✅
   * (the boss's bar ✅ ✅ and the shield list ✅ ✅) say the same names ✅ ✅
   * ⇒ and a Thai reader ✅ ✅ is not left with an English raid name ✅ ✅
   * ⚠️ ✅ ✅ ✅.
   */
  titleTh: string
  /**
   * Where the shield stands ✅ ✅ — and it is **one** answer ✅ ✅.
   *
   * **The old boolean is gone** ✅ ✅ ⚠️ ✅ ⇒ ⇒ because a shield that waits
   * for a proof ✅ ✅ and a shield that is broken ✅ ✅ are **two different
   * things** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and one boolean said they were the same ✅ ✅
   * ⚠️ ✅ ⇒ ⇒ (PDS §5.4 ✅ ✅).
   */
  status: ShieldStatus
  /** How many findings the raid produced. */
  findings: number
  /** How many runs the raid took. */
  runs: number
  /** How many actions the raid spent. */
  actionsUsed: number
  /** Has the raid been entered at all? */
  started: boolean
}

/**
 * One wave — one run in the hunt.
 *
 * The waves form a **chain**: a wave names the wave it follows. The first
 * wave of a raid follows nothing, a follow-up wave follows the wave before
 * it, and a re-verification follows the run whose finding it is proving
 * again. The chain is what makes a campaign a hunt rather than a list.
 */
export type CampaignWave = {
  /** The run's own name. */
  runId: string
  /**
   * The raid the wave belongs to.
   *
   * **Absent when the wave was a quick look** (D-125): a look is a peek, not
   * an attempt, so it belongs to no raid.
   */
  raidId?: string
  /**
   * The quick look the wave was, when it was one (D-125).
   *
   * Absent for every other wave — a probe's wave names its raid, and a look's
   * wave names the look.
   */
  lookId?: string
  /** The wave this one follows. */
  parentRunId?: string
  /** How deep in the chain this wave is. The first is 1. */
  depth: number
  /** How many actions the wave spent. */
  actionsUsed: number
  /** Where the wave got to. */
  status: string
  /** How many findings the wave produced. */
  findings: number
}

/** The clue a raid gives up when it finishes without a finding. */
export type CampaignClue = {
  /** The raid the clue is about. */
  raidId: string
  /** The clue, in the player's language. */
  hint: string
}

/** The campaign, as the player sees it. */
export type CampaignState = {
  /** The campaign's own name. */
  id: string
  /** The name the player gave it. */
  name: string
  /** When the hunt began. */
  startedAt: number
  /** When it ended, when it has. */
  completedAt?: number
  /** The pool. */
  budget: {
    /** The whole pool. */
    total: number
    /** How much of it is spent. */
    spent: number
    /** How much of it is claimed by runs that have not finished. */
    reserved: number
    /** How much of it is left to spend. */
    remaining: number
  }
  /** The boss: the shields, and how many are broken. */
  boss: {
    /** How many shields there are. */
    shields: number
    /** How many are broken. */
    broken: number
  }
  /** The shields, in the order the raids come. */
  shields: readonly CampaignShield[]
  /** The waves, oldest first. */
  waves: readonly CampaignWave[]
  /** The raid the campaign is on — the first raid with no shield broken. */
  currentRaid?: string
  /** The raids the campaign has not entered yet. */
  untouched: readonly string[]
  /** How many findings the whole campaign produced. */
  findings: number
  /** How many bug reports were filed. */
  reports: number
  /** The clues the campaign has given up. */
  clues: readonly CampaignClue[]
  /** Is the hunt over? */
  complete: boolean
}

/** What the campaign is built from. */
export type CampaignInput = {
  /** The campaign's own row. */
  campaign: StoredCampaign
  /** The campaign's runs. */
  runs: readonly StoredRun[]
  /** The checks those runs made. */
  checks: readonly StoredCheck[]
  /** The bug reports that were filed. */
  reports: readonly StoredBugReport[]
}

/**
 * The campaign's state, from the rows.
 *
 * The runs that do not belong to this campaign are ignored, and so are the
 * checks and reports of runs that are not in it — so a caller may hand this
 * the whole table and get this campaign's story.
 */
export function buildCampaignState(input: CampaignInput): CampaignState {
  const { campaign } = input

  const runs = input.runs.filter((run) => run.campaignId === campaign.id)
  const runIds = new Set(runs.map((run) => run.id))
  const checks = input.checks.filter((check) => runIds.has(check.runId))
  const reports = input.reports.filter((report) => runIds.has(report.runId))

  // The findings each run produced: a failed check whose classification is
  // something a bug report may be about.
  const findingsByRun = new Map<string, number>()
  // **And the kind of each one** ✅ ✅ — because a shield's state turns on it
  // ✅ ✅: a **rule** ✅ ✅ breaks the shield ✅ ✅, a **value** ✅ ✅ waits
  // for a person to prove it ✅ ✅ (PDS §5.4 ✅ ✅).
  //
  // **The classification is the row's own** ✅ ✅ — the strength the run
  // decided ✅ ✅ — ⇒ ⇒ and it is looked up in one place ✅ ✅ ⇒ ⇒ so the
  // shield and the report cannot disagree about what kind of finding it was
  // ✅ ✅ (D-041 ✅ ✅).
  const kindsByRun = new Map<string, { rule: boolean; value: boolean }>()
  for (const check of checks) {
    if (check.verdict !== 'fail') continue
    const classification = classifyStoredCheck(check)
    if (!isReportableFailure(classification)) continue
    findingsByRun.set(check.runId, (findingsByRun.get(check.runId) ?? 0) + 1)
    const kinds = kindsByRun.get(check.runId) ?? { rule: false, value: false }
    if (classification === 'confirmed_failure') kinds.rule = true
    else kinds.value = true
    kindsByRun.set(check.runId, kinds)
  }

  // **The runs a person has proved** ✅ ✅ — a report whose status is
  // `verified` ✅ ✅ ⇒ ⇒ and a **rule** finding's report is verified from the
  // start ✅ ✅ (D-041 ✅ ✅ — nothing outside the target has to be right for
  // it to be a defect ✅ ✅) ⇒ ⇒ and a **value** finding's report waits with
  // `needs_review` ✅ ✅ ⇒ ⇒ until a person has proved it ✅ ✅ ⇒ ⇒ which is
  // the **proof step** the PDS names ✅ ✅ (PDS §5.4 ✅ ✅).
  const provedRuns = new Set(
    reports
      .filter((report) => report.verificationStatus === 'verified')
      .map((report) => report.runId),
  )

  // **The runs a person has said are not a bug** ✅ ✅ — a **rejected** ✅ ✅
  // finding ⇒ ⇒ is **not** waiting for a proof ✅ ✅ ⇒ ⇒ because the person
  // has already answered ✅ ✅ ⇒ ⇒ and a shield that waited for one ✅ ✅ ⚠️
  // ✅ would ask the player to prove a finding nobody believes ✅ ✅ ⚠️ ✅ ⇒ ⇒
  // ⇒ and that is a second answer to *"what did the person decide?"* ✅ ✅ ⚠️
  // ✅ (PDS §5.4 ✅ ✅).
  const rejectedRuns = new Set(
    reports
      .filter((report) => report.verificationStatus === 'rejected')
      .map((report) => report.runId),
  )

  const depthByRun = new Map<string, number>()
  const waves: CampaignWave[] = runs
    .slice()
    .sort((a, b) => a.startedAt - b.startedAt || a.id.localeCompare(b.id))
    .map((run) => {
      const parent = run.parentRunId
      const depth =
        parent === undefined || !depthByRun.has(parent) ? 1 : (depthByRun.get(parent) ?? 0) + 1
      depthByRun.set(run.id, depth)

      return {
        runId: run.id,
        // **A look enters no raid** (D-125): it is a peek, not an attempt,
        // so its wave names the look it was and not a raid — and a reader can
        // see at once that the raid was never entered.
        ...(run.lookId === undefined
          ? run.missionId === undefined
            ? {}
            : { raidId: run.missionId }
          : { lookId: run.lookId }),
        ...(run.parentRunId === undefined ? {} : { parentRunId: run.parentRunId }),
        depth,
        actionsUsed: run.actionCount,
        status: run.status,
        findings: findingsByRun.get(run.id) ?? 0,
      }
    })

  const shields = RAID_ORDER.map((raidId) =>
    buildShield(raidId, runs, findingsByRun, kindsByRun, provedRuns, rejectedRuns),
  )

  const spent = campaign.actionsUsed
  const reserved = campaign.actionsReserved
  const total = campaign.actionBudget
  const broken = shields.filter((shield) => shield.status === 'broken').length

  // **The hunt is on the first raid whose shield has not fallen** ✅ ✅ — and
  // a shield that **waits for a proof** ✅ ✅ has not fallen ✅ ✅ ⇒ ⇒ so the
  // hunt stays there ✅ ✅ ⇒ ⇒ and the player is asked to prove it ✅ ✅ ⇒ ⇒
  // which is the PDS's own design ✅ ✅ (PDS §5.4 ✅ ✅).
  const firstUnbroken = shields.find((shield) => shield.status !== 'broken')
  const untouched = shields.filter((shield) => !shield.started).map((shield) => shield.raidId)

  return {
    id: campaign.id,
    name: campaign.name,
    startedAt: campaign.startedAt,
    ...(campaign.completedAt === undefined ? {} : { completedAt: campaign.completedAt }),
    budget: {
      total,
      spent,
      reserved,
      remaining: Math.max(0, total - spent - reserved),
    },
    boss: { shields: shields.length, broken },
    shields,
    waves,
    ...(firstUnbroken === undefined ? {} : { currentRaid: firstUnbroken.raidId }),
    untouched,
    findings: [...findingsByRun.values()].reduce((sum, count) => sum + count, 0),
    reports: reports.length,
    clues: cluesFor(shields, extraLeadRaids(runs)),
    complete: broken === shields.length,
  }
}

/**
 * The raids an extra lead points at (M9-T15, D-073 §2).
 *
 * The accountant's eye gives **one more clue about where the level is**, and
 * the clue it gives is the **next** raid's own hint: the hunt's clues are the
 * missions' own words, and a clue the arena had to write would be a hint its
 * author did not agree to.
 *
 * The extra lead reveals a raid's hint **even when the hunt would not have
 * given it** — a raid that has not started yet, or one that already found
 * something. It never names the boss's symptom (D-073 §2).
 */
function extraLeadRaids(runs: readonly StoredRun[]): string[] {
  const raids: string[] = []

  for (const run of runs) {
    if (run.itemEffect !== 'extraLeads') continue
    if (run.missionId === undefined) continue

    const index = (RAID_ORDER as readonly string[]).indexOf(run.missionId)
    if (index < 0) continue
    const next = RAID_ORDER[index + 1]
    if (next === undefined) continue

    raids.push(next)
  }

  return raids
}

/**
 * One shield, from the raid's runs.
 *
 * A shield is broken when the raid produced at least one finding that could be
 * filed — and **only** those break it. A run that was blocked, or whose
 * machinery fell over, or whose check could not be judged, says that nothing
 * was established, and a shield that broke on those would be a shield that
 * breaks when the tester cannot reach the shop.
 *
 * **A quick look is not one of the raid's runs** (D-125). A look is a peek,
 * not an attempt: it claims nothing, it enters no raid, and a raid that was
 * only peeked at has not been entered — so it gives up no clue and its
 * shield still stands.
 */
function buildShield(
  raidId: string,
  runs: readonly StoredRun[],
  findingsByRun: ReadonlyMap<string, number>,
  kindsByRun: ReadonlyMap<string, { rule: boolean; value: boolean }>,
  provedRuns: ReadonlySet<string>,
  rejectedRuns: ReadonlySet<string>,
): CampaignShield {
  const mission = MISSIONS.find((candidate) => candidate.id === raidId)
  const own = runs.filter((run) => run.missionId === raidId && run.lookId === undefined)
  const findings = own.reduce((sum, run) => sum + (findingsByRun.get(run.id) ?? 0), 0)

  return {
    raidId,
    title: mission?.titleEn ?? raidId,
    titleTh: mission?.titleTh ?? raidId,
    status: shieldStatus(own, kindsByRun, provedRuns, rejectedRuns),
    findings,
    runs: own.length,
    actionsUsed: own.reduce((sum, run) => sum + run.actionCount, 0),
    started: own.length > 0,
  }
}

/**
 * Where a shield stands, from the raid's own runs.
 *
 * **The PDS's rule, in code** (PDS §5.4) ✅ ✅:
 *
 * - a **rule** finding **breaks** it ✅ ✅ — the target contradicts itself ✅
 *   ✅;
 * - a **value** finding **waits** ✅ ✅ — it breaks it only once a person
 *   has **proved** it ✅ ✅ ⇒ ⇒ and the proof is the report's own status ✅
 *   ✅;
 * - a **value** finding a person has **rejected** ✅ ✅ leaves it standing ✅
 *   ✅ ⇒ ⇒ because the person has already answered ✅ ✅ ⇒ ⇒ and nothing is
 *   waiting for anybody ✅ ✅;
 * - anything else **leaves it standing** ✅ ✅ — an inconclusive check ✅ ✅
 *   files no report ✅ ✅ ⇒ ⇒ and a shield that broke on one ✅ ✅ ⚠️ ✅
 *   would break when the tester could not reach the shop ✅ ✅ ⚠️ ✅.
 */
function shieldStatus(
  own: readonly StoredRun[],
  kindsByRun: ReadonlyMap<string, { rule: boolean; value: boolean }>,
  provedRuns: ReadonlySet<string>,
  rejectedRuns: ReadonlySet<string>,
): ShieldStatus {
  let waiting = false
  for (const run of own) {
    const kinds = kindsByRun.get(run.id)
    if (kinds === undefined) continue
    // **A rule** ✅ ✅ — the target contradicts itself ✅ ✅ ⇒ ⇒ and nothing
    // outside the target has to be right for it to be a defect ✅ ✅ ⇒ ⇒ so
    // it breaks the shield on its own ✅ ✅.
    if (kinds.rule) return 'broken'
    // **A value** ✅ ✅ — the target disagrees with something the tester
    // wrote down ✅ ✅ ⇒ ⇒ and the tester may be the thing that is wrong ✅
    // ✅ ⇒ ⇒ so it waits for a person ✅ ✅ ⇒ ⇒ and until then the shield
    // stands ✅ ✅ (PDS §5.3 ✅ ✅).
    if (!kinds.value) continue
    // **A person who said it is not a bug** ✅ ✅ ⇒ ⇒ has already answered ✅
    // ✅ ⇒ ⇒ so nothing waits for anybody ✅ ✅ ⇒ ⇒ and the shield stands ✅
    // ✅ ⇒ ⇒ — a shield that asked for a proof of it ✅ ✅ ⚠️ ✅ would be a
    // shield that doubts the player ✅ ✅ ⚠️ ✅.
    if (rejectedRuns.has(run.id)) continue
    if (provedRuns.has(run.id)) return 'broken'
    waiting = true
  }
  return waiting ? 'awaiting-proof' : 'standing'
}

/**
 * The clues the campaign has given up.
 *
 * A raid that finished **without** a finding is a raid the player got nothing
 * out of, and a clue is what the shop says about where to look next. It is
 * the mission's own hint — `hintTh`, which is in the catalogue for exactly
 * this — and it is unlocked only for raids that found nothing, so it never
 * arrives before the player has earned it.
 *
 * A raid that **did** find something gives no clue: the player has the
 * finding, and a hint on top of it would be noise.
 *
 * **An extra lead adds one** (M9-T15, D-073 §2). The accountant's eye reveals
 * a raid's hint even when the hunt would not have given it — a raid that has
 * not started, or one that already found something. A raid that already has
 * a clue keeps it: the extra lead is one more clue, not a second copy of the
 * same one, and the hunt's clues are keyed by the raid they are about.
 */
function cluesFor(
  shields: readonly CampaignShield[],
  extra: readonly string[] = [],
): CampaignClue[] {
  const clues = new Map<string, string>()

  for (const shield of shields) {
    if (!shield.started) continue
    if (shield.findings > 0) continue

    const mission = MISSIONS.find((candidate) => candidate.id === shield.raidId)
    if (mission === undefined) continue
    // A mission with no hint of its own gives no clue. The clue is the
    // mission's own words, and a clue the arena had to write would be a hint
    // the mission's author did not agree to.
    if (mission.hintTh === undefined) continue

    clues.set(shield.raidId, mission.hintTh)
  }

  for (const raidId of extra) {
    if (clues.has(raidId)) continue

    const mission = MISSIONS.find((candidate) => candidate.id === raidId)
    if (mission === undefined) continue
    if (mission.hintTh === undefined) continue

    clues.set(raidId, mission.hintTh)
  }

  return [...clues].map(([raidId, hint]) => ({ raidId, hint }))
}

/**
 * The pool, and what may still be spent.
 *
 * `reserved` is the actions that confirmed plans have already claimed and
 * their runs have not finished yet. The server keeps that number so two
 * approvals cannot both spend the same actions.
 */
export type PoolState = {
  /** The whole pool. */
  total: number
  /** Already spent. */
  spent: number
  /** Claimed by runs that have not finished. */
  reserved: number
  /** What is left to spend. */
  remaining: number
}

/** The pool's state, from the ledger and the reservations. */
export function poolState(total: number, spent: number, reserved: number): PoolState {
  return {
    total,
    spent,
    reserved,
    remaining: Math.max(0, total - spent - reserved),
  }
}

/**
 * May this cost be paid from what is left?
 *
 * A plan that needs more actions than the pool has left is **refused**, and
 * refused with the number left — a player who is told "you have 3 actions
 * left" can decide what to do about it, and a player who is told "no" has
 * nothing to decide.
 */
export function canAfford(pool: PoolState, cost: number): { ok: true } | { ok: false; reason: string } {
  if (cost <= pool.remaining) return { ok: true }
  return {
    ok: false,
    reason: `this needs ${cost} actions and the campaign has ${pool.remaining} left`,
  }
}

/**
 * The raid a campaign is on.
 *
 * The first raid whose shield is unbroken — and when every shield is broken,
 * `undefined`, because the hunt is over.
 */
export function currentRaid(state: CampaignState): string | undefined {
  return state.currentRaid
}
