import { appendFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

import {
  DEFAULT_EVIDENCE_QUOTA,
  decideEvidenceWrite,
  type EvidenceItem,
  type EvidenceKind,
  type EvidenceQuota,
} from '@/domain/evidence/evidence-policy'
import { safeArtifactName, safeRunId } from '@/domain/evidence/evidence-names'
import { EVIDENCE_LOCK_WAIT_MS } from '@/domain/evidence/evidence-lock'
import type { ScreenshotSaveResult } from '@/domain/actions/action-outcome'
import {
  boundConsoleLine,
  droppedConsoleNote,
  MAX_CONSOLE_LINES,
  type ConsoleLogLine,
} from '@/domain/evidence/console-log'
import { formatActionLogEntry, type ActionLogEntry } from '@/domain/evidence/action-log'
import { fingerprintBytes } from '@/runner/evidence/digest'
import {
  acquireEvidenceLock,
  listLiveRunIds,
  markRunLive,
  processAlive,
  releaseEvidenceLock,
  unmarkRunLive,
} from '@/runner/evidence/evidence-lock'

/**
 * Where the evidence lives.
 *
 * Three things are written — the **action log**, the **console log** and the
 * **screenshots** — and they are written under one root, in one place, with
 * one rule about space.
 *
 * The rule is the PM's (D-036): **100 MB for the whole store, 10 MB for one
 * run.** When the store is full the oldest run's evidence goes first, and the
 * run that is running right now goes last. The policy that decides is
 * `src/domain/evidence/evidence-policy.ts` and it is pure; this module is the
 * half that touches the disk.
 *
 * Two properties this module is responsible for:
 *
 * 1. **Every path is inside the root.** A run id and a screenshot label both
 *    come from outside the runner, and both become part of a path. They are
 *    sanitised *and* the resolved path is checked against the root, so a
 *    name that slipped through the first check still cannot escape the second.
 * 2. **A refused write is a refusal, not a silent drop.** When the quota
 *    says no, the caller is told why, and the reason is kept.
 *
 * Server-only, like everything in `src/runner/`.
 */

/** Where the store lives when nothing says otherwise. */
export const DEFAULT_EVIDENCE_ROOT = 'storage'

/** The name of the action log inside a run's directory. */
const ACTION_LOG_NAME = 'actions.jsonl'

/** The name of the console log inside a run's directory. */
const CONSOLE_LOG_NAME = 'console.log'

/** The name of the plan record inside a run's directory. */
const PLAN_NAME = 'plan.json'

/** The name of the verification report inside a run's directory. */
const VERIFICATION_NAME = 'verification.json'

/** The name of the directory a run's screenshots live in. */
const SCREENSHOT_DIR_NAME = 'screenshots'

/** How the store is set up. */
export type EvidenceStoreOptions = {
  /** Where the store lives. Defaults to `storage` under the working directory. */
  root?: string
  /** The limits. Defaults to 100 MB for the store and 10 MB for a run. */
  quota?: EvidenceQuota
  /** The clock, so that a test can decide what "oldest" means. */
  now?: () => number
  /**
   * How long a write waits for another store's write to finish.
   *
   * Defaults to `EVIDENCE_LOCK_WAIT_MS`. A store that waits it out writes
   * its evidence anyway — losing a race is better than losing the evidence.
   */
  lockWaitMs?: number
}

/** A write that was refused, and why. */
export type EvidenceRefusal = {
  /** What was being written. */
  path: string
  /** Why it was refused, in words. */
  reason: string
}

/**
 * The evidence store.
 *
 * Opened with `EvidenceStore.open`, which creates the root and reads what is
 * already there — the store has to know the size of everything it holds
 * before it can decide whether one more thing fits.
 *
 * ## Two stores at once
 *
 * The store is opened **per run**, so two runs happening at the same time
 * are two stores — and each one keeps **its own index** of what the store
 * holds. Two indexes mean two answers about the store's size, and a store
 * that prunes on a stale index can take the files of a run that another
 * store is writing.
 *
 * So every write happens **under the store's lock**: one writer at a time,
 * across processes. While the lock is held the store reads the disk again,
 * so the decision is made on what is really there and not on what this
 * store saw when it opened. And the runs that **other** stores are writing
 * right now are protected from the prune, so a run never loses its evidence
 * to a run that started after it.
 *
 * The rules are in `src/domain/evidence/evidence-lock.ts` (pure) and the
 * disk is in `src/runner/evidence/evidence-lock.ts`.
 */
export class EvidenceStore {
  readonly #root: string
  readonly #quota: EvidenceQuota
  readonly #now: () => number
  readonly #lockWaitMs: number
  /** Every file the store holds, keyed by its path relative to the root. */
  readonly #items = new Map<string, EvidenceItem>()
  /** The writes that were refused, with the reason. */
  readonly #refusals: EvidenceRefusal[] = []
  /** How many console lines each run's log holds. */
  readonly #consoleLines = new Map<string, number>()
  /** How many console lines each run's log dropped. */
  readonly #consoleDropped = new Map<string, number>()
  /** The runs whose dropped-message note has already been written. */
  readonly #noted = new Set<string>()
  /** The runs this store has written to — the ones it marked as live. */
  readonly #touched = new Set<string>()

  private constructor(
    root: string,
    quota: EvidenceQuota,
    now: () => number,
    lockWaitMs: number,
  ) {
    this.#root = root
    this.#quota = quota
    this.#now = now
    this.#lockWaitMs = lockWaitMs
  }

  /** Open the store, reading what is already in it. */
  static async open(options: EvidenceStoreOptions = {}): Promise<EvidenceStore> {
    // `turbopackIgnore` on the resolve: the bundler's static analysis reads a
    // `path.resolve` of a dynamic value as "this reads the whole filesystem",
    // and traces every source file into the server build to be sure. The store
    // is told where its root is at runtime and reads nothing outside it, and
    // the root it is given is `storage/` inside the project — the directory
    // `outputFileTracingExcludes` already keeps out of the build.
    const root = path.resolve(
      /*turbopackIgnore: true*/ options.root ?? path.join(process.cwd(), DEFAULT_EVIDENCE_ROOT),
    )
    const store = new EvidenceStore(
      root,
      options.quota ?? DEFAULT_EVIDENCE_QUOTA,
      options.now ?? Date.now,
      options.lockWaitMs ?? EVIDENCE_LOCK_WAIT_MS,
    )
    await store.#scan()
    return store
  }

  /** Where the store lives. */
  get root(): string {
    return this.#root
  }

  /** The limits the store works inside. */
  get quota(): EvidenceQuota {
    return this.#quota
  }

  /** Every file the store holds. */
  list(): EvidenceItem[] {
    return [...this.#items.values()]
  }

  /** How many bytes the store holds. */
  get bytes(): number {
    return [...this.#items.values()].reduce((sum, item) => sum + item.bytes, 0)
  }

  /** The writes that were refused, with the reason. */
  get refusals(): readonly EvidenceRefusal[] {
    return this.#refusals
  }

  /**
   * Write a screenshot.
   *
   * The name is the label plus a digest of the bytes, so two different
   * screenshots with the same label do not overwrite each other and the same
   * screenshot written twice does not produce two files.
   */
  async writeScreenshot(
    runId: string,
    label: string,
    bytes: Buffer,
  ): Promise<ScreenshotSaveResult> {
    const safeId = safeRunId(runId)
    if (safeId === null) {
      return { saved: false, reason: `the run id "${runId}" is not a name the store may use` }
    }

    const safeLabel = safeArtifactName(label) ?? 'screenshot'
    const digest = fingerprintBytes(bytes).slice(0, 8)
    const relative = path.posix.join('runs', safeId, SCREENSHOT_DIR_NAME, `${safeLabel}-${digest}.png`)
    const full = this.#tryResolveInside(relative)
    if (full === null) {
      const reason = `the evidence path "${relative}" would leave the store, so it was not written`
      this.#refusals.push({ path: relative, reason })
      return { saved: false, reason }
    }

    return this.#withLock(safeId, async () => {
      const existing = this.#items.get(relative)

      const decision = decideEvidenceWrite(
        [...this.#items.values()],
        { bytes: bytes.byteLength, ...(existing === undefined ? {} : { replaces: existing }) },
        this.#quota,
        safeId,
        await this.#protectedRunIds(safeId),
      )

      if (!decision.allowed) {
        this.#refusals.push({ path: relative, reason: decision.reason })
        return { saved: false, reason: decision.reason }
      }

      await this.#applyPrune(decision.prune)
      const written = await this.#write(relative, async () => {
        await mkdir(path.dirname(full), { recursive: true })
        await writeFile(full, bytes)
      })
      if (!written) return { saved: false, reason: 'the screenshot could not be written to the disk' }

      this.#items.set(relative, {
        runId: safeId,
        kind: 'screenshot',
        path: relative,
        bytes: bytes.byteLength,
        createdAt: this.#now(),
      })

      return { saved: true, path: relative }
    })
  }

  /**
   * Append one line to a run's action log.
   *
   * Returns whether the line was written. A line that was not written is
   * counted as a refusal, not dropped in silence — an action log with a hole
   * in it and no note is a log that lies about the run.
   */
  async appendAction(runId: string, entry: ActionLogEntry): Promise<boolean> {
    const safeId = safeRunId(runId)
    if (safeId === null) {
      this.#refusals.push({
        path: ACTION_LOG_NAME,
        reason: `the run id "${runId}" is not a name the store may use`,
      })
      return false
    }

    const line = `${formatActionLogEntry(entry)}\n`
    const relative = path.posix.join('runs', safeId, ACTION_LOG_NAME)
    const full = this.#resolveInside(relative)

    return this.#withLock(safeId, async () => {
      const existing = this.#items.get(relative)
      const size = (existing?.bytes ?? 0) + Buffer.byteLength(line)

      const decision = decideEvidenceWrite(
        [...this.#items.values()],
        { bytes: size, ...(existing === undefined ? {} : { replaces: existing }) },
        this.#quota,
        safeId,
        await this.#protectedRunIds(safeId),
      )

      if (!decision.allowed) {
        this.#refusals.push({ path: relative, reason: decision.reason })
        return false
      }

      await this.#applyPrune(decision.prune)
      const written = await this.#write(relative, async () => {
        await mkdir(path.dirname(full), { recursive: true })
        await appendFile(full, line)
      })
      if (!written) return false

      this.#items.set(relative, {
        runId: safeId,
        kind: 'action-log',
        path: relative,
        bytes: size,
        createdAt: existing?.createdAt ?? this.#now(),
      })

      return true
    })
  }

  /**
   * Append one console message to a run's console log.
   *
   * The log keeps the first `MAX_CONSOLE_LINES` messages. The rest are
   * counted, and the count is written down when the store closes — so a
   * reader can tell that the log is short, and by how much.
   */
  async appendConsole(
    runId: string,
    message: { type: string; text: string },
  ): Promise<boolean> {
    const safeId = safeRunId(runId)
    if (safeId === null) {
      this.#refusals.push({
        path: CONSOLE_LOG_NAME,
        reason: `the run id "${runId}" is not a name the store may use`,
      })
      return false
    }

    const lines = this.#consoleLines.get(safeId) ?? 0
    if (lines >= MAX_CONSOLE_LINES) {
      this.#consoleDropped.set(safeId, (this.#consoleDropped.get(safeId) ?? 0) + 1)
      return false
    }

    const line = this.#consoleLine(boundConsoleLine(message))
    const relative = path.posix.join('runs', safeId, CONSOLE_LOG_NAME)
    const full = this.#resolveInside(relative)

    return this.#withLock(safeId, async () => {
      // The count is read again under the lock: the disk is the truth, and
      // the store may have changed while this store was not holding it.
      const known = this.#consoleLines.get(safeId) ?? 0
      if (known >= MAX_CONSOLE_LINES) {
        this.#consoleDropped.set(safeId, (this.#consoleDropped.get(safeId) ?? 0) + 1)
        return false
      }

      const existing = this.#items.get(relative)
      const size = (existing?.bytes ?? 0) + Buffer.byteLength(line)

      const decision = decideEvidenceWrite(
        [...this.#items.values()],
        { bytes: size, ...(existing === undefined ? {} : { replaces: existing }) },
        this.#quota,
        safeId,
        await this.#protectedRunIds(safeId),
      )

      if (!decision.allowed) {
        this.#refusals.push({ path: relative, reason: decision.reason })
        this.#consoleDropped.set(safeId, (this.#consoleDropped.get(safeId) ?? 0) + 1)
        return false
      }

      await this.#applyPrune(decision.prune)
      const written = await this.#write(relative, async () => {
        await mkdir(path.dirname(full), { recursive: true })
        await appendFile(full, line)
      })
      if (!written) return false

      this.#items.set(relative, {
        runId: safeId,
        kind: 'console-log',
        path: relative,
        bytes: size,
        createdAt: existing?.createdAt ?? this.#now(),
      })
      this.#consoleLines.set(safeId, known + 1)

      return true
    })
  }

  /**
   * Write the run's plan record.
   *
   * The record says what the run was asked to do and who confirmed it (D-035).
   * It is written **once**, at the start: the plan does not change while the
   * run is going, so a second copy would be a second thing to keep in step.
   *
   * A refusal is a refusal, not a silent drop: the caller is told, and the
   * run then says the record was not kept.
   */
  async writePlan(runId: string, text: string): Promise<{ saved: boolean; path?: string; reason?: string }> {
    return this.#writeOnce(runId, PLAN_NAME, 'plan', text)
  }

  /**
   * Write the run's verification report.
   *
   * The report says what the checks found and how strong a finding it is.
   * It is written **once**, after the run: the verdict does not change while
   * the report is being written, so a second copy would be a second thing to
   * keep in step.
   *
   * A refusal is a refusal, not a silent drop: the caller is told, and the
   * run then says the verdict was not kept.
   */
  async writeVerification(
    runId: string,
    text: string,
  ): Promise<{ saved: boolean; path?: string; reason?: string }> {
    return this.#writeOnce(runId, VERIFICATION_NAME, 'verification', text)
  }

  /**
   * Write one file per run, once.
   *
   * The plan record and the verification report are both written this way, and
   * both say the same thing when they cannot: **the evidence was not kept**,
   * with the reason. A store that dropped the file quietly would leave the
   * report pointing at something that does not exist (spec §9 rule 7).
   */
  async #writeOnce(
    runId: string,
    name: string,
    kind: EvidenceKind,
    text: string,
  ): Promise<{ saved: boolean; path?: string; reason?: string }> {
    const safeId = safeRunId(runId)
    if (safeId === null) {
      const reason = `the run id "${runId}" is not a name the store may use`
      this.#refusals.push({ path: name, reason })
      return { saved: false, reason }
    }

    const relative = path.posix.join('runs', safeId, name)
    const full = this.#tryResolveInside(relative)
    if (full === null) {
      const reason = `the evidence path "${relative}" would leave the store, so it was not written`
      this.#refusals.push({ path: relative, reason })
      return { saved: false, reason }
    }

    const bytes = Buffer.byteLength(text)

    return this.#withLock(safeId, async () => {
      const existing = this.#items.get(relative)

      const decision = decideEvidenceWrite(
        [...this.#items.values()],
        { bytes, ...(existing === undefined ? {} : { replaces: existing }) },
        this.#quota,
        safeId,
        await this.#protectedRunIds(safeId),
      )

      if (!decision.allowed) {
        this.#refusals.push({ path: relative, reason: decision.reason })
        return { saved: false, reason: decision.reason }
      }

      await this.#applyPrune(decision.prune)
      const written = await this.#write(relative, async () => {
        await mkdir(path.dirname(full), { recursive: true })
        await writeFile(full, text)
      })
      if (!written) return { saved: false, reason: 'the file could not be written to the disk' }

      this.#items.set(relative, {
        runId: safeId,
        kind,
        path: relative,
        bytes,
        createdAt: existing?.createdAt ?? this.#now(),
      })

      return { saved: true, path: relative }
    })
  }

  /**
   * Write down how many console messages were dropped, and close the store.
   *
   * The note is the last thing written, so it is the thing a reader sees
   * after reading the messages.
   *
   * The store may serve more than one run, so `close()` may be called again:
   * a run whose note has already been written is left alone, and a run that
   * has not had one yet gets it.
   */
  async close(): Promise<void> {
    for (const [runId, dropped] of this.#consoleDropped) {
      if (dropped <= 0 || this.#noted.has(runId)) continue
      const note = this.#consoleLine(droppedConsoleNote(dropped))
      const relative = path.posix.join('runs', runId, CONSOLE_LOG_NAME)
      const full = this.#resolveInside(relative)

      await this.#withLock(runId, async () => {
        const existing = this.#items.get(relative)
        const size = (existing?.bytes ?? 0) + Buffer.byteLength(note)

        const decision = decideEvidenceWrite(
          [...this.#items.values()],
          { bytes: size, ...(existing === undefined ? {} : { replaces: existing }) },
          this.#quota,
          runId,
          await this.#protectedRunIds(runId),
        )
        if (!decision.allowed) return

        await this.#applyPrune(decision.prune)
        const written = await this.#write(relative, async () => {
          await mkdir(path.dirname(full), { recursive: true })
          await appendFile(full, note)
        })
        if (!written) return

        this.#items.set(relative, {
          runId,
          kind: 'console-log',
          path: relative,
          bytes: size,
          createdAt: existing?.createdAt ?? this.#now(),
        })
        this.#noted.add(runId)
      })
    }

    // The runs this store was writing are not being written any more, so
    // another store may prune them.
    for (const runId of this.#touched) {
      await unmarkRunLive(this.#root, runId)
    }
    this.#touched.clear()
  }

  /** The run's action log, as text. */
  async readActionLog(runId: string): Promise<string | undefined> {
    const safeId = safeRunId(runId)
    if (safeId === null) return undefined
    const relative = path.posix.join('runs', safeId, ACTION_LOG_NAME)
    const full = this.#resolveInside(relative)
    try {
      return await readFileText(full)
    } catch {
      return undefined
    }
  }

  /** The run's console log, as text. */
  async readConsoleLog(runId: string): Promise<string | undefined> {
    const safeId = safeRunId(runId)
    if (safeId === null) return undefined
    const relative = path.posix.join('runs', safeId, CONSOLE_LOG_NAME)
    const full = this.#resolveInside(relative)
    try {
      return await readFileText(full)
    } catch {
      return undefined
    }
  }

  /** The run's plan record, as text. */
  async readPlan(runId: string): Promise<string | undefined> {
    const safeId = safeRunId(runId)
    if (safeId === null) return undefined
    const relative = path.posix.join('runs', safeId, PLAN_NAME)
    const full = this.#resolveInside(relative)
    try {
      return await readFileText(full)
    } catch {
      return undefined
    }
  }

  /** The run's verification report, as text. */
  async readVerification(runId: string): Promise<string | undefined> {
    const safeId = safeRunId(runId)
    if (safeId === null) return undefined
    const relative = path.posix.join('runs', safeId, VERIFICATION_NAME)
    const full = this.#resolveInside(relative)
    try {
      return await readFileText(full)
    } catch {
      return undefined
    }
  }

  /**
   * The run's screenshots, with their bytes.
   *
   * The secret-leak scan needs them (M3-T7): a screenshot is one of the three
   * kinds of thing the spec's credential rule covers, and a file that is not
   * there is not evidence, so a screenshot that cannot be read is simply not
   * in this list.
   *
   * The bytes come back as a `Buffer` because a screenshot is a picture: it
   * cannot be read as text, and pretending otherwise would garble it.
   */
  async readScreenshots(runId: string): Promise<{ path: string; bytes: Buffer }[]> {
    const safeId = safeRunId(runId)
    if (safeId === null) return []

    const shots = this.list().filter((item) => item.kind === 'screenshot' && item.runId === safeId)
    const found: { path: string; bytes: Buffer }[] = []

    for (const shot of shots) {
      const full = this.#tryResolveInside(shot.path)
      if (full === null) continue
      try {
        found.push({ path: shot.path, bytes: await readFile(full) })
      } catch {
        // A file that is not there is not evidence.
      }
    }

    return found
  }

  /**
   * Read one artefact by the path it was written to.
   *
   * The path is resolved **inside the root** and refused if it would leave —
   * the same second lock the writes have. A path that is not there is not
   * evidence, so it answers `undefined` rather than throwing.
   *
   * This is how a picture reaches the browser: the run's own log says where
   * the picture is, and the reader asks for that path. The reader never
   * names a file of its own.
   */
  async readArtifact(relative: string): Promise<Buffer | undefined> {
    const full = this.#tryResolveInside(relative)
    if (full === null) return undefined
    try {
      const info = await stat(full)
      if (!info.isFile()) return undefined
      return await readFile(full)
    } catch {
      return undefined
    }
  }

  // --- inside ------------------------------------------------------------

  /**
   * Do one write with the store's lock held.
   *
   * The lock is taken **before** the store decides anything, and the store
   * reads the disk again while it holds it: two stores must not decide about
   * the store's size from two different indexes, and a store must not prune
   * a run that another store is writing.
   *
   * The run is marked as live **before** the lock is taken — a store that is
   * waiting for the lock must be protected while it waits.
   *
   * When the lock cannot be taken the work still happens. A store that is
   * waiting for another store's write to finish is a store that has to wait;
   * a store that gives up is a store that keeps its evidence.
   */
  async #withLock<T>(runId: string, work: () => Promise<T>): Promise<T> {
    await markRunLive(this.#root, runId, process.pid, this.#now())
    this.#touched.add(runId)

    const handle = await acquireEvidenceLock(this.#root, this.#now, processAlive, this.#lockWaitMs)
    try {
      if (handle !== undefined) {
        // The index is read again from the disk: the store may have changed
        // while this store was not holding the lock.
        await this.#rescan()
      }
      return await work()
    } finally {
      if (handle !== undefined) await releaseEvidenceLock(this.#root, handle)
    }
  }

  /**
   * Read the store again from the disk.
   *
   * The index this store keeps is its own memory of the store; under the
   * lock it is replaced by what is really there. A piece of evidence keeps
   * the age it was first given, so the order things go in does not change
   * because the store was read twice.
   */
  async #rescan(): Promise<void> {
    const known = new Map<string, number>()
    for (const [key, item] of this.#items) known.set(key, item.createdAt)

    this.#items.clear()
    this.#consoleLines.clear()
    await this.#scan()

    for (const [key, item] of this.#items) {
      const age = known.get(key)
      if (age !== undefined) this.#items.set(key, { ...item, createdAt: age })
    }
  }

  /**
   * The runs that **another** store is writing right now.
   *
   * Those runs are pruned only after every run nobody is writing, so a run
   * that is still going never loses its evidence to a run that started after
   * it. This store's own runs are not in the list: the policy already keeps
   * the run this write belongs to, and a store may prune the runs it wrote
   * earlier — that is the rule the store has always had.
   */
  async #protectedRunIds(liveRunId: string): Promise<string[]> {
    const live = await listLiveRunIds(this.#root, processAlive)
    live.delete(liveRunId)
    for (const own of this.#touched) live.delete(own)
    return [...live]
  }

  /**
   * Write to the disk, turning a failure into a refusal.
   *
   * The store must never take the run down with it. A full disk, a read-only
   * directory or a path that vanished is a reason the piece of evidence could
   * not be kept — not a reason the run should end without a result (spec §9
   * rule 11, "handle failed and interrupted runs without corrupting saved
   * records").
   *
   * So the failure is caught, written down as a refusal, and reported as "not
   * saved" — which is what the run then tells the report.
   */
  async #write(relative: string, work: () => Promise<void>): Promise<boolean> {
    try {
      await work()
      return true
    } catch (error) {
      this.#refusals.push({
        path: relative,
        reason: `the file could not be written: ${
          error instanceof Error ? error.message : String(error)
        }`,
      })
      return false
    }
  }

  /** Read what is already in the store, so the quota knows what it holds. */
  async #scan(): Promise<void> {
    await mkdir(this.#root, { recursive: true })
    const runsDir = path.join(this.#root, 'runs')

    let runIds: string[]
    try {
      runIds = await readdir(runsDir)
    } catch {
      return
    }

    for (const runId of runIds) {
      if (safeRunId(runId) === null) continue
      const runDir = path.join(runsDir, runId)
      await this.#scanRun(runId, runDir)
    }
  }

  /** Read one run's files. */
  async #scanRun(runId: string, runDir: string): Promise<void> {
    for (const [name, kind] of [
      [ACTION_LOG_NAME, 'action-log'],
      [CONSOLE_LOG_NAME, 'console-log'],
      [PLAN_NAME, 'plan'],
      [VERIFICATION_NAME, 'verification'],
    ] as const) {
      // `turbopackIgnore`: the bundler reads a path built from a runtime value
      // as "this may reach anywhere on the filesystem" and traces the whole
      // project into the server build to be sure. The name here is one of the
      // four constants above, and the run id has been through `safeRunId`, so
      // the path is inside the store's own root — which is checked again by
      // `#write` before anything is written.
      const full = path.join(/*turbopackIgnore: true*/ runDir, name)
      const info = await statOrUndefined(full)
      if (info === undefined || !info.isFile()) continue

      const relative = path.posix.join('runs', runId, name)
      this.#items.set(relative, {
        runId,
        kind,
        path: relative,
        bytes: info.size,
        createdAt: info.mtimeMs,
      })
      if (kind === 'console-log') {
        this.#consoleLines.set(runId, await countLines(full))
      }
    }

    const shotDir = path.join(runDir, SCREENSHOT_DIR_NAME)
    let shots: string[]
    try {
      shots = await readdir(shotDir)
    } catch {
      return
    }

    for (const shot of shots) {
      const full = path.join(shotDir, shot)
      const info = await statOrUndefined(full)
      if (info === undefined || !info.isFile()) continue

      const relative = path.posix.join('runs', runId, SCREENSHOT_DIR_NAME, shot)
      this.#items.set(relative, {
        runId,
        kind: 'screenshot',
        path: relative,
        bytes: info.size,
        createdAt: info.mtimeMs,
      })
    }
  }

  /** Delete the files the policy said had to go. */
  async #applyPrune(items: readonly EvidenceItem[]): Promise<void> {
    for (const item of items) {
      const full = this.#resolveInside(item.path)
      await rm(full, { force: true })
      this.#items.delete(item.path)

      // A pruned console log is gone: the run's counter starts again from
      // nothing, so the next message is the first line of a new file.
      if (item.kind === 'console-log') {
        this.#consoleLines.delete(item.runId)
        this.#consoleDropped.delete(item.runId)
      }
    }
  }

  /**
   * Resolve a path and refuse anything outside the root.
   *
   * The names are sanitised before they get here, so this is the second lock
   * on the same door: a path that resolves outside the store never reaches
   * the disk, whatever produced it.
   */
  #resolveInside(relative: string): string {
    const full = path.resolve(this.#root, relative)
    const withSeparator = this.#root.endsWith(path.sep) ? this.#root : this.#root + path.sep
    if (!full.startsWith(withSeparator)) {
      throw new Error(`the evidence path "${relative}" resolves outside the store's root`)
    }
    return full
  }

  /**
   * The same check, without the exception.
   *
   * A refusal is an answer the run can report, not a crash: a screenshot
   * whose name turned out to be unusable is evidence that does not exist, and
   * the run says so.
   */
  #tryResolveInside(relative: string): string | null {
    try {
      return this.#resolveInside(relative)
    } catch {
      return null
    }
  }

  /** One console line, as text. */
  #consoleLine(line: ConsoleLogLine): string {
    return `${JSON.stringify(line)}\n`
  }
}

