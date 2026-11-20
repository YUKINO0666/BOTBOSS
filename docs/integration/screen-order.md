# GAME.md §8 item I — the mission door, in the order the player needs it

**Task:** order the mission door's regions by what the player wants right now.
**PM's answer (GAME.md §8 item I):** *Next move card (top) → what you are doing (commands) → web world → evidence → AI squad (collapsed / foldable).*
**Files:** `src/app/arena/[missionId]/page.tsx` (reordered), `src/app/arena/[missionId]/squad-fold.tsx` (new), `tests/unit/arena-screen-order.test.ts` (new), `e2e/arena-order.spec.ts` (new).

This file is the integrator's copy: if another agent's edit to
`src/app/arena/[missionId]/page.tsx` clobbers the change, everything needed to
re-apply it is here.

---

## 1. The import

Add one import, next to the other `./…` imports of the same directory
(after `./run-panel`, before `./web-world-live`):

```tsx
import { SquadFold } from './squad-fold'
```

## 2. The JSX

### 2a. The slot for the next move card — **new**, immediately after the
`{notice ? ( … ) : null}` block and **before** the first grid

```tsx
        {/* ── The next move ──────────────────────────────────────────────────
            The slot for the card that tells the player what to do next
            (GAME.md §8 item I, M10-T2). It is **empty on purpose**: a card
            that says "nothing yet" would be a card that lies, and the card
            itself is another task's work. What this task owes that card is
            the **place**: the first thing on the page, above the commands —
            because the player wants to know *what to do* before anything
            else. */}
        <div id="next-move" data-testid="next-move-slot" />
```

The card another task is building goes **inside** this element (or replaces
it). The element has no box of its own, so an empty slot costs nothing on the
page.

### 2b. The first grid — the command area and the web world (**unchanged**)

```tsx
        {/* The regions are in the order a person needs them: the command
            first, then the world it acts on, then the evidence, and the
            squad last. On a phone that is the whole point — "Prepare the
            run" used to sit two thousand pixels down, behind the preview and
            the team. On a wide screen the grids place them in that same
            order, so the document order, the reading order and the focus
            order are one thing at every size.

            The two grids carry their own column widths, and **both keep the
            widths the regions had before the reorder**: the web world and
            the evidence stay in the wide column (2fr), the command area and
            the squad in the narrow one (1fr). The web world must not shrink
            — a shop the player cannot use is a shop the player cannot test
            (GAME.md §8 item I, "ห้ามพัง"). */}
        <div className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:items-start">
```

…followed by the **command area** (`data-testid="command-area"`) and the
**web world** (`data-testid="web-world"`), both **exactly as they are today**.

### 2c. The second grid — **new**, right after the first grid closes

```tsx
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr] lg:items-start">
          {/* D. Evidence panel ---------------------------------------------- */}
          <section className="arena-panel p-4" data-testid="evidence-panel">
            <h2 className="text-sm font-semibold">Evidence</h2>
            <EvidenceRegion />
          </section>

          {/* C. AI Squad — last, and foldable ------------------------------- */}
          <section className="arena-panel p-4" data-testid="squad">
            <SquadFold>
              <SquadRegion />
            </SquadFold>
          </section>
        </div>
```

**What moved:** the squad and the evidence **swap places**. The evidence was
in the wide column of the single grid and the squad in the narrow one; they
keep those widths (the second grid is `[2fr_1fr]`, the first is `[1fr_2fr]`),
so **nothing changes size** — only the order does.

**What did not change:** every `data-testid` keeps its name and its region
(`command-area`, `web-world`, `evidence-panel`, `squad`), and the web world
keeps its column, its `h-[28rem]` frame and its width (measured: 720 × 611
before and after).

---

## 3. The new file — `src/app/arena/[missionId]/squad-fold.tsx`

The squad's fold: a toggle, one honest line while it is folded, and the
four cards behind it. The **state is the browser's memory** (read through
`useSyncExternalStore`, so no `setState` in an effect and no second copy of
the answer), and the two pure functions — what the browser remembers, and
what the folded region says — are exported so a unit test can hold them.

