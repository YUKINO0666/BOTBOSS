# M10-T7 — the boss HP bar (integration note)

**Task:** GAME.md §8 item B — *"five cells in the order the raids come, broken / playing / not yet"*.
**Files:** `src/domain/campaign/boss-bar.ts` (new, pure) · `tests/unit/boss-bar.test.ts` (new) ·
`src/app/campaign/campaign-client.tsx` · `e2e/campaign.spec.ts`.
**Nothing else was touched** — `src/app/_components/fuel-gauge.tsx` was **not** changed: the pool bar
already drains (see §4 below).

---

## 1. The pure module — `src/domain/campaign/boss-bar.ts` (new)

```ts
import { MISSIONS } from '@/domain/missions/catalog'
import type { CampaignShield, CampaignWave } from '@/domain/campaign/campaign'

export type BossCellState = 'broken' | 'playing' | 'ahead'

export type BossFinding = { runId: string; reason: string }

export type BossCell = {
  raidId: string
  titleEn: string
  titleTh: string
  index: number
  state: BossCellState
  findings: number
  finding?: string
  says: { en: string; th: string }
}

export type BossBar = {
  cells: readonly BossCell[]
  shields: number
  broken: number
  currentRaid?: string
}

export type BossBarInput = {
  shields: readonly CampaignShield[]
  waves: readonly CampaignWave[]
  findings?: readonly BossFinding[]
  currentRaid?: string
}

export function buildBossBar(input: BossBarInput): BossBar
```

The rules it holds:

- **the order** — the cells come in the order the caller gives the shields, which is `RAID_ORDER`;
- **the three states**, in a fixed order: a shield that has fallen is **broken**, the raid the hunt
  is on (`currentRaid`) is **playing**, every other raid is **ahead**;
- **the count** is the **shield's own** `findings` — the bar never counts the findings again;
- **the finding** is named by **run**: a finding belongs to the raid whose *wave* raised it, so a
  quick look (a wave with no raid — D-125) is never named as the reason a shield fell;
- **the words** are looked up by the state and the shield's own numbers, in **both** languages, and
  they live in this module — the page adds none of its own;
- **it never breaks a shield itself** — it reads `shield.broken`, so GAME.md's *"a shield still
  breaks only under the same conditions as before"* holds by construction.

---

## 2. `src/app/campaign/campaign-client.tsx` — four edits

### 2.1 The import (next to the other `@/domain/campaign` imports)

```ts
import { buildBossBar, type BossCellState } from '@/domain/campaign/boss-bar'
```

### 2.2 The bar, built from the hunt's own state (in the component body, after `const poolTotal = …`)

```tsx
  /*
   * The boss's bar: five cells, one per raid, in the order the raids come.
   *
   * The bar is **built by the domain** from the hunt's own state — the
   * shields the rows say, the waves they came from, and the findings that
   * broke them — so a cell cannot claim anything the database does not hold.
   * The page draws the cells and adds none of its own words.
   */
  const boss = buildBossBar({
    shields: view.shields,
    waves: view.waves,
    findings: view.cards.map((card) => ({ runId: card.runId, reason: card.reason })),
    ...(view.currentRaid === undefined ? {} : { currentRaid: view.currentRaid }),
  })
```

### 2.3 The bar itself — **a new section in the WIDE column**, right after the pool panel
(inside `<div className="… lg:col-start-2 lg:row-start-1 lg:row-span-2">`, between the
`campaign-pool` section and the `campaign-market` section).

It is a new section rather than an edit to the `campaign-boss` panel, because that panel sits in the
**narrow** column (`lg:col-start-1 lg:row-start-2`) — five cells of text there are unreadable. The
existing `campaign-boss` panel (the shield list, `campaign-shield-list`, `shield-{raidId}`) is
**untouched**, so the e2e that reads it still passes.

