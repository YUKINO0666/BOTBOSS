/**
 * The records, as they are stored.
 *
 * Spec §7 lists the data model — Mission, TestRun, TestStep, Evidence,
 * BugReport — and this module is what those look like once they are **rows**.
 * It is pure: no SQLite, no I/O, no framework. The repositories in
 * `src/db/repositories/` read and write these; the report builder reads them
 * and says what a run found.
 *
 * ## Why the stored shape is not the domain shape
 *
 * A row is flat: a column is a string, a number or nothing at all. The
 * domain's shapes are richer — a `TestStep` in the domain knows the action it
 * ran, while a row knows the action's **type** and a **sanitised** account of
 * its input. So the row is deliberately the smaller thing: it is what may be
 * written down and read back later, and it never carries a credential.
 *
 * The fields `status`, `kind`, `strength` and friends are plain strings
 * rather than unions on purpose: a row may hold a value this version of the
 * code does not know, and a reader that refused to show it would be a reader
 * that hides history. The report builder is where those strings are judged.
 */

/** A mission, as it is stored. */
export type StoredMission = {
  id: string
  title: string
  description: string
  objective: string
  targetType: string
  difficulty: string
  createdAt: number
}

/**
 * A campaign, as it is stored (M4-T9).
 *
 * A campaign is **one player's hunt through the shop**: a pool of actions to
 * spend, one shield per raid, and the runs that made up the hunt.
 *
 * The row holds the **ledger** — the pool's total and what has been spent —
 * and not a summary of the hunt. The runs, their checks and their reports are
 * rows of their own, and the campaign's state is *computed* from them
 * (`src/domain/campaign/campaign.ts`). So a number that appears in two places
 * appears in one place only: the ledger here, and the count of the runs
 * somewhere else.
 */
export type StoredCampaign = {
  id: string
  /**
   * The person the campaign belongs to (M8-T2, D-071).
   *
   * **The hunt is one person's.** A campaign holds a pool of actions and a
   * chain of runs, and in the room two people may not share one: the pool
   * would be one pool for two hunters, and the second would spend what the
   * first had earned.
   *
   * Absent on a row written before the room existed. Such a row belongs to
   * **nobody**, and a reader says so rather than guess — except on loopback,
   * where the machine is the perimeter and the row was the operator's.
   */
  personId?: string
  /** The campaign's name, as the player saw it. */
  name: string
  startedAt: number
  completedAt?: number
  /** The whole campaign's action pool. */
  actionBudget: number
  /** How much of the pool has been spent. */
  actionsUsed: number
  /**
   * How much of the pool is **claimed** — approved runs that have not
   * finished yet.
   *
   * The pool is `actionBudget - actionsUsed - actionsReserved`. The claim is
   * counted apart from the spending so that two approvals arriving at the
   * same moment cannot both spend what is left (D-034: the budget is hard).
   */
  actionsReserved: number
  /** `active` or `complete`. */
  status: string
}

/** A run, as it is stored. */
export type StoredRun = {
  id: string
  /**
   * The person the run belongs to (M8-T2, D-071).
   *
   * **A run is one person's work.** In the room, the report of one person's
   * run is not another person's to read, and the evidence the run gathered is
   * the run's own — the report points at it, and the point must not be a door
   * into somebody else's work.
   *
   * Absent on a row written before the room existed: such a row belongs to
   * **nobody**, and a reader says so rather than guess.
   */
  personId?: string
  /** Absent when the plan was refused before it named a mission. */
  missionId?: string
  /**
   * The objective a person wrote (M11-T1).
   *
   * **The person's own words** ✅ — the question the run was for ✅ — and it is
   * here because the report has to **name** it ✅. Absent for every run that
   * was not somebody's own question ✅ ✅: a mission run ✅, a level run ✅, a
   * market run ✅ — and the report then says what that run was for ✅ (the
   * mission's own objective ✅, or the level's ✅).
   */
  objective?: string
  /** The campaign the run belongs to, when it belongs to one. */
  campaignId?: string
  /**
   * The lead the run was bought with, when it was bought with one.
   *
   * The leads live in the source, not in the database, so this is the name
   * and not a reference. It is what lets the arena rebuild that run's plan
   * later and **prove it again** (M4-T7) — without keeping the text the plan
   * typed anywhere (D-036).
   */
  leadId?: string
  /**
   * The quick look the run was bought with, when it was bought with one
   * (D-125).
   *
   * **A look is not a lead** — it claims nothing and it enters no raid — so
   * it is recorded apart from the lead, and a run names one or the other and
   * never both.
   */
  lookId?: string
  /**
   * The run this one follows.
   *
   * A wave follows the wave before it: the first wave of a raid follows
   * nothing, and a re-verification follows the run whose finding it is
   * proving again. The chain is what makes a campaign a hunt rather than a
   * list of runs.
   */
  parentRunId?: string
  /**
   * Which agent the run belongs to (D-061, M7).
   *
   * `explorer` or `chaos` — the two roles that act. The Planner and the
   * Verifier are roles that judge, not agents that act, so they never name a
   * run. Absent on rows written before migration v4 and on rows of a run that
   * belongs to no team, and a reader must show that absence rather than guess
   * an agent for it.
   */
  agentRole?: string
  /**
   * Which team the run is in (D-061, M7).
   *
   * The id of the run that **started** the team — the Explorer's run. The
   * team is that run and the runs that name it, so a reader with the database
   * open finds the same team the panel shows.
   */
  teamId?: string
  /**
   * The level the run played, when it played one (M9-T14, D-098).
   *
   * **Absent for a run that was not a level run** — a mission run, or a run
   * from before the roguelike existed. The run does not know its level: the
   * level's door does, and the door writes it onto the row (the same way the
   * campaign, the wave and the agent are the arena's bookkeeping rather than
   * the run's own).
   *
   * The level is **not** a public thing in full — it holds a boss, and the
   * boss names the fault (D-072 §5). So this row carries the **id** and the
   * boss stays in its own table, joined only on the server.
   */
  levelId?: string
  /**
   * The item the run carried, when it carried one (M9-T13, D-073).
   *
   * The item is **the server's**: the browser names it by id, and the server
   * looks it up and checks the person owns it (D-073 §3). So the id is a
   * **name**, not a reference — the words for an item live where the item is
   * defined (`src/domain/rogue/item/`), and this row says only which one.
   */
  itemId?: string
  /**
   * The effect that fired, and how much of it (D-073 §5).
   *
   * **The effect is recorded when it fires**, not inferred afterwards from
   * the rows — a report that reconstructed the effect would be a report that
   * guesses. So a **null effect means the item did not fire**, and the report
   * says so (D-073 §3's first rule: an item that does not fire says so).
   */
  itemEffect?: string
  itemEffectCount?: number
  targetUrl: string
  /** Where the run got to: `verifying`, `inconclusive`, `infra_failure`, … */
  status: string
  startedAt: number
  completedAt?: number
  actionCount: number
  /** One sentence a reader can quote: what the run found. */
  resultSummary: string
  /** `scripted` or `llm` — rule 8: a run says where its plan came from. */
  plannerMode: string
  stopReason: string
  stopDetail: string
  maxActions: number
  elapsedMs: number
  /** Who approved the plan. A name, never a credential. */
  confirmedBy?: string
}

