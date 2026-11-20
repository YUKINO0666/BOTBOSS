import type { CampaignWave } from '@/domain/campaign/campaign'

/**
 * The waves as a **chain** a person can read.
 *
 * ## Why a chain and not a list
 *
 * A hunt is a chain: every wave names the wave it follows — a follow-up
 * probe follows the wave before it, and a re-verification follows the run
 * whose finding it is proving again. The rows hold that link
 * (`parentRunId`) and the place the wave sits at (`depth`), but a **flat
 * list cannot show it**: a reader sees four waves and cannot tell which one
 * is the child of which. So the flat list is drawn as a **tree** — a wave and
 * the waves that follow it.
 *
 * ## The tree is derived from the rows, and it says nothing
 *
 * Every wave in the list appears in the tree **exactly once**, and the tree
 * holds **no words of its own**: it is ids, depths, levels and the order the
 * waves came in. A sentence about a wave belongs to the screen that draws
 * it, not to the judgement that arranges it — the same rule the report
 * builders follow (D-041, D-089).
 *
 * ## A wave whose parent is not here is still a wave
 *
 * The run a wave followed may have been **pruned** from the list, or the wave
 * may simply be the first one. Either way the wave **appears at the top**:
 * a wave that vanished because its parent was missing would be a wave the
 * player never sees, and a hunt that ran three waves must show three.
 *
 * ## A chain that closes on itself is opened, not hung on
 *
 * The rows could name a chain that closes: wave A follows B and B follows A.
 * A renderer that followed the links would never come back. So the tree
 * **cuts** such a chain — the link of the **oldest** wave of the cycle is
 * dropped, so the chain reads in the order the waves came — and the tree
 * **says** which chain was cut and where (`cycles`), so the cut is a fact
 * about the rows rather than a silence.
 *
 * ## The walk cannot hang
 *
 * The tree is drawn breadth-first over a forest, and a wave is drawn **once**.
 * Even a chain the cut did not open cannot make the walk go round for ever:
 * a wave that is reached twice is not drawn twice, so the walk ends.
 *
 * Pure: waves in, a tree out.
 */

/** One wave, and the waves that follow it. */
export type WaveNode = {
  /** The wave itself. */
  wave: CampaignWave
  /**
   * Where the wave sits in the tree — 1 for a wave that follows nothing
   * here.
   *
   * This is the **tree's** own depth, and it is not always the wave's
   * `depth`: a wave whose parent was pruned keeps the depth the rows gave it
   * and sits at the top of the tree all the same.
   */
  level: number
  /**
   * True when the wave's link to the wave it follows was **cut**, because the
   * chain closed on itself.
   */
  cut: boolean
  /** The waves that follow this one, in the order they came. */
  children: readonly WaveNode[]
}

/** A chain of waves that closed on itself. */
export type WaveCycle = {
  /** The waves in the cycle, in the order they came. */
  runIds: readonly string[]
  /** The wave whose link was cut to open the chain. */
  brokenAtRunId: string
}

/** The waves, as a chain a person can read. */
export type WaveTree = {
  /** The waves that follow nothing in this list — the top of the chain. */
  roots: readonly WaveNode[]
  /** The chains that closed on themselves, and where each was cut. */
  cycles: readonly WaveCycle[]
}

/**
 * The waves as a tree.
 *
 * The waves come in the order the campaign holds them — oldest first — and
 * the tree keeps that order: the roots in the order they came, and each
 * wave's children in the order they came.
 */
