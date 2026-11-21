# The integration note — GAME.md §8 item D (one word for the action)

**From:** the session that built the vocabulary · **To:** the session that owns
the hunt's pages · **Milestone:** M10

## What I built

| file | what it is |
|---|---|
| `src/domain/arena/vocabulary.ts` | **new** — the game's words, in English and Thai, in one table, plus the registry of retired spellings |
| `tests/unit/vocabulary.test.ts` | **new** — 9 tests, including the guard that walks the whole codebase for a retired spelling |
| `src/app/_components/command-area.tsx` | **edited** — the command's **Thai name** is drawn (it was written down and never shown) |
| `src/domain/arena/commands.ts` | **edited** — every vocabulary word now comes from the vocabulary; the shield's word is the hunt's word |
| `src/app/campaign/campaign-client.tsx` | **edited** — the boss panel's heading carries the shield's Thai word |

**The rule.** One thing, one word, in one place. `GAME_WORDS` is the only
place the words are written down, and the files that speak them ask for them.

**The retired spelling.** The boss's armour was *"เกราะ"* on the hunt's pages
and *"โล่"* in one sentence of the command area — the same thing under two
names. The old spelling is now in `RETIRED_GAME_WORDS` and **nowhere else**,
and `tests/unit/vocabulary.test.ts` walks every source file under `src/`,
`tests/` and `e2e/` to keep it that way.

## If my edit was clobbered — re-apply these

### 1. `src/app/_components/command-area.tsx` (the Thai name on the button)

Replace

```tsx
            {command.labelEn}
```

with

```tsx
            {/* The command's name in **both** languages (GAME.md §8 item D).
                The Thai used to be written down in `commands.ts` and never
                drawn, so a Thai player saw six English names and six Thai
                explanations — and the name is the part that has to be
                understood before the explanation is of any use. */}
            <Bilingual en={command.labelEn} th={command.labelTh} />
```

`Bilingual` was already imported in that file; **nothing else changes**. The
six commands keep their order, their test ids (`command-<id>`) and their
workflows — only the name is now drawn in both languages.

### 2. `src/domain/arena/commands.ts` (the words come from the vocabulary)

Add at the very top of the file, above the doc comment:

```ts
import { GAME_WORDS } from '@/domain/arena/vocabulary'
```

Then, in `investigate()`:

```ts
      return unavailable(
        base,
        `Every ${GAME_WORDS.shield.en} is broken, so there is nothing left to investigate.`,
        `ทุก${GAME_WORDS.shield.th}ถูกทะลุแล้ว จึงไม่มีอะไรให้สืบสวนต่อ`,
      )
```

and, in the same function, the pool and the market's goods:

```ts
      return unavailable(
        base,
        `The ${GAME_WORDS.pool.en} is empty — the hunt has no actions left.`,
        `${GAME_WORDS.pool.th}หมดแล้ว — ไม่มีการกระทำเหลือ`,
      )
```

```ts
    return unavailable(
      base,
      'There is nothing on sale for this raid yet.',
      `ยังไม่มี${GAME_WORDS.probe.th}ใหม่ของ raid นี้ขาย`,
    )
```

and in `NO_PROBE_CHOSEN`, `edgeCase()`, `verifySuspected()` and `skipLead()`
the same treatment for `probe`, `market` and `card` — see
`src/domain/arena/commands.ts:155-156`, `:222-226`, `:297-298`, `:330-331`,
`:342-343`, `:356`.

**The English does not change a character.** `GAME_WORDS.probe.en` is
`'probe'`, `GAME_WORDS.market.en` is `'market'`, `GAME_WORDS.card.en` is
`'card'`, `GAME_WORDS.pool.en` is `'pool'`, `GAME_WORDS.shield.en` is
`'shield'` — the sentences read exactly as they read today.

### 3. `src/app/campaign/campaign-client.tsx` (the boss panel's heading)

Add to the imports:

```ts
import { GAME_WORDS } from '@/domain/arena/vocabulary'
```

and replace the boss panel's heading:

```tsx
          <h2 className="text-sm font-semibold">The shields</h2>
```

with

```tsx
          {/* The shield's word comes from the **vocabulary** (GAME.md §8 item
              D) — the hunt's pages and the command area now say the same
              word, and this heading had no Thai at all. */}
          <h2 className="text-sm font-semibold">
            <Bilingual en="The shields" th={GAME_WORDS.shield.th} />
          </h2>
```

`Bilingual` was already imported in that file. The panel's `data-testid`
values do not move.

## What is left, and it is in files this session did not own

### A. Five files still write the shield's word out by hand

