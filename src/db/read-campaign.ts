import type { Db } from '@/db/database'
import { listChecks } from '@/db/repositories/checks'
import { findCampaign } from '@/db/repositories/campaigns'
import { listItemsUnlockedByRuns } from '@/db/repositories/items'
import { findBugReport, listBugReportsForRuns } from '@/db/repositories/reports'
import { listChildRuns, toRun, type RunRow } from '@/db/repositories/runs'
import { personPredicate } from '@/db/scope'
import { confirmEvidence, rejectEvidence, type ReviewSubject } from '@/domain/campaign/accept-finding'
import { buildCampaignState, type CampaignState } from '@/domain/campaign/campaign'
import { findingHeadline } from '@/domain/campaign/finding-headline'
import {
  buildCampaignReport,
  type CampaignReport,
} from '@/domain/campaign/campaign-report'
import {
  buildCampaignView,
  type CampaignCard,
  type CampaignCardView,
  type CampaignView,
} from '@/domain/campaign/campaign-view'
import { LEADS, LOOKS, findLead } from '@/domain/campaign/leads'
import { findProof, type Proof } from '@/domain/campaign/proof'
import { RAID_ORDER } from '@/domain/campaign/campaign'
import { replanForCheck } from '@/domain/plans/check-replans'
import { strongestFailure } from '@/domain/reports/build-report'
import type { PersonScope } from '@/domain/people/scope'
import type { TargetDeclaration } from '@/domain/targets/target-guard'
import type { StoredCheck, StoredRun, StoredBugReport } from '@/domain/reports/records'

/**
 * Reading a campaign back.
 *
 * The campaign's state is **computed from the stored rows**, every time it is
 * read — the same builder the arena uses, fed with what the database actually
 * holds. So the page cannot show a shield that is not broken, and a reader
 * who opens the database finds the same numbers (D-052's first rule: no number
 * the game invented).
 *
 * Nothing is cached: the page asks, the database answers, and the answer is
 * the campaign.
 */

/**
 * The runs of one campaign, oldest first.
 *
 * **The scope applies to the runs too.** A campaign is one person's hunt, so
 * its runs are that person's — and a run that somebody else made is not part
 * of this campaign's chain, even if its row names this campaign.
 */
function runsOfCampaign(db: Db, campaignId: string, scope: PersonScope): StoredRun[] {
  const where = personPredicate(scope)
  const rows = db.all<RunRow>(
    `SELECT * FROM test_runs WHERE campaign_id = ? AND ${where.sql} ORDER BY started_at, id`,
    [campaignId, ...where.params],
  )
  return rows.map(toRun)
}

/**
 * The state of one campaign, when the campaign is there.
 *
 * `undefined` when there is no such campaign — the caller decides what that
 * means.
 *
 * **A campaign that belongs to somebody else is not there.** The scope is
 * required (M8-T2, D-071), so naming another person's campaign id reads
 * nothing: the id is not the question, the owner is.
 */
export function readCampaignState(
  db: Db,
  campaignId: string,
  scope: PersonScope,
): CampaignState | undefined {
  const campaign = findCampaign(db, campaignId, scope)
  if (campaign === undefined) return undefined

  const runs = runsOfCampaign(db, campaignId, scope)
  const checks: StoredCheck[] = runs.flatMap((run) => listChecks(db, run.id))

  // The bug reports of **this** campaign's runs, and not the table's whole
  // contents: a report filed by a run outside the campaign is not the
  // campaign's finding, and counting it would put a number on the page that
  // the campaign's own rows do not support.
  const reports = listBugReportsForRuns(
    db,
    runs.map((run) => run.id),
  )

  return buildCampaignState({ campaign, runs, checks, reports })
}

/**
 * One card: a failed check that a player may prove again.
 *
 * A card is **not** a finding — it is a question. It names the run that
 * raised it, the check within that run, and what the check was about, so the
 * player can decide whether to spend the pool on proving it once more.
 */
export type { CampaignCard } from '@/domain/campaign/campaign-view'