```tsx
'use client'

import { useSyncExternalStore, type ReactNode } from 'react'

import { Bilingual } from '@/app/_components/bilingual'
import { agentNameOf, type AgentRole } from '@/domain/arena/agent-role'
import { useRun, type RunPhase } from './run-context'

/** Where the browser remembers the player's choice. */
export const SQUAD_FOLD_KEY = 'bot-boss-arena:squad-folded'

/** What the browser remembers, and what it means. */
export function foldFromStored(stored: string | null): boolean {
  return stored === 'folded'
}

/** What the browser is told to remember. */
export function foldToStored(folded: boolean): string {
  return folded ? 'folded' : 'expanded'
}

let remembered: boolean | undefined
const FOLD_EVENT = 'bot-boss-arena:squad-fold-changed'

function readFold(): boolean {
  if (remembered !== undefined) return remembered
  try {
    remembered = foldFromStored(window.localStorage.getItem(SQUAD_FOLD_KEY))
  } catch {
    remembered = false
  }
  return remembered
}

function serverFold(): boolean {
  return false
}

function subscribe(onChange: () => void): () => void {
  const onStorage = () => {
    remembered = undefined
    onChange()
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(FOLD_EVENT, onChange)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(FOLD_EVENT, onChange)
  }
}

function writeFold(folded: boolean): void {
  remembered = folded
  try {
    window.localStorage.setItem(SQUAD_FOLD_KEY, foldToStored(folded))
  } catch {
    // The fold still works for this visit; it just will not be remembered.
  }
  window.dispatchEvent(new Event(FOLD_EVENT))
}

export function squadFoldSummary(phase: {
  kind: RunPhase['kind']
  agent?: AgentRole
  reason?: string
}): { en: string; th: string } {
  // idle · preparing · prepared · running · done · failed — each one a fact
  // the run itself holds, in English and in Thai.
}

export function SquadFold({ children }: { children: ReactNode }) {
  const { phase } = useRun()
  const folded = useSyncExternalStore(subscribe, readFold, serverFold)

  const toggle = () => {
    writeFold(!folded)
  }

  const summary = squadFoldSummary({
    kind: phase.kind,
    ...(phase.kind === 'running' ? { agent: phase.agent } : {}),
    ...(phase.kind === 'failed' ? { reason: phase.reason } : {}),
  })

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-sm font-semibold">AI Squad</h2>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!folded}
          aria-controls="squad-fold-body"
          data-testid="squad-fold-toggle"
          className="rounded-lg border border-arena-border px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-arena-accent"
        >
          {folded ? 'Show the squad' : 'Fold the squad'}
        </button>
      </div>

      {folded ? (
        <p className="mt-2" data-testid="squad-fold-summary">
          <Bilingual en={summary.en} th={summary.th} className="max-w-sm text-xs text-slate-400" />
        </p>
      ) : null}

      <div id="squad-fold-body" hidden={folded} data-testid="squad-fold-body">
        {children}
      </div>
    </div>
  )
}
```

(The file in the tree is the full version, with the doc comments and every
branch of `squadFoldSummary` written out.)

**Why the fold starts open:** the four agent cards are what
`e2e/arena.spec.ts` and `e2e/team.spec.ts` assert are visible, and a region
that starts hidden makes those assertions fail for a reason that has nothing
to do with the run. The fold starts open and the player's choice is
remembered — fold it once and it stays folded.

---

## 4. The tests

- `tests/unit/arena-screen-order.test.ts` — reads the page's source and holds
  the order (`next-move-slot` → `command-area` → `web-world` →
  `evidence-panel` → `squad`), the two grids, the web world's `h-[28rem]`
  frame, D-054's "a command that cannot be used says why", and the fold's two
  pure functions.
- `e2e/arena-order.spec.ts` — the journey: the order in the document and on
  the screen, the web world's measured size, and the squad folding and
  unfolding.

Both go **red** when the order is broken — proved against copies, in
`/tmp/order-proof/`, so the checkout was never edited.
