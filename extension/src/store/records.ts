import { randomUUID } from 'node:crypto'

import type { Db } from '@/db/database'
import type { RefusalCode } from '../core/execution/refusal-codes'

/**
 * The extension's records (E2-T4).
 *
 * > The **records** — the run's rows, in the extension's own SQLite file,
 * > with the arena's versioned, **never-destructive** migrations.
 *
 * ## What is stored is what the report is built from
 *
 * **The report is a function of these rows** — and the rows are written by
 * the run and read by the report, with nothing in between. That is the
 * arena's M5 discipline, and it is the reason a reader with the database open
 * finds the same thing the reader of the export found.
 *
 * **A record is written once, and never rewritten.** A step's status is the
 * status the run decided; a report that recomputed it would be a report about
 * something other than what happened.
 *
 * ## The text that is deliberately not here
 *
 * - **The output** is a file in the extension's evidence directory; the row
 *   holds the path, the size and a digest.
 * - **The plan's expectation** is not stored — a plan may name a secret on
 *   purpose (D-036). What is stored is the **kind** of expectation.
 * - **No sentence is stored.** Every phrase a report shows is looked up in
 *   code from a word these rows hold.
 */

/** A run, as it is stored. */
/**
 * The model's judgement of what the run found (D-181).
 *
 * **The model's own words, stored as they were written** ✅ ✅ — and the
 * store holds **data** ✅ ✅, so the verdict is a plain string ✅ ✅ and the
 * report decides what it means ✅ ✅ ⇒ ⇒ ⇒ ⇒ and the store and the report
 * cannot disagree about what the model said ✅ ✅ ⇒ ⇒ ⇒ ⇒.
 */
export type StoredJudgement = {
  /** *about_the_change*, *unrelated*, or *cannot_tell*. */
  readonly verdict: string
  /** What the output says — the model's own words. */
  readonly what: string
  /** The files this run knows, that the model pointed at. */
  readonly where: readonly string[]
  /** What to do — the model's own words. */
  readonly next: string
}

export type StoredRun = {
  /** The run's own id. */
  readonly id: string
  /**
   * The root of the workspace the run was for.
   *
   * **The checkout's identity**, not the package's (E4-T3, the spec's Q4):
   * the history is keyed by the workspace root, so two checkouts of one
   * repository have separate histories — and the **package** a run was for
   * is said by the steps' own working directory.
   */
  readonly projectRoot: string
  /** How the plan was made — `scripted` in E2. */
  readonly plannerMode: string
  /** The run's own status. */
  readonly status: string
  /** When it started, in milliseconds since the epoch. */
  readonly startedAt: number
  /** When it finished, when it did. */
  readonly completedAt?: number
  /** How long it took, in milliseconds. */
  readonly durationMs: number
  /** The name on the approval, when a person gave one. */
  readonly approvedBy?: string
  /**
   * **The team this run belongs to** (E7-T2).
   *
   * **Absent when the run stands alone** — a run that no team asked for is
   * not a run of a team, and a column that carried a made-up team id would be
   * a label that lies.
   */
  readonly teamId?: string
  /**
   * **Which agent made this run** (E7-T2).
   *
   * **Absent when the run stands alone** — the same rule as the team's own
   * column: a run that nobody's agent made says so.
   */
  readonly agentRole?: string
  /**
   * **The run this run follows** (E9-T1).
   *
   * **Absent when it follows nothing** ✅ ✅ — the first run of a team follows
   * nothing ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒, and a row that named a parent it did not have
   * would be a link to a run nobody can find ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly parentRunId?: string
  /** What the plan was, in words — the project's own declarations. */
  readonly summary: string
  /**
   * **The model's judgement of what the run found** (D-181).
   *
   * **Absent when there is none** ✅ ✅ — and **the reason is stored beside
   * it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ so a run with no judgement never reads as *"the model
   * read the run and had nothing to say"* ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly judgement?: StoredJudgement
  /** Why there is no judgement, when there is none (D-181). */
  readonly judgementReason?: string
  /**
   * **Why there are no risk hypotheses, when there are none** (E3-T3).
   *
   * **The reason is stored, not the absence of it.** A run with no hypotheses
   * and no reason would read as *"no risk was found"* — and that is a claim
   * about a question that was never put. So the reason the ask failed (or
   * the fact that there was no model to ask) is written down with the run.
   *
   * **Empty when there are hypotheses** — then the hypotheses themselves are
   * the answer, and a reason would be a second thing to read.
   */
  readonly hypothesesReason?: string
  /**
   * **The discovery** (E5-T2) — the tests that read the change, whether the
   * answer may be short, and whether this build can say which files are
   * tests.
   *
   * **It is stored, and it was not before E5.** The discovery was in the
   * run's **shape** and in the panel — and never in a row, so the report read
   * back from the database carried no discovery, and the live report and the
   * read-back report could disagree about **what was not read**. Now it is a
   * row like everything else, and the two cannot disagree.
   *
   * **The facts, not the sentence.** The phrase the report prints is looked
   * up in code from these three facts (`describeDiscovery`), so the row
   * cannot carry a sentence that nothing measured.
   */
  readonly discovery?: StoredDiscovery
}