/**
 * The cards of a campaign: its failed checks, oldest first.
 *
 * Only the checks that **failed** are cards. An inconclusive check says
 * nothing was established, and a check that passed says the opposite of what
 * a card is for.
 *
 * A run that came from the market names its lead, and a run that did not
 * names none — and a run with no lead cannot be proved again, because the
 * arena rebuilds the plan from the catalogue and the catalogue has no plan
 * for it. The page says so rather than offering a button that cannot work.
 */
export function readCampaignCards(db: Db, campaignId: string, scope: PersonScope): CampaignCard[] {
  // The predicate names its column: this query joins two tables, and the
  // owner is the **run's** column, not the check's.
  const where = personPredicate(scope, 'r.person_id')
  const rows = db.all<CardRow>(
    `SELECT c.run_id          AS run_id,
            c.check_index     AS check_index,
            c.kind            AS kind,
            c.strength        AS strength,
            c.says            AS says,
            c.reason          AS reason,
            r.mission_id      AS mission_id,
            r.lead_id         AS lead_id,
            r.confirmed_by    AS confirmed_by
       FROM verification_checks c
       JOIN test_runs r ON r.id = c.run_id
      WHERE r.campaign_id = ? AND c.verdict = 'fail' AND ${where.sql}
      ORDER BY r.started_at, c.check_index, c.id`,
    [campaignId, ...where.params],
  )

  return rows.map((row) => ({
    runId: row.run_id,
    ...(row.mission_id === null ? {} : { raidId: row.mission_id }),
    ...(row.lead_id === null ? {} : { leadId: row.lead_id }),
    // The row counts from one; the plan counts from zero.
    checkIndex: row.check_index - 1,
    kind: row.kind,
    // **The headline** ✅ ✅ — the target's own words, cut where the technical
    // detail begins ✅ ✅ (a **pure** rule ✅ ✅, in the domain ✅ ✅ ⇒ a page
    // cannot cut the words itself ✅ ✅ — rule 9 ✅ ✅).
    reasonHeadline: findingHeadline(row.reason),
    strength: row.strength,
    ...(row.says === null ? {} : { says: row.says }),
    reason: row.reason,
    ...(row.confirmed_by === null ? {} : { raisedBy: row.confirmed_by }),
  }))
}

type CardRow = {
  run_id: string
  mission_id: string | null
  lead_id: string | null
  confirmed_by: string | null
  check_index: number
  kind: string
  strength: string
  says: string | null
  reason: string
}

/**
 * The whole campaign, as the browser is shown it.
 *
 * **One builder, two callers.** The route answers the browser's question with
 * it, and the page renders it — so the JSON the page fetched and the HTML the
 * page rendered are the same campaign, and a reader who opens the database
 * finds the same numbers.
 *
 * The market is the **current raid's** market, and it is a fact about the
 * catalogue rather than about the rows: a probe for a raid the campaign has
 * not reached is not for sale yet.
 */
export function readCampaignView(
  db: Db,
  campaignId: string,
  scope: PersonScope,
  target: TargetDeclaration,
): CampaignView | undefined {
  const state = readCampaignState(db, campaignId, scope)
  if (state === undefined) return undefined

  const cards: CampaignCardView[] = readCampaignCards(db, campaignId, scope).map((card) =>
    describeCard(card, db, target, scope),
  )

  return buildCampaignView({
    state,
    cards,
    leads: LEADS,
    looks: LOOKS,
    raids: RAID_ORDER,
    target,
  })
}

/**
 * One card, with what a person may do about it (M4-T4).
 *
 * The card is a **question** — a failed check. Two things decide what may be
 * done with it:
 *
 * - **Whether it can be proved again.** A run that came from the market names
 *   its lead, and the catalogue can rebuild that lead's plan, so it can be
 *   proved. A run that names no lead cannot.
 * - **Whether it may be confirmed.** That is the same judgement the accept
 *   action makes (`judgeReview`), asked here without a person, so the card
 *   never offers a button that would be refused — and says why when it cannot.
 *
 * The proof is found among the rows by its **shape** (`src/domain/campaign/
 * proof.ts`): a re-verification runs the plan's prefix and makes that one
 * check alone.
 */
