# The wave chain — integration (GAME.md §8 item E)

**What this is:** the hunt's waves were a **flat list** (`<ol>`), so the one
relation a hunt is made of — *this wave follows that one* — was invisible. The
rows always held it (`CampaignWave.parentRunId`, `CampaignWave.depth`).

**What was built (already in the tree, do not re-create):**

| File | What it is |
|---|---|
| `src/domain/campaign/wave-tree.ts` | the **judgement** — pure; waves in, a tree out |
| `src/app/_components/wave-tree.tsx` | the **drawing** — `WaveTree`, renders the tree |
| `tests/unit/wave-tree.test.ts` | 14 unit tests (the judgement + the drawing) |

**This note is the only thing to apply.** `src/app/campaign/campaign-client.tsx`
was left untouched on purpose — several people are editing it at once.

---

## 1. The import

Add **one** line to `src/app/campaign/campaign-client.tsx`, in the import
block that already reads `@/app/_components/…` — **after** the
`live-progress` import and **before** the `@/domain/arena/commands` import
(the block is sorted by path):

```tsx
import { Bilingual } from '@/app/_components/bilingual'
import { FuelGauge } from '@/app/_components/fuel-gauge'
import { useLiveProgress } from '@/app/_components/live-progress'
import { WaveTree } from '@/app/_components/wave-tree'      // ← ADD THIS LINE
import {
  NO_PROBE_CHOSEN,
  resolveChosenProbe,
  type CommandFacts,
} from '@/domain/arena/commands'
```

## 2. The JSX

In the **waves section** — the `<section data-testid="campaign-waves">` —
replace the **body of the `<ol>`** with the tree. The `<ol>` itself stays
exactly where it is, with its `data-testid="campaign-wave-list"`, because the
e2e journey reads that element (`e2e/campaign.spec.ts`).

**Find** (inside `<section className="arena-panel p-4" data-testid="campaign-waves">`):

```tsx
          <ol className="mt-3 space-y-1" data-testid="campaign-wave-list">
            {view.waves.map((wave) => (
              <li key={wave.runId} className="max-w-sm text-xs text-slate-300">
                <span className="text-slate-400">#{wave.depth}</span>{' '}
                {/* **A look names itself, and names no raid** (D-125): it was a
                    peek, so the raid was never entered. */}
                {wave.lookId !== undefined ? 'a quick look' : (wave.raidId ?? 'the hunt')} —{' '}
                {wave.actionsUsed} actions, {wave.findings} finding
                {wave.findings === 1 ? '' : 's'}
              </li>
            ))}
            {view.waves.length === 0 ? (
              <li className="max-w-sm text-xs text-slate-400">No wave yet.</li>
            ) : null}
          </ol>
```

**Replace it with:**

```tsx
          <ol className="mt-3 space-y-1" data-testid="campaign-wave-list">
            <WaveTree waves={view.waves} />
          </ol>
```

**That is the whole change.** Nothing else in the file moves.

---

## Why it is safe to apply this way

- **The list stays.** `campaign-wave-list` still exists and still holds the
  waves — the tree is drawn **inside** it, not in place of it. The e2e
  journey (`'No wave yet.'`, `'#1'`, `'1 finding'`, `'a quick look'`) reads
  that element and still finds what it found.
- **The words are the same words.** The panel draws the depth, the raid (or
  the fact that it was a quick look, D-125), the actions spent and the
  findings produced — the wave's own rows, nothing new. *"No wave yet."* is
  the same sentence the flat list used.
- **The tree is the judgement's, not the page's.** `buildWaveTree` is pure and
  lives in `src/domain/campaign/wave-tree.ts`; the panel only draws what it
  returns. A wave whose parent is not in the list **stays at the top** (it
  does not vanish), a wave whose parent is in the list hangs **under** it,
  and a chain that closes on itself is **opened** (the oldest wave of the
  cycle is cut loose) and marked `data-cut="true"` — so the renderer cannot
  hang on a cycle.
- **Nothing was moved into the database** and no row was touched.

## What was run before handing this over

In a throwaway worktree (`/tmp/bba-wavetree-proof`, a copy of `HEAD` with
these three files added), **with this exact change applied to
`campaign-client.tsx`**:

- `npx eslint src/app/campaign/campaign-client.tsx` — clean
- `npx tsc --noEmit` — clean
- `npx vitest run tests/unit/commands.test.ts tests/unit/design-system.test.ts tests/unit/quick-look.test.ts tests/unit/wave-tree.test.ts`
  → **4 files, 71 tests, all passed**
- `npx vitest run` (the whole unit suite, in the main checkout, without this
  change applied) → **148 files, 2473 tests, all passed**

**After applying the change**, please run the e2e journey that reads the
waves — `npm run test:e2e` (which builds first), or at least
`e2e/campaign.spec.ts` — because the flat list became a tree and the
hunt's own list is what that journey reads.