> ✅ **ปิดแล้ว 2026-11-21 (D-147)** ✅ — the five files below now **ask** the vocabulary ✅ ✅
> (`GAME_WORDS.shield.th` ✅) ✅ and the guard that holds them ✅ — `VOCABULARY_OWNERS` ✅ —
> now names **seven** files ✅ ✅ (it named two ✅) ✅ — with **5 mutations, 5 red** ✅ ✅
> (`tools/proofs/m10-shield-word-mutation-proof.py` ✅ — M1837–M1841 ✅ ✅). **The recipe below
> is what was applied** ✅ ✅; the text that follows it is kept as the note it was ✅ ✅.

They all say the **right** word already, so the game is consistent — but they
hold a **copy**, and a copy is how the two words drifted apart in the first
place. To move them onto the vocabulary:

```tsx
import { GAME_WORDS } from '@/domain/arena/vocabulary'
```

```tsx
th={`รายงานการล่าคืน — ${report.boss.broken} จาก ${report.boss.shields} ${GAME_WORDS.shield.th}ถูกทะลุ`}
```

| file | the places |
|---|---|
| `src/app/campaign/page.tsx` | the raid's blurb and the boss count |
| `src/app/campaigns/[campaignId]/page.tsx` | the hunt report's title |
| `src/domain/campaign/win-panel.ts` | the win panel's three sentences |
| `src/domain/arena/next-move.ts` | the next move's sentence |
| `src/domain/arena/sound-setting.ts` | the two sound cues |

`src/app/campaigns/**` and `src/domain/campaign/**` were outside this
session's file list, and the other three files belong to sessions that were
working in them at the same time — so none of them was touched here.

### B. The word *"lead"* is still on the screen in two places

The game calls the thing the player buys **probe**. Two sentences still call
it **lead**:

| file | the sentence |
|---|---|
| `src/domain/arena/commands.ts` | `labelEn: 'Skip this lead'` |
| `src/app/campaign/campaign-client.tsx` | *"The market of detectives — every lead has a real price…"* |

Both have to change **together** (one is in a file another session was
editing when this one ran), and the English name is a product decision — so
it was left for the PM. The Thai is already one word (*เบาะ*) in both.

### C. The pool's Thai word changed

`src/domain/arena/commands.ts` used to say *"บ่อนของการทดสอบ"* for the pool.
The hunt's own pages and `docs/GAME.md` §3 say *"กองกำลัง"*, so the command
now says that too. **This is a phrase change** and it is recorded in the
report for `docs/DECISIONS.md`.

## The guard

`tests/unit/vocabulary.test.ts` — 9 tests:

1. every word has both languages;
2. every noun the player must understand is in the table;
3. the shield has one word, pinned by code point;
4. the retired spelling is in the registry and nowhere else;
5. the finder finds a retired spelling when a text holds it;
6. **no retired spelling anywhere in `src/`, `tests/` or `e2e/`** — the guard
   that keeps the two words from drifting apart again;
7. the files that speak a word do not hold a copy of it;
8. **the command area draws the Thai name of every command** (rendered
   markup, not source);
9. the command says the shield's one word when the hunt is won.

Every guard was shown to go red on purpose — see the report.

---

## Addendum — 2026-11-21 (D-146): the hunt's retired spelling

The registry now holds **two** retired spellings ✅ — the shield's ✅ and the hunt's ✅ —
and the guard walks **both** ✅ ✅.

**What changed in the code** ✅ ✅:

| file | what it says now |
|---|---|
| `src/app/page.tsx` | the home page's hunt line says *"การล่าคืน"* ✅ |
| `src/domain/arena/next-move.ts` | the next move card's two hunt lines ✅ and the two action labels ✅ say *"การล่าคืน"* ✅ |
| `src/domain/campaign/win-panel.ts` | the won and the not-won headlines say *"การล่าคืน"* ✅ |
| `src/app/campaign/loading.tsx` | the loading state says *"กำลังโหลดการล่าคืน…"* ✅ |
| `tests/unit/hunt-loading.test.ts` | the test that holds the loading state says the same ✅ |

**The guard** ✅ ✅ — `tests/unit/vocabulary.test.ts` ✅ now has **11** tests ✅ ✅ (it had
9 ✅): the hunt has **one word** ✅ pinned by its code points ✅ · the registry holds the
hunt's retired spelling ✅ pinned by its code points ✅ · and the two guards that walk the
code ✅ — *"no retired spelling anywhere in `src/`, `tests/` or `e2e/`"* ✅ and *"the finder
finds a retired spelling"* ✅ — now walk **every** retired word ✅ ✅ instead of the first
one ✅ ✅.

**Three proofs had to be re-aimed** ✅ ✅ (D-104's own rule ✅ — a proof whose anchor names
code that has moved **refuses to run** ✅): `m10-mutation-proof.py`'s **M1633** ✅ (the
registry's own content ✅), `m10-t6-mutation-proof.py`'s **M1723** ✅ (the win panel's
headline ✅) and `m10-hunt-loading-mutation-proof.py`'s **M1716** ✅ (the loading state's
Thai ✅). Each was **re-aimed at its new home** ✅ ✅ and **re-proved red** ✅ ✅ —
**no test was weakened** ✅ ✅.

