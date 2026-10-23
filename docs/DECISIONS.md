# BOT BOSS ARENA — Decision Log

Status values: **PROPOSED** (awaiting PM) · **APPROVED** · **REJECTED** · **SUPERSEDED**

Nothing below is approved yet. Decisions are only marked APPROVED once the PM has confirmed them in writing.

---

## D-001 — Project has no existing stack; adopt the spec's recommended stack

**Status:** PROPOSED · **Date:** 2026-10-23

**Context:** The repository contains only `docs/PRODUCT_SPEC.md`. There is no `package.json`, no source, no build tooling, and no git history. Sibling lab directories (`lab1_wordgame`, `lab2_doom`) are standalone Express + vanilla-JS teaching exercises with no shared tooling — they are not "the existing stack" for this project.

**Decision:** Adopt the stack recommended in spec §8: Next.js (App Router) + TypeScript + Tailwind, Playwright, Zod, SQLite, Vitest, Playwright Test.

**Rationale:** "Preserve the working stack" is vacuous here — there is nothing to preserve. The spec's own recommendation is therefore the correct default, and deviating would need a reason that does not currently exist.

**Alternatives rejected:** Express + vanilla JS (matches the sibling labs, but gives no component model for the arena UI, no server components, and more hand-rolled routing); Vite + React SPA (smaller, but no server-side boundary — the spec explicitly requires credentials to stay server-side).

---

## D-002 — SQLite via built-in `node:sqlite`, not `better-sqlite3`

**Status:** PROPOSED · **Date:** 2026-10-23

**Context:** Spec §8 requires SQLite. The usual Node driver is `better-sqlite3`, a native module requiring either a prebuilt binary download or a local compile. The disk has **602 MB free**.

**Decision:** Use Node's built-in `node:sqlite`, accessed only through `src/db/` behind a repository interface.

**Evidence:** Verified on this machine — `node -e "require('node:sqlite')"` succeeds on Node v22.23.3 with no command-line flag (emits only an `ExperimentalWarning`).

**Rationale:** Zero dependencies, zero download, zero native build risk — the right call under a disk constraint. Confining it to one directory means the experimental-API risk (R9) costs a ~20-line adapter rewrite, not a refactor.

**Alternatives rejected:** `better-sqlite3` (native build + ~10 MB download we cannot spare); Drizzle/Prisma ORM (large dependency trees, schema-generation machinery — exactly the "premature abstraction" spec §8 warns against).

---

## D-003 — Demo "web world" is a separate zero-dependency Node server

**Status:** PROPOSED · **Date:** 2026-10-23

**Context:** Spec §5.B and §7 require a controlled demo website with at least three reproducible defects.

**Decision:** Implement the demo as a standalone `node:http` server on port 3101 with zero npm dependencies, rather than as routes inside the arena app.

**Rationale:** (a) It is the *system under test* — sharing a process with the harness that judges it would let one crash corrupt the evidence; (b) zero dependencies cost zero disk and cannot fail from a broken dependency tree; (c) being a real HTTP origin means SSRF allowlisting, redirects, and cookie isolation are genuinely exercised; (d) it gives Playwright Test a stable target independent of the app build.

**Alternatives rejected:** Next.js routes inside the arena app (simpler to serve, but the harness would be testing itself; dev-server compile latency also makes automation non-deterministic).

---

## D-004 — Dual-mode planner: deterministic scripted fallback + optional LLM planner

**Status:** PROPOSED · **Date:** 2026-10-23

**Context:** Spec §7 and §13.2 require both AI-assisted test planning *and* a demo playable without an external API key. The application currently has **no** LLM credential — the only token on this machine belongs to Claude Code and must never be read by the app (D-006).

**Decision:** Implement two planners behind one interface. `scripted` is the default and always available; `llm` activates only when an API key is configured. Every run records `plannerMode`, which is displayed in the UI and printed in the report.

**Rationale:** It satisfies both spec requirements simultaneously and satisfies §9.13 ("clearly label simulated demo results"). A run produced by the scripted planner is never presented as an AI-generated result — this is the single most important honesty property in the product.

**Alternatives rejected:** LLM-only (violates §13.2 — demo would be unusable without a key); LLM-with-hardcoded-key (a credential in source is a critical security defect under §9.1).

---

## D-005 — Arbitrary-URL testing is sequenced last and ships default-off

**Status:** PROPOSED · **Date:** 2026-10-23

**Context:** Journey B ("Test My Website") is listed as P0 in spec §3, but it is simultaneously the highest-risk, least-verifiable, and least valuable feature for a supervised pilot. It requires the target allowlist, SSRF defence, redirect re-validation, and consent capture — all of which are only testable once the controlled runner works.