/**
 * A level, as it is stored (M9-T12, D-098).
 *
 * **The public half of a level, and only that.** The row carries the seed,
 * the app, the objective, the boss's **brief** and the author — and the
 * boss's *family* lives in another table and is not here (D-072 §5). A reader
 * that could name the family would hand a player the answer.
 *
 * The `brief` is the raw JSON the row holds: it is **not** parsed here. A row
 * is a row — the report's builder is where a shape is judged, because a row
 * may hold a value this version of the code does not know (see this module's
 * note on plain strings).
 */
export type StoredLevel = {
  /** The level's id — `level:<seed>`. */
  id: string
  /** The seed the level was drawn from. */
  seed: string
  /** Which project under test the level is a level of. */
  app: string
  /** The sentence the player was set. */
  objective: string
  /**
   * The same sentence in Thai.
   *
   * **Absent when the row does not hold one** ✅ ✅ — a row written before
   * migration v8 ✅ ✅ — and then the report shows the English one alone ✅
   * ✅.
   */
  objectiveTh?: string
  /** The boss's public face, as the row holds it. */
  brief: unknown
  /** Who wrote the level: `procedural` or `llm` (rule 8). */
  author: string
}

/** A step, as it is stored. */
export type StoredStep = {
  id: string
  runId: string
  /** The step's place in the plan, counted from 1. */
  sequence: number
  /** Which agent ran it. */
  agentRole: string
  actionType: string
  /**
   * The action, as it may be written down.
   *
   * A step that typed something keeps a **length and a digest** of it, never
   * the text (D-036). The shape is the action's own, with the typed text
   * replaced.
   */
  sanitizedActionInput: string
  status: string
  /** What the step was for, when the plan said so. */
  expectedOutcome?: string
  /** What the step brought back — the target's own words. */
  actualOutcome?: string
  errorMessage?: string
  durationMs?: number
}

/** A check, as it is stored. */
export type StoredCheck = {
  id: string
  runId: string
  /** The check's place in the plan's list of checks, counted from 1. */
  index: number
  /** Which kind of check it was. */
  kind: string
  /** `rule` or `value` — whether a failure means the target contradicts itself. */
  strength: string
  /** `pass`, `fail` or `inconclusive`. */
  verdict: string
  /** What the check found, in words a report can quote. */
  reason: string
  /**
   * What the check was **about**, in the verifier's own words.
   *
   * Added in migration v3, so it is absent on rows written before it — and a
   * reader shows the reason alone when there is no "about" to show.
   */
  says?: string
  /** How many observations the verdict was drawn from. */
  evidenceCount: number
}

/** A piece of evidence, as it is stored. */
export type StoredEvidence = {
  id: string
  runId: string
  /** Which step the evidence belongs to, when it belongs to one. */
  stepId?: string
  type: string
  /** Where the file is, relative to the evidence store's root. */
  relativePath: string
  description: string
  createdAt: number
}

/** A bug report, as it is stored (spec §7). */
export type StoredBugReport = {
  id: string
  runId: string
  title: string
  description: string
  /** `low`, `medium`, `high` or `critical`. */
  severity: string
  /** How sure the verdict is, from 0 to 1. */
  confidence: number
  /** `unverified`, `needs_review`, `verified`, `rejected` or `blocked`. */
  verificationStatus: string
  /** The steps a reader can follow, one per line. */
  reproductionSteps: readonly string[]
  expectedBehavior: string
  actualBehavior: string
  /** The evidence this report leans on. */
  evidenceIds: readonly string[]
  createdAt: number
}