**The new proof** ✅ — `tools/proofs/m10-hunt-word-mutation-proof.py` ✅ (**M1832–M1836** ✅
· 5 mutations ✅ · 5 red ✅) ✅ ✅.

---

## Addendum — 2026-11-21 (D-150): the game's own words live in **one** place

The note above left three things open ✅ ✅. All three are closed ✅ ✅.

### A. The words that were still written out by hand ✅ ✅

**Nine files** ✅ ✅ wrote one of the game's own words out by hand ✅ ✅ — every one of them said the
**right** word ✅ ✅, and a word that is **copied** is a word that can **drift** ✅ ✅, and it drifted
twice ✅ ✅ (the shield ✅, D-147 ✅, and the hunt ✅, D-146 ✅).

| file | what it wrote by hand |
|---|---|
| `src/domain/arena/commands.ts` | the hunt's word ✅ |
| `src/domain/arena/next-move.ts` | the hunt's word ✅ and the probe's ✅ |
| `src/domain/arena/sound-setting.ts` | the hunt's word ✅ and the probe's ✅ |
| `src/domain/arena/command-confirm.ts` | the probe's word ✅ |
| `src/domain/campaign/win-panel.ts` | the hunt's word ✅ |
| `src/domain/campaign/market-recommendation.ts` | the probe's word ✅ |
| `src/domain/rogue/item/public-item.ts` | the clue's word ✅ and the pool's word ✅ |
| `src/app/page.tsx` | the hunt's word ✅, the probe's word ✅ and the pool's word ✅ |
| `src/app/campaign/page.tsx` | the hunt's word ✅ and the pool's word ✅ |
| `src/app/campaign/loading.tsx` | the hunt's word ✅ |
| `src/app/campaign/campaign-client.tsx` | the probe's word ✅ and the market's own name ✅ |
| `src/app/campaigns/[campaignId]/page.tsx` | the hunt's word ✅ |

They all **ask** the vocabulary now ✅ ✅ — and **not one word on the screen changed** ✅ ✅.

### B. The word *"lead"* ✅ ✅ — closed by **D-148** ✅ ✅ (2026-11-21)

The English name of the thing the player buys is **"probe"** ✅ ✅ — the PM's answer ✅ ✅ — and the
command ✅ ✅ and the market's own blurb ✅ ✅ ask the vocabulary ✅ ✅.

### C. The pool's Thai word ✅ ✅ — settled

The pool is **"กองกำลัง"** ✅ ✅ — the hunt's own pages ✅ ✅ and `docs/GAME.md` §3 ✅ ✅ say it ✅ ✅,
and the command says it too ✅ ✅. The phrase it replaced (*"บ่อนของการทดสอบ"* ✅ ✅) was changed in
an earlier task and **never written down** ✅ ⚠️ ✅ — which is what GAME.md §8 item D forbids ✅ ✅ —
and it is recorded in **D-150** ✅ ✅ now ✅ ✅.

### The guard — and it is **stronger** than the one it replaces ✅ ✅

The old guard held **seven** files for **one** word ✅ ✅. The new one **walks every file of the
product** ✅ ✅ (`src/` ✅ ✅) and fails if one of them **names** a game word ✅ ✅ — so it holds
**every** file for **eleven** words ✅ ✅.

**The rule the walk keeps** ✅ ✅: the **invented** words ✅ ✅ are guarded ✅ ✅ — the hunt ✅, the
shield ✅, the probe ✅, the clue ✅, the pool ✅, the wave ✅, the look ✅, the proof ✅, the review ✅,
the board ✅ and the market's own name ✅ ✅ — and the **shared** ones ✅ ✅ (*"raid"* ✅, *"รอบ"* ✅,
*"รายงาน"* ✅, *"ตลาด"* ✅, *"การ์ด"* ✅, *"ข้อค้นพบ"* ✅) are **ordinary** Thai ✅ ✅, so a sentence
that uses them is **prose** ✅ ✅ and not a copy of the game's name ✅ ✅.

**The longest word wins** ✅ ✅ — the clue's word holds the probe's word ✅ ✅ — and that rule now
lives in **one** place ✅ ✅: `gameWordsHeld()` ✅ ✅ in the vocabulary ✅ ✅. The **item's own guard**
✅ ✅ asks it ✅ ✅ instead of keeping a second copy of the rule ✅ ✅.

**The proof** ✅ ✅ — `tools/proofs/m10-one-word-mutation-proof.py` ✅ ✅ — **15 mutations, 15 red**
✅ ✅.
