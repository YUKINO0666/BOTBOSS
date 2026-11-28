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

### M8 — The room: an account per person, and the shop is per session
*Gate: two people sign in, each runs a mission against the demo store, and neither can see or touch the other's records — while the run's evidence is still the run's own.*

**Added on 2026-11-06** after the PM answered the three questions in
[the deployment proposal](DEPLOYMENT_SPEC.md): **A2** (the demo store's mutable state moves from
global to per session), **"a login at the first visit"**, and **C2** (the arena is reachable from
the open internet). The proposal, the measurements behind it and the reasoning are in
[D-071](DECISIONS.md#d-071--the-room-has-an-account-per-person-and-the-shop-is-per-session).

**C2 was the answer the proposal did not recommend**, so the milestone carries what C2 costs:
the session secret comes from the **environment** (never generated, never stored, never logged),
the session cookie is `HttpOnly` + `SameSite=Strict` + `Secure` wherever the transport is, the
sign-in route is **rate-limited**, and the demo store **never becomes public** — the arena
**proxies** it, so the only thing facing the internet is the arena itself.

**"A login at the first visit" is a name and a password.** On loopback a name alone could be an
identity, because the machine was the perimeter; on the open internet anybody can claim any
name, so the name is not the identity — the **password** is, and the password is stored as a
`scrypt` hash (`node:crypto`, **no new dependency**). The first visit **creates** the account;
after that the same form signs in. The password is never stored, never logged, never written to
the evidence, and never shown.

| ID | Task | Verification |
| --- | --- | --- |
| **M8-T1** | **The identity** — a `people` table and the two `person_id` columns (additive migration **v5**); `scrypt` hashing with a per-person salt; a **signed** session cookie (`HttpOnly`, `SameSite=Strict`, `Secure` when the transport is); `GET`/`POST`/`DELETE /api/session`; the sign-in page; the person resolver; the deployment configuration (bind host, public origin, session secret) | Unit: a cookie is refused when it is unsigned, tampered with, expired, or signed for another person; a password is never stored as itself. E2e: the sign-in route refuses a request from another site, and a refused sign-in leaves no cookie |
| **M8-T2** | **The rows are scoped** — every read and write of a run or a campaign names its person; a person sees only their own | Unit: person B cannot read, count, finish or spend person A's run or campaign. Migration test: v1→…→v5 preserves every row, and re-running is idempotent |
| **M8-T3** | **The shop is per session** (A2) — the basket, the promo code and the stock are keyed by the session cookie the store already has | **Rule 9**: the seeded-defect probes (D-023) are re-run and still pass, and the new isolation guard is broken on purpose and shown red |
| **M8-T4** | **The room is open** — the bind address is a setting and the loopback check becomes "the configured origin"; the demo store stays on loopback and the **arena proxies** it for the preview frame; the sign-in route is rate-limited; **D-025 is amended, not dropped**. *(Built as D-071 §8: the shop's **own auth pages are published** and the **proxy rate-limits the shop's door** — the PM's answer, 2026-11-06.)* | Unit: the bind address is never `0.0.0.0`; the proxy refuses any path the store does not serve. E2e: the frame loads through the proxy and the reset hook still refuses another origin |
| **M8-T5** | **The pages are per person** — the arena, the hunt, the reports and the board show only that person's work | E2e: two signed-in people, two hunts, and neither page shows the other's *(built as D-084: the live screens are **one screen per person**, the picture route asks **whose run** it is, and the two authorities — the live registry while a run is in flight, the rows once it is over — hand over to each other with no gap)* |
| **M8-T6** | **The guards are proved** — the D-047 method: a throwaway git worktree, one guard broken at a time, each shown to go **red**, **no test weakened** | `tools/proofs/m8-mutation-proof.py` — every mutation red, with the output pasted into PROGRESS.md |

**State (2026-11-07):** **all six tasks are built** — M8-T1, M8-T2, M8-T3, M8-T4, M8-T5 and
M8-T6 (the milestone's own proof: **107 mutations, 107 red**, and **the gate met**) — **and the
PM signed the milestone off on 2026-11-07** (*"ลงนาม M8"*). The sign-off came after the room's
**rehearsal** (`tools/room-rehearsal.mjs`), walked by hand, in seven pictures, which **found a real
defect in the arena's own report page**, now fixed (**D-089**) — and then **a second one**, the
room's 404, which told a **stranger** asking for a **hunt** that no **mission** carried that id;
one page now says **one true thing** for a path, a mission, a hunt and a run alike (**D-091**).
The last thing proved before the sign-off was the **mutation id rule** (**D-093**): one id names one
guard in one proof, and a **citation** must reach a guard — the renumbering found **one stale
citation** in the tree and fixed it. The suite is green at **1,704 unit (107 files)** and **86
e2e**. See
[docs/PROGRESS.md](PROGRESS.md) for the verification log and
[D-071](DECISIONS.md#d-071--the-room-has-an-account-per-person-and-the-shop-is-per-session)
for what the PM chose and what it costs — **§8** records M8-T4, the shop's window, and the two
answers the PM gave while it was built; **D-084** records M8-T5, the screen per person and the two
authorities that hand over to each other; **D-088** records the board being **per person** and the
PM's four answers; **D-089** records the report's own sentence, and why a page may not contradict
the rows beside it; **D-091** records the 404, and why one page may not answer about a **kind** the
reader never asked about.

### M9 — The roguelike: a new level, a new boss and a new objective every run
*Gate: two runs of the same game are not the same level — a new shop, a new boss and a new objective each time — and every boss the game can produce is caught by a check that fails when it is on.*

**Added on 2026-11-06** after the PM chose the direction (*"เกมอยากให้เป็นแนว Rougelike ที่ทุกครั้งที่เล่นจะสุ่มด่านใหม่"* — a
roguelike where every playthrough rolls a new level, with the AI as the level's author) and then
the shape: **A3** (new pages, new bosses and new objectives — the whole version), **"AI สร้าง"**
(the model authors the level), and **a category of items whose benefit depends on a condition**.
The reasoning, the two answers it rests on, and what it costs are in
[D-072](DECISIONS.md#d-072--the-boss-is-composed-not-invented--and-the-grammar-that-makes-every-one-of-them-judgeable)
and [D-073](DECISIONS.md#d-073--the-item-category-one-relic-one-condition--and-the-condition-decides-whether-it-helps).

**The one idea the whole milestone rests on:** a boss is **composed**, not invented. Every boss is a
**family** plus a **variant**, drawn from a catalogue written down in advance, and every family
declares **the kind of check that judges it**. So a boss that no check could catch **cannot be
asked for** — the guarantee is not a promise, it is an **enumeration**: the grammar is finite, it
can be counted, and every instance it can produce is proved against the real shop (on → the check
fails; off → the check passes). That is rule 9 applied to a *generator*, and it is stronger than
what the seeded defects have today, where each is proved one at a time.

**M9 starts after M8.** D-071 moves the shop's mutable state to **per session**, and M9's level
scenario rides on that — which is better for a roguelike, because two players never share a
level's numbers. The migration is therefore **v6**; M8-T1 takes v5.

| ID | Task | Verification |
| --- | --- | --- |
| **M9-T1** | **The fault grammar** — the catalogue of fault families: the public face (the guarantee), the private face (the symptom), the **judging check kind** and the step it needs, the area, the difficulty, the closed list of variants; the instance type and the enumeration; and the **public brief** — the only thing a player or a model's prompt may hold | Unit: every family's check kind exists and the `CHECK_NEEDS` table answers for it; every family is judgeable by a route that contains the step it needs, and a route that does not is **refused with a reason**; every instance round-trips the schema and an unknown family or variant is refused; **the public brief carries no symptom and no family id**; the catalogue and the shop's registry agree **in both directions** |
| **M9-T2** | **The level descriptor** — the strict Zod shape of a level: its seed, its page archetypes, its products, its boss instance, its objective, its route; the **public** and **private** faces kept apart | Unit: a level carrying a private field in its public face is refused; a level whose objective names the boss's symptom is refused; the descriptor round-trips |
| **M9-T3** | **The shop's active scenario** — the shop reads its products, its rules and its **armed fault** from the active scenario, with the **default scenario byte-identical to today's**; the arming endpoint is server-only, guarded like the reset hook, and **not in the runner's allowlist** | The existing characterisation tests still pass **unchanged**; rule 9: the armed fault is caught by the family's declared check and is not caught when it is off |
| **M9-T4** | **The generated pages** — a catalogue of page archetypes the shop already knows how to render, filled with the level's own content; every piece of model-written text bounded by a schema and escaped by the shop's own `esc()` | Unit: no raw markup reaches the page; a page outside the catalogue is refused; the default pages are unchanged |
| **M9-T5** | **The level's own allowlist** — the run's target policy is built from the level's closed list of paths and product ids | Unit: a path outside the level is refused; the arming endpoint is unreachable from a run |
| **M9-T6** | **The records** — an **additive** migration (v6) for the levels, their runs, the items and the person's own inventory | Migration test: v1→…→v6 preserves every row, and re-running is idempotent; a migration that would destroy data is refused when it is applied |
| **M9-T7** | **The guards are proved** — the D-047 method: a throwaway git worktree, one guard broken at a time, each shown to go **red**, **no test weakened** | `tools/proofs/m9-mutation-proof.py` — every mutation red, with the output pasted into PROGRESS.md |
| **M9-T8** | **The level's author (the model)** — the model picks the page archetypes, the products, the boss instance inside the grammar and writes the objective; the answer is parsed against a strict schema and refused when it cannot be used | Unit: a model that names a family no check can judge is **refused**; a model that writes the objective as a symptom is refused; the prompt holds neither the family id nor the symptom |
| ↳ | **M9-T8 as built** (2026-11-09) — the built thing is **narrower** than the row in one place and **wider** in another, and both are the PM's answers (2026-11-08). **Narrower:** the model does **not** pick the products — the **app** draws them (`drawContent`), because a level's content is the app's own vocabulary and the arena must never learn what a product or a task is (D-085); the model picks the **boss**, the **scenario**, the **kinds of page** and the **objective in two languages**, and nothing else. **Wider:** the answer is not merely *"parsed against a strict schema"* — it is **judged**, in **eight refusals in a fixed order** (`levelFromDraft`): the draft is not a draft → the boss code names no family → the family is **not offered** (the catalogue says why) → the family belongs to **another app** → the scenario is not one of that family's → the family **cannot be judged** along the route → the app **cannot draw** the content → and last the **level's own rules**. All of it **before a browser is opened**. The **prompt** shows the boss's **public face** and nothing else — the code, the two names, the area, the difficulty, the promise, and each scenario by **id** and by the pages it walks — and **no** family id, **no** symptom (either language) and **no** scenario's note; a prompt that would carry the answer with it is **not sent at all** (`UNSAFE_PROMPT`). The **diagnosis** is a **difference** (the symptom's content words **minus** the words the project already says in public) and it is measured **per family**, on the family's **own** words — because the arena's shared labels are said about **every** boss alike and so identify nobody, yet measured over the real catalogue they do carry words that are one family's diagnosis. Two variant ids genuinely spent a diagnosis word and were **renamed** (BK-04, HD-04 — the TB-01 precedent); the **shape** keeps its old name and nothing in `demo/` moved. **One retry**, and only for an answer that arrived and was unusable; a timeout or a rate limit is not retried | The **guard lives in the source** (`src/domain/rogue/level/prompt-guard.ts`), not in a test — a rule written inside a test cannot be shown to fail, because breaking it only weakens the test. **Rule 9: 30 mutations, 30 red** for the two authors (M1259–M1288, in the whole file: **176 mutations, 176 red**, measured 2026-11-09 from a byte-identical copy of the tree). **Two of the thirty were green the first time round** — M1278 (the level carries its own seed, so the test was asserting the wrong thing) and M1288 (the *shape* still varied with the seed) — and both were fixed by **strengthening and adding a test**, never by weakening one. **60 new unit tests** (17 + 14 + 14 + 15); typecheck clean, lint **0 errors** (**1 warning** in another session's file), **1855 unit (117 files)** and **86 e2e** green. **Not proved:** the **live API call** — the model path is proved against a **faithful fake provider**, and there is **no key** here. **Not built:** the **door**, the **plan** and the **report** for a level (M9-T10–T12), so **nothing runs a level yet** |
| **M9-T9** | **The level's author (no key)** — the grammar's own deterministic draw, labelled `procedural`; **no fallback** between the two authors, chosen once from the environment (D-046's rule, D-072 §4) | Unit: with a provider configured, a model that refuses does **not** produce a procedural level; without one, the level is procedural and says so |
| ↳ | **M9-T9 as built** (2026-11-09) — the draw is **pure**: the **seed** is its only input — no clock, no `Math.random()`, no network, no model — so the same seed draws the same level on every machine and every run (D-072 §3), and a record that names a seed means **one** level and not several. The seed decides **the boss** and **the catalogue**, not only the seed string the level carries — which took **two** tests, not one: comparing whole levels proves nothing (the level carries its own seed), and the *shape* comes from the scenario, so the scenario has to be **held still** before the catalogue can be shown to follow the seed. The objective is the family's own **guarantee** in both languages, so it is public by construction and legal by construction — the guarantee cannot spend the symptom's words, because those words are exactly what the guarantee is held not to spend | The **no-fallback** rule is **one decision in one place** (`src/runner/orchestrator/level-author-factory.ts`): no provider → the **procedural** author; a provider → the **model** author; and a model path that cannot write a level **refuses** (`NO_MODEL`, `INVALID_LEVEL`, `UNSAFE_PROMPT`) rather than quietly drawing one and calling it `llm` (rule 8, D-046). An operator who wants the drawn path says so: `BOT_BOSS_LLM_PROVIDER=none`. **Rule 9: 30 mutations, 30 red** for the two authors together (M1259–M1288; the whole file **176 mutations, 176 red**). **15 new unit tests** for the draw on its own. **Not built:** the **item** (M9-T13–T16), and the drawn catalogue is **finite** — the draw can only produce a boss the grammar already holds, which is the point (a boss no check can judge cannot be asked for), but it does mean the **model** path is the only one that can surprise |
| **M9-T10** | **The level's door** — the third door beside the mission door and the hunt door: create a level, arm the shop for that person's session, prepare the plan, show it, and confirm it (D-035) | E2e: a level is created, its plan is shown, a person confirms it, and the run finds the boss |
| ↳ | **M9-T10 as built** (2026-11-12) — the door does **three** things, and everything else is **derived**: it **draws** the level (D-099), **arms** the shop for it, and **runs** the plan — and the plan itself is derived by pure code from the level (`src/domain/rogue/level/plan.ts`), because a door that wrote the plan itself would be a **second answer** to *"what does this level mean?"*, and two answers that cannot be told apart are one answer that cannot be proved. **The browser may send two things, and nothing else**: `prepare` with **no parameters at all** — a body that named a level would be a request choosing its own boss, and the boss is the **private face** (D-072 §5) — and `confirm` with the plan's **id** and the **name** of the person approving it; the plan itself is **not** sent, because a digest is a hash and not a secret, so a client that could send a plan with a matching digest could send a plan of its own making and the approval would be a formality (D-044). **The world's name is a capability** (D-079): a level is played in a **fresh** world, because a world that was already standing would carry a basket the level did not put there, and the name is held in the **world registry** — never in the plan, the evidence, the report, the URL, the database or the client. **The level and its boss are written down before the shop is armed**, so a store that will not take the row stops the preparation **before** a fault is switched on in a shop nobody holds the plan for. **The refusals are words, and each one is its own code**: `NO_SCENARIO` and `WRONG_SHAPE` are **two refusals on purpose** (*"this level is wrong"* against *"this shop is wrong"*), and the confirmation's own — `NO_NAME`, `UNKNOWN_PLAN`, `NO_RUNNER`, `NO_WORLD` — are a third and a fourth. **Rule 9: 38 mutations, 38 red** (M1323–M1360), measured 2026-11-12 from a byte-identical copy of the tree; the **e2e** is the acceptance criterion in the plan's own words, and the suite is **92 passed** — the door's own two among them. **One thing the proof found, and it was in the harness**: six mutations had been recorded as proved that had proved nothing — a test file that could not be **collected** exits 1, and every proof script read that non-zero exit as *"the guard went red"*; the rule is now **one rule in one place** (`tools/proofs/proof_rules.py`) and it says **five** things — `GREEN`, `RED`, `SYNTAX`, `BROKE`, `ERROR` — and **the whole tree travels**, not only the files the proof names (D-104). **Not built:** the **report** (M9-T12) and the **program** (M9-T20); the **live API call** is not proved | The guards live in the **source** (`src/runner/orchestrator/level-runs.ts`), not in a test — a rule written inside a test cannot be shown to fail, because breaking it only weakens the test. The **e2e** (`e2e/level-door.spec.ts`) is end to end: the real arena, the real route, the real browser, the real demo store and the real database on disk. It proves the **acceptance criterion** in the plan's own words — *a level is created, its plan is shown, a person confirms it, and the run finds the boss* — and the four facts beside it: the boss's **public** face is on the screen and the family is **not**; the shop is **still empty** when the plan is shown, checked against the **store** and not against the screen, because a screen could be showing a picture of a shop; the check the plan expected to fail **did** fail; and the records name the **level** and not the boss, read with raw SQL, so a reader with the database open finds the same thing the page found. **One claim the e2e had to be taught**: the boss's family is drawn at random, so a trace that waited for a **basket** would pass on a shopping boss and fail on a sign-in boss — the very defect the product is judged for, written into the test. So the trace is read in the two ways that hold for **every** boss — the shop holds **one** world, the one the level armed, and the run's own **action log** holds every step with what the shop answered — and a step that found nothing is in the log too, because a boss about a message that is **missing** is judged from a read that found nothing |
| **M9-T11** | **The level's plan** — the plan and its checks for a generated level, built from the level's own numbers, and validated by the plan schema that already exists | Unit: a plan for a level is refused when a check could never be answered by its own step |
| **M9-T12** | **The report carries the level** — the level's seed, its boss family, its author and its item are **rows**, and the report reads them; the `levelMode` label is on the page and in the export | E2e: a reader with the database open finds the same thing the page found; a run that found nothing carries no classification, as before |
| ↳ | **M9-T12 as built** (2026-11-13) — the report **reads the rows** and never **redraws** the level (D-072 §7 rule 4): `findLevel` asks the `levels` row in a **scoped** statement, and the boss is read from the row's **brief**. **One conflict was recorded rather than settled silently** (D-105): the row above says *"its boss **family**"*, and D-072 §5 says the family id is the **private face** and stays on the server — **the spec wins**, so the report names the boss by its **code** (`BOSS-07`, a name that says nothing), its area, its difficulty, its name in two languages and the promise the shop makes, and the family id reaches **neither the report, the page, the browser, the evidence nor the database**. A brief that carries a `familyId` is **refused by the parser**, not **trimmed** — a trimmed brief would still have been *offered* to the parser, and the offer is the thing to refuse. The `levelMode` label is the level's **author** (`procedural` | `llm`) and sits at the **report's root** beside `plannerMode`, because the arena has **no export yet** (JSON/Markdown are **P1**) and a label that lived only in a page would be lost the moment the report was exported. The two are kept apart on purpose: a reader who saw `llm` in the plan's slot and `procedural` in the level's slot is looking at **two facts**. A level run names **no mission**, so the report's **objective** is the level's own sentence, and every sentence the level's block shows is **looked up** by a word the row holds — no free text in the builder. The **item** the row names is **not** in the report yet: a level's run is not in the inventory's reach, and the report says nothing about an item it cannot see | The **e2e** (`e2e/level-report.spec.ts`) is the plan's own acceptance criterion, in its own words: a **real** level is drawn at `/level`, a **person** confirms it, the report is read **twice** — once on the page and once with **raw SQL** against the database on disk — and the **seed**, the **app**, the **author** and the **boss's code** are the same in both. The page's **whole body** is read for the family id and does not carry it. A run that found **nothing** carries **no classification**, as before. **Rule 9: 17 mutations, 17 red** (M1401–M1417); the **harness's own proof** is **19 mutations, 19 red**, and it grew **P119** because the M9-T12 proof found **a real red filed as a broken file** — the rule asked *"could the file be parsed?"* before *"did a test fail?"*, and a guard whose subject is a `SyntaxError` thrown at run time was read as a file that does not parse (D-106). **Not built:** the **export** (P1) and the **Thai** objective in the row — putting it there is a **migration**, and a migration is the PM's word |
| **M9-T13** | **The item category** — the catalogue of items, the condition language and the effect language, both pure; the item **fires only when its condition holds** and the report says whether it fired and why | Unit: each item fires on a run that meets its condition and does **not** fire on one that does not; an item never turns a value into a rule |
| **M9-T14** | **The inventory** — an item is unlocked by a run that filed a finding, and **one** item is equipped for a run; the server keeps it and the browser names it by id (D-044) | Unit: person B cannot equip person A's item; a client that sends an item of its own making is refused; the equipped item is **inside the plan's digest** |
| **M9-T15** | **The item's effects in the run** — `extraLeads`, `retryFailedAction`, `freeSourcePeek`, `freeReverify`, `forgiveOneInconclusive`; `extraActions` only if the PM approves the bound change | Unit: each effect changes the run exactly as it says and no further; the permitted action set is **not** widened |
| **M9-T16** | **The guards are proved (the item half)** — the D-047 method, again | `tools/proofs/m9-mutation-proof.py` — every mutation red, with the output pasted into PROGRESS.md |

**The app kinds (D-085, the PM, 2026-11-06).** *"แต่ละด่านไม่จำเป็นต้องเป็นเว็ปร้านค้า จะเป็นเว็ป หรือ โปรแกรมอะไรก็ได้ เหมือนจำลองการที่ tester ต้องเข้าไปตรวจสอบ project ต่างๆ"* — a level need not be a coffee shop. The **app kind** becomes a **parameter of the level**, and the app kinds are: the `shop` (the first), `tasks` (a to-do board), `booking`, `helpdesk` and `terminal` (a **program** with a command line, presented as a terminal **page** — so no new action kind, no second runner, and rule 4 does not move). These six tasks land **before** T6, because the records, the authors, the door, the plan and the report all carry the app kind.

| ID | Task | Verification |
| --- | --- | --- |
| **M9-T17** | **The app catalogue** — the app kind is a parameter of the level: the closed catalogue of **projects under test**, each with its own surfaces, paths, content shape, copy slots and fault families; the level's descriptor becomes a union on the app kind; the allowlist and the copy are read from the app kind; the **shop is the first kind** and its behaviour does not move | Unit: a level naming an app kind nobody knows is **refused**; a surface the app kind does not have is refused; the shop's default pages and the **34 seeded-defect probes pass unchanged**; the default scenario's bytes do not move |
| ↳ | **M9-T17 as built** (2026-11-06) — two places where the built thing is **narrower** than the row, both recorded in **D-085 §7**: the app kind carries **no fault family** (the families stay in the private face, keyed by the app, because the app kind is a shape a client may import), and the descriptor is a union on the app kind **in effect** — the app decides the level's shape — rather than a Zod discriminated union (an app's content schema is a **value**, not a type) | The level and its app are held to **one** judgement (`src/domain/rogue/level-app.ts`), so the private level and the public one cannot disagree; the app's name is narrowed **when it is parsed**, so a level that survived the parse names an app that is in the catalogue. **Proved: 99 mutations, 99 red** (`tools/proofs/m9-mutation-proof.py`, M1201–M1211), **1687 unit** green, **82 e2e** green (against the store that was already running — the store has to be restarted before that figure covers the catalogue-carrying store). **One guard cannot be proved yet** — *a boss belongs to one app* — because the catalogue holds one app; it becomes provable at **M9-T18** |
| **M9-T18** | **The second app — the task board** — a to-do board with its own surfaces, content, copy slots and faults; the demo hosts it as an app of a world | Rule 9: each of its families is proved **on → the check fails, off → it passes**; its default pages are proved byte-for-byte against the app of today |
| ↳ | **M9-T18 as built** (2026-11-07) — the rule that makes a world **one app** is **the scenario's answer**: the board's scenario says `app: 'task-board'` (**required**, so a board cannot be armed into the shop) and the shop's says nothing, where absent means the shop — one rule, one function (`appOfScenario`, `demo/apps.mjs`), read by the **dispatcher**, the **scenario** and the **arming door** alike. So the built thing is **narrower** than the row in one place and **wider** in another: narrower, because a world's app is **not a parameter** — it is **derived from the scenario** and cannot be chosen separately (a second answer would be a second world); wider, because the **board's data** (its tasks, its rules, its words, its faults) is the board's **own**, not the shop's with another name — the board brings **four surfaces** (`board`, `card`, `sprint`, `filter`), a **reach table** (the move belongs to the board, the way the basket's operations belong to the basket), **its own scenario shape**, **its own copy catalogue** and **its own registry**, and each app's paths **404 in the other's world**. The families live in the **private face**, keyed by the app (D-085 §7's rule, unchanged) | The store's router **dispatches once**; the words are checked against **that app's** catalogue; the arming door still takes the scenario and the words **together — both, or neither**; the app kind brings **no fault family**. Rule 9 through the **real check** — the real verifier over the real executor's outcomes against the real pages in a real browser: **TB-01** (`amounts_match`, a **rule**, both sides the board's own numbers) **fails on, passes off**; **TB-02** (`text_lacks`), **TB-03** and **TB-04** (`element_present`) — **values**, so a failure is a `suspected_defect` — **fail on, pass off**. The board's defaults are locked by **two checked-in fixtures** (words and pages), and the shop's behaviour does not move: the **34 seeded-defect probes** pass unchanged. **Proved: 112 mutations, 112 red** (`tools/proofs/m9-mutation-proof.py`, M1212–M1224 added, 2 re-aimed), **1729 unit** green (**2 red from the other session's stale `E258` anchor** — not this task's), **86 e2e** green (against the store that was already running — the store on 3101 is **stale**, predating the board, and restarting it is the PM's call). **Not built:** the **door**, the **plan** and the **report** for a level (M9-T10–T12), so **nothing runs a board level yet** |
| **M9-T19** | **The third and fourth apps — booking and helpdesk** — the same shape, two more projects under test | Rule 9, for each family of each app; the app catalogue refuses an app kind that is not built |
| ↳ | **M9-T19 as built** (2026-11-07) — *"the same shape, two more projects under test"* is **D-094's rule applied twice more**, and **no second rule was invented**: the desk's scenario says `app: 'booking'` and the helpdesk's says `app: 'helpdesk'`, each **required**, so a desk cannot be armed into the shop and a helpdesk cannot be armed into a desk — one function (`appOfScenario`, `demo/apps.mjs`) read by the store's **dispatcher**, the store's **scenario** and the store's **arming door** alike; the store **dispatches once**, so each app's own paths **404 in the other's world**; the words are checked against **that app's** catalogue (the arming door still takes the scenario and the words **together — both, or neither**); and the world's paths come from the **app kind's reach table**, so a desk's run touches the desk's pages and the desk's **operations** — the booking belongs to the desk, the way the basket's operations belong to the basket — and nothing else | Rule 9 through the **real check** — the real verifier over the real executor's outcomes against the real pages in a real browser: the **nine families** are proved **on → the check fails, off → it passes**. **BK-01** and **HD-01** are `amounts_match` **rules** — the day's own total against the day's own prices, the queue's own count against the queue's own groups, **both sides the app's own numbers** — so their failure is a **`confirmed_failure`**; the other seven are **values** and say **`suspected_defect`** (D-041, D-045 — the strength is a property of the **kind**, looked up in code, so a plan cannot promote its own guess). The catalogue **refuses an app kind that is not built**, by name. The two apps' defaults are locked by **four checked-in fixtures**, and the shop's behaviour does not move: the **34 seeded-defect probes** pass unchanged. **Proved: 135 mutations, 135 red** (`tools/proofs/m9-mutation-proof.py` — **M1225–M1247** added; **M1212**, **M1214** and **M1223** re-aimed because the code they named moved when the app became the scenario's answer and the catalogue grew from two kinds to four), run from a **byte-identical copy** of the tree so the shared checkout's `.git` was never written to; **1778 unit** green (**112 files**), lint **0 errors** (**1 pre-existing warning** in another session's file), typecheck **clean**, and the e2e at **85 passed / 1 failed** — the one failure is `e2e/states.spec.ts:36` (*shows the Web World as still-being-checked while the arena streams in*), which is **not this task's** and was **traced to the byte**: the pending state **is** in the served document (36,175 bytes, the fallback at byte 12274, React's `$RC("B:1","S:1")` at byte 36136), so the **product** streams it correctly; under the test's 3000 B/s throttle the **render-blocking stylesheet** lands **~500 ms after the document's last byte** (+13.99 s against +13.50 s), so Blink never lays the page out while the fallback is in the DOM and the element is **attached but never painted** — the test asserts a *painted* state that no connection ever produces, and **no test was weakened** to get that number. **Not built:** the **door**, the **plan** and the **report** for a level (M9-T10–T12), so **nothing runs a desk or a helpdesk level yet**; the two apps are **not published to the room** (so they have **no e2e** of their own); the **program** is **M9-T20** |
| **M9-T20** | **The fifth app — the program** — a command line in a terminal **page**: the tester types with the actions that already exist and reads the output with `read_text`; a program that prints numbers the program itself computed, so the rule between its own numbers is judgeable | Unit: the terminal's commands are typed and read with the **existing** actions — the permitted action set is **not** widened; rule 9 for its families |
| ↳ | **M9-T20 as built** (2026-11-13) — the program is the **ledger** and the **terminal** is its **page** (D-107): the PM's name correction is recorded, so the fifth app kind is `ledger` and `terminal` is the name of its **surface** — a name that can lie is worse than no name (rule 8), so `app: 'terminal'` is **refused by name** and the page is not an app. The rule is **D-094's** rule applied a fifth time and **no second rule was invented**: the ledger's scenario says `app: 'ledger'` (**required**, so a ledger cannot be armed into the shop) and the shop's names nothing, one function (`appOfScenario`) is read by the store's **dispatcher**, the store's **scenario** and the store's **arming door** alike; the store **dispatches once**, so each app's own paths **404 in the other's world**; the words are checked against **that app's** catalogue (the arming door still takes the scenario and the words **together — both, or neither**); and the world's paths come from the app kind's **reach table**, so a ledger's run reaches **`/terminal` and `/terminal/run`** and nothing else. The **terminal is a form, not a shell** (D-085 §3): the tester **types** with a `fill` and presses **Run** with a `click` — the actions that already existed — and reads the output with `read_text`; the **permitted action set is not widened** (spec §9 rule 4), the `click` is the one step that may change the target's state and so it carries **why**, and the text the tester typed never reaches the evidence (D-036). The ledger brings its own **transactions** (money in and money out, and the **kind** carries the sign so a number can never mean two things at once), its own **rules** (the minimum balance), its own **words**, its own **faults** and **four named seams** | Rule 9 through the **real check** — the real verifier over the real executor's outcomes against the real pages in a real browser: the **four families** are proved **on → the check fails, off → it passes**. **LG-01** (`amounts_match`) is the program's **rule** — the total of a statement against the entries printed **above** it, both sides the program's **own** numbers — so its failure is a **`confirmed_failure`**; **LG-02**, **LG-03** and **LG-04** (`text_contains`) are **values** and say **`suspected_defect`** (D-041, D-045 — the strength is a property of the **kind**, looked up in code, so a plan cannot promote its own guess). The output block is **always on the page**, so *"the program said nothing"* is an answer the check can judge and not a missing page — an empty output is a **fail**, never an **inconclusive**. The ledger of today holds **three withdrawals and no credits**, so the balance is **-6,050**, below the minimum of zero, and the four faults do not mask one another. The defaults are locked by **two checked-in fixtures**, and the shop's behaviour does not move: the **34 seeded-defect probes** pass unchanged. **Proved on 2026-11-13:** the **15 mutations** (**M1418 – M1432**) are in `tools/proofs/m9-mutation-proof.py` and the guards are in the test files — the proof over the **whole file** reads **280 mutations, 280 red**, and the suite is green at **2142 unit (128 files)** and **93 e2e passed**. **One finding, fixed rather than left alone:** M1429's first form filed the program's family under another app **in the source**, and the catalogue parses itself when the module is loaded — so the schema refused it at *import*, the test file could not be collected, and the harness read that as `BROKE` instead of the red it was (D-104, D-106); the guard was real but stood where **no test could see it fail**, so it was **given a way to fail** (a run-time refusal in `tests/unit/rogue-fault-grammar.test.ts`) and the mutation was **re-aimed** — **no test was weakened**. **Not built:** the **walk**, the **plan** and the **door** for a ledger level (the PM's scope: *"ยังไม่มี level ของโปรแกรมให้เล่น"*), and the terminal is **not published to the room** (the PM's answer) |
| **M9-T21** | **The guards are proved (the app half)** — the D-047 method over the app catalogue and the apps | `tools/proofs/m9-mutation-proof.py` — every mutation red, with the output pasted into PROGRESS.md |
| ↳ | **M9-T21 as built** (2026-11-14) — the apps were proved **app by app** (M9-T17 … T9-T20), so what no task covered were the guards an app holds **about itself**; the audit found **five families of them with no test that could fail**. The **finding**: every app kind holds **two lists** — the shapes it **performs** (`*_SCENARIO_SHAPES`) and the **plans** its drawer draws them with (`*_SHAPE_PLANS`) — the grammar checks a family's shape against the first and the drawer looks it up in the second, and **nothing held the two together**: a shape in the first and not in the second is a boss the catalogue offers and **nobody can be sent to play** (the drawer refuses it, the door refuses the level). The two lists stay two lists — the plans are the app's own numbers and the shapes its own vocabulary — and a **test** holds them together, the way the copy bounds are held. The other four guards: the drawer **refuses a shape it does not perform**; the drawer **never serves what the app cannot serve**; the **store refuses the words of an app it does not host**; and **a world is one app** — the narrowing inside each app, the second lock beside the store's dispatch (D-094) — each with a **canary**, so an app that refused every world would not pass | **29 new unit tests** (`tests/unit/rogue-app-guards.test.ts`) and **20 new mutations** (**M1433–M1452**), and the app half's proof reads **82 mutations, 82 red** (M1201–M1247 and M1418–M1452), with the output pasted into `docs/PROGRESS.md` — and the **whole file** was run as well, on the **committed tree**: **300 mutations, 300 red**. **One finding, fixed rather than left alone:** the five mutations that took the drawer's refusal away came back **green** — the content the drawer cannot serve **cannot arise from the drawer alone** (the drawer builds it from the app's own plan, and the app's own schema accepts it), so the refusal is a **last line**. The five were **re-aimed** into **compound** ones — the **subject** (the plan draws an empty catalogue) and the **protection** (the drawer serves it anyway) together — and the reason is written down beside the mutation: **one guard, two edits**. **No test was weakened**, and **nothing in the product changed** — the guards were already in the source; what was missing was the test that could see them break. The suite is green at **2171 unit (129 files)**; the **e2e was not re-run** (no product code changed, and the build writes to the shared `.next` another session is serving). **Not built:** the **walk**, the **plan** and the **door** for the board's, the desk's, the helpdesk's and the ledger's levels — the level's door arms the **shop** |
| **M9-T22** | **The app brings its own plan, and the second app can be played** — the level's plan stops holding **one app's** rules: each app answers with its own steps and its own check, and the **board** is played end to end — the door arms **the app the level is a level of** | Rule 9 over the apps' own plans — the board's walks, the board's refusals, the door's arming and the table that wires an app to the plan it brings; and the board's four bosses proved **on → the check fails, off → it passes** through the **real** verifier |
| ↳ | **M9-T22 as built** (2026-11-14) — the plan module held the **shop's** rules — its names, its account, its catalogue, its walks — and refused every other app with one sentence about the shop, so a board, a desk, a helpdesk and a program could not be played at all. **The app brings its own plan** (D-085's rule, one step further): the shop answers with its own steps and its own check, the board answers with its own, and the plan module is left with what is the same for every app — binding the check to its step, the budget, and the catalogue's judge. **The table is server-side, and the private-face guard said so**: the first form put the builder on the app kind, and `tests/unit/rogue-app-kinds.test.ts` fired — the app kind's modules are **in the client's reach** (the public level names its app) and a walk table is keyed by the **family's own id**, which is the boss's identity. The guard was right, so the app kind's shape is unchanged and the table lives beside the level's plan (`src/domain/rogue/level/app-plans.ts`). **The person names the app** (the PM's answer, D-110 §4): `prepare` carries the app and **nothing else**, and the app is **public** — the catalogue is in the client's reach and the public level names its app — so naming it says *what to test* and not *what is wrong with it*; **D-103's rule does not move**, because a `prepare` still names no **level** and nobody chooses their own boss. The name is checked against the **catalogue** before anything is drawn (`NO_APP`, with the catalogue's own reason), the author is asked for **that** app, the **app's own** schema is asked about the scenario, and the door arms **the app the level is a level of**. The app kind's public half gained the app's **name** in two languages (not a level's to write — a level that could rename the board would make the room's own buttons lie) and **`playable`** — a public statement about the arena and not about the boss, held to the **server's** walks by a **test** (D-108's rule: two lists, one test) | **The board is playable**: four walks — the sprint's points against the total the sprint prints (a **rule**, so its failure is a `confirmed_failure`), the Done filter's list against an open task's title, the move control named by what it announces, and the notice a sprint over its capacity must print — and **every boss the board can offer is found** through the real orchestrator, the real store, a real browser and the real verifier: **on → the check fails, off → it passes**, for all four families and all four variants. The **door** plays it: a `prepare` that names `task-board` arms the board in a world of its own and shows a plan that walks `/board` and `/sprint`, and nothing the shop owns. The shape of the walk's own item grew a field: `price` is now `amount` (a price, or a quantity of story points) and `state` carries the app's own state of a thing (a task's column). The shop's refusals moved with the shop's rules, so **sixteen of the proof's anchors named code that had moved** — the proof **refused to run** and said which mutation had gone stale and in which file (D-104's own rule), and each anchor was **re-aimed at its new home**. **Rule 9: 321 mutations, 321 red** (M901–M1473), measured on the tree this commit carries — and the proof's **first** full run found **three guards no test could fail** (the board's other three walks, which the board's plan test never walked): the **test** was given a way to fail, not the mutation taken away. **The e2e** reads **95 passed** — the 93 that were green before, and the **2** that walk the board's journey through the room. **Not built:** the **desk's, the helpdesk's and the ledger's walks** (each says so, in its own words), the **board's e2e through the room** (the store on 3101 is stale and restarting it is the PM's call), and **the export** |
| **M9-T23** | **The desk brings its own walks, and the desk can be played** — the third app's walks are the desk's own: the day's total against the prices above it, the slot that is already gone, the control named by what it announces, and the notice a day over the desk's limit must print | Rule 9 over the desk's own walks, the desk's own refusals and the desk's own drawer — and the desk's four bosses proved **on → the check fails, off → it passes** through the **real** verifier, on the **level's own** scenario |
| ↳ | **M9-T23 as built** (2026-11-14) — the **desk** was an **app** ✅ (D-094: the store hosts it, the world's paths come from its own reach table, the grammar holds its four families ✅) but not **playable**: the plan module held only the shop's and the board's walks, and it answered a desk with the **board's** sentence — *"the board has no walks yet"* — so a person who chose the desk was told about the **board** ✅. D-110's table gave every app a row, and the desk's row was `withoutWalks: 'booking'` — an app that is **known** and **cannot be played**, said plainly ✅. **A walk belongs to the app whose pages it reads** ✅: the desk's walks live in the desk's module (`src/domain/rogue/level/booking-walks.ts`), beside the board's and the shop's, and the arena holds **its own copy of the desk's selectors** (`src/domain/plans/booking-pages.ts`) — a copy is a thing that can drift, so **a unit test holds the two to each other** ✅. **What a desk's fault is**: **BK-01 — the unfinished total** (`amounts_match`, a **rule**: the day's total against the prices of the bookings the day lists — **both sides the desk's own numbers**, so its failure is a `confirmed_failure` ✅, D-041/D-045), **BK-02 — the returning slot** (`text_lacks`), **BK-03 — the anonymous booking** (`element_present` — the control must be there **by the name it announces** ✅, because the words painted on the button are *"Book"* in every state ✅), **BK-04 — the silent day** (`element_present`). **And a walk that would fail for the wrong reason refuses to walk** ✅: BK-03 asks for a service's control by name, and a service with **no free slot** prints *"No free slot"* instead of a control ✅, so the walk picks **a service that can be booked** ✅; BK-04 looks for a notice the desk prints **only when the day really is over its limit** ✅, so a day that is not over is **refused** ✅. **What the desk does not have**: no basket ✅, no shipping ✅, no tax ✅ — so its walks ask for **no account** ✅ and compare **no money** ✅. **The refusals are the desk's own, and they are before a browser is opened** ✅: a scenario the desk is not armed with ✅, services that are not the level's own ✅, names that cannot be named ✅ (a quote or a backslash would break the selector that names a control by the name it announces ✅), and a family it has no walk for ✅. **And the drawer was wrong — a real defect, found by the desk's own boss** ✅: the desk's shapes were drawn with **one boolean** — *"this shape has a taken slot"* ✅ — but **BK-01's shape is a day with three bookings** ✅, so the desk's own boss could not be put on the page ✅. The field became a **count** ✅ (`takenSlot: boolean` → `takenBookings: number` ✅), and the fix is in the **drawer**, not in the walk ✅ — a walk that compensated for a drawer that draws the wrong thing would judge the shop's mistake as the desk's ✅ | **14 new mutations** (**M1474–M1487**) cover the desk's four walks ✅, the walk table's refusal ✅, the desk's context ✅, the name refusals ✅, the scenario's refusals ✅, the drawer's count ✅, the app's playable flag ✅ and the table's row ✅ — and **the whole M9 file is red on every one of them**: **335 mutations, 335 red** (M901–M1487), measured 2026-11-14 on the tree this commit carries. **The desk's four bosses are found through the real thing** ✅ — the real orchestrator, the real store, a real browser and the real verifier ✅ — **on → the check fails, off → it passes** ✅, and on **the level's own scenario** ✅ (the earlier desk proof used the demo's default desk, which is a different day) ✅. **16 new unit tests** ✅ (the desk's plan and refusals — **11** ✅ — and the desk's bosses — **5** ✅), the suite green at **2214 unit (132 files)** ✅ and the e2e at **97 passed** ✅. **The e2e found two things, both in the tests**: the board's e2e asserted that the **desk** was **not** offered — true when the desk had no walks and **false now** ✅, so the assertion was brought up to date (the apps that cannot be played are still refused ✅); and the desk's own e2e named **one** of the desk's pages, so it failed on the boss whose walk opens **one service's** page — the assertion now names the desk's **pages** ✅. **Not built:** the **helpdesk's walks** ✅ (it says so, in its own words ✅) and the **ledger's** — the PM's scope stands (*"ยังไม่มี level ของโปรแกรมให้เล่น"*) ✅
| **M9-T24** | **The helpdesk brings its own walks, and the helpdesk can be played** — the fourth app's walks are the helpdesk's own: the queue's total against the groups above it, the state a closed ticket is shown in, the ticket's handler, the report's waiting line, and the queue's notice that an agent is over the limit | Rule 9 over the helpdesk's own walks, the helpdesk's own refusals and the helpdesk's own scenario — and the helpdesk's five bosses proved **on → the check fails, off → it passes** through the **real** verifier, on the **level's own** scenario |
| ↳ | **M9-T24 as built** (2026-11-14) — the **helpdesk** was an **app** ✅ (D-094: the store hosts it, the world's paths come from its own reach table, the grammar holds its five families ✅) but not **playable**: the plan module held only the shop's, the board's and the desk's walks, so a helpdesk was answered with a refusal that named **another app** ✅ — and a refusal that names the wrong app teaches the reader nothing ✅. **A walk belongs to the app whose pages it reads** ✅: the helpdesk's walks live in the helpdesk's module (`src/domain/rogue/level/helpdesk-walks.ts`), and the arena holds **its own copy of the helpdesk's selectors** (`src/domain/plans/helpdesk-pages.ts`) ✅. **Five walks** ✅: **HD-01** the queue's total against the counts of the groups above it (a **rule** — **both sides the helpdesk's own numbers** — so its failure is a `confirmed_failure` ✅, D-041/D-045), **HD-02** the state a closed ticket is shown in, **HD-03** the ticket's handler, **HD-04** the report's line of waiting tickets, **HD-05** the queue's notice that an agent is over the limit ✅. **And the finding — a check that reads only the missing line can never fail** ✅: HD-03's fault removes the *"Handled by"* line, so a check that read **that line** would find **nothing** — and a check that found nothing is **inconclusive** ✅, never a failure ✅, so it could not see the fault at all ✅. So the walk reads **the ticket's card** ✅ — the whole ticket, as its own page prints it ✅ — and asks the question a person asks ✅. **And a walk that would fail for the wrong reason refuses to walk** ✅: the card prints the **customer** too ✅, so a ticket whose customer carried the handler's name would still say the name with the fault armed ✅ — so the walk picks a ticket whose customer is **not** its handler ✅, and the walk for HD-05 counts the open tickets **each** handler holds ✅ and refuses a desk where nobody is over its limit ✅. **And the drawer could have drawn a level no walk could see** ✅: it drew the customer and the handler **independently** ✅, so **one level in a hundred** carried the same name in both columns ✅ — and the demo's own six tickets never do ✅, so the rule is the **desk's own** ✅ — and the drawer now keeps it ✅ (the customer is drawn from the people **without** the handler ✅). **And the one thing a level's tickets may get wrong here is one** ✅: a ticket's id is a **closed shape** ✅, so a check for a quote or a control character would be a check that **could never fail** ✅ — what the id can do is be **the same twice** ✅, so a level whose tickets cannot be told apart is refused ✅ | **sixteen new mutations** (**M1488–M1503**) cover the helpdesk's four refusals ✅, its five walks ✅, the night shift's choice of ticket ✅, the scenario's two refusals ✅, the door's arming ✅, the table's row ✅ and the catalogue's flag ✅ and the **drawer's own rule** ✅ — and **the whole M9 file is red on every one of them**: **351 mutations, 351 red** (M901–M1503), measured 2026-11-14 on the tree this commit carries. **The helpdesk's five bosses are found through the real thing** ✅ — the real orchestrator, the real store, a real browser and the real verifier ✅ — **on → the check fails, off → it passes** ✅, and on **the level's own scenario** ✅ (the earlier helpdesk proof used the demo's default desk ✅, which is a different day ✅). **19 new unit tests** ✅ (the helpdesk's plan and refusals — **13** ✅ — and the helpdesk's bosses — **6** ✅), the suite green at **2233 unit (133 files)** ✅ and the e2e at **99 passed** ✅. **The e2e found one thing, and it was in the test** ✅: the board's and the desk's e2e asserted that the **helpdesk** was **not** offered — true when the helpdesk had no walks and **false now** ✅ — so the assertion was brought up to date ✅. **Not built:** the **ledger's walks** ✅ (the PM's scope stands — *"ยังไม่มี level ของโปรแกรมให้เล่น"* ✅), and the helpdesk's **Reply** — the desk's one operation — is **not pressed** by any walk ✅, so nothing a walk does may change the desk's state ✅
| **M9-T25** | **The program brings its own walks, and the game's first write-walk** — the fifth app's walks are the program's own: the statement's total against the lines above it, the program saying it does not know a command, the program saying a statement has nothing in it, and the program warning about a balance below its minimum | Rule 9 over the program's own walks, the program's own refusals and **the write step's risk and reason** — and the program's four bosses proved **on → the check fails, off → it passes** through the **real** verifier, on the **level's own** scenario |
| ↳ | **M9-T25 as built** (2026-11-14) — the PM's scope said *"ยังไม่มี level ของโปรแกรมให้เล่น"* ✅ and the PM then lifted it ✅, so the program is playable ✅ — and it is the game's **first walk that may change the target's state** ✅. **The terminal is a form, not a shell** ✅ (D-085 §3) ✅: the tester **types** with a `fill` ✅ and presses **Run** with a `click` ✅ — the actions the arena **already had** ✅ — so **the permitted action set did not widen** ✅ (spec §9 rule 4) ✅; the click is a **write** ✅ with **why** ✅ (D-035 ✅) and a person approves the plan first ✅ (D-051 ✅). **Four walks** ✅ (`src/domain/rogue/level/ledger-walks.ts` ✅): the statement's total against the amounts above it (a **rule** ✅ → `confirmed_failure` ✅), the program saying it does not know a command ✅, the program saying a statement has nothing in it ✅, and the program warning about a balance below its minimum ✅. **And the typed text must not reach the evidence — not even in the reason** ✅: D-036 ✅ replaces it with a **length and a digest** ✅, and the plan record writes the step's `why` **whole** ✅ — so a reason that repeated it would write it down ✅. **The walk's first form did** ✅ (*"the statement of everything it holds"* ✗) ✅ and **the test caught it** ✅ before the proof did ✅. **And every check that asks whether the program *said* something reads the output block** ✅ — always on the page ✅, so *"the program said nothing"* is an empty answer a check can judge ✅ ✅. **And a walk that would fail for the wrong reason refuses to walk** ✅: the credits ✅ and the balance ✅ ✅ | **18 new mutations** (**M1504–M1521**) cover the program's four refusals ✅, its four walks ✅, its two walk refusals ✅, the scenario's two refusals ✅, the door's arming ✅, the table's row ✅, the catalogue's flag ✅, **the click's risk** ✅ and **the reason's text** ✅ — and **the whole M9 file is red on every one of them**: **369 mutations, 369 red** (M901–M1521) ✅. **The program's four bosses are found through the real thing** ✅ — the real orchestrator, the real store, a real browser and the real verifier ✅ — **on → the check fails, off → it passes** ✅, on **the level's own** scenario ✅, and this time the walk **presses Run** ✅ ✅. **The store on 3101 was restarted** ✅ — it predated the program ✅ and refused to arm one ✅ — and the PM's answer said, in the option's own words, that the store would have to be restarted ✅. **And the harness refused twice** ✅ — a malformed mutation ✅ and a proof script that did not parse ✅ — and both times **nothing was proved** ✅ (D-104 ✅) ✅. The suite is green at **2253 unit (134 files)** ✅ and the e2e at **101 passed** ✅
| **M9-T26** | **The export** — the report, leaving the arena as a **file**: the same report as **JSON** (the machine's copy) and as **Markdown** (the person's copy) — the last **P1** item of the roguelike (D-105) | The export says **exactly** what the report says — one list, nothing invented, nothing softened, nothing private — and the route that serves it asks **whose run** it is before it says anything |
| ↳ | **M9-T26 as built** (2026-11-17) — D-105 put the `levelMode` label in the **builder's output** ✅ *"so that a label that only existed in a page would be lost the moment the report was exported"* ✅, and the arena had **one report surface** ✅ — the page at `/runs/[runId]` ✅ — so a reader could read the report ✅ and **take nothing away** ✅. **The export is a view of the report, never a second builder** ✅: the **JSON is the report, as data** ✅ (the same fields ✅, the same words ✅, the same statuses ✅ — and **no second copy** of the report's fields ✅, because two copies of one fact are held together by a **test** ✅ and not by a comment ✅), and the **Markdown is the report, written out** ✅ — and **every word it writes** is either a **label** ✅ (a word that says what kind of thing it is ✅), one of the export's **own words** ✅, or a **string the report holds** ✅. **Nothing is softened** ✅: a run that found **nothing** carries **no finding** ✅ (not a finding with nothing in it ✅), a check that could **not** be judged arrives as **inconclusive** ✅ and never as *pass* ✅, and a finding that was **never established** arrives with **no confidence** ✅. **Nothing private leaves** ✅: no boss's **family** ✅ (D-072 §5 ✅), no **world's name** ✅ (D-079 ✅), no **typed text** ✅ (D-036 ✅) — and the **file name** is built from the run's id with only the characters a file name may hold ✅. **The route's four locks, in the order they are asked** ✅: the **shared guard** ✅ (another site ✅), the **room's door** ✅ (**401** ✅ — nobody exports a run's report ✅), the **format** ✅ (**400** ✅ — a format nobody wrote is refused ✅, not guessed at ✅), and **whose run** ✅ (M8-T2 ✅ — read **through the caller's scope** ✅, so another person's run is **not there** ✅: **404** ✅, the same answer the report page gives ✅). **The PM chose the scope** ✅ — **A1** ✅: the **run's report** ✅, the page D-105 named ✅; the **hunt's report** ✅ is **not** in it ✅ (a different shape ✅, a second renderer ✅) ✅ and is written down as the next step ✅ | **eleven new mutations** (**M1522–M1532**) cover the export's **one list** ✅, the **verdicts** ✅, the finding that is **not there** ✅, the **classification** ✅, the **file name** ✅, the **private face** ✅ — and the route's **four locks** ✅ — and the whole M9 file is red on every one of them: **380 mutations, 380 red** (M901–M1532) ✅. **And the proof found two guards that were too broad** ✅ — they asserted a word appeared **somewhere** ✅ in a document that says a lot ✅, so a mutation that put the **wrong word** in one place was **invisible** ✅ — so the guards were **made exact** ✅ (the finding's **own block** ✅, and the export's words checked **word by word** ✅ against what the report holds ✅) and **no test was weakened** ✅. **24 new unit tests** ✅ (the export ✅ — **16** ✅ — and the route's four locks ✅ — **8** ✅), the suite green at **2277 unit (136 files)** ✅ and the e2e at **102 passed** ✅. **Not built:** the **hunt's export** ✅ (the PM's scope ✅) and the **item in the level's report** ✅ (a data-model question ✅)
| **M9-T27** | **The item the run won** — the report says what the run **earned** ✅, not only what it **carried** ✅: the inventory's row names the run that unlocked the item ✅, and the report reads it ✅ (D-105's *"data model question"* ✅, answered by measurement ✅) | The report says what the run won and **nothing else** ✅ — the sentence is **looked up** ✅, the boss's **family** stays on the server ✅, the read is **scoped** ✅, and the **first unlock stands** ✅ |
| ↳ | **M9-T27 as built** (2026-11-18) — D-105 wrote the item out of the level's report and called it **a data model question** ✅, and the **measurement** answered it ✅: the inventory's row **already** named the run that unlocked the item ✅ (`person_items.unlocked_by_run_id` ✅, migration v6 ✅, D-098 ✅), so the story was **already written down** ✅ and what was missing was a **read** ✅ and a place to show it ✅ — **no migration** ✅, no change to the model ✅, and nothing written down twice ✅. **The report carries the item's id** ✅ — the fact ✅ — and the **builder** looks the rest up ✅: the name ✅, the **boundary** ✅ (what it does *not* do ✅), and a sentence that is **looked up** ✅, never assembled by hand ✅. **An item this build does not know is shown by its id** ✅ — the same rule the **carried** item follows ✅ — and the **family** never leaves the server ✅ (D-072 §5 ✅). **The read is scoped** ✅: the run's id **and** the owner are asked **in one statement** ✅ (M8-T2 ✅). **Two items are two things** ✅ — the tool in the hand ✅ and the reward ✅ — so they are **two panels** ✅ and neither borrows the other's words ✅. **The sentence says a later run** ✅, and the rows back it up ✅: the item is unlocked **after** the run ✅ and equipped **before** one ✅, so this run could not have carried what it earned ✅ ✅. **And a finding came out of it** ✅: the write answered **`saved: true`** ✅ even when the row was **not** written ✅ — a **label that can lie** ✅ (rule 8 ✅) — and it is fixed ✅ (`saved: false` ✅ and the reason ✅, with the **first** run still the one the row names ✅ ✅) | **fourteen new mutations** (**M1533–M1546**) cover the guards ✅: the report carrying the item ✅, the sentence being **looked up** ✅ and saying a **later run** ✅, the read being **scoped** ✅, the write **saying what it did** ✅, the panel writing **no words of its own** ✅, and the export carrying the reward ✅ **without writing a word of its own** ✅ ✅. The **e2e** reads the inventory's row with **raw SQL** ✅ and holds the page to it ✅ — **both ways** ✅: a row means the panel is drawn ✅, and no row means it is not ✅ ✅. **And an adversarial review found three of the new guards had no mutation of their own** ✅ — they were **true** ✅ and **never broken** ✅, which is a check that cannot fail ✅ (rule 9 ✅) — so **three mutations were added** ✅ (**M1542–M1544** ✅) and **one was re-aimed** ✅ (**M1537** ✅: it had been going red through a **parameter mismatch** ✅ rather than through the **scope** ✅ it names ✅ ✅). **10 new unit tests** ✅, the suite green at **2287 unit (137 files)** ✅ and the e2e at **102 passed** ✅. **Not built:** the **inventory's own screen** ✅ (a person can read **what a run won** ✅ but cannot **browse** what they hold ✅)
| **M9-T28** | **The hunt's export** — the **hunt's report** as a **file** ✅: the same report as **JSON** ✅ (the machine's copy ✅) and as **Markdown** ✅ (the person's copy ✅) — the other half of D-114 ✅ (the PM chose **A** ✅ on 2026-11-18 ✅) | The export says **exactly** what the hunt's report says ✅ — one list ✅, nothing invented ✅, nothing softened ✅, nothing private ✅ — and the route that serves it asks **whose hunt** it is ✅ before it says anything ✅ |
| ↳ | **M9-T28 as built** (2026-11-18) — D-114 §5 wrote the **hunt's export** down as the next step ✅ ✅ (*"the hunt's report is a different shape and would be a **second renderer**"* ✅), and the PM chose **A** ✅ — the **hunt's report** ✅ ✅. **The export is a view of the hunt's report, never a second builder** ✅: **one builder** ✅ — `buildCampaignReport` ✅ — which the **page** renders ✅ and the **file** is a view of ✅ ✅, so the file and the screen cannot disagree ✅ ✅. **The JSON is the report, as data** ✅ (the same fields ✅, the same words ✅ — and **no second copy** ✅ of the report's fields ✅ ✅), and the **Markdown is the report, written out** ✅ — and **every word it writes** is either a **label** ✅, one of the export's **own words** ✅, or a **string the report holds** ✅ ✅ ✅. **The hunt's own shape** ✅ — the pool ✅, the boss ✅, the shields ✅, the waves ✅, the findings ✅, the clues ✅ and the raids the hunt **did not reach** ✅ — and every sentence about them is **the report's own** ✅ ✅. **And the sentence under *"the waves that found nothing"* is the report's own** ✅ ✅ — D-089's lesson ✅ ✅: a hunt that ran **no wave at all** has not found something in every wave ✅ ✅, and an export that said *"Every wave found something."* for a hunt that never started would be **the defect D-089 found, carried out of the room** ✅ ✅ ✅. **And there is a third fact** ✅ ✅ — a hunt that ran a wave which found something ✅ and another that found **nothing** ✅ ✅ — and there the truth is *"Some waves found nothing."* ✅ ✅ ✅: **the PM's third sentence** ✅ ✅ (2026-11-18 ✅ ✅), chosen over a fix in the export ✅ ✅ (which would have left the **JSON** ✅ ✅ carrying the false sentence ✅ ✅) and over an optional field ✅ ✅ (which would have changed the report's **shape** ✅ ✅) ✅ ✅ — so the sentence is **true in every state** ✅ ✅ and the **page** is **unchanged** ✅ ✅ ✅ **Nothing is softened** ✅: a hunt that found **nothing** carries **no findings** ✅ ✅, and a hunt that is **not over** says it was **not won** ✅ ✅ — the export copies the report's own `won` ✅ ✅ and never decides it ✅ ✅. **Nothing private leaves** ✅: no player's **notes** ✅ — the detective's board lives in the **browser** ✅ (D-052's second rule ✅ ✅) — no boss's **family** ✅ (D-072 §5 ✅), no **typed text** ✅ (D-036 ✅ ✅) — and the **file name** is built from the hunt's id with only the characters a file name may hold ✅ ✅. **The route's four locks, in the order they are asked** ✅ ✅ — **one rule, two routes** ✅ ✅ (a second order would be a **second answer** ✅, and a guard a test cannot tell apart is a guard no test can fail ✅): the **shared guard** ✅ (**403** ✅ — another site ✅), the **room's door** ✅ (**401** ✅ — nobody exports a hunt's report ✅), the **format** ✅ (**400** ✅ — a format nobody wrote is refused ✅, not guessed at ✅), and **whose hunt** ✅ (M8-T2 ✅ — read **through the caller's scope** ✅, so another person's hunt is **not there** ✅: **404** ✅ ✅) | **thirteen new mutations** (**M1547–M1558** ✅ ✅ and **M1017** ✅ ✅) cover the export's own guards ✅ — the **one list** ✅, the **words** ✅, the **won** ✅, the **empty waves' sentence** ✅, the **boss's order** ✅, the page's **links** ✅ — and the route's **four locks** ✅ ✅. **And one came back green the first time** ✅: the guard for the empty waves' sentence looked at **the hunt that had run a wave** ✅ — and that hunt's own sentence **is** *"Every wave found something."* ✅, so a mutation that hard-coded it was **invisible** ✅ ✅ — so the guard was **strengthened** ✅ (a hunt that **never ran a wave** was added to the fixtures ✅ ✅) and the **mirror** mutation (**M1557** ✅) was added so that **both** directions are proved ✅ ✅ ✅. **No test was weakened** ✅. **And an adversarial review** ✅ ✅ — six lenses ✅ ✅, two skeptics per finding ✅ ✅ — found **three** ✅ ✅ ✅: the file contradicting itself ✅ ✅ (the third sentence ✅ ✅ ✅), no guard for the mixed state ✅ ✅ (**M1017** ✅ ✅), and the boss line reading backwards ✅ ✅ (*"1 of 5 shields broken"* ✅ ✅ — **M1558** ✅ ✅) ✅ ✅. **25 new unit tests** ✅ (the export ✅ — **16** ✅ — and the route's four locks ✅ — **8** ✅, and the report's own sentence ✅ — **1** ✅), the suite green at **2317 unit (139 files)** ✅ and the e2e at **104 passed** ✅. **Not built:** the **item in the hunt's report** ✅ (a hunt is not a run ✅ — the inventory's rows are a run's ✅ ✅)
| **M9-T29** | **The inventory's screen, and the level's door carries an item** ✅ — the screen of its own ✅ ✅ (what a person holds ✅ ✅ ✅ ✅), and the door's `prepare` ✅ ✅ naming the item ✅ ✅ ✅ ✅ (the app ✅ ✅ ✅ ✅ and **nothing else** ✅ ✅ ✅ ✅) ✅ ✅ | The item's **id** ✅ ✅ is public ✅ ✅ ✅ ✅ and the **server checks** ✅ ✅ ✅ ✅ that the person **holds** it ✅ ✅ ✅ ✅ ✅ ✅ — and the screen says **when it fires** ✅ ✅ ✅ ✅, **what it gives** ✅ ✅ ✅ ✅ and **what it does not do** ✅ ✅ ✅ ✅ ✅ ✅ |
| ↳ | **M9-T29 as built** (2026-11-18) — the PM chose **A** ✅ ✅ (the screen **and** the door carrying an item ✅ ✅ ✅ ✅) ✅ ✅ — over the hunt's report naming the items ✅ ✅ and closing the milestone ✅ ✅ ✅ ✅ ✅ ✅. **The inventory's screen of its own** ✅ ✅ — `/inventory` ✅ ✅ ✅ ✅ — reads the **person's own rows** ✅ ✅ ✅ ✅ through the caller's scope ✅ ✅ ✅ ✅ (M8-T2 ✅ ✅ ✅ ✅) ✅ ✅, and it shows the item's **name** ✅ ✅ ✅ ✅, **when it fires** ✅ ✅ ✅ ✅ (the condition ✅ ✅ ✅ ✅ — and **every word of it looked up** ✅ ✅ ✅ ✅, including the **comparison** ✅ ✅ ✅ ✅ and the **number** ✅ ✅ ✅ ✅), **what it gives** ✅ ✅ ✅ ✅ and **what it does not do** ✅ ✅ ✅ ✅ (the **boundary** ✅ ✅ ✅ ✅ — and the **one** item whose effect the arena will not use ✅ ✅ ✅ ✅ says so ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅. **And the level's door carries it** ✅ ✅ ✅ ✅ — the `prepare` ✅ ✅ names the **app** ✅ ✅ ✅ ✅ (D-110 ✅ ✅ ✅ ✅) **and** the **item** ✅ ✅ ✅ ✅, and **nothing else** ✅ ✅ ✅ ✅ ✅ ✅: the body is **strict** ✅ ✅ ✅ ✅ and a request naming a **level** ✅ ✅ ✅ ✅ is still refused ✅ ✅ ✅ ✅ ✅ ✅ (the boss is the private face ✅ ✅ ✅ ✅ — D-072 §5 ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅. **The item's id is public** ✅ ✅ ✅ ✅ (the catalogue's ✅ ✅ ✅ ✅ — *what to carry* ✅ ✅ ✅ ✅, not *what is wrong* ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅, and **the server checks it** ✅ ✅ ✅ ✅ ✅ ✅ (D-073 §3's rule 2 ✅ ✅ ✅ ✅ ✅ ✅): the person must **hold** it ✅ ✅ ✅ ✅ ✅ ✅, and the two refusals say different things ✅ ✅ ✅ ✅ ✅ ✅ (`NOT_OWNED` ✅ ✅ ✅ ✅ / `UNKNOWN_ITEM` ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ | **thirteen new mutations** (**M1559–M1571** ✅ ✅) cover the door ✅ ✅ ✅ ✅ (the item dropped ✅ ✅ ✅ ✅, an item the person does not hold ✅ ✅ ✅ ✅, the route dropping it ✅ ✅ ✅ ✅), the view ✅ ✅ ✅ ✅ (the name ✅ ✅ ✅ ✅, a promise the arena will not keep ✅ ✅ ✅ ✅, the unknown item hidden ✅ ✅ ✅ ✅ ✅ ✅), the **words** ✅ ✅ ✅ ✅ (the comparison ✅ ✅ ✅ ✅ and the plain conditions ✅ ✅ ✅ ✅ ✅ ✅) and the **wiring** ✅ ✅ ✅ ✅ (the page not reading the rows ✅ ✅ ✅ ✅, the page not behind the door ✅ ✅ ✅ ✅ ✅ ✅, the door not offering the items ✅ ✅ ✅ ✅ ✅ ✅, the panel not sending the item ✅ ✅ ✅ ✅ ✅ ✅, the panel not showing it ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — **and two anchors were re-aimed** ✅ ✅ ✅ ✅ (**M1357** ✅ ✅ ✅ ✅ and **M1472** ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ because the door's body changed ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — **no test was weakened** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ |
| **M9-T30** | **The hunt's report names what each wave earned** ✅ — the **rows decide** ✅ ✅ ✅ (the PM's answer ✅ ✅ ✅ ✅): the report reads the item rows ✅ ✅ ✅ and names what each wave earned ✅ ✅ ✅ ✅ — and says so plainly ✅ ✅ ✅ ✅ when no wave earned anything ✅ ✅ ✅ ✅ ✅ ✅ | **The read is scoped** ✅ ✅ ✅ ✅ (the runs' ids ✅ ✅ ✅ and the owner ✅ ✅ ✅ in **one** statement ✅ ✅ ✅ ✅ — M8-T2 ✅ ✅ ✅ ✅) ✅ ✅ ✅ — **no migration** ✅ ✅ ✅ (the rows already name the run that earned it ✅ ✅ ✅ ✅) ✅ ✅ ✅ — and the **name** is looked up ✅ ✅ ✅ ✅ (never the boss's family ✅ ✅ ✅ ✅ — D-072 §5 ✅ ✅ ✅ ✅) ✅ ✅ ✅ |
| ↳ | **M9-T30 as built** (2026-11-19) — the PM chose **the rows decide** ✅ ✅ ✅ ✅ — over making a hunt's wave able to earn an item ✅ ✅ (a change to the hunt's **design** ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ and over treating the work as already delivered ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅. **And the rows were measured before anything was built** ✅ ✅ ✅ ✅ ✅ ✅ ✅: the live database ✅ ✅ — **2,465** runs ✅ ✅ ✅ (**596** a hunt's wave ✅ ✅ ✅ ✅, **121** a level's run ✅ ✅ ✅ ✅, **0** both ✅ ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ and **5** item rows ✅ ✅ ✅ ✅ (**5** naming a **level** run ✅ ✅ ✅ ✅ ✅ ✅ ✅, **0** naming a **hunt's** wave ✅ ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅ — because only a **level** run earns an item ✅ ✅ ✅ ✅ ✅ ✅ ✅ (a hunt's wave is a **mission** run ✅ ✅ ✅ ✅ ✅ ✅ ✅, and a mission run has no boss ✅ ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅. **So the report says the truth** ✅ ✅ ✅ ✅ ✅ ✅ ✅: the list is **empty** ✅ ✅ ✅ ✅ and the sentence under it says **no wave of this hunt earned an item** ✅ ✅ ✅ ✅ ✅ ✅ ✅ — **three facts, three sentences** ✅ ✅ ✅ ✅ (none ✅ ✅ ✅, some ✅ ✅ ✅, every ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅, every one **looked up** ✅ ✅ ✅ ✅ ✅ ✅ ✅, so the **file** ✅ ✅ ✅ ✅ cannot contradict the table it writes above it ✅ ✅ ✅ ✅ ✅ ✅ ✅ (D-089's lesson ✅ ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅. **And the day a wave is a level run** ✅ ✅ ✅ ✅ ✅ ✅ ✅ the same rows say what it earned ✅ ✅ ✅ ✅ ✅ ✅ ✅ — with no second builder ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ | **ten new mutations** ✅ ✅ ✅ ✅ — **M1572–M1579** ✅ ✅ ✅ ✅ in the M9 proof ✅ ✅ ✅ ✅ (the report dropping the earned items ✅ ✅ ✅ ✅, the unknown item hidden ✅ ✅ ✅ ✅ ✅ ✅ ✅, another hunt's wave counted ✅ ✅ ✅ ✅ ✅ ✅ ✅, the sentence hard-coded to one state ✅ ✅ ✅ ✅ ✅ ✅ ✅, the export dropping the section ✅ ✅ ✅ ✅ ✅ ✅ ✅, the report dropping the item's id ✅ ✅ ✅ ✅ ✅ ✅ ✅, the export writing another report's sentence ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅, the page not showing it ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ and **M1018–M1019** ✅ ✅ ✅ ✅ in the M8 proof ✅ ✅ ✅ ✅ (the read not asking whose rows they are ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅, the hunt's report not reading them ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅ — **and a finding** ✅ ✅ ✅ ✅ ✅ ✅ ✅: the **standing guard** ✅ ✅ ✅ ✅ did not cover the M9 proof ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ (nor two others ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅), and its reader ✅ ✅ ✅ ✅ understood only the **literal** spelling of a mutation's file ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — so **thirteen** files ✅ ✅ ✅ ✅ the M9 proof writes ✅ ✅ ✅ ✅ were missing from its own command ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — a person copying it ✅ ✅ ✅ ✅ would have got thirteen mutations **REFUSED** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ | **the guard was fixed** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ (it resolves the **constants** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ and reads the **docstring** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — not the whole script ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅, where a mutation's **own anchor** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ quotes the line it removes ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ and **three scripts** ✅ ✅ ✅ ✅ ✅ ✅ ✅ were added ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — one of them did not have the **seam** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ that lets the guard make it stale ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — and **M1580** ✅ ✅ ✅ ✅ ✅ ✅ ✅ proves the new coverage can fail ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ |

**State (2026-11-19):** **all thirty tasks are built** — and the milestone was **signed off
by the PM on 2026-11-14** (*"เซ็น m9 แล้วเริ่มขั้นตอนถัดไปได้เลย"* — *"M9 signed; go ahead and start
the next step"*) ✅. The last task of the milestone was **M9-T22**: **the app brings its own plan**,
**the person names the app** (D-110 — the PM's answer), and **the board is playable end to end** —
the door arms the board in a world of its own, the plan walks `/board` and `/sprint`, and every
boss the board can offer is found (**on → the check fails, off → it passes**).

**The work that followed the sign-off is the next step, and it is **M9-T23**, **M9-T24**, **M9-T25**,
**M9-T26**, **M9-T27** and **M9-T28**: the **desk**, the **helpdesk** and the **program** bring their own walks and are
playable end to end too** — the door arms the app the level is a level of, in a world of its own,
the plan walks **that app's** pages, and every boss either app can offer is found (**on → the
check fails, off → it passes**) on the level's own scenario. The program is the **first
write-walk** ✅ — it types a command and presses **Run** ✅ — and the **permitted action set did
not widen** ✅. And **M9-T26** is the **export** ✅ (D-114 ✅): the report, leaving the arena as a
file ✅ — JSON for a machine ✅ and Markdown for a person ✅ — and the route that serves it asks
**whose run** it is ✅ before it says anything ✅. **M9-T27** is the **item the run won** ✅
(D-115 ✅): the report says what the run **earned** ✅ and not only what it carried ✅ — and the
question D-105 called **a data model question** ✅ turned out to be **a read** ✅, because the
inventory's row **already** named the run that unlocked the item ✅ (**no migration** ✅). **M9-T28**
is the **hunt's export** ✅ (D-118 ✅): the **hunt's report** leaves the arena as a file too ✅ ✅ —
**one builder** ✅ (`buildCampaignReport` ✅) and a **view** of it ✅ ✅, the route's **same four
locks** ✅ ✅ in the **same order** ✅ ✅ (a second order would be a second answer ✅), and the
sentence under *"the waves that found nothing"* ✅ is **the report's own** ✅ ✅ — so a hunt that
never started cannot arrive saying every wave found something ✅ ✅ ✅. **M9-T29** is the
**inventory's screen** ✅ ✅ (D-119 ✅ ✅) — what a person holds ✅ ✅ ✅ ✅ — and the **level's door**
✅ ✅ ✅ ✅ carrying an item ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅. **M9-T30** is the **hunt's report naming what
each wave earned** ✅ ✅ ✅ ✅ (D-121 ✅ ✅) — **the rows decide** ✅ ✅ ✅ ✅ — and the rows say a
hunt's wave earns **nothing** today ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ (only a **level** run earns an item ✅ ✅
✅ ✅ ✅ ✅ ✅, and a hunt's wave is a **mission** run ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ —
so the report **says so** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅, with **no migration** ✅ ✅ ✅ ✅ ✅ ✅
✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅.

**And on 2026-11-19 the PM marked everything that was finished** (*"เซ็นผ่านทั้งหมดที่ทำเสร็จ
แล้วทำขั้นตอนถัดไป"* — *"sign off on everything that is finished, then do the next step"*) ✅ ✅ —
which covers **the eight tasks built after the 2026-11-14 mark** ✅ ✅ ✅ (M9-T23 … M9-T30 ✅ ✅ ✅ ✅
✅ ✅ ✅ ✅ ✅ ✅ ✅) and the milestones whose gate was met but whose own mark was never recorded ✅
✅ ✅ — the arena's **M2**, **M3**, **M4**, **M5**, **M6** ✅ ✅ ✅ ✅ ✅ ✅ and the extension's **E1**,
**E3**, **E4** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ (D-122 ✅ ✅ ✅ — a **decision**, not work ✅ ✅ ✅: no line of code
changed because of it ✅ ✅ ✅).

The proof
over the whole M9 file reads **428
mutations, 428 red** ✅ (the full run proved **428** ✅ and **every** mutation whose file the later
edits touched was re-proved against the **final** tree ✅ ✅), the suite is green at **2369 unit
(142 files)** and the e2e at **106 passed**.

**And one finding, fixed rather than left alone** ✅: the proof's **last** mutation — *"the server
says every app can be played"* ✅ — **stayed green** ✅, because now that **every app has its
walks** ✅ that mutation **changes nothing** ✅ (the server's answer and the table's own answer are
the same list ✅). The defect it guarded is **conditional** ✅ — it only misbehaves in a state the
product is **not** in today ✅ (an app with **no walks** ✅) — so the mutation was **re-aimed at
that state** ✅: the table forgets an app's walks ✅ while the catalogue still says the app can be
played ✅ (the **shop's** row ✅, the one app whose row had **no mutation at all** ✅). **No test was
weakened** ✅ — the guard that fires is the same one **M1470** fires from the catalogue's half ✅.

**And a second finding, from the export's own proof** ✅: two of the export's guards were **too
broad** ✅ — they asserted that a word appeared **somewhere** ✅ in a document that says a lot ✅,
so a mutation that put the **wrong word** in one place was **invisible** ✅. The guards were
**made exact** ✅ — the finding's **own block** ✅ is compared on its own ✅, and the export's words
are checked **word by word** ✅ against what the report holds ✅ — and **no test was weakened** ✅.

**What is still not built.** **Every app in the catalogue can be played** ✅ — the room's choice
offers all five ✅ — and the **run's report** leaves the arena as a file ✅ and says what the run
**won** ✅. What is left of the
roguelike is the **hunt's export** ✅ (the PM chose the **run's report** ✅ for this task ✅ — the
hunt's report is a **different shape** ✅ and would be a **second renderer** ✅) and the
**inventory's own screen** ✅ (a person can read **what a run won** ✅ but cannot **browse** what
they hold ✅).

**The cut lines.** After **M9-T7** the level exists and is provable; after **M9-T12** the game is
playable end to end; **M9-T13 … T16** are the meta, and the whole milestone can be cut at
**T12** without the game losing the thing it was for. **T17 … T21** are the app kinds, and they
come **before** T6 — a milestone cut at T5 would be a roguelike of coffee shops, which is not the
game the PM asked for.

**The rules this milestone may not break** (D-072 §7, D-073 §3): every boss the grammar can
produce must be shown to fail when it is on; the strength of a finding stays a property of its
kind; nothing runs without a person; the report is a function of the stored rows; a migration is
never destructive; and the level's author is chosen **once**, labelled, with no fallback.

---

### M10 — **The game's layer**: the UX the PM asked for (`docs/GAME.md` §7–§8)

**State (2026-11-21):** **every task of this milestone is built** ✅ ✅ — the nine in the table
below ✅ ✅ (T1 ✅ ✅ — D-125 ✅ ✅; T2 … T9 ✅ ✅ — the layer's own ✅ ✅), and the work that came
after the table was written ✅ ✅: **M10-T10** ✅ ✅ (D-139 ✅ ✅), **M10-T11** ✅ ✅ (D-140 ✅ ✅),
**M10-T12** ✅ ✅ (D-141 ✅ ✅), GAME.md §7.9's **five** ✅ ✅ (D-140, D-141, D-144, D-145 ✅ ✅) and
**one word** for the game's nouns ✅ ✅ (D-150 ✅ ✅) — with the PM's **four answers of 2026-11-20**
✅ ✅ as **D-135 … D-138** ✅ ✅. **The proof reads 66 mutations, 66 red** ✅ ✅ and the suite is
green at **2822 unit** ✅ ✅ with the **e2e at 121 passed** ✅ ✅. **And the PM signed it off on
2026-11-21** ✅ ✅ (*"เซ็น m10 และ E5"* ✅ ✅ — **D-151** ✅ ✅), **together with the extension's
E5** ✅ ✅ ✅.

**The PM's own critique**, written on 2026-10-28 with evidence from four real screenshots —
*"มันไม่เป็นเกมเลย UX งงมาก ไม่สนุก"* ("it isn't a game at all, the UX is very confusing, it isn't
fun") — and **deferred twice** (2026-10-29 and 2026-11-01, *"ข้ามส่วนของเกมไปก่อน"*) while the
arena's back-office work was done. **The back-office work is done**, so this is the next step.

**What was measured before anything was built** (2026-11-19, against the tree as it stood): the
critique was **still true** — all **three real defects** of §7.8 were open, and of the eleven UX
proposals only **B's pool bar** had been built (it already shrinks) and **C** and **I** were half
there (`strength` reaches the screen; the command area is now first on both screens). The
**screenshots the critique rests on are three weeks old**, so a fresh set was taken
(`screenshots/play-2026-11-19/`) before any of it was built.

**The PM's four answers** (2026-11-19): **ข้อ 0 first** — the three real defects, then the UX ✅ ·
**the looks become really purchasable** ✅ · **the game is both** — win/lose with a boss HP bar
**and** a thinking game with a recommended lead, starting with **A + C + F** ✅ · and **sound and
animation are added**, with an off switch and without making the e2e flaky ✅.

| Task | What it does | As built |
| --- | --- | --- |
| **M10-T1** | **ข้อ 0.1 — the quick look can be bought** ✅ — the market's five looks get a button, a route action and a plan of their own ✅ | **built** ✅ — a look is priced, reserved from the pool and **approved by a person** ✅ ✅ (D-125 ✅ ✅); it claims nothing ✅ ✅, so it can never break a shield ✅ ✅; it enters **no raid** ✅ ✅ (the PM's answer ✅ ✅ — *"มองไว้คือการแอบดู"*), so the raid gives up **no clue** ✅ ✅; it never wipes the shop ✅ ✅; and the row names **the look** in a column of its own ✅ ✅ (**migration v7**, additive ✅ ✅) |
| **M10-T2** | **ข้อ 0.2 — the command buys the lead the player chose** ✅ | **built** ✅ — the hunt's command buys **the probe the player chose** ✅ ✅ — never the first one on sale ✅ ✅ — `src/domain/arena/commands.ts`, `src/app/campaign/campaign-client.tsx` ✅ |
| **M10-T3** | **ข้อ 0.3 — the command area confirms before a buy** ✅ | **built** ✅ — the command area **confirms** before a buy starts ✅ ✅ — naming the probe and its price ✅ ✅ — `src/domain/arena/command-confirm.ts`, `src/app/_components/command-area.tsx` ✅ |
| **M10-T4** | **ข้อ A — the "Next move" card** ✅ — one place on every screen that says the one thing to do now ✅ | **built** ✅ — the **next-move card** ✅ ✅ — **one card, at the top of the screen** ✅ ✅, and the two screens draw it ✅ ✅ (the hunt ✅ ✅ and the mission door ✅ ✅) — `src/domain/arena/next-move.ts`, `src/app/_components/next-move-card.tsx` ✅ |
| **M10-T5** | **ข้อ C — rule against value** ✅ — the word *verified* goes, and a rule says *"the target contradicts itself"* where a value says *"still a suspicion"* ✅ | **built** ✅ — a **rule** and a **value** say different things ✅ ✅ — and the words are looked up ✅ ✅ — `src/domain/arena/strength-wording.ts` ✅ |
| **M10-T6** | **ข้อ F — the win panel** ✅ — the broken shields, the filed reports as loot, and the numbers ✅ | **built** ✅ — the **win panel** ✅ ✅ — the moment the hunt is won ✅ ✅, drawn by the hunt's **report page** ✅ ✅ and built from the report's own rows ✅ ✅ — `src/domain/campaign/win-panel.ts` ✅ |
| **M10-T7** | **ข้อ B — the boss HP bar** ✅ — five cells in the order the raids come, broken / playing / not yet ✅ | **built** ✅ — the **boss's bar** of five cells ✅ ✅ — a fallen shield reads as fallen ✅ ✅, and the bar never decides a shield's fate ✅ ✅ — `src/domain/campaign/boss-bar.ts` ✅ |
| **M10-T8** | **ข้อ J — the market recommends one lead** ✅ — computed only from data that really exists, never from `defectIds` ✅ · **ข้อ G — the quick look is one click** ✅ — the PM's answer (D-135 ✅ ✅) | **built** ✅ — the market **recommends** one probe ✅ ✅ — a badge, never a choice ✅ ✅ — `src/domain/campaign/market-recommendation.ts` ✅ · **and the look is one click** ✅ ✅ — the card carries the look's own steps ✅ ✅, the click **is** the approval ✅ ✅, and the gate is unchanged ✅ ✅ (the plan is prepared ✅ ✅, checked ✅ ✅, priced against the pool ✅ ✅ and bound to a named confirmation ✅ ✅ — D-035 ✅ ✅) · `src/runner/orchestrator/lead-market.ts` (`peekAndRun` ✅ ✅) ✅ |
| **M10-T9** | **เสียง / ภาพเคลื่อนไหว** ✅ — added with an off switch and `prefers-reduced-motion` respected ✅ | **built** ✅ — the **sound** has a switch ✅ ✅, the operating system's request about movement is honoured ✅ ✅, and **no e2e waits for a sound** ✅ ✅ — `src/domain/arena/sound-setting.ts`, `src/app/_components/sound-toggle.tsx` ✅ |

**The rules this milestone may not break.** D-035 — nothing runs without a person ✅ ✅; D-036 — what
a plan typed never reaches the evidence ✅ ✅; D-023 rule 3 — the browser never sees the defect ids
✅ ✅; D-041 — the strength of a finding stays a property of its **kind** ✅ ✅; D-052 — the pool is
a hard bound, and the market's scarcity is the game ✅ ✅; and **the report is a function of the
stored rows** ✅ ✅ — a screen may not say what the rows do not say ✅ ✅ ✅.

**The cut lines.** After **T3** the three real defects are gone ✅ — the game's foundations hold
✅ — and the rest is presentation ✅ ✅. **T1 comes first on purpose**: the PM's own note says so ✅
✅ — *"ถ้าแก้ UI ก่อน อินเทอร์เฟซใหม่จะซ่อนข้อบกพร่องเหล่านี้ไว้ใต้เลเยอร์ใหม่"* ✅ ✅ — a new
interface would **hide** the defects under a new layer ✅ ✅, and that is worse than the defects ✅
✅ ✅.

---

### M11 — **P1: the objective a person writes themselves**

**The PM's three answers** (2026-11-22): **the scope is the objective a person writes** ✅ ✅ (the
other three P1 items wait) · **the objective is one field, in the person's own words** ✅ ✅ (any
language; no translation, no second field) · **it is stored in a column of its own on
`test_runs`** ✅ ✅ (migration **v9**, additive ✅ ✅, nullable ✅ ✅).

**What is already built, and is not in this milestone.** The **export** (JSON and Markdown) is
shipped in both products ✅ ✅ (M9-T26, M9-T28, E2) and the **saved history** has its page ✅ ✅
(`/runs` ✅ ✅, M5) — so the spec's P1 list (§7) leaves **three** items ✅ ✅: the objective a person
writes ✅ ✅, more mission templates ✅ ✅, and limited white-label ✅ ✅. **The arbitrary-URL flow
("Test My Website")** stays where §7 puts it ✅ ✅ — sequenced last ✅ ✅, default-off ✅ ✅ — and is
**not** in this milestone ✅ ✅.

| Task | What it does | State |
| --- | --- | --- |
| **M11-T1** | **The objective a person writes** — the fourth door beside the mission door, the hunt and the level's door ✅ ✅: the person writes the question in their own words ✅ ✅, the **model planner** writes the plan for **that** question ✅ ✅ (the scripted planner **refuses** — rule 8 ✅ ✅: no fallback, ever ✅ ✅), the plan is **shown and confirmed by name** ✅ ✅ (D-035 ✅ ✅), the run happens against the **authorized target** ✅ ✅, and the objective is **named in the report** ✅ ✅ (a column of its own ✅ ✅ — migration v9 ✅ ✅), and an **e2e for the door's plumbing** ✅ ✅ | **built and proved** ✅ ✅ (D-156 ✅ ✅) |
| **M11-T2** | **More mission templates** — new entries in the catalogue ✅ ✅, each with its own seeded defect and its own probe ✅ ✅ (rule 9 ✅ ✅ — a probe that walks the route the objective describes ✅ ✅, D-023 rule 3 ✅ ✅) | **every app** ✅ ✅ — the **task board** ✅ ✅ (`m1-board-sprint-total` ✅ ✅, D-158 ✅ ✅), the **desk** ✅ ✅ (`m1-desk-day-total` ✅ ✅), the **helpdesk** ✅ ✅ (`m1-helpdesk-queue-total` ✅ ✅) and the **program** ✅ ✅ (`m1-program-statement-total` ✅ ✅) — are built and proved ✅ ✅ (D-160 ✅ ✅); and the **Explorer** ✅ ✅ refuses another app's mission ✅ ✅, with a reason ✅ ✅ (D-160 ✅ ✅) |
| **M11-T3** | **Limited white-label** — the deployment's own identity ✅ ✅: a **name** ✅ ✅ (one field ✅ ✅, any language ✅ ✅, the Thai one optional ✅ ✅) and an **accent** ✅ ✅ from a **closed set** ✅ ✅ (a name ✅ ✅, never a colour a person wrote ✅ ✅) ✅ ✅ — read by the **deployment** ✅ ✅ (which **refuses to start** on an identity it cannot wear ✅ ✅), worn by the room ✅ ✅ and carried by the files that leave ✅ ✅ | **built and proved** ✅ ✅ (D-157 ✅ ✅) |

**What the two waiting tasks could be — measured, so the answer is one word.**

**M11-T2 (more mission templates).** The catalogue holds **five** missions ✅ ✅, all against
the **shop** ✅ ✅. The shop's registry holds **fourteen** defects ✅ ✅ — **nine** enabled ✅ ✅
(the five missions' own ✅ ✅) and **five** off ✅ ✅, and every one of the five off was
**measured** as **masked** by another defect ✅ ⚠️ ✅ or **unreachable through the browser** ✅
⚠️ ✅ (D-023 rule 3 ✅ ✅) — so they cannot become a mission in this shop without changing
another mission's own defect ✅ ⚠️ ✅. **The other four apps** ✅ ✅ — the **task board** ✅ ✅,
the **desk** ✅ ✅, the **helpdesk** ✅ ✅ and the **program** ✅ ✅ — carry **seventeen faults**
between them ✅ ✅ (**4 + 4 + 5 + 4** ✅ ✅), every one shipped **off** ✅ ✅, each with a family
✅ ✅, an area ✅ ✅, a difficulty ✅ ✅ and a repro ✅ ✅, and each app already has its **walks**
✅ ✅ (M9-T22 … M9-T25 ✅ ✅) with a **real check** proved *on → the check fails, off → it
passes* ✅ ✅. So **four new missions need no new seeded defect** ✅ ✅ — but each one needs the
app's fault **armed in the world** ✅ ✅ (the scenario and the arming door ✅ ✅, D-094 ✅ ✅),
and the catalogue's shape is **shop-only** today ✅ ✅ (`targetType` ✅ ✅, `targetPath` ✅ ✅).

**And what happened** ✅ ✅ — **all four** ✅ ✅ are built ✅ ✅: the **board** ✅ ✅ (D-158 ✅ ✅) and the
**desk** ✅ ✅, the **helpdesk** ✅ ✅ and the **program** ✅ ✅ (D-160 ✅ ✅) ✅ ✅ — each with **one
catalogue entry** ✅ ✅, its **own armed world** ✅ ✅ and its **own probe** ✅ ✅, and **no new seeded
defect** ✅ ✅ ✅. The **Explorer** ✅ ✅ refuses a mission of another app ✅ ✅ — with a reason that names
the app ✅ ✅ — because its eyes are the **target's pages** ✅ ✅ and those pages are another app's ✅ ✅
✅ (D-160 ✅ ✅).

**M11-T3 (limited white-label).** The deployment already carries the room's **settings** ✅ ✅
— `mode` ✅ ✅, `bindHost` ✅ ✅, `origin` ✅ ✅, `secret` ✅ ✅, `ttlMs` ✅ ✅ — read **once** ✅ ✅
in `src/runner/http/deployment.ts` ✅ ✅ and **refused** when they are wrong ✅ ✅. The arena's
**own** identity is in **three** places today ✅ ✅: the **metadata** ✅ ✅ (`'BOT BOSS ARENA'` ✅
✅, `src/app/layout.tsx` ✅ ✅), the **nav** ✅ ✅, and the **colours** ✅ ✅
(`--color-arena-accent` ✅ ✅ and `--color-arena-accent-dim` ✅ ✅). The **target's** words are
the **target's** ✅ ✅ (D-085 ✅ ✅): the shop's copy slots ✅ ✅, and the words a **finding** is
read through ✅ ✅ (*"Subtotal"* ✅ ✅, *"In stock"* ✅ ✅) have **no slot** ✅ ✅ — so a
white-label must never reach them ✅ ✅.

**The rules this milestone may not break.** D-035 — nothing runs without a person ✅ ✅ · D-041 —
the strength of a finding stays a property of its **kind** ✅ ✅, so a finding against **the
person's own words** is a **value** ✅ ✅ and can never be promoted to a confirmed failure ✅ ✅ ·
D-044 — the browser names the objective, the server builds the plan ✅ ✅ · D-079 — the world's name
is a capability ✅ ✅ · D-036 — what a plan **types** never reaches the evidence ✅ ✅ (the objective
is the person's own question ✅ ✅, and it **is** shown to them ✅ ✅) · and **the report is a
function of the stored rows** ✅ ✅.

---

### M13 — **Sprint 1 · Stabilize the Game** *(PDS §10 P0 — the gameplay must be correct before it is pretty)*

**The PM's answer** (2026-11-28): *"ทำได้เลยเรียงลำดับตามนี้ โดยให้ใช้ PDS นี้เป็นเอกสารหลัก แล้วแบ่งงานเป็น 3 รอบ"* — the
**PDS** (`docs/GAME-PDS.md`, the PM's own document) is the **primary document for the game's
design**; where it disagrees with `docs/GAME.md` (dated 2026-11-21, and stale in places), **the PDS
wins**. `docs/PRODUCT_SPEC.md` still governs the arena's *rules*.

**The work is three sprints:**

| Sprint | Name | The PDS's list | Milestone |
|---|---|---|---|
| **1** | **Stabilize the Game** — fix the existing bugs, the game state, the actions, the shield, win/lose, and the language | §10 **P0** | **M13** |
| **2** | **Redesign the Experience** — the main screen, the evidence market, the test execution, the discovery screen | §10 **P1** | **M14** |
| **3** | **Playtest & Polish** — play with ordinary people, take the feedback, fix what confuses them | §10 **P2** + §12 | **M15** |

**Every task below cites the PDS section it serves**, and the house rules still hold on top of it
(no weakened test, no invented evidence, no fake progress — which is PDS principle 7 as well).

| Task | What it does | PDS | State |
| --- | --- | --- | --- |
| **M13-T1** | **The answer key stays on the server** — the hunt's boss bar stopped importing the mission catalogue, so the client's bundle no longer carries any mission's `defectIds` (the answer key) or `hintTh` (the hints). The catalogue stays server-side, and a **graph guard** holds it there: it walks the runtime import graph from every client file and refuses to reach the catalogue through any module (D-206) | D-021, D-023 r.3 | **built and proved** (D-206 — 4 mutations, 4 red; the bundle measured before and after) |
| **M13-T2** | **The card points at a real target** — the *"what next"* card looked its target up with `getElementById`, while **every** element on screen carries `data-testid` ⇒ all nine regions resolved to **NULL** and `scrollY` stayed **0** ⇒ the button did nothing. The card must find its target the way the screen declares it, and the region names the domain owns must be **held to the screen's own list by a test** | §6.2, P0 #1 | **built** (D-209 — the domain owns the names, the screens declare them, the card asks the domain; **6 mutations, 6 red**; the e2e found a real defect in the first fix — the card pointed at **itself** — and it is fixed) |
| **M13-T3** | **The room opens playable** — the hunt opens with **6 of 6** commands disabled, and the first usable button sits at **y=1109–1884** (the fold is 900px) ⇒ the player must scroll a 2,659px page to find the first thing to do | §6.1, P0 #2, #3 | **built, in part** — the market now sits above the boss's bar (measured: the hunt's grid starts at **529**, the card's button at **582**, the market at **753**, its first buy button at **935**) ⇒ ⇒ the player takes **two visible clicks** to buy their first probe and never hunts for it ✅ ⇒ ⇒ **the 291-pixel step strip** stands between the player and the first screen ✅ ⚠️ ✅ ⇒ ⇒ it is **the other session's element** ✅ ⇒ ⇒ **the PM decides** whether it gives up its height on the hunt's page ✅ |
| **M13-T4** | **The shield has two states** — a *rule*-based finding breaks the shield; a *value*-based finding waits for the proof step (`src/domain/campaign/accept-finding.ts` already judges that); today `buildShield` counts every reportable failure ⇒ the bar says *"broken"* while the card says *"still a suspicion"* ⇒ **two answers to one question**. The bar, the cards, the report and the database must say the same thing | §5.4, P0 #4 | **built and proved** — the shield has **three** states now (`standing` · `awaiting-proof` · `broken`) ✅ ✅ and **one** function decides them ✅ ✅ (`shieldStatus` ✅ ✅, in `src/domain/campaign/campaign.ts` ✅ ✅) ⇒ ⇒ and the bar ✅ ✅, the hunt's page ✅ ✅, the report's page ✅ ✅, the report ✅ ✅, the file ✅ ✅ and the win panel ✅ ✅ all **ask** it ✅ ✅ ⇒ ⇒ and the card asks for a proof **only** while the finding is a suspicion ✅ ✅ ⇒ ⇒ (D-215 ✅ ✅ — **13 mutations, 13 red** ✅ ✅, `tools/proofs/m13-shield-mutation-proof.py` ✅ ✅) |
| **M13-T5** | **A probe that finds nothing is inconclusive, not a finding** — **213 of 1,345** rows in `bug_reports` are titled *"Step N found no element: nothing on the page matches …"* ⇒ a broken selector breaks the boss. A selector that matched nothing is **inconclusive**, and inconclusive breaks nothing | §5.3 C, P0 #5 | **re-scoped** — the 213 rows are the **seeded defects** of three missions (gate 127, inventory 40, a11y 40), not accidental probe failures ⇒ ⇒ so the task is not "a probe that finds nothing" ⇒ ⇒ it is **"a probe that finds nothing must not break the boss"** ⇒ ⇒ and that is **M13-T4**'s subject ⇒ ⇒ this row is **folded into T4** ⇒ ⇒ |
| **M13-T6** | **The raid order is a rule, and the server enforces it** — the market filters by the current raid, but the **buy path never checks** ⇒ a probe of raid 5 can be bought from the first minute | §4.3, P0 #6 | **built and proved** — the buy path asks the hunt's state and refuses a locked raid's probe with `RAID_LOCKED`, in both languages (D-211) |
| **M13-T7** | **Actions are charged once** — the price is the plan's own step count, and it must be deducted **once**, by that price — never twice by a click or a refresh | §4.2 | **built and proved** — the approval claims the plan, and the second of two gives its claim back and is refused (D-211) |
| **M13-T8** | **There is a loss** — `NextMoveState` has eleven states, with `hunt-won` and **no `hunt-lost`** ⇒ running out of actions only earns a refusal. There must be a **Game Over** that says what was spent and how far the player got | §4.4, P0 #7 | **built and proved** — `huntIsLost` is one function; the card says the Game Over before it names a proof, and the report's panel says why, with the actions spent and the progress made (D-211) |
| **M13-T9** | **One language, all the way** — `/target` is **8 English lines** in a Thai room · the report's finding panel prints **four raw codes** (`severity` · `confidence` · `verificationStatus` · `classification`) though the Thai words already exist in `src/domain/reports/vocabulary.ts` · the level door shows **five buttons in two languages at once** · *"Milestone 1"* (a milestone's name) is in the player's text · 13 of 16 sentences in the `runs*` block are mistranslated. **The measuring tool is broken first**: `tools/lang-audit.mjs` cannot get through the room's door, so it reads **404** for every page and reports a page it never measured | §6.5, P0 #8, #9 | **built in part** — the audit signs in and names the door · `/target`'s eight English sentences now ask the room's copy · the level door's five buttons wear the room's pair. The report's **four raw codes** and the `runs*` block's **mistranslations** are still open (D-212) |
| **M13-T10** | **The database and the game state agree** — a hunt that has won still says *"active"*, because `CampaignService.complete()` has **no caller**; the raid's name appears **twice** on the hunt screen; the *"confirm a suspected bug"* command **never opens** on the mission door; the command *"finish the raid and write the report"* **finishes nothing** | §5.4 (last line), P0 #10 | not started |
| **M13-T11** | **The level layer's items that never fire** — *"the accountant's eye"* looks its raid up by id and a level's run is `level:<seed>`, so it finds nothing and never clues · *"the source lens"* has no walk with a `read_source` step at all · *"the receipt"* is `offered: false` in every family · *"the purse"* is a two-layer empty | Sprint 1 — *"fix the existing bugs"* | not started |

### M14 — **Sprint 2 · Redesign the Experience** *(PDS §10 P1 — the screens the player looks at)*

The game's **shape** is right by Sprint 1; this sprint makes it **read** right. The PDS's own
requirement: a player must be able to finish the game **without technical vocabulary**, and must
understand the goal **within 30 seconds**.

| Task | What it does | PDS | State |
| --- | --- | --- | --- |
| **M14-T1** | **The main screen, redesigned** — the boss's name, the current raid, the shield's state, the actions left, what to do next, and the clues that can be bought — in that order, with the primary action above the fold | §6.1 | not started |
| **M14-T2** | **The evidence market reads like a shop** — a name a player understands, a short line about what it checks, the price, and whether it is bought / not yet unlocked. The technical name may live in the detail | §5.1 | not started |
| **M14-T3** | **Fewer steps before the test** — what it checks, what it costs, and the steps in one breath; the whole plan need not be on the main screen | §5.2 | not started |
| **M14-T4** | **The test execution screen** — the state, the important steps in plain words, only the progress the system can confirm, no double-start, and **no success message before the test really finished** | §6.3 | not started |
| **M14-T5** | **The discovery screen** — what happened, in plain words, the key evidence, the actions spent, the shield's state, and the next action; Expected / Actual / Selector / logs stay in the detail | §6.4 | **built, in part** (D-213 — the **verdict**: one table turns the outcome into the PDS's four answers, in both languages, and **every** screen that shows an outcome asks it · the shield's state and the next action are M13-T4's and M14-T1's) |
| **M14-T6** | **The next-action card, redrawn** — the PDS's own list of the states it must cover, each one **linked to an element that exists** and **visible when the action is** | §6.2 | not started |
| **M14-T7** | **Technical details hidden by default** — casual by default, detail on request | §7 | **built** (D-213 — the finding panel's codes, numbers and expected-versus-actual lines went behind a **closed** `<details>`, and the run's own code joined the header's technical line · **the codes are still on the page**, so every guard that reads them still finds them) |
| **M14-T8** | **A short tutorial** — a new player understands the goal in 30 seconds and picks a first clue in 60 | §2, P1 #8 | not started |
| **M14-T9** | **A hint that does not give the answer away** — the hunt's clue must point without naming the defect | P1 #9 | not started |

### M15 — **Sprint 3 · Playtest & Polish** *(PDS §10 P2 + §12 — with ordinary people, not with the team)*

| Task | What it does | PDS | State |
| --- | --- | --- | --- |
| **M15-T1** | **The playtest** — 5–10 people who have never seen it, with no explanation, and the metrics the PDS names: goal understood in **≤30s** · first clue in **≤60s** · first test succeeds **≥80%** · result understood **≥80%** · wants to continue **≥70%**. Recorded: where they stopped, which button they could not find, which word they did not understand, which step felt boring | §12 | not started |
| **M15-T2** | **The boss's own look** — a name, an identity, a theme that says what kind of problem it is, and a picture. The difficulty must come from the **kind of problem**, never from more steps or a busier screen | §8 | not started |
| **M15-T3** | **The moment of discovery** — the animation when the evidence lands | P2 #2 | not started |
| **M15-T4** | **The boss battle's feedback** — the shield breaking must *feel* like the shield breaking | P2 #3 | not started |
| **M15-T5** | **The review after the battle** | P2 #4 | not started |
| **M15-T6** | **An investigation score** | P2 #5 | not started |
| **M15-T7** | **Replay** — play the hunt again with what the player learned | P2 #6 | not started |
| **M15-T8** | **The fixes the playtest found** — the playtest's findings become tasks, and the tasks are done **before** any new feature | §12 (last line) | not started |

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