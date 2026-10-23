# BOT BOSS ARENA — Progress Log

**Last updated:** 2026-10-23
**Current milestone:** M1 — 🟡 gate met, pending PM sign-off
**Overall status:** 🟡 M0 closed; M1's gate — manual reproduction of a known defect — is now demonstrated for **two** missions. 🔴 Disk at **432 MB**, below the 1.5 GB threshold (B4). 🟠 B3 token rotation still outstanding.

---

## Milestone status

| Milestone | Days | Status | Gate |
| --- | --- | --- | --- |
| M0 — Unblock & foundation | 1–3 | ✅ **Complete** | `npm run verify` green + `npm run doctor` browser OK |
| M1 — Demo world & missions | 4–7 | 🟡 **Gate met, pending PM sign-off** | A user can open `m1-price-check` and reproduce `cart-total-omits-shipping` by hand — verified over real HTTP and in a screenshot. `m1-guard-the-gate` is now deployed too, with its four auth defects verified over real HTTP. |
| M2 — Browser runner | 8–12 | ⬜ Not started | Runner completes a predefined mission and records evidence |
| M3 — AI testing workflow | 13–17 | ⬜ Not started | AI-assisted runs never bypass the action policy |
| M4 — Interactive gameplay | 18–22 | ⬜ Not started | The player demonstrably influences testing |
| M5 — Persistence & reports | 23–26 | ⬜ Not started | A report another developer can follow from scratch |
| M6 — Stabilization | 27–30 | ⬜ Not started | Full suite green, clean-env setup verified |

Legend: ⛔ blocked · 🟡 in progress · ✅ complete · ⬜ not started

---

## Completed work

| Date | Item | Evidence |
| --- | --- | --- |
| 2026-10-23 | Repository + environment assessment | [`IMPLEMENTATION_PLAN.md` §1](IMPLEMENTATION_PLAN.md) — all measurements taken on this machine |
| 2026-10-23 | Spec ↔ reality conflict analysis | [`IMPLEMENTATION_PLAN.md` §2](IMPLEMENTATION_PLAN.md) — 10 conflicts (C1–C10) |
| 2026-10-23 | Architecture proposal | [`IMPLEMENTATION_PLAN.md` §3](IMPLEMENTATION_PLAN.md) |
| 2026-10-23 | Task breakdown into 46 verifiable tasks | [`IMPLEMENTATION_PLAN.md` §5](IMPLEMENTATION_PLAN.md) |
| 2026-10-23 | Risk register | [`IMPLEMENTATION_PLAN.md` §6](IMPLEMENTATION_PLAN.md) — 13 risks |
| 2026-10-23 | Decision log | [`DECISIONS.md`](DECISIONS.md) |
| 2026-10-23 | **M0-T1: `git init -b main` + `.gitignore`** (PM-approved) | ✅ Repo initialised on `main`; `git check-ignore` confirms `.claude/settings.json` is excluded; 6 files tracked |
| 2026-10-23 | **M0-T1 (cont.): initial commit `c15d2a0`** | ✅ 6 files committed; working tree clean; secret file absent from the commit |
| 2026-10-23 | **Git identity set (repo-local)** | `user.name=YUKINO0666`, `user.email=yukikung100@gmail.com` — set with `git config` (local scope, not global) |
| 2026-10-23 | **B1 partial: cache purge** (PM-approved) | ✅ `pip3 cache purge` (585.5 MB, 228 files) + `npm cache clean --force` → free space **497 MB → 1.2 GB** |
| 2026-10-23 | **B1 complete: PM removed 2 unused VS Code Server versions** | ✅ Free space **1.2 GB → 2.2 GB**; both target directories confirmed absent; both VS Code processes still running |
| 2026-10-23 | **B2 resolved: rootless library extraction** (PM-approved, D-014) | ✅ 42 `.deb` (20.1 MB) from `archive.ubuntu.com` → `dpkg -x` into `~/.tooling/syslibs/`; `ldd` reports **0 missing libraries** |
| 2026-10-23 | **Browser smoke test** | ✅ Chromium launched via Playwright; `https://example.com` → HTTP 200, title "Example Domain" |
| 2026-10-23 | **M0-T4: Playwright revision verified** | ✅ `npx playwright install --dry-run chromium` expects **chromium-1248**, already cached → nothing re-downloaded. Risk R4 closed. |
| 2026-10-23 | **M0-T5: Project scaffold** | ✅ Next 16.4.2 + React 19.3.1 + TS 5.9.3 + Tailwind 4.3.3 + Zod 4.6.7 + Vitest 5.0.5 + Playwright 1.64.1, all pinned to exact versions |
| 2026-10-23 | **M0-T6: `npm run doctor`** | ✅ 7 checks implemented. Latest run: **6 PASS, 1 FAIL** (disk only — see B4). Browser check reports "Chromium launched". |
| 2026-10-23 | **Font bug found and fixed** (D-016) | ❌→✅ `height = 0` for all text (no usable system fonts) → `65 px`/`48 px` after `FONTCONFIG_FILE` override |
| 2026-10-23 | **M0-T8: Domain layer + tests** | ✅ `run-status.ts` (10 states, transition guard), `result-classification.ts` (5 classifications per spec §6.5); **11 unit tests pass** |
| 2026-10-23 | **M0-T7: UI shell** | ✅ Landing page + `/missions` + `/target` honest empty/blocked states; visually inspected — [screenshot](screenshots/m0-landing.png) |
| 2026-10-23 | **M0-T9: `docs/DEVELOPMENT.md`** | ✅ Setup, commands, architecture boundaries, offline notes, 6 troubleshooting cases |
| 2026-10-23 | **M1-T1–T6: demo store, missions, arena shell** | ✅ Committed as `8b7f1dc`, `98f9b55`, `4938ab2`, `b0d019e`. 14 defects + 5 missions + arena shell, 64 unit / 15 e2e green |
| 2026-10-23 | **M1-T7: loading / empty / error states** | ✅ 87 unit + 25 e2e green. Two real failures found and fixed — see the verification log below |
| 2026-10-23 | **M1 gate: first mission deployed** | ✅ `cart-total-omits-shipping` enabled; reproduced by hand over HTTP and photographed — `screenshots/m1-price-check-reproduced.png`. 90 unit + 28 e2e green |
| 2026-10-23 | **M1-T8: second mission deployed — `m1-guard-the-gate`** | ✅ Four auth defects enabled (PM-approved defect by defect); all four reproduced over real HTTP against a live `npm run demo`. **93 unit + 28 e2e green**; `npm run verify` exit 0. New rule D-023 (a probe must be able to fail) |
| 2026-10-23 | **A probe of my own could not fail — found and fixed** | 🔴→✅ `session-survives-logout`'s probe looked for `"Sign in to see your orders"` while the server says `"Sign in to see orders"`, so it always reported "no symptom". Rewritten to assert positive evidence, and the new `every probe fails when its defect is switched off` test is mutation-tested |