/** Read a file's text, or `undefined` when it is not there. */
async function readFileText(full: string): Promise<string | undefined> {
  try {
    return await readFile(full, 'utf8')
  } catch {
    return undefined
  }
}

/** A file's size and age, or `undefined` when it is not there. */
async function statOrUndefined(
  full: string,
): Promise<{ size: number; mtimeMs: number; isFile(): boolean } | undefined> {
  try {
    return await stat(full)
  } catch {
    return undefined
  }
}

/** How many lines a file holds. */
async function countLines(full: string): Promise<number> {
  try {
    const text = await readFileText(full)
    if (text === undefined || text.length === 0) return 0
    return text.split('\n').filter((line) => line.length > 0).length
  } catch {
    return 0
  }
}

/** The kinds of file the store holds — re-exported so a test can pin them. */
export const EVIDENCE_KINDS: readonly EvidenceKind[] = [
  'screenshot',
  'action-log',
  'console-log',
  'plan',
  'verification',
]

/**
 * The process's evidence store, for **reading**.
 *
 * On `globalThis`, so it survives a module reload — the dev server reloads a
 * route module when its source changes. The store the *run* opens is its own,
 * because a run owns its quota; this one is only ever asked to read a file
 * that a run already wrote, so its index being a moment out of date does not
 * matter — a path is read from the disk, not from the index.
 */
const EVIDENCE_KEY = '__botBossArenaEvidenceStore'

/** The process's evidence store. Opened on first use. */
export function arenaEvidenceStore(): Promise<EvidenceStore> {
  const holder = globalThis as Record<string, unknown>
  const existing = holder[EVIDENCE_KEY]
  if (existing instanceof Promise) return existing

  const opened = EvidenceStore.open()
  holder[EVIDENCE_KEY] = opened
  return opened
}