**Decision:** Build the controlled demo path first. Implement Journey B last, behind an allowlist that is empty by default, with explicit per-target authorization.

**Rationale:** Spec §11 itself instructs us to cut arbitrary-website support before cutting reliability. Doing it last is not a scope cut — it is the spec's own prioritization.

**PM note:** This is a deviation from the P0 ordering in spec §3 and needs explicit sign-off.

---

## D-006 — Do not read, log, or commit the credential in `.claude/settings.json`

**Status:** APPROVED (git handling) · PM rotation still outstanding · **Date:** 2026-10-23

**Context:** `.claude/settings.json` contains a plaintext API auth token and a third-party API base URL. It belongs to the Claude Code tooling, not to this application.

**Decision (approved by PM):** Initialise git with a `.gitignore` that excludes `.claude/settings.json`; **leave the file itself untouched**. The application never reads it. Token rotation is performed by the PM.

**Rationale:** Spec §9.1 forbids exposing API keys in code, logs, screenshots, or reports. Reading a tooling credential into an app process would violate that on day one, and committing it would put it in git history permanently. Excluding it via `.gitignore` — rather than editing it — keeps the user's working configuration intact while guaranteeing the secret never enters version control.

**Rationale:** Spec §9.1 forbids exposing API keys in code, logs, screenshots, or reports. Reading a tooling credential into an app process would violate that on day one, and committing it would put it in git history permanently.

**Note:** I will not edit or delete that file without explicit approval — it is the user's working configuration.

---

## D-007 — Pin exact dependency versions; commit the lockfile

**Status:** PROPOSED · **Date:** 2026-10-23

**Context:** Latest TypeScript is **7.0.2** (the native compiler), ahead of what Next 16.4.2 is built against. `playwright@1.64.1` is the latest npm build, while the cached browser binaries came from Python Playwright 1.64.0.

**Decision:** Pin exact versions — `typescript@5.9.3`, `playwright@1.64.1` / `@playwright/test@1.64.1`, `next@16.4.2`, `react@19.3.1`, `zod@4.6.7`, `vitest@5.0.5`, `tailwindcss@4.3.3` — and commit `package-lock.json`. No `^` ranges on critical dependencies.

**Rationale:** A 30-day clock is the wrong place to be an early adopter. The Playwright pin specifically protects the **already-downloaded browser binaries** (R4): if the npm package expects a revision other than the cached `1248`, it will try to download ~170 MB onto a disk that cannot afford it. M0-T4 verifies this with `npx playwright install --dry-run chromium` before anything is installed.

---

## D-008 — Store evidence on disk with hard quotas and pruning

**Status:** PROPOSED · **Date:** 2026-10-23

**Context:** Spec §7 requires screenshot evidence; §9.10 requires limiting artifact storage. The disk has 602 MB free.

**Decision:** All artifacts live under a single gitignored `storage/` root, with per-run caps on screenshot count and total bytes, automatic pruning of the oldest artifacts when the quota is hit, and absolute-path containment checks so no path can escape the storage root.

**Rationale:** On a nearly full volume, unbounded evidence capture is a self-inflicted outage. Quotas also satisfy §9.10 directly.

**Alternative rejected:** Streaming screenshots to memory only — would break reruns and reports that must reference evidence after the run ends.

---

## D-009 — Deterministic demo state, reset before every run

**Status:** PROPOSED · **Date:** 2026-10-23

**Context:** Defects like "search returns stale results after adding an item" depend on server state. Leaked state between runs makes evidence non-reproducible and tests flaky — which directly undermines "evidence before claims."

**Decision:** The demo server exposes `POST /__test__/reset`; every run resets state and starts from a fresh, isolated browser context. The initial state hash is recorded in the run record.

**Rationale:** A defect you cannot reproduce on demand is not a defensible bug report (spec §5.F, §13.5).

---

## D-010 — Module boundaries enforced by lint rules, not convention

**Status:** PROPOSED · **Date:** 2026-10-23

**Context:** Spec §8 defines strict architectural boundaries (frontend / application / runner / LLM adapter / persistence), and §9.1 forbids credentials reaching the client.

**Decision:** Enforce with ESLint `no-restricted-imports`: `src/app/**` may not import `playwright` or read secrets; `src/domain/**` may not import `next/*` or `playwright`; only `src/app/api/**` and `src/runner/**` may touch Playwright or credentials.

**Rationale:** Conventions erode under deadline pressure; a lint error does not. This is the cheapest possible guard against the most damaging architectural failure (credentials or a browser handle leaking into client code).

---

## D-011 — `npm run doctor` as a first-class preflight command

