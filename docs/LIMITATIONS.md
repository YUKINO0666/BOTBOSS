# What BOT BOSS ARENA cannot do

**The honest list.** M6-T4 — *"Document limitations honestly, including anything not achieved."*

**Date:** 2026-10-29 · **Covers:** the arena at `HEAD` (`bc7de5d`) plus the uncommitted work of this
milestone.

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

### 1.1 · The VS Code extension — **a gap**

The extension is a **separate product** (D-055, 2026-10-29) with its own spec
([`docs/EXTENSION_SPEC.md`](EXTENSION_SPEC.md)) and its own plan
([`docs/EXTENSION_PLAN.md`](EXTENSION_PLAN.md)). **Not one line of it is written.** It is **queued
behind** the arena's remaining work (D-058).

The extension's goals are **ranked by the importance of the objective, not by duration** (D-057):
🥇 nothing runs without a person saying yes · 🥈 nothing is claimed that was not verified ·
🥉 every claim carries its reason · 4 the change and the project are known · 5 the unknown stays
visible · 6 the core answers to callers outside the editor.

**The first honest release is E3, not E1** — the extension's own plan says so, because a release
that cannot show a reason is worse than no release.

### 1.2 · The game's UX work — **a gap**

[`docs/GAME.md`](GAME.md) §7–§8 is the PM's own critique of the game layer, written up with
evidence from four real screenshots: **7 UX problems** (§7.1–§7.7) and **3 real defects** found
while reading the code (§7.8) —

- the five **quick looks cannot be bought at all** (`findLead()` searches only `LEADS`),
- *Investigate this element* **always buys the first lead** in the market (`campaign-client.tsx`),
- the command area has **no confirmation step**.

**None of it is built.** The PM set this aside on 2026-10-29 to do the arena's back-office work
first; it is still waiting.

### 1.3 · The live model call — **a gap, and it may not be one**

There is **no API key in this environment**, so the **live** Anthropic call is **not proved**. The
model path is proved **over a real socket against a fake endpoint** — the request, the Zod schema,
the refusal and the redaction all run for real — but no real key has ever gone through this code
on this machine.

This is the reason the arena has **two planners** and **no fallback** between them (rule 8): the
`plannerMode` on every run says which one produced the plan, and a model path that cannot produce
a plan **refuses** (`NO_MODEL`) rather than quietly producing the scripted one and calling itself
`llm`.

### 1.4 · Testing a target of your own — **a decision**

`/target` renders its honest blocked state. Browsing arbitrary URLs is **the last feature to be
built** and stays disabled (D-005). The **navigation guard** for the demo store exists and is
proved; the guard for an *arbitrary* URL a person supplies does not.

### 1.5 · The PM's sign-off on M4 and M5 — **a gap**

Both milestones' own gates are met by the e2e, and both are built. **The PM's sign-off is not
recorded** — that is all that is missing, and it is not work; it is a decision.

---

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

### 2.7 · The evidence store is single-process — **a gap**

Two concurrent runs would each hold their own index and could **prune each other's files**. The
store is bounded at **100 MB for the whole store** and **10 MB for one run**, and the oldest run's
evidence goes first — but the *concurrency* is not solved.

### 2.8 · The approval names a plan; the browser never sends one — **a decision, with a cost**

The **server** keeps the prepared plan and the browser names it by id (D-044, PM-approved option
**A**), because a digest is a hash and not a secret — a client that could send the plan *and* the
digest could send a plan of its own making, and the approval would be a formality.

**The cost is server state:** a prepared plan waits **15 minutes** for its approval, the store is
process-wide, and **it never prunes itself**. Fine for one developer; not fine for a server with
many players.

### 2.9 · The route's guard is not authentication — **a fact, recorded on purpose**

`POST /api/runs` asks who is calling with a loopback-host check and a same-origin check. `Origin`
and `Host` are **headers a program can write by hand**, so a program that can reach the arena's
port can start a run. The demo store holds no secrets and no real money — the impact is a reset
shop and a test run against a shop. This is the same open question D-024 already raised.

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