```tsx
        {/* The boss's bar -------------------------------------------------- */}
        <section className="arena-panel p-4" data-testid="campaign-boss-bar">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">The boss</h2>
            <p className="text-xs text-slate-400" data-testid="campaign-boss-count">
              {boss.broken} / {boss.shields} shields broken
            </p>
          </div>

          {/*
            Five cells, in the order the raids come. A cell that has fallen
            says **why** — the finding that broke it, in the target's own
            words — because a colour on its own is not information.
          */}
          <ol className="mt-3 grid grid-cols-5 gap-2" data-testid="campaign-boss-cells">
            {boss.cells.map((cell) => (
              <li
                key={cell.raidId}
                data-testid={`boss-cell-${cell.raidId}`}
                data-state={cell.state}
                className={bossCellClass(cell.state)}
              >
                <p className="text-xs font-semibold text-slate-400">
                  {cell.index + 1} / {boss.shields}
                </p>
                <Bilingual
                  en={cell.titleEn}
                  th={cell.titleTh}
                  className="mt-1 text-xs font-semibold text-slate-200"
                />
                <Bilingual
                  en={cell.says.en}
                  th={cell.says.th}
                  className={`mt-1 text-xs ${bossCellWordClass(cell.state)}`}
                />
                {cell.finding === undefined ? null : (
                  <p
                    className="mt-1 text-xs text-arena-fail"
                    data-testid={`boss-finding-${cell.raidId}`}
                  >
                    {cell.finding}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>
```

### 2.4 Two helpers (module level, next to `planOf`)

```tsx
/**
 * How a cell of the boss's bar is drawn.
 *
 * Three looks, and they are told apart at a glance: a shield that has fallen
 * is red, the raid being fought has a bright frame, and a raid that has not
 * been reached is faded.
 */
function bossCellClass(state: BossCellState): string {
  switch (state) {
    case 'broken':
      return 'rounded-lg border border-arena-fail bg-arena-fail/10 p-2'
    case 'playing':
      return 'rounded-lg border-2 border-arena-accent bg-arena-accent/10 p-2'
    case 'ahead':
      return 'rounded-lg border border-arena-border bg-arena-inset/40 p-2 opacity-70'
  }
}

/** The colour of a cell's own words. */
function bossCellWordClass(state: BossCellState): string {
  switch (state) {
    case 'broken':
      return 'text-arena-fail'
    case 'playing':
      return 'text-arena-accent'
    case 'ahead':
      return 'text-slate-400'
  }
}
```

**Notes for the integrator**

- The design-system guard (`tests/unit/design-system.test.ts`) is strict about two things this edit
  obeys: **no `lang="th"` in this file** (every Thai half goes through `<Bilingual>`, which marks it
  itself), and **no weight but 400 / 600 / 700** (`font-semibold` only — `font-bold` belongs to an
  `h1`).
- The cell classes do **not** use `arena-fuel`: the fuel gauge is the only bar in the product, and
  the guard in `design-system.test.ts` says so.
- No animation: the *blinking frame* GAME.md asks for belongs to **M10-T9** (sound and animation,
  with an off switch). The playing cell has a bright frame instead.

---

## 3. The e2e journey — `e2e/campaign.spec.ts`

One test, plus one helper:

```ts
/**
 * How full the pool's bar is, in per cent.
 *
 * The bar is the fuel gauge, and it is fed what is **left** of the pool — so
 * it shortens as the hunt spends it. A bar that fills up as the hunt goes on
 * reads backwards, and this is how a browser says which one it is.
 */
async function poolBarWidth(page: Page): Promise<number> {
  const style = (await page.getByTestId('campaign-pool-bar').getAttribute('style')) ?? ''
  const match = /width:\s*([\d.]+)%/.exec(style)
  return match === null ? Number.NaN : Number(match[1])
}
```

