# BOT BOSS ARENA — VS Code Extension Specification

**Status:** 🟡 **A direction, mostly built** — approved as a *direction* by the PM on 2026-10-29
(four answers, below). **G1 – G6 are built** (E1 – E6, signed off 2026-11-19); **G7 — the team — is
decided and not built** (D-205, 2026-11-28).
**This document is the direction, not a report of what shipped** — the build order and what is
built are in [`EXTENSION_PLAN.md`](EXTENSION_PLAN.md) §1.2 and `docs/PROGRESS.md`.
**The extension is a separate product** that lives in this repository; **the arena is not touched
by it.**
**Companion documents:** [`EXTENSION_PLAN.md`](EXTENSION_PLAN.md) (the build order derived from
§3) · [`DECISIONS.md`](DECISIONS.md) D-055 … D-058, D-205 · [`PRODUCT_SPEC.md`](PRODUCT_SPEC.md)
(the arena's own, still authoritative for the arena).

---

## 0. How to read this document

The original proposal ordered its work by **elapsed days** — "Days 1–4", "Days 5–10", … That
ordering is a **scheduling artifact**: it says when a thing could be built, not what the product is
for. It puts "a skeleton UI" first because a skeleton is easy, and it puts the runner late because
the runner is work.

This document replaces that ordering with the one the PM asked for on 2026-10-29: **the goals are
ranked by the importance of the objective, not by the duration of the work.**

So there are two orders in this document, and they are not the same:

| | What it ranks | Where it lives |
| --- | --- | --- |
| **The goal ranking** | how much of the promise fails if the goal is missing | §2 |
| **The build order** | what has to exist before what can exist | §3 |

**The build order is derived from the goal ranking, and every place it departs from it is written
down with the reason.** A plan that hides this difference is how "build the skeleton first" turns
into "ship the skeleton and call it a product".

**The ranking rule, stated once so it is not arbitrary:** a goal ranks by *how much of the promise
fails without it*, classified into three kinds, and within a kind by how often that kind is the
thing that actually goes wrong.

- **dangerous** — without it the tool can harm the user (their machine, their repository, their
  money, their data).
- **dishonest** — without it the tool tells the user something it does not know.
- **incomplete** — without it the tool is merely less useful.

An incomplete product is a smaller product. A dishonest one is a liability. A dangerous one is a
liability *plus* the risk of the incident that ends the project.

---

## 1. What this is, and what it is not

### 1.1 The objective

> For every meaningful code change, help the developer answer five questions:
> **1. What changed? 2. What might break? 3. What should we test? 4. What did we actually
> verify? 5. What remains unknown?**

Everything below is in service of those five. A feature that does not help answer one of them does
not belong in this product.

### 1.2 The product promise

> **Evidence over confidence.** The tool's value is that its claims are checkable — that a
> developer can look at the evidence, see that the check really ran, and disagree with the verdict
> if they like. A tool that is *usually right* is worth less than a tool that is *never wrong about
> what it did*.

### 1.3 What it is not

- **It is not the arena.** The arena (a game-driven AI testing arena in `src/`) is a different
  product with its own source of truth. This extension does not change the arena's behaviour, its
  spec, its data, or its milestones. See §5.1 for the exact boundary.
- **It is not a second analysis or test-execution system.** The local core is shared with the
  future Claude Code hooks/plugins (§6.2), and where the arena already has a module that fits, the
  extension **imports that module** — it does not write a parallel copy.
- **It is not an agent that edits code.** It proposes, it runs what a person approved, and it hands
  a prompt back. It does not apply a fix.
- **It is not a team that invents its own commands** (D-205). The extension's team — the Planner,
  the Explorer, the Chaos Tester and the Verifier — may run **what the project itself declares**
  and the read-only probes this extension already has. **A wider right to run is a different
  product**, and it is not this one.

### 1.4 The four PM answers this document is built on

| # | Question | Answer | Where it lands |
| --- | --- | --- | --- |
| 1 | Where does the extension's spec live? | **A — a separate product**: its own spec and its own implementation plan; the arena is untouched and `PRODUCT_SPEC.md` stays the arena's source of truth | §5.1, §9 |
| 2 | Where does the code live? | **A — `extension/` at the repository root**, with its own `package.json` and `tsconfig`, reusing `src/domain`, `src/llm` and `src/db` through a path alias; `src/` is **not** restructured | §5.2 |
| 3 | The new dependencies? | **Clean up the disk first, then request approval for the dependencies** — the dependency list is §7.3 and nothing is installed before the PM approves it | §7.3 |
| 4 | When does it get built? | **After the arena's remaining work** — `GAME.md` §7 UX fixes and the PM's sign-off on M4 and M5 come first. The extension is queued, not started | [`EXTENSION_PLAN.md`](EXTENSION_PLAN.md) §1 |

### 1.5 The three answers of 2026-11-28 — the team

**The PM's picture when the extension was planned** (D-067, `EXTENSION_PLAN.md` §0) was an **AI
software-testing assistant with a Multi-Agent Testing Team**: a **Planner**, an **Explorer**, a
**Chaos Tester** and a **Verifier**, working on the developer's own project, **on the developer's
command**, answering two questions — *is there a defect, and what is it* and *how do I fix it*.

**The three answers** (D-205):

| # | Question | Answer |
| --- | --- | --- |
| 1 | Where does the team live? | **In the VS Code panel.** Not a separate web application — the panel is already a webview and the core is already free of the editor (G6) |
| 2 | How automatic is it? | **The person approves a scope, once.** Every run inside that scope is recorded |
| 3 | What may the team run? | **What the project itself declares.** The team's right to run does not grow |

**What the answers do not touch.** The evidence promise (§1.2) is unchanged: the team's claims are
checkable in exactly the way the extension's are today. The team's **right to run** does not grow
(answer 3), and the extension is still **not an agent that edits code** (§1.3).

---

## 2. The goals, ranked by how much of the promise fails without them

Seven goals. The order below **is** the ranking, and each one states the failure mode it prevents,
so that a later reader can disagree with the rank on evidence rather than on taste.

---

### 🥇 G1 — Nothing runs without a person saying yes

> **The promise.** The extension may propose anything and run nothing. Every command that touches
> the machine is shown to a person — the exact command, the working directory, the risk class, the
> reason it was chosen — and it runs only after that person approves it, by name, for that exact
> command.

**Why this is first.** It is the only goal whose absence is **dangerous** rather than merely
diminishing. The extension runs *the developer's own project commands* — test suites, type
checkers, linters — in the developer's own working tree. A mis-selected command can write files,
install packages, touch a database, or push to a remote. Everything else in this product is a
benefit the user can decline; this one is the one that can cost the user something they did not
agree to. In the arena the same principle is the **plan-confirm gate** (D-035, D-044): the gate is
judged *before* a browser is opened, and the server keeps the plan so the browser cannot spend an
approval on a plan of its own making. The extension inherits that design, not a new one.

**Contains.** FR-05 (the execution gate). FR-04's plan is *displayed* here — the gate is where a
plan becomes real. FR-08's fix prompt is the gate's other face: control goes back to the human.

**Needs.** G4's minimum slice (the diff and the project detection) — the gate has to show *what*
would run.

**Done when.** A command that was never approved does not run; an approval is bound to one exact
command and does not carry over to the next one; the refused command is recorded with the reason.

**What this goal is not.** It is not a "warning" the user scrolls past. A warning is not a
boundary.

**As amended by D-205 (2026-11-28) — the approval may be given once, for a scope.**

**The promise does not change; its shape does.** *"Nothing runs without a person saying yes"* is
still the promise — but the "yes" may now be given **once, for a stated scope**, instead of once
per command. The person is still the one who decides; what changes is **how often they are asked**.

**A standing approval is not a blank cheque, and this spec says what it must carry:**

- **the exact commands**, bound by a **digest** — so a command the scope did not name is refused
  even inside the scope (the same rule the arena holds: an approval covers one exact thing);
- **the working directory**, the **risk ceiling** and **how many runs** the scope covers;
- **a revocation** — and a scope that does **not** survive a change to the plan it was given for;
- **every run inside it is recorded**, with the scope it ran under.

**And the refusal still lands the same way:** a command that was never agreed to does not run, and
the refusal is recorded with its reason.

---

### 🥈 G2 — Nothing is claimed that was not verified

> **The promise.** Every statement in the report traces to evidence that exists. A check that did
> not run is **not** a passing check. A check that ran and could not be judged is **not** a failing
> check. The report can say *"everything is safe"* only when every check actually passed, and this
> product will still never say it — it says what was checked and what was not.

**Why this is second.** It is the other half of the promise: G1 makes the tool *safe to have*,
G2 makes it *worth having*. A tool that is safe but dishonest is a well-mannered liar; a tool that
is honest but unsafe is a casualty. Between those two failures, **dishonesty is the one that
destroys the product's reason to exist**, because the whole value proposition is "trust my
verdicts". The spec's own §14.1 — *evidence over confidence* — and FR-07's ban on a blanket "all
safe" are this goal.

**Contains.** FR-06 (evidence collection), FR-07 (the verification report and its six statuses),
and FR-09 (an exported report carries the same statuses — an export must not launder an
unverified check into an apparent fact).

**Needs.** G1 (only an approved command may run, so only approved commands can produce evidence).

**Done when.** Six statuses are real and distinguishable — Passed, Failed, Inconclusive, Skipped,
Infrastructure Failure, Not Verified — and each one is reachable and each one is provable. **The
proof that the statuses are real is the same proof the arena uses: the check that cannot fail is
not a check** (rule 9, §8.3). A status with no way to be produced is a decoration.

**What this goal is not.** It is not "run everything and show the output". A run that produced
evidence but established nothing is **Not Verified**, and the report says so.

---

### 🥉 G3 — Every claim carries its reason

> **The promise.** Every risk hypothesis, every selected test, every verdict and every fix prompt
> says *why*. The reason points at the evidence — a diff hunk, a file, a line, a command's output.
> Where the reason is a guess, the report says that it is a guess. **A hypothesis is never presented
> as a finding.**

**Why this is third.** It is the **dishonest** failure, but a gentler one: the tool still tells the
truth about *what it did* and simply fails to justify *why it did it*. The developer can still
check the claims by hand — it just costs them. But without reasons, G2's evidence becomes a pile
of outputs with no thread, and the developer has to re-derive the logic the tool already had.
Reasons are also the **audit trail**: they are how a reader decides whether the tool's judgement
was sound, which is the only way the user gets better at judging for themselves.

**Contains.** FR-03 (risk hypotheses with reasoning, evidence references and unknowns), FR-04 (the
test plan's rationale and expected outcome), FR-08 (the fix prompt carries the reason, or the fix
prompt is useless).

**Needs.** G4 (there must be a diff to reason about) and G2 (a reason must point at evidence that
exists — the arena's rule: a check that could not be judged is `inconclusive`, never `fail`).

**Done when.** A reader can follow every claim back to a specific piece of evidence, and a claim
whose evidence is missing says *unknown* instead of guessing.

**What this goal is not.** It is not verbosity. A reason that adds no information is noise; a
reason that cannot be checked is decoration.

---

### 4️⃣ G4 — The change is known, and the project is known

> **The promise.** The extension reads the change — the working tree, the staged set, or a named
> commit range — and says what changed, in structure rather than in prose. It reads the project —
> language, framework, package manager, test framework, the project's *own* test commands — from
> the repository's own files.

**Why this is fourth.** It is **incomplete** without it: nothing else has an input. But it is a
**read**, not a write, and a read that is wrong costs the user attention, not safety. It also
ranks below G1–G3 because G1–G3 are what make the tool *trustworthy*, while G4 is what makes it
*applicable to this repository* — and a tool that is trusted but only applicable to one project is
still a product.

**Contains.** FR-01 (analyze the change), FR-02 (discover the project context).

**Needs.** Nothing. This is the only goal with no prerequisite — which is exactly why the build
order starts here and the *ranking* does not.

**Done when.** The change is described structurally (files, symbols, kinds of change), and the
project's test commands are read from the project's own configuration rather than guessed.

**What this goal is not.** It is not a code review, and it is not a linter. It does not judge the
code; it says what changed.

---

### 5️⃣ G5 — The unknown stays visible

> **The promise.** What was **not** checked stays on the page. Checks that were skipped, checks
> that could not be judged, files that were not read, commands that were not approved, hypotheses
> that were raised but not tested — all of it is in the report, in its own section, not buried.

**Why this is fifth.** It is **incomplete** without it, and it is what keeps G2 from overreaching:
G2 says "nothing is claimed that was not verified", and G5 is the honest half of that sentence —
*"here is everything that was not verified."* It ranks below G4 because it needs a run to have
anything to be uncertain about, and it ranks below G1–G3 because it is a property of a good report
rather than a guarantee about the machine.

**Contains.** FR-03's unknowns, FR-07's *Skipped* and *Not Verified* statuses, FR-09's
limitations section.

**Needs.** G2 (there must be a run, and therefore a set of things that did not happen).

**Done when.** The report's limitations section is generated from the records, never written by
hand — and it is not empty when nothing was skipped.

**What this goal is not.** It is not a disclaimer. A disclaimer is prose; this is a list, and it is
counted.

---

### 6️⃣ G6 — The core answers to callers outside the editor

> **The promise.** The analysis, the planning and the evidence core is a **library**, not a
> VS Code extension. A future Claude Code hook or plugin calls the same core, gets the same
> answers, and produces the same records. The extension is one **caller** of the core, not its
> owner.

**Why this is last.** As a *user-visible feature* it is the least valuable of the six today: no
developer in the first release gets a better day out of it. But it is **not** optional and **not**
deferred in the way the other P1 items are — it is a **constraint** that must hold from G1 onward.
A core that imports `vscode` into its logic cannot be called from a hook; that is a decision made
in the first milestone, and it is expensive to reverse later. So G6 ranks last as a deliverable and
**first as a constraint**: the rule is *the core never imports `vscode`*, and it is checked, not
hoped for.

**Contains.** The module layout (§5.3), the three roles — **Planner** (what to test and why),
**Verifier** (did the check run, and what does the evidence say), **Executor** (run what was
approved) — and the local core's CLI entry point.

**Needs.** Everything, structurally.

**Done when.** The core runs headless, with no VS Code present, producing the same records; and
**no module under `core/` imports `vscode`** — a lint rule, not a convention.

**What this goal is not.** It is not a second UI and it is not a compatibility layer. It is one
core with two callers.

---

### 7️⃣ G7 — **The team works the project, and the person says what**

> **The promise.** A **team** — a **Planner**, an **Explorer**, a **Chaos Tester** and a
> **Verifier** — works the developer's own project on the developer's **command**, and answers the
> two questions a developer actually has: *is there a defect, and what is it* — and *how do I fix
> it*.

**Why this is last.** It is a **benefit**, not a danger, and every goal above it is a promise that
is *dishonest* or *dangerous* without it. A team that runs on the developer's command and says
what it found is worth a great deal — but a team that is not yet honest about what it did is
worth **less than nothing**, because it launders its own guesses into findings. So G7 ranks below
the six, and **it inherits them**: a team's claim is checkable in exactly the way a single run's is
(G2), carries its reason (G3), says what it does not know (G5), and runs only what was agreed to
(G1, as amended by D-205).

**Contains.** The team's shape and its records (E7), the **Explorer** — what else could be tried,
judged against the scope, the risk and the budget (E8), the **Chaos Tester** — a second run over
the first run's evidence (E9), the **person's command** — the objective in their own words and the
scope to read (E10), and the **standing approval** (E11).

**Needs.** G1 (as amended), G2, G3, G4 and G5 in full — the team inherits every promise above it.

**Done when.** A person writes what they want tested and where; the team works the project; the
report says **what was found and what was not**, in the words of the checks that ran; **a defect the
team found is a finding with evidence behind it**, and a guess is never filed as one; every run
inside the approved scope is recorded with the scope it ran under; and the team **cannot** run
anything the project's own declarations do not cover.

**What this goal is not.** It is not a chat that talks about the code — it is a team that **runs
things and shows the evidence**. It is not a swarm of agents writing fixes — the extension still
**hands back a prompt** and writes nothing to the developer's repository (§1.3). And it is not a
second test-execution system: the team's right to run is **the project's own declarations**
(D-205, answer 3).

---

### 2.1 The ranking, at a glance

| Rank | Goal | Without it, the product is… | Kind of failure | Milestone that delivers it |
| --- | --- | --- | --- | --- |
| 🥇 1 | **G1 — Nothing runs without a person saying yes** | *dangerous* | dangerous | E1 |
| 🥈 2 | **G2 — Nothing is claimed that was not verified** | *dishonest* | dishonest | E2 |
| 🥉 3 | **G3 — Every claim carries its reason** | *unjustified* | dishonest | E3 |
| 4️⃣ 4 | **G4 — The change is known, and the project is known** | *applies to no project* | incomplete | E1 (min.) + E4 |
| 5️⃣ 5 | **G5 — The unknown stays visible** | *quietly overconfident* | incomplete | E5 |
| 6️⃣ 6 | **G6 — The core answers to callers outside the editor** | *locked into VS Code* | incomplete (but a **constraint from E1**) | E6 (constraint from E1) |
| 7️⃣ 7 | **G7 — The team works the project, and the person says what** | *one run of one command, asked by hand* | incomplete | **E7 – E11** (D-205) |

---

## 3. From the ranking to the build order

### 3.1 The dependency graph

The goals are not independent. Writing them as a graph is the only honest way to get from a
ranking to a schedule:

```
G4 (the change is known) ──────────────┐
  │                                    ▼
  └──────────────► G3 (every claim carries its reason)
                                   │
                                   ▼
G1 (nothing runs without a yes) ──► G2 (nothing is claimed that was not verified)
                                   │
                                   ▼
                              G5 (the unknown stays visible)

G6 constrains every module from the first line of code.
```

Read that graph and one thing becomes obvious: **the goal ranking and the dependency graph do not
agree, and they cannot be made to agree.** G1 and G2 are the two highest-ranked goals, and G2
cannot be built before G3, which cannot be built before G4, which is the *lowest*-ranked goal of
the four.

### 3.2 The rule this document applies

> **The build order follows the goal ranking wherever the dependency graph allows. Where it does
> not, the departure is written down here, with its reason.**

There are exactly **three** departures, and they are all of the same kind: the build starts at a
lower-ranked goal because a higher-ranked goal has no input without it.

| # | Departure | Why it is unavoidable | What keeps it honest |
| --- | --- | --- | --- |
| **A** | The build starts at **G4**, not G1. | The gate (G1) has to show *what would run*; a gate with nothing behind it is a dialog box. | E1 delivers the **minimum slice** of G4 — the diff reader and the project's test commands — and nothing else of G4. |
| **B** | **G2** (rank 2) is built after **G3** (rank 3). | Evidence needs a plan to execute, and plans come from G3. | E2 runs a **scripted** plan — the project's own test commands, chosen by the extension's own rules — so G2 is proved *before* any model writes a plan. This is the arena's own order: the scripted planner first (M3-T2), the model planner second (M3-T1), and **no fallback between them**. |
| **C** | **G5** (rank 5) is built last among the report goals. | A limitations section needs a run to have had limits. | E5 adds the section to a report that already exists, so it is an addition, not a repair. |

**What this means for the user.** The **first release** is the point where the two tracks meet:

- **Track A — the trust spine** (G1 → G2 → G5): what makes the tool *safe to have at all*.
- **Track B — the substance** (G4 → G3 → G6): what makes it *useful*.

A release of Track A alone is a **safety mechanism without a product** (it would refuse to do
anything). A release of Track B alone is a **product without a promise** (it would suggest tests
and claim things it never checked). **The first release must contain both**, and it is E3 — not
E1 — where that first honest release lands. This is the single most important consequence of the
re-ordering, and it is exactly what the day-based plan hid: in the original §10, "Days 1–4" shipped
a skeleton that could not do any of the five questions.

### 3.3 The milestones

| Milestone | Delivers | Why here | Exit criterion (observable) |
| --- | --- | --- | --- |
| **E1** | **G1** + the minimum slice of **G4** + the **G6 constraint** | the gate must exist before anything can run; it needs something to show | against a real repository with a real test suite: the extension **proposes** a command, the person **approves by name**, the command runs; an unapproved command does not run and is recorded with its reason |
| **E2** | **G2** + the minimum slice of **G3** | evidence without a status vocabulary is a log file | the six statuses are all reachable and all provable; a check that never ran is **Not Verified** and not Passed; the report is **a function of the stored records** (the arena's D-051 property) |
| **E3** | **G3** in full + the **first honest release** | the model planner is where the reason comes from | a real risk hypothesis with a reason, an evidence reference and an unknowns list; the plan is shown **before** approval; the model path **refuses** rather than falling back to the scripted one (rule 8) |
| **E4** | **G4** in full | the substance after the promise | multiple workspaces / monorepo; the test commands come from the project's own configuration; a change with no discoverable test says so |
| **E5** | **G5** | honesty about coverage | the limitations section is generated from the records and is **not empty** when something was skipped |
| **E6** | **G6** as a deliverable | the hook can wait; the constraint cannot | the core runs headless with no VS Code present and produces the same records; **no module under `core/` imports `vscode`** |

The full task breakdown, the verification log and the per-milestone proof are in
[`EXTENSION_PLAN.md`](EXTENSION_PLAN.md).

### 3.4 What the re-ordering changed, concretely

Against the original §10 day-plan:

| Original §10 | This document | Why the change |
| --- | --- | --- |
| Days 1–4: *"skeleton extension + Analyze Change"* first | **E1 is the gate**, and it ships with the minimum slice of Analyze Change | a skeleton cannot be approved or refused; the gate is the goal that carries the danger |
| Days 11–16: the runner | **E2 is the evidence spine**, with a **scripted** plan | the runner before the reason is an executor without a plan; the scripted plan makes E2 provable without a model |
| Days 17–21: the arena UI + the report | split: **E2** (report from records) and **E3** (reasons + plan before approval) | the report and the plan are different promises and are conflated in a day-plan |
| Days 22–25: reliability + "shared core" | **the constraint moves to E1**; the deliverable stays at E6 | a shared core decided late is a core that was built wrong |
| Days 26–30: validation + polish | **E5** (the unknown stays visible) | "polish" is not a goal; the limitations section is |

**Nothing was dropped.** Every day-plan item appears in §3.3; the change is *when*, and the reason
for the change.

---

## 4. The requirements, and the goal each belongs to

The requirements are restated here so this document is self-contained. The FR numbering is the
original proposal's and is kept so the two documents can be read side by side.

| FR | Requirement | Goal | Milestone |
| --- | --- | --- | --- |
| **FR-01** | **Analyze Change.** Read the git diff — the working tree, the staged set, or a named commit range — and present a structured summary: files, symbols, kinds of change. | G4 | E1 (min.) + E4 |
| **FR-02** | **Discover Project Context.** Detect language, framework, package manager, test framework and the project's *own* test commands, from the repository's own files. | G4 | E1 (min.) + E4 |
| **FR-03** | **Impact & Risk Analysis.** Ranked risk hypotheses; each carries a **reason**, an **evidence reference** into the diff, and an explicit list of **unknowns**. | G3 (+ G5 for the unknowns) | E3 + E5 |
| **FR-04** | **Test Planning.** Propose which of the project's existing tests to run and which new cases to add; each with a **rationale** and an **expected outcome**. | G3 (+ G1 for the display) | E3 |
| **FR-05** | **Execution Gate.** Nothing executes without explicit approval; the exact command, the working directory and a dry-run preview are shown first; anything outside the allowlist is refused. **The approval is bound to what was shown** — the argv, the working directory, and the text of the project script the command came from — and the person **states the risk ceiling** they approve (D-068 §6–§7). **The report says which commands were bound how**, and a command with no declared script is bound by its argv and working directory alone. | **G1** | E1 (min.) + E3 (the binding and the ceiling) |
| **FR-06** | **Evidence Collection.** Per command: exit code, stdout, stderr, duration, and the artifacts the **project** produced (a screenshot or a trace **when the project configured and produced it** — the extension does not drive a browser itself). The artefacts are looked for at **the tools' conventional paths, and only when the project declares the tool that writes them** (D-067 §6.1). | **G2** | E2 |
| **FR-07** | **Verification Report.** One status per check from {Passed, Failed, Inconclusive, Skipped, Infrastructure Failure, Not Verified}. Never a blanket "everything is safe". | **G2** (+ G5) | E2 (+ E5) |
| **FR-08** | **Fix Prompt.** For a failed check, a prompt the developer can hand to an AI coding agent: the failing check, the evidence, the diff context, the reason. | G3 (+ G1 — control returns to the human) | E3 |
| **FR-09** | **Export & History.** Export the report as **Markdown** and **JSON**; keep the history of runs per project so two runs can be compared. | G2 (the export carries the statuses) + G5 | E2 (export) + E4 (history) + E6 (comparison) |

**Requirement → goal is one-to-many and many-to-one on purpose.** FR-07 is mostly G2 and partly
G5; FR-03 is mostly G3 and partly G5. The ranking is over *goals*, because the goals are what the
user feels; the requirements are how the goals get built.

---

## 5. Architecture

### 5.1 The boundary with the arena — exact

**The arena's behaviour, spec, data and milestones are unchanged by this product.** Concretely:

| | Rule |
| --- | --- |
| `src/app/**`, `src/runner/**`, `src/domain/**`, `src/db/**`, `src/llm/**` | **read-only** to the extension. The extension *imports* from `src/domain`, `src/llm` and `src/db`; it never modifies them. |
| `docs/PRODUCT_SPEC.md` | still the arena's authoritative source of truth. The extension has its own spec and its own plan. |
| The arena's milestone list (`IMPLEMENTATION_PLAN.md` §5) | unchanged. The extension's milestones are `E1…E6` in `EXTENSION_PLAN.md`. |
| Shared build files | **two**, and neither changes an existing path: `eslint.config.mjs` gains a block for `extension/**` (which *protects* the arena — see §5.5) and the root `tsconfig.json` gains the alias the extension uses. |

**One exception is proposed, and it needs the PM's answer (Q3 in §8):** the LLM provider's
*environment reader* (`readLlmConfig`) currently lives in `src/runner/orchestrator/`. The extension
needs the same four variables (`BOT_BOSS_LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `BOT_BOSS_LLM_MODEL`,
`ANTHROPIC_BASE_URL`) and must not read them differently — two readers drift, and a provider
variable one knows and the other does not is a bug waiting for the day the second one is used.
The proposal is to **move** it to `src/llm/config.ts` and leave a one-line re-export where it is —
a change of *location*, not of behaviour, in a signed-off milestone. If the PM prefers the arena
untouched in the strictest sense, the extension gets its own ~15-line reader and the duplication is
written down as a known risk.

### 5.2 The layout — `extension/` at the repository root

```
extension/
  package.json          # its own manifest: engines.vscode, contributes.commands, scripts
  tsconfig.json         # extends the root tsconfig; "@/*" → ["../src/*"]
  esbuild.mjs           # the bundler: one dist/extension.js, no node_modules at runtime
  src/
    extension.ts        # activate() / deactivate() — the ONLY file that imports "vscode"
    commands/           # analyzeChange, enterArena, runSelectedTests, viewEvidence, exportReport
    ui/                 # the webview panel, the tree view provider
    core/               # ← §5.3: the shared core. NEVER imports "vscode".
      git/              # diff reader
      project/          # project detection, test discovery
      impact/           # risk hypotheses, the schemas
      planning/         # the plan, the validator, the gate
      execution/        # the command policy, the runner
      evidence/         # the collector, the verifier, the report builder
      ai/               # the provider adapter, the prompt, the answer schema
    store/              # the extension's own persistence (see §5.4)
  test/
```

**The boundary is enforced, not documented.** `eslint.config.mjs` will contain a rule that forbids
`import … from 'vscode'` in `extension/src/core/**`, exactly as it already forbids `playwright`
outside `src/runner/**`. The rule is the deliverable; the diagram is a comment.

### 5.3 The core, and the three roles

The core is the part a hook would call. It has exactly three responsibilities, and they are
separate on purpose:

| Role | Question it answers | Writes to the world? |
| --- | --- | --- |
| **Planner** | *What should we test, and why?* | no — it produces a plan |
| **Verifier** | *Did the check run, and what does the evidence say?* | no — it produces a verdict and a status |
| **Executor** | *Run what was approved.* | **yes** — the only role that touches the machine |

**The order between them is the design**, and it is the arena's order: the plan is judged *before*
the executor opens anything; the evidence is judged *before* the run decides anything; the report
is a **function of the stored records**, never prose assembled by hand.

**The seam is the extension's own `LlmProvider` — and it is the arena's seam**, imported, not
rewritten: `src/llm/provider.ts` gives `complete<T>(request)` with a **Zod schema that travels
with the request**, and the failures are **named** (`NO_PROVIDER`, `TIMEOUT`, `RATE_LIMITED`,
`AUTH`, `NETWORK`, `PROVIDER_ERROR`, `MALFORMED`, `REFUSED`). The extension's adapter is
`anthropicProvider()` from `src/llm/anthropic.ts` and its scrubber is `redactSecrets` /
`redactCredentialShaped` / `redactAnswer` from `src/llm/redact.ts` — the same code that keeps the
arena's key out of its own messages.

### 5.4 Storage — one SQLite file of its own, the arena's machinery

The extension keeps the history of runs per project (FR-09) and the records the report is built
from. Those records are **rows**, not prose.

- **The file:** `storage/extension.db` — **separate from `storage/arena.db`**. Two products' data
  do not share a file: one migration must never be able to touch the other's tables.
- **The machinery:** the arena's `src/db/database.ts` — `openDatabase(file)` takes a path, and the
  versioned, **never-destructive** migration runner is reused as it is. The extension's migrations
  are its own, in `extension/src/store/migrations.ts`, and follow the same rule: a migration that
  would `DROP`, `DELETE` or `TRUNCATE` is **refused when it is applied**, not when it is written.
- **The store's own rule:** `src/db/**` and `extension/src/store/**` are the **only** places that
  may import `node:sqlite`. That is a lint rule, and it extends the arena's existing rule rather
  than replacing it.

**⚠️ A Node-version constraint that must be measured before E2.** `node:sqlite` needs **Node
≥ 22.5**, and the VS Code extension host's Node version is whatever the editor ships. The machine's
installed server (1.144.0) bundles Node 24, so it works *here* — but `engines.vscode` has to name
a floor, and a floor that promises support for an editor whose host cannot run `node:sqlite` would
be a lie. **The floor is measured, not guessed** (E1's first task, §8 Q1): the extension host
prints `process.versions.node`, and the floor is set to the oldest editor whose host is ≥ 22.5.
If the answer is "no released editor guarantees that", the fallback is a JSON store under the
extension's `globalStorageUri` and `src/db` is **not** reused — which would come back to the PM,
because it contradicts decision 2.

### 5.5 The lint rules that come with it

The arena's `eslint.config.mjs` enforces its architecture with `no-restricted-imports`. The
extension adds a block, and **every rule in it protects something**:

| Rule | Forbids | Because |
| --- | --- | --- |
| `NO_VSCODE_IN_CORE` | `import 'vscode'` in `extension/src/core/**` | the core must be callable from a hook (G6) |
| `NO_PLAYWRIGHT_IN_EXTENSION` | `import 'playwright'` in `extension/**` | the extension runs the project's commands; it does **not** drive a browser. Artifacts are what the project produced. |
| `NO_NEXT_IN_EXTENSION` | `import 'next/*'` in `extension/**` | the extension is not part of the Next app |
| `NO_TOOLING_SECRETS` | any read of `.claude/settings.json` | the arena's rule (D-006/D-031) applies to the extension too — that credential is the lab's, not the project's |
| `NO_LLM_IN_UI` | `import '@/llm'` in `extension/src/ui/**` and in the webview | the webview is untrusted surface; the key stays in the extension host |
| `NO_SQLITE_OUTSIDE_STORES` | `import 'node:sqlite'` outside `src/db/**` and `extension/src/store/**` | one place touches the database |
| `NO_RAW_CHILD_PROCESS_IN_CORE` | `child_process` in `extension/src/core/**` | the core produces **plans**; only the executor (§5.3) may spawn. This is G1 expressed as a lint rule. |

**`NO_RAW_CHILD_PROCESS_IN_CORE` is the important one.** It makes the G1 boundary structural: the
planner cannot execute anything even by accident, and the only path from "a plan" to "a command
running" runs through the executor, which asks the gate.

---

## 6. Security and privacy

### 6.1 The command policy — the allowlist is a *policy*, not a suggestion

The extension may execute a command only if **all** of these hold:

1. The command is **allowlisted by shape** — a known runner for a known framework, matched against
   the project's own detected configuration (`npm test`, `vitest run`, `pytest`, …). A command the
   extension *invented* is refused.
2. The command is **bound to the discovered project** — the working directory is inside the
   workspace, and the argument list contains no path outside it.
3. A **person approved that exact command**, by name, for that exact argv and working directory.
4. The command's **risk class** is within what the approval covers. A destructive command is never
   covered by a general "run the tests" approval.

This is the arena's read-only default (D-051) and its gate (D-035, D-044) transplanted: the
approval is **bound to a digest of the exact thing approved**, so an approval can never be spent
on something the person did not see.

### 6.2 What an LLM may and may not produce

**The LLM proposes; it never executes.** The extension's model may write:

- the risk hypotheses and their reasons,
- the test plan and its rationale,
- the fix prompt's wording.

It may **never** produce a command that is executed without going through §6.1. The arena's rule 4
is the model: *"The browser runner executes only Zod-validated actions from a fixed set … There is
no path by which a model or a user can execute JavaScript or shell in the browser context."* The
extension's version: **the model may not produce an executable string at all** — the plan names
*tests to run*, identified by the project's own ids, and the executor resolves an id to an
allowlisted command through the policy. A model cannot type `rm -rf`.

### 6.3 Credentials

- The API key is read from the environment, in the **extension host** only. It is never in a
  webview, never in a setting that syncs, never in a record, never in an export.
- Every model answer is scrubbed over its **whole shape** with `redactAnswer` — including the
  credential *shapes* the arena's scrubber knows (`sk-ant-…`, `x-api-key: …`,
  `Authorization: Bearer …`) and anything shorter than four characters.
- The evidence the extension collects is **read back and looked for** the credentials it holds —
  the arena's D-050 behaviour, reused rather than reinvented.
- `.claude/settings.json` is **never read** (D-006, D-031). The arena's `tools/check-settings.mjs`
  is the shape-check; the extension's lint rule is the guard.

### 6.4 What leaves the machine

| Goes out | Does not go out |
| --- | --- |
| The diff, the project's own configuration, the model answer, the run's records, the report | the API key, the credential values, the typed secrets, anything from `.claude/settings.json` |

The extension has no telemetry and no error reporting to a third party. The only network egress is
the model provider's endpoint — **and only when the provider is configured**.

### 6.5 The write surface

The extension writes to: the extension's own database, the extension's own storage directory
(evidence artefacts the project produced), and the workspace **only where the project's own
commands write** — which is why a destructive command needs an explicit approval of its own.

---

## 7. The states, the records, and the dependencies

### 7.1 The six statuses (FR-07)

| Status | Meaning | What produced it |
| --- | --- | --- |
| **Passed** | the check ran and the result satisfied the expected outcome | a command exited as the expected outcome says |
| **Failed** | the check ran and the result did **not** satisfy the expected outcome | a command exited as the expected outcome says it should not |
| **Inconclusive** | the check ran and the result **could not be judged** | the output did not contain what the outcome needed |
| **Skipped** | the check was **deliberately not run** | the person or the plan declined it, with a reason |
| **Infrastructure Failure** | the check could not run because **the machine** failed | the runner crashed, the tool was missing, the timeout hit |
| **Not Verified** | the check **was never run** and never will be | there was no plan for it, or it was out of scope |

**The distinction that carries the policy** is the same one the arena already has (D-037, D-041):
**whose failure is it?** A test that fails because the *product* is wrong is **Failed**; a test
that cannot run because the *machine* is broken is **Infrastructure Failure**; and a test that
never ran is **Not Verified** — never Passed, never Failed. The three-way split is what stops a
broken toolchain from being reported as a pile of bugs.

### 7.2 The mapping to the arena's vocabulary

The arena already has a vocabulary, and reusing it is cheaper than inventing a second one:

| Extension status | Arena equivalent | Where it lives |
| --- | --- | --- |
| Passed | the check's `passed` verdict | `src/domain/verification/` |
| Failed | `confirmed_failure` / `suspected_defect` | `src/domain/verification/result-classification.ts` |
| Inconclusive | `inconclusive` | same |
| Infrastructure Failure | `infrastructure_failure` | same |
| Skipped | **the arena's `blocked`** (nobody looked at it) | same |
| Not Verified | the verification status `unverified` | `src/domain/verification/` |

**The two rows that are not one-to-one** are *Skipped* and *Not Verified*: the arena merges them
into `blocked`/`unverified`, while the extension distinguishes *deliberately declined* from *never
attempted*. The extension keeps both, because the distinction is the whole of G5. **The arena's
vocabulary is not changed** — the extension's statuses are its own, derived from the same records.

### 7.3 The dependency request (PM answer 3 — after the disk cleanup)

**Nothing is installed until the disk is cleaned and the PM approves this list.** The list is
deliberately short:

| Package | Kind | Why | Size / risk |
| --- | --- | --- | --- |
| `@types/vscode` **1.144.0** | dev | the official extension API types; without them the extension host API is untyped | types only, **745 KB**, no runtime effect. The version is the one **the VS Code Server in use** runs |
| `esbuild` **0.28.2** | dev | VS Code extensions ship one bundled `dist/extension.js`; esbuild is the standard bundler and the fastest to run | 147 KB + the `linux-x64` binary at **11.4 MB**, dev-only |
| `@vscode/vsce` | dev | **only** to package a `.vsix` | **deferred** — not needed for the MVP, and not needed for the first release. Requested separately, later. |
| — | runtime | **none** | `child_process`, `node:sqlite` and `node:fs` are built in. **No runtime dependency is proposed.** |

**A bundled library is not a dependency.** The extension's `dependencies` stay **empty**, and its
`node_modules` stays its own (D-056). What it *does* carry is **compiled into the bundle**: `zod`
since E1, and — from E3-T1 — the **Anthropic SDK**, which the extension **bundles from the
arena's copy** rather than installing a second one (D-069, the PM's choice on 2026-11-04). The
price was measured: **+1,118,654 bytes** of bundled JavaScript, **+229,884** zipped, taking the
`.vsix` from **256,064** to roughly **480 KB**. **The manifest does not change.**

**The list was approved by the PM on 2026-10-29** (D-058) — both dev-only items, **≈12.2 MB
together**, with `@vscode/vsce` deferred. **They are not installed yet**: installing them means
creating `extension/` and amending the root `tsconfig.json`, which is E0-T5, and E0 has not
started.

**Two constraints on the request.** First, the extension's own `node_modules` must fit in the
space the disk cleanup frees — the arena's `package-lock.json` is committed and pinned, and the
extension's lockfile will be too. Second: **no change may trigger a Playwright browser
re-download** — `~/.cache/ms-playwright` is pre-downloaded and precious, and the extension does
not use Playwright at all (§5.5), so the dependency set above cannot touch it.

---

## 8. The rules that carry over, and the questions for the PM

### 8.1 The arena's nine rules, and how they read here

| # | The arena's rule | In the extension |
| --- | --- | --- |
| 1 | Never weaken a test or disable a security check to get a green result | unchanged |
| 2 | Never claim a test passed unless it was actually run, and paste the real output | unchanged — and it is why §7.1's statuses exist |
| 3 | Never fabricate results; classify a failure | unchanged — §7.1 is that classification |
| 4 | The runner executes only Zod-validated actions from a fixed set | **the command policy (§6.1)** — a model may not type a shell command |
| 5 | Navigation stays inside a validated allowlist; fail closed | the **command allowlist**; fail closed |
| 6 | Credentials stay server-side; the app never reads `.claude/settings.json` | §6.3 — "server-side" is the **extension host** here |
| 7 | Do not invent evidence | unchanged — the report is a function of the records |
| 8 | Label simulated results (`plannerMode: 'llm' \| 'scripted'`) | unchanged — the extension labels the plan's origin the same way, and there is **no fallback** between the two planners |
| 9 | A check that cannot fail is not a check | unchanged — §8.3 |

### 8.2 Two more that this product needs

10. **A plan is shown before it runs, and the approval is bound to it.** The person sees what will
    happen, and the approval cannot be spent on anything else.
11. **The core never imports `vscode`,** and the check for it is a lint rule that can go red.

### 8.3 The proof obligation (rule 9, carried)

Every milestone ends with a **mutation proof**: in a throwaway git worktree, break one guard at a
time and show the suite going **red**. The arena's method and its scripts are the precedent —
`tools/proofs/m3-t5-t7-mutation-proof.py`, `m4-mutation-proof.py`, `m5-mutation-proof.py`. A
milestone that cannot show its guards failing has not shown that it measures anything.

**No test is ever weakened** to make a mutation red. A mutation that "cannot fail" is a finding
about the tests, and it is fixed by **adding** a test, not by loosening one.

### 8.4 The questions for the PM

| # | Question | Recommendation | Why it matters |
| --- | --- | --- | --- |
| **Q1** | What is the oldest VS Code the extension supports, given that the extension host's Node version decides whether `node:sqlite` is available? | **Measure it** (E1's first task) and set `engines.vscode` to the measured floor. If no released editor guarantees Node ≥ 22.5, take the JSON store and drop `src/db` from decision 2. | A floor that promises a runtime the host does not have is a broken install for every user on that version. |
| **Q2** | Does the extension **write** anything to the user's repository? | **No.** The extension proposes and runs; it does not apply a fix (FR-08 hands the prompt to the developer's own agent). A write capability is a separate decision, with its own risk class. | A tool that can edit code is a different product with a different blast radius. |
| **Q3** | May `readLlmConfig` move to `src/llm/config.ts` so the arena and the extension read the provider's environment the same way? | **Yes** — a move, not a change of behaviour, with a re-export where it is. | Two environment readers drift. The alternative is a documented duplication and a real risk. |
| **Q4** | Is the extension's history **per project** or **per user**? | **Per project**, keyed by the workspace root, so two checkouts of one repository have separate histories. | The alternative makes a comparison across branches ambiguous. |
| **Q5** | Should the extension ever run **against the arena's missions** (i.e. the extension testing the demo store)? | **No, not as a product feature.** The arena's missions are proved by the arena's own probes (D-023). The extension may be *pointed* at a repository by hand during development, which is how it will be developed. | Keeps the two products' evidence separate, so neither can be used to prove the other. |

---

## 9. What is explicitly not in scope

| Not built | Why |
| --- | --- |
| Applying fixes to the repository | Q2 — the fix prompt is handed to the developer's own agent |
| Telemetry, crash reporting, a user account, a cloud service | §6.4 — the product is local, and a local tool that phones home is a different product |
| A hosted service, a CI action | out of scope for the MVP; the core (§5.3) is the hook point if it is ever wanted |
| Any credential storage, token vault, or secret manager | the extension reads the environment; it does not manage secrets |
| A browser driver | the extension runs the **project's** commands; artifacts are what the project produced (FR-06). It does not drive a browser. |
| The arena's missions, campaigns, probes and hunt | the arena's own; the extension does not import them |
| Model fine-tuning, a local model, an on-device model | the provider is the environment's choice, exactly as in the arena (D-046) |

---

## 10. The documents this product owns

| Document | What it is |
| --- | --- |
| **`docs/EXTENSION_SPEC.md`** | this document — the goals, the requirements, the architecture, the rules |
| **`docs/EXTENSION_PLAN.md`** | the milestones E1…E6, their tasks, their exit criteria and their proof obligations |
| `docs/DECISIONS.md` | D-055 … D-058 — the PM's four answers and the questions this document raises |
| `docs/PROGRESS.md` | the extension's progress log, alongside the arena's |
| `extension/` | the code — **not started**; the extension is queued behind the arena's remaining work (PM answer 4) |

**The arena's `docs/PRODUCT_SPEC.md` is not modified by any of this.** The extension's own spec
does not become a second source of truth for the arena.