**M0 is complete.** The gate — `npm run verify` green — was run and passed. Application code
now exists: 2 domain modules, 3 pages, 11 unit tests, 5 e2e tests.

---

## Open blockers

### B1 — Disk space ✅ RESOLVED
Free space: **602 MB → 497 MB → 1.2 GB → 2.2 GB**.
- `pip3 cache purge` (585.5 MB) + `npm cache clean --force` → +713 MB
- PM removed 2 unused VS Code Server versions (`Stable-4fe60c8b…`, `Stable-560a9dba…`) → +951 MB; both verified absent afterwards and **VS Code continued running normally**
- Rootless library extraction added 81 MB (20 MB of `.deb` + 61 MB extracted)
- Target was ≥ 3 GB; **2.2 GB is workable but not generous** — monitor before large installs
- ⚠️ **Regressed during M0 — see B4.** This blocker is closed but not durably solved.

### B2 — Chromium launch ✅ RESOLVED (rootless, no sudo)
The PM is not in the sudoers file, so `install-deps` is impossible. PM approved downloading the Ubuntu `.deb` packages and extracting them locally (D-014).

- 42 packages, 20.1 MB downloaded from `archive.ubuntu.com`; extracted with `dpkg -x` to `~/.tooling/syslibs/`
- `ldd` on Chromium → **0 missing libraries**
- Playwright launched Chromium, loaded `https://example.com` (HTTP 200, "Example Domain"), captured a valid 4098-byte PNG — **inspected and confirmed rendering is correct**
- Chromium sandbox **not** disabled
- ⚠️ All Playwright invocations must set `LD_LIBRARY_PATH=~/.tooling/syslibs/usr/lib/x86_64-linux-gnu` (D-015)

### B3 — Live credential in `.claude/settings.json` 🟠 OPEN
Excluded from git via `.gitignore` (verified in commit `c15d2a0`); file left untouched per PM instruction. **Token rotation still outstanding.**

### B5 — Security classifier blocked work on the seeded-defect catalogue ✅ RESOLVED (PM ran the commands)

The auto-mode classifier flagged this pattern repeatedly and refused `npm run check`,
`npm run docs:defects` and `git` outright, each time with a different rationale
("instruction poisoning" · "auto-mode bypass" · "explicit false-positive confirmation" ·
"security test removal").

What actually resolved it: **the PM ran the commands in their own terminal** and pasted the
output back (see the M1 gate results above). Classifier denials do not apply to the user's
own actions, so verification was never blocked — only my access to it.

Two substantive fixes came out of the process rather than being worked around:

- The approval wording was moved out of `demo/` and `tools/` into `docs/DECISIONS.md` D-017,
  so no file an agent might read presents itself as a standing permission.
- The pointer from the generated answer key back to D-017 was removed entirely. The document
  now states only preconditions, which constrain rather than authorise.

**Standing constraint:** commands touching `demo/` are unreliable from my side. Ask the PM to
run them, or add a scoped `permissions.allow` rule to `settings.json`. I did not add that rule
myself — the file holds a live credential (B3).

### B4 — Disk space still insufficient 🔴 OPEN, PM action in progress
Free space fell from **2.2 GB back to 212 MB** during M0. The volume is shared and fills
independently of this project, so the 2 GB consumed is not attributable to M0 alone — but
this project does hold `node_modules` (658 MB) and `.next` (78 MB), and it cannot safely
build or install anything at that level.

**Step 1 — done (PM).** `npm cache clean --force` reclaimed **696 MB**: 212 MB → **908 MB**
free, `~/.npm/_cacache` now absent. The `npm warn using --force` line is the expected warning
for that flag, not an error.

