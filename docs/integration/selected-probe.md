# M10-T2 — the command buys the probe the player chose

**Task:** M10-T2 — *ข้อ 0.2 — the command buys the lead the player chose* (the real
defect in `docs/GAME.md` §7.8, item 2).

**Files this task owns:**

| File | What changed |
|---|---|
| `src/domain/arena/commands.ts` | `NO_PROBE_CHOSEN`, `resolveChosenProbe`, `CommandFacts.chosenProbeId`, the gate in `investigate()` |
| `src/app/campaign/campaign-client.tsx` | the choice state, the radio on each market card, the two handlers |
| `tests/unit/commands.test.ts` | seven new tests + `chosenProbeId` in `everythingPossible()` |
| `e2e/campaign.spec.ts` | one new journey + the existing *"every command"* journey now chooses a probe first |

**Nothing else was touched.** The direct *"Buy this probe"* button on each card
(`lead-buy-{id}`) is untouched: it still buys that probe straight away, and it
still waits for a person's approval (D-035).

---

## 1. `src/domain/arena/commands.ts`

### 1a. The import surface (nothing new is imported)

The module stays framework-free. Two things are added **beside** `buildCommands`:

```ts
/**
 * Why the hunt's command cannot buy a probe yet.
 *
 * **One answer, two speakers.** The command area says it when the command
 * is dark, and the market panel says it if the command is pressed anyway —
 * and they say the *same words*, because two answers to one question is one
 * answer too many (D-089's lesson).
 *
 * In English and in Thai, because the command area's reason is a pair.
 */
export const NO_PROBE_CHOSEN = {
  en: 'Choose a probe in the market first — this command buys the probe you picked.',
  th: 'เลือกเบาะในตลาดก่อน — คำสั่งนี้ซื้อเบาะที่คุณเลือก',
} as const

/**
 * The probe the hunt's command buys.
 *
 * The command buys **the probe the player chose** — never the first one on
 * sale. That was a real defect (`docs/GAME.md` §7.8, item 2): the command
 * read like a general *"investigate this"*, and it always bought
 * `market[0]`, so a player who was looking at the third probe got the first
 * one and never knew it.
 *
 * **Nothing chosen means nothing to buy.** The answer is `undefined`, and the
 * command says why in words instead of buying a probe the player did not
 * pick. A choice that is **no longer on sale** — the hunt moved on to the
 * next raid — is the same answer: the probe is gone, so there is nothing to
 * buy and the player chooses again.
 *
 * Pure: the market and the choice in, one probe out.
 */
export function resolveChosenProbe<T extends { readonly id: string }>(
  market: readonly T[],
  chosenId: string | undefined,
): T | undefined {
  if (chosenId === undefined || chosenId === '') return undefined
  return market.find((lead) => lead.id === chosenId)
}
```

### 1b. The new fact — in `CommandFacts`

It is **optional**, because `src/app/arena/[missionId]/arena-regions.tsx` builds
the same type and is **not** this task's file. The mission door never sets it,
and the mission's *investigate* command never reads it.

```ts
  /** The Explorer and the Chaos Tester may be asked what to try next. */
  canAskSuggestions: boolean
  /** There is something to investigate. */
  canInvestigate: boolean
  /**
   * The probe the player chose in the market, when they chose one.
   *
   * The hunt's command buys **this** probe — never the first one on sale
   * (M10-T2). Absent means the player has chosen nothing yet, and the
   * command says so rather than buying a probe they did not pick.
   */
  chosenProbeId?: string
```

### 1c. The gate — in `investigate()`

The campaign's wording is corrected (it used to say *"Buy the first probe on
sale"*), and the gate goes **after** the hunt-state gates, so the more
informative reason wins (a hunt with an empty market says *"nothing on sale"*,
not *"choose a probe"*):

```ts
    saysEn:
      mode === 'campaign'
        ? 'Buy the probe you chose and show you its plan before anything runs.'
        : 'Ask the squad to walk the target and bring back what it finds.',
    saysTh:
      mode === 'campaign'
        ? 'ซื้อเบาะที่คุณเลือก แล้วให้เห็นแผนก่อนที่จะรันจริง'
        : 'ขอให้ทีมสำรวจเป้าหมายแล้วนำสิ่งที่พบกลับมา',
```

```ts
  // **The hunt buys the probe the player chose** (M10-T2). With nothing
  // chosen there is no honest probe to buy, and the command says so rather
  // than buying the first one on sale behind the player's back.
  if (mode === 'campaign' && facts.chosenProbeId === undefined) {
    return unavailable(base, NO_PROBE_CHOSEN.en, NO_PROBE_CHOSEN.th)
  }
  return available(base)
```