**Status:** PROPOSED · **Date:** 2026-10-23

**Context:** Both blockers in this assessment (full disk, unlaunchable Chromium) would otherwise surface as confusing errors deep inside `npm install` or a Playwright launch.

**Decision:** Write `tools/doctor.mjs` exposing `npm run doctor`, which checks Node version, free disk space, browser binary presence, an actual headless browser launch, and required environment configuration — exiting non-zero with a specific remedy for each failure.

**Rationale:** Setup and troubleshooting documentation is itself a P0 deliverable (spec §3 item 15). A single diagnostic command is more reliable than prose, and it is the detection mechanism for risks R1, R2, and R4.
---

## D-012 — Initialise git on `main` with a secret-excluding `.gitignore`

**Status:** APPROVED · **Date:** 2026-10-23

**Context:** The project was not under version control, so there was no rollback path, no reviewable diff, and no protection against a secret entering history.

**Decision:** `git init -b main` with a `.gitignore` covering `node_modules/`, `.next/`, `storage/` (evidence), `.env*`, `.tooling/`, and `.claude/settings.json`. The initial commit is **not yet made** — `git config user.name` / `user.email` are unset on this machine, so the PM must set an identity (or confirm what to use) before the first commit.

**Rationale:** Makes every subsequent milestone reviewable and reversible, and prevents the known credential from ever being committed.

---

## D-013 — No disk cleanup performed without PM's explicit per-item approval

**Status:** APPROVED (hold) · **Date:** 2026-10-23

**Context:** The root volume is at 100% and **actively shrinking** — free space fell from 602 MB to 497 MB during the assessment session alone, as other users write to this shared machine. Cleanup is genuinely necessary, but every candidate directory is either user configuration or a shared resource.

**Decision:** Nothing is deleted until the PM has reviewed a written explanation of each candidate and approved specific items. Reclaimable space belongs exclusively to this user (VS Code server versions, pip/npm caches) or requires `sudo` (system logs).

**Rationale:** Deleting tooling directories can break the user's editor, and the space behind them is not ours to reclaim. The ~263 GB that `du` cannot account for belongs to other users and is not ours to touch under any circumstances.

---

## D-014 — Rootless browser libraries extracted to `~/.tooling/syslibs` (no sudo)

**Status:** APPROVED (PM) · **Date:** 2026-10-23

**Context:** The PM's account is not in the sudoers file, so `sudo npx playwright install-deps chromium` is impossible. Chromium could not launch: 16 shared libraries were missing (`libnss3`, `libnspr4`, `libgbm`, `libasound`, `libatk`, `libcairo`, `libpango`, …).

**Decision (approved by PM):** Download the required Ubuntu `.deb` packages from the official archive (`archive.ubuntu.com`, Ubuntu 24.04 noble) with `apt-get download`, extract them with `dpkg -x` into `~/.tooling/syslibs/`, and run Chromium with `LD_LIBRARY_PATH` pointing there. Nothing is installed system-wide.

**Evidence:**
- 42 packages, **20.1 MB** downloaded; 61 MB extracted
- `libllvm20` (29.9 MB) and `mesa-libgallium` (10.5 MB) deliberately excluded — they are GPU-acceleration libraries; headless Chromium renders with SwiftShader (software) and does not need them
- `ldd` on Chromium now reports **zero missing libraries**
- Playwright launched Chromium, loaded `https://example.com` (HTTP 200, title "Example Domain"), and wrote a valid 4098-byte PNG screenshot

**Consequences:**
- Nothing is modified outside `~/.tooling/`. Deleting that one directory fully reverts the change.
- No other program on the machine is affected — the libraries are only visible to processes that opt in via `LD_LIBRARY_PATH`.
- The extracted libs are tied to Ubuntu 24.04. An OS upgrade could invalidate them; `npm run doctor` must detect and report this rather than fail obscurely.
- Playwright must be launched with `LD_LIBRARY_PATH` set. This belongs in the `npm run doctor` preflight and in the run scripts.

**Security note:** the Chromium sandbox is **not** disabled — it launches with the default sandbox intact.

---

## D-015 — `LD_LIBRARY_PATH` shim required by the browser runner

**Status:** PROPOSED · **Date:** 2026-10-23

**Decision:** All Playwright invocations (dev server, production runs, Playwright Test e2e) will set `LD_LIBRARY_PATH` to the extracted prefix via the npm scripts, so the requirement is invisible to developers rather than a per-command footgun.

**Open question for PM:** the prefix lives outside the repository (`~/.tooling/`) on purpose — it is a machine-level workaround, not project code. A setup script will regenerate it on a fresh machine.
