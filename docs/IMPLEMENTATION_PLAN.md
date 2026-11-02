# BOT BOSS ARENA — Implementation Plan

**Status:** Proposed — awaiting PM approval
**Prepared:** 2026-10-23
**Source of truth:** [`docs/PRODUCT_SPEC.md`](PRODUCT_SPEC.md)
**Scope:** the **arena**. A VS Code extension was approved as a **separate product** on 2026-10-29
— see §9 for the pointer; its milestones are **not** in §5.

---

## 1. Verified environment assessment

Everything in this section was measured on this machine on 2026-10-23, not assumed.

### 1.1 Repository

| Item | Finding |
| --- | --- |
| Contents | `docs/PRODUCT_SPEC.md` (630 lines), `.claude/settings.json`. Nothing else. |
| Git | **Not a git repository.** `git status` → `fatal: not a git repository` |
| Existing code | None. No `package.json`, no source, no `node_modules`, no lockfile. |
| Existing stack to preserve | None. Sibling labs (`lab1_wordgame`, `lab2_doom`) are Express + vanilla-JS teaching labs with no shared build, tooling, or conventions. |

**Conclusion:** there is no working stack to preserve. "Preserve the existing stack" is satisfied vacuously; the stack choice is ours to recommend.

### 1.2 Toolchain

| Tool | Version |
| --- | --- |
| Node.js | v22.23.3 |
| npm | 10.9.9 |
| Python | 3.12.3 |
| gcc / g++ / make | present (native modules buildable) |
| git | 2.43.0 |
| pnpm / yarn / bun | **not installed** |
| Docker | **not installed** |

### 1.3 Disk — BLOCKER

```
Filesystem      Size  Used Avail  Use%  Mounted on
/dev/mapper/…   294G  281G  602M  100%  /
```