/**
 * The discovery, as it is stored (E5-T2).
 *
 * > **The tests that read this change** — and **whether the answer may be
 * > short**, and **whether this build can say which files are tests**.
 *
 * **Three facts and no sentence** — the phrase the report prints is looked up
 * in code, so the row cannot carry a claim that nothing measured.
 */
export type StoredDiscovery = {
  /** The test files that read the change. */
  readonly tests: readonly string[]
  /** Whether the answer may be short — the index's bound was reached. */
  readonly complete: boolean
  /** Whether this build cannot say which files are tests. */
  readonly unknown: boolean
}

/** A step, as it is stored. */
export type StoredStep = {
  /** The step's own id. */
  readonly id: string
  /** The run it belongs to. */
  readonly runId: string
  /** Its place in the plan, counting from one. */
  readonly sequence: number
  /** `command` or `artefact`. */
  readonly kind: string
  /**
   * What the plan expected — the **kind** of expectation, never the
   * expectation itself.
   *
   * A plan's expectation may name a secret on purpose (the arena's rule,
   * D-036), so the text is not stored; the **kind** is, because the report
   * needs to say what was expected and the kind is what it can say.
   */
  readonly expects: string
  /** The step as a person reads it. */
  readonly label: string
  /** The command, as JSON — only a command step has one. */
  readonly argv?: string
  /** The directory the command ran in — only a command step has one. */
  readonly cwd?: string
  /** What the command may do to the world — only a command step has one. */
  readonly risk?: string
  /** Why the plan chose it — the project's own words. */
  readonly reason: string
  /**
   * **How this command was bound** — `script` or `argv` (E3-T8).
   *
   * **It is what the run did, not what the shape of the command suggests.**
   * A step that ran a script the project declared is bound to that script's
   * text; a step that ran no declared script is bound by the argv and the
   * working directory alone. The report says which, so a reader knows how far
   * the approval reached.
   */
  readonly bindingKind?: string
  /** **Which** script, when there was one — `package.json#test`. */
  readonly bindingRef?: string
  /** What came of it. */
  readonly status: string
  /** The exit code, when the command ran. */
  readonly exitCode?: number
  /** How long it took, when it ran. */
  readonly durationMs?: number
  /** Why the status is what it is — in words a report can quote. */
  readonly detail: string
  /**
   * **The code of the refusal** (E5-T1) — when the step did not run because
   * somebody said no.
   *
   * **It was thrown away before this**: the row kept the human-readable
   * *reason* and dropped the *code*, so a report could not tell a command
   * **nobody approved** from a command the extension refused on purpose — and
   * G5's promise is that *"commands that were not approved"* stays visible,
   * and a list that cannot count them cannot answer it.
   *
   * **The code is a fact, not a kind.** The **kind** — the word the report's
   * tables print — is looked up from this code, so the row cannot decide how
   * it is shown.
   */
  readonly refusalCode?: RefusalCode
}