### 3.3 · The report names the evidence; it does not carry it — **a gap**

The page lists the evidence's id, type, path and description, and the reader **opens the files**.
Nothing reads the evidence back into the report's text.

### 3.4 · The database is not bounded — **a gap**

The **evidence store** is bounded (100 MB / 10 MB). The **database grows with every run** and
**nothing prunes it**.

### 3.5 · The report is per-run, and there is no list of runs — **a gap**

There is no page that lists every run and no way to search the reports. The arena shows the run it
has just done, and the report lives at `/runs/[runId]`.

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

---

## 4 · The demo world

### 4.1 · One store serves all five missions, and its basket is global — **a fact**

The store is a single process with a single cart, a single set of accounts and a single order list.
A player who leaves a **฿2,000 basket** behind and then opens `m1-price-check` will find the
shipping defect **invisible** — over the free-shipping threshold there is no ฿50 to omit.

The arena's **Reset demo store** button clears it (D-024). It is a **CSRF defence, not
authentication**: `Origin` and `Host` are headers a program can write by hand, so a program that
can reach the arena's port can reset the sandbox shop.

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

**The disk is not ours to fix.** Cleanup here is a **recurring operation, not a one-off**, and a
clean checkout needs **≈1 GB** of its own.

### 5.3 · Chromium needs a hand, and there is no `sudo` — **a fact**

There is **no sudo** and **no usable system font**. Chromium works only because `~/.tooling/syslibs`
and `~/.tooling/fonts.conf` exist. **Any process that launches a browser must inherit
`LD_LIBRARY_PATH` and `FONTCONFIG_FILE`.**

**Launching a browser without them produces a page whose DOM is correct but whose every glyph is
invisible** — a silent failure that looks like a product bug. `tools/browser-check.mjs` guards it
by asserting the rendered text's height is at least 8 px.

### 5.4 · Next.js 16 wants `proxy.ts`, this project has `middleware.ts` — **a gap**

The build prints `⚠ The "middleware" file convention is deprecated. Please use "proxy" instead.`
It is a **warning, not a failure**, and the middleware still runs — the build's route table prints
`ƒ Proxy (Middleware)`.

Changing it would touch the request guard — **the same-origin check in front of
`POST /api/runs`** — for a message from a framework. That is not a trade a stabilisation
milestone makes on its own.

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

---

## 6 · The security review's own limits

[`docs/SECURITY-REVIEW.md`](SECURITY-REVIEW.md) reviews **all fourteen** requirements of the
spec's §9 and reports **fourteen proved**. That is a claim about **enforcement**, and it is worth
being exact about what it is not:

- It is **not** a claim that the enforcement is **bug-free**. A requirement is proved to be
  *enforced*, not that the enforcement is perfect.
- It does **not** cover the **VS Code extension** — a separate product, not built (§1.1).
- It does **not** re-run every mutation proof. The counts it quotes are the ones recorded in
  [`docs/PROGRESS.md`](PROGRESS.md) from the runs that produced them; M6 re-ran **only** the
  settings-checker guard it had just written.
- It does **not** cover the **demo store**, which is a deliberately imperfect system under test.

---

## 7 · The summary

| Area | The boundary | Kind |
| --- | --- | --- |
| the extension | not built; queued behind the arena | gap |
| the game's UX | three real defects and seven UX problems, all unbuilt | gap |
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
| the demo's basket | global; reset it or the defect hides | fact |
| the store's registry | read once, at startup | fact |
| the bind address | loopback only; a tunnel is required | decision |
| the volume | shared, nearly full, recurring cleanup | fact |
| the browser | needs `LD_LIBRARY_PATH` and `FONTCONFIG_FILE` | fact |
| `middleware.ts` | deprecated by Next 16; it still runs | gap |
| the lab credential | deliberately not in the repository | fact |
| the security review | proves enforcement, not perfection | — |
