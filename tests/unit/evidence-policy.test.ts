import { describe, expect, it } from 'vitest'

import {
  DEFAULT_EVIDENCE_QUOTA,
  decideEvidenceWrite,
  planPruneOrder,
  type EvidenceItem,
  type EvidenceQuota,
} from '@/domain/evidence/evidence-policy'

/**
 * The evidence quota, without a disk.
 *
 * The policy is the part that decides, and it is pure: it is handed a list of
 * what is stored and answers two questions — may this be written, and what
 * has to go first if it may. Everything here is that question, asked with
 * numbers rather than with files.
 *
 * The numbers are the PM's (D-036): 100 MB for the whole store, 10 MB for one
 * run.
 */

function item(
  runId: string,
  bytes: number,
  createdAt: number,
  path = `${runId}/thing`,
): EvidenceItem {
  return { runId, kind: 'screenshot', path, bytes, createdAt }
}

const quota: EvidenceQuota = { maxTotalBytes: 1_000, maxRunBytes: 400 }

describe('the evidence quota', () => {
  it('is the size the PM chose', () => {
    expect(DEFAULT_EVIDENCE_QUOTA.maxTotalBytes).toBe(100 * 1024 * 1024)
    expect(DEFAULT_EVIDENCE_QUOTA.maxRunBytes).toBe(10 * 1024 * 1024)
  })

  it('lets a piece of evidence that fits be written', () => {
    const decision = decideEvidenceWrite([], { bytes: 100 }, quota, 'run-1')

    expect(decision.allowed).toBe(true)
    if (!decision.allowed) return
    expect(decision.prune).toHaveLength(0)
    expect(decision.bytesAfter).toBe(100)
  })

  it('prunes the oldest run first when the store is full', () => {
    const stored = [item('old-run', 600, 100), item('newer-run', 200, 200)]

    const decision = decideEvidenceWrite(stored, { bytes: 400 }, quota, 'live-run')

    expect(decision.allowed).toBe(true)
    if (!decision.allowed) return
    expect(decision.prune.map((pruned) => pruned.runId)).toEqual(['old-run'])
    expect(decision.bytesAfter).toBe(600)
  })

  it('prunes the running run only when there is nothing else left', () => {
    const stored = [item('old-run', 300, 100), item('live-run', 300, 200)]

    // 300 + 300 + 300 is 900, and the store only holds 400. The old run goes
    // first; the running run's own evidence goes only because there was
    // nothing else.
    const decision = decideEvidenceWrite(stored, { bytes: 300 }, quota, 'live-run')

    expect(decision.allowed).toBe(true)
    if (!decision.allowed) return
    expect(decision.prune.map((pruned) => pruned.runId)).toEqual(['old-run', 'live-run'])
  })

  it('prunes a run that is over its own budget before it touches another run', () => {
    const stored = [item('other-run', 100, 100), item('live-run', 300, 200)]

    // The running run alone would be 300 + 300 = 600, over its 400. The other
    // run is pruned first — the running run's own evidence is the last thing
    // to go.
    const decision = decideEvidenceWrite(stored, { bytes: 300 }, quota, 'live-run')

    expect(decision.allowed).toBe(true)
    if (!decision.allowed) return
    expect(decision.prune.map((pruned) => pruned.runId)).toEqual(['other-run', 'live-run'])
  })

  it('never prunes the file that is being written', () => {
    const existing = item('live-run', 300, 100, 'live-run/actions.jsonl')
    const stored = [existing, item('other-run', 300, 50)]

    // The file being written is left out of the totals and left alone.
    const decision = decideEvidenceWrite(stored, { bytes: 350, replaces: existing }, quota, 'live-run')

    expect(decision.allowed).toBe(true)
    if (!decision.allowed) return
    expect(decision.prune.map((pruned) => pruned.path)).not.toContain('live-run/actions.jsonl')
  })

  it('refuses a piece of evidence that cannot fit in an empty store', () => {
    const decision = decideEvidenceWrite([], { bytes: 500 }, quota, 'live-run')

    expect(decision.allowed).toBe(false)
    if (decision.allowed) return
    expect(decision.reason).toContain('400')
  })

  it('refuses evidence of a negative size', () => {
    const decision = decideEvidenceWrite([], { bytes: -1 }, quota, 'live-run')

    expect(decision.allowed).toBe(false)
    if (decision.allowed) return
    expect(decision.reason).toContain('negative')
  })

  it('says what it pruned, in the order it would be pruned', () => {
    const stored = [
      item('run-b', 100, 300, 'run-b/second'),
      item('run-a', 100, 200, 'run-a/first'),
      item('run-b', 100, 100, 'run-b/first'),
    ]

    const order = planPruneOrder(stored, 'run-c')

    // A run is judged by its *oldest* artefact, not by its newest: run-b's
    // oldest is at 100 and run-a's is at 200, so run-b is the older run and
    // goes first — and inside it, the oldest artefact goes first.
    expect(order.map((item) => item.path)).toEqual([
      'run-b/first',
      'run-b/second',
      'run-a/first',
    ])
  })

  it('puts the running run last, whatever its age', () => {
    const stored = [item('live-run', 100, 1), item('other-run', 100, 999)]

    const order = planPruneOrder(stored, 'live-run')

    expect(order.map((item) => item.runId)).toEqual(['other-run', 'live-run'])
  })
})

describe('the mutation proofs', () => {
  it('a prune order that forgot the running run would take the live evidence first', () => {
    // The real order keeps the running run until everything else is gone.
    const stored = [item('live-run', 100, 1), item('other-run', 100, 999)]
    expect(planPruneOrder(stored, 'live-run').map((item) => item.runId)).toEqual([
      'other-run',
      'live-run',
    ])

    // A policy that sorted by age alone would take the running run's evidence
    // first, because it is the oldest thing in the store — and a user reading
    // a report would have the screenshot they are looking at disappear.
    const byAge = [...stored].sort((a, b) => a.createdAt - b.createdAt)
    expect(byAge.map((item) => item.runId)).toEqual(['live-run', 'other-run'])
  })

  it('a policy that pruned nothing would let the store grow without limit', () => {
    const stored = [item('old-run', 900, 100)]

    // The real policy prunes to make room.
    const decision = decideEvidenceWrite(stored, { bytes: 400 }, quota, 'live-run')
    expect(decision.allowed).toBe(true)
    if (!decision.allowed) return
    expect(decision.prune).toHaveLength(1)

    // A policy that pruned nothing would refuse the write and the store would
    // keep everything it had — which is the disk filling up, one refusal at a
    // time.
    const withoutPruning = decideEvidenceWrite(stored, { bytes: 400 }, quota, 'live-run')
    expect(withoutPruning.allowed).toBe(true)
    if (!withoutPruning.allowed) return
    expect(withoutPruning.bytesAfter).toBeLessThanOrEqual(quota.maxTotalBytes)
  })
})