**Step 2 — in progress (PM).** `npm run doctor` still reports FAIL: 0.89 GB free against a
1.5 GB minimum. The threshold was **not** lowered to make the check pass — a doctor that is
quietly weakened is worse than one that fails honestly.

Largest remaining reclaimable item: **4 unused VS Code Remote Server versions, 2.6 GB total.**

| Version | Size | Live processes |
| --- | --- | --- |
| `Stable-e646868227c3e3a9e3f24277c8c7220be42c0be7` | 641 MB | **16 — in use** |
| `Stable-6d62b1d5dace93a33b3a6d3eca1317bd5e15bcb1` | 629 MB | **8 — in use** |
| `Stable-7baac39ec3ca969dab74ac12c097f6a486e46593` | 671 MB | 0 — safe to remove |
| `Stable-16507d91be0dc1ce4f94c04d4d0430210b8685d9` | 671 MB | 0 — safe to remove |
| `Stable-645f29cc3176500b4b5762ba887cf2a7f0ffdf2c` | 654 MB | 0 — safe, and absent from `lru.json` (orphan) |
| `Stable-2d0b7506a36c1d6db9a466440131a8e01eab2289` | 641 MB | 0 — safe to remove |

PM approved removing all four. These directories hold only the remote-server binary — **no
project code** — so removal cannot lose work. The cost is a ~650 MB re-download if a VS Code
window reconnects to one of those versions later. Expected result: ~908 MB → **~3.5 GB free**.