function describeCard(
  card: CampaignCard,
  db: Db,
  target: TargetDeclaration,
  scope: PersonScope,
): CampaignCardView {
  const lead = card.leadId === undefined ? undefined : findLead(card.leadId)
  const canProveAgain = lead !== undefined

  const facts = findReviewFacts(db, card, target, scope)

  // The same judgement the accept action makes, asked without a person — so
  // a card never offers a button that would be refused, and says why.
  const confirmation = confirmEvidence(facts.subject)
  const rejection = rejectEvidence(facts.subject)

  // A run files **one** report, and the report is about the run's strongest
  // failure. So a card for another check cannot change that report — and it
  // says so rather than offering a button that would be refused.
  //
  // **Both languages** ✅ ✅ — the room draws one language at a time ✅ ✅
  // (D-159 ✅ ✅) ⇒ a reason that carried only the English ✅ ✅ ⚠️ ✅ would
  // show a Thai player a sentence they cannot read ✅ ✅ ⚠️ ✅.
  const whyNot = !facts.isTheFinding
    ? {
        en: 'this run found more than one thing, and its report is about another check',
        th: 'รันนี้พบมากกว่าหนึ่งอย่าง และรายงานของมันเป็นเรื่องของข้อตรวจอื่น',
      }
    : confirmation.ok
      ? undefined
      : { en: confirmation.reason, th: confirmation.reasonTh }

  return {
    ...card,
    canProveAgain,
    ...(facts.report === undefined ? {} : { reviewStatus: facts.report.verificationStatus }),
    ...(facts.proof === undefined
      ? {}
      : { proofRunId: facts.proof.runId, proofVerdict: facts.proof.verdict }),
    ...(facts.proof?.confirmedBy === undefined
      ? {}
      : { proofApprovedBy: facts.proof.confirmedBy }),
    canConfirm: facts.isTheFinding && confirmation.ok,
    ...(whyNot === undefined ? {} : { whyNot }),
    canReject: facts.isTheFinding && rejection.ok,
  }
}

/**
 * Everything a review of a finding is made of.
 *
 * **One place, so the card and the action cannot disagree.** The card asks
 * *"may this be confirmed?"* and the accept action asks the same question and
 * is told the same answer — because both are handed the subject that is built
 * here, from the same rows, by the same code.
 */
export type ReviewFacts = {
  /** The report filed for the run, when there is one. */
  report?: StoredBugReport
  /** The run that proved the finding again, when there is one. */
  proof?: Proof
  /**
   * Is this check the one the run's report is about?
   *
   * A run files **one** report, and the report is about the run's strongest
   * failure — so a person may only conclude *that* finding.
   */
  isTheFinding: boolean
  /** The subject the judge is given. */
  subject: ReviewSubject
}

/**
 * The facts of a finding, from the rows.
 *
 * The report is the run's own row; the proof is a child run of the shape the
 * re-plan produces (see `findCardProof`); and the report's subject is the
 * run's strongest failure.
 */
export function findReviewFacts(
  db: Db,
  card: {
    runId: string
    checkIndex: number
    kind: string
    leadId?: string
    raisedBy?: string
  },
  target: TargetDeclaration,
  scope: PersonScope,
): ReviewFacts {
  const report = findBugReport(db, card.runId)
  const proof = findCardProof(db, card, target, scope)
  const isTheFinding = isReportSubject(db, card.runId, card.checkIndex)

  return {
    ...(report === undefined ? {} : { report }),
    ...(proof === undefined ? {} : { proof }),
    isTheFinding,
    subject: {
      ...(report === undefined
        ? {}
        : { report: { verificationStatus: report.verificationStatus } }),
      ...(card.raisedBy === undefined ? {} : { raisedBy: card.raisedBy }),
      ...(proof === undefined ? {} : { proof }),
    },
  }
}

