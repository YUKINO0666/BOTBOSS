# M10-T5 — rule against value (integration note)

**Task:** GAME.md §7.6 and §8 item C — *"the word `verified` goes; a rule says **the target contradicts itself** where a value says **still a suspicion**"*.
**Files:** `src/domain/arena/strength-wording.ts` (new, pure) · `tests/unit/strength-wording.test.ts` (new) ·
`src/app/campaign/campaign-client.tsx` · `src/app/runs/[runId]/page.tsx` · `e2e/campaign.spec.ts`.
**Nothing else was touched** — `src/domain/verification/checks.ts` (where the strength lives) was **not**
changed: `checkStrength` is exactly as it was, and the strength is still a property of the check's
**kind**, in code.

---

## 1. The pure module — `src/domain/arena/strength-wording.ts` (new)

One door, one closed table, no free text a caller may write.

```ts
export type StrengthWordingKind = 'boss' | 'suspicion' | 'unknown'

export type StrengthWording = {
  /** The English. */
  en: string
  /** The Thai — the same statement, in the other language of the room. */
  th: string
  /** Which of the three this is. */
  kind: StrengthWordingKind
}

const RULE: StrengthWording = {
  en: 'the target contradicts itself',
  th: 'เป้าหมายขัดแย้งกับตัวเอง',
  kind: 'boss',
}

const VALUE: StrengthWording = {
  en: 'still a suspicion — it has to be proved',
  th: 'ยังเป็นข้อสงสัย — ต้องพิสูจน์',
  kind: 'suspicion',
}

const UNKNOWN: StrengthWording = {
  en: 'the arena does not know what kind of check this was',
  th: 'สนามไม่รู้ว่านี่เป็นการตรวจแบบไหน',
  kind: 'unknown',
}

/** A `Map`, not an object: an object would answer `WORDINGS['toString']` with a function. */
const WORDINGS = new Map<string, StrengthWording>([
  ['rule', RULE],
  ['value', VALUE],
])

export function wordingFor(strength: string): StrengthWording {
  return WORDINGS.get(strength) ?? UNKNOWN
}
```

The two phrases, in both languages:

| strength | kind | English | Thai |
|---|---|---|---|
| `rule` | `boss` | **the target contradicts itself** | **เป้าหมายขัดแย้งกับตัวเอง** |
| `value` | `suspicion` | **still a suspicion — it has to be proved** | **ยังเป็นข้อสงสัย — ต้องพิสูจน์** |
| (anything else) | `unknown` | the arena does not know what kind of check this was | สนามไม่รู้ว่านี่เป็นการตรวจแบบไหน |

**Why the third row.** A strength this build does not know gets words that **claim nothing** — a label
that can lie is worse than no label (rule 8), so a row that somehow held a word nobody here knows must
never be shown as a broken boss. The table is closed: there is no third strength to choose.

---

## 2. `src/app/campaign/campaign-client.tsx` — three edits

### 2.1 The import (next to the other `@/domain/arena` imports)

```ts
import { wordingFor } from '@/domain/arena/strength-wording'
```

### 2.2 The plan's checks — the prepared plan's list

**Before**

```tsx
          {prepared.checks.map((check) => (
            <li key={check.index} className="max-w-sm text-xs text-slate-300">
              <span className="text-slate-400">{check.index}.</span> {check.says}{' '}
              <span className="text-slate-400">({check.strength})</span>
            </li>
          ))}
```

**After**

```tsx
          {prepared.checks.map((check) => (
            <li key={check.index} className="max-w-sm text-xs text-slate-300">
              <span className="text-slate-400">{check.index}.</span> {check.says}{' '}
              {/* **The meaning, not the label** (M10-T5): a rule says the
                  target contradicts itself, a value says it is still a
                  suspicion — and the strength is the check kind's, in code. */}
              <Bilingual
                en={wordingFor(check.strength).en}
                th={wordingFor(check.strength).th}
                className="text-slate-400"
              />
            </li>
          ))}
```

### 2.3 The card — the hunt's cards

**Before**

```tsx
      <p className="mt-1 max-w-sm text-xs text-slate-400">
        {card.strength} · {card.kind} · run {card.runId}
      </p>
```

**After**

```tsx
      <p className="mt-1 max-w-sm text-xs text-slate-400">
        {/* **The meaning, not the label** (M10-T5): the word "rule" or
            "value" said nothing to a player. A rule says the target
            contradicts itself; a value says it is still a suspicion — and
            the strength is the check kind's, in code. */}
        <span data-testid={`card-strength-${card.runId}-${card.checkIndex}`}>
          <Bilingual
            en={wordingFor(card.strength).en}
            th={wordingFor(card.strength).th}
            className="font-semibold"
          />
        </span>
        {' · '}
        {card.kind} · run {card.runId}
      </p>
```

