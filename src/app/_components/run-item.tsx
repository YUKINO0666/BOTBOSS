import { Bilingual } from '@/app/_components/bilingual'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import type { ReportItem } from '@/domain/reports/report'

/**
 * The item a run carried, and what it did (M9-T13, D-073).
 *
 * ## An item that did not fire is still an item
 *
 * D-073 §3's first rule: **an item that does not fire says so.** The report
 * says *"the accountant's eye did not fire — the condition was not met"*,
 * not nothing. Rule 8 is the reason — a label that can lie is worse than no
 * label, and a report that said nothing about an item would let a reader
 * believe the item had helped.
 *
 * So the panel is drawn whenever the run carried an item, and the sentence it
 * shows is the **builder's** — this component writes no words of its own
 * about the item, so the page cannot say something the records do not (D-091).
 *
 * ## The boundary is shown too
 *
 * The item's **boundary** is what it does *not* cross — the clerk's sentence
 * about the effect it does not have. It is shown beside the sentence because
 * a reader who sees only what the item did would not know what it was not
 * allowed to do.
 */
export function RunItem({ item }: { item: ReportItem }) {
  return (
    <section className="arena-panel p-5" data-testid="report-item">
      <h2 className="text-sm font-semibold">
        <RoomCopyText name="theItemThisRunCarried" />
      </h2>
      <p className="mt-2 max-w-sm text-sm text-arena-body" data-testid="report-item-sentence">
        <Bilingual en={item.sentence} th={item.sentenceTh} />
      </p>
      {item.boundary === undefined ? null : (
        <p className="mt-1 max-w-sm text-xs text-arena-mute" data-testid="report-item-boundary">
          <Bilingual en={item.boundary} th={item.boundaryTh ?? item.boundary} />
        </p>
      )}
    </section>
  )
}