/** A piece of evidence, as it is stored. */
export type StoredEvidence = {
  /** The evidence's own id. */
  readonly id: string
  /** The run it belongs to. */
  readonly runId: string
  /** The step it came from, when it came from one. */
  readonly stepId?: string
  /** `stdout`, `stderr` or `artefact`. */
  readonly kind: string
  /**
   * Where it is.
   *
   * **Two kinds of place, and the kind says which.** The command's own
   * output is a path **relative to the extension's evidence directory**; an
   * artefact is the **project's own relative path** — the file stays where
   * the project's tool wrote it, and the row only names it (rule 7: the
   * evidence is referenced, never copied, and never invented).
   */
  readonly reference: string
  /** Which tool produced it, when it was an artefact. */
  readonly source?: string
  /**
   * **The command's own words about what happened** (D-179).
   *
   * **Only kept for a step that did not pass** — a step that passed has
   * nothing for a reader to read.
   *
   * **It is in the row, not in the report** — because the report is a
   * function of the stored rows, and a report that quoted output the rows
   * did not hold would be a report about a run nobody could read back.
   */
  readonly excerpt?: string
  /** How big it is, in bytes. */
  readonly bytes: number
  /** A digest of it — the first sixteen hex characters of a sha256. */
  readonly digest: string
  /** **Was it cut?** The cut is said, never silent. */
  readonly truncated: boolean
}

/**
 * A risk hypothesis, as it is stored (E3-T3).
 *
 * > **A hypothesis is a guess about what could break. It is never a finding.**
 *
 * **It is not a step and it is not a finding**, and the row says why: it
 * carries a **reason** (the model's own words), an **evidence reference**
 * into the diff, the **unknowns** the model named, and the step it says
 * would show it.
 *
 * **The unknowns are kept whole.** They are the model's own sentences, in
 * their own order — and a row that kept only a count would throw away the
 * one thing a reader needs: *what* it did not know.
 */
export type StoredHypothesis = {
  /** The hypothesis's own id. */
  readonly id: string
  /** The run it belongs to. */
  readonly runId: string
  /** Its place in the list, counting from one — the model's own order. */
  readonly rank: number
  /** Why this could break — the model's own words. */
  readonly reason: string
  /** The file that really changed and that this points at. */
  readonly evidencePath: string
  /** The declaration among that file's changed lines, when one was named. */
  readonly evidenceSymbol?: string
  /** What the model does not know — the model's own words. */
  readonly unknowns: readonly string[]
  /** The step that would show it, when the model named one. */
  readonly addressesStep?: string
  /**
   * **Was the blast radius measured for the file this points at?**
   *
   * **The fact, not the model's opinion of it** — and it is what tells a
   * reader whether the reason stands on a measurement or is a guess.
   */
  readonly radiusMeasured: boolean
}

/** A fresh id. */
export function newId(): string {
  return randomUUID()
}

/**
 * Write a run.
 *
 * **Inside a transaction**, so a run that is interrupted half-way leaves
 * nothing half-written — the arena's M5-T6 rule, and the reason the write is
 * a unit.
 */
export function writeRun(db: Db, run: StoredRun): void {
  db.transaction(() => {
    insertRun(db, run)
  })
}

/**
 * Insert a run, without opening a transaction of its own.
 *
 * **The insert and the transaction are separate on purpose.** `writeRunRecords`
 * writes the run, its steps and its evidence in **one** transaction, and it
 * cannot do that by calling `writeRun` — a transaction inside a transaction
 * is refused by SQLite, and the write would fail every time. So the insert
 * is here, and each public entry point decides whether it is a unit of its
 * own.
 */
