import { Bilingual } from '@/app/_components/bilingual'
import { RoomCopyText } from '@/app/_components/room-copy-text'
import type { InventoryItemView } from '@/domain/rogue/item/inventory-view'

/**
 * What a person holds, on the screen (M9-T29).
 *
 * ## The panel writes no words of its own
 *
 * Every **fact** here is the **view's** ✅ ✅ — the item's name ✅ ✅, when it
 * fires ✅ ✅, what it gives ✅ ✅ and what it does **not** do ✅ ✅ ✅ ✅ — so
 * the screen cannot say something the catalogue does not ✅ ✅ ✅ (the same
 * rule the run's report panels follow ✅ ✅).
 *
 * The panel's own words are **labels** ✅ ✅ — *"When it fires"* ✅ ✅, *"What
 * it gives"* ✅ ✅ — and a label says what kind of thing a thing is ✅ ✅ ✅,
 * never what the thing is ✅ ✅ ✅ ✅.
 *
 * ## And the labels are **asked for** ✅ ✅
 *
 * **The room draws one language at a time** ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒ so a label
 * written **by hand** in English ✅ ✅ ⚠️ ✅ is a label a Thai reader meets
 * **in English** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ so the labels live in the room's **copy**
 * ✅ ✅ ✅ ⇒ ⇒ and the **facts** come as **pairs** ✅ ✅ ⇒ ⇒ and the pair is
 * drawn ✅ ✅ ⇒ ⇒ with the half the reader is reading ✅ ✅ ✅ ✅.
 *
 * ## The boundary is shown, and it is not decoration
 *
 * The boundary is what the item does **not** cross ✅ ✅ — and one item in the
 * catalogue has an effect the arena **will not use** ✅ ✅ (the purse ✅ ✅ —
 * six more actions ✅ ✅, a bound change ✅ ✅ ✅). Its line says so ✅ ✅ — so
 * a reader is never told that a promise the arena cannot keep is waiting for
 * them ✅ ✅ ✅.
 */
export function InventoryList({ items }: { items: readonly InventoryItemView[] }) {
  return (
    <section className="arena-panel p-5" data-testid="inventory-list">
      <h2 className="text-sm font-semibold">
        <RoomCopyText name="inventoryWhatYouHold" className="text-sm font-semibold" />
      </h2>
      {items.length === 0 ? (
        <p className="mt-2 max-w-sm text-sm text-arena-body" data-testid="inventory-empty">
          <RoomCopyText name="inventoryEmpty" className="text-sm text-arena-body" />
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="max-w-lg rounded-lg border border-arena-border p-3"
              data-testid={`inventory-item-${item.id}`}
            >
              {/* **The item's name is a pair** ✅ ✅ — the catalogue holds both
                  halves ✅ ✅ ⇒ and the room draws the one the reader is
                  reading ✅ ✅ (D-159 ✅ ✅) ⇒ ⇒ so the name is never an
                  English word in a Thai screen ✅ ✅ ✅ ✅. */}
              <p className="text-sm font-semibold text-arena-strong">
                <Bilingual
                  en={item.name.en}
                  th={item.name.th}
                  className="text-sm font-semibold text-arena-strong"
                />
              </p>
              <dl className="mt-2 space-y-1 text-xs">
                <div className="flex gap-2">
                  <dt className="shrink-0 text-arena-ash">
                    <RoomCopyText name="inventoryWhenItFires" className="text-arena-ash" />
                  </dt>
                  <dd className="text-arena-body" data-testid={`inventory-when-${item.id}`}>
                    <Bilingual
                      en={item.when.en}
                      th={item.when.th}
                      className="text-arena-body"
                    />
                  </dd>
                </div>
                {item.gives === undefined ? null : (
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-arena-ash">
                      <RoomCopyText name="inventoryWhatItGives" className="text-arena-ash" />
                    </dt>
                    <dd className="text-arena-body" data-testid={`inventory-gives-${item.id}`}>
                      <Bilingual
                        en={item.gives.en}
                        th={item.gives.th}
                        className="text-arena-body"
                      />
                    </dd>
                  </div>
                )}
                {item.boundary === undefined ? null : (
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-arena-ash">
                      <RoomCopyText
                        name="inventoryWhatItDoesNotDo"
                        className="text-arena-ash"
                      />
                    </dt>
                    <dd className="text-arena-mute" data-testid={`inventory-boundary-${item.id}`}>
                      <Bilingual
                        en={item.boundary.en}
                        th={item.boundary.th}
                        className="text-arena-mute"
                      />
                    </dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="shrink-0 text-arena-ash">
                    <RoomCopyText name="inventoryEarned" className="text-arena-ash" />
                  </dt>
                  <dd className="text-arena-mute" data-testid={`inventory-earned-${item.id}`}>
                    {item.earnedAt}
                    {item.earnedByRunId === undefined ? '' : ' '}
                    {item.earnedByRunId === undefined ? null : (
                      <RoomCopyText
                        name="inventoryEarnedByRun"
                        values={{ runId: item.earnedByRunId }}
                        className="text-arena-mute"
                      />
                    )}
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