The `data-testid` is new, and the e2e reads **that** element — so the assertion is about the wording
and not about the card's other words (the reason, the kind, the run id).

**Notes for the integrator**

- Every Thai half goes through `<Bilingual>`, which marks the language itself — the design-system
  guard (`tests/unit/design-system.test.ts`) refuses a raw `lang="th"` in this file.
- `font-semibold` only: the design system allows the weights 400 / 600 / 700 and reserves `font-bold`
  for an `h1`.
- **The card's review line is untouched** — *"stands as: verified / needs_review / rejected"* is a
  **person's decision** (M4-T4), not the strength. See §6.

---

## 3. `src/app/runs/[runId]/page.tsx` — three edits

### 3.1 The import

```ts
import { wordingFor } from '@/domain/arena/strength-wording'
```

### 3.2 The checks list

**Before**

```tsx
              <span className="text-slate-400">({check.strength})</span> —{' '}
```

**After**

```tsx
              <span className="text-slate-400">({wordingFor(check.strength).en})</span> —{' '}
```

### 3.3 The finding's line

**Before**

```tsx
        The check that failed: {finding.checkKind} ({finding.strength}) — {finding.checkId}
```

**After**

```tsx
        The check that failed: {finding.checkKind} ({wordingFor(finding.strength).en}) —{' '}
        {finding.checkId}
```

**The report page is in English** — it has been since M5 — so the report shows the English half. The
**export** (JSON / Markdown) still carries the machine's `strength` word, which is right: the export is
a machine's copy.

**The confidence note is untouched.** It follows the **classification**, not the strength
(`confidenceNoteFor` in the same file) — the rule this task must not break.

---

## 4. The e2e — `e2e/campaign.spec.ts`

### 4.1 One changed assertion (an existing test, **not** weakened)

The test *"buying a probe shows its plan, and runs nothing (D-035)"* asserted that the plan's checks
list said the word **"rule"**. That word is what this task replaces, so the assertion now reads the
**meaning** — a **stronger** assertion, not a weaker one:

```ts
    // The check is a **rule** — the shop's own total against the shop's own
    // lines — so a failure of it is the shop contradicting itself. **And the
    // player is told that, not the label** (M10-T5): the word "rule" says
    // nothing to somebody who does not write the code.
    await expect(page.getByTestId('campaign-plan-checks')).toContainText(
      'the target contradicts itself',
    )
```

### 4.2 One new journey

```ts
  test('rule against value: a rule card and a value card say different things (M10-T5)', async ({
    page,
  }) => {
    await openTheHunt(page)

    // A **rule** — the shop's own total against the shop's own lines — so a
    // failure of it is the shop contradicting itself.
    await buyProbe(page, PRICE_PROBE)
    const ruleRun = await runProbe(page)

    // A **value** — the shop disagrees with something the probe wrote down,
    // so it is a suspicion and not a confirmed bug.
    await buyProbe(page, GATE_PROBE)
    const valueRun = await runProbe(page)

    // Both cards are on the table: the rule's and the value's.
    await expect(page.getByTestId(`card-${ruleRun}-0`)).toBeVisible()
    await expect(page.getByTestId(`card-${valueRun}-0`)).toBeVisible()

    const ruleWords = page.getByTestId(`card-strength-${ruleRun}-0`)
    const valueWords = page.getByTestId(`card-strength-${valueRun}-0`)

    // **The rule card says the target contradicts itself** — the boss is
    // broken, and the evidence is the target's own.
    await expect(ruleWords).toContainText('the target contradicts itself')

    // **And the value card says it is still a suspicion** — the target may be
    // wrong, or the probe may be, and a person has to say which.
    await expect(valueWords).toContainText('still a suspicion')

    // **The two are different words** — the whole point of the task.
    expect(await ruleWords.innerText()).not.toBe(await valueWords.innerText())

    // **And the raw strength word is gone**: "rule" and "value" say nothing
    // to a player, and the game is not about the labels.
    await expect(ruleWords).not.toContainText('rule')
    await expect(valueWords).not.toContainText('value')
  })
```

---

## 5. The proof (rule 9)

Every guard was broken on purpose and shown to go red. The mutations ran **in a throwaway copy of the
tree** (`/tmp/bba-m10t5-proof` — a copy of `src/`, `tests/` and the vitest config, with
`node_modules` symlinked), so the shared checkout was never edited. The script is
`/tmp/m10t5_prove.py`.

