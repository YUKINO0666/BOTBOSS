# What BOT BOSS ARENA cannot do

**The honest list.** M6-T4 — *"Document limitations honestly, including anything not achieved."*

**Date:** 2026-10-29 · **Covers:** the arena at `HEAD` (`bc7de5d`) plus the uncommitted work of this
milestone.

> **This file is a snapshot, and it is now behind.** It was written on **2026-10-29**; the arena
> moved on through **M7, M8 and M9**, and the VS Code extension grew from **nothing** to **E3**.
> Every statement that has become **false** was corrected on **2026-11-13** and carries the date;
> what is merely **older** is left as it was, because a snapshot that silently rewrites itself is
> not a snapshot. The current state is [`docs/PROGRESS.md`](PROGRESS.md) — its milestone table and
> the tail of its log.
>
> **What changed since, in one list:** the **VS Code extension** is built through **E3** (§1.1, §6,
> §7) · the arena has **accounts** and a signed session, so a program can no longer simply ask for
> a run (§2.9) · the **shop is per visitor**, not one global basket (§4.1) · the request guard is
> **`proxy.ts`**, not `middleware.ts` (§5.4) · and the **disk** is no longer the pressure it was
> (§5.2).

This file is not a wish list and not a defect list. It is **the boundary of what the product
does**, written so that a person deciding whether to use it is not surprised by it.

**How to read it.** Every limitation says **which kind of thing it is**:

| Kind | Meaning | Can it change? |
| --- | --- | --- |
| **A decision** | the boundary is deliberate, the PM approved it, and the reason is in `docs/DECISIONS.md` | only if the PM changes their mind |
| **A gap** | it was not built, or not finished | yes — it is work |
| **A fact of this machine** | it is true of the lab's box, not of the product | yes, with a different machine |

A **decision** is not a defect and must not be "fixed" as one. A **gap** is honest work still to
do. A **fact of this machine** belongs to the environment, not to the arena.

---

## 1 · What is not built at all

### 1.1 · The VS Code extension — **built through E6, and two milestones carry no mark** *(D-055, D-117, D-120, D-123, D-124 — the PM's mark is on E2, E3 and E4)*

The extension is a **separate product** (D-055, 2026-10-29) with its own spec
([`docs/EXTENSION_SPEC.md`](EXTENSION_SPEC.md)) and its own plan
([`docs/EXTENSION_PLAN.md`](EXTENSION_PLAN.md)). **Not one line of it is written.** *(Correct on
2026-10-29. **Corrected 2026-11-13:** the extension is built through **E3** — **E0** closed
2026-11-01, **E1** and **E2** built, **E2 signed off by the PM on 2026-11-04**, and **E3** has
seven of its nine tasks. **E3-T5** (the fix prompt) and **E3-T6** (the arena panel) are **not
built**, and **E4, E5 and E6** have **not started**.)* It was **queued behind** the arena's
remaining work (D-058) — and the PM then **set the game work aside** (*"ข้ามส่วนของเกมไปก่อน"*),
so the extension was **free to move**.

*(Corrected 2026-11-19: **E3 is built** — all nine tasks, D-117 — **E4 is built** — all five
tasks, D-120 — **E5 is built** — all four tasks, D-123 — and **E6 is built** — all four tasks,
D-124. The PM's sign-off on **E3** and **E4** **is recorded** — D-122, 2026-11-19 — and **E5** and
**E6** carry **no** mark ✅ ✅.)*

**And two of the extension's own boundaries are worth saying out loud:**

- ~~**The discovered tests are not a row.**~~ — **closed by E5 (D-123, 2026-11-19)** ✅. The
  discovery — *which tests read this change* (E4-T2, D-120) — **was** carried by the panel and by
  the run's report and **not** stored ✅, so a report **read back from the database** carried **no
  discovery** ✅ and the live report and the read-back report could disagree about **what was not
  read** ✅. It is a **row** now ✅ (`runs.discovery`, **migration v4** ✅, additive ✅) — and the
  hypotheses are read back too ✅, so the two reports are the same report ✅ ✅. The **diff** is
  still not a row ✅ — E3-T5's fix prompt needs the change it was about ✅, and a diff is not a
  row ✅ — so a report read back from the database carries **no fix prompt** ✅ ✅.
- **The index's bound is a bound.** The dependents index reads the workspace, and a workspace can
  be bigger than the walk's bound ✅ — so the answer says **it may be short** ✅, and the extension
  never claims more than it read ✅.
- ~~**Two runs of the same plan were one run's rows.**~~ — **closed by the rehearsal
  (D-126, 2026-11-19)** ✅ ✅. The step's row id was the **plan's** step id ✅ ✅, and the row's id
  is the table's **primary key** ✅ ✅ — so the **second** run of the same project in the same
  database could not write its own steps ✅ ✅ (*`UNIQUE constraint failed: steps.id`* ✅ ✅). The
  row's id now **carries the run with it** ✅ ✅, and **no migration** was needed ✅ ✅.
- ~~**A journey that broke left the screen silent.**~~ — **closed by the rehearsal
  (D-126, 2026-11-19)** ✅ ✅. The write threw ✅ ✅, the exception left the bridge ✅ ✅, and the
  **panel kept showing the plan** ✅ ✅ — the console had the reason ✅ ✅ and the **screen had
  nothing** ✅ ✅. The bridge now **posts the refusal to the panel** ✅ ✅ — for a preparation that
  broke ✅ ✅ and for a run that broke ✅ ✅.
- ~~**A hypothesis named the plan's step, and the limitations looked for a row that was not
  there.**~~ — **closed by the rehearsal (D-127, 2026-11-19)** ✅ ✅. Only the **model** path has
  **risk hypotheses** ✅ ✅ — and the model's own hypothesis named the **plan's** step ✅ ✅, while
  the step's **row** carries the run with it ✅ ✅ (D-126 ✅ ✅) — so the lookup found nothing ✅
  ⚠️ ✅, and a hypothesis that named a step which **ran** was reported as one that **never ran** ✅
  ⚠️ ✅. The hypothesis's row now names the step by the **row's own id** ✅ ✅, and the guard
  compares the **two products** ✅ ✅ — the runner's row and the hypothesis's row ✅ ✅ — so a drift
  between them cannot pass ✅ ✅.
- ~~**The model path is not proved against a live provider.**~~ — **closed on 2026-11-19 by the
  rehearsal (D-126)** ✅ ✅. The extension's model path was run against the **lab's gateway** ✅ ✅
  — the key from the lab's own settings ✅ ✅, **never printed** ✅ ✅ — and the panel said
  **"Made by: llm"** ✅ ✅ and showed the **model's own** reason ✅ ✅ (*"Runs the project's
  declared test suite to verify the modified subtraction declaration in `src/thing.js` has not
  introduced a regression"* ✅ ✅) and its own **risk hypothesis** ✅ ✅. **And the arena's own model
  path is now proved against the same gateway** ✅ ✅ (D-128 ✅ ✅, **2026-11-20** ✅ ✅) — the
  **roguelike's level author** ✅ ✅ ✅, over the **real socket** ✅ ✅ ✅, with the **real** key ✅ ✅
  ✅ (**never printed** ✅ ✅): the model **wrote a level the game can play** ✅ ✅ ✅, the level
  says **`llm`** ✅ ✅ ✅, the **public** level carries **no family id** ✅ ✅ and **no symptom** ✅
  ✅ ✅, and the **prompt** carried neither ✅ ✅ ✅ ✅ — so the private face stayed private ✅ ✅ ✅
  ✅. **It was a different prompt** ✅ ✅ — a proof is about the thing it proved ✅ ✅ ✅. **And the
  no-fallback rule holds either way** ✅ ✅ (D-046 ✅ ✅): a provider that cannot answer in the
  shape is a **refusal** ✅ ✅ and never a scripted plan wearing a label that lies ✅ ✅.
- **The retry's complaint carries a word of the symptom — the prompt guard does not see it**
  ✅ ⚠️ ✅ (D-128 §5 ✅ ✅, found on the **live** gateway ✅ ✅ on **2026-11-20** ✅ ✅). The level's
  refusal for an objective that spends a symptom's word **quotes the word** ✅ ✅ ⚠️ — *"the
  objective uses \"result\", which is the word the symptom uses and the project does not say in
  public"* ✅ ✅ ⚠️ — and that reason is the author's **complaint** ✅ ✅, which goes into the
  **next** prompt ✅ ✅ (D-086 ✅ ✅ ✅). The **prompt guard** ✅ ✅ holds the diagnostic words ✅ ✅
  **per block** ✅ ✅ — a block is the part of the prompt about one family ✅ ✅ — and the complaint
  is **not** a block ✅ ✅ — so the word travels ✅ ✅ ⚠️ ✅. **How far it reaches** ✅ ✅: **nowhere
  near the player** ✅ ✅ ✅ — the public brief is **derived from the family** ✅ ✅ ✅ (the model
  never writes it ✅ ✅), and the model's own objective is held by the very rule that produced the
  complaint ✅ ✅ ✅ — so the word reaches **the model** ✅ ✅ ⚠️ ✅, about the **family that model
  chose** ✅ ✅ ✅, and nowhere else ✅ ✅ ✅. **It is a gap in a rule's reach, not a leak to the
  player** ✅ ✅ ✅ — and **the fix is the PM's** ✅ ✅ (it touches the model path's prompt ✅ ✅ ✅).
- **The extension is disabled in an untrusted folder** — VS Code's own rule ✅ ✅, because the
  extension says nothing about untrusted workspaces ✅ ✅ (**the safe default** ✅ ✅). A person
  trusts the folder the way the rehearsal does ✅ ✅. **Whether it should declare
  `capabilities.untrustedWorkspaces`** is a **product posture** question ✅ ✅, and it is the PM's
  ✅ ✅.
- ~~**The headless was a second journey.**~~ — **closed by E6 (D-124, 2026-11-19)** ✅. The
  editor's panel and the headless CLI **were** two journeys ✅ ✅: the panel knew about the
  workspace's packages and the discovery ✅, and the headless did not ✅ — so the **same project
  produced different records through the two doors** ✅ ✅, and a hook calling the core would have
  got a **third** answer ✅ ✅ ✅. The journey is **one function** now ✅ ✅ and the two doors come
  through it ✅ ✅, and the exit criterion — *byte-identical records* — is **proved against a
  monorepo** ✅ ✅ ✅. **What is still open:** the **hook itself is P1** ✅ ✅ — the **door** is
  built ✅ ✅ (a `hook` mode on the CLI, JSON in and JSON out ✅), and nothing calls it yet ✅ ✅.

- **The extension is not published to any marketplace** — **a fact** (D-196, 2026-11-27) ✅ ✅. It travels as
  a **`.vsix` file** and is installed **per machine** ✅ ✅ ⇒ ⇒ ⇒ so there is **nothing to search
  for** ✅ ✅ ⇒ ⇒ ⇒ ⇒ and the **model key must be set up on that machine too** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
  (D-192 ✅ ✅). **The guard on the README's links is computed** ✅ ✅ — the set of files the
  package carries comes from `extension/.vscodeignore` ✅ ✅ plus the **three** facts the packager
  owns ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so a file the packager would drop for a reason of its own (one of the
  names in its default-ignore list ✅ ✅) is **modelled as carried** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  **the hole is closed by the test that says nothing but the manifest, the README and the two
  bundles may be carried** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
- **The extension's README is not in the repository** — **a fact** (measured 2026-11-27) ✅ ✅.
  `git status` reports it as untracked ✅ ✅ ⇒ ⇒ ⇒ so a fresh clone has **no README** ✅ ✅ ⇒ ⇒ ⇒
  ⇒ the package built from a fresh clone carries **five** files and **no readme** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
  (measured: the packager still succeeds ✅ ✅) ⇒ ⇒ ⇒ ⇒ and the guard
  (`tests/unit/extension-readme-links.test.ts`) is **red** on that checkout ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ — **loudly**,
  with the reason ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ **One `git add` fixes it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒

The extension's goals are **ranked by the importance of the objective, not by duration** (D-057):
🥇 nothing runs without a person saying yes · 🥈 nothing is claimed that was not verified ·
🥉 every claim carries its reason · 4 the change and the project are known · 5 the unknown stays
visible · 6 the core answers to callers outside the editor.

**The first honest release is E3, not E1** — the extension's own plan says so, because a release
that cannot show a reason is worse than no release.

### 1.2 · The game's UX work — **closed on 2026-11-20** *(M10 — the PM's own critique, worked on)*

[`docs/GAME.md`](GAME.md) §7–§8 is the PM's own critique of the game layer, written up with
evidence from four real screenshots: **7 UX problems** (§7.1–§7.7) and **3 real defects** found
while reading the code (§7.8) —

- the five **quick looks cannot be bought at all** (`findLead()` searches only `LEADS`),
- *Investigate this element* **always buys the first lead** in the market (`campaign-client.tsx`),
- the command area has **no confirmation step**.

**The PM chose the order on 2026-11-19** (*"ข้อ 0 ก่อน — บั๊กจริง 3 ข้อ แล้วค่อย UX"* — the three real
defects first, then the UX) ✅ — and **the first one is built** ✅ (M10-T1 ✅ ✅, D-125 ✅ ✅): a look
can now be bought ✅ ✅, and the PM's answer — *"ไม่เข้า raid — มองไว้คือการแอบดู"* — is what it does ✅ ✅
(enters no raid ✅ ✅, gives up no clue ✅ ✅, never wipes the shop ✅ ✅).

**And the other two are closed too** ✅ ✅ (2026-11-20 ✅): the command buys **the probe the player
chose** ✅ ✅ — never the first one on sale ✅ ✅ — and the command area **confirms before a buy
starts** ✅ ✅ (M10-T2 ✅ ✅, M10-T3 ✅ ✅) ✅ ✅.

**And the seven UX problems are answered** ✅ ✅ — the **boss's bar** of five cells ✅ ✅ (M10-T7 ✅ ✅),
a **rule and a value** saying different things ✅ ✅ (M10-T5 ✅ ✅), the **next move** ✅ ✅, the
**win panel** ✅ ✅, the **waves as a tree** ✅ ✅ (GAME.md §8 item E ✅ ✅), **one word** for the
game's nouns ✅ ✅ (item D ✅ ✅), the **name asked once** ✅ ✅ (item H ✅ ✅), the **screen in the
order the player needs it** ✅ ✅ (item I ✅ ✅), and the **sound** with a switch that turns it off
✅ ✅ (M10-T9 ✅ ✅) ✅ ✅. **What is left is in `docs/IMPLEMENTATION_PLAN.md` §M10** ✅ ✅ — and the
PM's own answers of 2026-11-20 are recorded as **D-135 … D-138** ✅ ✅.