/**
 * Is this check the one the run's report is about?
 *
 * The report is about the run's **strongest** failure — a failed rule beats
 * a failed value, and within one strength the first check wins — so a person
 * may only conclude that finding.
 */
function isReportSubject(db: Db, runId: string, checkIndex: number): boolean {
  const failed = listChecks(db, runId).filter((check) => check.verdict === 'fail')
  const strongest = strongestFailure(failed)
  return strongest !== undefined && strongest.index === checkIndex + 1
}

/**
 * The proof of a card, when the campaign holds one.
 *
 * The plan is rebuilt from the catalogue — the arena does not keep a plan, and
 * the text a plan types is never written down (D-036) — and the prefix that
 * reaches the card's check says how long the proof's plan must have been.
 *
 * The **accept action** asks the same question, so this is the one place the
 * answer is worked out: a card and an accept request cannot disagree about
 * whether the finding was proved again.
 */
export function findCardProof(
  db: Db,
  card: { runId: string; checkIndex: number; kind: string; leadId?: string },
  target: TargetDeclaration,
  scope: PersonScope,
): Proof | undefined {
  const lead = card.leadId === undefined ? undefined : findLead(card.leadId)
  if (lead === undefined) return undefined

  const replanned = replanForCheck(lead.build(target), card.checkIndex)
  if (!replanned.ok) return undefined

  const kind = replanned.plan.checks[0]?.kind ?? card.kind
  const children = listChildRuns(db, card.runId, scope)

  return findProof({
    runId: card.runId,
    expectedSteps: replanned.steps,
    expectedKind: kind,
    runs: children.map((run) => ({
      id: run.id,
      ...(run.parentRunId === undefined ? {} : { parentRunId: run.parentRunId }),
      ...(run.leadId === undefined ? {} : { leadId: run.leadId }),
      maxActions: run.maxActions,
      startedAt: run.startedAt,
      ...(run.confirmedBy === undefined ? {} : { confirmedBy: run.confirmedBy }),
    })),
    checks: children.flatMap((run) =>
      listChecks(db, run.id).map((check) => ({
        runId: check.runId,
        kind: check.kind,
        verdict: check.verdict,
      })),
    ),
  })
}

/**
 * The campaign report, from the rows.
 *
 * The same rule as the page: the report is a **function of the rows**, and the
 * page renders what this returns. A reader who opens the database finds the
 * same shields, the same waves and the same findings.
 */
export function readCampaignReport(
  db: Db,
  campaignId: string,
  scope: PersonScope,
): CampaignReport | undefined {
  const campaign = findCampaign(db, campaignId, scope)
  if (campaign === undefined) return undefined

  const runs = runsOfCampaign(db, campaignId, scope)
  const checks: StoredCheck[] = runs.flatMap((run) => listChecks(db, run.id))
  const reports = listBugReportsForRuns(
    db,
    runs.map((run) => run.id),
  )

  // **What the waves earned** (M9-T30 — D-121 ✅ ✅) — the rows decide ✅ ✅ ✅.
  //
  // **The read is scoped** ✅ ✅ ✅: the runs' ids ✅ ✅ ✅ and the owner ✅ ✅
  // ✅ are asked in **one** statement ✅ ✅ ✅ (M8-T2 ✅ ✅ ✅), so a row that
  // belongs to somebody else cannot answer ✅ ✅ ✅. And the ids are **this
  // hunt's own runs** ✅ ✅ ✅ — another hunt's wave is not this hunt's ✅ ✅
  // ✅.
  const items = listItemsUnlockedByRuns(
    db,
    scope,
    runs.map((run) => run.id),
  )

  return buildCampaignReport({
    campaign,
    runs,
    checks,
    reports,
    // **An item nobody earned by a run names no wave** ✅ ✅ ✅ — and a wave is
    // a run ✅ ✅ ✅ — so it is not the report's business ✅ ✅ ✅.
    items: items.flatMap((item) =>
      item.unlockedByRunId === undefined ? [] : [{ runId: item.unlockedByRunId, itemId: item.itemId }],
    ),
  })
}