---

## 2. `src/app/campaign/campaign-client.tsx`

### 2a. The import

```tsx
import {
  NO_PROBE_CHOSEN,
  resolveChosenProbe,
  type CommandFacts,
} from '@/domain/arena/commands'
```

(merges with the `import type { CommandFacts } from '@/domain/arena/commands'`
that was there before)

### 2b. The choice state — next to the other `useState`s

```tsx
  /**
   * The probe the player chose in the market (M10-T2).
   *
   * The hunt's *"Investigate this element"* command buys **this** probe. It
   * used to buy the first one on sale, whatever the player was looking at —
   * so the player pressed a command that read like *"look into this"* and got
   * a different probe, without being told.
   *
   * The choice is **the player's own** and it lives in the browser, like the
   * board: it is a thing the player picks, not a thing the arena decides.
   */
  const [chosenLeadId, setChosenLeadId] = useState<string | undefined>(undefined)
```

### 2c. The decision — after the `view === undefined` early return, before `facts`

```tsx
  /**
   * The probe the player chose — and **only** it.
   *
   * The choice is resolved against the market that is on sale **now**: a hunt
   * that moved on to the next raid takes its probes with it, so a choice
   * that is no longer for sale buys nothing. That is the honest answer, and
   * it is the same answer the command area gives when the command is dark.
   */
  const chosenProbe = resolveChosenProbe(view.market, chosenLeadId)
```

and, inside the `facts` object:

```tsx
    // **The hunt buys the probe the player chose** (M10-T2) — so the command
    // is dark until there is one to buy.
    ...(chosenProbe === undefined ? {} : { chosenProbeId: chosenProbe.id }),
```

### 2d. The handler — a `useCallback` after `buy`

```tsx
  /**
   * Buy **the probe the player chose** (M10-T2).
   *
   * The hunt's *"Investigate this element"* command comes through here, and
   * it buys the probe in the market the player picked. With nothing chosen
   * there is no probe to buy, and the reason is the domain's own words — the
   * same ones the command area shows while the command is dark.
   */
  const buyChosenProbe = useCallback(
    (chosenId: string | undefined): void => {
      if (chosenId === undefined) {
        setMarket({ kind: 'failed', reason: NO_PROBE_CHOSEN.en })
        return
      }
      void buy({ id: chosenId, kind: 'probe' })
    },
    [buy],
  )
```

and the two handlers — **this is the defect's own place**:

```tsx
            // The hunt investigates by buying **the probe the player chose**
            // (M10-T2) — never the first one on sale. The plan workflow is
            // the same workflow under another name, so it is bound the same
            // way: no command can ever be a button with nothing behind it.
            'prepare-plan': () => {
              buyChosenProbe(chosenProbe?.id)
            },
            'buy-probe': () => {
              buyChosenProbe(chosenProbe?.id)
            },
```

**`view.market[0]` appears nowhere in the file any more** — and a unit test
holds that.

### 2e. The market panel says which probe is chosen

Just above the grid of cards:

```tsx
          {/* **Which probe the command will buy** (M10-T2). The player picks
              it in the market, and the page says which one they picked — so
              the command is never a surprise. */}
          <p className="mt-2 max-w-sm text-xs text-slate-400" data-testid="campaign-chosen-probe">
            {chosenProbe === undefined
              ? 'No probe is chosen yet — choose one below, and the command will buy that one.'
              : `The command will buy: ${chosenProbe.titleEn}`}
          </p>
```

### 2f. The card's radio — `MarketLeadCard`

The component gains two props:

```tsx
function MarketLeadCard({
  lead,
  phase,
  onBuy,
  chosen,
  onChoose,
}: {
  lead: CampaignMarketLead
  phase: MarketPhase
  onBuy: (item: { id: string; kind: 'probe' | 'look' }) => Promise<void>
  /** Is this the probe the player chose for the command? */
  chosen: boolean
  /** The player chose this probe for the command (M10-T2). */
  onChoose: (leadId: string) => void
}) {
```

and, **above** the *"Buy this probe"* button (which is untouched):

```tsx
      {/* **Choosing, not buying** (M10-T2). The radio says which probe the
          *"Investigate this element"* command will buy; the button below
          buys this probe straight away. They are two different things, so
          they are two different controls — a market where choosing a probe
          also bought it would be a market with one button wearing two
          names. */}
      <label className="mt-2 flex max-w-sm items-center gap-2 text-xs text-slate-300">
        <input
          type="radio"
          name="campaign-chosen-probe"
          value={lead.id}
          checked={chosen}
          onChange={() => onChoose(lead.id)}
          data-testid={`lead-choose-${lead.id}`}
        />
        <span>Choose this probe for the command</span>
        {chosen ? (
          <span className="font-semibold text-arena-accent" data-testid={`lead-chosen-${lead.id}`}>
            Chosen
          </span>
        ) : null}
      </label>
```