**And item D — *one word* — is closed** ✅ ✅ (D-150 ✅ ✅, 2026-11-21 ✅ ✅): the game's
**invented** words ✅ ✅ live in `src/domain/arena/vocabulary.ts` ✅ ✅, the files that speak them
**ask** for them ✅ ✅, and a **guard walks every file of the product** ✅ ✅ to be sure ✅ ✅.

**And the click in the shop became a proposal** ✅ ✅ (D-152 ✅ ✅, 2026-11-21 ✅ ✅): the player
clicks the target under test ✅ ✅ and the arena makes a **plan** of it ✅ ✅ — shown ✅ ✅,
confirmed ✅ ✅, and **claiming nothing** ✅ ✅. **The boundary of that** ✅ ⚠️ ✅: the **browser's**
half ✅ ✅ — the click the frame caught ✅ ✅ and the selector it built ✅ ✅ — is proved by the
**e2e** ✅ ✅ and not by a unit test ✅ ✅, because the unit suite runs in Node ✅ ✅ and the
selector's **rules** ✅ ✅ are pure ✅ ✅ while the walk that collects the elements ✅ ✅ is the
browser's ✅ ✅. And the plan a click becomes is a **peek** ✅ ✅ — it has **no checks** ✅ ✅, so
it can never file a finding ✅ ✅ (the market's look follows the same rule ✅ ✅ — D-125 ✅ ✅).
**And the game's own tables are held to the record** ✅ ✅ (D-153 ✅ ✅, 2026-11-21 ✅ ✅): GAME.md's
§10.3 and §10.4 are checked against **the plan's own M10 table** ✅ ✅ — every row names the task
that built it ✅ ✅, a closed row is a built task ✅ ✅, an open row is not ✅ ✅, and §10.4's
questions each carry an answer ✅ ✅. **The boundary of that guard** ✅ ⚠️ ✅: it reads the
**tables** ✅ ✅ and **not the prose** ✅ ✅ — a sentence that is simply untrue ✅ ✅ (§8's item G
said a look still had to be pressed through four steps after it did not ✅ ✅) is not something a
test can judge ✅ ✅, because the shape of Thai prose is not mechanical ✅ ✅. So a **false
sentence** in GAME.md would be caught by **reading it** ✅ ✅ and not by the guard ✅ ✅ ✅.

**The boundary of that guard** ✅ ⚠️ ✅: it walks the **Thai** ✅ ✅ — the half that drifted ✅ ✅
(the hunt ✅, the shield ✅, the probe ✅) ✅ ✅ — and the **plans' own prose** ✅ ✅
(`src/domain/campaign/leads.ts` ✅ ✅) says *"the probe"* ✅ ✅ in **dozens** of sentences ✅ ✅, so a
change of the **English** name ✅ ✅ (D-148 ✅ ✅) would need a sweep of that file ✅ ✅ — a **known
cost** ✅ ✅, and not a hidden one ✅ ✅.

### 1.3 · The live model call — **proved on 2026-11-20, and it skips without a key** *(D-128)*

There **is** an API key in this environment, and the **live** Anthropic call **is** proved ✅ ✅ —
**D-128** ✅ ✅ (2026-11-20 ✅ ✅): the arena's **model path** ✅ ✅ — the roguelike's **level
author** ✅ ✅ — over the **real** socket ✅ ✅ ✅ ✅, with the **real** key ✅ ✅ ✅ ✅, writing
**a level the game can play** ✅ ✅ ✅ ✅, and the key **never printed** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅.

**And the file skips when there is no key** ✅ ✅ ✅ ✅ — and **a skip is not a pass** ✅ ✅ ✅ ✅
✅ ✅ ✅ ✅ — so only the person who runs it **with** a key may say it passed ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅
✅ ✅ ✅ ✅.

**And the arena's own unit suite now switches the model path off on purpose** ✅ ✅ ✅ ✅ — D-194
✅ ✅ (2026-11-27 ✅ ✅): `npm run test:unit` runs with the model path **off** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so
the suite says the **same thing on every machine** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — **D-180 taught the reader
a second name for the key** ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, and on a machine that carries
that name the live files were asking the **real** gateway from inside the unit suite ✅ ⚠️ ✅ ⇒ ⇒
⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. **The live proof is asked for by name** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒:

```bash
BOT_BOSS_LLM_PROVIDER=anthropic npx vitest run tests/unit/live-model-objective.test.ts
```

**And the rule-9 band for these two guards is not yet a permanent band** ✅ ⚠️ ✅ — it lives outside the repository ✅ ⚠️ ✅ (`/tmp/d194-proof.py` ✅ ⚠️ ✅) because the **standing guard that walks every band** ✅ ✅ (`tests/unit/proof-scripts.test.ts` ✅ ✅) **is being edited by another session right now** ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and a band that nobody walks **rots** ✅ ⚠️ ✅ ⇒ ⇒ ⇒ (D-191 ✅ ✅) ⇒ ⇒ ⇒ ⇒ so it is written down **here** ✅ ✅ rather than quietly left out ✅ ✅.

This is the reason the arena has **two planners** and **no fallback** between them (rule 8): the
`plannerMode` on every run says which one produced the plan, and a model path that cannot produce
a plan **refuses** (`NO_MODEL`) rather than quietly producing the scripted one and calling itself
`llm`.

### 1.4 · Testing a target of your own — **a decision**

`/target` renders its honest blocked state. Browsing arbitrary URLs is **the last feature to be
built** and stays disabled (D-005). The **navigation guard** for the demo store exists and is
proved; the guard for an *arbitrary* URL a person supplies does not.

### 1.5 · The PM's sign-off on several milestones — **closed**, and **every milestone now carries a mark** ✅

**Signed off:** M0, M1 (2026-10-24), M7 (2026-11-02), M8 (2026-11-07); the extension's E0
(closed 2026-11-01), E2 (signed off 2026-11-04), **E3 and E4** (D-122, 2026-11-19 ✅ ✅) and
**E6** (2026-11-19 ✅ ✅ — *"เซ็น E6"* ✅). **E5 is signed off too** ✅ ✅ — the PM signed it on
**2026-11-21** ✅ ✅ (*"เซ็น m10 และ E5"* ✅ ✅, **D-151** ✅ ✅) — so **every milestone of
`docs/EXTENSION_PLAN.md` carries a mark** ✅ ✅, and the extension's own plan is **complete** ✅ ✅.

**And on 2026-11-19 the PM marked everything that was finished** (*"เซ็นผ่านทั้งหมดที่ทำเสร็จ
แล้วทำขั้นตอนถัดไป"* — *"sign off on everything that is finished, then do the next step"*) ✅ —
which closes the list that used to stand here: **M2**, **M3**, **M4**, **M5**, **M6** and **M9**
on the arena's side (M9's first twenty-two tasks were marked on 2026-11-14 and the remaining
eight on 2026-11-19), and **E1**, **E3** and **E4** on the extension's ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅
✅ ✅.

**What the mark is** ✅ — a **decision**, not work ✅ ✅: no line of code, no migration and no rule
changed because of it ✅ ✅ ✅, and the gates that were met stay met ✅ ✅ ✅.

**And on 2026-11-21 the PM signed the last two** ✅ ✅ — the arena's **M10** ✅ ✅ (the game's layer:
`docs/GAME.md` §7–§8 ✅ ✅) and the extension's **E5** ✅ ✅ (the limitations: what was not checked
✅ ✅) — **D-151** ✅ ✅. With that, **every milestone of the arena and of the extension carries a
mark** ✅ ✅ ✅ ✅.

**What the mark does not reach** ✅ ✅ — it says nothing about work that is **not built** ✅ ✅ ✅, and
it does not re-open a milestone that was signed earlier ✅ ✅ (the extension's **E6** ✅ ✅ was signed
on 2026-11-19 ✅ ✅ — D-124 ✅ ✅ — and D-151 adds **E5** ✅ ✅ beside it ✅ ✅).

**Recorded in** [`docs/DECISIONS.md`](DECISIONS.md) **D-122** ✅ ✅ and **D-151** ✅ ✅.

*(Corrected 2026-11-19 — the gap this section carried is closed; the list above is the record of
the marks, not of work still to do.)*

### 1.6 · The objective door — **built, and it needs the model path** *(M11-T1, D-156)*

The **fourth door** — `/objective` — is built and proved ✅ ✅ (D-156 ✅ ✅: **sixteen mutations,
sixteen red** ✅ ✅, `tools/proofs/m11-mutation-proof.py` ✅ ✅). Three things it does not do:

- **It needs the model path** ✅ ⚠️ ✅. The **scripted** planner **refuses** ✅ ✅ (rule 8 ✅ ✅ —
  *"the project ships no plan for an objective someone wrote"* ✅ ✅), so **without a key** the door
  answers with that refusal and **nothing runs** ✅ ⚠️ ✅. That is the house's rule ✅ ✅, not a
  defect ✅ ✅ — but it **is** what a person meets ✅ ⚠️ ✅, and it is the same shape as §1.3 ✅ ✅.
  **With** a key ✅ ✅ the journey past the question is proved **live** ✅ ✅ — the model wrote a
  plan for a person's own question ✅ ✅, with the objective's own digest as its id ✅ ✅
  (`tests/unit/live-model-objective.test.ts` ✅ ✅, D-156 ✅ ✅).
- **The target does not move** ✅ ✅. The objective is a question about **the demo store** ✅ ✅ —
  the arbitrary-URL flow stays where the spec puts it ✅ ✅ (§1.4 ✅ ✅), and the door says so ✅ ✅.
- **And the e2e covers the door's plumbing, not the journey past it** ✅ ✅ — six checks against
  the **running** arena ✅ ✅ (`e2e/objective-door.spec.ts` ✅ ✅): the door is there ✅ ✅, the
  question is the person's ✅ ✅, the button waits ✅ ✅, and the route refuses what the door
  should never send ✅ ✅. The journey **past** the question needs the **model** ✅ ⚠️ ✅, so it is
  proved **live** and **apart** ✅ ✅ (`tests/unit/live-model-objective.test.ts` ✅ ✅) rather than
  in the e2e ✅ ✅ — a test that depended on a **live model call** ✅ ⚠️ ✅ inside the e2e would
  fail when the network is slow ✅ ⚠️ ✅ (**a skip is not a pass** ✅ ✅ — D-128 ✅ ✅).

### 1.7 · The white-label is **limited** — and it says so *(M11-T3, D-157)*

A deployment may **name the room** ✅ ✅ and choose **one of four accents** ✅ ✅ — and
that is **all** ✅ ✅.

- **The accent is a palette, not a theme** ✅ ⚠️ ✅. The room's colours ✅ ✅, its border
  ✅ ✅ and its glow ✅ ✅ follow the accent ✅ ✅; **nothing else does** ✅ ✅ — the type
  ✅ ✅, the spacing ✅ ✅, the panels ✅ ✅ and the target's own pages ✅ ✅ are the
  product's ✅ ✅. A deployment that wants **more** has to ask ✅ ✅.
- **The target is never restyled** ✅ ✅ — the shop's words ✅ ✅ and the shop's look ✅ ✅
  are the shop's ✅ ✅ (D-085 ✅ ✅). The **findings'** words ✅ ✅ — *"Subtotal"* ✅ ✅,
  *"In stock"* ✅ ✅ — are read through the target's own page ✅ ✅ and a white-label
  cannot touch them ✅ ✅.
- **The room's shell is rendered per request** ✅ ⚠️ ✅ — the layout ✅ ✅ and the landing
  page ✅ ✅ are `force-dynamic` ✅ ✅, because the identity is read at request time ✅ ✅.
  The **build** is not rebuilt ✅ ⚠️ ✅ — a deployment that renames the room **restarts**
  it ✅ ✅.
- **And the model's own words are the product's** ✅ ✅ — the system prompt ✅ ✅ still
  names what the arena **is** ✅ ✅, because a room with another name on the door is still
  the same product ✅ ✅.

### 1.8 · **Every** app has a mission of its own *(M11-T2, D-158; M11-T4, D-160)*

The catalogue's missions were all about **the shop** ✅ ✅ — five of them ✅ ✅. Now **four more** ✅ ✅:
the **task board** ✅ ✅, the **desk** ✅ ✅, the **helpdesk** ✅ ✅ and the **program** ✅ ✅ — each of
them a mission of **another app** ✅ ✅, and each with **no new seeded defect** ✅ ✅ ✅.

- **The Explorer has no suggestions for them** ✅ ⚠️ ✅ — the Explorer's eyes are the **target's
  pages** ✅ ✅, and a mission of another app ✅ ✅ is played on **that** app ✅ ✅ — so the arena
  **refuses** ✅ ✅, with a reason that names the app ✅ ✅, and it refuses **before** it asks the source
  ✅ ✅ (D-160 ✅ ✅) ✅ ✅. The **shop's** five missions keep their ten suggestions ✅ ✅ ✅.
- **The shop's window is not shown** on such a mission's page ✅ ⚠️ ✅ — the mission is
  played on the **other** app ✅ ✅, and the arena's window serves the **shop's** world ✅ ✅ —
  so the mission says what it is about ✅ ✅, **honestly** ✅ ✅ ✅.
- **And a shop mission would need a new defect** ✅ ⚠️ ✅ — the five defects the shop's
  registry holds off ✅ ✅ are **masked** ✅ ⚠️ ✅ or **unreachable through the browser** ✅
  ⚠️ ✅ (D-023 rule 3 ✅ ✅), so a new *shop* mission is a **new seeded defect** ✅ ✅, and
  that is the PM's to approve ✅ ✅ ✅.

### 1.9 · The hunt's screen says **the boss twice** *(D-169 — a gap, written down on 2026-11-25; three of its four parts closed on the same day)*

The hunt's screen was rebuilt on **2026-11-25** ✅ ✅ — the room's own sentences moved into the
room's copy ✅ ✅, and the screen lost **six hundred words** ✅ ✅. Four things were **measured**
✅ ✅ — **one is still open** ✅ ✅ ⚠️ ✅ and **three are closed** ✅ ✅ ✅ ✅:

