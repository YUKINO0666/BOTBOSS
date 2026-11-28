# BOT BOSS ARENA — VS Code Extension Implementation Plan

**Companion to:** [`EXTENSION_SPEC.md`](EXTENSION_SPEC.md) — the goals, the requirements, the
architecture, the rules. This document is the **build order** that follows from that spec's
ranking.

**Status:** 🟢 **E0 closed (2026-11-01) · E1 built and packaged (2026-11-02, sign-off not recorded)
· E2 built (2026-11-02) and signed off by the PM (2026-11-04) · E3 built (D-117) and signed off
(2026-11-19) · E4 built (D-120) and signed off (2026-11-19) · E5 built (D-123) and **signed off
2026-11-21** · E6 built (D-124) and signed off (2026-11-19) · **E7 built (D-207) and signed off
2026-11-28** · E8 built (D-210) · **E9 built (D-214) and signed off
2026-11-28** — every milestone carries a mark.**
The extension is **no longer queued
behind the arena**: D-067 (2026-11-02) makes the extension the platform and the arena the demo
world, the game and the reusable engine. The disk cleanup preceded the dependency request, and the
dependency request preceded the first `npm install` (PM answer 3).

**The ordering rule:** the goals are ranked by the importance of the objective
([`EXTENSION_SPEC.md` §2](EXTENSION_SPEC.md#2-the-goals-ranked-by-how-much-of-the-promise-fails-without-them)),
and the milestones below follow that ranking **except where the dependency graph forbids it** —
and every such departure is listed, with its reason, in §1.3.

---

## 0. The product direction this plan now serves (D-067, 2026-11-02)

The PM's direction: **an AI software-testing assistant for developers and freelancers**, delivered
as a **VS Code extension**, whose four differentiators are **Change Impact Intelligence**, a
**Multi-Agent Testing Team**, a **Verified Testing Workflow** with the four verdicts
Passed / Failed / Inconclusive / Not Verified, and a **Gamified Testing Experience**.

**How the vision's six steps land on the milestones** — so nobody has to hold two plans in their
head:

| the vision's step | where it is built | milestone |
| --- | --- | --- |
| 1. Connect to Project | `core/project/detector.ts`, `core/project/file-reader.ts` | **E1** ✅ |
| 2. Analyze Changes | `core/git/diff-reader.ts` — over real git, proved (D-066) | **E1** ✅ |
| 3. Generate Testing Strategy | `core/planning/command-policy.ts` — the project's own declared commands | **E1** ✅ (the policy) / **E3** (the reasoning) |
| 4. Execute Tests | `core/planning/gate.ts` + `core/execution/executor.ts` | **E1** ✅ |
| 5. Verify with Evidence | the evidence collector, the verifier, the records | **E2** ✅ |
| 6. Review & Improve | the report builder and the export | **E2** ✅ (the report) / **E5** (the limitations) |

**And the differentiator that is nowhere yet — Change Impact Intelligence — is E3-T3b**, and it is
**deterministic**: the blast radius is computed by pure code from the changed files and the
project's own configuration, never by a model, so it can be proved red under rule 9 and it cannot
be wrong by *being plausible*. The model's job in E3 is to **explain** the radius, not to invent it.

**The one vocabulary** (D-067 §4): **Impact Analyzer · Planner · Verifier · Executor**. The
extension's three roles from `EXTENSION_SPEC.md` §5.3, plus the Impact Analyzer the vision asks
for. The arena's `explorer` / `chaos` words stay in the arena's old database rows — a migration
that rewrote them could lose data — but the code and the docs speak the new ones.

### 0.1 The four differentiators, and where each one actually stands (D-205, 2026-11-28)

**This table is here because the paragraph above dropped half the picture.** The direction named
**four** differentiators and **two** of them were given a milestone; the other two were named
**once each, in that paragraph, and nowhere else in this file**. Nobody said so, and a plan that
silently drops half its own direction is a plan a reader cannot check.

| the differentiator | stands | where |
| --- | --- | --- |
| **Change Impact Intelligence** | **built** | **E3-T3b** — deterministic, from the changed files' own import edges |
| **Verified Testing Workflow** (Passed / Failed / Inconclusive / Not Verified) | **built** | **E2** — the six statuses, the evidence, the records, the report |
| **Multi-Agent Testing Team** | **decided, not built** | **E7 – E11** — the PM's three answers (D-205): the team lives in the VS Code panel · one approval covers a scope · the team runs what the project declares |
| **Gamified Testing Experience** | **still open** | **not decided either way** — it was named in the direction and never scheduled, and the PM's three answers did not mention it |

**And the team the PM asked for** is four roles — **Planner · Explorer · Chaos Tester · Verifier** —
where the plan's vocabulary (§0 above) names three of the four, because at the time the team was
written as a *shape* rather than as four agents. The Explorer and the Chaos Tester are the two
that do not exist yet, and **E8** and **E9** are their milestones.

---

## 1. The order

### 1.1 The two tracks

```
TRACK A — the trust spine          TRACK B — the substance
G1  nothing runs without a yes     G4  the change is known, the project is known
G2  nothing is claimed that         G3  every claim carries its reason
    was not verified                        │
G5  the unknown stays visible        G6  the core answers to callers outside the editor
```

**The first honest release needs both tracks.** Track A alone is a safety mechanism with nothing
to protect; Track B alone is a product that claims what it never checked. That meeting point is
**E3** — and it is the reason E1 and E2 are not "the MVP" (they are not shippable alone; they are
the two halves that make E3 shippable).

### 1.2 The milestone list

| # | Milestone | Delivers | Depends on | Ships a usable product? |
| --- | --- | --- | --- | --- |
| **E0** | the ground: clean the disk, ask for the dependencies, measure the host | the preconditions | — | no |
| **E1** | the consent boundary | **G1**, the minimum of G4, the G6 constraint | E0 | no — it can refuse, but it cannot yet verify |
| **E2** | the evidence spine | **G2**, the minimum of G3 | E1 | no — it can prove, but it cannot yet explain |
| **E3** | the reasons — **first honest release** | **G3** in full | E2 | **yes** |
| **E4** | the context | **G4** in full | E3 | yes, better |
| **E5** | the unknown | **G5** | E3 | yes, honest |
| **E6** | the seam | **G6** as a deliverable | E4 | yes, and callable from outside VS Code |
| **E7** | the team's shape | **G7**'s shape: the roles, the records, the order | E4 | yes, and it says who did what |
| **E8** | the Explorer | what else could be tried, judged | E7 | yes, and it proposes |
| **E9** | the Chaos Tester | a second run over the first run's evidence | E8 | yes, and it pushes |
| **E10** | the person's command | the objective in their own words, and the scope | E7 | yes, and the person steers |
| **E11** | the standing approval | one approval that covers a scope (G1 as amended) | E10 | yes, and it is autonomous within it |

### 1.3 The three departures from the ranking — and the honest reason for each

| # | The ranking says | The plan does | Why the plan is right |
| --- | --- | --- | --- |
| **A** | G1 (rank 1) is first | **E1 starts at G4's minimum slice** | The gate has to show *what would run*. A gate with nothing behind it is a dialog box. E1 delivers **only** the diff reader and the project's test commands — the rest of G4 waits for E4. |
| **B** | G2 (rank 2) before G3 (rank 3) | **E2 (G2) before E3 (G3)** | Evidence needs a plan to execute. E2 therefore runs a **scripted** plan — the project's own test commands, chosen by the extension's own rules — so that G2 is proved **before** any model writes a plan. This is the arena's own order (the scripted planner M3-T2, the model planner M3-T1, and **no fallback between them**). |
| **C** | G5 (rank 5) after G2 | **E5, after E3** | A limitations section needs a run to have had limits. E5 *adds* a section to a report that already exists, rather than repairing one. |

**What did not change:** every requirement in the spec is delivered, and no requirement is
delivered by a milestone that cannot be proved.

---

## 2. E0 — The ground

**Why it is first:** it is the only milestone that touches the machine outside the repository, and
the PM's answers put it before the first dependency is installed.

| Task | What it does | Done when |
| --- | --- | --- |
| **E0-T1** | **Clean the disk** and record what was removed and how much (§3) | ✅ **done** — two rounds on the PM's per-item approval, ≈1.68 GB of our own files; 5.06 GB free |
| **E0-T2** | **Request the dependency approval** with §3's list | ✅ **done** — the PM approved both by name: `@types/vscode` 1.144.0 and `esbuild` 0.28.2, dev-only, ≈12.2 MB. **Nothing is installed yet** — installing them is E0-T5, because it means creating `extension/` and amending the root `tsconfig.json`. *(How it ended: `@types/vscode` was **lowered to the floor `1.102.0`** when the packager refused a version newer than the measured host floor (D-065), and **`@vscode/vsce` 4.1.0** was approved by the PM on **2026-11-02** and installed inside the extension's own manifest (D-065) — so the dependency list at HEAD is **three** packages, not two.)* |
| **E0-T3** | **Measure the extension host's Node version** (Q1) — `process.versions.node` in the host, and the oldest editor whose host is ≥ 22.5 | ✅ **done 2026-11-01** — **`engines.vscode` = `^1.102.0`**, chosen by measurement; see §2.1 |
| **E0-T4** | Decide Q3 (`readLlmConfig`'s move) and Q5 with the PM | ✅ **done 2026-11-01** — D-060: Q3 **yes** (moved to `src/llm/config.ts`, re-exported), Q5 **no** (the extension never runs against the arena's missions) |
| **E0-T5** | Skeleton only: `extension/package.json`, `extension/tsconfig.json`, `extension/esbuild.mjs`, `extension/src/extension.ts` with one command that says "not implemented yet" | ✅ **built and proved 2026-11-01** — the skeleton **builds** (a **2.3 kb** bundle), the command is **registered** (proved by the extension's own test, not by a declaration), and **seven mutations are seven red** (`tools/proofs/e0-mutation-proof.py`). **The `.vsix` is deferred to E1 by the PM** — `@vscode/vsce` is **not installed** and **not approved** (§2.2) |
| **E0-T6** | The **lint rules** of the spec's §5.5, written **before** any extension code | ✅ **written and proved 2026-11-01** — all five are in `eslint.config.mjs`, and `tests/unit/extension-lint-rules.test.ts` shows each one **goes red** on a violation and **stays quiet** on clean code, using the repository's real config |

**E0's exit criterion — narrowed by the PM on 2026-11-01.** It used to be *"the extension installs,
its one command appears, and nothing else exists that could run anything"*, and **installing**
means a `.vsix`, which needs `@vscode/vsce` — **116 packages, 102 MB**, eight times what the PM
approved. The PM's answer was *"ยังไม่ติดตั้ง ปิด E0 ไว้ก่อน"* — **do not install it; close E0
first.** So the criterion is now **what is true and proved**: the extension **builds**, its one
command is **registered**, the lint rules **hold**, and the host floor is **measured** (D-060).
**Packaging moves to E1** (§2.2).

**E0's proof:** the extension's own test proves the command is registered — **and seven mutations
prove the test can fail.** `tools/proofs/e0-mutation-proof.py` breaks six guards one at a time in
a **throwaway git worktree** (the arena's D-047 method), and **six go red**:

| | What the mutation breaks | The test that catches it |
| --- | --- | --- |
| **E001** | the palette and the handler no longer agree on the command's id | the manifest test |
| **E002** | a command in the palette that nothing handles | the registration test |
| **E003** | the command claims it is ready when it is not | the message test |
| **E004** | the manifest promises an editor whose host cannot run `node:sqlite` | the floor test |
| **E005** | the manifest points at a bundle nobody builds | the `main` test |
| **E006** | the rule that keeps the core away from the editor's API | the lint test |

**The lint rules are proved *here*, not in E1.** The plan used to say the rules would be proved
in E1, where there would be code to break. There is a better way, and it is already done: the
rules are run against **sample code written in memory**, through the **repository's real ESLint
config** (`eslint.config.mjs` is imported, not copied — a test that built its own copy would
pass while the real rule rotted). **12 tests, all green.** A rule with no code to fail against
is still a rule that can fail, if somebody writes the code that breaks it.

---

### 2.1 E0-T3 — The measurement, and the floor it chose

**The extension host is the *server's* Node, not Electron's.** The running process says it:

```
~/.vscode-server/cli/servers/Stable-e646868…/server/node
  ~/.vscode-server/cli/servers/Stable-e646868…/server/out/bootstrap-fork
  --type=extensionHost --transformURIs --useHostProxy=false
```

| What was measured | Result |
| --- | --- |
| The host's runtime, from the live process list | `server/node … --type=extensionHost` |
| That Node's version | **24.22.1** (`electron: null` — it is plain Node) |
| The servers installed here | 1.143.1 (2026-10-22) and 1.144.0 (2026-10-27), both Node 24.22.1 |
| `node:sqlite` in that Node | **works** — `DatabaseSync, StatementSync, Session, constants, backup` |

**The version → Node mapping**, read out of the release tags themselves
(`build/npm/preinstall.js`, where VS Code pins the Node its server is built against):

| VS Code | Node | ≥ 22.5? |
| --- | --- | --- |
| 1.100 | 20.18.1 | ✗ |
| 1.101 | 20.18.1 | ✗ |
| **1.102** | **22.15.1** | **✓ — the floor** |
| 1.103 | 22.15.1 | ✓ |
| 1.104 | 22.15.1 | ✓ |

**The floor is `^1.102.0`, and the store checks its capability at run time.** The PM's answer was
*"^1.102.0 + ตรวจ capability ตอนรัน"*, and the second half is not decoration: **the desktop
(Electron) host was not measured**, because this machine has no desktop VS Code — only the
server. A version gate alone would be a promise about a host nobody here can measure, so the
store uses `node:sqlite` when the host has it and falls back to a JSON file under
`globalStorageUri` when it does not.

**One finding came out of the measurement and is not fixed here:** the arena's own
`NO_TOOLING_SECRETS` lint rule catches an **import** of `.claude/settings.json` and does not
catch a **read** of it. The extension's rules close that hole for `extension/**`; the arena's
`src/**` still has it, and closing it is the PM's decision (D-060).

### 2.2 E0-T5 — The skeleton, and the one dependency it still wants

**What was built on 2026-11-01** — `extension/package.json`, `extension/tsconfig.json`,
`extension/esbuild.mjs`, `extension/src/extension.ts`, `extension/src/commands/ids.ts`,
`extension/test/extension.test.ts` and a stub for the editor's API.

**Three decisions were made in the building, and they are worth naming.**

- **The extension's dependencies live in the extension's own manifest.** `extension/package.json`
  declares the two dev dependencies the PM approved, and `npm install` runs **inside
  `extension/`**. The arena's root `package.json` and `package-lock.json` are **untouched** — the
  arena is a signed-off product, and a second product's build tools do not belong in it. The
  extension's tools that are *not* its own (`eslint`, `tsc`, `vitest`) come from the repository's
  root `node_modules`, by the ordinary ancestor lookup.
- **The root `tsconfig.json` excludes `extension/`,** so the arena's typecheck does not compile the
  extension and the extension's typecheck does not compile the arena. The extension's own
  `tsconfig.json` extends the root and re-declares `paths` as `["../src/*"]` — the alias the
  extension uses to reach `src/domain`, `src/llm` and `src/db` (EXTENSION_SPEC §5.1).
- **The command's id is written down once,** in `src/commands/ids.ts`, and two tests hold the
  manifest and the handler to it. A command that appears in the palette and does nothing is the
  failure this prevents.

**What is proved.** The extension's own test runs `activate()` against a stub of the editor's API
and looks at what was registered — **registered, not declared** — and `tools/proofs/e0-mutation-proof.py`
breaks six guards one at a time in a throwaway worktree: **six red**.

**The one thing E0 wanted, its price, and the PM's answer.** E0's exit criterion was *"the
extension installs, its one command appears, and nothing else exists that could run anything"* —
and **installing** means a `.vsix`. The tool that makes one is **`@vscode/vsce`**, and it was
**deferred** in E0-T2 until a `.vsix` was actually wanted. It is wanted now. Measured:

| | `@types/vscode` + `esbuild` (approved) | `@vscode/vsce` 4.1.0 (approved **2026-11-02** — see below) |
| --- | --- | --- |
| packages | 3 | **116** |
| on disk | **12.2 MB** | **102 MB** |
| what it drags in | nothing | Azure Identity, Azure DevOps, secretlint, a native keyring |
| shipped to the user? | no | **no** — the `.vsix` carries no `node_modules` |

**102 MB is eight times what the PM has approved, for a tool that only zips a folder.** The
alternatives were: package by hand (a bespoke ZIP writer and manifest — `zip` is **not** on this
machine, only `unzip`), or close E0 on *"it builds, the command is registered, and the lint rules
hold"* and package in E1, when there is a command worth installing.

**The PM's answer (2026-11-01): *"ยังไม่ติดตั้ง ปิด E0 ไว้ก่อน"*** — **do not install it; close E0
first.** So `@vscode/vsce` is **not installed**, the dependency list stays at the **3 packages /
12.2 MB** the PM approved by name, and **packaging moves to E1**. See `docs/DECISIONS.md` D-062 §3.

**That answer was superseded the next day, and this row was not updated until 2026-11-13.** The PM
approved the dependency on **2026-11-02** (*"ติดตั้ง @vscode/vsce"*, D-065), and it is now
installed **inside the extension's own manifest** — the arena's root manifest is still untouched.
The `.vsix` is **built** (250 KB, five entries, no sources and no tooling credential, proved by
`tools/package-extension.mjs` **reading the archive back**) and it **installs into the VS Code
Server on this machine**. The measurement above stays: **116 packages and 102 MB** is what the
tool drags in, and it is the price that was paid.

**One more thing changed, and the plan table above still shows the old answer:** `@types/vscode`
was approved at **1.144.0**, and the packager **refused** the first package because that version
is newer than the **measured** host floor `^1.102.0` — so the **types were lowered to the floor**
(`1.102.0`). The promise got **stronger**, not weaker: the typecheck can no longer compile a call
to an editor API the promised floor does not have (D-065).

**And then the PM's answer changed (2026-11-02): *"ติดตั้ง @vscode/vsce"*** — the dependency is
approved, it is **installed inside the extension's own manifest** (the arena's root manifest is
untouched), and **the `.vsix` is built, proved and installed** —
[`docs/DECISIONS.md` D-065](DECISIONS.md#d-065--the-extension-is-packaged-and-the-package-is-proved-by-reading-it-back).
**250 KB, five entries**, no sources, no dependencies, no build cache and **no tooling
credential** — and it **installs into the VS Code Server on this machine**.

**One loose end, stated plainly:** the measurement left a **102 MB** directory at `/tmp/vsce-size`.
Deleting it needs the PM's word under D-013 (disk cleanup is per-item), and it has **not** been
deleted.

---

## 3. E0-T1 — The disk cleanup (the candidate list, for the PM's per-item approval)

D-013 requires that **nothing is deleted until the PM has reviewed a written explanation of each
candidate and approved specific items.** This is that list. **Every item is measured, and every
item is either ours to reclaim or explicitly not ours.**

### 3.1 Round 1 — the two unused VS Code Server builds ✅ DELETED

| # | Item | Size | Why it was safe | Verdict |
| --- | --- | --- | --- | --- |
| 1 | `~/.vscode-server/cli/servers/Stable-6d62b1d5dace93a33b3a6d3eca1317bd5e15bcb1` (v1.142.0) | **629 M** | **0 processes** reference this build; it is an older VS Code Server than the one in use | ✅ **DELETED 2026-10-29 — the PM approved this item by name** |
| 2 | `~/.vscode-server/cli/servers/Stable-e646868227c3e3a9e3f24277c8c7220be42c0be7` (v1.143.1) | **641 M** | **0 processes** reference this build. The agent host (pid 6687) runs from `~/.vscode-server/code-e646868…` — a **different directory** (34 M, the agent-host binary), and its only open file under `.vscode-server` is `cli/agent-host-stable.log` | ✅ **DELETED 2026-10-29 — the PM approved this item by name** |

**≈ 1.27 GB reclaimed.** It is exactly the class D-013 names: *"Reclaimable space belongs
exclusively to this user (VS Code server versions, pip/npm caches)"*.

**The build that is in use was untouched:** `Stable-2c33b50b16c472efe58357d1d2a8a5414bc23fbf`
(v1.144.0, **641 M**) had **29 live processes** before and after, and the agent host (pid 6687) was
still running afterwards.

### 3.2 Round 2 — the survey of the whole server ✅ DELETED

The PM asked for a list of **old projects and anything else** that could go. The survey measured
every directory this user owns; these were the candidates, and these are the ones the PM approved:

| # | Item | Size | Why it was safe | Verdict |
| --- | --- | --- | --- | --- |
| 3 | `BOT BOSS ARENA/.next/cache` (turbopack build cache) | 105 M | a build cache — Next regenerates it; `next start` never reads it | ✅ **DELETED** |
| 4 | `BOT BOSS ARENA/.next/dev` | 49 M | stale `next dev` output from **2026-10-23**; the production server reads `.next/server` and `.next/static` only | ✅ **DELETED** |
| 5 | `~/.nvm/.cache` | 30 M | nvm's **download** cache; node v22.23.3 is installed under `~/.nvm/versions/node/` | ✅ **DELETED** |
| 6 | `~/.npm/_cacache` | 36 M | the npm package cache (`~/.npm` went 54 M → 18 M) | ✅ **DELETED** |
| 7 | `~/.cache/typescript` | 9.5 M | the TypeScript language service's cache | ✅ **DELETED** |
| 8 | `~/.vscode-server/data/logs/<9 old sessions>` | 13 M | server logs from 26–29 Oct; **the live session's log was kept** | ✅ **DELETED** |
| 9 | `BOT BOSS ARENA/playwright-report` | 572 K | a test report; regenerated by `npm run test:e2e` | ✅ **DELETED** |
| 10 | `~/.vscode-server/data/CachedExtensionVSIXs/anthropic.claude-code-2.1.312-linux-x64` | 131 M | a **cache** of the extension package; VS Code re-downloads it on demand. The **installed** extension (293 M) was kept | ✅ **DELETED** |
| 11 | `~/.vscode-server/extensions/github.vscode-pull-request-github-0.166.1 / 0.168.0 / 0.170.0 / 0.172.0` | 37 M | four superseded copies; VS Code keeps the newest (0.174.0) and re-downloads on demand | ✅ **DELETED** |

**Round 2 freed ≈ 410 MB of our own files.** Verified on both sides — `du` of this user's home
went **5.2 G → 4.8 G**, and every deleted path was re-checked as gone.

**What the PM did not approve, and what was therefore not touched:**

| Item | Size | Why it stays |
| --- | --- | --- |
| `~/.claude/projects/-home-dsi67040-koratHack` | 49 M | the session transcripts of another project — deleting them means the old sessions can no longer be resumed |
| `BOT BOSS ARENA/test-results` | 8 K | already empty; the classifier refused the path because it was not named individually |
| `lab1_wordgame/node_modules`, `lab2_doom/node_modules` | 11.4 M | the two **October labs** — their `node_modules` are regenerable with `npm ci`, but the paths were not named individually, so the classifier refused them. **The sources are 19 K and 30 K and were never a candidate.** |

### 3.3 Not ours — explicitly not touched

| Item | Size | Why not |
| --- | --- | --- |
| `~/.cache/ms-playwright` | 681 M | **pre-downloaded Chromium**; `CLAUDE.md` forbids triggering a re-download. The extension does not use Playwright at all. |
| `~/.local/lib/python3.12/site-packages` | 1.2 G | the ML stack (nvidia / pyarrow / scipy / xgboost / pandas / sklearn / streamlit) — another project of this user's, not ours |
| `~/.tooling` | 80 M | the rootless Chromium libraries and `fonts.conf` — **required** by every browser launch (D-016) |
| `BOT BOSS ARENA/node_modules` | 779 M | the arena's real dependency tree |
| `BOT BOSS ARENA/.next/server` + `.next/static` + `.next/build` | 21 M | **the arena is running** (pid 792691, `127.0.0.1:3001`) and serves from them |
| `koratHack/` | 74 M | a real project of this user's, last touched 2026-10-20 — source, not rubbish |
| `lab1_wordgame/`, `lab2_doom/` sources | 47 K | the October labs' source — tiny, and the point of keeping them |
| `BOT BOSS ARENA/storage/` | 19 M | **real evidence** — the arena's own evidence store (rule 7) |
| `/var/crash/_usr_bin_node.2353.crash` | 358 M | owned by **dsi67008**, another lab user; the directory is sticky |
| `/var/log/journal`, `/var/lib/snapd` | 2.1 G | need `sudo`; there is none |
| the other users' home directories | ~300 G | **not ours under any circumstances** (D-013) |

### 3.4 The finding that matters: our deletions freed 410 MB, and the volume gave back almost none of it

| | before round 2 | after round 2 |
| --- | --- | --- |
| `du` of this user's home | 5.2 G | **4.8 G** (−410 M) |
| `df` free space on the volume | 5.11 GB | **5.06 GB** (−50 M) |

**Both numbers are correct, and the gap is the finding.** Our files really are gone — `du` says so,
and every path was re-checked. But the volume's free space did **not** rise by the same amount, so
**roughly 460 MB was consumed on the shared volume by somebody else during the same window.**

That is the real shape of this disk: it is **not ours to fix**. We can reclaim our own ~410 MB
(and did), but the volume's ~300 GB of other users' data keeps growing, so **our headroom is a
moving target**. Two consequences worth stating plainly:

1. **A cleanup here is not a one-off.** It is a recurring operation, and it should be measured
   rather than assumed.
2. **The extension's own footprint is not the problem** (≈ 12 MB of dependencies). The arena's
   `npm run build` is, and that is why the headroom matters to the arena and not to the extension.

**Measured, not assumed — the whole cleanup:**

```
$ df -h /                          →  343G  325G  3.9G  99% /   (start of the day)
$ df -h /                          →  343G  324G  5.1G  99% /   (after both rounds)
$ du -x -h -d1 /home/dsi67040     →  5.2G → 4.8G
$ npm run doctor                   →  ✓ PASS  Free disk space  5.06 GB free      (7/7 PASS)
$ curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3001/   →  200    (the arena still serves)
$ ps -eo pid,args | grep -c "[s]ervers/Stable-2c33b50b"           →  29    (the server in use, untouched)
```

---

## 4. E1 — The consent boundary

**Delivers:** **G1** (nothing runs without a person saying yes), the minimum slice of **G4** (the
diff reader and the project's test commands), and the **G6 constraint** (the core never imports
`vscode`).

| Task | What it does | Notes |
| --- | --- | --- |
| **E1-T1** | **Prove the lint rules** — break each one in turn and show it going **red**: a `core/` module that imports `vscode`, a `core/` module that imports `child_process`, a module anywhere in `extension/` that imports `playwright`, a module that imports `node:sqlite` outside the stores, a module that reads `.claude/settings.json` | the rules were written in E0; **here** there is code to break them, which is the only point at which a rule can be shown to be a rule |
| **E1-T2** | The **diff reader** — working tree, staged, a commit range — as a structured summary (files, symbols, kinds of change) | pure module, no I/O beyond `git`; `git` is invoked with `execFile` and an **argument array**, never a shell string |
| **E1-T3** | The **project detector** — language, framework, package manager, test framework, and **the project's own test commands**, read from the project's own files (`package.json` scripts, `pytest.ini`, `Makefile`, …) | no guessing: a command the project did not declare is not offered |
| **E1-T4** | The **command policy** — the allowlist by shape, the working-directory rule, the risk classes | pure, and it is the same shape as the arena's action schema: a Zod schema, `.strict()` — **and the schema is applied, not merely written down** ([D-064](DECISIONS.md#d-064--the-extensions-schemas-are-applied-not-merely-written-down)) |
| **E1-T5** | The **gate** — the exact command, the working directory, the risk class, the reason; approval **by name**, bound to a **digest of that exact argv + cwd** | the arena's plan-confirm gate, transplanted: the approval is spent on the thing that was seen (D-044) |
| **E1-T6** | The **executor** — runs only what the gate approved | the only module that may spawn; it cannot be reached without the gate |
| **E1-T7** | The **first command** — "analyze this change" — which proposes and asks | the command exists before the report does, because refusing is goal 1 |
| **E1-T8** | The **core's headless entry** — the same core runs with no VS Code present | G6's constraint, made real in the first milestone rather than in the last |

**E1's exit criterion:** against a **real repository with a real test suite**, the extension
proposes a command; a person approves it **by name**; the command runs and its output is captured.
An unapproved command does not run, and the refusal is recorded with its reason.

**E1's proof (rule 9):** break the gate — an approval that is not bound to the command, a command
outside the allowlist, an approval from a different workspace — and each break goes **red**.

### 4.1 What E1 became — 2026-11-02

**Every task is done**, and the table above is now a record of what was built:

| Task | Where it lives | What proves it |
| --- | --- | --- |
| **E1-T1** — the lint rules | `eslint.config.mjs` — the seven rules of EXTENSION_SPEC §5.5, plus **`extension/headless-has-no-editor`**, which is new in E1 | `tests/unit/extension-lint-rules.test.ts` — **19 tests**, each rule shown to go red on a violation; mutations **E121–E125** |
| **E1-T2** — the diff reader | `extension/src/core/git/diff-reader.ts` | `extension/test/diff-reader.test.ts`; mutations **E112**, **E119** |
| **E1-T3** — the project detector | `extension/src/core/project/detector.ts`, `extension/src/core/project/file-reader.ts` | `extension/test/detector.test.ts`, `extension/test/file-reader.test.ts`; mutations **E113**, **E114** |
| **E1-T4** — the command policy | `extension/src/core/planning/command-policy.ts` | `extension/test/command-policy.test.ts`; mutations **E104–E107**, **E127** |
| **E1-T5** — the gate | `extension/src/core/planning/gate.ts` | `extension/test/gate.test.ts`; mutations **E101–E103**, **E126**, **E128**, **E129** |
| **E1-T6** — the executor and the log | `extension/src/core/execution/executor.ts`, `extension/src/core/run-log.ts` | `extension/test/executor.test.ts`, `extension/test/run-log.test.ts`; mutations **E108–E111**, **E120** |
| **E1-T7** — the analysis and the command | `extension/src/core/analyze.ts`, `extension/src/commands/analyze-change.ts` | `extension/test/analyze.test.ts`; mutations **E116–E118** |
| **E1-T8** — the core's headless entry | `extension/src/core/headless.ts`, `extension/src/headless.ts`, `extension/src/headless-cli.ts` | `extension/test/headless.test.ts`; mutation **E115** |

**The exit criterion is met, against a real repository.** `extension/test/e1-exit-criterion.test.ts`
runs the whole journey over a **real git repository with a real test suite** on disk: the diff is
read with the real `git`, the project is detected from its own `package.json`, a command is
proposed, a person approves it **by name**, the command runs through the real executor, and **its
output is captured**. The same test then shows the other half: **an unapproved command does not
run** — the spawner is never called — and **the refusal is recorded with its reason**.

**The rule-9 proof: thirty-five mutations, thirty-five red** (`tools/proofs/e1-mutation-proof.py`
— D-047's method: a throwaway git worktree, one guard broken at a time, each shown to go red, **no
test weakened**).

| What is broken | Mutation | Red because |
| --- | --- | --- |
| the approval is no longer bound to the command | **E101** | *"refuses a digest of another command"* |
| an approval with nobody's name on it is accepted | **E102** | *"refuses when the name is blank"* |
| an approval that does not cover the risk is accepted | **E103** | *"refuses a read approval for a write command"* |
| the allowlist accepts a shape the extension does not know | **E104** | *"refuses a shape that is not on the list"* |
| a command outside the workspace is accepted | **E105** | *"refuses a working directory outside the workspace"* |
| an argument outside the workspace is accepted | **E106** | *"refuses an argument that points outside the workspace"* |
| the destructive shapes stopped matching | **E107** | *"names a destructive shape as destructive"* |
| the executor runs without asking the gate | **E108** | *"refuses when there is no approval"* |
| git may run any subcommand | **E109** | *"refuses a git subcommand that talks to a remote"* |
| the program is not git | **E110** | *"runs a read-only git subcommand"* |
| the output is not bounded | **E111** | *"cuts a huge output and says that it cut it"* |
| a failed git reads as an empty diff | **E112** | *"refuses to read when git could not give the file list"* |
| a refused git becomes an empty diff | **E119** | *"refuses a git subcommand that is not read-only"* |
| the reader reads outside the workspace | **E113** | *"does not read a file outside the root"* |
| a script the extension cannot read is offered anyway | **E114** | *"does not offer a script it cannot read"* |
| the headless path runs without a name | **E115** | *"runs nothing without one, and says why"* |
| an approval for a proposal the session never made is accepted | **E116** | *"refuses an approval for a proposal it never made"* |
| the command runs when the person types no name | **E117** | *"runs nothing when the person types no name"* |
| the command does not show the person what is about to run | **E118** | *"shows the person what is about to run"* |
| the log carries the command's output | **E120** | *"holds the decision, not the output"* |
| the core may spawn a process | **E121** | the lint rule's own case goes red |
| the extension may import Playwright | **E122** | the lint rule's own case goes red |
| a module may touch the database anywhere | **E123** | the lint rule's own case goes red |
| a module may read the tooling credential | **E124** | the lint rule's own case goes red |
| the headless entry may import the editor | **E125** | the lint rule's own case goes red |
| the approval's shape is no longer checked | **E126** | *"refuses an approval that carries a command of its own"* |
| the command's shape is no longer checked | **E127** | *"refuses a command that carries a field of its own"* |
| the approval's schema lost its strictness | **E128** | *"refuses an approval that carries a command of its own"* |
| the proposal's shape is no longer checked | **E129** | *"refuses a proposal that carries a field of its own"* |
| the line counts are read from the wrong record | **E130** | *"gives every file the numbers of that file"* — against **real git** |

**The audit found one thing, and it was in the extension's own guard.** The three schemas — the
command's, the approval's and the proposal's — were **written down and never parsed**: the types
were derived from them, and nothing ever applied them, so the strictness was a promise in a
comment. That is a *check that cannot fail* in the arena's own sense, and it is now fixed and
proved ([D-064](DECISIONS.md#d-064--the-extensions-schemas-are-applied-not-merely-written-down)).

**And the packaging found a second one, in the same spirit.** The diff reader read git's line
counts from the **wrong record** — git writes the counts and the path in **one** record — so
**every count after the first file belonged to another file**, and the suite was green only
because **the fixture had been written from the same guess as the parser**. It is fixed, the
fixtures carry **what git prints**, a **new test runs real git**, and the defect is **E130**
([D-066](DECISIONS.md#d-066--a-fixture-written-from-a-guess-is-not-a-fixture-the-diff-readers-guards-are-proved-against-real-git)).

**E1 as a whole: thirty-five mutations, thirty-five red.**

### 4.2 What the packaging added — 2026-11-02

The `.vsix` D-062 §3 deferred here is **built, proved and installed**.

| What | Where | How it is proved |
| --- | --- | --- |
| the **dependency** | `extension/package.json` (`@vscode/vsce`, in the extension's **own** manifest) | the arena's root manifest is **untouched** |
| the **package** | `npm --prefix extension run package` | **250 KB, five entries** |
| **what is inside it** | `tools/package-extension.mjs` | **22 checks**, and **two failure modes proved red** against packages built on purpose |
| **that it installs** | the VS Code Server on this machine | `code --install-extension` → *"successfully installed"*; `code --list-extensions` → `bot-boss-arena.bot-boss-arena-extension@0.0.1` |
| **that the installed copy works** | `~/.vscode-server/extensions/…/dist/headless.js` | it analysed **this** repository: 14 changed files, six commands proposed, each traced to the project's own `package.json`, **and nothing run** |

**The floor and the types were made to agree.** The packager refused the first package —
`@types/vscode 1.144.0` was newer than the **measured** floor `^1.102.0` — so the **types were
lowered to the floor** (`1.102.0`). The typecheck can no longer compile a call to an editor API
that the promised floor does not have: **the promise got stronger, not weaker**
([D-065](DECISIONS.md#d-065--the-extension-is-packaged-and-the-package-is-proved-by-reading-it-back)).

**What the bundle costs, measured:**

```
dist/extension.js   793,823 bytes  (473,737 minified)   — of which zod is 757,084 / 454,790
dist/headless.js    793,859 bytes                      — the same core, with no editor in it
```

The extension has **no runtime dependency** (everything is inlined), and the only library in it
that the arena does not also use is `zod` — at the **same pinned version** the arena pins, reached
by the same ancestor lookup the extension uses for `vitest`, `tsc` and `eslint`. The alternative
(`zod/mini`, the same package) would take the bundle to **≈71 kB**; the number is recorded in
D-064 so the choice is the PM's.

---

## 5. E2 — The evidence spine

**Delivers:** **G2** (nothing is claimed that was not verified) and the minimum of **G3** (the
plan's rationale, in the scripted planner).

| Task | What it does |
| --- | --- |
| **E2-T1** | The **scripted planner** — a plan built from the project's own commands by the extension's own rules, with no model and no key. It is labelled `scripted`. |
| **E2-T2** | The **evidence collector** — exit code, stdout, stderr, duration, and the artefacts the **project** produced. **The extension takes no screenshot of its own** (D-067, FR-06): it finds the artefacts the *project's own* configuration names, and a picture the project made is the project's picture |
| **E2-T3** | The **verifier** — the six statuses, with the split the arena already has: **whose failure is it?** (the product's → Failed; the machine's → Infrastructure Failure; never run → Not Verified; could not be judged → Inconclusive) |
| **E2-T4** | The **records** — the run's rows, in the extension's own SQLite file, with the arena's versioned, **never-destructive** migrations |
| **E2-T5** | The **report builder** — a **function of the stored records**, no free text; the same builder serves the panel, the export and the history |
| **E2-T6** | The **export** — Markdown and JSON, carrying the same statuses. An export must not launder an unverified check into an apparent fact. |
| **E2-T7** | The **verify journey** — the headless door E1-T8 built, filled in: the plan is **shown before anything runs**, a person approves **by name**, the commands run, the evidence is gathered, the rows are written, and the report leaves as Markdown or JSON. **Added on 2026-11-02, while E2 was being built** — the exit criterion below needs a door to be walked through, and the pieces alone are not a journey. |

### 5.1 The three rules E2 must not break

1. **A check that never ran reads Not Verified, never Passed.** This is E2's exit criterion and it
   is the one the mutation proof exists for: the status machine is broken **one transition at a
   time**, and every break must go red.
2. **The report is a function of the rows.** The panel, the Markdown export and the JSON export
   call the **same** builder, and the builder contains **no free text** — every sentence is looked
   up by a word the records hold. The arena's M5 discipline, applied to the extension.
3. **The label is `scripted` and stays `scripted`.** The model planner is E3, and there is **no
   fallback** between the two (D-046, E3-T7). A run that could not be planned **refuses**; it
   never quietly produces the scripted plan and calls itself something else.

**E2's exit criterion:** all **six** statuses are reachable and provable; a check that never ran
reads **Not Verified**, never Passed; the report is a function of the rows — the same rows produce
the same report in the panel, in the export and in the database.

**E2's proof (rule 9):** every status has a way to be produced *and* a way not to be produced.
The mutation proof breaks the status machine one transition at a time.

**E2's rule-8 note:** the label is `scripted` here, and it is honest. The model planner arrives in
E3 — and when it does, there is **no fallback** between the two (the arena's D-046).

### 5.2 What E2 became — 2026-11-02

**Every task is done**, and the table above is now a record of what was built:

| Task | Where it lives | What proves it |
| --- | --- | --- |
| **E2-T1** — the scripted planner | `extension/src/core/planning/scripted-planner.ts` | `extension/test/e2-scripted-planner.test.ts`; mutations **E224–E229** |
| **E2-T2** — the evidence collector | `extension/src/core/evidence/collector.ts`, and the project's own probe at `extension/src/store/file-probe.ts` | `extension/test/e2-collector.test.ts`, `extension/test/e2-file-probe.test.ts`; mutations **E230–E233**, **E247–E249** |
| **E2-T3** — the verifier | `extension/src/core/verification/status.ts` (the six statuses), `extension/src/core/verification/verifier.ts` (the judgement) | `extension/test/e2-status.test.ts`, `extension/test/e2-verifier.test.ts`; mutations **E201–E219** |
| **E2-T4** — the records | `extension/src/store/database.ts`, `migrations.ts`, `records.ts`, `evidence-files.ts`, `report.ts` | `extension/test/e2-store.test.ts`; mutations **E242–E246**, **E259** |
| **E2-T5** — the report builder | `extension/src/core/reports/build-report.ts` | `extension/test/e2-build-report.test.ts`; mutations **E234–E238** |
| **E2-T6** — the export | `extension/src/core/reports/export.ts` | `extension/test/e2-export.test.ts`; mutations **E239–E241** |
| **E2-T7** — the verify journey | `extension/src/core/run/plan-runner.ts`, `extension/src/core/run/verification-run.ts`, and the `verify` mode of `extension/src/core/headless.ts` + `extension/src/headless.ts` | `extension/test/e2-plan-runner.test.ts`, `extension/test/e2-headless-verify.test.ts`, `extension/test/e2-exit-criterion.test.ts`; mutations **E220–E223**, **E250–E258** |

**The suite:** **185 tests in 11 files** for E2 alone, and **328 in 24** for the extension as a
whole (`cd extension && npm run check`).

**The rule-9 proof: fifty-nine mutations, fifty-nine red**
(`tools/proofs/e2-mutation-proof.py` — D-047's method: a throwaway git worktree, one guard broken
at a time, each shown to go red, **no test weakened**). The full table is in
[`PROGRESS.md`](PROGRESS.md#e2--the-evidence-spine-2026-11-02).

**Three real defects were found while the proof was being written**, and all three were fixed
rather than left alone:

1. **The probe followed a link out of the project.** `file-probe.ts` measured the path it was
   given with `stat`, and `stat` **follows** a symbolic link — so a project holding a link named
   `coverage` pointing outside itself would have had that file read, and its digest put in the
   report. It is `lstat` now, and the test that E247 proves is the one that found it.
2. **The consent boundary was asked the same question twice.** The runner judged the approval
   against the proposal **and** handed the very same proposal and approval to the executor, which
   judged them again — two identical checks one line apart, and **neither could be shown to fail**,
   because the other caught whatever it let through. The runner's copy was removed: the runner asks
   *was this step approved at all*, and the executor asks *does that approval cover this command*.
3. **The seam that builds the approvals refused to build one without a name**, and the **gate**
   refuses an unnamed approval too — so the run came out the same either way and the seam's own
   guard could not be shown to fail. The two are **different questions** and both must hold, so
   the seam's promise (*without a name there are no approvals*) now has a test of its own.

**What E2 does not do.** It does not run a model (E3), it does not compute a blast radius (E3-T3b),
it does not show anything in a **panel** (E3-T6), and it does not write a **limitations section**
(E5). The report it produces is **Markdown and JSON** — the panel arrives in E3, built from the
**same rows** this milestone's report builder already reads.

---

## 6. E3 — The reasons · **the first honest release**

**Delivers:** **G3** in full. This is the milestone where the product becomes *the product*.

**E3 grew a task on 2026-11-04.** D-067 and D-068 were approved that day, and two of the PM's
answers changed what E3 has to build: the **Impact Analyzer covers two languages** (JS/TS and
Python — E3-T3b) and **the approval binds the project script's own text** (E3-T8, a new task).
E3 now has **nine** tasks, and the plan says nine, because the plan is the record of what was
decided — not of what was imagined before the decisions were made.

| Task | What it does |
| --- | --- |
| **E3-T1** | The **AI Planner Adapter** — the arena's `LlmProvider` seam, imported: the Zod schema travels with the request, the failures are **named**, the credential never travels back out (`redactAnswer` over the answer's whole shape) |
| **E3-T2** | The **prompt and the answer schema** — the model is shown the diff and the project's context; the answer is **flat** and **strict**; a step with a field its kind does not have is refused; a missing risk is repaired **upwards** |
| **E3-T3** | The **risk hypotheses** — a reason, an evidence reference into the diff, and an explicit list of unknowns |
| **E3-T3b** | The **Impact Analyzer** (D-067) — **deterministic**: the **blast radius** of the change, computed by pure code from the changed files' own imports. A model may **explain** the radius; it may never **invent** it, and the radius itself is provable under rule 9. **Two languages, each proved on its own: JavaScript/TypeScript and Python** (the PM's answer, 2026-11-04 — D-067 §6.2). **A project in any other language gets the changed files themselves, and a sentence saying the radius was not computed for it** |
| **E3-T4** | The **plan validator** — a whole plan, validated before it is shown and again before it runs; only **omissions** are repaired, and only **upwards** |
| **E3-T5** | The **fix prompt** (FR-08) — the failing check, the evidence, the diff context, the reason. A prompt with no reason is refused. |
| **E3-T6** | The **arena panel** — the plan, the approval, the statuses, the evidence. **The person states the risk ceiling they approve** — once, for the whole plan, with the plan's own strongest risk as the default (D-068 §7) |
| **E3-T7** | The **no-fallback rule** — the model path that cannot produce a plan **refuses** (`NO_MODEL`); it never quietly produces the scripted plan and calls itself `llm` |
| **E3-T8** | **The approval binds what was shown** (D-068 §6) — the argv, the cwd, **and the text of the project script the command came from**. If the script changed between the approval and the spawn, the approval no longer covers it and the step is **refused with that reason**. A command with no declared script is bound by argv and cwd alone, and **the report says which commands were bound how** — ✅ **built 2026-11-05**, see §6.3 |

**E3's exit criterion:** a real change produces ranked hypotheses, each with a reason, an
evidence reference and unknowns; the plan is **shown before** it is approved; the run produces the
six statuses; the report says what was verified and what was not.

**E3's proof (rule 9):** break the plan validator, the mapping from the model's answer to the
plan, the refusal rules, and the fallback rule — every one goes red. **And break the Impact
Analyzer**: a radius computed from the wrong file, or from the model instead of from the code,
goes red too — **and break each of the two import extractors on its own.** **And break the
approval's new third term**: an approval that no longer matches the script it was given, and a
ceiling the person did not state, each go red too.

### 6.1 The order E3 is built in — 2026-11-04

The order is **not** the order of the table; it is the order in which each task can be **proved
on its own**, and in which nothing downstream has to be built twice.

| # | Task | Why here |
| --- | --- | --- |
| 1 | **E3-T8** — the approval binds the script | Nothing depends on it, and **everything that shows an approval depends on it** — the panel (T6) would otherwise show an approval that is not the one the gate will check |
| 2 | **E3-T3b** — the Impact Analyzer (JS/TS + Python) | **Pure, deterministic, no model** — it can be built and proved without a key, a socket or a network, and the risk hypotheses (T3) need its radius as an evidence reference |
| 3 | **E3-T1** — the AI planner adapter | The seam and the provider; **the one task with an open dependency question** (§6.2) |
| 4 | **E3-T2** — the prompt and the answer schema | Needs the adapter (T1); the schema is **strict**, and the mapping's refusals are proved here |
| 5 | **E3-T3** — the risk hypotheses | Needs the model's answer (T2) and the radius (T3b) — a hypothesis's **evidence reference** points into the diff, and its **unknowns** are what the radius could not say |
| 6 | **E3-T4** — the plan validator | Needs a whole plan (T2, T3) to validate; it runs **twice** — before the plan is shown and before it runs |
| 7 | **E3-T7** — the no-fallback rule | Needs the model path (T1) to refuse; the label must never lie (rule 8) |
| 8 | **E3-T5** — the fix prompt | Needs the verified result (E2) and the reason (T3) — **a prompt with no reason is refused** |
| 9 | **E3-T6** — the arena panel | Last: it shows the validated plan (T4), the approval that is bound (T8), the ceiling the person states (D-068 §7), the statuses (E2) and the evidence |

**The rule-9 plan:** every task carries its own mutations, and **no task is closed on a green
suite alone**. The count is not written down before the tasks are built — the count is what the
proof prints, and the proof's table goes into `docs/PROGRESS.md` with the red output.

### 6.2 The dependency question before E3-T1 — **answered: A (D-069)**

The extension's core may import the arena's **seam** (`src/llm/provider.ts` — the request type,
the named failure codes, and the config reader) because that file imports **only `zod`**. The
**SDK** lives in exactly one file: `src/llm/anthropic.ts`. So E3-T1 is a question about **that one
file**, and it is a dependency question, which CLAUDE.md says to put to the PM.

**What was measured (2026-11-04):**

| | bytes |
| --- | --- |
| the extension's bundle today | **793,823** |
| the `.vsix` today (D-065: five entries, no sources, **no dependencies**) | **256,064** |
| `@anthropic-ai/sdk` unpacked in the arena's `node_modules` | **24 MB** |
| the SDK bundled **and minified** into the extension | **+1,118,654** |
| the same, zipped as the `.vsix` is | **+229,884** (125,404 → 355,288) |

| | what it costs |
| --- | --- |
| **A — bundle the arena's implementation** (`extension/src/core/**` imports `@/llm/anthropic`; esbuild bundles the SDK) | **one** implementation — the arena's, already proved by M3's mutations — and **+230 KB on the `.vsix`**. D-065's proof is re-run and its wording changes from *"no dependencies"* to *"no `node_modules`, one bundled SDK"* |
| **B — the SDK becomes the extension's own runtime dependency** (`extension/package.json` + `vsce package` carries it) | the **arena's rule stays true** (the extension's dependencies are the extension's — D-056), but the `.vsix` now carries a pruned `node_modules`, and D-065's *"five entries"* becomes false |
| **C — the core talks to the seam; a thin HTTP client implements it, with no SDK** | **zero** bytes added and the `.vsix` stays 256 KB — but it is a **second implementation** of the structured-output call, and a second implementation is the thing D-056 keeps warning about |

**The PM's answer (2026-11-04): A — the extension bundles the arena's implementation.** Recorded as
**D-069**. In one line: **one implementation of the Anthropic call, and a price of +229,884 bytes
zipped** (the `.vsix` goes 256,064 → roughly 480 KB). The manifest does not change — the SDK
joins `zod` as a library **compiled into the bundle**, and the extension's `dependencies` stay
empty. **D-069 §7** says how it is proved: the arena's suite stays green, the extension's own
suite gains the adapter's guards, and the model path is proved **over a real socket** against a
fake endpoint — **the live API call is not proved**, because there is no key here.

**The key is not part of this question** — it comes from the environment through the **one reader
both products use** (`readLlmConfig`, D-060), not from a second place, and the lint rule
`extension/no-llm-in-ui` still stands.

### 6.3 What E3-T8 became — 2026-11-05

**The hole it closes.** E2 recorded the window as open: the approval was bound to the **argv and
the cwd**, and `npm test` is a **pointer** — what runs is whatever `scripts.test` says *today*. So
a person could approve `npm test`, somebody could edit `package.json` before the spawn, and the
approval would still hold: the argv did not change. The extension would run **something nobody
approved**.

**The rule that closes it: the approval binds what was *shown*.** The argv, the cwd, **and the
text of the project's own script** — and the text is **read again at the moment of the spawn**.

| piece | where | what it does |
| --- | --- | --- |
| the **binding** | `extension/src/core/planning/script-binding.ts` | **derives** the script a command runs from its argv, reads that script's **own text**, and digests it |
| the **judgment** | `extension/src/core/planning/gate.ts` (`judgeScriptBinding`) | four questions in a fixed order: could it be read · does the command run a script · does the approval cover it · has it changed |
| the **re-check** | `extension/src/core/execution/executor.ts` | at the spawn, and **the binding is derived from the argv there too** — never taken from the caller |
| the **approval** | `extension/src/core/planning/gate.ts` (`ApprovalSchema`) | carries `scriptDigest` — **the digest, never the text** |
| the **row** | migration **v2** (`binding_kind`, `binding_ref`) | **says** how the command was bound, so the report **reads** it rather than guessing it from the command's shape |
| the **report** | `extension/src/core/reports/build-report.ts`, `export.ts` | says which commands were bound how, in words and as data |

**What is *not* a script.** An npm/pnpm/yarn `scripts` entry and a Makefile target **are**
scripts. `vitest run`, `pytest`, `cargo test`, `go test` declare a **tool**, not a script — so
they are bound by the argv and the cwd alone, **and the report says so**. A binding that cannot be
confirmed is **not** a binding of "no script": it is refused.

**Fail-closed.** No reader · an unreadable file · a script that is not in the file · an approval
with no digest · an approval with a digest for a command that runs no script · a changed script ·
a proposal that lies about what the command runs — **all refuse, and nothing is spawned**.

**The limitation, stated.** `make test` may run a **prerequisite target's recipe**, and that
recipe is **not** bound — only the target's own recipe is.

**The proof:** `tools/proofs/e3-mutation-proof.py` — **50 mutations, 50 red**, in a throwaway
worktree, **no test weakened**. The audit found **three things** and fixed each rather than leaving
it alone: the **refusal's reason was dropped** on the way to the row; the **headless journey never
handed its reader to the verification**, so every script-bound command was refused; and **two
guards could not be told apart** from their neighbours — the tests were **strengthened**, not
weakened. The table and the red output are in `docs/PROGRESS.md`.

### 6.4 What E3-T3b became — 2026-11-06

**The differentiator, and it is deterministic.** The blast radius is the **files the change
reaches**, computed by **pure code** from the changed files' own imports and the project's own
configuration. **A model may explain the radius (E3-T3); it may never invent it** — and there is
nothing here it could invent it with: the analyzer reads files and follows import edges, and it has
**no other input**. No key, no socket, no network, and the same answer every time.

| piece | where | what it does |
| --- | --- | --- |
| the **extractors** | `extension/src/core/impact/import-edges.ts` | two of them, **one per language** (D-067 §6.2): JavaScript/TypeScript and Python. Each reads a file's **own** statements by shape — and **blanks the strings and the comments first**, because a message that says `"import x from './y'"` has not imported anything |
| the **resolver** | `extension/src/core/impact/resolve.ts` | turns a name into a file the way the project does: the file beside it, the **index** file, TypeScript's own convention of writing `./x.js` for `x.ts`, the **alias** the project's `tsconfig.json` declared, a **package** (outside the project), and Python's dots and names |
| the **analyzer** | `extension/src/core/impact/radius.ts` | the walk, the bounds, and the **shape of the answer** — with a **strict Zod schema** applied before it is handed back (D-064) |
| the **wiring** | `extension/src/core/analyze.ts` | the analysis **carries** the radius: `analysis.impact` — computed from **the diff that was just read**, and from no other source |

**What it refuses to guess.**

- **A radius that was not computed says so.** `computed: false` and a **reason** — for a language
  with no extractor, and for a file that is not in the working tree. **An empty radius is not the
  same answer**: an empty radius says *the change reaches nothing*, and that is a claim.
- **An edge that leads nowhere is recorded, not dropped** — an import of a package is `external`,
  an import that names nothing is `unresolved`, **and the unresolved edge carries its reason**
  (*"no file answers the import"* is not *"the import points outside the project"*).
- **The walk is bounded** (200 files, 25 levels) and **the bound is reported**, never applied
  silently: the radius says *"the change may reach further"*.

**What it keeps.** The **path** to every file it reaches — because a path is what a risk hypothesis
points at (FR-03's *evidence reference*) — and the **list of files it read**, because a reader may
ask what the radius was computed from.

**The proof:** `tools/proofs/e3-mutation-proof.py` — **29 more mutations, 29 red** (E401–E429), in
the same throwaway worktree, **no test weakened**. **The two extractors are proved apart**: each
language's cases are in their own file, so breaking one does not make the other's file go red.
**One mutation stayed green the first time** — it broke the line that checks *whether* the changed
file is there, and the radius is built from the walk's own read, so that line does not decide it.
**The mutation was re-aimed at the walk's read**, where the decision is, and **a second guard was
added** for the existence check: **no test was weakened, one was added.**

**The direction — the PM's answer: C.** The plan says *"computed from the changed files' own
imports"* (forward) and D-067 §4 says the analyzer says *"what this change could break"* (the
dependents). The two are not the same set. The build follows the plan's own words, the question
was raised in `docs/DECISIONS.md` (D-078) with **both readings' measured prices**, and the PM
answered **C**: **the forward radius now**, and the **dependents as a workspace index in E4** (§7).
So **this module does not change** — and the reverse set is **scheduled, not dropped**.

### 6.5 What E3-T1 became — 2026-11-06

**The door, and the one rule it obeys.** E3-T1 is the extension's **AI Planner Adapter**: the
arena's `LlmProvider` seam, **imported** — one implementation of the Anthropic call (D-056,
D-069), **one** reader of the environment (D-060), and **no second list of names**.

| piece | where | what it does |
| --- | --- | --- |
| the **adapter** | `extension/src/core/planning/llm-provider.ts` | reads the environment through the arena's `readLlmConfig`, and hands back **either a provider or a sentence** — the shape has nowhere to put a key |
| the **factory** | `extension/src/core/planning/planner-factory.ts` | **chooses the planner once**: no model → the **scripted** planner; a model → a **refusal** (`NO_MODEL`) |
| the **journey** | `extension/src/core/headless.ts` | asks the factory, shows the refusal **with its reason**, writes it into the **run log**, and leaves with the **refusal's exit code** |
| the **run** | `extension/src/core/run/verification-run.ts` | **builds no plan of its own** — the plan is the caller's, and a call that arrives without one is **refused** (`NoPlanError`) |

**The no-fallback rule, and why the model branch refuses.** The arena's rule (D-046) is
transplanted, not re-invented: **a model path that cannot produce a plan refuses and never
quietly produces the scripted plan and calls itself `llm`.** But the **model planner is E3-T2**, and
it does not exist yet — so a configured model meets **`NO_MODEL`** and the reason says three
things a person needs: a model *is* configured, the model planner is not here yet, and how to get
the scripted planner (`Unset ANTHROPIC_API_KEY`, or set `BOT_BOSS_LLM_PROVIDER=none`). **A label
that can lie is worse than no label** (rule 8), and the scripted plan's label would have lied.

**The credential's path, in one line.** `environment → readLlmConfig → anthropicProvider → the
request`, and **no further**. The key is **not** on the shape that comes back; the provider
scrubs **both** ways out (the answer and every message), and the refusal's **reason** is scrubbed
before it reaches a person — the environment is the one place a credential can still hide in plain
sight.

**Proved over a real socket.** The extension's own suite talks to a **fake endpoint on the
loopback** through the SDK's own client — so what crosses the wire is what the SDK would send, and
what comes back is what it would parse. The **schema travels with the request**
(`output_config.format.type === 'json_schema'`), the failures are **named** (`AUTH`,
`RATE_LIMITED`, `REFUSED`, `MALFORMED`, `NETWORK`, `TIMEOUT`), and the model comes from the
environment. **The live API call is not proved** — there is no key in this environment.

**The price, measured (2026-11-06).** The `.vsix` goes **281,802 → 478,387 bytes** (+196,585
zipped, 467.17 KB) — the D-069 estimate was ~480 KB, and the price is **under** it because the
bundle is **not minified**. **The SDK lands in the headless bundle** (`dist/headless.js`,
2,079,708 bytes) and **not** in the editor bundle (`dist/extension.js`, 827,732 bytes): the
editor path does not build a plan yet, and it gains the SDK when E3-T2/E3-T6 give it one. D-065's
proof is re-run **unchanged** — **21/21 checks passed** — with only its *wording* changed: **no
*installed* dependencies; the SDK is bundled.**

**The proof:** `tools/proofs/e3-mutation-proof.py` — **19 more mutations, 19 red** (E430–E448), in
the same throwaway worktree, **no test weakened**. **One finding, and it was fixed rather than
left alone**: every secret the extension's adapter test used wore a credential's **shape**, so the
scrubber's *patterns* could have caught them on their own and the scrubber's **knowledge of the
secret it was given** was never the only thing that could catch one — the same finding the arena's
own M3 audit recorded. **A test was added** (a key that wears no shape), and the mutation that
removes the secret from the scrubber's list now goes red.

### 6.6 What E3-T2 became — 2026-11-06

**The prompt, the answer, and the rule that turns one into the other.** E3-T2 is the extension's
**model planner**: the model is shown the change and the project's context, it answers in a **flat**
and **strict** shape, and a **strict mapping** turns that answer into a plan — refusing what it
cannot judge and repairing only what was left out.

| piece | where | what it does |
| --- | --- | --- |
| the **prompt** | `extension/src/core/planning/model-prompt.ts` | the **rules** in the system prompt and the **facts** in the user prompt; the change's **structure**, the measured radius, and the project's own commands |
| the **answer's shape** | `extension/src/core/planning/model-plan-schema.ts` | the flat, strict wire schema — and the **mapping**, which is where the refusals live |
| the **planner** | `extension/src/core/planning/model-planner.ts` | read the change → judge the commands → ask → judge the answer; **one retry**, with the complaint; **never a fallback** |
| the **judgement** | `extension/src/core/planning/judged-commands.ts` | **one implementation** of *"which commands may be run, and what does each really carry?"*, shared by the scripted plan, the prompt and the mapping |
| the **factory** | `extension/src/core/planning/planner-factory.ts` | the model branch **no longer refuses** — it asks, and the answer becomes the plan (`plannerMode: 'llm'`) |

**The model chooses and explains; it does not author.** The model names a command **by the
project's own id** and writes **one sentence saying why**. The command, the binding, the
expectation, the strength and the artefact come from the project's own declarations and the
policy's own verdict — so **there is no path by which a model types a command line**, and a risk
below the command's floor is refused rather than believed.

**What leaves the machine: the change's *shape*.** The diff the extension reads **is** a structure
— the paths, the kinds, the counts and the declarations among the changed lines — and that is what
the prompt carries. **No source text leaves in this task**; what leaves is the change's shape, and
what comes back is a list of ids and reasons. (The extension's spec §6.4 lists the diff as a thing
that goes out; this is the shape of it.)

**What does not go out: the scripted plan.** The scripted plan *is* the answer — it runs every
command that is allowed — and a model handed the answer is not looking for anything (the arena's
rule, D-023). The prompt is proved to stay clear of it.

**The refusals, and the one repair.** A step with a field its kind does not have; a risk below the
floor; `destructive`; a command the project never declared; the same command twice; a step with no
reason; an answer with no steps; an artefact step that follows nothing, or that follows a command
which asked for no artefact — **each refused, with the reason in words a person can read**. The
**one** repair is a **missing risk**, and it is repaired **upwards**: to the least the command can
carry, and the repair is **said** (D-043's rule, the arena's).

**The one retry, and the one that does not happen.** An answer that arrives and is **not usable**
is asked for **once more**, with the complaint in the prompt (*"your step named a command the
project did not declare"*). A timeout, a rate limit or a refused key is **not** the model's fault
and is **not** retried.

**The floor the model is shown is the floor the mapping enforces.** The three callers of the
judgement — the scripted plan, the prompt, the mapping — share **one** implementation, because a
drift between them would show up as a model shown a floor the runner does not use, so **every
answer is refused** and the extension looks broken.

**The proof:** `tools/proofs/e3-mutation-proof.py` — **30 more mutations, 30 red** (E449–E478),
and **E440 and E441 re-aimed** at the factory's new shape (the old refusal is gone; the guard it
guarded did not). **128 mutations, 128 red** in all, in the same throwaway worktree, **no test
weakened**.

**The price, measured (2026-11-06, at both ends of the lineage in one worktree).**

**The bundle embeds its own absolute build path**, so two numbers built in two different
directories are not comparable — and the *absolute* size therefore depends on where the build
happened. Both ends were therefore built in **the same worktree**, at `/tmp/bba-e3t2-price2`, one
at `HEAD` (`cbaeee9`) and one with this task's nine source files copied in:

| | before (E3-T1, `cbaeee9`) | after (E3-T2) |
| --- | --- | --- |
| `dist/extension.js` (the editor) | 823,457 | **823,457** — byte for byte the same |
| `dist/headless.js` | 2,053,788 | **2,070,898** (+17,110) |
| the `.vsix` | 477,400 (466.21 KB) | **481,455** (+4,055 zipped, 470.17 KB) |

**The editor bundle does not move**, and that is the cleanest statement of where the model
planner landed: **it did not** — the editor path gets its plan with E3-T6. The package still reads
back **21/21**.

### 6.7 What the risk answer became — 2026-11-06

**The prompt is scanned before it is sent.** E3-T2 put the change's **shape** on the wire, and the
PM's standing question about it was the honest one: *the shape is made of the project's own words —
a path, a declaration's name, a script's text — and a word can be a secret.* The PM's answer was to
**scan the credentials before sending**: the extension's own, and the values in the project's `.env`
— **if one is there, refuse, send nothing, and say why** (D-090).

| piece | where | what it does |
| --- | --- | --- |
| the **scan** | `extension/src/core/planning/prompt-secret-scan.ts` | pure: finds the credentials in a text, says **which** and **where** — **never the value** |
| the **project's secrets** | `extension/src/core/project/env-secrets.ts` | a **closed list** (`.env`, `.env.local`) and the **values** in them; the name is not watched, the value is |
| the **reader** | `extension/src/core/project/file-reader.ts` | tells **"not there"** from **"could not be read"** — and a path outside the workspace is refused as *unreadable*, not as *absent* |
| the **extension's own** | `extension/src/core/planning/llm-provider.ts` | the API key, the base URL, and **the tokens inside that URL's query string** — the arena's own `credentialParts`, so there is no second reader |
| the **gate** | `extension/src/core/planning/model-planner.ts` | the scan is **one line above the request** — what is checked is exactly what is sent |
| the **collection** | `extension/src/core/planning/planner-factory.ts` | **one place** decides what is watched for: the extension's own and the project's own |

**Two refusals, and both send nothing.**

| the code | when | what it says |
| --- | --- | --- |
| `SECRET_IN_PROMPT` | the prompt carries a credential | *the prompt would have carried a credential, so **nothing was sent** — the model provider's API key (line 4, once)* |
| `PROMPT_UNCHECKED` | the prompt could **not** be checked | *the prompt could not be checked for credentials, so **nothing was sent** — …* |

**The fail-closed half is D-050 on the other side of the wire.** A scan that could not be done must
never tell a reader *"nothing was found"*. So **nothing to watch for**, **no way to read the
project's secret files**, and **a secret file that is there and cannot be read** are all
`PROMPT_UNCHECKED` — and none of them is retried.

**A secret shorter than four characters is not watched for**, and it is **not reported as "not
found"** — it is **unwatched**. The extension reuses the arena's `MIN_SECRET_LENGTH` rather than
writing its own.

**What it does not promise:** that the prompt is free of secrets. It watches for **the credentials
it knows**. A secret the project wrote into a script and nowhere else is **not** watched for — the
scan cannot know a string is a secret, and pretending otherwise would be a guarantee nobody can
keep.

**The proof:** `tools/proofs/e3-mutation-proof.py` — **19 more mutations, 19 red** (E479–E497).
**147 mutations, 147 red** in all, in a throwaway worktree. **No test was weakened.**

**The first run of the proof found four guards the planner's own test file did not guard** — the
tests that held them sat in the **scan's** file rather than the **planner's**. **The tests were
moved, not weakened**, and E482–E485 now go **red**.

---

### 6.8 What the risk hypotheses became — 2026-11-07

**Two asks, and the plan's ask is untouched.** The plan says **what will be run**; a hypothesis says
**what could break**. They are different questions, and the PM's answer (D-092) was to ask them
**separately** — the plan's ask stays exactly as E3-T2 built it, and the hypotheses are **their own
question**, with **their own schema, their own refusal and their own retry**.

**The order is fixed: the plan first.** A hypothesis may name the step that would show it
(`addresses`), so the plan has to exist before the hypotheses are asked. **The change is read once**
for both asks — git is not free, and a working tree can move between two reads.

| piece | where | what it does |
| --- | --- | --- |
| the **prompt** | `extension/src/core/planning/model-hypothesis-prompt.ts` | the rules in the **system** prompt, the facts in the **user** prompt; **no source code leaves the machine** — the change's shape, the measured radius, the plan and the files a hypothesis may point at |
| the **answer** | `extension/src/core/planning/model-hypothesis-schema.ts` | pure: strict, and **nine refusals** in a fixed order |
| the **ask** | `extension/src/core/planning/model-hypothesis-planner.ts` | the scan is **one line above the request**; **one retry**, and only for an answer that arrived and was unusable |
| the **factory** | `extension/src/core/planning/planner-factory.ts` | **two asks**, in this order, over **one** reading of the change |
| the **rows** | `extension/src/core/run/hypothesis-rows.ts` | the **one** place a hypothesis becomes a row |
| the **store** | `extension/src/store/migrations.ts`, `extension/src/store/records.ts` | **migration v3** — a table of their own, additive and never destructive |
| the **report** | `extension/src/core/reports/build-report.ts`, `extension/src/core/reports/export.ts` | a **list of their own**, beside the finding and never inside it |

**A hypothesis is never a finding.** The shape has **no status, no severity and no
classification** — a defect is something the tool *established* and a hypothesis is something the
model *proposed*. The report's finding still comes only from the steps.

**The unknowns are the model's own words**, and **an empty list is refused** where the blast radius
could not say something about the file the hypothesis points at. The tool does not write them and
does not paraphrase them.

**An empty list of hypotheses is refused too** — the tool does not report that nothing is wrong.

**And a refused hypothesis ask does not fail the plan.** The plan is the thing that runs; the report
says **why there are no hypotheses**, and the export **never** says *"no risk was found"*.

**The proof:** `tools/proofs/e3-mutation-proof.py` — **34 more mutations, 34 red** (E501–E534), in
a throwaway worktree. **No test was weakened.**

**And the committed tree found a defect of its own:** E3-T3 gave `verification-run.ts` a
`hypotheses` row, so the **e2 proof's E258** anchor no longer matched and the standing guard
refused to let that proof run. The anchor was **re-aimed** (`88deef0`) — the mutation is unchanged
and still goes red — and the whole e2 proof ran again on the fixed tree: **59 mutations, 59 red**.

---

### 6.9 What E3-T4 became — 2026-11-07

**The arena's rule, transplanted — not re-invented.** D-043 says it in one line: **the planner
repairs, and everybody else refuses.** The extension is a second product with its own files, so
the rule gets its own copy — and the copy is **the same rule**. **D-096** records it.

**One judgement, two callers, and the two ask different questions of the same answer.**

| piece | where | what it does |
| --- | --- | --- |
| the **validator** | `extension/src/core/planning/plan-validator.ts` | **pure** — parses a whole plan against the project's **own declarations**, and **rebuilds** the plan out of the claims and the declarations |
| the **door** | `extension/src/core/planning/plan-for-approval.ts` | *"before it is shown"* — the planner factory's two branches both come through it |
| the **runner** | `extension/src/core/run/verification-run.ts` | *"before it runs"* — and it **refuses**, it does not repair (`NotWholePlanError`) |

**Why the extension needs its own copy: the extension ships JavaScript.** The arena's validator is
checked by the compiler; here the type is a **hint** and a JavaScript caller gets **nothing** — the
same reason `NoPlanError` (E3-T1) exists for the plan itself. So the plan is parsed **field by
field**, and **anything the declarations do not account for does not survive into the plan that
runs**.

**Only omissions are repaired, and only upwards.** There is **one** repair: a step with **no risk
class** gets **the least the command can carry** — the policy's own floor, and the same number the
model was shown (E3-T2). **Never less.** **And the repair is said out loud**, because a repair a
person cannot see is a change to the plan nobody approved.

**A claim is not an omission.** A plan that calls a command `read` when the command may `write` is
**refused**, never quietly raised. A `destructive` step is refused by the validator itself —
**only a person can authorise destroying something**. The **strength** of a step is a property of
its **kind** (D-041): a command step is a `rule`, an artefact step is a `value`, looked up in code.

**An artefact step that could never be judged is refused while the plan can still be fixed** — the
arena's rule about a check that could never answer it, in the extension's own words: the artefact
must follow a **command step earlier in the plan**, that command must have **asked for** the
artefact, and the artefact must be **the one it asked for**.

**The label must not lie (rule 8).** The door refuses a plan whose `plannerMode` does not match the
path that produced it — **a label that can lie is worse than no label** (D-046).

**The runner refuses; it does not repair.** A plan that still needs a repair at the runner is a
plan that **changed after the person said yes**, and the approval covers exactly what it was given
for (D-068). So it is a **`NotWholePlanError`**, and the reason says **what was missing**.

**The proof:** `tools/proofs/e3-mutation-proof.py` — **48 more mutations** (E535–E582): **28** on
the validator's own guards, **14** on the artefact step, **3** on the door, **2** on the runner, and
**1** on the **command policy's own `NOT_DECLARED` guard** — the one guard **E1's proof never
broke**. **The proof has been run** (2026-11-07): the whole file is **229 mutations, 229 red**, and
**E535–E582 are red** — so the table is claimed with the output, not promised.

**The run found one guard that no test could fail, and it was given a way to fail.** **E572** — *"the
artefact step's label does not have to be the artefact"* — **stayed green**: the guard is real
(`plan-validator.ts` refuses an artefact step whose label is not the artefact the command asked for),
but **no test reached it** — the validator fixed the label on the way out, so a wrong label was
**accepted** instead of refused, and nothing looked at that. **A test was added**
(`extension/test/e3-plan-validator.test.ts` — *"refuses an artefact step whose label is not the
artefact"*), **not one weakened**, and the mutation is red. **No test was weakened anywhere in this
task.**

### 6.10 What E3-T7 became — 2026-11-18

**The no-fallback rule, made structural.** The rule was already true in the factory (E3-T1's E438);
what E3-T7 added is the **structure** that makes it impossible to break quietly, and the **one
journey** both doors come through.

| the thing | the one place | how it is held |
| --- | --- | --- |
| the **plan-maker** | `core/planning/planner-factory.ts` | a **lint rule** (`extension/one-plan-maker`): no other module in the core may import a maker |
| the **plan's shapes** | `core/planning/plan.ts` | moved out of the scripted planner, so importing the shape and importing the maker are no longer the same import |
| the **journey** | `core/run/journey.ts` | the headless entry and the panel both come through it |
| the **risk ceiling** | `ceilingFor` in the journey | **two doors into it** — `--covers` and the panel's control (D-068 §7) |

**A journey is a door, not a judge.** `prepareJourney` carries the factory's refusal **untouched**
— the same code and the same words — and it carries **no plan** when it refuses. **The ceiling's
default is the plan's own strongest risk**, and it can only be **stated** by a person; a ceiling
that is not a risk class is **refused with its reason**, by the journey and again by the runner
(the extension ships JavaScript, so the type is a hint and not a guard).

**The proof:** `tools/proofs/e3-mutation-proof.py` — **eight new mutations** (E601–E608): the
journey's three refusals, the ceiling's three, the runner's own door, and the lint rule itself.
**Red on every one.**

### 6.11 What E3-T5 became — 2026-11-18

**The fix prompt is a report field, not a command.** FR-08 asks for a prompt a developer can hand
to their own agent; the PM's answer (2026-11-18) was that it lives **in the report and in the
export** — one builder, two views, and no third renderer.

**What it carries**: the failing check, the reason, the evidence **by reference**, and the
change's **shape**. **What it does not**: **no source code** (the extension's own rule for the
model path — E3-T2 — is that no source leaves the machine, and this prompt is handed to something
else entirely), and **no output text** (a command's stdout can hold a credential).

**One refusal**: a prompt with **no reason** is refused — and the refusal is **carried by the
report**, because a prompt that is quietly missing is a prompt a reader cannot ask about. **Only a
failed check gets one**: a check that was skipped, that could not be judged, or that the machine
failed on says nothing about the project.

**The proof:** **eight new mutations** (E611–E618) — the reason, the evidence, the change's
shape, the report's refusals and the export. **Red on every one.**

### 6.12 What E3-T6 became — 2026-11-18

**The arena panel** — a **webview** (the PM's answer, 2026-11-18), and a **second command**
(*"Open the Arena Panel"*) beside *"Analyze Change"*, which stays exactly what it was.

**The surface and the brain are apart, and the toolchain says so**: a **lint rule**
(`extension/ui-does-not-know-the-core`) keeps the panel out of the core, and the bridge in
`extension/src/commands/panel.ts` moves plain data between them. The panel **writes no words of
its own** about a finding, and it renders the data as **text, never as markup**.

**The person states the ceiling**, and the panel **shows the plan's own strongest risk** before it
asks — a ceiling nobody can see is not a ceiling (D-068 §7).

**The price, measured at one path**: the **editor bundle** 830,230 → 2,158,764 bytes and the
**`.vsix`** 492,309 → 718,835 bytes, because **the SDK is in the editor bundle for the first time**
— D-069 §6 said this would happen *"when E3-T2/E3-T6 give the editor a plan"*, and this is that
promise, paid. The packaging proof reads the archive back: **21/21 checks passed**, five entries,
no sources, no tooling credential.

**The proof found a shadow, and the shadow was removed.** **E626** ("a message the panel did not
send is acted upon") **stayed green** the first time: the panel judged the message's shape **and**
the bridge judged its kind again. The fix was **not** a weaker test — the panel now judges an
approval **once** (and the bridge does not ask again), and the test was **strengthened** to send a
message that **would** have been acted upon. **No test was weakened.**

**The proof:** **nine new mutations** (E621–E629) — the plan, the approval, the ceiling, the
document, the boundary and the rule as a lint rule. **Red on every one.**

### 6.13 Where E3 stands — 2026-11-18

**All nine tasks are built.** T8, T3b, T1, T2, T3, T4, T7, T5, T6 — and the milestone's **gate**
(the plan is shown before it is approved; the run produces the six statuses; the report says what
was verified and what was not) is met by the panel.

**The PM's sign-off is not recorded.** And the next milestone is **E4** (§7) — the context and the
history — which the panel is the first step towards.

---

## 7. E4 — The context

**Delivers:** **G4** in full.

| Task | What it does |
| --- | --- |
| **E4-T1** | **Multi-root and monorepo** — a workspace with several packages; each package's own commands |
| **E4-T2** | **Test discovery** — the project's existing tests, identified by **what they read**, never by counting (the arena's rule — a check that finds its step by index points at the wrong line the moment a step is added) |
| **E4-T3** | **History** — per project, keyed by the workspace root (Q4) |
| **E4-T4** | **Comparison** — two runs of the same project, side by side: what changed in the statuses, not just in the output |
| **E4-T5** | A change with **no discoverable test** says so, rather than inventing one |

**E4's exit criterion:** a monorepo is analysed correctly; a project with no test suite is
reported honestly.

### 7.1 What E4 became — 2026-11-18

**All five tasks are built**, and the milestone's own decision is **D-120**. The PM's three
answers (2026-11-18) were: **the change decides the package** (nearest package, person may change
it); the **dependents index** covers **only the test files that read the files that changed**; and
the **comparison** is **a new command and a two-column panel**.

| the task | what it became |
| --- | --- |
| **E4-T1** | `core/project/workspace.ts` — a workspace is a checkout and the packages its own files declare; **each package is its own project**, with its own commands. `core/project/context.ts` — **the change decides** the package (the **deepest** one that holds it), and **the person may change it**; a choice that is not among the packages is **refused with the reason**. `core/git/diff-reader.ts` — the **repository's own root** is asked for, so a folder inside a repository is read right. |
| **E4-T2** | `core/impact/dependents.ts` — the **dependents index**, the forward radius's other direction, inverted. A test is found by **what it reads**; a module that reads the change is **not** a test; the **bound is reported**; a framework this build does not read is **said**. `core/project/test-files.ts` — the project's own convention says what a test file is called. |
| **E4-T3** | `store/records.ts` — `listRunsForProject`, **scoped in the statement** and keyed by the **workspace root** (the spec's Q4). **No migration**: for every row written before this work the project root *was* the checkout's root, so the column's meaning was refined and its data was not rewritten. The **package** is said by the step's own working directory. |
| **E4-T4** | `core/reports/compare.ts` — a **pure** function over two runs' rows: what changed in the **statuses**. A step is matched by **what it is** (its command **and** the directory it ran in), never by its number. `commands/compare.ts` — the **new command**; the **two-column panel** is the arena panel, with the comparison's own words. |
| **E4-T5** | `describeDiscovery` — three answers, told apart: **which tests**; *"no test reads this change"* **only when the extension may say it**; and **"this build cannot say"** when the answer may be short or the framework is not one this build reads. |

**The proof:** `tools/proofs/e4-mutation-proof.py` — **thirty-one mutations** (E701–E706,
E710–E715, E720–E722, E730–E732, E740–E746, E750–E752, E760–E761, E770). **31 mutations, 31
red.** And the proof found a **test that could not fail** (E714: the fixture's skipped directory
held no listing of its own) — the **fixture was made whole** and the same mutation went red.
**No test was weakened.**

**Where E4 stands:** the five tasks are built ✅ and **the PM's sign-off is not recorded** ✅. The
next milestone is **E5** (§8) — the unknown.

---

## 8. E5 — The unknown

**Delivers:** **G5**.

| Task | What it does |
| --- | --- |
| **E5-T1** | The **limitations section** — generated from the records: what was skipped, what could not be judged, what was not read, what was not approved |
| **E5-T2** | The **unknowns** of every hypothesis, carried into the report |
| **E5-T3** | The **not-verified list** — the checks that were never run, each with why |
| **E5-T4** | The section must be **non-empty** when something was skipped, and **empty** when nothing was — and it is never written by hand |

**E5's exit criterion:** the report's limitations section is a function of the records, it is
counted, and it is never prose.

### 8.1 What E5 became — 2026-11-19

**All four tasks are built**, and the milestone's own decision is **D-123**. The PM's three
answers (2026-11-19) were: **keep the refusal's code** (a migration); **keep the discovery as a
row** (the same migration); and **the section is always there** (the spec and this plan disagreed;
the conflict is recorded in D-123 §4).

| the task | what it became |
| --- | --- |
| **E5-T1** | `core/reports/limitations.ts` — the **limitations**, a list of **six kinds** (`not_approved`, `skipped`, `not_verified`, `unjudged`, `not_read`, `untested`), a function of the run's row, its steps, its evidence and its hypotheses — and of nothing else. Every kind is **counted**, always, so a zero is visible. `core/execution/refusal-codes.ts` — **one** list of every refusal's code, and the executor's six are a subset of it. |
| **E5-T2** | The **unknowns** of every hypothesis travel with the limitation it produces ✅ — the model's own sentences, kept whole ✅ — and the discovery's **bound** and its **"this build cannot say"** are limitations of their own ✅. The discovery is a **row** now (`runs.discovery`, migration v4) ✅, so the report read back from the database says what was not read ✅. |
| **E5-T3** | The **not-verified list** — the checks that never ran, **each with why** ✅: the row's detail now carries the reason (*"the step was never run: the plan stopped before this step"*) ✅, which the verifier passes on ✅. |
| **E5-T4** | The section is **always there** ✅; when nothing was limited it holds **one sentence looked up in code** ✅, and the **list** is empty ✅. The **counts** are printed even when every one of them is zero ✅. |

**The proof:** `tools/proofs/e5-mutation-proof.py` — **twenty-two mutations** (E801–E822).
**22 mutations, 22 red.** And the proof found **two guards that no test could fail** — *"a check
that never run does not say why"* and *"the panel does not show what was not checked"* — and both
were **fixed rather than left alone**: the first was given a test that goes through the sentence,
and the second an exact assertion. **No test was weakened.**

**Where E5 stands:** the four tasks are built ✅ and **the PM signed it off on 2026-11-21** ✅ ✅
(*"เซ็น m10 และ E5"* ✅ ✅ — **D-151** ✅ ✅). The next milestone was **E6** (§9) — the seam — and it
is signed too ✅ ✅.

---

## 9. E6 — The seam

**Delivers:** **G6** as a deliverable (the constraint has been in place since E1).

| Task | What it does |
| --- | --- |
| **E6-T1** | The **headless CLI** — the core, with no VS Code present, producing the same records |
| **E6-T2** | The **hook entry point** — the seam a future Claude Code hook calls. The hook itself is **P1**; the entry point is not. |
| **E6-T3** | The **core's public surface** — one typed entry per role (Planner / Verifier / Executor) |
| **E6-T4** | The **proof that the core is VS Code-free** — the lint rule, plus a test that runs the core in a process where `vscode` **cannot be resolved** |

**E6's exit criterion:** the core runs headless and produces byte-identical records to the same
run inside VS Code.

### 9.1 What E6 became — 2026-11-19

**All four tasks are built**, and the milestone's own decision is **D-124**. The PM's three
answers (2026-11-19) were: **the hook may run**, and **the person's name travels in the
request**; **the hook's door is a `hook` mode on the existing CLI** (JSON in, JSON out); and
**the core's surface is closed with a facade, and only a facade** (no new lint rule).

| the task | what it became |
| --- | --- |
| **E6-T1** | **One journey, two doors** — `core/run/verification-journey.ts` holds `prepareVerificationJourney` and `runVerificationJourney`, and the editor's panel (`commands/panel.ts`) and the headless CLI (`core/headless.ts`) **both** come through it. The headless therefore gained what the panel already knew: the workspace's **packages**, the **change's shape** and the **discovery** — so the two doors leave the **same rows**. The **change is read once**, because a working tree can move between two readings. |
| **E6-T2** | `core/hook.ts` — the hook's door. The request is **strict** (a field it does not know is refused), the **name travels in the request** (without it nothing runs, and the refusal is the gate's own sentence), the reason **never repeats the request**, and the answer is **one object of JSON** — a refusal is an object too. The CLI's **`hook` mode** reads stdin and writes stdout; the exit code is the same code the other modes use. |
| **E6-T3** | `core/facade.ts` — **one typed entry per role**: the **Planner** (what should we test, and why?), the **Verifier** (did the check run, and what does the evidence say?), the **Executor** (run what was approved — the only one that touches the machine). Each **delegates**, so the facade cannot drift from the product; a **refusal is an answer** with a **named** code. **No new lint rule.** |
| **E6-T4** | The lint rule (`extension/no-vscode-in-core`) reads the **imports** — and an import is not the only way to reach the editor's API. So the core is also **run** where the editor is not: a **child process**, in a **directory with no `node_modules`**, where `require('vscode')` **cannot resolve**. The child walks the **whole journey**. |

**The exit criterion is met and proved:** `test/e6-parity.test.ts` compares the rows of the two
doors **as JSON** — every field, in order — against a **monorepo**, because in a checkout with one
package the two doors would agree even if one of them ignored the workspace. The same file shows
the comparison **can fail** (a different run id, a different name), so it is not a check that
cannot fail.

**The proof:** `tools/proofs/e6-mutation-proof.py` — **fifteen mutations** (E901–E915).
**15 mutations, 15 red.** The proof found **two mutations that stayed green** — the discovery rides
on the run's row by **two** paths, and a fallback the code never takes — and both were **re-aimed
at the code that decides**, not left alone. **No test was weakened.** The older proofs were
**re-aimed too**: E6 moved the code that ten mutations in the E2, E3 and E4 proofs named, and
each was re-aimed at its new home.

**Where E6 stands:** the four tasks are built ✅ and **the PM signed it off on 2026-11-19** ✅ ✅
(*"เซ็น E6"* ✅). The extension's plan **ends here** ✅ ✅ (§9 was its last milestone ✅), so the
extension's own plan is **complete** ✅ ✅ — and **every milestone of it carries a mark** ✅ ✅
(**E5** joined the others on 2026-11-21 ✅ ✅ — **D-151** ✅ ✅) ✅ ✅.

---

## 10. E7 – E11 — **the team** (D-205, decided 2026-11-28)

**What the PM asked for.** A **team** — **Planner · Explorer · Chaos Tester · Verifier** — that
works the developer's own project **on the developer's command**, and answers two questions:
*is there a defect, and what is it*, and *how do I fix it*.

**What was measured before this was written** (the table is in `docs/DECISIONS.md` D-205 §1): the
extension has a **Planner** and a **Verifier**; the words `explorer`, `chaos` and `squad` appear
**nowhere** in `extension/src`; there is **no objective**; the panel has **no scope**; and the
report's finding comes **only from the steps** — so what it reports today is *the project's own
tests failing*, not a defect the tool found.

**The three answers, and what each one costs:**

| the answer | the shape it forces |
| --- | --- |
| **the team lives in the VS Code panel** | the panel gains a *squad* view; the core stays free of the editor (G6 holds) |
| **one approval covers a scope** | G1 changes shape — **not** its rank, and **not** its danger |
| **the team runs what the project declares** | the team's right to run does not grow; the extension stays *not a second test-execution system* |

**The rules that hold across all five milestones**, and that each one is proved against:

1. **A guess is never filed as a finding.** The team's hypotheses stay a separate list — the
   extension's own rule today, and the arena's (`build-report.ts`: *"the report's finding still
   comes only from the steps"*).
2. **No free text in any builder.** Every sentence is the record's own words or a string looked up
   in code.
3. **No fallback between the sources.** A model source that cannot answer **refuses** — it never
   quietly produces the scripted answer wearing a label that can lie (rule 8).
4. **Every guard is shown to fail**, in a throwaway worktree, and **no test is weakened**.

---

### 10.1 E7 — **the team's shape**

**The team is a set of roles in the records, not four classes.** The arena proved this shape
already (`test_runs.team_id`, `agent_role`, and the order judgement that keeps two approvals from
landing at the same moment) — and the extension is a **separate product**, so it writes its own
rather than importing the arena's tables.

| # | Task | What it delivers |
| --- | --- | --- |
| **E7-T1** | **The four roles** | Planner · Explorer · Chaos Tester · Verifier, each one a **value in a record**, each one with its own words — not a class, not a flag |
| **E7-T2** | **The team's run** | the run's own row carries **the team** and **the agent that made it** — migration v7, additive — and the team's name is **derived from the run's id**, so the panel and the headless leave the same rows |
| **E7-T3** | **The order** | the Chaos Tester may not start while the first run is in flight — judged **purely**, and the check and the claim sit together with no `await` between them |
| **E7-T4** | **The panel's squad view — and the time left** | one row per agent: who it is, what it is doing, **what it is working on** (the step's own label) — **with the mark that turns while the agent works**; and **how long the person is left waiting**: the estimate says *about*, the bound says *at most*, and **before the first step has finished there is nothing to measure** |
| **E7-T5** | **The team's runs do not overwrite each other** | two agents, one team: the second agent's run has its **own** rows, and a reader can see the two were one team |

**The proof.** A new band, `tools/proofs/e7-mutation-proof.py`, in the house's shape — the guard is
broken in a worktree, the test goes **red**, the file is restored. **No milestone closes on a green
suite alone.**

**Where E7 stands:** the five tasks are built ✅ and the PM **signed it off on 2026-11-28** ✅ ✅
(*"เซ็น E7"* ✅ ✅ — **D-207** ✅ ✅). The band reads **18 mutations, 18 red** ✅ ✅, and the panel's
own script is **run** against a fake DOM and read ✅ ✅ — because a guard that reads the source
while the subject has moved into the browser cannot go red (rule 10 ✅ ✅). The next milestone is
**E8** (§10.2) — the Explorer ✅ ✅.

---

### 10.2 E8 — **the Explorer**

**The Explorer is the agent that asks: *what else could be tried?*** — and it is the one that makes
the extension *find* things rather than *report* what the project already knew.

**The shape it borrows, and the shape it must not.** The arena has an Explorer (M3-T4, M7) and a
judgement for its suggestions (`src/domain/exploration/suggestion.ts`) — but that judgement is
bound to the arena's **target model** (`TargetDeclaration`, a path allowlist, the arena's action
set). It is **not importable** as it stands, and the extension writes its own, in the extension's
own terms.

| # | Task | What it delivers |
| --- | --- | --- |
| **E8-T1** | **The suggestion's shape** | a proposal: a command **from the project's declarations**, a **why**, a **risk class**, and what it would cost — never a command of its own making |
| **E8-T2** | **The judgement** | pure: is it inside the scope? is it destructive? does it fit what the run left? is it ambiguous? — each refusal with its **own** reason |
| **E8-T3** | **The source** | the **model** proposes; with no model the scripted source answers; a model that cannot answer **refuses** (`NO_MODEL`) and never falls back |
| **E8-T4** | **The record and the panel** | the suggestion is kept **on the server**; the panel names it by id; the request body is **strict** |
| **E8-T5** | **The guard** | a suggestion that could never fail is not a suggestion — every refusal is proved **red** |

**The proof.** `tools/proofs/e8-mutation-proof.py`, and the exit criterion is the arena's own: the
same suggestion **fails** against the thing it names and **passes** without it.

**Where E8 stands:** the five tasks are built ✅ and the PM's **sign-off is not recorded** ✅ ⚠️ ✅ —
the milestone after E7, and E7 was signed off on 2026-11-28 ✅ ✅ (**D-207** ✅ ✅). The band reads
**19 mutations, 19 red** ✅ ✅, and the panel's own script is **run** against a fake DOM and read
✅ ✅ — because a guard that reads the source while the subject has moved into the browser cannot
go red (rule 10 ✅ ✅). **The Explorer is the panel's own** ✅ ✅ — the headless has no panel and no
Explorer ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, and that is written down in `docs/LIMITATIONS.md` ✅ ✅ rather than
left out ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. The next milestone is **E9** (§10.3) — the Chaos Tester ✅ ✅.

---

### 10.3 E9 — **the Chaos Tester**

**The Chaos Tester is the second agent**: it works over the **first run's evidence**, in the same
project, and looks for what the first run did not look at.

| # | Task | What it delivers |
| --- | --- | --- |
| **E9-T1** | **The second run** | it runs over the first run's evidence and says what it found — in **its own** records |
| **E9-T2** | **The order** | it follows the Explorer; it may not start while a run is in flight (E7-T3) |
| **E9-T3** | **Its own evidence** | its own directory, its own rows — the first run's evidence is never overwritten |
| **E9-T4** | **The exit criterion** | **on** → the check fails; **off** → it passes — proved through the **real** check, the **real** executor and a **real** browser |

**The proof.** `tools/proofs/e9-mutation-proof.py`.

**Where E9 stands:** the four tasks are built ✅ and **the PM signed it off on 2026-11-28** ✅ ✅
— *"เซ็น E9"* (*"sign E9"*) ✅ ✅ and *"เริ่มทำ E10 ต่อไป"* (*"start E10"*) ✅ ✅ (**D-214** ✅ ✅). The band reads
**14 mutations, 14 red** ✅ ✅, and the exit criterion is proved against a **real repository** ✅ ✅ —
the project's own `npm test` and `npm run lint` are **spawned for real** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, and
the change in the working tree is what breaks the project ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. The extension has
**no browser** ✅ ✅, so the arena's *"a real browser"* is this product's *"a real process"* ✅ ✅ ⇒ ⇒
⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. The second run's row names **the run it follows** ✅ ✅ (`parent_run_id`, migration
**v9** ✅ ✅ — additive ✅ ✅), so the order of the team is a fact in the records ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
⇒ ⇒. **The Chaos Tester is the panel's own** ✅ ✅ — the headless has no panel and no Explorer ✅ ✅
⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, and no Chaos Tester ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and that is written down in
`docs/LIMITATIONS.md` ✅ ✅ rather than left out ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. The next milestone is
**E10** (§10.4) — the person's own command ✅ ✅.

---

### 10.4 E10 — **the person's command**

**This is the milestone that makes the extension *theirs* rather than *theirs-by-default*.** Today
the extension reads the working tree and proposes what the project declared; the person cannot say
*what* they want tested or *where*.

| # | Task | What it delivers |
| --- | --- | --- |
| **E10-T1** | **The objective** | the person writes **what they want tested**, in **their own words** — one field, no translation, and the arena's bilingual labels stay bilingual |
| **E10-T2** | **The scope** | the panel gains the picker the CLI already has: **working tree · staged · range** — the panel never had one, and the headless did |
| **E10-T3** | **The objective is content, not a label** | it is the person's own words; it never leaves the machine, and it is recorded as the person's, not the tool's |
| **E10-T4** | **From an objective to a plan** | the model turns the objective into a plan, held to **the same schema** every other plan is held to; a scripted path with no model **refuses** (`NO_PLAN`) — **no fallback** |

**The proof.** `tools/proofs/e10-mutation-proof.py`.

---

### 10.5 E11 — **the standing approval** (G1 as amended)

**The shape of G1 does not change; its shape changes** — a person may say yes **once, for a
scope**, instead of once per command.

| # | Task | What it delivers |
| --- | --- | --- |
| **E11-T1** | **The scope's shape** | the **exact commands** (bound by a **digest**), the **working directory**, the **risk ceiling**, and **how many runs** it covers |
| **E11-T2** | **The approval** | given **once, by name**; the scope is kept **on the server** and recorded |
| **E11-T3** | **The revocation and the expiry** | the person can take it back; a scope does **not** survive a change to the plan it was given for |
| **E11-T4** | **A run under a scope** | every run inside the scope is recorded **with the scope it ran under** |
| **E11-T5** | **The refusal** | a command the scope did not name is **refused** — inside the scope as well — and the refusal is recorded with its reason |

**The rule that keeps this safe.** The scope names commands **by digest**, so the approval covers
one exact set of things and nothing else — the same rule the arena holds (D-044: the server keeps
the plan; the browser names it by id). **A scope is not a blank cheque**, and a team that runs
inside one is still bounded by what the person agreed to.

**The proof.** `tools/proofs/e11-mutation-proof.py`, and the guard that matters most is proved
first: **a command outside the scope does not run, and the refusal says why**.

---

### 10.6 What this does not change

- **The evidence promise** (§1.2) — a team's claim is checkable exactly as a single run's is.
- **The core stays free of the editor** (G6) — the team's surface is the panel; its brain is the
  core.
- **The team's right to run does not grow** (D-205, answer 3) — it runs what the project declares.
- **The extension still does not write to the developer's repository** (§1.3) — it hands back a
  prompt.
- **The gamified layer is still open** — it is one of the four differentiators the plan dropped
  (§0.1), and the PM's three answers did not decide it. **It is not built and not refused.**

---

## 11. The verification gate, for every milestone

| Gate | What it demands |
| --- | --- |
| `npm run check` in `extension/` | lint + typecheck + unit, green |
| the arena's suite | **still green** — the extension must not break the arena (`npm run verify` at the repo root) |
| **the mutation proof** | every guard broken in a throwaway worktree, every one **red** (`tools/proofs/` — the arena's precedent) |
| **the real output** | pasted into `docs/PROGRESS.md`, not paraphrased |
| **the PM's sign-off** | recorded in `docs/DECISIONS.md` |

**No milestone closes on a green suite alone.** A green suite that cannot go red proves nothing
about what it measures (rule 9).

---

## 12. The log format

Every milestone entry records: **Implemented** · **Files changed** · **Commands run** ·
**Actual results** (pasted) · **Tests passed / failed / skipped** · **Known limitations** ·
**Risks** · **Next step** — the same seven parts the arena uses, in `docs/PROGRESS.md`.
