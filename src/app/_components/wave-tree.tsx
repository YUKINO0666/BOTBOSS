import { RoomCopyText } from '@/app/_components/room-copy-text'
import { actionWord, findingWord } from '@/domain/arena/room-copy'
import type { CampaignWave } from '@/domain/campaign/campaign'
import { buildWaveTree, type WaveNode } from '@/domain/campaign/wave-tree'

/**
 * The waves, drawn as a **chain** (GAME.md §8 item E).
 *
 * ## What changed
 *
 * The waves were a **flat list**: four runs, one under the other, and nothing
 * saying which one followed which. The hunt is a chain — a follow-up probe
 * follows the wave before it, and a re-verification follows the run whose
 * finding it is proving again — so the flat list could not show the one
 * relation a hunt is made of. Now a wave is drawn **over the wave it
 * follows**, and the reader can see at a glance that a card's proof is a
 * child of an earlier run.
 *
 * ## The shape comes from the rows, and the words come from the waves
 *
 * The tree is built by `buildWaveTree` — a pure judgement over the waves
 * (`src/domain/campaign/wave-tree.ts`) — and this panel draws it. Every word
 * here is a wave's own: the depth the rows gave it, the raid it belongs to
 * (or the fact that it was a quick look, D-125), the actions it spent and the
 * findings it produced. The panel writes no sentence about a wave.
 *
 * ## The list stays
 *
 * The `campaign-wave-list` element is the hunt's own, and the e2e journey
 * reads it; so this panel is drawn **inside** it, and the waves it holds are
 * the same waves the flat list held.
 *
 * ## A chain that closed on itself
 *
 * The rows could name a chain that closes on itself. The tree opens it — the
 * oldest wave of the cycle is cut loose and becomes the top of the chain —
 * and the cut wave is **marked** (`data-cut`), because a chain cut open is a
 * fact about the rows and not a thing the reader has to guess at.
 */
export function WaveTree({ waves }: { waves: readonly CampaignWave[] }) {
  const tree = buildWaveTree(waves)

  if (tree.roots.length === 0) {
    return (
      <li className="max-w-sm text-xs text-arena-mute" data-testid="campaign-wave-empty">
        <RoomCopyText name="noWaveYet" />
      </li>
    )
  }

  return (
    <>
      {tree.roots.map((node) => (
        <WaveBranch key={node.wave.runId} node={node} />
      ))}
    </>
  )
}

/** One wave, and the waves that follow it. */
function WaveBranch({ node }: { node: WaveNode }) {
  const wave = node.wave

  return (
    <li
      className="max-w-sm text-xs text-arena-body"
      data-testid={`campaign-wave-${wave.runId}`}
      data-cut={node.cut ? 'true' : undefined}
    >
      <span className="text-arena-mute">#{wave.depth}</span>{' '}
      {/* **A look names itself, and names no raid** (D-125): it was a
          peek, so the raid was never entered. */}
      {wave.lookId !== undefined ? (
        <RoomCopyText name="aQuickLook" className="text-xs" wrapClassName="inline-grid" />
      ) : (
        <span>{wave.raidId ?? <RoomCopyText name="theHuntItself" className="text-xs" wrapClassName="inline-grid" />}</span>
      )}{' — '}
      <RoomCopyText
        name="waveActionsAndFindings"
        values={{
          actions: wave.actionsUsed,
          actionWord: actionWord(wave.actionsUsed),
          findings: wave.findings,
          findingWord: findingWord(wave.findings),
        }}
        className="text-xs"
        wrapClassName="inline-grid"
      />
      {node.children.length === 0 ? null : (
        <ol className="mt-1 ml-3 space-y-1 border-l border-arena-border pl-3">
          {node.children.map((child) => (
            <WaveBranch key={child.wave.runId} node={child} />
          ))}
        </ol>
      )}
    </li>
  )
}