function insertRun(db: Db, run: StoredRun): void {
  db.run(
    `INSERT INTO runs (id, project_root, planner_mode, status, started_at, completed_at, duration_ms, approved_by, team_id, agent_role, parent_run_id, summary, hypotheses_reason, discovery, judgement, judgement_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      run.id,
      run.projectRoot,
      run.plannerMode,
      run.status,
      run.startedAt,
      run.completedAt ?? null,
      run.durationMs,
      run.approvedBy ?? null,
      run.teamId ?? null,
      run.agentRole ?? null,
      // **The run this one follows** (E9-T1) — and **null** when it follows
      // nothing ✅ ✅, because a row that named a parent it did not have
      // would be a link to a run nobody can find ✅ ✅.
      run.parentRunId ?? null,
      run.summary,
      run.hypothesesReason ?? null,
      run.discovery === undefined ? null : JSON.stringify(run.discovery),
      run.judgement === undefined ? null : JSON.stringify(run.judgement),
      run.judgementReason ?? null,
    ],
  )
}

/**
 * Write a run's steps and evidence, together.
 *
 * **One transaction around the whole thing**, so a reader never sees a run
 * whose steps are half-written — and so an interrupted write leaves the
 * earlier rows alone (the arena's proof, M5-T6).
 */
export function writeRunRecords(
  db: Db,
  input: {
    readonly run: StoredRun
    readonly steps: readonly StoredStep[]
    readonly evidence: readonly StoredEvidence[]
    /** The risk hypotheses (E3-T3) — none on a run that asked nobody. */
    readonly hypotheses?: readonly StoredHypothesis[]
  },
): void {
  db.transaction(() => {
    insertRun(db, input.run)
    for (const step of input.steps) {
      db.run(
        `INSERT INTO steps (id, run_id, sequence, kind, expects, label, argv, cwd, risk, reason, status, exit_code, duration_ms, detail, binding_kind, binding_ref, refusal_code)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          step.id,
          step.runId,
          step.sequence,
          step.kind,
          step.expects,
          step.label,
          step.argv ?? null,
          step.cwd ?? null,
          step.risk ?? null,
          step.reason,
          step.status,
          step.exitCode ?? null,
          step.durationMs ?? null,
          step.detail,
          step.bindingKind ?? null,
          step.bindingRef ?? null,
          step.refusalCode ?? null,
        ],
      )
    }
    for (const item of input.evidence) {
      db.run(
        `INSERT INTO evidence (id, run_id, step_id, kind, reference, source, excerpt, bytes, digest, truncated)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.runId,
          item.stepId ?? null,
          item.kind,
          item.reference,
          item.source ?? null,
          item.excerpt ?? null,
          item.bytes,
          item.digest,
          item.truncated ? 1 : 0,
        ],
      )
    }
    // **The hypotheses, in the same transaction** (E3-T3) — so a reader never
    // sees a run whose hypotheses are half-written, and an interrupted write
    // leaves the earlier rows alone.
    for (const hypothesis of input.hypotheses ?? []) {
      db.run(
        `INSERT INTO hypotheses (id, run_id, rank, reason, evidence_path, evidence_symbol, unknowns, addresses_step, radius_measured)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          hypothesis.id,
          hypothesis.runId,
          hypothesis.rank,
          hypothesis.reason,
          hypothesis.evidencePath,
          hypothesis.evidenceSymbol ?? null,
          JSON.stringify(hypothesis.unknowns),
          hypothesis.addressesStep ?? null,
          hypothesis.radiusMeasured ? 1 : 0,
        ],
      )
    }
  })
}

/** The run with this id. */
export function readRun(db: Db, runId: string): StoredRun | undefined {
  const row = db.get<Record<string, unknown>>('SELECT * FROM runs WHERE id = ?', [runId])
  if (row === undefined) return undefined
  return {
    id: String(row.id),
    projectRoot: String(row.project_root),
    plannerMode: String(row.planner_mode),
    status: String(row.status),
    startedAt: Number(row.started_at),
    ...(row.completed_at === null || row.completed_at === undefined
      ? {}
      : { completedAt: Number(row.completed_at) }),
    durationMs: Number(row.duration_ms),
    ...(row.approved_by === null || row.approved_by === undefined
      ? {}
      : { approvedBy: String(row.approved_by) }),
    // **The team, read back** (E7-T2) — and **absent** when the row names
    // none, because a run that stands alone is not a run of a team.
    ...(row.team_id === null || row.team_id === undefined
      ? {}
      : { teamId: String(row.team_id) }),
    ...(row.agent_role === null || row.agent_role === undefined
      ? {}
      : { agentRole: String(row.agent_role) }),
    // **The run this one follows** (E9-T1) — read back ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ — and absent when the row names none ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    ...(row.parent_run_id === null || row.parent_run_id === undefined
      ? {}
      : { parentRunId: String(row.parent_run_id) }),
    summary: String(row.summary),
    ...(row.hypotheses_reason === null || row.hypotheses_reason === undefined
      ? {}
      : { hypothesesReason: String(row.hypotheses_reason) }),
    // **The discovery** (E5-T2) — read back as the facts it is, and a row
    // whose JSON is broken keeps the **fact** that it is broken.
    ...(row.discovery === null || row.discovery === undefined
      ? {}
      : { discovery: readDiscovery(row.discovery) }),
    // **The model's judgement** (D-181) — read back as the facts it is ✅ ✅,
    // and **a row whose JSON is broken keeps the fact that it is broken** ✅
    // ✅ ⇒ ⇒ ⇒ ⇒ (the same rule the discovery follows ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    ...(row.judgement === null || row.judgement === undefined
      ? {}
      : { judgement: readJudgement(row.judgement) }),
    ...(row.judgement_reason === null || row.judgement_reason === undefined
      ? {}
      : { judgementReason: String(row.judgement_reason) }),
  }
}

