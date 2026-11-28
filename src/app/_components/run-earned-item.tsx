import { Bilingual } from '@/app/_components/bilingual'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import type { ReportEarnedItem } from '@/domain/reports/report'

/**
 * The item this run **earned** (M9-T27, D-115).
 *
 * ## The same rule as the item it carried
 *
 * This component writes **no words of its own** about the item ✅ — the
 * sentence is the **builder's** ✅ and the boundary is the **catalogue's** ✅,
 * so the page cannot say something the records do not ✅ (D-091 ✅).
 *
 * ## Why it is a panel of its own
 *
 * The item a run **carried** ✅ is the tool it had in its hand ✅; the item it
 * **earned** ✅ is the reward ✅ — and a reader who saw only the first would
 * not know what the run won ✅. So the two are drawn apart ✅, each with its
 * own heading ✅, and neither borrows the other's words ✅.
 */
export function RunEarnedItem({ earned }: { earned: ReportEarnedItem }) {
  return (
    <section className="arena-panel p-5" data-testid="report-earned-item">
      <h2 className="text-sm font-semibold">
        <RoomCopyText name="theItemThisRunEarned" />
      </h2>
      <p className="mt-2 max-w-sm text-sm text-arena-body" data-testid="report-earned-item-sentence">
        <Bilingual en={earned.sentence} th={earned.sentenceTh} />
      </p>
      {earned.boundary === undefined ? null : (
        <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="report-earned-item-boundary">
          <Bilingual en={earned.boundary} th={earned.boundaryTh ?? earned.boundary} />
        </p>
      )}
    </section>
  )
}
