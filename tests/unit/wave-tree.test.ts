import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { describe, expect, it } from 'vitest'

import { WaveTree } from '@/app/_components/wave-tree'
import type { CampaignWave } from '@/domain/campaign/campaign'
import { buildWaveTree, type WaveNode } from '@/domain/campaign/wave-tree'

/**
 * The wave chain (GAME.md §8 item E).
 *
 * ## What is being proved
 *
 * The hunt's waves were drawn as a **flat list**, so the one relation a hunt
 * is made of — *this wave follows that one* — was invisible. The rows always
 * held it (`parentRunId`, `depth`); nothing drew it.
 *
 * So the chain is a **judgement** (`src/domain/campaign/wave-tree.ts`, pure)
 * and a **drawing** (`src/app/_components/wave-tree.tsx`), and this file holds
 * both halves:
 *
 * 1. **The judgement** — what is a root, what is a child, what happens to a
 *    wave whose parent is not in the list, and what happens to a chain that
 *    closes on itself.
 * 2. **The drawing** — the waves are drawn *over* the wave they follow, the
 *    hunt's own list is still there, and the words the flat list carried are
 *    still carried.
 *
 * ## The rules this file holds
 *
 * - **A wave never vanishes.** Every wave in the list is in the tree exactly
 *   once — including a wave whose parent was pruned away, which becomes a
 *   root rather than disappearing.
 * - **A chain that closes on itself is opened, not hung on.** The tree says
 *   which chain was cut and where.
 * - **The tree says nothing.** It holds ids, depths and levels — never a
 *   sentence about a wave.
 *
 * Rule 9: every guard here is shown to go red by breaking the judgement and
 * restoring it (the proof of this change is in the report that came with it).
 */

/** The repository's root — where the files live. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** One wave, as the rows hold it. */
function aWave(overrides: Partial<CampaignWave> & { runId: string }): CampaignWave {
  return {
    raidId: 'm1-price-check',
    depth: 1,
    actionsUsed: 3,
    status: 'completed',
    findings: 0,
    ...overrides,
  }
}

/** The waves of a tree, in the order the tree holds them. */
function runIdsOf(nodes: readonly WaveNode[]): string[] {
  return nodes.flatMap((node) => [node.wave.runId, ...runIdsOf(node.children)])
}

/** The hunt's list, with the tree drawn inside it — as the page draws it. */
function drawList(waves: readonly CampaignWave[]): string {
  return renderToStaticMarkup(
    createElement(
      'ol',
      { className: 'mt-3 space-y-1', 'data-testid': 'campaign-wave-list' },
      createElement(WaveTree, { waves }),
    ),
  )
}

describe('the wave chain', () => {
  it('puts a wave that follows nothing at the top', () => {
    const tree = buildWaveTree([aWave({ runId: 'run-a' })])

    expect(tree.roots.map((node) => node.wave.runId)).toEqual(['run-a'])
    expect(tree.roots[0]?.level).toBe(1)
    expect(tree.roots[0]?.children).toEqual([])
    expect(tree.cycles).toEqual([])
  })

  it('hangs a wave over the wave it follows', () => {
    const tree = buildWaveTree([
      aWave({ runId: 'run-a' }),
      aWave({ runId: 'run-b', parentRunId: 'run-a', depth: 2 }),
    ])

    // The child is **under** the parent, and it is not at the top.
    expect(tree.roots.map((node) => node.wave.runId)).toEqual(['run-a'])
    expect(tree.roots[0]?.children.map((node) => node.wave.runId)).toEqual(['run-b'])
    expect(tree.roots[0]?.children[0]?.level).toBe(2)
  })

  it('hangs a wave over the wave it follows even when that wave came later', () => {
    // The rows may name a parent that the list holds **after** the child —
    // the chain is the link, not the order.
    const tree = buildWaveTree([
      aWave({ runId: 'run-b', parentRunId: 'run-a' }),
      aWave({ runId: 'run-a' }),
    ])

    expect(tree.roots.map((node) => node.wave.runId)).toEqual(['run-a'])
    expect(tree.roots[0]?.children.map((node) => node.wave.runId)).toEqual(['run-b'])
  })

  it('keeps a wave whose parent is not in the list, at the top', () => {
    // The run it followed may have been pruned, or it may be the first wave.
    // Either way it is a wave, and a wave the player never sees is a wave
    // the hunt does not show.
    const tree = buildWaveTree([
      aWave({ runId: 'run-a' }),
      aWave({ runId: 'run-b', parentRunId: 'run-gone', depth: 3 }),
    ])

    expect(tree.roots.map((node) => node.wave.runId)).toEqual(['run-a', 'run-b'])
    expect(runIdsOf(tree.roots)).toContain('run-b')
    // It is a root of the tree, whatever depth the rows gave it.
    expect(tree.roots[1]?.level).toBe(1)
    expect(tree.roots[1]?.wave.depth).toBe(3)
  })

  it('opens a chain that closes on itself, and says which one', () => {
    // A follows B and B follows A: a chain that never comes back.
    const tree = buildWaveTree([
      aWave({ runId: 'run-a', parentRunId: 'run-b' }),
      aWave({ runId: 'run-b', parentRunId: 'run-a', depth: 2 }),
    ])

    // **It ends.** Both waves are there, exactly once each.
    expect(runIdsOf(tree.roots).sort()).toEqual(['run-a', 'run-b'])
    expect(tree.roots).toHaveLength(1)
    expect(tree.roots[0]?.children.map((node) => node.wave.runId)).toEqual(['run-b'])

    // **And it is said.** The cut is a fact about the rows, not a silence.
    expect(tree.cycles).toEqual([
      { runIds: ['run-a', 'run-b'], brokenAtRunId: 'run-a' },
    ])
    // The wave that was cut loose is marked as the one that was cut.
    expect(tree.roots[0]?.cut).toBe(true)
  })

  it('opens a wave that follows itself', () => {
    const tree = buildWaveTree([aWave({ runId: 'run-a', parentRunId: 'run-a' })])

    expect(tree.roots.map((node) => node.wave.runId)).toEqual(['run-a'])
    expect(tree.roots[0]?.children).toEqual([])
    expect(tree.cycles).toEqual([{ runIds: ['run-a'], brokenAtRunId: 'run-a' }])
  })

  it('keeps every wave exactly once, and the order they came in', () => {
    const tree = buildWaveTree([
      aWave({ runId: 'run-a' }),
      aWave({ runId: 'run-b', parentRunId: 'run-a', depth: 2 }),
      aWave({ runId: 'run-c', parentRunId: 'run-b', depth: 3 }),
      aWave({ runId: 'run-d', parentRunId: 'run-gone', depth: 2 }),
      aWave({ runId: 'run-e' }),
    ])

    expect(runIdsOf(tree.roots).sort()).toEqual([
      'run-a',
      'run-b',
      'run-c',
      'run-d',
      'run-e',
    ])
    // The roots keep the order the waves came in.
    expect(tree.roots.map((node) => node.wave.runId)).toEqual(['run-a', 'run-d', 'run-e'])
    // And the chain is three deep, in the order it was run.
    expect(tree.roots[0]?.children[0]?.children[0]?.wave.runId).toBe('run-c')
    expect(tree.roots[0]?.children[0]?.children[0]?.level).toBe(3)
  })

  it('says nothing the rows do not', () => {
    const first = aWave({ runId: 'run-a' })
    const second = aWave({ runId: 'run-b', parentRunId: 'run-a', depth: 2 })
    const tree = buildWaveTree([first, second])

    // The tree holds ids, depths and levels — never a sentence about a wave.
    for (const node of tree.roots) {
      expect(Object.keys(node).sort()).toEqual(['children', 'cut', 'level', 'wave'])
    }
    // And the wave it holds is **the wave that was handed in** — the tree
    // copies nothing and adds nothing to it.
    expect(tree.roots[0]?.wave).toBe(first)
    expect(tree.roots[0]?.children[0]?.wave).toBe(second)
  })
})