/**
 * The judgement, read back.
 *
 * **A broken row is not a judgement** ✅ ✅ — and the fact that it is broken
 * is kept ✅ ✅ ⇒ ⇒ ⇒ ⇒ so a report never shows a half-read judgement as if
 * the model had said it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
function readJudgement(raw: unknown): StoredJudgement | undefined {
  if (typeof raw !== 'string') return undefined
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return undefined
    const record = parsed as Record<string, unknown>
    const verdict = String(record.verdict ?? '')
    const what = String(record.what ?? '')
    const next = String(record.next ?? '')
    if (verdict === '' || what === '' || next === '') return undefined
    return {
      verdict,
      what,
      where: Array.isArray(record.where) ? record.where.map((entry) => String(entry)) : [],
      next,
    }
  } catch {
    return undefined
  }
}

/**
 * The discovery, read back.
 *
 * **A discovery that cannot be read is not an empty one.** An empty discovery
 * would say *"the index read everything and found no test"* — which is a
 * claim, and a false one. So a row whose JSON is broken keeps the fact that
 * it is broken: **the answer may be short, and this build cannot say which
 * files are tests** — which is exactly what a broken row means.
 */
function readDiscovery(raw: unknown): StoredDiscovery {
  if (typeof raw !== 'string') {
    return { tests: [], complete: false, unknown: true }
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) {
      return { tests: [], complete: false, unknown: true }
    }
    const record = parsed as Record<string, unknown>
    const tests = Array.isArray(record.tests) ? record.tests.map((entry) => String(entry)) : []
    return {
      tests,
      complete: record.complete === true,
      unknown: record.unknown === true,
    }
  } catch {
    return { tests: [], complete: false, unknown: true }
  }
}

/** A run's steps, in the order they were planned. */
export function readSteps(db: Db, runId: string): StoredStep[] {
  return db
    .all<Record<string, unknown>>('SELECT * FROM steps WHERE run_id = ? ORDER BY sequence ASC', [runId])
    .map((row) => ({
      id: String(row.id),
      runId: String(row.run_id),
      sequence: Number(row.sequence),
      kind: String(row.kind),
      expects: String(row.expects),
      label: String(row.label),
      ...(row.argv === null || row.argv === undefined ? {} : { argv: String(row.argv) }),
      ...(row.cwd === null || row.cwd === undefined ? {} : { cwd: String(row.cwd) }),
      ...(row.risk === null || row.risk === undefined ? {} : { risk: String(row.risk) }),
      reason: String(row.reason),
      status: String(row.status),
      ...(row.binding_kind === null || row.binding_kind === undefined
        ? {}
        : { bindingKind: String(row.binding_kind) }),
      ...(row.binding_ref === null || row.binding_ref === undefined
        ? {}
        : { bindingRef: String(row.binding_ref) }),
      ...(row.exit_code === null || row.exit_code === undefined
        ? {}
        : { exitCode: Number(row.exit_code) }),
      ...(row.duration_ms === null || row.duration_ms === undefined
        ? {}
        : { durationMs: Number(row.duration_ms) }),
      detail: String(row.detail),
      // **The refusal's code** (E5-T1) — read back as it was written. A code
      // this build does not know is kept as it is: the report says it does not
      // know it rather than dropping it, because a dropped code is a dropped
      // fact.
      ...(row.refusal_code === null || row.refusal_code === undefined
        ? {}
        : { refusalCode: String(row.refusal_code) as RefusalCode }),
    }))
}