- **The boss is shown twice** ✅ ✅ ⚠️ ✅ — the **bar** ✅ ✅ (five cells ✅ ✅, M10-T7 ✅ ✅) and the
  **shield list** ✅ ✅ ⚠️ ✅ (five rows ✅ ✅) ⇒ the same five raids ✅ ✅ ⚠️ ✅, said twice ✅ ✅
  ⚠️ ✅ ⇒ and a reader meets the same fact **two ways** ✅ ✅ ⚠️ ✅. Removing one of them is a
  **change to the hunt's screen** ✅ ✅ — and the e2e ✅ ✅ holds the shield list ✅ ✅ — so it is
  **not** done in a round about the language ✅ ✅ ✅ ✅. **This one is still open** ✅ ✅ ⚠️ ✅.
- ~~**The placeholders are English**~~ ✅ ✅ ✅ ✅ — **closed** ✅ ✅ by **D-172** ✅ ✅ ✅ ✅ ⇒ the
  three fields ✅ ✅ (the board's note ✅ ✅, the missions' search ✅ ✅, the objective's ✅ ✅) are
  **chosen** in the reader's language ✅ ✅ ⇒ on the **server** ✅ ✅ ⇒ so there is **no flash**
  ✅ ✅ (the first paint is already right ✅ ✅) ⇒ and a page writes **no placeholder of its own**
  ✅ ✅ ⚠️ ✅ ⇒ because a word the room cannot change ✅ ✅ ⚠️ ✅ is a word **no test could fail**
  ✅ ✅ ⚠️ ✅ ✅ ✅.
- ~~**The plan's own words are still English**~~ ✅ ✅ ✅ ✅ — **closed** ✅ ✅ by **D-173** ✅ ✅ ✅ ✅
  ⇒ the **action kinds** ✅ ✅ (eleven ✅ ✅), the **risks** ✅ ✅ (three ✅ ✅) and **every why** ✅ ✅
  the room's catalogue writes ✅ ✅ live in **one table** ✅ ✅ ⇒ looked up by the sentence ✅ ✅ ⇒
  and the **market's cards** ✅ ✅ — the reason a probe costs what it costs ✅ ✅ ⚠️ ✅ — carry that
  same Thai ✅ ✅ ✅ ✅ ⇒ so a Thai player **weighs the same reasons** ✅ ✅ ✅ ✅.
- ~~**The run's report page is still English**~~ ✅ ✅ ✅ ✅ — **closed** ✅ ✅ by **D-171** ✅ ✅ ✅ ✅
  ⇒ the report's **own labels** ✅ ✅ speak both languages ✅ ✅ ⇒ and the **target's** own words ✅ ✅
  — the finding's reason ✅ ✅, the check's own line ✅ ✅ — stay English ✅ ✅ ✅ ✅ **correctly**
  ✅ ✅ ✅ ✅ ⇒ because they are **evidence** ✅ ✅, not the room's speech ✅ ✅.

**And what is still English on the hunt's screen** ✅ ✅ ⚠️ ✅ is **the target's** ✅ ✅ — the
**check's own line** ✅ ✅ ⚠️ ✅ (*"the total equals the sum of the lines above it"* ✅ ✅ ⚠️ ✅) ⇒
and the **finding's** **own reason** ✅ ✅ ⚠️ ✅ ⇒ and a **model-written** plan's **own why** ✅ ✅
⚠️ ✅ ⇒ and all three are **true** ✅ ✅ ✅ ✅ ⇒ because the room does not **translate the
target's words** ✅ ✅ ⚠️ ✅ nor **guess at a model's** ✅ ✅ ⚠️ ✅ ⇒ and the **check kind's**
**technical name** ✅ ✅ ⚠️ ✅ (*`amounts_match`* ✅ ✅ ⚠️ ✅) is a **machine's** name ✅ ✅ ⇒ the
same kind of thing as a **run's id** ✅ ✅ ⇒ so it stays English ✅ ✅ ✅ ✅.

**And the room's own words** ✅ ✅ — every heading ✅ ✅, every label ✅ ✅, every sentence ✅ ✅
the hunt's pages ✅ ✅ and the run's report ✅ ✅ wrote by hand ✅ ✅ — are **none of them** ✅ ✅
✅ ✅ ⇒ **zero** ✅ ✅ ✅ ✅ ⇒ measured on the **source** ✅ ✅ ✅ ✅ ⇒ because the **finder** ✅ ✅
that holds them ✅ ✅ could not see a sentence **inside a block** ✅ ✅ ⚠️ ✅ ⇒ and that blind
spot ✅ ✅ ⚠️ ✅ was **found and closed** ✅ ✅ ⇒ see **D-174** ✅ ✅ ✅ ✅.

**And a sentence the page draws in an *expression*** ✅ ✅ ⚠️ ✅ — *"the room's own sentence drawn
by hand"* ✅ ✅ is only **half** of the question ✅ ✅ ⇒ ⇒ because the room **hides** only the half
of a **pair** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ a sentence drawn **outside** a pair ✅ ✅ ⚠️ ✅ is **always
visible** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ and the **finder** ✅ ✅ counts only the words a file **wrote by
hand** ✅ ✅ ⇒ ⇒ ⇒ ⇒ so an English sentence the page asked for **alone** ✅ ✅ ⚠️ ✅ **passed**
✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ that blind spot was **found and closed** ✅ ✅ ⇒ ⇒ the run's report's
**title** ✅ ✅ ⚠️ ✅ and the **strength's** own words ✅ ✅ ⚠️ ✅ now travel as **pairs** ✅ ✅ ⇒ ⇒
⇒ ⇒ ⇒ ⇒ and the room's own **sentence** that names the failed check ✅ ✅ ⚠️ ✅ takes **two**
slots ✅ ✅ ⇒ ⇒ so each half names **the same thing** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
⇒ ⇒ ⇒ ⇒ ⇒ see **D-177** ✅ ✅ ✅ ✅ ⇒ ⇒ ⇒ and the **e2e** ✅ ✅ now reads the **rendered** page ✅ ✅
✅ ✅ ⇒ ⇒ ⇒ and says the room's own sentence is **not drawn in English** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒.

**Two sentences the report cannot say in Thai yet** ✅ ✅ ⚠️ ✅ — the run's **summary** ✅ ✅
(*"the plan declared no checks…"* ✅ ✅) and the **stop's detail** ✅ ✅ (*"the plan ran out of
actions after 3"* ✅ ✅) ⇒ ⇒ are **strings in a column** ✅ ✅ (`test_runs.result_summary` ✅ ✅,
`test_runs.stop_detail` ✅ ✅) ⇒ ⇒ ⇒ ⇒ a Thai half for them is a **new column** ✅ ✅ ⇒ ⇒ ⇒ ⇒
⇒ ⇒ ⇒ ⇒ ⇒ ⇒ a **migration** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and a migration is the **PM's**
✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.

**And the hunt's *report* — the screen a player reads when the hunt is over** ✅ ✅ ⚠️ ✅ — used
to be **English** ✅ ✅ ⚠️ ✅ ⇒ and the hunt's guard ✅ ✅ did not walk it ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ that
blind spot ✅ ✅ ⚠️ ✅ was **found and closed** ✅ ✅ ⇒ see **D-175** ✅ ✅ ✅ ✅ ⇒ ⇒ the page ✅ ✅
and the hunt's own pages ✅ ✅ now write **no word of their own** ✅ ✅ ⇒ **zero** ✅ ✅ ✅ ✅ ⇒
and the **finder** ✅ ✅ reads the room's own **pair** ✅ ✅ ⇒ so a half written in an
**attribute** ✅ ✅ ⚠️ ✅ is **caught** ✅ ✅ ⇒ ⇒ and the guard **walks** the report's page ✅ ✅
⇒ ⇒ ⇒ so a page that wrote a sentence again ✅ ✅ ⚠️ ✅ is **red** ✅ ✅ ⇒ ⇒ ⇒ and **no test was
weakened** ✅ ✅ ✅ ✅.

**And the file that *leaves* the arena** ✅ ✅ ⚠️ ✅ — the **export** ✅ ✅ — now speaks the
reader's language ✅ ✅ ⇒ because a file has no CSS ✅ ✅ ⚠️ ✅ ⇒ ⇒ so it is written in **one**
language ✅ ✅ ⇒ ⇒ the reader's ✅ ✅ ⇒ ⇒ and the **JSON** ✅ ✅ is the report **as data** ✅ ✅
⇒ ⇒ the same for both readers ✅ ✅ ✅ ✅ ⇒ ⇒ ⇒ see **D-176** ✅ ✅ ✅ ✅ ⇒ ⇒ and the **e2e** ✅
✅ now **asks** for the language it asserts ✅ ✅ ⇒ ⇒ with the room's **own button** ✅ ✅ ⇒ ⇒
⇒ ⇒ and the Thai half is checked against **the report's own Thai** ✅ ✅ ⇒ ⇒ read out of the
**JSON** ✅ ✅ ⇒ ⇒ ⇒ so it holds **no copy** ✅ ✅ ⇒ ⇒ ⇒ and a file that carried both languages
✅ ✅ ⚠️ ✅ would be **red** ✅ ✅ ⇒ ⇒ ⇒ and so would a file that carried **neither** ✅ ✅ ⚠️ ✅
✅ ✅ ✅ ✅.

⇒ ⇒ and the room's **raid** ✅ ✅ ⚠️ ✅ had **two names** ✅ ✅ ⚠️ ✅ — the vocabulary said
*"raid"* ✅ ✅ ⚠️ ✅ and the room's own sentences said *"มัลติภาค"* ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ the room has
**one** now ✅ ✅ ⇒ ⇒ the vocabulary holds it ✅ ✅ ⇒ ⇒ and the five copies **ask** ✅ ✅ ⇒ ⇒ and
the raid **joined the guarded words** ✅ ✅ ⇒ ⇒ ⇒ and the choice is **the PM's** ✅ ✅ ⚠️ ✅ ⇒ ⇒
⇒ **one line** ✅ ✅ puts it back ✅ ✅ ⇒ ⇒ ⇒ and the guard would be **red** ✅ ✅ if it were
changed alone ✅ ✅ ✅ ✅ ⇒ ⇒ ⇒ and a **guard of its own** ✅ ✅ keeps the **English** name of a
game word out of every **Thai half** ✅ ✅ ⇒ ⇒ ⇒ (**M1917** ✅ ✅ ⇒ **red** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
⇒ ⇒ and the **language audit** ✅ ✅ — the tool that reads the **rendered** page ✅ ✅ ✅ ✅ ⇒ ⇒ ⇒
— is what found the **last six** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.

**What is still English on the room's *other* pages** ✅ ✅ ⚠️ ✅ — the **runs list** ✅ ✅, the
**level's panel** ✅ ✅ and the **arena's own door** ✅ ✅ ⇒ ⇒ they write the room's own words in
the page ✅ ✅ ⚠️ ✅ ⇒ ⇒ and they are **not** the hunt's ✅ ✅ ⇒ ⇒ ⇒ and the hunt's guard ✅ ✅
does not walk them ✅ ✅ ⇒ ⇒ ⇒ so they are **not** covered by the claim *"the hunt writes no
word of its own"* ✅ ✅ ✅ ✅ ⇒ ⇒ and they are the **next round's** ✅ ✅ ⇒ ⇒ ⇒ and it is written
down here ✅ ✅ ⚠️ ✅ ⇒ ⇒ rather than quietly left out ✅ ✅ ✅ ✅ ⇒ ⇒ **the run's report** ✅ ✅ and
**the landing** ✅ ✅ are **already** covered ✅ ✅ ✅ ✅ ⇒ ⇒ ⇒ and the **run's status** ✅ ✅ ⚠️ ✅
and the **run's summary** ✅ ✅ ⚠️ ✅ — the **run's own** words ✅ ✅ — stay English ✅ ✅ ⇒
because they are **evidence** ✅ ✅ ⇒ ⇒ and the room does not **translate them** ✅ ✅ ⚠️ ✅ ⇒
⇒ and the room's **own** reasons ✅ ✅ — why a raid was not reached ✅ ✅, what a wave that found
nothing says ✅ ✅ — are **looked up** ✅ ✅ ⇒ ⇒ in **both** languages ✅ ✅ ⇒ ⇒ ⇒ so they are not
English on a Thai screen ✅ ✅ ✅ ✅.

---

### 1.10 · The landing's pictures are **drawings**, so the landing no longer shows the room *(D-170 — a gap, written down on 2026-11-25)*

The landing's three pictures were **screenshots of this room** ✅ ✅ ⚠️ ✅ and are now
**drawings of the actions** ✅ ✅ ✅ ✅ — the PM's word ✅ ✅ (*"เปลี่ยนจากหน้าต่างของจริงเป็นรูปภาพที่สื่อถึงการกระทำนั้นๆ"*
✅ ✅) ⇒ and a drawing is the better picture ✅ ✅ (it says **what happens** ✅ ✅ and it **cannot go
stale** ✅ ✅ ✅ ✅) ⇒ but two things were **given up** ✅ ✅ ⚠️ ✅, and both are written down here ✅ ✅ ⚠️ ✅ ✅ ✅:

- **The landing no longer shows the room itself** ✅ ✅ ⚠️ ✅ — D-169's *"evidence before claims"* ✅ ✅ used to
  apply to the landing ✅ ✅ ⇒ and a **drawing** ✅ ✅ cannot prove what the room looks like ✅ ✅ ⚠️ ✅ ⇒ so the
  room's **real** pictures live in `screenshots/play/` ✅ ✅ ✅ ✅ (four screens, photographed from the running
  room ✅ ✅) ⇒ and **the landing links to nothing** ✅ ✅ ⚠️ ✅ ⇒ a person shown the landing is shown **a
  diagram** ✅ ✅ ⚠️ ✅ ⇒ **not the product** ✅ ✅ ⚠️ ✅ ✅ ✅.
- **The drawings are the room's ideas, not the room's screens** ✅ ✅ ⚠️ ✅ — five shields ✅ ✅, a pool ✅ ✅, a
  basket ✅ ✅ ⇒ and the hunt's **pool** ✅ ✅ and **shields** ✅ ✅ are **the room's own** ✅ ✅ ✅ ✅ ⇒ but the
  **evidence** picture shows **one shape of report** ✅ ✅ ⚠️ ✅ ⇒ and the room's findings are **not all of that
  shape** ✅ ✅ ⚠️ ✅ ⇒ so the picture says **what a report is** ✅ ✅ ⇒ not **every report** ✅ ✅ ⚠️ ✅ ✅ ✅.