| Mutation | What it breaks | Result |
|---|---|---|
| the rule branch reaches the value's words | `RULE` | **3 tests red** — *"says the target contradicts itself"*, *"does not claim a suspicion"*, *"say different things in both languages"* |
| the rule branch says it is a suspicion | `RULE.kind` | **5 tests red** |
| the table stops being closed (`'RULE'` gets in) | `wordingFor` | **1 test red** — *"claims nothing at all"* |
| the card prints the raw strength word again | the card's JSX | **1 test red** — *"print the raw strength word nowhere"* |
| the plan's checks print the raw strength word again | the plan's JSX | **1 test red** — *"print the raw strength word nowhere"* |
| the run report prints the raw strength word again | the report's JSX | **1 test red** — *"print the raw strength word nowhere"* |
| the run report stops asking the module | the report's JSX | **1 test red** — *"ask the module for the wording"* |
| the confidence note follows the strength instead of the classification | the report's JSX | **1 test red** — *"keep the confidence note on the classification, not the strength"* |

The unit file is **18 tests**, and the baseline is green before every mutation and green again after
every one was restored.

### The e2e's own proof

The e2e was proved **in a copy of the tree** — `/tmp/bba-m10t5-build`, the source copied with
`cp -a` and `node_modules` **hard-linked** (`cp -al`) — so the shared checkout was never broken and
the shared `.next` was never touched. (Turbopack refuses to build through a **symlinked**
`node_modules`; hard links are a real directory tree and it builds fine.)

| Step | Result |
|---|---|
| the copy builds and the e2e runs | **1 passed** (green baseline) |
| the rule branch made to say the **value's** words, rebuilt | **1 failed** — the rule card read *"still a suspicion — it has to be proved"* where the test expected *"the target contradicts itself"* |
| the module restored, rebuilt | **1 passed** |

The two **existing** e2e tests that read the same screens were run against the same build and both
pass: *"buying a probe shows its plan, and runs nothing (D-035)"* (the assertion this task changed)
and *"a suspicion is proved again, and only then may a person confirm it (M4-T4)"*.

**One mutation stayed green and was re-aimed.** The first form of the last mutation removed only the
**import** of the module from the run report — and the guard stayed green, because the guard asks the
screen's **source** whether it *calls* `wordingFor(<a strength>)`, and the two call sites were still
there. It was re-aimed at the two **call sites**, which is the thing the guard names. The guard was
also made exact at the same time: it now looks for `wordingFor((check|card|finding).strength)` rather
than for the string `wordingFor(`.

**No test was weakened.**

The unit file also holds the **composed** chain, so the wording cannot drift from the kind:

- *"is the boss's words for a rule and a suspicion's words for a value"* — every kind in the closed
  catalogue is checked, `checkStrength` is asked, and the wording must follow;
- *"cannot put a strength into a check"* — `PlanCheckSchema` is `.strict()`, so a plan that named its
  own strength is **refused** (D-041);
- *"gets the strength from the kind, through the verifier"* — the **verifier** is asked, and the
  strength it returns is the one the row carries.

---

## 6. What this task did **not** do — for the integrator

1. **The card's review line still says *"stands as: verified"*.** That word is a **person's decision**
   (M4-T4's review: `verified` / `needs_review` / `rejected`), not the strength, and two existing e2e
   assertions read it (`card-review-status-{runId}-0`). GAME.md §8 C says the word *"must go"* — but the
   wording that replaces it is the **strength's** wording, and the review's vocabulary lives in
   `src/domain/verification/result-classification.ts` and `src/domain/reports/vocabulary.ts`, which were
   out of this task's file list. **This is the one thing that may still need the PM's word**: the
   review status is a real, separate fact, and dropping it would lose "a person has looked at this yet".

2. **The strength word is still on three other screens**, all outside this task's file list:
   `src/app/arena/[missionId]/run-panel.tsx` (two places), `src/app/_components/evidence-panel.tsx`
   (one) and `src/app/campaigns/[campaignId]/page.tsx` (the hunt's report — one). The hunt's report is
   the **report**, and the export carries the machine's word on purpose.

3. **No colour and no icon.** GAME.md §8 C's table asks for red + a broken icon for a rule and yellow
   + a "?" for a value. The arena has no red token yet (`--color-arena-warn` is the only warm one), and
   `src/app/globals.css` was outside this task's file list. The **marker** is there
   (`wording.kind` is `'boss' | 'suspicion' | 'unknown'`), so a later task can style it without
   touching the wording.