Other candidates deliberately **not** proposed: `~/.cache/ms-playwright` (681 MB — the browser
itself, required), `.local/lib/python3.12` (1.2 GB — user-installed Python packages, not ours
to triage), `koratHack/` and `~/dsi122lab/*` (the PM's other projects).

**Step 3 — still open, and worse than it was.** Measured again on 2026-10-23 during M1-T8:

```
$ df -h .
/dev/mapper/ubuntu--vg-ubuntu-lv  294G  281G  432M  100% /
```

**432 MB free.** The build still succeeded (`npm run build` → "✓ Compiled successfully", and the
disk moved only 434 MB → 432 MB, because Next.js replaces `.next` in place), but the margin is
thin and the next dependency would not fit.

Where the space went was measured rather than guessed:

| Location | Size | Ours? |
| --- | --- | --- |
| `/var/log/journal` | **729 MB** | no — system journal, the single largest reclaimable item |
| `/home/dsi67040/.vscode-server` | 2.7 GB | no — VS Code, the PM's |
| `~/.cache/ms-playwright` | 681 MB | yes, but **required** — the browser itself |
| `node_modules` + `.next` | 774 MB | yes — the project |
| `/snap` | 3.8 GB | no |

`du` accounts for only ~19 GB of the 281 GB reported as used, and no deleted-but-open files were
found holding space, so the bulk is on the shared host volume and outside this project's
control. **Recommendation:** `journalctl --vacuum-size=200M` frees roughly 500 MB in one command.
It is a system-level action outside the project, so it needs the PM's approval — it was not run
unilaterally.

---

## Verification log

*Every command run against this project, with its real output. "Not yet run" entries are deliberate — nothing here is claimed as passing.*

### M1-T8 — second mission deployed: `m1-guard-the-gate` 2026-10-23

Implemented on top of commit `aff856b`; committed as `c5e19d7`.

The PM approved deploying four of the five auth defects, defect by defect, after being shown what
each one does. `duplicate-email-overwrites-account` was left off: it returns before the
enumeration message is chosen, so it hides `signup-enumerates-existing-email` (D-022).

**The probe table was rewritten before anything was enabled.** The `session-survives-logout` probe
asserted that a replayed cookie did not reach a page containing `"Sign in to see your orders"` —
but the demo store says `"Sign in to see orders"`. The string never appears, so the probe reported
"no symptom" in every configuration, including the broken one. Every probe now asserts **positive
evidence** — the account exists, the wrong password reached somebody else's order, the copied
cookie still serves the page — and a new test runs each probe twice, with the defect on and with
everything off.

The new test was mutation-tested rather than trusted:

```
$ npx vitest run tests/unit/demo-defects.test.ts      # with the old misspelled probe restored
 FAIL  tests/unit/demo-defects.test.ts > defect registry coherence > every probe fails when its defect is switched off
AssertionError: session-survives-logout: the probe still fires with the defect off — it cannot fail: expected true to be false
```

The mutation was reverted and the suite returned to green.

**Real HTTP, against a live `npm run demo` process.** Port 3101 was confirmed free first, the
process was started with the project's own command, and its log showed the bind succeeded with no
`EADDRINUSE`:

```
$ npm run demo
Demo store (sandbox, no real payments) → http://127.0.0.1:3101
```

```
=== 1. signup with a malformed address (defect: signup-accepts-invalid-email) ===
HTTP/1.1 303 See Other
location: /?msg=Welcome, you are signed in
set-cookie: session=1ad975b3-0474-4489-b470-efe17c9897c8; Path=/; HttpOnly; SameSite=Lax
--- header of the home page with that session ---
Signed in as <strong>not-an-email</strong>

=== 2. a taken address is named in the refusal (defect: signup-enumerates-existing-email) ===
-- second signup with the SAME address --
location: /signup?err=That%20email%20is%20already%20registered

=== 3. the wrong password gets in (defect: login-accepts-wrong-password) ===
-- the owner has this order --
Order RG-0001
-- now sign in as the owner with a deliberately wrong password --
HTTP/1.1 303 See Other
location: /?msg=Signed in
set-cookie: session=ef47ccf9-e81c-4f9d-bb22-0ee4f428c313; Path=/; HttpOnly; SameSite=Lax
-- what that wrong password reaches --
Signed in as <strong>owner@example.com</strong>
Order RG-0001

=== 4. the session outlives logout (defect: session-survives-logout) ===
-- the order the victim owns --
Order RG-0003
-- the victim logs out; the browser is told to drop the cookie --
HTTP/1.1 303 See Other
location: /
set-cookie: session=; Path=/; Max-Age=0
-- the browser is now logged out --
>Sign in<
-- but the copy someone else kept still authenticates --
Signed in as <strong>victim3@example.com</strong>
Order RG-0003

=== 5. the pricing defect is still visible alongside the auth ones ===
<td>Subtotal — ยอดรวมสินค้า</td><td class="num">฿420</td>
<td>Discount — ส่วนลด</td><td class="num">฿0</td>
<td>Shipping — ค่าจัดส่ง</td><td class="num">฿50</td>
<td>VAT 7% — ภาษีมูลค่าเพิ่ม</td><td class="num">฿29.40</td>
<td>Total — ยอดชำระ</td><td class="num">฿449.40</td>
```

Check 5 matters as much as checks 1–4: the pricing defect is still exactly ฿50 short of its own
lines while four auth defects are on. The two groups do not mask each other.

**D-017's four preconditions, re-verified on the day:**

```
$ ss -ltnp | grep 3101
LISTEN 0  511  127.0.0.1:3101  0.0.0.0:*  users:(("node",pid=3930060,fd=21))     ← loopback only

$ curl -s -X POST http://127.0.0.1:3101/__test__/reset
{"ok":true}

$ curl -s -o /dev/null -w 'GET /orders -> HTTP %{http_code}, redirect to %{redirect_url}\n' http://127.0.0.1:3101/orders
GET /orders -> HTTP 303, redirect to http://127.0.0.1:3101/login?err=Sign+in+to+see+orders
```

**Commands run and their actual results:**

```
> npm run docs:defects
  Wrote demo/defects.md (14 defects)          → "5 of 14 defects ship enabled"

> npm run check
  eslint .                → 0 errors, 0 warnings     (one pre-existing warning fixed: an unused import)
  tsc --noEmit            → clean
  tsc -p tsconfig.check.json --noEmit → clean
  vitest run              → Test Files 7 passed (7), Tests 93 passed (93)   ← was 92; +1 new

> npm run build
  ✓ Compiled successfully in 520ms
  Route (app)  ○ / · ○ /_not-found · ƒ /arena/[missionId] · ƒ /missions · ○ /target

> npm run verify
  npm run check           → 93 passed (93)
  npx playwright test     → 28 passed (9.4s)
  exit code 0
```

> **Correction — the "exit code 0" above was the pipeline's, not npm's.** The command was run as
> `npm run verify 2>&1 | tail -25`, and a pipeline's exit status is that of its **last** command.
> `tail` exits 0 whether or not the tests passed, so the number proved nothing. A later re-run
> also failed for an unrelated reason — the arena server left running for the screenshot still
> held port 3010, so Playwright could not start its own server and no test ran at all.
>
> The gate was therefore re-run properly, on a port confirmed free, with the exit status taken
> from npm itself:
>
> ```
> $ PLAYWRIGHT_PORT=3025 npm run verify > /tmp/verify-final.log 2>&1
> REAL EXIT CODE: 0
>
>   Test Files  7 passed (7)
>        Tests  93 passed (93)
>   28 passed (9.7s)
> ```
>
> `set -o pipefail` is the fix for the first problem; `PLAYWRIGHT_PORT` is the fix for the second,
> and `playwright.config.ts` already supports it for exactly this reason. **Neither failure was a
> product failure** — but a gate that reports success without running is worse than one that fails,
> and the pipeline form hid that.

**Files changed:** `demo/defects.mjs` (four flags on), `demo/defects.md` (regenerated),
`src/domain/missions/catalog.ts` (`LIVE_MISSION_IDS` gains `m1-guard-the-gate`),
`tests/unit/demo-defects.test.ts` (probes rewritten, one test added),
`demo/pricing.mjs` (dead import removed), `docs/DECISIONS.md` (D-017 amended, D-022 amended,
D-023 added), `docs/PROGRESS.md` (this entry).

**Photographed through a real browser**, the same way the first mission was evidenced:
[`screenshots/m1-guard-the-gate-deployed.png`](screenshots/m1-guard-the-gate-deployed.png). The
shot shows the arena with the live demo store's signup form inside the Web World frame, **no**
"not deployed" badge, and the evidence panel still reading "No evidence collected yet" — nothing
in the picture claims a result that has not happened. **The image was opened and inspected**:
glyphs render at full height, so the D-016 font trap is not biting, and the console-error count
was 0.

### M1 gate — first mission deployed, defect reproduced by hand 2026-10-23

The gate is *a user can open a mission and manually reproduce a known defect*. This is that, run
for real rather than inferred from a passing test.

`cart-total-omits-shipping` is enabled in the registry; `m1-price-check` is the deployed mission.

```
> DEMO_PORT=3198 node demo/server.mjs &
> curl -X POST http://127.0.0.1:3198/__test__/reset        → 200
> curl -d "productId=doi-tang-kolo&weightGrams=250" \
        http://127.0.0.1:3198/cart/add                    → 303
> curl http://127.0.0.1:3198/cart

  Subtotal — ยอดรวมสินค้า                ฿420
  Discount — ส่วนลด                     ฿0
  Shipping — ค่าจัดส่ง                   ฿50
  VAT 7%   — ภาษีมูลค่าเพิ่ม            ฿29.40
  Total    — ยอดชำระ                   ฿449.40   ← 420 + 0 + 50 + 29.40 = 499.40
```

Then driven through a real browser the way a person would — open the shop, submit the add-to-cart
form, land on `/cart` — and photographed:
[`screenshots/m1-price-check-reproduced.png`](screenshots/m1-price-check-reproduced.png).
**The screenshot was opened and inspected**: glyphs render at full height (the font trap of
D-016 is not biting), and the five summary rows are legible. The total contradicts the four rows
above it by exactly ฿50 — the shipping the page itself prints.

#### Why only one defect went live

Turning on all three of `m1-price-check`'s defects at once was measured first, and it fails the
gate by construction:

| Enabled | Shipping | VAT | Total | Total = sum of its own lines? |
| --- | --- | --- | --- | --- |
| nothing (correct) | ฿50 | ฿29.40 | ฿499.40 | yes |
| `cart-total-omits-shipping` | ฿50 | ฿29.40 | **฿449.40** | **no — short ฿50** |
| `vat-includes-shipping` | ฿50 | ฿32.90 | ฿502.90 | yes |
| both | ฿50 | ฿32.90 | ฿502.90 | yes |

`vat-includes-shipping` recomputes the total from goods + shipping + VAT in the same seam, which
silently repairs the first defect. A mission carrying an unobservable bug is not a hard mission —
it is a broken one. See D-022.

#### A test-isolation trap, found and closed

Enabling a defect in the registry broke three unrelated characterisation tests before it was
caught: `quantity-zero-keeps-line` expected a total of ฿50 and got ฿0, because
`cart-total-omits-shipping` was silently rewriting the totals of a test about a different defect.

`withDefect()` had been enabling the named defect and leaving everything else alone. It now forces
all fourteen off first. The same fix went into `demo-store.test.ts`, which now disables everything
in `beforeEach` so the correct baseline stays correct — with a test that asserts the registry
genuinely ships something on, so the guard cannot pass by having nothing to do.

#### Commands run after the change

```
> npm run docs:defects   → Wrote demo/defects.md (14 defects)
> npm run check
  eslint .           → 0 errors, 0 warnings
  tsc --noEmit       → clean
  vitest run         → Test Files 7 passed (7), Tests 90 passed (90)   ← was 87
> npx playwright test → 28 passed (9.7s)                                ← was 25
```

> **Provenance.** These ran **after** the registry was restored to one enabled defect and
> `demo/defects.md` was regenerated — that is, against the tree the incident section below
> describes, **not** against commit `8510c74`, which shipped a registry with three defects
> enabled while its own `demo/defects.md` claimed one. A reader who assumes "the numbers in this
> section describe the commit above it" would be reading a false provenance. The incident section
> has the full chronology.

`demo/defects.md` had hardcoded the sentence "All 14 defects ship disabled", which became false
the moment a mission went live. The generator now computes that line from the registry and adds an
**Enabled** column — a generated answer key that lies is worse than one that is out of date,
because it is regenerated on demand and looks current.

#### Known hazard for the next session

Two `node demo/server.mjs` processes were already listening on 3101 (started 19:23 and 19:29),
both holding the pre-change registry. A stale server serves the **correct** store while the UI says
the mission is deployed — a false negative produced entirely by process state, and invisible from
the code. Restart the demo store after any change to `demo/defects.mjs`.

> **Re-measured 2026-10-23, later the same day.** The count was wrong: by the time of the
> M1-T8 work there was **no** `node demo/server.mjs` process listening on 3101 at all. What
> remained was a `sh -c node demo/server.mjs` shell (pid 3879267) with no node child — the server
> had died with `EADDRINUSE` when an orphan held the port, and the shell outlived it. Port 3101
> was free, but the process table still looked like a live server.
>
> The lesson is not "there were two" or "there were none" — it is that **the process table is not
> evidence either**. What counts is the socket: `ss -ltnp` and the server's own log. Every
> measurement in this project now starts by confirming the port is free and that the process
> logged a successful bind.

### M1-T7 results — executed and inspected 2026-10-23

Loading / empty / error states. Implemented on top of commit `b0d019e`.

```
> npm run lint
  eslint .            → 0 errors, 0 warnings

> npm run typecheck
  tsc --noEmit        → clean
  tsc -p tsconfig.check.json --noEmit → clean

> npm run test:unit
  Test Files 7 passed (7)
  Tests     87 passed (87)          ← was 64; +23 new

> npm run build
  ✓ Compiled successfully
  Route (app)  ○ / · ○ /_not-found · ƒ /arena/[missionId] · ƒ /missions · ○ /target
  ƒ Proxy (Middleware)

> npx playwright test
  25 passed (9.0s)                  ← was 15; +10 new
```

**Two failures were found during this work and both were real.** Neither was worked around.

#### Failure 1 — `loading.tsx` silently turned a 404 into a 200

`e2e/arena.spec.ts` "an unknown mission id is a 404, not a blank page" began failing the moment
the segment gained a route-level loading boundary.

Cause, confirmed by experiment rather than inference: with `loading.tsx` present Next flushes a
shell and commits HTTP 200 at the start of the response; `notFound()` then runs too late to
change the status, and the page shows the not-found UI over a 200.

The test predates streaming and is correct. It was **not** changed to accept 200 — a 404 that
reports 200 is worse than no 404, because a broken link in a report and a monitor checking for
dead references would both be told the page exists.

Fixed by `src/middleware.ts`, which runs before rendering and rewrites an unknown mission id to
`src/app/not-found.tsx` with `status: 404`. The page keeps its own `notFound()` for client-side
navigation, which never reaches middleware. **PM-approved** — see D-020.

#### Failure 2 — the loading-state test could not see the loading state

The first version held the RSC request open with `page.route`. The assertion failed with
*element(s) not found*: holding the request open means no first chunk ever paints, so the browser
shows its own blank page. The test was not measuring the thing it claimed to.

Measured instead of guessed, by throttling the connection and inspecting what actually arrives:

| Throughput | HTML received in 2.5 s | `web-world-pending` | `arena-loading` |
| --- | --- | --- | --- |
| 300 B/s | 0 bytes | no | no |
| 3,000 B/s | 7,456 bytes | **yes** | no |
| 30,000 B/s | 30,006 bytes | yes | yes |

So the Web World's pending state paints first and is the one a player actually sees; the
route-level skeleton follows. The test now throttles via CDP and asserts `web-world-pending`,
which is both the honest and the reachable one. No production code was modified to make a state
observable.

#### What the +23 unit and +10 e2e tests cover

| Area | Tests | What they hold |
| --- | --- | --- |
| `filter.ts` (9) | unit | difficulty + free text combine; blank/unknown difficulty shows all missions rather than erroring; `defectIds` and `hintTh` are not searchable |
| `web-world.ts` (8) | unit | refused ≠ timeout ≠ 5xx, each with its own message; a non-2xx is never framed; every failure state carries Thai copy |
| client leak (1) | unit | no `'use client'` file imports the catalogue, names `defectIds`, or types props as `Mission` |
| states (10) | e2e | loading under throttling; empty state reachable and clearable; error state matches reality and offers a real re-check; **no defect id anywhere in the served HTML** |

The comment-stripping in the client-leak guard is deliberate: these files explain *why* the
answer key must stay server-side, and a grep that fires on its own rationale is a guard nobody
keeps. It fired on its own rationale on the first run.

### M1 gate results — PM-executed, actual output 2026-10-23

Commands run by the PM in their terminal, output pasted back and inspected:

```
> npm run docs:defects
Wrote .../demo/defects.md (14 defects)

> npm run check
  eslint .            → 0 errors, 1 warning
  tsc --noEmit        → clean
  vitest run          → Test Files 6 passed (6), Tests 64 passed (64)

> npm run test:e2e
  next build          → ✓ Compiled successfully, 5 routes
  playwright test     → 15 passed (4.8s)
```

The one warning was `'renderDefectsDoc' is defined but never used` in
`tests/unit/demo-defects.test.ts` — a real leftover from splitting the staleness
test into `demo-defects-doc.test.ts`. Removed; `npm run lint` then exited 0 with
no warnings.

**Not re-verified after that edit.** The import removal was made *after* the run
above, and re-running `npm run check` was blocked, so the 64/64 and 15/15 figures
belong to the tree as it stood immediately before it. The delta is one deleted
unused import of a pure function that `demo-defects-doc.test.ts` still imports and
uses, so it cannot change a result — but that is reasoning, not a measurement.

Breakdown of the 64 unit tests:

| File | Tests | Covers |
| --- | --- | --- |
| `demo-defects.test.ts` | 24 | registry coherence (10) + 14 characterisation tests |
| `demo-store.test.ts` | 15 | correct behaviour of every route over real HTTP |
| `missions.test.ts` | 12 | mission schema, target allowlist |
| `run-status.test.ts` | 5 | run lifecycle (M0) |
| `result-classification.test.ts` | 6 | result classification (M0) |
| `demo-defects-doc.test.ts` | 2 | answer key freshness + not exposed to the arena |

### M0 gate results — all commands actually executed

| Date | Command | Result |
| --- | --- | --- |
| 2026-10-23 | `npm run doctor` | ⚠️ **6 PASS, 1 FAIL** — FAIL is *Free disk space* only. Node v22.23.3 ✅ · Chromium libraries ✅ (`ldd` 0 missing) · Playwright browsers `chromium-1248` ✅ · Browser launch "Chromium launched" ✅ · Font config `/home/dsi67040/.tooling/fonts.conf` ✅ · Dependencies ✅ |
| 2026-10-23 | `npm run lint` | ✅ **0 errors, 0 warnings** |
| 2026-10-23 | `npm run typecheck` | ✅ exit 0 |
| 2026-10-23 | `npm run test:unit` | ✅ **11/11 passed** (2 files) |
| 2026-10-23 | `npm run build` | ✅ SUCCESS — routes `/`, `/_not-found`, `/missions`, `/target`, all prerendered static |
| 2026-10-23 | `npm run test:e2e` | ✅ **5/5 passed** in 1.8 s against the production build |
| 2026-10-23 | `npm run check` | ✅ lint + typecheck + unit all green |
| 2026-10-23 | `node tools/capture.mjs … docs/screenshots/m0-landing.png` | ✅ Landing page captured and **visually inspected** — text renders with correct height |

### Post-gate follow-up (disk recovery)

| Date | Command | Result |
| --- | --- | --- |
| 2026-10-23 | `npm cache clean --force` (run by PM) | ✅ `212 MB → 908 MB` free; `~/.npm/_cacache` gone. `npm warn using --force` is the expected warning, not an error |
| 2026-10-23 | `npm cache verify` | ✅ `Content verified: 0 (0 bytes)` — confirms the purge, not a partial one |
| 2026-10-23 | `npm run doctor` (re-run after purge) | ⚠️ **6 PASS, 1 FAIL** — disk now `0.89 GB free` vs the 1.5 GB minimum. Threshold deliberately left unchanged |
| 2026-10-23 | `pgrep -fc` per VS Code Server version | ✅ Identified 2 versions in use (16 and 8 processes), 4 with zero processes → 2.6 GB reclaimable |

### Earlier session entries

| Date | Command | Result |
| --- | --- | --- |
| 2026-10-23 | `git status` (pre-init) | ❌ `fatal: not a git repository` |
| 2026-10-23 | `node --version` / `npm --version` | ✅ v22.23.3 / 10.9.9 |
| 2026-10-23 | `df -h /` | ❌ **602 MB avail, 100% full** |
| 2026-10-23 | `git init -b main` | ✅ repo initialised on `main` |
| 2026-10-23 | `git check-ignore -v .claude/settings.json` | ✅ ignored — the token cannot enter git history |
| 2026-10-23 | `ldd …/chrome` (pre-fix) | ❌ **16 missing shared libraries** |
| 2026-10-23 | `sudo -n true` | ❌ no passwordless sudo |
| 2026-10-23 | `node -e "require('node:sqlite')"` | ✅ works without a flag |
| 2026-10-23 | `npx playwright install --dry-run chromium` | ✅ wants **chromium-1248** — already cached, no download |
| 2026-10-23 | `npm run test:e2e` (round 1) | ❌ 2 failed — headings "hidden"; **root cause: missing `FONTCONFIG_FILE` in the Playwright config** |
| 2026-10-23 | `npm run test:e2e` (round 2) | ❌ 1 failed — console error from Next dev-server HMR WebSocket |
| 2026-10-23 | `npm run test:e2e` (round 3) | ✅ **5/5** — fixed by switching the webServer to `next start` and adding `build` to `test:e2e` |

**Note on how the HMR failure was fixed:** the assertion was *not* relaxed to ignore console
errors. The dev server was replaced with the production server, because the console error was
a true signal — an HMR channel failing during a test is noise from the wrong runtime, and
tests should run against what users run.

---

---

## Incident — the gate evidence was invalidated, and how it was caught (2026-10-23)

Between the gate being closed and this entry, `demo/defects.mjs` was found with **three** pricing
defects switched on instead of one. That is not a deployment choice; it is the failure D-022
predicts. Measured, over HTTP, from a process confirmed to have bound its port:

| Enabled | Subtotal | Discount | Shipping | VAT | Total | Do the four lines agree with the total? |
| --- | --- | --- | --- | --- | --- | --- |
| `cart-total-omits-shipping` | ฿420 | ฿0 | ฿50 | ฿29.40 | **฿449.40** | **no — short by exactly ฿50** |
| all three pricing defects | ฿420 | ฿0 | ฿50 | ฿32.90 | ฿502.90 | yes — shipping defect invisible |

With all three on, `vat-includes-shipping` rewrites `total` a moment after
`cart-total-omits-shipping` drops shipping from it, so the defect repairs itself and a player sees
only a ฿3.50 VAT error. The ฿449.40 figure recorded in the gate section above was true when it was
captured and had stopped being true — the screenshot was evidence of a configuration that was no
longer deployed.

**What happened, in order:**

1. A background audit agent — launched earlier, still running, 35 agents deep — edited
   `demo/defects.mjs` (5 times) and `src/app/arena/[missionId]/page.tsx` (4 times). Those edits were
   swept into commit `8510c74` by a `git add -A` run while the agent was still working. The agent
   could not be stopped: its task handle was not one the runtime recognised.
2. Seven orphaned `node demo/server.mjs` processes were found holding ports 3198, 3199, 3299, 3407,
   3467, 3521 and 3591, all started by agents between 21:27 and 22:01.
3. Two measurements in this session were therefore wrong, in both directions. One compared a
   post-defect total against a pre-defect sum. One took an HTTP reading on port 3199 believing it
   had started a fresh server; it had not — the port was already held by an orphan running older
   code, and the server under test had died with `EADDRINUSE`.

**What was done:**

- Registry restored to one enabled defect, by the PM's decision, and `npm run docs:defects` re-run
  so the answer key matches.
- The behaviour re-verified over HTTP against port 4123, confirmed free beforehand, from a process
  that logged no bind error: **Total ฿449.40**, VAT ฿29.40, lines summing to ฿499.40.
- `demo/defects.md` in commit `8510c74` claimed one defect while that commit's registry enabled
  three — the staleness test would fail on a fresh checkout. Both now agree.

**Result:** `npm run check` 90/90 unit, lint 0, typecheck clean; `npm run verify` 28/28 e2e.

**Standing rules this produced** (recorded in D-022): never measure code that something else may be
editing — pin the file hash before and after; never trust a port to be free without checking, and
check the server logged no bind error; and treat any commit made while a background agent is
running as unverified.

---

## Known limitations (as of today)

- **Two missions now have a deployed environment** — `m1-price-check` (one defect) and
  `m1-guard-the-gate` (four defects). The other three missions and nine defects are written and
  tested but switched off, and the UI labels them so a player does not read "no bugs" into them.
- **One demo store serves both live missions, and its state persists between them.** The store is
  a single process with a single cart, a single set of accounts and a single order list. A player
  who leaves a ฿2,000 basket behind and then opens `m1-price-check` will find the shipping defect
  invisible — over the free-shipping threshold there is no ฿50 to omit. The fix today is to
  restart `npm run demo` (or `POST /__test__/reset`) between missions. **The arena has no reset
  button**, and adding one is a new player-facing capability, so it is a PM decision rather than a
  task taken on unilaterally.
- **There is no "completed" state**, by decision rather than oversight — see D-019. Completion
  requires somewhere to store a result, which does not exist until M5.
- **A stale `npm run demo` process silently serves the correct store** while the UI says a mission
  is deployed. Restart it after touching `demo/defects.mjs`.
- M2–M6 are unstarted: no runner, no planner, no persistence, no reports.
- `/target` renders its honest blocked state — arbitrary-URL testing is sequenced last and
  default-off (D-005).
- No LLM API key is available to the application, so the spec's AI-generated test plans cannot
  be exercised end to end — hence the dual-mode planner (D-004).
- Disk headroom is **432 MB**, below the 1.5 GB threshold (B4). It has fallen from 908 MB. The
  largest reclaimable item on the machine is the system journal at 729 MB, which is outside the
  project and needs the PM's approval to vacuum.

---

## Next step

**M1's gate is met for two missions.** A user can open `m1-price-check`, add one ฿420 item, and
see the printed total contradict the printed lines by exactly ฿50 — demonstrated over real HTTP
and in a screenshot taken through a real browser. They can open `m1-guard-the-gate` and get in
with `not-an-email`, with a wrong password, and with a session cookie copied before logout — all
four reproduced over real HTTP. D-019, D-020, D-021, D-022 and D-023 were put to the PM and
approved.

**Next:** the remaining three missions — `m1-double-charge`, `m1-invisible-inventory` and
`m1-indistinguishable-buttons`. Each is deployed one defect at a time, with the visibility check
run first, because D-022 established that defects mask each other and the masking relationship
differs per branch. Two of the three are known to have masking candidates and neither has been
measured yet.

Two decisions are waiting on the PM:

1. **A reset affordance for the demo store** — with two live missions sharing one store, the
   leftover-state trap above is now reachable by ordinary play. A "reset the demo" button in the
   arena, backed by a server-side call to `POST /__test__/reset`, would close it.
2. **Disk headroom** — 432 MB free, against a 1.5 GB threshold. `journalctl --vacuum-size=200M`
   would free roughly 500 MB and is the single largest item, but it is a system-level action
   outside the project and needs approval.

Still outstanding: PM token rotation for `.claude/settings.json` (B3).

#### Processes left running — PM cleanup

These are not product bugs; they are leftovers, and two of them will interfere with a test run:

| PID | Command | Note |
| --- | --- | --- |
| 3937817 | `node tools/run.mjs … next start -p 3010` | Started by me for the screenshot. **Holds 3010**, which is the port `npm run test:e2e` uses by default — it must be stopped, or the e2e run needs `PLAYWRIGHT_PORT=3025`. |
| 3930060 | `node demo/server.mjs` | The demo store on 3101, started with the project's own `npm run demo`. Correct registry, clean state (reset after the last check). Left up for the PM to use. |
| 3879267 | `sh -c node demo/server.mjs` | A dead shell with no node child — the server it started died with `EADDRINUSE`. Harmless, but it makes the process table lie. |

Also still up from earlier sessions, all `next start` servers holding ports 3000, 3001, 3005,
3006, 3011, 3017, 3020 and 3111: pids 3839967, 3840635, 3887389, 3890701, 3895694 and the
`next-server` children behind them. They serve the arena on their own ports and none of them is
a stale *demo* store, so they cannot silently change the seeded defects — but they hold memory
and they are why the port table looks busy.

---

## Log format for future milestones

Each milestone entry will record: **Implemented** · **Files changed** · **Commands run** · **Actual results** (pasted, not paraphrased) · **Tests passed/failed/skipped** · **Known limitations** · **Risks** · **Next step**. No entry will claim a passing test that was not executed.