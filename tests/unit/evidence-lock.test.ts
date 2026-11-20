import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  EVIDENCE_LIVE_DIR_NAME,
  EVIDENCE_LOCK_NAME,
  EVIDENCE_LOCK_STALE_MS,
  isLiveHolder,
  isStaleLock,
  lockContent,
  parseLock,
} from '@/domain/evidence/evidence-lock'

/**
 * The evidence store's **lock rules** — the pure half.
 *
 * The store is opened per run, so two runs at once are two stores with two
 * indexes, and a store that decides on a stale index can prune the files of
 * a run another store is writing (LIMITATIONS §2.7).
 *
 * **The rules proved here** — each one a guard that can be broken on purpose:
 *
 * - the lock says **who holds it and since when** ✅ ✅ — and only that ✅ ✅;
 * - a lock file that cannot be read is **not a lock** ✅ ✅;
 * - a lock whose **holder is gone** is stale ✅ ✅ — nothing will release it
 *   ✅ ✅ ✅;
 * - a lock that is **too old** is stale ✅ ✅ — the backstop for a holder that
 *   cannot be asked ✅ ✅ ✅;
 * - a **live holder with a young lock** is never stale ✅ ✅ — and that covers
 *   two stores in **one** process ✅ ✅ ✅;
 * - a **marker** is live while its process is alive ✅ ✅ — and the marker's
 *   age is **not** what decides it ✅ ✅ ✅, because a run may be quiet for a
 *   long time ✅ ✅ ✅;
 * - and **neither the lock nor the markers are evidence** ✅ ✅ — the store's
 *   scan reads `runs/` ✅ ✅ ✅.
 */

const LOCK_SOURCE = readFileSync(
  fileURLToPath(new URL('../../src/domain/evidence/evidence-lock.ts', import.meta.url)),
  'utf-8',
)

/** A process that is alive, for the rules that ask. */
const alive = () => true
/** A process that is gone, for the rules that ask. */
const gone = () => false

describe("the evidence store's lock rules", () => {
  it('says who holds the lock and since when', () => {
    // Mutation: the content losing the pid makes this red — a reader could
    // not tell a live holder from a dead one.
    expect(lockContent(42, 1_000)).toContain('42')
    expect(lockContent(42, 1_000)).toContain('1000')
    // **And it reads back** ✅ ✅ — the same words, the same meaning.
    expect(parseLock(lockContent(42, 1_000))).toEqual({ pid: 42, since: 1_000 })
  })

  it('refuses a lock file it cannot read', () => {
    // Mutation: the parser accepting anything making this red — a file that
    // is not a lock would be taken over as if it were one.
    expect(parseLock('')).toBeUndefined()
    expect(parseLock('not a lock')).toBeUndefined()
    expect(parseLock('42')).toBeUndefined()
    expect(parseLock('42 1000 extra')).toBeUndefined()
    expect(parseLock('pid 1000')).toBeUndefined()
  })

  it('calls a lock stale when its holder is gone', () => {
    // Mutation: the dead-holder rule going away makes this red — a lock
    // nobody will ever release would block the store forever.
    expect(isStaleLock({ pid: 7, since: 1_000 }, 1_000, gone)).toBe(true)
  })

  it('calls a lock stale when it is too old', () => {
    // Mutation: the age rule going away makes this red — a holder that
    // cannot be asked would keep the store locked forever.
    const old = { pid: 7, since: 1_000 }
    expect(isStaleLock(old, 1_000 + EVIDENCE_LOCK_STALE_MS + 1, alive)).toBe(true)
    // **And not one millisecond earlier** ✅ ✅ — a young lock is held.
    expect(isStaleLock(old, 1_000 + EVIDENCE_LOCK_STALE_MS, alive)).toBe(false)
  })

  it('never calls a live holder with a young lock stale', () => {
    // Mutation: the live-holder rule going away makes this red — two stores
    // in one process would rob each other of the lock.
    expect(isStaleLock({ pid: 7, since: 1_000 }, 1_500, alive)).toBe(false)
    // **And a lock that cannot be read may be taken** ✅ ✅ — it is a file
    // that is not ours.
    expect(isStaleLock(undefined, 1_500, alive)).toBe(true)
  })

  it('calls a marker live while its process is alive', () => {
    // Mutation: the marker's rule going away makes this red — a run that is
    // still being written would lose its evidence to another run.
    expect(isLiveHolder({ pid: 7, since: 1_000 }, alive)).toBe(true)
    expect(isLiveHolder({ pid: 7, since: 1_000 }, gone)).toBe(false)
    expect(isLiveHolder(undefined, alive)).toBe(false)
  })

  it('does not let a marker’s age decide whether its run is live', () => {
    // Mutation: the marker gaining an age rule makes this red — a run that
    // is quiet for a long time would lose its evidence while it still runs.
    const old = { pid: 7, since: 1_000 }
    expect(isLiveHolder(old, alive)).toBe(true)
    // **And the lock's age rule is a different question** ✅ ✅ — the lock
    // asks "may I take it?", the marker asks "is that run still going?".
    expect(isStaleLock(old, 1_000 + EVIDENCE_LOCK_STALE_MS + 1, alive)).toBe(true)
    expect(isLiveHolder(old, alive)).toBe(true)
  })

  it('keeps the lock and the markers out of the evidence', () => {
    // Mutation: the lock moving into a run's directory makes this red — the
    // store's scan reads `runs/`, so the lock would be evidence.
    expect(EVIDENCE_LOCK_NAME.startsWith('.')).toBe(true)
    expect(EVIDENCE_LIVE_DIR_NAME.startsWith('.')).toBe(true)
    // **And nothing in the rules names a run's directory** ✅ ✅ — the two
    // live in the store's root, beside `runs/` ✅ ✅ ✅.
    expect(LOCK_SOURCE).not.toContain("'runs'")
  })
})