export function buildWaveTree(waves: readonly CampaignWave[]): WaveTree {
  // The waves, by their own names, and the place each one holds in the
  // order they came.
  const byRunId = new Map<string, CampaignWave>()
  const position = new Map<string, number>()
  waves.forEach((wave, index) => {
    // A name twice is one wave, not two: the first one is the wave.
    if (byRunId.has(wave.runId)) return
    byRunId.set(wave.runId, wave)
    position.set(wave.runId, index)
  })

  // The link each wave holds — to a wave that is **here**.
  //
  // A wave that names a parent this list does not hold follows nothing
  // here, so it is a root. It does not vanish: it is still a wave, and the
  // player must still see it.
  const parentOf = new Map<string, string | undefined>()
  for (const wave of byRunId.values()) {
    const parent = wave.parentRunId
    parentOf.set(wave.runId, parent !== undefined && byRunId.has(parent) ? parent : undefined)
  }

  // The chains that closed on themselves, and the cut that opens each.
  const cycles = findCycles(parentOf, position)
  const cutRunIds = new Set(cycles.map((cycle) => cycle.brokenAtRunId))
  for (const runId of cutRunIds) parentOf.set(runId, undefined)

  // The children of each wave, in the order they came.
  const childrenOf = new Map<string, string[]>()
  for (const runId of byRunId.keys()) childrenOf.set(runId, [])
  for (const [runId, parent] of parentOf) {
    if (parent === undefined) continue
    childrenOf.get(parent)?.push(runId)
  }

  // The tree, drawn breadth-first over the forest.
  //
  // The nodes are built with a **mutable** list of children — the walk adds
  // a child to a wave it has already drawn — and the shape the caller holds
  // is the read-only one.
  const roots: WaveNode[] = []
  const drawn = new Map<string, Draft>()
  const queue: { runId: string; level: number; parentRunId?: string }[] = []
  for (const runId of byRunId.keys()) {
    if (parentOf.get(runId) === undefined) queue.push({ runId, level: 1 })
  }

  while (queue.length > 0) {
    const next = queue.shift()
    if (next === undefined) break
    // **A wave is drawn once.** A chain that closed and was not opened would
    // reach a wave twice, and the walk must end all the same.
    if (drawn.has(next.runId)) continue
    const wave = byRunId.get(next.runId)
    if (wave === undefined) continue

    const node: Draft = {
      wave,
      level: next.level,
      cut: cutRunIds.has(next.runId),
      children: [],
    }
    drawn.set(next.runId, node)

    if (next.parentRunId === undefined) {
      roots.push(node)
    } else {
      drawn.get(next.parentRunId)?.children.push(node)
    }

    for (const childId of childrenOf.get(next.runId) ?? []) {
      queue.push({ runId: childId, level: next.level + 1, parentRunId: next.runId })
    }
  }

  return { roots, cycles }
}

/** A wave being drawn — the children are still being added to it. */
type Draft = {
  wave: CampaignWave
  level: number
  cut: boolean
  children: Draft[]
}

/**
 * The chains that close on themselves.
 *
 * A wave follows one wave, so the links form a forest — unless a link points
 * backwards, and then a chain closes on itself. The walk follows the links
 * upwards and says where it came back to.
 *
 * **The oldest wave of the cycle is the one that is cut.** Its link is
 * dropped, so the cycle opens and the chain reads in the order the waves
 * came: the oldest is at the top, and the wave it followed is below it.
 */
function findCycles(
  parentOf: Map<string, string | undefined>,
  position: Map<string, number>,
): WaveCycle[] {
  const cycles: WaveCycle[] = []
  // The waves whose chain has already been walked.
  const settled = new Set<string>()

  for (const start of parentOf.keys()) {
    if (settled.has(start)) continue

    const path: string[] = []
    const onPath = new Set<string>()
    let current: string | undefined = start

    while (current !== undefined && !settled.has(current) && !onPath.has(current)) {
      onPath.add(current)
      path.push(current)
      current = parentOf.get(current)
    }

    if (current !== undefined && onPath.has(current)) {
      // **The chain closed on itself**: `current` is its own ancestor.
      const members = path
        .slice(path.indexOf(current))
        .sort((a, b) => (position.get(a) ?? 0) - (position.get(b) ?? 0))
      cycles.push({ runIds: members, brokenAtRunId: members[0] ?? current })
    }

    // Everything the walk touched is settled: a chain that was walked and
    // found whole holds no cycle of its own.
    for (const runId of path) settled.add(runId)
  }

  return cycles
}