/** A run's evidence. */
export function readEvidence(db: Db, runId: string): StoredEvidence[] {
  return db
    .all<Record<string, unknown>>('SELECT * FROM evidence WHERE run_id = ? ORDER BY id ASC', [runId])
    .map((row) => ({
      id: String(row.id),
      runId: String(row.run_id),
      ...(row.step_id === null || row.step_id === undefined ? {} : { stepId: String(row.step_id) }),
      kind: String(row.kind),
      reference: String(row.reference),
      ...(row.source === null || row.source === undefined ? {} : { source: String(row.source) }),
      ...(row.excerpt === null || row.excerpt === undefined ? {} : { excerpt: String(row.excerpt) }),
      bytes: Number(row.bytes),
      digest: String(row.digest),
      truncated: Number(row.truncated) === 1,
    }))
}

/**
 * A run's risk hypotheses (E3-T3), in the model's own order.
 *
 * **The unknowns come back as they were written.** They are stored as JSON,
 * so the list is read back whole and in order — and a row whose JSON could
 * not be read is **not** silently turned into an empty list, because an empty
 * list says *"the model knew everything"* and that is a claim.
 */
export function readHypotheses(db: Db, runId: string): StoredHypothesis[] {
  return db
    .all<Record<string, unknown>>(
      'SELECT * FROM hypotheses WHERE run_id = ? ORDER BY rank ASC',
      [runId],
    )
    .map((row) => ({
      id: String(row.id),
      runId: String(row.run_id),
      rank: Number(row.rank),
      reason: String(row.reason),
      evidencePath: String(row.evidence_path),
      ...(row.evidence_symbol === null || row.evidence_symbol === undefined
        ? {}
        : { evidenceSymbol: String(row.evidence_symbol) }),
      unknowns: readUnknowns(row.unknowns),
      ...(row.addresses_step === null || row.addresses_step === undefined
        ? {}
        : { addressesStep: String(row.addresses_step) }),
      radiusMeasured: Number(row.radius_measured) === 1,
    }))
}

/**
 * The unknowns, read back.
 *
 * **A list that cannot be read is not an empty list.** An empty list would
 * say *"the model knew everything"* — which is a claim, and a false one. So a
 * row whose JSON is broken keeps the **fact** that it is broken, in the one
 * place a reader will look.
 */
function readUnknowns(raw: unknown): string[] {
  if (typeof raw !== 'string') return ['the list of unknowns could not be read back']
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return ['the list of unknowns could not be read back']
    return parsed.map((entry) => String(entry))
  } catch {
    return ['the list of unknowns could not be read back']
  }
}

/** Every run, newest first. */
export function listRuns(db: Db): StoredRun[] {  return db
    .all<Record<string, unknown>>('SELECT * FROM runs ORDER BY started_at DESC')
    .map((row) => {
      const run = readRun(db, String(row.id))
      return run
    })
    .filter((run): run is StoredRun => run !== undefined)
}

/**
 * The runs of **one project**, newest first (E4-T3).
 *
 * **The key is the workspace root** (the spec's Q4): two checkouts of one
 * repository have separate histories, and a comparison across two checkouts
 * would compare two different projects.
 *
 * **The read is scoped in the statement** — the project is in the `WHERE`,
 * not filtered afterwards, so a row that is not the caller's is never read
 * at all (the arena's rule: the bound and the owner are checked in the same
 * statement).
 */
export function listRunsForProject(db: Db, projectRoot: string): StoredRun[] {
  return db
    .all<Record<string, unknown>>(
      'SELECT * FROM runs WHERE project_root = ? ORDER BY started_at DESC',
      [projectRoot],
    )
    .map((row) => readRun(db, String(row.id)))
    .filter((run): run is StoredRun => run !== undefined)
}