describe('the wave chain, drawn', () => {
  it('draws a wave over the wave it follows', () => {
    const markup = drawList([
      aWave({ runId: 'run-a' }),
      aWave({ runId: 'run-b', parentRunId: 'run-a', depth: 2 }),
    ])

    // The hunt's own list is still there, and it still holds the waves.
    expect(markup).toContain('data-testid="campaign-wave-list"')
    // The child is inside a list of its own, under the parent.
    expect(markup).toMatch(
      /data-testid="campaign-wave-run-a"[\s\S]*?<ol[\s\S]*?data-testid="campaign-wave-run-b"[\s\S]*?<\/ol>/,
    )
    // One list for the hunt, one for the chain.
    expect(markup.match(/<ol/g)).toHaveLength(2)
  })

  it('draws the chain three deep', () => {
    const markup = drawList([
      aWave({ runId: 'run-a' }),
      aWave({ runId: 'run-b', parentRunId: 'run-a', depth: 2 }),
      aWave({ runId: 'run-c', parentRunId: 'run-b', depth: 3 }),
    ])

    expect(markup).toMatch(
      /data-testid="campaign-wave-run-a"[\s\S]*?<ol[\s\S]*?data-testid="campaign-wave-run-b"[\s\S]*?<ol[\s\S]*?data-testid="campaign-wave-run-c"/,
    )
  })

  it('carries the words the flat list carried', () => {
    // The e2e journey reads these out of the hunt's own list.
    const markup = drawList([
      aWave({ runId: 'run-a', depth: 1, actionsUsed: 4, findings: 1 }),
      aWave({ runId: 'run-look', lookId: 'look-1', depth: 1, actionsUsed: 2 }),
    ])

    expect(markup).toContain('#1')
    expect(markup).toContain('1 finding')
    expect(markup).toContain('a quick look')
    expect(markup).toContain('m1-price-check')
    expect(markup).toContain('4 actions')
  })

  it('says a hunt that ran no wave ran no wave', () => {
    const markup = drawList([])

    expect(markup).toContain('No wave yet.')
  })

  it('marks a wave that was cut out of a chain that closed on itself', () => {
    const markup = drawList([
      aWave({ runId: 'run-a', parentRunId: 'run-b' }),
      aWave({ runId: 'run-b', parentRunId: 'run-a', depth: 2 }),
    ])

    expect(markup).toContain('data-cut="true"')
  })
})

describe('the drawing, at the source level', () => {
  it('asks the judgement for the shape, and does not arrange the waves itself', () => {
    // The panel draws a tree; it does not decide what a tree is. A panel
    // that arranged the waves itself would be a second answer to the same
    // question — and the two could disagree.
    const source = readFileSync(join(ROOT, 'src/app/_components/wave-tree.tsx'), 'utf-8')

    expect(source).toContain("from '@/domain/campaign/wave-tree'")
    expect(source).toContain('buildWaveTree(waves)')
  })
})