```ts
  test('the boss has a bar of five cells, and the pool bar drains (M10-T7)', async ({ page }) => {
    await openTheHunt(page)

    // **The bar**: five cells, in the order the raids come.
    await expect(page.getByTestId('campaign-boss-cells').locator('li')).toHaveCount(5)
    await expect(page.getByTestId('campaign-boss-count')).toHaveText('0 / 5 shields broken')

    // The raid the hunt is on is **playing**; the four after it are **not yet
    // reached** — and a reader can tell them apart without reading a number.
    await expect(page.getByTestId('boss-cell-m1-price-check')).toHaveAttribute('data-state', 'playing')
    await expect(page.getByTestId('boss-cell-m1-guard-the-gate')).toHaveAttribute('data-state', 'ahead')
    await expect(page.getByTestId('boss-cell-m1-indistinguishable-buttons')).toHaveAttribute('data-state', 'ahead')

    // The pool bar is full — and it is a bar that **drains**, not one that
    // fills: it is fed what is left of the pool.
    expect(await poolBarWidth(page)).toBe(100)

    await buyProbe(page, PRICE_PROBE)
    await runProbe(page)

    // The shield has fallen, and the cell says **why**: the finding that
    // broke it, in the target's own words.
    await expect(page.getByTestId('boss-cell-m1-price-check')).toHaveAttribute('data-state', 'broken')
    await expect(page.getByTestId('boss-cell-m1-price-check')).toContainText('Broken')
    await expect(page.getByTestId('boss-finding-m1-price-check')).toContainText('total')

    // And the hunt has moved on: the next raid is the one being fought.
    await expect(page.getByTestId('boss-cell-m1-guard-the-gate')).toHaveAttribute('data-state', 'playing')
    await expect(page.getByTestId('campaign-boss-count')).toHaveText('1 / 5 shields broken')

    // The pool bar has **shortened**, and the hunt's own numbers say so.
    const drained = await poolBarWidth(page)
    expect(drained, 'the pool bar did not drain').toBeLessThan(100)
    expect(drained, 'the pool bar did not drain').toBeGreaterThan(0)
    await expect(page.getByTestId('campaign-pool-numbers')).toContainText('left of')
    await expect(page.getByTestId('campaign-pool-numbers')).not.toContainText('150 left of 150')
  })
```

---

## 4. The pool bar — it already drains, and it is proved

GAME.md §7.3 says the pool bar *"กว้างเท่า `spent / total`"* — **that is stale**: the client already
feeds the gauge the **remaining** count, and the gauge itself divides `remaining / total`:

```tsx
<FuelGauge remaining={view.budget.remaining} total={poolTotal} … testId="campaign-pool-bar" />
```

and `src/app/_components/fuel-gauge.tsx` computes `ratio = remaining / total`. So the bar **shortens**
as the hunt spends. **`src/app/_components/fuel-gauge.tsx` was not changed** — the fix was already
there, and changing it would have been a second answer.

Two guards hold that:

- `tests/unit/design-system.test.ts` — *"fills the bar by what is left of it"* (the gauge's own
  arithmetic);
- `tests/unit/boss-bar.test.ts` — *"drains rather than fills — it is fed what is left of the pool"*,
  which reads the client's **own source** and fails if the gauge is fed `spent` instead of
  `remaining`.

The hunt's own numbers element is unchanged and still reads
*"*{remaining} left of {total} · {spent} spent · {reserved} claimed"* — the e2e asserts it still says
*"left of"* and no longer says *"150 left of 150"* once a wave has run.

---

## 5. The proof (rule 9)

Every guard was broken on purpose and shown to go red. The mutations were run **in a throwaway copy of
the tree** (`/tmp/bba-m10t7`), so the shared checkout was never edited.

| Mutation | What it breaks | Result |
|---|---|---|
| a fallen shield no longer reads as **broken** | `stateOf` | **1 test red** — *"shows a broken shield as broken…"* |
| the raid being fought no longer reads as **playing** | `stateOf` | **6 tests red** |
| the bar names **no** finding | `findingsOf` | **2 tests red** |
| the bar names **any** finding | `findingsOf` | **2 tests red** (*"never names a finding from another raid"*, *"never names a quick look"*) |
| the cells come in the **wrong order** | `buildBossBar` | **8 tests red** |
| the bar **decides for itself** that a shield fell | `buildCell` | **1 test red** — *"never breaks a shield itself"* |
| the cell says the **same thing in both languages** | `saysFor` | **1 test red** — *"says in both languages"* |
| the pool bar **fills** instead of draining | the client's wiring | **1 test red** — *"drains rather than fills"* |
| (e2e) the bar lies about a fallen shield | `stateOf` | **the e2e went red** at the `data-state` assertion |

**One mutation changed nothing and was re-aimed**: swapping the order of the `broken` and `playing`
checks in `stateOf` is a **no-op** — the hunt's `currentRaid` is the first *unbroken* shield, so a
broken shield is never the raid being fought. It was replaced by the two mutations above that do
change the answer.

**No test was weakened.**