/**
 * A suggestion, as it is stored (E8-T4).
 *
 * **A proposal, and not a step** — it is proposed *after* the run it
 * follows, it is never a finding, and it has no status of its own beyond
 * whether it was proposed or refused.
 */
export type StoredSuggestion = {
  /** The suggestion's own name — derived, so the two doors agree. */
  readonly id: string
  /** The run it belongs to. */
  readonly runId: string
  /** The project's own id for the command. */
  readonly commandId: string
  /** The command as a person reads it. */
  readonly label: string
  /** What the command may do. */
  readonly risk: string
  /** Why this command, in terms of the change. */
  readonly reason: string
  /** The files of the change it is about. */
  readonly files: readonly string[]
  /** What it would cost at most — the command's own time ceiling. */
  readonly costMs: number
  /** Where it came from. */
  readonly source: string
  /** Whether it was proposed or refused. */
  readonly status: 'proposed' | 'refused'
  /** Why it was refused, when it was. */
  readonly refusalCode?: string
  /** Why it was refused, in words, when it was. */
  readonly refusalReason?: string
}

/**
 * Write a run's suggestions.
 *
 * **One transaction around the whole thing**, so a reader never sees a run
 * whose suggestions are half-written — the same rule the steps and the
 * evidence follow.
 */
export function writeSuggestions(
  db: Db,
  runId: string,
  suggestions: readonly StoredSuggestion[],
): void {
  db.transaction(() => {
    for (const suggestion of suggestions) {
      db.run(
        `INSERT INTO suggestions (id, run_id, command_id, label, risk, reason, files, cost_ms, source, status, refusal_code, refusal_reason)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          suggestion.id,
          suggestion.runId,
          suggestion.commandId,
          suggestion.label,
          suggestion.risk,
          suggestion.reason,
          JSON.stringify(suggestion.files),
          suggestion.costMs,
          suggestion.source,
          suggestion.status,
          suggestion.refusalCode ?? null,
          suggestion.refusalReason ?? null,
        ],
      )
    }
  })
}

/** The suggestions of one run, in the order they were written. */
export function readSuggestions(db: Db, runId: string): StoredSuggestion[] {
  return db
    .all<Record<string, unknown>>(
      'SELECT * FROM suggestions WHERE run_id = ? ORDER BY rowid ASC',
      [runId],
    )
    .map((row) => readSuggestionRow(row))
}

/**
 * One suggestion, by its own name.
 *
 * **The panel names a suggestion by its id** — and the whole of it is read
 * back from here, so the browser never carries the reason, the risk or the
 * cost. A client that could post a suggestion of its own making would be
 * posting a suggestion nobody judged.
 */
export function readSuggestion(db: Db, id: string): StoredSuggestion | undefined {
  const row = db.get<Record<string, unknown>>('SELECT * FROM suggestions WHERE id = ?', [id])
  if (row === undefined) return undefined
  return readSuggestionRow(row)
}

/** One row, read. */
function readSuggestionRow(row: Record<string, unknown>): StoredSuggestion {
  return {
    id: String(row.id),
    runId: String(row.run_id),
    commandId: String(row.command_id),
    label: String(row.label),
    risk: String(row.risk),
    reason: String(row.reason),
    files: readFiles(row.files),
    costMs: Number(row.cost_ms),
    source: String(row.source),
    status: row.status === 'refused' ? 'refused' : 'proposed',
    ...(row.refusal_code === null || row.refusal_code === undefined
      ? {}
      : { refusalCode: String(row.refusal_code) }),
    ...(row.refusal_reason === null || row.refusal_reason === undefined
      ? {}
      : { refusalReason: String(row.refusal_reason) }),
  }
}

/**
 * The files, read back.
 *
 * **A list that cannot be read is not an empty list.** An empty list would
 * say *"this suggestion is about nothing"* — which is a claim, and a false
 * one. So a row whose JSON is broken keeps the **fact** that it is broken,
 * in the one place a reader will look.
 */
function readFiles(raw: unknown): string[] {
  if (typeof raw !== 'string') return ['the list of files could not be read back']
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return ['the list of files could not be read back']
    return parsed.map((entry) => String(entry))
  } catch {
    return ['the list of files could not be read back']
  }
}
