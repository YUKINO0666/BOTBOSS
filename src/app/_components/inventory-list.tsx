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
      <h2 className="text-sm font-semibold">What you hold</h2>
      {items.length === 0 ? (
        <p className="mt-2 max-w-sm text-sm text-slate-300" data-testid="inventory-empty">
          You hold nothing yet. A run that files a finding earns an item.
        </p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="max-w-lg rounded-lg border border-arena-border p-3"
              data-testid={`inventory-item-${item.id}`}
            >
              <p className="text-sm font-semibold text-slate-200">{item.name}</p>
              <dl className="mt-2 space-y-1 text-xs">
                <div className="flex gap-2">
                  <dt className="shrink-0 text-slate-500">When it fires</dt>
                  <dd className="text-slate-300" data-testid={`inventory-when-${item.id}`}>
                    {item.when}
                  </dd>
                </div>
                {item.gives === undefined ? null : (
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-slate-500">What it gives</dt>
                    <dd className="text-slate-300" data-testid={`inventory-gives-${item.id}`}>
                      {item.gives}
                    </dd>
                  </div>
                )}
                {item.boundary === undefined ? null : (
                  <div className="flex gap-2">
                    <dt className="shrink-0 text-slate-500">What it does not do</dt>
                    <dd className="text-slate-400" data-testid={`inventory-boundary-${item.id}`}>
                      {item.boundary}
                    </dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="shrink-0 text-slate-500">Earned</dt>
                  <dd className="text-slate-400" data-testid={`inventory-earned-${item.id}`}>
                    {item.earnedAt}
                    {item.earnedByRunId === undefined ? '' : ` by the run ${item.earnedByRunId}`}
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