and the call site gains two props:

```tsx
              <MarketLeadCard
                key={lead.id}
                lead={lead}
                phase={market}
                onBuy={buy}
                chosen={chosenLeadId === lead.id}
                onChoose={setChosenLeadId}
              />
```

**The quick looks are not given a radio.** A look is a *peek*, not a probe
(D-125); the command buys a probe.

---

## 3. The tests

### 3a. `tests/unit/commands.test.ts` — seven new tests

`everythingPossible()` gains one field, so *"everything is possible"* means
everything — including a chosen probe:

```ts
    // **Everything is possible** includes a probe being chosen: the hunt's
    // command buys the probe the player chose (M10-T2), so a hunt where
    // nothing is chosen is not a hunt where everything is possible.
    chosenProbeId: 'price-one-line-total',
```

The new block is `describe('the probe the player chose', …)`:

| Test | What it holds |
|---|---|
| `is unavailable on the hunt until a probe is chosen` | the command is dark, and says why **in English and in Thai** |
| `is available on the hunt once a probe is chosen` | the gate does not refuse a chosen probe |
| `does not ask the mission door for a chosen probe` | the gate does not leak into the mission door |
| `buys the probe the player chose, and never the first one on sale` | the resolution answers with the **chosen** id |
| `buys nothing when no probe is chosen` | nothing chosen ⇒ nothing to buy |
| `buys nothing when the chosen probe is no longer on sale` | the market check holds |
| `never lets the hunt fall back to the first probe on sale` | **the page's own source** is read: no `view.market[0]`, and the radio exists beside the untouched buy button |

### 3b. `e2e/campaign.spec.ts` — one new journey

`test('the command buys the probe the player chose (M10-T2)')`:

1. the market's **first** probe on sale is `price-one-line-total` (*"One coffee,
   every line"*) — the one the command used to buy every time;
2. **nothing is chosen** ⇒ the command is `data-available="no"` and says *"Choose
   a probe in the market first"* and *"เลือกเบาะในตลาดก่อน"*;
3. the player chooses `price-two-line-total` ⇒ the card says *"Chosen"* and the
   panel says *"The command will buy: Two coffees, every line"*;
4. the command is pressed ⇒ the plan that comes back is **that** probe's plan
   (*"Two coffees, every line"*) and **not** the first one's;
5. **nothing ran** — the shop's cart is empty and the pool has spent nothing.

The existing journey `every command on the hunt does something (M4-T2)` had to
change, because the command is now dark until a probe is chosen. It was
**strengthened, not weakened** — it now asserts the dark state *and* the reason
before it chooses a probe:

```ts
    // **Investigate** buys **the probe the player chose** (M10-T2). With
    // nothing chosen the command is dark and says why — it does not buy the
    // first probe on sale behind the player's back.
    const investigate = page.getByTestId('command-investigate')
    await expect(investigate).toHaveAttribute('data-available', 'no')
    await expect(investigate).toContainText('Choose a probe in the market first')

    await page.getByTestId(`lead-choose-${PRICE_PROBE}`).click()
    await expect(investigate).toHaveAttribute('data-available', 'yes')
    await investigate.click()
    await expect(page.getByTestId('campaign-prepared')).toBeVisible()
    await expect(page.getByTestId('campaign-plan-steps')).toContainText('navigate')
```

---

## 4. Rule 9 — the guards that were broken on purpose

Every guard above was shown to go **red** in a throwaway git worktree
(`git worktree add --detach`, the tree's own files copied in), and restored
from its pristine bytes afterwards:

| Mutation | What went red |
|---|---|
| the chosen-probe gate deleted from `investigate()` | `is unavailable on the hunt until a probe is chosen` |
| the client back to `view.market[0]` | `never lets the hunt fall back to the first probe on sale` |
| `resolveChosenProbe` answering with `market[0]` | `buys the probe the player chose…` + `buys nothing when the chosen probe is no longer on sale` |
| `resolveChosenProbe` ignoring the market | `buys nothing when the chosen probe is no longer on sale` |

And the **e2e** was broken the same way (the client back to `view.market[0]`,
rebuilt, re-run): the new journey goes red on
`expect(investigate).toHaveAttribute('data-available', 'no')`.

**No test was weakened.**