- **602 MB free on the root volume. No other writable volume exists** (`/boot` is 597 MB, not usable).
- `du` only accounts for ~18 GB of that 281 GB. The remaining ~263 GB is not visible to this user (almost certainly other users' directories, which are not readable here). **We cannot reclaim it, and we are not going to try.**
- Reclaimable space owned by this user (none of it deleted without PM approval):

| Path | Size | Note |
| --- | --- | --- |
| `~/.vscode-server/cli` | 4.8 GB | Older VS Code server versions; prune old ones, keep the running version |
| `~/.cache/ms-playwright` | 681 MB | **Needed — do not delete** (browsers are pre-downloaded) |
| `~/.cache/pip` | 561 MB | Safe to purge (`pip cache purge`) |
| `~/.vscode-server/extensions` | 593 MB | Old extension versions |
| `~/.vscode-server/data` | 262 MB | Includes logs |
| `~/.npm` | 75 MB | Safe to purge (`npm cache clean --force`) |

- **Required for this project:** ~1.0–1.2 GB (node_modules ≈ 450–600 MB, `.next` build ≈ 150–250 MB, evidence storage, headroom). **Target: ≥ 3 GB free before we start installing.**

### 1.4 Browser automation — BLOCKER

- **Good news:** Playwright browsers are **already downloaded** at `~/.cache/ms-playwright`: `chromium-1248`, `chromium_headless_shell-1248`, `ffmpeg-1013` (Chromium 156.0.8078.4). They were installed by the **Python** `playwright` package (v1.64.0, at `~/.local/lib/python3.12/site-packages/playwright`). This saves a ~170 MB download on a disk that cannot afford it.
- **Bad news — Chromium cannot launch on this machine.** `ldd` reports missing shared libraries:

  ```
  libasound.so.2   libatk-1.0.so.0   libatk-bridge-2.0.so.0   libatspi.so.0
  libcairo.so.2    libcups.so.2      libgbm.so.1              libnspr4.so
  libnss3.so       libnssutil3.so    libpango-1.0.so.0        libsmime3.so
  libXcomposite.so.1  libXdamage.so.1  libXfixes.so.3  libXrandr.so.2
  ```

  16 missing for full Chrome, 12 for the headless shell. **`npx playwright install-deps` needs `sudo`, and there is no passwordless sudo on this account.**

- **Impact:** spec §10.B ("Browser runner can navigate, click, fill, screenshot") is **not achievable today**. This gates the entire product — the arena has nothing to show without a real browser.
- **Mitigations, in order of preference:**
  1. **PM/admin runs:** `sudo npx playwright install-deps chromium` (or the explicit `apt-get install -y libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libatspi2.0-0 libcups2 libdbus-1-3 libdrm2 libgbm1 libpango-1.0-0 libcairo2 libasound2 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libxkbcommon0`). Clean, standard, no project-side workaround.
  2. **Rootless fallback (needs PM approval):** `apt-get download` the `.deb`s and `dpkg -x` them into `.tooling/syslibs/`, then run Node with `LD_LIBRARY_PATH` pointing there. Works without sudo, costs ~150 MB of the disk we are short on, and is a fragile long-term arrangement. We would not commit this to the repo; it would live in gitignored tooling and be re-created by a setup script.
  3. Chrome/Chromium is not otherwise present on the system, so there is no pre-installed browser to fall back to.

### 1.5 Network

| Destination | Result |
| --- | --- |
| `registry.npmjs.org` | 200 |
| `cdn.playwright.dev` | reachable |
| `archive.ubuntu.com` | 200 |
| `example.com` | 200 |
| LLM gateway host (configured for Claude Code) | 200 |

No proxy variables are set. **General internet egress works**, which means SSRF protection must be implemented in code — the network does not provide it.

### 1.6 Security finding — requires PM action

`.claude/settings.json` contains a **plaintext API auth token and a third-party API base URL**. The value is deliberately not reproduced here.

- It is a **credential belonging to Claude Code, not to the BOT BOSS ARENA application**. The app must never read it.
- It must not be committed to git once we `git init`.
- **Recommendation:** rotate the token, move it to a shell environment variable, and keep only non-secret settings in the committed file. I will not edit this file without explicit approval.

### 1.7 Useful capability already present

`node:sqlite` works on this Node build **without a command-line flag** (emits only an `ExperimentalWarning`). This means SQLite persistence needs **zero npm dependencies**, which matters on a 602 MB disk — it removes `better-sqlite3` and its native build/prebuild download entirely.

---

## 2. Conflicts between the specification and reality

| # | Spec requirement | Reality | Resolution proposed |
| --- | --- | --- | --- |
| C1 | §10.B browser runner executes real navigation, clicks, screenshots | Chromium cannot launch; no sudo | **PM unblocks** (M0-T2). Whole product is blocked until then. |
| C2 | §13.2 "demo playable without an external LLM API key"; §7 "AI-assisted test planning" | The app has **no LLM key** — the only credential on the machine belongs to Claude Code | Dual-mode design: a **deterministic scripted planner** powers the demo; the **LLM planner** is used only when `ANTHROPIC_API_KEY` is set. Every artifact states which mode produced it. |
| C3 | §8 recommends SQLite; §7 requires migrations and no silent deletion | Two viable drivers | Use **`node:sqlite`** (zero deps) behind a thin repository layer so it can be swapped later. |
| C4 | §10 Playwright Test for e2e | npm `playwright@1.64.1` may expect a different browser revision than the cached `1248` | Pin `playwright@1.64.x` and verify with `npx playwright install --dry-run chromium` before committing. If it wants a new download, that is a 170 MB problem we cannot pay — decide then. |
| C5 | §5.B demo target shown in an embedded frame | Same-origin app works; third-party targets almost always send `X-Frame-Options`/`frame-ancestors` | Demo = iframe. Third-party = **screenshot stream from the controlled browser**, never a raw iframe. Spec §5.B already anticipates this. |
| C6 | §9.10 "limit screenshot and artifact storage" | Disk has 602 MB | Per-run quotas + automatic pruning; storage is treated as a first-class budget, not an afterthought. |
| C7 | §11 assumes a working browser from Day 1 | Blocked | Re-sequenced plan below; Days 1–3 become *unblock + foundation*, not *build*. |
| C8 | §8 / §10 "TypeScript" | Latest TS is **7.0.2** (the native compiler); Next 16.4.2 predates it | Pin `typescript@~5.9.3`. No benefit to being an early adopter on a 30-day clock. |
| C9 | §12 requires documented dev instructions | No repo, no README | `CLAUDE.md` + `docs/DEVELOPMENT.md`, plus a `npm run doctor` preflight that reports disk/browser status. |
| C10 | §2 Persona B "authorized target URL" | Arbitrary-URL testing is the highest-risk, lowest-confidence part of the product | Ship as **allowlist-gated, explicitly-authorized, default-off**, and only after the demo is solid. |

---

## 3. Proposed architecture

### 3.1 Guiding idea

**Smallest thing that can honestly produce defensible bug reports.** Two processes, one database, one policy boundary.

```
┌──────────────────────────────────────────────────────────────┐
│  Arena app  (Next.js 16, App Router, TypeScript, port 3066) │
│  Landing · Missions · Arena UI · Squad · Evidence · Report   │
│                                                              │
│  ┌────────────┐  ┌─────────────┐  ┌──────────────────────┐   │
│  │  domain/   │  │   runner/   │  │  llm/  (server-only)│   │
│  │ missions   │→ │ validated   │→ │  Anthropic adapter   │   │
│  │ run FSM    │  │ actions +   │  │  + deterministic     │   │
│  │ report gen │  │ allowlist   │  │    fallback planner  │   │
│  │ verify     │  │ evidence    │  └──────────────────────┘   │
│  └─────┬──────┘  └──────┬──────┘                             │
│        │                │                                    │
│  ┌─────▼────────────────▼──────┐   ┌──────────────────────┐  │
│  │  db/  node:sqlite (WAL)     │   │ storage/  evidence   │  │
│  └─────────────────────────────┘   └──────────────────────┘  │
└───────────────────────────────────┬──────────────────────────┘
                                    │  controlled Playwright context
                            (isolated per run, action budget, allowlist)
┌───────────────────────────────────▼──────────────────────────┐
│  Demo "Web World"  (zero-dependency Node server, port 3101)  │
│  A deliberately imperfect shop app with 14 seeded defects     │
└──────────────────────────────────────────────────────────────┘
```

### 3.2 Why the demo site is a separate zero-dependency server

- It is the *system under test*. It must not share a process with the harness that judges it, or a crash in one takes out the other and the evidence becomes ambiguous.
- **Zero npm dependencies** — a `node:http` server plus static files. It costs ~0 disk, starts in milliseconds, and cannot fail because of a dependency tree.
- It is a real HTTP origin, so SSRF allowlisting, redirect handling, and cookie isolation are genuinely exercised rather than mocked away.
- It runs on **port 3101**, so its own state can be reset per run (`POST /__test__/reset` with the
  `X-Demo-Reset: 1` header — D-024).
- Same approach works for the "Test My Website" flow, where the target is an external origin instead.

### 3.3 Directory layout

```
BOT BOSS ARENA/
├── package.json  tsconfig.json  next.config.ts  eslint.config.mjs
├── vitest.config.ts  playwright.config.ts  .gitignore  .env.example
├── CLAUDE.md
├── src/
│   ├── app/                     # UI only — no business logic in components
│   │   ├── page.tsx             # landing: Play Demo | Test My Website
│   │   ├── missions/            # mission selection
│   │   ├── arena/[missionId]/   # arena: squad + evidence + commands
│   │   ├── report/[runId]/      # final report
│   │   └── api/runs/…           # run control (route handlers)
│   ├── domain/                  # framework-free, fully unit-testable
│   │   ├── missions/            # static mission catalog
│   │   ├── runs/                # run state machine (planning→running→verifying→reported)
│   │   ├── actions/             # Zod action schema + dispatcher (no I/O)
│   │   ├── verification/        # deterministic assertions
│   │   └── report/              # report assembly from structured records
│   ├── runner/                  # SERVER ONLY
│   │   ├── browser.ts           # Playwright context lifecycle, budgets, timeouts
│   │   ├── executor.ts          # action → Playwright call
│   │   ├── allowlist.ts         # URL parsing, DNS resolution, SSRF + redirect guards
│   │   └── evidence.ts          # screenshot/log capture + storage quota
│   ├── llm/                     # SERVER ONLY
│   │   ├── adapter.ts  providers/  structured-output.ts  fallback-planner.ts
│   ├── db/                      # node:sqlite, migrations, repositories
│   └── ui/                      # reusable components
├── demo/                        # zero-dep demo web world
│   ├── server.mjs  public/  defects.md  (documented seeded bugs)
├── tests/unit/                  # Vitest
├── e2e/                         # Playwright Test
├── storage/                     # evidence artifacts (gitignored, quota'd)
├── tools/doctor.mjs             # environment preflight
└── docs/
```

**Boundary rules (enforced by review):** `src/app/**` never imports `playwright` or reads `process.env` secrets; `src/runner/**` never renders; `src/domain/**` never imports `next/*`. Only `src/app/api/**` and `src/runner/**` may touch Playwright or credentials.

### 3.4 Bounded action set (spec §6.2)

Each action is Zod-validated, and the executor accepts **only** these types:

`navigate` · `click` · `fill` · `select` · `read_text` · `screenshot` · `wait_for` · `read_console`

Anything else is rejected with a structured `UNSUPPORTED_ACTION` error. The model never emits JavaScript or shell. Navigation is checked against the allowlist **before** the request and **again** after every redirect, with DNS resolution validated against private/loopback/link-local/CGNAT/metadata ranges.

### 3.5 LLM modes — evidence honesty

Every run carries `plannerMode: 'llm' | 'scripted'`, printed in the UI and stamped into the report. A scripted-mode run is **never** presented as an AI-generated result. This directly serves spec §9.13 ("clearly label simulated demo results") and §13.6.

---

## 4. Commands requiring PM approval

| Command | Purpose | New dependency? |
| --- | --- | --- |
| `sudo npx playwright install-deps chromium` | Install the 16 missing system libraries (**PM/admin runs it**) | OS packages |
| `apt-get download … && dpkg -x … .tooling/syslibs` | Rootless fallback if sudo is unavailable (**needs approval; ~150 MB**) | OS packages, unpacked |
| `pip cache purge` / `npm cache clean --force` | Free ~636 MB (**needs approval**) | none |
| Prune old `~/.vscode-server` versions | Free up to ~4.8 GB (**needs approval**) | none |
| `git init` | Version control — strongly recommended | none |
| `npm install` (runtime) | `next react react-dom zod` + `playwright` | ~450–600 MB |
| `npm install` (dev) | `typescript eslint eslint-config-next @playwright/test vitest tailwindcss @tailwindcss/postcss @types/*` | included above |
| `curl` to `registry.npmjs.org` during install | Dependency resolution | network only |
| Anthropic API calls from the app | Only when `ANTHROPIC_API_KEY` is set; optional; demo works without it | possible cost — ask |

**Explicitly NOT requested:** Docker, a database server, any paid service, any hosted deployment.

### Proposed versions (pinned, lockfile committed)

`next@16.4.2` · `react@19.3.1` · `react-dom@19.3.1` · `zod@4.6.7` · `playwright@1.64.1` (browser revision must match cached `1248`) · `@playwright/test@1.64.1` · `vitest@5.0.5` · `tailwindcss@4.3.3` · `typescript@5.9.3` · `eslint@9` + `eslint-config-next@16.4.2`

### Command set for the project

```bash
npm run doctor      # preflight: node version, free disk, browser launch, allowlist config
npm run dev         # arena app  → http://127.0.0.1:3066
npm run demo        # demo web world → http://127.0.0.1:3101
npm run build       # production build (used for automation runs — faster, no dev HMR)
npm run start       # serve production build

npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
npm run test:unit   # Vitest
npm run test:e2e    # Playwright Test
npm run check       # lint + typecheck + unit   (the pre-commit gate)
npm run verify      # check + test:e2e          (the milestone gate)
```

`npm run doctor` is a project-specific script we will write in M0. It exists because the two environment blockers in this document must be detectable in one command rather than by a confusing Playwright error 20 minutes into an install.

---

## 5. Milestones and tasks

Re-sequenced against the spec's 30-day plan: Days 1–3 are **unblock + foundation** rather than build, and the demo world moves ahead of the AI workflow (spec §11 already says to protect "the controlled demo, reliable browser execution, evidence, and reports"). Every task below has a **verification command or observable check** — a task is not done until that check has actually been run and its output inspected.

### M0 — Unblock & foundation (Days 1–3)
*Gate: `npm run verify` green on a clean checkout, and `npm run doctor` reports a launchable browser.*

| ID | Task | Verification |
| --- | --- | --- |
| M0-T1 | `git init`, write `.gitignore` (`node_modules/`, `.next/`, `storage/`, `.env*`, `.tooling/`), commit the spec | `git status` clean; `git log` has 1 commit |
| M0-T2 | **PM/admin:** free ≥ 3 GB disk | `df -h /` shows ≥ 3 GB avail |
| M0-T3 | **PM/admin:** install Chromium system libraries | `npm run doctor` → browser launch OK |
| M0-T4 | Verify the cached browser revision matches `playwright@1.64.1` | `npx playwright install --dry-run chromium` reports **no download needed** |
| M0-T5 | Scaffold Next 16 + TS 5.9 + Tailwind 4 + ESLint 9 + Vitest + Playwright Test; wire all scripts in §4 | `npm run build && npm run check` green |
| M0-T6 | Write `tools/doctor.mjs` preflight (node, disk, browser launch, allowlist env) | `npm run doctor` passes; **and fails loudly** when the browser is missing |
| M0-T7 | Write `docs/DEVELOPMENT.md` (setup, troubleshooting, offline install notes) | A person following it from an empty shell reaches a running app |
| M0-T8 | One smoke unit test + one e2e test that loads the landing page | `npm run verify` green; the e2e report HTML produced |

### M1 — Demo world & missions (Days 4–7)
*Gate: a user can open a mission and manually reproduce a known defect; each defect has a test.*

| ID | Task | Verification |
| --- | --- | --- |
| M1-T1 | Zero-dep demo server (`node:http`): shop app with catalog, cart, login, search | `curl` against every route returns 200 |
| M1-T2 | Seed **3 defects** with documented expected-vs-actual (`demo/defects.md`): (a) cart total omits shipping, (b) invalid email accepted at signup, (c) search returns stale results after adding an item | 3 Vitest cases asserting the *actual buggy* behaviour (characterisation tests) |
| M1-T3 | `POST /__test__/reset` for deterministic per-run state | Two runs produce identical initial state |
| M1-T4 | Mission catalog in `src/domain/missions` (title, objective, target, difficulty, success criteria) | Unit test: every mission resolves to an allowlisted URL and ≥ 1 assertion |
| M1-T5 | Landing page + mission selection UI | e2e: navigate landing → mission list → select |
| M1-T6 | Arena shell layout: header, web world (iframe), squad, evidence, command area | e2e screenshot shows all regions; **no console errors** (spec §10.A) |
| M1-T7 | Loading / empty / error / completed states | e2e asserts each state is reachable |
| M1-T8 | Deploy a second mission (`m1-guard-the-gate`) with its auth defects | Each defect reproduced over real HTTP against a live `npm run demo`; visibility re-measured with every other defect on |
| M1-T9 | Deploy a third mission (`m1-double-charge`) with one checkout defect | Reproduced **by hand in a real browser** (screenshot inspected); the masking pair measured, and a guard added so only one of the pair may ship |
| M1-T10 | A player-facing way to reset the demo store between missions | The button empties the shop in the frame below it, in a real browser; every guard of the route exercised by a test that can fail |
| M1-T11 | Deploy a fourth mission (`m1-indistinguishable-buttons`) with one accessibility defect | Reproduced **by hand in a real browser** (accessibility tree read, screenshot inspected); the objective rewritten to point at what the defect actually changes, and the probe rewritten to ask the page the same question |
| M1-T12 | Bind the arena to the loopback interface, like the demo store | `ss -ltnp` shows `127.0.0.1:<port>`, never `0.0.0.0:<port>`; an e2e test fails if the running server answers on the machine's routable address |
| M1-T13 | Deploy the fifth mission (`m1-invisible-inventory`) with two inventory defects | Reproduced **by hand in a real browser** (screenshot inspected): the cart took 6 units of a 4-unit product, the product page read "In stock: -2", and the search still offered the sold-out product. Masking measured against the seven already shipping, with the *defect-off* contrast recorded as the column that makes the *defect-on* column mean something |

> **Note — how M1-T1/M1-T2 actually came out.** The plan above was written before any code and
> estimated **3 seeded defects**. The implementation shipped **14**, one injection seam each, with
> a characterisation test per defect plus a correct-baseline suite — 132 unit tests in total.
> `demo/defects.md` is generated from the registry, so it always describes the real set.
> The estimate was low; the structure the plan asked for — documented expected-vs-actual, an
> injection seam per defect, a test asserting the *buggy* behaviour — is what was built.
> M1-T8 was not in the original plan: it exists because D-022 requires each mission to be
> deployed one defect at a time, with the visibility re-measured, and the plan had assumed a
> single mission would cover the milestone.
>
> M1-T9 and M1-T10 came out of the same place. Three live missions share one store, so the state
> one mission leaves behind reaches the next — and the third mission's own evidence showed how
> quickly that turns into a false negative. M1-T10 (the reset button) is the answer to the trap
> the third mission exposed; D-024 records why it is a server route and not a control inside the
> store.
>
> M1-T11 and M1-T12 came out of the same place again. The fourth mission is the first one whose
> defect is not visible in what the page prints, so its objective had to be rewritten before it
> could be deployed: the words on the button are the same either way, and the thing the defect
> removes is the *name* the control announces. M1-T12 is the answer to a question D-024 left open
> — the arena bound `0.0.0.0` while the store bound `127.0.0.1`, and five stale servers were
> listening on every interface of the machine. D-025 records where the address is decided: one
> place, `tools/run.mjs`, so the four ways of starting the arena cannot disagree.
>
> M1-T13 came out of the catalogue running out, not out of a plan. Deploying the fifth mission
> made every mission in the catalogue live, which removed the state the false-negative e2e guard
> needed to run — so the guard was re-armed in the domain layer instead of deleted (D-026). The
> fifth mission also exposed a defect in a defect: the seeded stale search cached one result in
> one slot, and the nav's "Shop" link replaced it, so a player walking home the ordinary way saw
> a correct shop. The cache is now keyed per query, and the probe walks the route the objective
> describes (D-023 rule 3).

### M2 — Browser runner (Days 8–12)
*Gate: the runner completes a predefined mission against the demo and records evidence.*

| ID | Task | Verification |
| --- | --- | --- |
| M2-T1 | Zod action schema (8 action types) + rejection of anything else | Unit: `UNSUPPORTED_ACTION` for unknown types and bad args |
| M2-T2 | Allowlist + SSRF guard: scheme check, DNS resolution, block loopback/private/link-local/CGNAT/`169.254.169.254`, re-validate after **every** redirect | Unit: a table of ~20 hostile URLs, incl. redirect-to-private and `file:`/`gopher:` — all rejected |
| M2-T3 | Isolated browser context per run; separate profile; cookies cleared | Test asserts context isolation between two runs |
| M2-T4 | Executor: click/fill/select/read/wait/screenshot with per-action timeout | Integration test executes each action against the demo |
| M2-T5 | Action budget + wall-clock timeout + hard stop | Test: budget of 3 stops a 10-action plan and marks it `budget_exhausted` |
| M2-T6 | Evidence capture: screenshots, action log, console errors; quota + pruning | Test: cap enforced; storage path is inside the controlled dir |
| M2-T7 | Failure handling: browser crash, page timeout, target unreachable → `infra_failure`, **never** a fabricated bug | Integration test with an unreachable target asserts status is `infra_failure` |

### M3 — AI testing workflow (Days 13–17)
*Gate: AI-assisted runs execute against the demo without bypassing the action policy.*

| ID | Task | Verification |
| --- | --- | --- |
| M3-T1 | LLM adapter (server-only): provider from env, structured output enforced by Zod, timeout/retry/malformed-response handling, credentials never logged | Unit: adapter never returns a credential in any error string |
| M3-T2 | **Deterministic scripted planner** — the no-key path | Without any API key, a full mission plan is produced; `plannerMode === 'scripted'` |
| M3-T3 | Planner → validated plan (steps + expected assertions + risk class); invalid plans rejected and repaired, never executed raw | Unit: 5 malformed model outputs → all rejected, 0 executed |
| M3-T4 | Explorer + Chaos Tester suggestions, bounded by scope + budget + human confirmation for ambiguous actions | Unit: a suggestion exceeding budget is refused |
| M3-T5 | Verifier: deterministic assertions first (URL match, element visible, message present, field rejects input, demo-state record) | Unit: each assertion type has pass + fail cases |
| M3-T6 | Classification: `confirmed_failure` / `suspected_defect` / `infra_failure` / `blocked` / `inconclusive` | Unit: a crashed browser never yields `confirmed_failure` |
| M3-T7 | Secret-leak scan over logs, reports, screenshots | Test: inject a fake key, assert it appears nowhere |

### M4 — Interactive gameplay (Days 18–22)
*Gate: the player demonstrably influences the testing process.*

**Expanded on 2026-10-27** after the PM chose the **full campaign** (D-052): the mechanic set, the
v3 migration and the 150-action pool are the PM's answers, and the tasks below are what has to be
built for them. The original five tasks are kept; six were added, and one of them (M4-T7) is the
climax the others feed.

| ID | Task | Verification |
| --- | --- | --- |
| M4-T1 | Squad panel: Planner / Explorer / Chaos Tester / Verifier cards with live state | e2e: cards reflect run state transitions |
| M4-T2 | Player commands: investigate / edge case / inspect previous / verify / skip / end raid — **each wired to a real workflow or an explicit "unavailable" reason** | e2e clicks every command; no dead buttons (spec §10.A) |
| M4-T3 | Live evidence panel: current action, screenshot, history, errors, expected vs actual | e2e: evidence appears after each executed step |
| M4-T4 | Verify-suspected-bug flow with human approval | e2e: an unverified suspicion cannot be marked confirmed (spec §5.F) |
| M4-T5 | Raid progress + completion states; action budget visible | e2e: budget decrements and blocks at zero |
| **M4-T6** | **The lead market**: every lead carries its real price (its own action count), its real risk and its real reason; a lead that does not fit in the actions left is refused with the number left. **30 shipped leads** (6 per mission), each proved against a **broken shop** (rule 9). Plus the **quick look**: a 1–2 action probe that reads one thing | Unit: a lead's price is its step count; a lead over the budget is refused with the number left. Rule 9: every shipped lead is proved to fail on a broken shop and to pass on a whole one |
| **M4-T7** | **The re-verify**: a failed check becomes a card; verifying it **resets the store, rebuilds a plan that runs only the steps up to that check, runs it, and compares the two verdicts** — reproduces ⇒ confirmed, does not ⇒ *"not reproduced"*, and the report says which | Unit: the re-plan runs only the steps up to the check; a check that cannot be re-planned is refused with a reason. E2e: a card that does not reproduce is not filed as a finding |
| **M4-T8** | **The detective's board**: the player's own notes and pinned evidence — **in the browser, never in the database**, so the report cannot read it (D-052's second rule) | Unit: the report builder's inputs contain no player note. E2e: a note survives a reload and never appears in a report |
| **M4-T9** | **The campaign**: migration **v3** (one table `campaigns`, two columns `test_runs.campaign_id` and `test_runs.parent_run_id` — additive only), the **150-action pool** handed to each run as its own budget, the **shields** (**five, one per raid** — a reportable failure breaks one; the arena may not read which defects are switched on, D-052), the **wave chain**, and the reset policy (clean shop at a raid's start, clean shop on a re-verify, continuity inside a raid) | Migration test: v1→v2→v3 preserves every row; re-running is idempotent. Unit: the pool is enforced; a raid that starts with a dirty store resets it; a wave inherits the actions the wave before it had left. Rule 9: each of the three guards goes red when broken |
| **M4-T10** | **The clue**: `hintTh` — *"shown after a failed attempt, never before"* — unlocked when a raid finishes without a finding. The PM's own text; never the defect ids, never to the model | Unit: a clue is locked before a raid and unlocked after one that found nothing; the model prompt still carries no hint (D-046) |
| **M4-T11** | **The campaign report**: a page that is a function of the stored rows — the shields, the waves, the findings, the actions left, and what the campaign did not reach | E2e: every field is on the page; the same rows produce the same report as the builder does |

**The four rules the game may never break** (D-052): no number the game invented; the player's
notes never become a finding; the player's agency is over the investigation and never over the
truth; a refused probe is a win.

### M5 — Persistence & reports (Days 23–26)
*Gate: a completed mission produces a report another developer can follow from scratch.*

| ID | Task | Verification |
| --- | --- | --- |
| M5-T1 | SQLite schema + versioned migrations (never destructive) | Migration test: v1→v2 preserves data; re-running is idempotent |
| M5-T2 | Repositories for Mission / TestRun / TestStep / Evidence / BugReport (spec §7) | Unit tests per repository |
| M5-T3 | Report generated **from structured records only** | Test: report content equals the stored steps; no free-text invention |
| M5-T4 | Report fields: objective, steps, status, title, severity, confidence, verification status, repro steps, expected vs actual, evidence refs, next step | e2e: every field renders |
| M5-T5 | Rerun creates a **new** TestRun and leaves the old one intact | Test: two runs, two records, distinct ids |
| M5-T6 | Interrupted/failed runs never corrupt saved records | Test: kill mid-run, reopen DB, prior data intact |

### M6 — Stabilization (Days 27–30)
*Gate: full suite green, clean-environment setup tested, limitations documented, demo rehearsed.*

| ID | Task | Verification |
| --- | --- | --- |
| M6-T1 | Full `npm run verify`; fix regressions | Output inspected, pasted into PROGRESS.md |
| M6-T2 | Clean-checkout setup test (`git clone` to a temp dir → running app) | Documented transcript of the exact commands |
| M6-T3 | Security self-review against spec §9 (all 14 requirements) | Checklist with per-item evidence |
| M6-T4 | Document limitations honestly, including anything not achieved | `docs/LIMITATIONS.md` |
| M6-T5 | Rehearse the demo; capture screenshots | Demo script + screenshots |

### M7 — The squad becomes a team
*Gate: two agents work the target in turn, and what the team found is a function of the stored rows.*

**Added on 2026-11-01** after the PM chose the direction (*"ทีมเอไจเอนต์จริงในสนาม"*) and then
the shape (*"2 เอเจนต์ 2 runs ตามลำดับ"*). The design and the measurements behind it are in
[D-061](DECISIONS.md#d-061--the-arenas-ai-squad-becomes-a-real-team-of-agents): two agents that
act (the Explorer, then the Chaos Tester), two roles that judge (the Planner before, the Verifier
after), **in order** because the demo store is one world (`demo/server.mjs:122`).

| ID | Task | Verification |
| --- | --- | --- |
| **M7-T1** | **The agent a run belongs to** — an **additive** migration (v4) adding `test_runs.agent_role`; a check's agent is reachable from its run. `test_steps.agent_role` already exists and is pinned to `'runner'`; it stays pinned | Migration test: v1→v2→v3→v4 preserves every row; re-running is idempotent. Unit: a run carries its agent's role, and a check reaches its agent |
| **M7-T2** | **The team's two runs, in order** — the Explorer runs (its own plan, browser context and evidence directory), then the Chaos Tester runs, its plan built from an **approved suggestion** over the Explorer's evidence (the judgement that already exists, D-048). The 150-action pool is claimed by the claim that already exists (`reserveCampaignActions`, a single conditional `UPDATE`) | Unit: the second run starts only after the first has finished; a claim that would overdraw the pool is refused. Rule 9: the ordering guard and the claim go red when broken |
| **M7-T3** | **The squad panel reads the team** — two agents' cards, each with its own plan, progress and verdict; the Planner's and the Verifier's cards keep judging. The live-run registry gets **one entry per agent** | E2e: two agents appear, each with its own state, and the second does not overwrite the first |
| **M7-T4** | **The team is a function of the stored rows** — two runs, two sets of checks, two `bug_reports` rows; the campaign merge counts them. **No free text** in the builder, and no conclusion assembled by hand (M5's rule) | E2e: a reader with the database open finds the same thing the page found. Unit: the report builder's inputs contain no hand-written finding |
| **M7-T5** | **The guards are proved** — the D-047 method: a throwaway git worktree, one guard broken at a time, each shown to go **red**, no test weakened | `tools/proofs/m7-mutation-proof.py` — every mutation red, with the output pasted into PROGRESS.md |

**State (2026-11-02):** all five tasks are **built** — the migration (v4), the run's agent and its
team, the pure ordering judgement and its two wirings, the panel that reads the team, the team's
report as a function of the rows, and the rule-9 proof (**38 mutations, 38 red**). `npm run check`
is green (**1226 unit**) and `npm run test:e2e` is green (**62 e2e**). **The PM signed off on
2026-11-02.** The design and the two decisions it produced are [D-061](DECISIONS.md#d-061--the-arenas-ai-squad-becomes-a-real-team-of-agents)
and [D-063](DECISIONS.md#d-063--the-team-has-its-own-column-the-registry-remembers-two-runs-and-the-follow-up-belongs-to-the-agent-that-proposed-it).

**The four rules the team may never break** (D-061): one browser context per agent (D-032); the
plan gate is judged **per agent, before a browser is opened** (D-035); **rule 8** — one planner,
chosen once, no fallback for either agent; and **the strength of a check is a property of its
kind** (D-041/D-045) — no agent promotes its own guess.

---

## 6. Risks and mitigations

Ordered by exposure. **R1 and R2 are blocking** — no code can compensate for them.

| ID | Risk | L | I | Mitigation | Early-warning test |
| --- | --- | --- | --- | --- | --- |
| **R1** | **Chromium cannot launch** (missing libs, no sudo) | Certain | Fatal | PM installs deps (M0-T3). Rootless `.deb` extraction fallback if sudo refused. | `npm run doctor` |
| **R2** | **Disk 100% full, 602 MB** | Certain | Fatal | PM frees ≥ 3 GB (M0-T2). Install footprint kept minimal; no Docker, no native SQLite driver, evidence quota'd from day one. | `npm run doctor` |
| **R3** | Live API token committed in `.claude/settings.json` | High | High | Rotate; move to env var; keep the file out of git history; app never reads it. | grep the repo for token-shaped strings in CI/local check |
| **R4** | `playwright@1.64.1` expects a browser revision ≠ cached `1248`, forcing a 170 MB download we cannot afford | Medium | High | Pin `1.64.x`; verify with `npx playwright install --dry-run chromium` **before** installing (M0-T4); if it mismatches, test with the Python playwright driver's version or ask PM for space. | M0-T4 |
| **R5** | App has no LLM key; AI-generated plans are the highest-risk assumption in the spec | Certain | Medium | Dual-mode planner (M3-T2). The demo's full value does not depend on the LLM path. Demo mode is labelled `scripted` everywhere. | M3-T2 |
| **R6** | Model emits invalid/unsafe actions, or tries to escape the action schema | High | High | Zod validation at the boundary; unknown types rejected; no JS/shell execution path exists at all; budget + human confirmation for ambiguous actions. | M3-T3, M2-T1 |
| **R7** | Third-party sites refuse iframe embedding | High | Low | Demo uses iframe; external targets use a screenshot stream from the controlled browser (spec §5.B). | M1-T6, M5-T4 |
| **R8** | Evidence storage exhausts the disk | Medium | High | Per-run quotas, count and byte caps, automatic pruning, storage root gitignored and never outside the controlled dir. | M2-T6 |
| **R9** | `node:sqlite` is experimental on Node 22 and may change | Medium | Low | Confined to `src/db/` behind a repository interface; swappable for `better-sqlite3` without touching callers. A 20-line adapter is the only thing to rewrite. | M5-T1 |
| **R10** | `typescript@7.0.2` / bleeding-edge ecosystem churn breaks the build | Medium | Medium | Pin all versions exactly; commit the lockfile; no `^` on critical deps. | `npm ci` reproduces the build |
| **R11** | Demo-site state leaks between runs → flaky, non-reproducible evidence | Medium | High | Reset endpoint before each run; fresh browser context; state hash recorded in the run record. | M1-T3 |
| **R12** | 30-day timeline is optimistic once the blockers are counted | High | Medium | Scope cuts pre-agreed: cut arbitrary-URL testing and advanced gameplay before cutting reliability (spec §11). | PROGRESS.md burndown |
| **R13** | Framework coupling — Playwright/credentials leak into client components | Medium | High | ESLint `no-restricted-imports` for `src/app/**`; secrets never in `NEXT_PUBLIC_*`. | M2/M3 lint rules + M3-T7 |

---

## 7. Explicitly deferred (P1, only after P0 is stable)

User-defined objectives · more mission templates · JSON/Markdown export · saved test history · white-label. **Arbitrary-URL "Test My Website" is P0-listed in the spec but is sequenced last and stays default-off until the demo is proven** — it is the riskiest feature and the least valuable for the pilot.

---

## 8. What I need from the PM before starting

1. Approve the architecture in §3 (especially: separate zero-dep demo server; `node:sqlite`; dual-mode planner).
2. Approve or reassign the two blockers in §1.3 and §1.4 — both need someone with `sudo`.
3. Approve the dependency set in §4, or trim it.
4. Decide whether to `git init` and whether to touch `.claude/settings.json` (§1.6).
5. Confirm the milestone order in §5, or re-prioritise.

---

## 9. A second product — the VS Code extension

**This section is a pointer, not a milestone.** A VS Code extension specification was approved as a
**separate product** on 2026-10-29 (D-055). It has **its own** specification and **its own**
implementation plan, and **none of its milestones are in §5**:

| | |
| --- | --- |
| The extension's specification | [`docs/EXTENSION_SPEC.md`](EXTENSION_SPEC.md) |
| The extension's implementation plan | [`docs/EXTENSION_PLAN.md`](EXTENSION_PLAN.md) — milestones **E0 … E6** |
| Its decisions | [`docs/DECISIONS.md`](DECISIONS.md) D-055 … D-058 |

**§5 above is unchanged.** The arena's milestone list, its gates and its order are the arena's,
and the extension does not add a task to it. The extension **reuses** `src/domain`, `src/llm` and
`src/db` through a path alias and **does not modify** them (D-056); the only shared build files
are `eslint.config.mjs` (which gains a block that *protects* the arena) and the root `tsconfig.json`.

**The extension is queued behind this plan**, not beside it (D-058): the arena's `GAME.md` §7 UX
fixes come first, and the PM's sign-off on M4 and M5 comes before the extension's first line of
code.

On approval I will start **M0 only**, and report back with the actual output of every command before moving to M1.