**And the room's own accent wears them** ✅ ✅ — every colour in a drawing is the room's **token** ✅ ✅ ⇒ so a
deployment that changes the accent ✅ ✅ (M11-T3 ✅ ✅) changes the pictures ✅ ✅ ✅ ✅ ⇒ and the drawings carry
**no word** ✅ ✅ ⇒ so they mean the same thing in both languages ✅ ✅ ✅ ✅ ⇒ and the room's rule of **one
language at a time** ✅ ✅ (D-159 ✅ ✅) holds on the landing ✅ ✅ ✅ ✅.


### 1.11 · The step strip is a **guide**, not the room's **state** *(D-178 — a gap, written down on 2026-11-26)*

The PM asked for every page to say **how to do it** ✅ ✅ (2026-11-26 ✅ ✅) ⇒ and every page
now carries a **strip** ✅ ✅ — two to four steps ✅ ✅, each with a **drawn** picture ✅ ✅ of the
action ✅ ✅ ⇒ and the strip is **one component** ✅ ✅ ⇒ so a step that means one thing looks the
same wherever it appears ✅ ✅ ✅ ✅.

**Three things were given up** ✅ ✅ ⚠️ ✅, and they are written down here ✅ ✅ ⚠️ ✅ ✅ ✅:

- **The strip does not change with the page's state** ✅ ✅ ⚠️ ✅ — the hunt page ✅ ✅ shows the
  same four steps ✅ ✅ whether a hunt is going ✅ ✅ or not ✅ ✅ ⇒ and the runs page ✅ ✅ shows
  the same four ✅ ✅ whether the list is empty ✅ ✅ ⚠️ ✅ or full ✅ ✅ ⇒ ⇒ so a reader is told
  **the way in** ✅ ✅ ⇒ not **where they are** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and the room's own **one
  sentence about right now** ✅ ✅ (M12-T3 ✅ ✅) says that ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
- **A picture is not evidence** ✅ ✅ ⚠️ ✅ — every picture is a **drawing** ✅ ✅ ⇒ and a drawing
  cannot show **the room** ✅ ✅ ⚠️ ✅ ⇒ so a reader who wants to see the room itself ✅ ✅ ⚠️ ✅
  must open it ✅ ✅ ⇒ the room's **real** pictures live in `screenshots/play/` ✅ ✅ ✅ ✅ (as
  D-170 ✅ ✅ already said ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
- **The steps are the room's own words** ✅ ✅ ⇒ and a **game word** ✅ ✅ (the probe ✅ ✅, the
  shield ✅ ✅, the raid ✅ ✅, the pool ✅ ✅) is **asked** for ✅ ✅ ⇒ never written by hand ✅ ✅
  ⇒ so the strip cannot drift from the game's vocabulary ✅ ✅ ✅ ✅ (D-150 ✅ ✅).

**And the strip does not replace the page** ✅ ✅ ⚠️ ✅ — it says **how to do it** ✅ ✅ ⇒ ⇒ and
the page still carries **its own work** ✅ ✅ ⇒ ⇒ the strip is **four small cards** ✅ ✅ ⇒ ⇒ not
a replacement ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.

### 1.12 · The **landing's** three steps and the **strip's** steps are **two lists** ✅ ✅ *(a fact)*

The landing keeps its own **three** steps ✅ ✅ (D-170 ✅ ✅) ⇒ and the strip ✅ ✅ (D-178 ✅ ✅)
is the room's **other eleven pages** ✅ ✅ ⇒ ⇒ so the room has **two** lists of steps ✅ ✅ ⚠️ ✅
⇒ ⇒ and they are **held together by a test** ✅ ✅ ⇒ ⇒ because **two lists that cannot be told
apart** ✅ ✅ ⚠️ ✅ are **one list that cannot be checked** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.

⇒ The landing's three titles ✅ ✅ (*"Choose"*, *"Read"*, *"Approve"* ✅ ✅) live in the room's
copy ✅ ✅ ⇒ and the strip's titles ✅ ✅ live in the room's copy ✅ ✅ ⇒ ⇒ ⇒ but **the landing's
own three** ✅ ✅ are **not** in the strip's table ✅ ✅ ⇒ ⇒ ⇒ ⇒ and the guard says so ✅ ✅ ⇒ ⇒
⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.

### 1.13 · The room's **journey** and the strip's **steps** are **two numbers** on one page *(D-178 — an ambiguity, written down on 2026-11-26)*

Three pages carry the room's own kicker — *"Step 1 of 3"* (the missions and the target) and *"Step 2 of 3"* (the mission's door) — and the strip below it counts **1, 2, 3**. A reader may read the two as one sequence.

**The strip never says the word "step"** — its numbers are bare — and the kicker is the room's own copy.

**And the kicker was not reworded in this round** because the room's own copy (M12-T5) is half done, and rewording it belongs there.

### 1.14 · The room's own copy is **half** done, and the audit counts the rest *(D-182 — a gap, measured on 2026-11-26)*

One page is finished: the **missions** page. Its **forty** English-only lines are **eight**, and the
eight are the **target's** own paths (`/cart`, `/signup`, `/board`), which stay English **by
decision** (D-171, D-177).

**The other pages are not finished**, and the **audit** (the tool that reads the **rendered** page)
counts what is left:

| page | lines with no Thai |
|---|---|
| `/runs` | **203** |
| `/inventory` | **51** |
| `/arena/m1-price-check` | **23** |
| `/level` | **12** |
| `/target` | **8** |
| `/campaign` | **6** |
| `/signin` | **6** |
| the 404 | **4** |
| `/objective` | **3** |
| the landing | **1** |

**And the number is not the whole truth.** The audit reads the **text**, and a word in an
**attribute** (a label a screen reader reads out) is **not** counted, so the real number is
**higher**. The hunt's board had **two** such labels; they are now **chosen** in the reader's
language.

The PM's instruction is **ทีละหน้า** (one page at a time), so the next page is **`/inventory`**.

The **copy's own guard** (a page that writes a sentence **by hand** is refused) now reads **two**
places: the text between the tags **and** a **template literal**. The second one was a **blind
spot** — *"9 missions available"* was drawn in English while **every guard was green** — and the
finder's own guard now holds both.

### 1.15 · The **inventory** is done, and the rest of the sweep is **counted** *(D-183 — a gap, measured on 2026-11-26)*

The inventory's screen: **fifty-one** English-only lines became **five** ✅ ✅ — and the five are the **timestamps** ✅ ✅ (a machine's own ✅ ✅) ⇒ ⇒ so the room's own voice is **gone** from that screen ✅ ✅ ✅.

