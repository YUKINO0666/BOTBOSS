# BOT BOSS ARENA — Progress Log

**Last updated:** 2026-10-23
**Current milestone:** M0 — ✅ complete
**Overall status:** 🟢 M0 gate passed — `npm run verify` fully green. 🔴 Disk at **908 MB**, below the 1.5 GB threshold; PM is reclaiming 2.6 GB from unused VS Code Server versions (B4).

---

## Milestone status

| Milestone | Days | Status | Gate |
| --- | --- | --- | --- |
| M0 — Unblock & foundation | 1–3 | ✅ **Complete** | `npm run verify` green + `npm run doctor` browser OK |
| M1 — Demo world & missions | 4–7 | 🟡 **In progress** | A user can open a mission and manually reproduce a known defect |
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

---

## Verification log

*Every command run against this project, with its real output. "Not yet run" entries are deliberate — nothing here is claimed as passing.*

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

## Known limitations (as of today)

- M1–M6 are unstarted: there is no demo target, no runner, no planner, no persistence.
- `/missions` and `/target` render honest empty/blocked states by design — they say what is
  missing rather than faking progress.
- No LLM API key is available to the application. The spec's AI-generated test plans cannot be
  exercised end to end — hence the dual-mode planner (D-004).
- Arbitrary-URL testing is sequenced last and default-off (D-005).
- Disk headroom is 908 MB, still below the 1.5 GB threshold (B4).

---

## Next step

**M1 is approved but deliberately not started** — the PM chose to resolve disk space first,
because every `npm run test:e2e` rebuilds `.next` and needs headroom to do it safely.

Once `npm run doctor` reports 7/7 PASS, M1 begins (days 4–7). Gate: *a user can open a mission
and manually reproduce a known defect.*

Planned first tasks:
1. **M1-T1** — demo target: a zero-dependency `node:http` server on port 3101 (D-003) with a
   known, deliberately planted defect
2. **M1-T2** — mission definition schema in the domain layer (Zod)
3. **M1-T3** — `/missions` wired to real data instead of the empty state
4. **M1-T4** — evidence capture is *not* in M1; the gate is manual reproduction by a human

Still outstanding: PM token rotation for `.claude/settings.json` (B3).

---

## Log format for future milestones

Each milestone entry will record: **Implemented** · **Files changed** · **Commands run** · **Actual results** (pasted, not paraphrased) · **Tests passed/failed/skipped** · **Known limitations** · **Risks** · **Next step**. No entry will claim a passing test that was not executed.