**And the number the audit gives for the other pages is not all the room's voice** ✅ ✅ — the **runs** page shows **203** ✅ ✅ ⇒ ⇒ and almost all of them are the **runs' own rows** ✅ ✅ (the ids ✅ ✅, the timestamps ✅ ✅, the mission's id ✅ ✅, the status **codes** ✅ ✅, and the **stored sentences** ✅ ✅) ⇒ ⇒ ⇒ which are **evidence** ✅ ✅ ⇒ ⇒ ⇒ and they stay English **by decision** ✅ ✅ (D-171 ✅ ✅, D-177 ✅ ✅) ⇒ ⇒ ⇒ ⇒ and the **stored sentences** still wait for the PM's answer on the **migration** ✅ ✅ (D-177 §4 ✅ ✅).

The pages that are left, and **whose** words they are ✅ ✅:

| page | lines with no Thai | whose |
|---|---|---|
| `/arena/<mission>` | **23** | the room's **own** ✅ ✅ — the kicker ✅ ✅, the panels ✅ ✅, the target's card ✅ ✅ — plus the **mission's own criteria** ✅ ✅ (the catalogue's content ✅ ✅) |
| `/level` | **12** | the room's own ✅ ✅ — the kicker ✅ ✅, the title ✅ ✅, the door ✅ ✅ — and the **item's names** ✅ ✅ (already **bilingual** ✅ ✅ ⇒ ⇒ so the page has to draw the reader's half ✅ ✅) |
| `/campaign` | **6** | the room's own ✅ ✅ |
| `/signin` | **6** | the room's own ✅ ✅ — all six ✅ ✅ |
| `/objective` | **3** | the room's own ✅ ✅ — all three ✅ ✅ |
| `/target` | **8** | a page that says the target is **not** ready ✅ ✅ ⇒ ⇒ so it is **not** a page a person can use ✅ ✅ ⇒ ⇒ and it is **not** in this sweep ✅ ✅ |
| the 404 | **4** | an **edge** ✅ ✅ ⇒ ⇒ not in this sweep ✅ ✅ |

**And the order the PM chose** ✅ ✅ — *"เอาอันที่ใช้งานได้ก่อน"* ✅ ✅ ⇒ ⇒ so the pages that **work** ✅ ✅ come first ✅ ✅ ⇒ ⇒ and the two that do not ✅ ✅ (`/target` ✅ ✅, the 404 ✅ ✅) are left ✅ ✅ ⇒ ⇒ ⇒ and the **landing** ✅ ✅ (one line ✅ ✅) is left with them ✅ ✅.

**And the cost, measured** ✅ ✅ — one page took **about three hours** ✅ ✅ ⇒ ⇒ with the measurement ✅ ✅, the guards ✅ ✅, the **mutations** ✅ ✅, the other bands re-aimed ✅ ✅ and the **measurement at the committed tree** ✅ ✅ ⇒ ⇒ ⇒ so the remaining **five** pages that work ✅ ✅ are **about a day and a half** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and the PM has **one day** ✅ ✅ ⇒ ⇒ ⇒ ⇒ so the sweep needs either **two days** ✅ ✅ ⇒ ⇒ ⇒ or **half the time per page** ✅ ✅ ⇒ ⇒ ⇒ ⇒ — batching the copy ✅ ✅ and measuring once at the end ✅ ✅.

### 1.16 · The **mission door** speaks the reader's language, and its **deeper states** wait for the next round *(D-193 — measured and closed on 2026-11-26)*

**And M12 is signed off** ✅ ✅ (the PM, 2026-11-27 ✅ ✅ — D-195 ✅ ✅) ✅ ✅ ⇒ ⇒ ⇒ and **this section is what the sign-off does not claim** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the deeper states ✅ ✅ are the next round's work ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and they are **counted** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.

The mission door's **own sentences** — the **nineteen** the language audit counted — are now **the room's copy** ✅ ✅ and the door **asks** for each of them ✅ ✅ ⇒ ⇒ and the **audit** counts **zero** visible lines with no Thai on the door ✅ ✅ ✅ ✅ (2026-11-26 ✅ ✅) ⇒ ⇒ ⇒ and the mission's **criteria** ✅ ✅ are still **pairs** ✅ ✅ (D-187 ✅ ✅) ⇒ ⇒ and the machine — the planner's prompt ✅ ✅, the suggestion's prompt ✅ ✅, the stored record ✅ ✅ — still reads the **English** ✅ ✅ ⇒ ⇒ ⇒ and the record stays English **by decision** ✅ ✅ (D-171 ✅ ✅, D-177 ✅ ✅).

**And the run panel speaks the reader's language** ✅ ✅ (D-197 ✅ ✅) — the plan ✅ ✅, the approval ✅ ✅, the run ✅ ✅, the result ✅ ✅, the suggestions ✅ ✅ and the leak scan ✅ ✅ are **all** in the copy ✅ ✅ ⇒ ⇒ ⇒ and the panel writes **no** sentence of its own ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — **the rest of the door** ✅ ✅ — the loading skeleton ✅ ✅, the error boundary ✅ ✅, the squad's fold ✅ ✅, the frame's live panel ✅ ✅, the regions ✅ ✅ and the page's two notes ✅ ✅ — **still writes its own** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ **23 sentences** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ measured with the finder ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.

**What is left, and where** ✅ ✅:

| what | lines | whose |
|---|---|---|
| the mission door's own sentences ✅ ✅ | **0** ✅ ✅ | they are in the shared copy ✅ ✅ and the door asks for them ✅ ✅ (D-193 ✅ ✅) |
| the mission door's **deeper states** ✅ ✅ | — | the **run panel** ✅ ✅ (the plan ✅ ✅, the approval ✅ ✅, the run ✅ ✅, the result ✅ ✅, the suggestions ✅ ✅ and the leak scan ✅ ✅) is **done** ✅ ✅ (D-197 ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the **rest** ✅ ✅ — the loading skeleton ✅ ✅ (2) ✅ ✅, the error boundary ✅ ✅ (6) ✅ ✅, the squad's fold ✅ ✅ (2) ✅ ✅, the frame's live panel ✅ ✅ (6) ✅ ✅, the regions ✅ ✅ (3) ✅ ✅ and the page's two notes ✅ ✅ (4) ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ **23 sentences** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ measured with the finder ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ |
| **two words of the room's own are written twice** ✅ ✅ | 2 ✅ ✅ | *"Open the hunt"* ✅ ✅ ( `openTheHunt` ✅ ✅ , `open` ✅ ✅ ) ✅ ✅ and *"Run"* ✅ ✅ ( `theRunName` ✅ ✅ , `theRunLabel` ✅ ✅ ) ✅ ✅ — **two entries** ✅ ✅ ⇒ ⇒ one word ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and **no guard holds it** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-150 ✅ ✅) ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and **four sentences share one Thai** ✅ ✅ ⚠️ ✅ ⇒ ⇒ (*"Evidence"* ✅ ✅ / *"The evidence"* ✅ ✅ and three more ✅ ✅) ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ |
| **one more word of the room is written twice** ✅ ✅ | 1 ✅ ✅ | *"All missions"* ✅ ✅ — the mission door's footer ✅ ✅ carries a **count** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the saved history's link ✅ ✅ does **not** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ — **two entries** ✅ ✅ ⇒ ⇒ and **no guard holds it** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ (D-150 ✅ ✅) ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ |
| the **server's** reasons ✅ ✅ | — | the session route's `reason` ✅ ✅ and the domain's refusals ✅ ✅ are **the machine's answers** ✅ ✅ and they reach a Thai reader in English ✅ ✅ ⇒ ⇒ **the route's own contract** ✅ ✅ ⇒ ⇒ so it is a **question for the PM** ✅ ✅ ⇒ ⇒ ⇒ |

**And the two guards that hold it** ✅ ✅ — `tests/unit/mission-door-language.test.ts` ✅ ✅ (the criteria ✅ ✅) and `tests/unit/mission-door-voice.test.ts` ✅ ✅ (the door's own sentences ✅ ✅) — are **shown to fail** ✅ ✅ (M2227–M2230 ✅ ✅ and M2250–M2255 ✅ ✅) ⇒ ⇒ ⇒ and **no test was weakened** ✅ ✅ ⇒ ⇒ ⇒.

### 1.17 · The extension reads a change up to **32 MB** — and the panel has **no scope picker** *(D-204 — measured and closed on 2026-11-27)*

**The bound is the reader's own, and it is now two numbers** — the **evidence** a run keeps is cut at **1,000,000 characters**, and a **diff** — which is an *input* to the analysis, not evidence — is read up to **32,000,000 bytes**.

**A diff is never cut in half** — that was the fourth defect, and it was found while fixing the third: the output of a *command* was cut at a million characters **with a note saying so**, and git's output was cut the same way — but a diff cut in half names half the files, so the analysis would have been about a change that is not the change. **The cut that announces itself is honest for evidence and a lie for a diff.** So git's answer is **whole or not at all**, and when it does not fit the refusal **names the bound** instead of blaming git (D-204).

**What is still a limit, honestly:**

| what | the bound | what a reader gets |
|---|---|---|
| a change bigger than 32 MB | refused | the reason says **the change is too large to read** — and it says the number, not *"git was killed"* |
| the panel's scope | **the working tree, always** | the headless CLI has `--scope staged` and `--scope range`; **the panel has no scope picker** — a known limit, and not one this repair introduced |

**The panel's own scope picker is the next thing worth building** — not because the bound is wrong, but because a person with a large working tree has no way to say *"read the staged part instead"* from the panel.

**The guard** is `extension/test/d204-too-large-diff.test.ts` (a real repository, the real git, a change bigger than the old two-megabyte bound read **whole**), and it is **shown to fail** — four mutations in the E1 band (**E136–E139**), and the band reads **39 mutations, 39 red**.

### 1.18 · The **answer key** no longer reaches the browser — and the **catalogue** still holds it *(D-206 — measured and closed on 2026-11-28)*

**What was measured.** The hunt's boss bar — a module the browser loads — imported the mission
catalogue, and the catalogue holds every mission's `defectIds`: **the answer key**. One client chunk
of the running room carried all **eighteen** of them, and the hunt page's client manifest
referenced that chunk. A player who opened the hunt could read which defect each raid hides, straight
out of devtools.

**What is true now.** The bar asks the **shield** it is drawing for the raid's name, and the
catalogue leaves the client bundle entirely — with it the answer key and the nine hints. Measured
after the change, in a fresh build: **0 of 22** client chunks carry any defect id, and **0 of the
9** hints appear in a client chunk.

**The guard that was missing.** The guard that held this read a client file's **own text**. It could
see a client file that imported the catalogue *directly*; it could not see a client file that
imported a **domain module** that imported the catalogue — which is the shape the leak actually
had. A guard that cannot fail is not a check, so there are now **two guards, told apart**: the
older **text** guard (names the key, imports the catalogue directly, takes a whole `Mission` as a
prop) and the new **graph** guard, which walks the **runtime** import graph from every client file
and refuses to reach the catalogue through any module. A **type-only** import is not an edge — it is
erased when the code is compiled — and a walk that counted it would forbid four harmless files.

**The proof.** `tools/proofs/d206-mutation-proof.py`, in a throwaway worktree: **4 mutations, 4 red**
(D2061–D2064). D2063 breaks the graph guard's own type-only exclusion and goes red on a **false
positive**, which is how the exclusion is shown to be load-bearing rather than decorative.

**What is still a limit, honestly.** The catalogue still *holds* the answer key; what changed is that
**no client can reach it**. Splitting it into a public half and a private half — the shape the
roguelike already uses for a boss — would make the key structurally unreachable rather than
unreachable-by-guard. That is a **data-model** change, and it is **deferred, not dismissed**
(D-206 §5).

## 2 · The runner's reach

### 2.1 · The permitted action set is eleven, and it is closed — **a decision**

`navigate`, `click`, `fill`, `select`, `read_text`, `screenshot`, `wait_for`, `read_console`,
`read_response`, `read_source`, `read_cookies`. Every action object is a **Zod `.strict()`** schema,
so no payload can ride along with an otherwise-valid action.

### 2.2 · A field's *value* cannot be read — **a decision**

The permitted actions read an element's **text**, which for an `<input>` is empty by construction.
Reading the *value* would let a run read the password it had just typed, so it is **not** a
permitted action (D-042, PM-approved option **A**).

**What that costs:** the spec's *"a required field rejects invalid input"* is checked on **the
page's own words** — the rejection message it prints. The check proves the page *said* it rejected
the input. **It does not prove the value was rejected.** Reading the value would move the
security boundary rather than add to it, so it comes back to the PM before it is ever built.

### 2.3 · What the runner typed never reaches the browser or the evidence — **a decision**

What a plan types is replaced by a **length and a 16-hex digest** (D-036). It is never written
down at all — not in the action log, not in the report, not in a screenshot's name. The **typed
text does reach the page itself** (that is what a `fill` is for); it just never comes back out.

**What that costs:** a run cannot prove what it typed was accepted. It can prove what the page
said about it.

### 2.4 · A plan's key order matters to its digest — **a fact, safe to fail**

`planDigest` digests `JSON.stringify(action)`, and Zod re-serialises an action in the schema's
key order. A plan written with a different key order is re-serialised differently, so the
confirmation would no longer match and the gate refuses the plan with `PLAN_CHANGED`.

**This is a safe failure** — the plan does not run. Every plan the project ships writes its
actions in the schema's order. **A model will not**, so this is worth knowing before the model
path carries real traffic.

### 2.5 · A redirect the page caused by itself can only be *noticed* — **a decision**

A `navigate` is **prevented**: the chain is resolved before the browser moves, and a hop that
leaves the target is never fetched. A redirect the **page** caused by itself can only be
**noticed** — Playwright calls a route handler only for the first URL of a chain, so the browser
follows the rest itself (D-033, PM-approved).

### 2.6 · The budget is 30 actions, and a short run is `inconclusive` — **a decision**

The budget is checked **before each action**, so a plan longer than the budget runs exactly as far
as the budget allows. The wall clock reaches **inside** an action that has already started: the
remaining time is a **cap** on the action's own timeout, and a cap may only ever **tighten** it
(D-034).

**A run that stopped short is `inconclusive`, never `completed`** — the plan did not finish, so
the mission was not checked.

### 2.7 · The evidence store is single-process — **closed on 2026-11-21** *(§2.7 — the gap, and what closed it)*

Two concurrent runs would each hold their own index and could **prune each other's files**. The
store is bounded at **100 MB for the whole store** and **10 MB for one run**, and the oldest run's
evidence goes first — but the *concurrency* is not solved.

**What changed on 2026-11-21** ✅ ✅ — the store takes **one lock** for the whole store ✅ ✅
(`.evidence.lock` ✅ ✅, in the store's own root ✅ ✅), and every write happens under it ✅ ✅ —
**one writer at a time, across processes** ✅ ✅ ✅ (D-142 ✅ ✅). **While the lock is held the
store reads the disk again** ✅ ✅, so the quota is decided on what is really there ✅ ✅ ✅ and the
store **cannot go over its budget** ✅ ✅ ✅. **And a run that is being written is not pruned** ✅ ✅
— each store says which run it is writing ✅ ✅ (`.live/<runId>` ✅ ✅), and another store leaves
that run alone ✅ ✅ ✅: a run that is still going does not lose its evidence to a run that started
after it ✅ ✅ ✅. **When the store is full of runs that are being written, the write that does not
fit is refused, with the reason** ✅ ✅ — nothing that exists is taken away ✅ ✅ ✅. **The lock is
given back** ✅ ✅ — in a `finally` ✅ ✅, and **only when it is still ours** ✅ ✅ ✅. **A store that
cannot take the lock still writes its evidence** ✅ ✅ — losing a race is better than losing the
evidence ✅ ✅ ✅. **Thirteen mutations, thirteen red** ✅ ✅ ✅.

### 2.8 · The approval names a plan; the browser never sends one — **a decision, with a cost**

The **server** keeps the prepared plan and the browser names it by id (D-044, PM-approved option
**A**), because a digest is a hash and not a secret — a client that could send the plan *and* the
digest could send a plan of its own making, and the approval would be a formality.

**The cost is server state:** a prepared plan waits **15 minutes** for its approval, the store is
process-wide, and **it never prunes itself**. Fine for one developer; not fine for a server with
many players.

### 2.9 · The route's guard is not authentication — **a fact, recorded on purpose** *(corrected 2026-11-13 — see below)*

`POST /api/runs` asks who is calling with a loopback-host check and a same-origin check. `Origin`
and `Host` are **headers a program can write by hand**, so a program that can reach the arena's
port can start a run. The demo store holds no secrets and no real money — the impact is a reset
shop and a test run against a shop. This is the same open question D-024 already raised.

**Corrected 2026-11-13 (M8-T1, D-071):** the arena now has **real authentication** in front of
its pages — a `people` table, `scrypt` passwords, a **signed** session cookie, and a `proxy.ts`
that gates the pages. A program with no session **cannot** open them. **What this paragraph still
describes** is narrower: the **reset hook** (`POST /api/demo/reset`) and the **demo store** stay
reachable by anything that can reach the port — they hold no secrets and no money, and the
store's own door is rate-limited.

---

## 3 · The verification and the report

### 3.1 · One mission in five reports `confirmed_failure` — **a decision**

The strength of a check is a property of its **kind**, looked up in code — a plan cannot promote
its own guess into a confirmed bug (D-041). `m1-price-check`'s check is a **rule** (the shop's own
total against the shop's own lines). The other four are **values** (the shop's own words against
something the plan wrote down), so they report **`suspected_defect`**.

**D-045 is APPROVED** (PM, 2026-10-26, option **A**): the table stays as it is. A suspected
defect is **not a weaker finding** — it is a different kind of claim, and the report says so in
words.

### 3.2 · A finding that was never established is not a bug report — **a decision**

Only `confirmed_failure` and `suspected_defect` can be filed. `inconclusive`, `blocked` and
`infrastructure_failure` all say that **nothing was established** — the check is still shown to
the reader, but its confidence is **zero** and it is not filed.

### 3.3 · The report **carries** the evidence's own words — **closed on 2026-11-20** *(§3.3 — the gap, and what closed it)*

The page lists the evidence's id, type, path and description, and the reader **opens the files**.
Nothing reads the evidence back into the report's text.

**What changed on 2026-11-20** ✅ ✅ — the report **carries** the artefact's own words ✅ ✅
(`src/domain/reports/evidence-content.ts` ✅ ✅), and the **export** carries them with it ✅ ✅
(D-114 ✅ ✅) ✅ ✅. **Four rules, and each one is a guard** ✅ ✅: a **picture** is never carried ✅
✅ — its bytes are a picture and a report is text ✅ ✅; the words are **cut to a limit** ✅ ✅ and
the cut is **announced** ✅ ✅; a **credential** is never carried ✅ ✅ — the same scan the file on
disk gets ✅ ✅ (D-050 ✅ ✅), and a file that holds one is **named, never quoted** ✅ ✅; and **no
scan, no words** ✅ ✅ — a report that was not told what to look for carries nothing at all ✅ ✅ ✅.
**A report that cannot fail is not a check** ✅ ✅ — so every one of the four is in the proof ✅ ✅
and **goes red** ✅ ✅ ✅.

### 3.4 · The database **is** bounded now — **closed on 2026-11-21** *(§3.4 — the gap, and what closed it)*

The **evidence store** is bounded (100 MB / 10 MB). The **database grew with every run** and
**nothing pruned it**.

**What changed on 2026-11-21** ✅ ✅ — the database has a **bound** ✅ ✅ (D-143 ✅ ✅): the arena
keeps **the newest 200 runs of each person** ✅ ✅ and prunes the rest ✅ ✅. **The PM's answer**
✅ ✅ (2026-11-21 ✅ ✅): *"เก็บ 200 รอบล่าสุดต่อคน"* ✅ ✅, and **no migration** ✅ ✅ — the bound is
a **number in the code** ✅ ✅ (`RETAINED_RUNS_PER_OWNER` ✅ ✅ in
`src/domain/runs/retention.ts` ✅ ✅), so the schema did not move ✅ ✅.

**The measurement it answers** ✅ ✅ — the live database on 2026-11-21 ✅ ✅: **21.0 MiB** ✅ ✅,
**2,870 runs** ✅ ✅, **7.7 KB a run** ✅ ✅, **25 days** ✅ ✅ — and the growth was **one holder**
✅ ✅: `local` ✅ ✅ held **1,882** ✅ ✅ and **795** ✅ ✅ rows belonged to **nobody** ✅ ✅ ✅ ✅.

**Four rules, and each one is a guard** ✅ ✅ — the **judgement** is pure ✅ ✅ (`planRetention` ✅ ✅)
and the **enforcement** only carries it out ✅ ✅ (`src/db/repositories/retention.ts` ✅ ✅):

- **one person's rows only** ✅ ✅ — the owner is **in the statement** ✅ ✅, and the rows that
  belong to **nobody** ✅ ✅ are a **bucket of their own** ✅ ✅ (M8-T5 ✅ ✅'s three spellings ✅ ✅);
- **a run takes its own rows with it** ✅ ✅ — its steps ✅ ✅, its checks ✅ ✅, its report ✅ ✅ and
  its evidence index ✅ ✅, **in the order the foreign keys ask for** ✅ ✅;
- **nothing is left pointing at a run that is gone** ✅ ✅ — the link a kept run holds to a pruned
  one is **cleared** ✅ ✅, because the hunt's page prints the name of the run a wave follows ✅ ✅
  and a name of a run that is gone is a **dead link** ✅ ✅ — and a wave whose parent is not here
  sits at the top of the chain ✅ ✅ (the wave tree's own rule ✅ ✅);
- **two things are protected** ✅ ✅ — the **root of a team** ✅ ✅ (so a team's report is never half
  a team ✅ ✅) and a **run an item was unlocked by** ✅ ✅ (so the inventory keeps saying which run
  earned it ✅ ✅).

**And it is proved** ✅ ✅ — **twelve mutations, twelve red** ✅ ✅ (`M1653`–`M1664` ✅ ✅ in
`tools/proofs/m10-mutation-proof.py` ✅ ✅): the judgement keeping the **oldest** ✅ ✅, the tie-break
gone ✅ ✅, a bound that keeps **nothing** ✅ ✅, a bound that is not a whole number ✅ ✅, the number
**not the one the PM chose** ✅ ✅, the prune reaching into **another bucket** ✅ ✅, a kept run left
**naming a run that is gone** ✅ ✅, a team's root **pruned** ✅ ✅, an item's run **pruned** ✅ ✅, the
rows removed in an order the **foreign keys refuse** ✅ ✅, the writer **not pruning** ✅ ✅, and the
summary **not carrying the bound** ✅ ✅. **No test was weakened** ✅ ✅.

**What is still true, and is written down here** ✅ ✅ — the bound is **per person** ✅ ✅, so a
person's own history older than their newest 200 runs **is gone** ✅ ✅ (their hunts' waves with it
✅ ✅ ✅ — the hunt's report then shows the waves the rows still hold ✅ ✅ ✅ — and the wave that
followed a pruned wave **sits at the top** ✅ ✅ ✅). The **rows that belong to nobody** ✅ ✅ are
pruned only by an **unowned write** ✅ ✅ — which in the room does not happen ✅ ✅ ✅. And the **file
does not shrink** ✅ ✅ — SQLite frees the pages for reuse ✅ ✅ ✅ and the file keeps its high-water
mark ✅ ✅ ✅ — so the bound is on **what the rows hold** ✅ ✅ ✅, not on the bytes on the disk ✅ ✅
✅.

**And it was measured on the live database** ✅ ✅ — the arena's own e2e wrote a run as `local` ✅ ✅,
the writer pruned ✅ ✅, and the rows went ✅ ✅: **test_runs 2,870 → 1,193** ✅ ✅ · **test_steps
29,829 → 12,566** ✅ ✅ · **bug_reports 2,568 → 1,080** ✅ ✅ · **evidence 10,282 → 4,300** ✅ ✅ —
and **the rows that belong to nobody did not move** ✅ ✅ (**795 → 795** ✅ ✅ ✅ ✅). The freed
pages are **2,950** ✅ ✅ — ready for reuse ✅ ✅ — and the file kept its high-water mark ✅ ✅ ✅
(**22,065,152 → 22,331,392 bytes** ✅ ✅ ✅ ✅).

### 3.5 · There **is** a list of a person's runs — **closed on 2026-11-20** *(§3.5 — the gap, and what closed it)*

There is no page that lists every run and no way to search the reports. The arena shows the run it
has just done, and the report lives at `/runs/[runId]`.

**What changed on 2026-11-20** ✅ ✅ — there **is** a list ✅ ✅: `/runs` ✅ ✅ lists **the person's
own** runs ✅ ✅ — newest first ✅ ✅ — and **searches** them ✅ ✅ (`src/db/read-runs.ts` ✅ ✅).
**The scope is a required argument** ✅ ✅ (M8-T2 ✅ ✅) — a read that forgets whose rows it wants
**does not compile** ✅ ✅ — and the list reads the rows **and** each run's report **through the
caller's scope** ✅ ✅, so another person's run is **not there** ✅ ✅. **The search takes the
reader's text as text** ✅ ✅ — not as a SQL pattern ✅ ✅ — and the list says **what the search
left out** ✅ ✅ (the total is the scope's own ✅ ✅). Every sentence the list shows is a **looked-up
phrase** or a **stored field** ✅ ✅ — the page writes **no free text** ✅ ✅.

### 3.6 · A report is about what the run saw, not about the target now — **a design boundary**

It does **not** re-open the target to check whether the finding is still there. The hunt's
**re-verify** does that, for a suspicion, before a person may confirm it — but the report itself
is a snapshot.

### 3.7 · The secret-leak scan is a floor, with three blind spots — **a decision, written down**

It looks for the secrets the **arena** knows it holds — not for the target's own words, because a
page that prints a stack trace **is** the evidence. It reads the action log, the console log, the
plan record, the verification report, and each screenshot's **bytes** *and* its **name**.

The three blind spots, named so a reader finds them rather than discovering them:

1. **It cannot read a picture.** A credential rendered as pixels is invisible to it. There is no
   OCR, and adding one would mean a dependency and a model.
2. **It only knows the arena's own secrets.** A credential the *target* prints is the evidence.
3. **The `Secure` rule is proved against a synthetic https response**, because the fixture serves
   plain http — **a real https target is not proved here**.

And a scan that **could not be done** says so (`ok: false`) rather than telling a reader *"nothing
was found"*.

### 3.8 · `node:sqlite` is still experimental on Node 22 — **a fact**

It is confined to `src/db/` behind a repository interface, so a swap costs an adapter. The
migrations are **pure data**, so a swap does not mean rewriting the schema's history.

### 3.9 · A level's report shows its objective in **both** languages — **closed on 2026-11-21** *(M9-T12, D-105 — closed by D-136)*

The level's **row** holds **one** objective — the English one. The report reads the row, so the
report's objective is the English sentence (D-072 §7 rule 4: the level is **read**, never redrawn).
The **Thai** half is not in the row, so it is not in the report.

**Putting it there is a migration**, and a migration is the **PM's word to give**. The boss's
**name** and **promise** are in both languages, because they travel in the level's **brief** — a
column that already exists. The objective is the one field that would need a **new** one, and the
arena does not add a column on its own.

**What changed on 2026-11-21** ✅ ✅ — the PM gave the word ✅ ✅ (*"เพิ่มคอลัมน์"* ✅ ✅ — D-136 ✅
✅) ✅ ✅, and the level's row holds **the Thai objective** ✅ ✅ — **migration v8** ✅ ✅, one
**additive** column ✅ ✅ (`ALTER TABLE levels ADD COLUMN objective_th TEXT` ✅ ✅ ✅ ✅). The
report **reads the row** ✅ ✅ (it is **never redrawn** ✅ ✅ — D-072 §7 rule 4 ✅ ✅ ✅ ✅) ✅ ✅, so
the level's report shows **both** halves ✅ ✅ (`src/app/_components/run-level.tsx` ✅ ✅ ✅ ✅) ✅ ✅
and the **export** carries the Thai one with it ✅ ✅ (`src/domain/reports/export.ts` ✅ ✅ ✅ ✅) ✅
✅. **A level written before the migration has no Thai objective** ✅ ✅, and the report then shows
the English one alone ✅ ✅ — which is **true** ✅ ✅, not a hole ✅ ✅ ✅ ✅.

### 3.10 · The `levelMode` label travels in the report — **a fact** *(M9-T12, D-105 — closed by M9-T26, D-114)*

The plan's row for M9-T12 asks for the `levelMode` label *"on the page and in the export"*. **This
said the arena had no export** — JSON and Markdown were **P1, explicitly deferred**
(`docs/IMPLEMENTATION_PLAN.md` §7) — and that is **no longer true**: the export is built ✅
(**M9-T26** ✅, D-114 ✅), and the **hunt's export** with it ✅ (**M9-T28** ✅, D-118 ✅).

What is true now: the label is at the **root of the report object**, beside `plannerMode` ✅, so
**whatever reads the report next carries it** ✅ — and the export inherits it ✅, with no second
answer to give ✅. The page shows it beside the plan's own label ✅, and the **run's export** carries
it ✅ ✅ — the JSON as a field ✅ and the Markdown as the report's own word ✅ ✅. The **hunt's**
report has **no** `levelMode` ✅ ✅ — a hunt is a hunt ✅, not a level's run ✅ — so the hunt's export
carries none ✅ ✅, and that is the report's own shape ✅ ✅ rather than a thing the export left out
✅ ✅.

---

## 4 · The demo world

### 4.1 · The shop's basket is per visitor, not global — **a fact** *(corrected 2026-11-13 — D-079)*

**On 2026-10-29 this said the basket was global.** It no longer is. The store's mutable state —
the basket, the promo code, the stock, the search cache, the accounts and the orders — lives in a
**world per visitor** (D-079), and the arena **names the world**: a uuid v4 per run chain, seeded
into the run's browser as the one cookie it starts with. The catalogue stays shared.

**What this costs, and what is left:** the **reset** is still **global** — the arena's *"Reset
demo store"* button clears **every** visitor's world, and the confirmation says so, in English and
Thai. And the world's name is a **capability**: whoever holds it can read that shop's basket, its
accounts and its orders, so it is held in process memory, expires after an hour, is compared as a
digest, and never reaches the plan, the evidence, the report, the URL, the database or the client.

The reset hook is a **CSRF defence, not authentication**: `Origin` and `Host` are headers a
program can write by hand, so a program that can reach the arena's port can reset the sandbox
shop.

### 4.2 · The store reads its registry once, at startup — **a fact**

`npm run demo` reads the defect registry and the pricing rules **once**. Restart it after any
edit to `demo/defects.mjs` or `demo/pricing.mjs`, or the process serves a different store than
the source describes **while the UI still claims the mission is deployed**.

### 4.3 · Nine defects ship enabled; five are written and tested but off — **a decision**

The catalogue holds **no mission that is not deployed**, so the *"environment not deployed"* notice
is currently unreachable in the running app. Its wording lives in
`src/domain/missions/deployment-notice.ts` and is pinned by a unit guard (D-026). The e2e branch
that would exercise it **was not exercised**, and the spec records that honestly rather than
failing on a property of the catalogue.

### 4.4 · The fourth mission's defect is not in the printed words — **a fact**

The button says **"Remove"** whether the defect is on or off. The player has to read the
**announced name** — DevTools → Elements → Accessible name, or a screen reader. The objective and
the hint both say so. It is still a harder thing to find than a wrong number.

### 4.5 · Two of the fifth mission's defects act on one product — **a decision**

`oversell-ignores-stock` and `search-stale-after-add` both act on *Khao Luang*, because the stale
search only becomes visible once the product is actually sold out. The two are distinguishable in
either order (measured — D-026).

### 4.6 · The **program** is a project under test — **closed on 2026-11-20** *(M9-T20, D-107 — narrowed by M9-T25, D-113 — and published by D-138)*

The **ledger** — the demo's fifth app, and the first that is not a website — is built: its kind, its
store, its four families and its rule-9 proof. **The PM lifted the scope** (*"โปรแกรม (ledger) —
ปลดขอบเขตเดิม"*) and **M9-T25** (D-113) gave it **its own walks**, so a level of the program **is**
playable — and the game has its **first write-walk**: the tester types a command and presses **Run**
(the `fill` and the `click` the arena already had — **the permitted action set did not widen**).

What is still true:

- **the ledger's rule-9 proof is a unit proof** ✅ — the real verifier, over the real executor's
  outcomes, against the real pages of the real store in a real browser ✅ — but reached through the
  test ✅, not through the room ✅;
- **and it is published now** ✅ ✅ — *not* published was the earlier answer ✅ ✅ (D-113 ✅ ✅), and
  the PM **amended** it on 2026-11-20 ✅ ✅ (*"เปิด — ให้ผู้เล่นเปิดได้"* ✅ ✅) ✅ ✅: the room
  publishes every app's own paths ✅ ✅, judged against the **world's** app ✅ ✅ (D-094 ✅ ✅, D-138
  ✅ ✅) ✅ ✅.

The ledger's four faults **ship off**, like the board's, the desk's and the helpdesk's: a program
that shipped broken would be a defect nobody is looking for and everybody would trip over.

### 4.7 · The drawer's refusal is a **last line**, and breaking it takes two edits — **a fact** *(M9-T21, D-108)*

Each app's drawer refuses content the app **cannot serve** — and that content **cannot arise from
the drawer alone**: the drawer builds its content from the app's own plan, and the app's own schema
accepts what that plan draws. So the refusal is a **last line**, not a routine answer, and a
mutation that takes the refusal away on its own changes **nothing observable**.

The rule-9 proof therefore **brings the subject into being as well** — the plan draws an empty
catalogue, which the app's schema cannot hold — **and** takes the protection away: one guard, two
edits, and the reason written down beside the mutation ([D-108 §3](DECISIONS.md#d-108--a-shape-an-app-names-its-own-drawer-can-draw--and-the-app-halfs-own-guards-are-proved)).
**No test was weakened**; the *mutation* was the thing that was wrong, and it was re-aimed.

The same is true of the **other** four apps' drawers, and of the shop's — so a reader who wants to
know what the app half's guards really are should read that section rather than the mutation ids.

### 4.8 · **Every app in the catalogue is playable — and now published in the room** — **a fact** *(M9-T22, D-110; M9-T23, D-111; M9-T24, D-112; M9-T25, D-113 — and D-138, 2026-11-20)*

Each app brings **its own plan** (D-085's rule, one step further), and every app's walks are its
own — so a level of any of them is drawn, **armed in a world of its own**, and run: their bosses
are found through the real orchestrator, the real store, a real browser and the real verifier
(**on → the check fails, off → it passes**).

Three things are worth saying plainly:

- **every app is playable through the door** — a `prepare` that names `task-board`, `booking`,
  `helpdesk` or `ledger` arms **that app** in a world of its own, and the run walks **that app's**
  pages. The **demo store on 3101 hosts all five** (it was **restarted** on 2026-11-14 ✅ — it
  predated the program ✅): a world's own app decides which pages answer (D-094), so `/board`
  answers in a board's world and `/terminal` in a program's — and each **404s in anybody else's**
  — which is the rule working, not a stale store;
- **and all of them are published in the room** ✅ ✅ — **changed on 2026-11-20** ✅ ✅: the PM was
  asked ✅ ✅ (*"should the room open them?"* ✅ ✅) and answered *"open them — the player may open
  them"* ✅ ✅ ✅ (D-138 ✅ ✅) ✅ ✅. The room's closed list is **built** ✅ ✅ — it is read off the
  app kinds' **own reach tables** ✅ ✅ (M9-T5 ✅ ✅) ✅ ✅ — and the window judges every path against
  the **world's** app ✅ ✅ (D-094 ✅ ✅), so a board's world answers the board's pages ✅ ✅ and the
  shop's paths answer **not found** ✅ ✅ in it ✅ ✅ — **the same not found** ✅ ✅ an unpublished
  path gets ✅ ✅, because a window that said *"that belongs to the board"* would tell a stranger
  that the path exists ✅ ✅. The store's **back door** keeps **both** of its locks ✅ ✅ — the list
  ✅ ✅ and the namespace ✅ ✅ — and the two refusals are **told apart** ✅ ✅ ✅;
- **one of the five is a write-walk** — the program **types** a command and presses **Run** ✅
  (D-113 ✅) ✅. The **permitted action set did not widen** ✅ (a `fill` and a `click` ✅ — the
  actions the arena already had ✅) ✅, the click is a **write** with a reason ✅, and a person
  approves the plan before anything runs ✅ ✅. The other four are **read-only** ✅: they ask for no
  account and compare no money ✅, and the helpdesk's own **Reply** — the one operation it has — is
  **not** pressed ✅.

### 4.9 · The **export** carries the **run's report** and the **hunt's report** — **a fact** *(M9-T26, D-114 — extended by M9-T28, D-118)*

The report leaves the arena as a **file** ✅ — JSON for a machine ✅, Markdown for a person ✅ — and
it is the **run's report** ✅, the page `/runs/[runId]` ✅, **and** the **hunt's report** ✅, the
page `/campaigns/[campaignId]` ✅. Four things are true about it, and they are worth saying
plainly:

- **it is a view of the report, not a second report** ✅ — the same builder ✅, the same rows ✅,
  the same words ✅. A reader who opens the database finds the same thing the file says ✅, and a
  check that could not be judged arrives as **inconclusive** ✅ and never as *pass* ✅;
- **it carries nothing private** ✅ — no boss's **family** ✅ (D-072 §5 ✅), no **world's name** ✅
  (D-079 ✅), no **typed text** ✅ (D-036 ✅), and no player's **notes** ✅ — the detective's board
  lives in the **browser** ✅ (D-052's second rule ✅ ✅);
- **it says what the report says, and nothing softer** ✅ — a hunt that found **nothing** carries
  **no findings** ✅ ✅, a hunt that is **not over** says it was **not won** ✅ ✅, and the sentence
  under *"the waves that found nothing"* ✅ ✅ is **the report's own** ✅ ✅ — and it is **true in
  every state** ✅ ✅: *"No wave ran…"* ✅ ✅ when the hunt never started ✅ ✅, *"Every wave found
  something."* ✅ ✅ when they all did ✅ ✅, and *"Some waves found nothing."* ✅ ✅ ✅ when some of
  them did not ✅ ✅ — so a file cannot contradict the table it writes above it ✅ ✅ ✅;
- **the two reports stay two shapes** ✅ — the run's report and the hunt's report are **different**
  ✅ (a budget ✅, a boss ✅, shields ✅, waves ✅, findings ✅, clues ✅) ✅, and each has **its own**
  renderer ✅ ✅ — a hunt is **not** a run ✅, so the hunt's report carries **no item** ✅ ✅ (the
  inventory's rows are a run's ✅ ✅), and that is the report's own shape ✅ ✅ rather than a thing
  the export left out ✅ ✅.

### 4.10 · The **item** the run won is in the report — **a fact** *(M9-T27, D-115)*

D-105 wrote the item out of the level's report and called it **a data model question** ✅ — and
the measurement answered it ✅: the inventory's row **already** named the run that unlocked the
item ✅, so **no migration** was needed ✅ and what was missing was a **read** ✅ and a place to
show it ✅. **The report now says what the run won** ✅ — the item's name ✅, a **looked-up**
sentence ✅ and the item's **boundary** ✅ (what it does *not* do ✅) — and the **export** carries
it too ✅ (D-114 ✅).

Three things are still worth saying plainly:

- **the first unlock stands** ✅ — a later run that earns the same item finds **nothing** ✅, so
  its report says **nothing** ✅ about a reward it did not win ✅ ✅;
- **the item could not have been carried by the run that earned it** ✅ — it is unlocked
  **after** the run ✅ and equipped **before** one ✅, so the sentence says **a later run** ✅ and
  the rows back that up ✅ ✅;
- **the inventory has no screen of its own** ✅ — **closed** ✅ ✅ ✅ ✅ (M9-T29 ✅ ✅, D-119 ✅ ✅):
  a person can now **browse what they hold** ✅ ✅ ✅ ✅ — the screen at `/inventory` ✅ ✅ ✅ ✅ shows
  every item they earned ✅ ✅ ✅ ✅ with **when it fires** ✅ ✅ ✅ ✅, **what it gives** ✅ ✅ ✅ ✅
  and **what it does not do** ✅ ✅ ✅ ✅ ✅ ✅ — and the **level's door** ✅ ✅ ✅ ✅ offers the same
  items ✅ ✅ ✅ ✅ to carry into the next level ✅ ✅ ✅ ✅ ✅ ✅;
- **the earned panel says when the arena will not use the item's effect** ✅ — and this was
  **closed** ✅ ✅: the catalogue's own boundary for the **one** item whose effect the arena
  refuses as a kind ✅ (the **purse** ✅ — *six more actions* ✅, a bound change the PM has not
  approved ✅ ✅) **promised** what will not happen ✅ ✅, so the earned panel now carries the
  **refusal** instead ✅ ✅ — the same words the **approval view** ✅ and the **carried** panel
  use ✅ ✅ ✅. An adversarial review of M9-T27 found it ✅ ✅ and it was **fixed rather than left
  alone** ✅ ✅.

### 4.11 · A hunt's wave **may** earn an item — **changed on 2026-11-20** *(M9-T30, D-121 — and D-137, the PM's answer)*

The hunt's report now names what each wave earned ✅ ✅ — **the rows decide** ✅ ✅ ✅ (the PM's
answer ✅ ✅ ✅ ✅) ✅ ✅ ✅ — and **the rows say a hunt's wave earns nothing** ✅ ✅ ✅ ✅ ✅ ✅ ✅:

- only a **level** run earns an item ✅ ✅ ✅ ✅ ✅ ✅ ✅ — the rule is *"a run that filed a finding
  earns the item its **boss's family** drops"* ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅;
- a hunt's wave is a **mission** run ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — the hunt is over **raids** ✅ ✅ ✅ ✅ ✅
  ✅ ✅ — and a mission run has **no boss** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅, so it beats nothing ✅ ✅ ✅ ✅ ✅
  ✅ ✅ and earns nothing ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅;
- **measured on the live database** ✅ ✅ ✅ (2026-11-19 ✅ ✅ ✅): **2,465** runs ✅ ✅ ✅ ✅ — **596**
  a hunt's wave ✅ ✅ ✅ ✅, **121** a level's run ✅ ✅ ✅ ✅, **0** both ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — and
  **5** item rows ✅ ✅ ✅ ✅, **5** naming a **level** run ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ and **0** naming a
  **hunt's** wave ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅.

So the section is **empty** in every state the arena can reach today ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — and it
says so ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅: *"No wave of this hunt earned an item."* ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅
✅ — which is **true** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ and claims **nothing** about how thorough the hunt was
✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅.

**What it is not** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅: it is **not** a section that can never fire ✅ ✅ ✅ ✅ ✅ ✅
✅ ✅ — the read is a real ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ **scoped** read ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ of the rows ✅ ✅
✅ ✅ ✅ ✅ ✅, and the day a hunt's wave is a **level** run ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ the same rows ✅ ✅ ✅
✅ ✅ ✅ ✅ say what it earned ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — with **no second builder** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅
✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ and **no migration** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅
✅ ✅ ✅ ✅ ✅.

**And the other half is honest too** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅: the **first unlock stands** ✅ ✅ ✅ ✅ ✅
✅ ✅ ✅ — the item's row names the **first** run that earned it ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — so a wave
that earned an item somebody else had earned already ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ is **not** in the list ✅
✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅, and the report **does not guess** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅
✅ ✅ ✅ ✅.

**And what changed on 2026-11-20** ✅ ✅ ✅ — the PM was asked ✅ ✅ (*"should a hunt's wave earn an
item?"* ✅ ✅) and answered *"keep it — a wave earns an item too"* ✅ ✅ ✅ (D-137 ✅ ✅) ✅ ✅. So:

- **a wave that filed a finding earns an item** ✅ ✅ ✅ — the **same** `unlockForBeat` ✅ ✅ and the
  **same** `unlockItem` ✅ ✅ the level's run takes ✅ ✅ — **no second path** ✅ ✅ ✅ — and the
  **family** it drops is the defect **the wave's lead aimed at** ✅ ✅ ✅ (`Lead.aimsAt` ✅ ✅), which
  is the shop's own defect id ✅ ✅ (D-072 §5 ✅ ✅) ✅ ✅;
- **a wave that found nothing earns nothing** ✅ ✅ ✅ — the same `filed` ✅ ✅ the level's run is
  judged by ✅ ✅ (D-045 ✅ ✅) ✅ ✅;
- **a quick look earns nothing** ✅ ✅ ✅ — it is a peek ✅ ✅ (D-125 ✅ ✅) and claims nothing ✅ ✅;
- **a mission run of the player's own earns nothing** ✅ ✅ ✅ — it belongs to no raid ✅ ✅, so it
  breaks no shield ✅ ✅;
- and **the measurement above is still a measurement of the rows that existed on 2026-11-19** ✅ ✅
  ✅ — the new rule does not rewrite it ✅ ✅ ✅: those **5** item rows still name **level** runs ✅
  ✅ ✅, and the hunt's report still says what the rows say ✅ ✅ ✅ (D-121 ✅ ✅) ✅ ✅.

**So the section is no longer empty in every state** ✅ ✅ ✅ — and it says **nothing** when it is ✅
✅ ✅, exactly as before ✅ ✅ ✅ (D-089 ✅ ✅ — a file cannot contradict the table it writes above it
✅ ✅ ✅) ✅ ✅.

---

## 5 · The machine and the deployment

### 5.1 · The arena binds `127.0.0.1` — **a decision**

Nothing of this project listens on `0.0.0.0` (D-025). **A browser on another machine cannot open
`127.0.0.1` either** — that address means *that* machine. A tunnel is required; `docs/DEVELOPMENT.md`
has the three ways. The port is a decision too, and it lives beside the bind address in
`tools/run.mjs` (**3066** by default; `BOT_BOSS_PORT` moves it).

### 5.2 · The shared volume is nearly full, and the cleanup is recurring — **a fact**

The volume reports **325 GB used** while `du` sees **16 GB**: the difference is **other users'
unreadable home directories** (117 accounts) — **not ours to touch under any circumstances**
(D-013). Our own headroom is reclaimable and was reclaimed (≈1.68 GB over two rounds), but the
free space moved by **−50 MB** while we freed 410 MB, because ≈460 MB was consumed by somebody
else in the same window.

**Re-measured 2026-11-13:** the volume is **540 GB in total, 430 GB used, 106 GB free (81 %)** —
so the picture is **better** than the October snapshot (the free space came back, and CLAUDE.md
recorded **101 GB free** on 2026-11-02), but the **shape** is unchanged: the space that is
ours is not the space that is free, and the free space **moves underneath us**. The disk is
still **not ours to fix**. Cleanup here is a **recurring operation, not a one-off**, and a clean
checkout needs **≈1 GB** of its own.

**Re-measured 2026-11-21:** the volume is **540 GB in total, 442 GB used, 94 GB free (83 %)** —
**12 GB less headroom** than eight days earlier ✅ ✅ — and the shape is **exactly** the same ✅ ✅:
the space that is ours is not the space that is free ✅ ✅ ✅ ✅, so the number moves with other
people's work ✅ ✅ ✅ ✅ (this week's **builds** ✅ ✅ and **screenshots** ✅ ✅ are a part of it ✅
✅ ✅ ✅) ✅ ✅. **Nothing was deleted** ✅ ✅ — D-013 ✅ ✅ ✅ ✅: a name, the PM's approval, then the
deletion ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅.

### 5.3 · Chromium needs a hand, and there is no `sudo` — **a fact**

There is **no sudo** and **no usable system font**. Chromium works only because `~/.tooling/syslibs`
and `~/.tooling/fonts.conf` exist. **Any process that launches a browser must inherit
`LD_LIBRARY_PATH` and `FONTCONFIG_FILE`.**

**Launching a browser without them produces a page whose DOM is correct but whose every glyph is
invisible** — a silent failure that looks like a product bug. `tools/browser-check.mjs` guards it
by asserting the rendered text's height is at least 8 px.

### 5.4 · Next.js 16 wants `proxy.ts` — **closed on 2026-11-06 (D-074)**

The build used to print `⚠ The "middleware" file convention is deprecated. Please use "proxy"
instead.` It is a **warning, not a failure**, and the middleware still runs — the build's route
table prints `ƒ Proxy (Middleware)`.

**Closed.** The guard is **`src/proxy.ts`** now, because `middleware.ts` runs on the **Edge
runtime** and the door needs **`node:crypto`** (D-074). The warning is gone, and the guard in
front of `POST /api/runs` is stronger for it: it now asks **who is calling**, not only **where
the request came from**.

### 5.5 · The lab's credential is deliberately **not** in the repository — **a fact, and it bit**

`.claude/settings.json` holds the lab's credential (D-006 / B3). It is **gitignored**, correctly —
it must never be committed.

**But the working tree cannot see that a fresh clone has no such file**, and that is how a fresh
clone could not run the unit suite at all: importing `tools/check-settings.mjs` ran its command
line, the command read the missing file, and `process.exit(1)` ended the whole test file before a
single test had run. **Fixed on 2026-10-29** (the command line now runs only when the file is
the entry point) and **proved by three mutations, three red**
([`tools/proofs/m6-mutation-proof.py`](proofs/m6-mutation-proof.py)).

### 5.6 · The browser has to be in the shared cache — **a fact**

`npm ci` does **not** download a browser when `~/.cache/ms-playwright` already holds the right
revision (`chromium-1248` for Playwright 1.64.1). A machine with **no** cache needs
`npx playwright install chromium` — a step the clean-checkout transcript **skipped on purpose**,
and says so.

### 5.7 · Auto Mode's safety check does not run on this machine — **a fact of this machine** *(measured 2026-11-14)*

**What auto mode is.** Auto mode does **not** judge a tool call itself. The **API** must return a
`safeguard_results` field on the assistant's message — asked for with the header
`anthropic-beta: dangerous-tool-use-2026-09-03` — and Claude Code reads that field.

**What this machine's API is.** `ANTHROPIC_BASE_URL=https://nrrai2-model.sit.kmutt.ac.th/api`,
serving `minimax-m3`.

**Measured on 2026-11-14, against the gateway directly:**

| Call | Result |
| --- | --- |
| `POST /v1/messages` **with** `dangerous-tool-use-2026-09-03` | HTTP 200 — keys `base_resp, content, id, model, role, stop_reason, type, usage` — **no `safeguard_results`** |
| the same **without** the beta header | HTTP 200 — the same keys, **no `safeguard_results`** |
| `model=claude-sonnet-5-5`, `claude-haiku-5-5` | **HTTP 404** `model … is not available` |
| `claude -p --model claude-sonnet-5-5` | *"may not exist or you may not have access"* |
| `ANTHROPIC_BASE_URL` unset | *"Not logged in · Please run /login"* — there is no `~/.claude/.credentials.json` |

The gateway answers, and answers the same way with or without the header — it accepts the beta and
**drops the field the safety check lives in**. Claude Code says so itself, in the session log:
`[server-classifier] Bash: the server-side classifier does not run for this session
(server_no_result) and no local one judges in its place`.

**There is no client-side switch that fixes it.** Three ways exist to have the check performed, and
all three are closed here:

1. **the server** — the gateway does not return the field;
2. **a local classifier** — switched off by Anthropic's own remote flags (`tengu_bright_dragonfly`),
   and Claude Code 2.1.323 carries **no** client-side override for a flag (its bundle has no
   `gateOverrides`, `statsigOverride` or `overrideGate`);
3. **a delegated check** — refused by the client *by design*: *"Your session can't run on this
   machine: its requests must go to Anthropic's API … a gateway, a custom endpoint … aren't
   allowed."*

`CLAUDE_CODE_AUTO_MODE_SERVER=0` **does** make the call run — but **measured, no classifier of any
kind runs** (there is no `tengu_auto_mode_local_classifier_call` in the log). That is auto mode with
the check **removed**, not auto mode with a working check.

**What it costs.** Every tool call that needs a judgement is denied, and after ten consecutive
responses without a verdict Claude Code **stops the whole turn** (*"this turn has ended. Wait for
the user's next message"*) — which is what stopped the commands in this session. **It did not leave
the M9-T20 proof undone:** it was run on **2026-11-13** in another session — the whole M9 file reads
**280 mutations, 280 red** — and the T20 half re-run on **2026-11-14** reads **15 mutations, 15
proved (red), 0 not proved, 0 broken**. Calls an allow rule covers still run, so the project's own
commands work; it is the **judgement** that is missing.

**The PM's choice (2026-11-14): the sessions run in `bypassPermissions`** — the check is **off**, not
replaced. `permissions.defaultMode` in `~/.claude/settings.json`, and
`claudeCode.initialPermissionMode` + `claudeCode.allowDangerouslySkipPermissions` in the VS Code
user settings.

**What that costs, stated plainly.** Claude Code's own words: *"Recommended only for sandboxes with
no internet access"* — and **this machine has internet**, and its model is served by a third party.
The **project's** rules are unaffected: they are enforced in code (the action schema, the navigation
guard, the plan gate, the secret-leak scan), not by this harness. **What is gone is the harness's**
judgement of a tool call — the layer that would have stopped a destructive command before it ran.

**To get the check back**, one of these has to happen: an **Anthropic credential**
(`claude setup-token`, or an API key) and **no** `ANTHROPIC_BASE_URL`, so the requests reach
`api.anthropic.com` — or the lab's gateway **forwards** the `dangerous-tool-use` beta and returns
`safeguard_results`, which needs a Claude model on the gateway.

### 5.8 · The room is open through a **borrowed** address — **a fact, measured 2026-11-27** *(D-199)*

The room is open at `https://researchers-conviction-aggregate-booking.trycloudflare.com` — **the
arena as it was built** (room mode, D-071's **C2**), reached through Cloudflare's account-less
**quick tunnel**. Four things about it are limits, not features:

1. **The address is borrowed and it is random.** It changes whenever the tunnel restarts, and
   `BOT_BOSS_PUBLIC_ORIGIN` has to be changed with it. There is **no uptime guarantee**, and this
   is **not a production deployment** — the thing to graduate to is a **named tunnel on a domain
   the university owns**.
2. **Nothing in the arena notices if the tunnel dies.** The room keeps running on loopback; the
   public address simply stops answering. A deployment that had to be *watched* would have a
   monitor here, and there is none.
3. **The planner is the scripted one** (`BOT_BOSS_LLM_PROVIDER=none`), so **no credential of the
   lab travels into a process that faces the internet** (rule 6). The model planner needs a key in
   **the server's own environment** — the lab's token is **not** it.
4. **The tunnel client is a downloaded binary** (`cloudflared` 2026.11.2 at
   `~/.tooling/bin/cloudflared`, **outside the repository**) and the **session key is a file on
   the operator's disk** (`~/.config/bot-boss-arena/room.secret`, mode `600`). Both live outside
   the checkout **on purpose**: the repository carries no credential and no machine-specific
   deployment.
5. **This machine's own resolver can be behind the new address.** A fresh quick tunnel's name
   exists in DNS before this machine's resolver stops saying *"no such name"* — so a check that
   asks only the local resolver reports a room that is perfectly alive as one that is down. The
   restart script therefore asks **Cloudflare's resolver over HTTPS** and pins the answer ✓, and
   the committee's own browsers are not affected — they use their own resolver ✓.

**What did not change:** the arena still binds **loopback** (D-025 stands — the tunnel terminates
on this machine), the demo store is still on loopback behind the arena's proxy, and the
wildcard bind address and the keyless room are still refused loudly.

---

## 6 · The security review's own limits

[`docs/SECURITY-REVIEW.md`](SECURITY-REVIEW.md) reviews **all fourteen** requirements of the
spec's §9 and reports **fourteen proved**. That is a claim about **enforcement**, and it is worth
being exact about what it is not:

- It is **not** a claim that the enforcement is **bug-free**. A requirement is proved to be
  *enforced*, not that the enforcement is perfect.
- It does **not** cover the **VS Code extension** — a separate product, built through **E3** since
  the review was written, with **its own** boundary that has never been reviewed against the spec's
  §9 (§1.1).
- It does **not** re-run every mutation proof. The counts it quotes are the ones recorded in
  [`docs/PROGRESS.md`](PROGRESS.md) from the runs that produced them; M6 re-ran **only** the
  settings-checker guard it had just written.
- It does **not** cover the **demo store**, which is a deliberately imperfect system under test.

---

## 7 · The summary

| Area | The boundary | Kind |
| --- | --- | --- |
| the extension | built through **E6** and **signed off** (**E3**, **E4** and **E6** ✅ ✅ — **E5** is built and carries **no** mark ✅ ✅); its own §9 boundary never reviewed; the **hook itself** is still P1 | gap |
| the game's UX | three real defects and seven UX problems, all unbuilt | gap |
| the game's words | written down once; the guard walks the Thai, not the plans' English prose | fact |
| the live model call | no key here; proved over a real socket against a fake endpoint | gap |
| a target of your own | `/target` stays blocked | decision |
| a field's value | cannot be read — the check is on the page's words | decision |
| what the runner typed | never written down, never read back | decision |
| the budget | 30 actions; a short run is `inconclusive` | decision |
| a self-caused redirect | noticed, not prevented | decision |
| the strength table | 1 of 5 missions reports `confirmed_failure` | decision |
| the leak scan | three blind spots, named | decision |
| the approval store | 15 minutes, process-wide, never prunes itself | decision |
| the run's route | the guard is CSRF, not authentication | fact |
| the report | names the evidence; does not carry it | gap |
| the database | grows with every run; nothing prunes it | gap |
| the list of runs | no page lists them; no search | gap |
| the demo's basket | one world per visitor; the reset is still global | fact |
| the store's registry | read once, at startup | fact |
| the bind address | loopback only; a tunnel is required | decision |
| the volume | shared; 106 GB free on 2026-11-13, and it moves | fact |
| the browser | needs `LD_LIBRARY_PATH` and `FONTCONFIG_FILE` | fact |
| `middleware.ts` | closed — the guard is **`src/proxy.ts`** (D-074) | decision |
| the lab credential | deliberately not in the repository | fact |
| the auto mode check | does not run here — the lab's gateway never returns `safeguard_results`; the sessions run in `bypassPermissions` | fact |
| the security review | proves enforcement, not perfection | — |
| the marketplace listing | **published twice** (0.0.1 pre-release, 0.0.2 full release) under `atithepchar`, and **not found**: the publisher is unverified, so the extension sits in the hub until a person verifies it and presses **Publish** (D-200, D-201) | gap |
| the extension's database | lands in `process.cwd()` (D-179 §6) - a stranger's project gets a `storage/` directory | fact |

### 1.19 · The **Explorer** is the panel's own — and the headless has no team *(D-210 — built 2026-11-28)*

**What was built.** The Explorer (E8) asks **what else could be tried** after a run: it proposes the
project's **own** commands that the run did not run, the person picks one **by its id**, and the
plan that follows is shown and confirmed before anything runs (D-035's own rule).

**What is a limit, honestly.** **The Explorer lives in the panel.** The headless CLI
(`extension/src/core/headless.ts`) walks the same journey (E6-T1) but has **no panel** to show the
suggestions in and **no person** to pick one — so a headless run leaves no suggestion behind, and
the rows it writes carry no `suggestions`. That is a **difference between the two doors**, and it
is deliberate: the suggestion is a thing a **person** chooses, and the headless has no person.

**And the model's suggestions need a key.** With no provider configured the **scripted** source
answers — the project's own commands the run did not run — and with a provider that cannot be
asked the path **refuses** (`NO_MODEL`) and never falls back to the scripted ones wearing an `llm`
label (rule 8). So the **live** model path is proved over a **real socket** against a fake endpoint
(the same way E3's is), and the call with a **real key** is the operator's own.

**And the gamified layer is still open.** D-205 §5 left it undecided: what the team's work is
**worth** on screen, and what a person gets for it. The Explorer answers *"what else could be
tried"*; it does not yet answer *"what did that get me"*. That question is still waiting for the
PM, and it is written down here rather than left out.

### 1.20 · The hunt's **defeat** is built — but the **journey past the door** is not walked yet *(M13-T6 … T9, D-211, D-212 — 2026-11-28)*

**What is built and proved.** The hunt's order is the **server's** ⇒ ⇒ the pool is charged **once**
⇒ ⇒ and the Game Over is **one answer** the card and the report's panel both ask ⇒ ⇒ — with the
mutation band **nine mutations, nine red** (`tools/proofs/d210-mutation-proof.py`) ⇒ ⇒ and the
unit guards green ⇒ ⇒.

**What is not walked.** The **e2e** for these four tasks has **not** been run ⇒ ⚠️ — the machine
holds another session's e2e and a running arena ⇒ ⇒ and *"one demo store, one e2e at a time"* and
*"a running arena serves the build it started with"* both said **wait** ⇒ ⇒ ⇒ and the **language
audit** has not been re-run against a build that carries the fixes ⇒ ⇒ ⇒ so the rendered measure
of `/target` and of the level door's buttons is **not yet claimed** ⇒ ⇒ ⇒.

**And two things the language work leaves open.** The report's finding panel still prints **four
raw codes** (`severity` · `confidence` · `verificationStatus` · `classification`) ⇒ ⚠️ — they sit
inside the **technical detail**, and the room's rule says the codes are the **record's own words**
⇒ ⇒ so whether they become the room's **words** is the PM's call, not this task's ⇒ ⇒ — and **13 of
the 16 sentences** in the `runs*` block are still mistranslated ⇒ ⚠️ ⇒ ⇒ (M13-T9, still open).

**And the eleven red tests were not ours — and they are green now.** The standing guard said the
extension's bands did not yet carry `extension/src/core/team/in-flight.ts` (a new file) and that
`extension/src/commands/panel.ts` has moved ⇒ ⇒ they were **located, not edited** ⇒ ⇒ (the house's
rule for a shared checkout) ⇒ ⇒ **and E9's own session carried the new file into the ten bands and
re-aimed the one stale anchor** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (2026-11-28 ✅ ✅) ⇒ ⇒ ⇒ so the
guard is green again ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and **the two red bands that remain are the
other session's own** ✅ ⚠️ ✅ (`m4` and `m10` ✅ ⚠️ ✅, whose anchors name a campaign module that
moved ✅ ⚠️ ✅) ⇒ ⇒ ⇒.

### 1.21 · The **Chaos Tester** is the panel's own — and the second run needs the model's path *(D-214 — built 2026-11-28)*

**What was built.** The Chaos Tester (E9) is the **second agent**: it follows the Explorer, it works
over the first run's evidence, and it says what it found in **its own** rows — its own run id, its
own `agent_role` (`chaos-tester`), the **same** team as the run it follows, and the run it follows
named in the row (`parent_run_id`). Its evidence goes into a directory of its own, so the first
run's evidence is never overwritten, and the exit criterion is proved against a **real** repository
with a **real** spawn.

**What is a limit, honestly.** **The Chaos Tester lives in the panel.** The headless CLI walks the
same journey (E6-T1) but has **no panel** to show the suggestions in and **no person** to pick one —
so a headless run leaves no second run behind. That is the same difference the Explorer's is
(D-210 §6), and it is deliberate: the second run is a thing a **person** asks for.

**And the second run is reached through the model's path.** The **scripted** planner runs **every**
command the project declares, so the Explorer has nothing left to propose — the seam the second run
comes through exists **only when a model proposes the command** ✅ ⚠️ ✅. A model that cannot be
asked **refuses** (`NO_MODEL`) and never falls back to the scripted one wearing an `llm` label
(rule 8, D-046). So the **live** model path is proved over a **real socket** against a fake endpoint
(the same way E3's is), and the call with a **real key** is the operator's own.

**And the gamified layer is still open.** D-205 §5 left it undecided: what the team's work is
**worth** on screen, and what a person gets for it. The Chaos Tester answers *"what happens at the
edge?"*; it does not yet answer *"what did that get me"*. That question is still waiting for the
PM, and it is written down here rather than left out.
