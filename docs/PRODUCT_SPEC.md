# BOT BOSS ARENA — Product & Engineering Specification

**Version:** 1.1 — the extension is the platform · **Supersedes:** 1.0 (the MVP) in §1–§3, §10.E
**Timeline:** 30 days (v1.0's plan, §11 — historical) · **Extension:** see `docs/EXTENSION_PLAN.md`
**Product owner:** Human PM
**Implementation team:** AI-assisted, primarily Claude Code in VS Code
**Change of scope:** D-067 (2026-11-02) — the PM's direction. §1–§3, §8 and §10.E are rewritten;
§4–§7 and §9 are the arena's and are unchanged.

---

## 0. What changed in v1.1, and why

**v1.0 described one product: the arena web app.** Its MVP was a landing page, a mission list, a
demo website, Playwright, evidence capture and a bug report.

**v1.1 describes two products with one direction between them.** The **VS Code extension is the
platform** — that is where a developer or a freelancer works, on a repository they already have,
with the test tools they already have. The **arena is the demo world, the game and the reusable
engine**: the world a player investigates, the arena the vision's gamified side needs, and the
code the extension reuses for the six statuses, the rule-vs-value distinction, the plan-confirm
gate and the report.

**The reasoning is in D-067**, which also records the two things this change does **not** do: the
extension **never drives a browser** (its evidence is what the user's own project produced), and
the repo speaks **one vocabulary** — Planner, Verifier, Executor, and the new **Impact Analyzer**.

**What did not change:** every security rule in §9, every one of the arena's nine non-negotiable
rules, the arena's own milestones M0–M7 (all signed off), and the arena's role as the place where
a defect can be **known** rather than argued about.

---

## 1. Product Vision

BOT BOSS ARENA is an **AI software-testing assistant that works inside the developer's own
repository** — a VS Code extension that reads the change, works out what it could break, proposes
the tests the project already declares, runs them **only after the developer approves them by
name**, and produces a report that says what was verified and what was not.

The **arena** — the game-inspired web app — is the same product's **demo world and engine**. It is
where a player becomes a QA Commander, picks a mission, commands AI testing agents, inspects
evidence and files a defensible bug report. It is also the code the extension reuses.

The product must not feel like a conventional analytics dashboard. It should feel like an
interactive testing arena where the user actively participates in the investigation.

However, business utility is the primary objective. Every gameplay mechanic must support real
software testing, evidence collection, issue investigation, or verification.

### Product principles

1. Evidence before claims.
2. User participation before passive observation.
3. Reliable browser execution before autonomous AI behavior.
4. A small working product before broad platform support.
5. Human approval for risky operations.
6. No fabricated test results or success metrics.
7. **The developer's own tools before ours** (v1.1) — the extension runs what the project declared,
   and refuses what it did not.
8. **One record of what happened, and it is a function of the rows** — a report is never written by
   hand.

### The developer's journey (the platform, v1.1)

1. **Connect** — the extension reads the project: its language, its framework, its package
   manager, and **the test commands it declared**.
2. **Analyze the change** — the diff, over real git, with the changed files and their numbers.
3. **Assess the impact** — what this change could break, and which tests could reach it.
4. **Plan** — propose the project's own commands, each with its reason and its risk class.
5. **Ask** — the developer approves the exact command, by name, for that exact argv and directory.
6. **Execute and verify** — run it, collect what it produced, and judge the result in **six
   statuses**: Passed, Failed, Inconclusive, Skipped, Infrastructure Failure, Not Verified.
7. **Report** — Markdown and JSON, built from the stored rows, carrying the same six statuses.

**Nothing in that list runs without a person saying yes** — that is the extension's first goal
(G1) and the arena's rule 5 in a different place.

---

## 2. Target Users

### Persona A — General users and students

Goals:
- Explore software testing through interactive missions.
- Learn how bugs occur.
- Play immediately without configuring an API key.
- Inspect evidence and understand why a test failed.

Requirements:
- A preconfigured demo website.
- No account required for the basic demo.
- Short missions with clear objectives.
- Interactive investigation and immediate feedback.

### Persona B — Software agencies and developers

Goals:
- Test websites before delivery.
- Discover bugs not covered by predefined happy paths.
- Obtain reproducible evidence.
- Repeat tests after fixes.

Requirements:
- Authorized target URL.
- Explicit test objectives and expected outcomes.
- Browser automation.
- Screenshots and execution logs.
- Reproducible bug reports.
- Ability to rerun failed tests.

B2B subscriptions, full white-label features, multi-tenant administration, and enterprise integrations are outside the initial MVP.

### Persona C: Freelancers and small agencies (v1.1, the platform's primary user)

Goals:
- Show a client that the work was **verified**, not merely written.
- Re-run the client's own test suite without setting up anything new.
- Produce a report that names what passed, what failed, and what could not be judged.

Requirements:
- It works **in the editor they already use**, with **the tools the repository already has**.
- **No account, no server, and no API key required for the scripted path.**
- The evidence is theirs: their output, their artefacts, their repository.
- The extension never touches a target the project did not point it at.

**This is the persona the extension is built for**, and the reason the extension is the platform:
the developer's repository, their test command and their report are all already there.

---

## 3. MVP Scope

### P0 — Must have

1. Landing page with Play Demo and Test My Website.
2. Interactive mission selection.
3. A demo website controlled by the project.
4. At least three predefined demo bugs.
5. Browser automation through Playwright.
6. A bounded set of browser actions.
7. An AI-assisted test planning workflow.
8. A test execution view with user decisions.
9. Evidence capture: screenshots, action logs, and errors.
10. A bug report with reproducible steps.
11. Rerun capability for a completed test.
12. Loading, empty, failure, and recovery states.
13. Basic automated tests.
14. Secure server-side handling of API credentials.
15. Local development instructions.
16. **An installable VS Code extension** — the platform (D-067): detect the project, read the
    change, assess the impact, propose the project's own commands, ask a person to approve the
    exact command by name, run it, verify the result in six statuses, and report it.
17. **The extension never drives a browser** — its evidence is what the project produced.
18. **One report builder**, shared by the panel, the export and the history: a function of the
    stored rows, with no free text in it.

### P1 — Only if P0 is stable

- User-configured test objectives.
- More test mission templates.
- Export report to JSON or Markdown *(shipped in the extension in E2)*.
- Basic saved test history.
- Limited white-label customization.
- The extension's **model** planner (E3) and the **Impact Analyzer**'s explanation (E3-T3b).

### Explicitly out of scope

- Desktop and mobile native applications.
- Arbitrary shell commands generated by an LLM.
- Unrestricted browser or network access.
- **The extension driving a browser, or taking a screenshot of its own** (D-067, `EXTENSION_SPEC.md`
  FR-06) — the extension's evidence is what the *project* produced.
- **Writing, fixing or rewriting the code under test** — the extension reads and runs; it does not
  repair.
- Auto-deploy.
- Large-scale team collaboration features.
- Production payment processing.
- Multiplayer gameplay.
- Public leaderboards.
- Full enterprise RBAC.
- Full CI/CD integrations.
- Automated security testing of a target you are not authorized to test.
- Claims of comprehensive website coverage.

---

## 4. Core User Journeys

### Journey A — Play Demo

1. Open the landing page.
2. Select Play Demo.
3. Choose a mission.
4. Read the mission objective and success criteria.
5. Enter the arena.
6. View the demo website and available AI agents.
7. Choose a suggested investigation or issue a permitted command.
8. Observe browser actions and evidence.
9. Decide whether to investigate further or verify a suspected bug.
10. View the final report.
11. Replay the mission or start another mission.

No external API key or account is required for the basic demo.

### Journey B — Test My Website

1. Open Test My Website.
2. Enter a target URL.
3. Confirm authorization to test the target.
4. Define the test objective.
5. Define expected behavior and constraints.
6. Review the proposed test plan.
7. Confirm the plan before execution.
8. Run the test in a controlled browser session.
9. Review the actions, screenshots, and detected anomalies.
10. Confirm, reject, or rerun a suspected issue.
11. Generate a reproducible report.

The initial implementation must use a conservative target allowlist and restrict access to private, loopback, link-local, and cloud metadata addresses. Validate redirects and resolved IP addresses to reduce SSRF risk.

Do not permit destructive actions, purchases, real payments, account deletion, or external form submissions by default.

**The plan is confirmed before the run, and the confirmation is a gate rather than a courtesy.** The user sees the plan — every action it will execute — and approves it before the browser opens. A plan that was not confirmed does not run. This is the boundary between the two modes: in the play mode the missions are already written and confirmed by the project; in the real mode the plan is written for *this* target and confirmed by *this* user.

**A real-mode test may read the response, not only the rendered page.** A scan looks at status codes, response headers, cookies and their flags, and the raw source — the facts that a page's visible text cannot show. What it may *show* is smaller than what it read: a cookie's value is never displayed, and a credential-bearing header keeps its name and flags while losing its value.

**The default plan is read-only.** Reading a target — its pages, its responses, its headers, its cookie flags — is what a scan is. Anything that changes state (signing in, adding to a basket, submitting a form, logging out) must be named in the plan the user confirmed, and must be justified by the objective. Destructive actions, purchases, real payments, account deletion and external form submissions stay out unless the user explicitly authorizes them and the plan says so.

---

## 5. UX and Visual Direction

### Overall style

- Dark, futuristic testing arena.
- Professional software product, not a toy game.
- High information clarity.
- Restrained neon accents.
- Distinct visual states for running, passed, failed, blocked, and needs review.
- Avoid generic dashboard layouts dominated by charts and tables.

### Main layout

#### A. Mission header

Show:
- Mission name.
- Objective.
- Current stage.
- Remaining action budget.
- Current run status.

#### B. Web World

Show the target website being tested.

For the demo, the target may be displayed in an embedded frame or another safe preview arrangement. Browser automation must run in a controlled browser context.

Do not assume that every third-party website can be embedded. If embedding is blocked, use a separate controlled browser window or a supported preview.

#### C. AI Squad

Represent each role as an interactive agent card.

**Planner**
- Proposes a sequence of tests based on the objective.

**Explorer**
- Performs permitted browser actions and explores relevant paths.

**Chaos Tester**
- Tries bounded edge cases and invalid inputs.

**Verifier**
- Checks outcomes against explicit assertions and collected evidence.

These are logical roles. They do not need to be separate autonomous agents or separate model instances in every operation.

#### D. Evidence panel

Display:
- Current browser action.
- Screenshot.
- Action history.
- Console or execution errors where available.
- Expected outcome.
- Actual outcome.
- Evidence supporting the conclusion.

#### E. Player command area

Offer meaningful decisions, for example:
- Investigate this element.
- Try an edge case.
- Inspect the previous action.
- Verify the suspected bug.
- Skip this lead.
- End the raid and generate the report.

Every option must trigger a real supported workflow or clearly explain why it is unavailable.

#### F. Final report

Include:
- Mission objective.
- Test steps.
- Pass/fail/blocked status.
- Suspected bug title.
- Severity estimate.
- Reproduction steps.
- Expected versus actual behavior.
- Evidence references.
- Confidence and verification status.
- Suggested next investigation.

Never label an issue as confirmed when evidence is insufficient.

---

## 6. Multi-Agent Workflow

Implement a controlled workflow, not an unrestricted autonomous agent swarm.

### Stage 1 — Planning

Input:
- Target URL.
- Mission objective.
- Expected behavior.
- Allowed actions.
- Execution budget.

Output:
- A structured plan.
- Ordered test steps.
- Expected assertions.
- Risk classification.

The plan is shown to the user before anything is executed, and the run does not start until the user confirms it. A plan is never confirmed on the user's behalf.

#### The plan is validated, not taken on trust

A plan may be written by a person, by a model or by a file, so it is **validated as a whole**
before it is shown and again before it runs. The validation is one place, and it answers one
question: *is this a plan the runner can run?*

**Refused** — the plan is refused, nothing runs, and the refusal is recorded:

- a step that is not one of the permitted actions, or an action carrying a field it does not have;
- an assertion of a kind nobody wrote, or one carrying a field it does not have;
- an assertion about a step the plan does not have;
- an assertion about a step that could **never** answer it — a text assertion about a step that
  navigates, a URL assertion about a step that reads. Such a plan could only ever come back
  *inconclusive*, so it is refused while it can still be fixed.

**Repaired** — the plan is made whole, and what was filled in is said:

- a step with **no risk class** is given the least its action can carry. A click may change the
  target's state whatever a plan says, so an omitted risk is only ever filled in *upwards*.

The repair is a change, and a change after the approval is a different plan from the one that was
approved. So the repair happens in the **planner**, before the plan is shown, and the runner
**refuses** a plan that is not whole rather than quietly completing it. A plan the runner had to
repair is not the plan a person said yes to.

What the validation does **not** decide is left to the gate: whether the plan was confirmed, whether
a reason is good enough, whether anything destructive is allowed. The validator says a plan is
well-formed; the gate says a plan may run.

### Stage 2 — Execution

The browser runner executes only supported actions from a validated schema.

Initial supported actions:
- Navigate to an allowed URL.
- Click a uniquely identified visible element.
- Fill an input.
- Select an option.
- Read visible text.
- Capture a screenshot.
- Wait for a supported page condition.
- Inspect allowed console or network errors.
- Read a response's status and headers.
- Read a page's source, or the excerpts around a given text.
- Read the browser's cookies and their flags.

The last three are what a security scan needs and what a mission does not: they are facts about the *response* rather than the rendered page, and they are what a hardening check — a missing header, an unflagged cookie, a reflected payload — is written against.

Reject unknown action types and invalid arguments.

Do not allow the model to produce executable JavaScript or shell commands for direct execution.

#### Evidence capture

Execution writes four things as it goes, and they are what the verification stage judges and what the
report quotes:

- the **plan record** — what the run was asked to do, the risk each step really carries, the reason
  it is there, and who confirmed the plan and when. It is written **before** the run starts, so a run
  that dies mid-way still leaves behind what it was asked to do;
- the **action log** — one line per action: what the plan did, and what came back;
- the **console log** — the messages the page printed, in the order it printed them;
- the **screenshots** — taken when the plan asks for them, and labelled with what the plan said they
  show.

Two rules decide what goes into them.

1. **What the runner typed is never written down.** The text a plan types into a field is replaced
   by a digest and a length — in the action log *and* in the plan record. The target's own words —
   the text on the page, the source it sent, the headers it answered with, the cookie flags, the
   console output — are kept, cut to a limit that says when it cut them.
2. **The store is bounded.** Evidence is capped for the store and for each run. When the cap is
   reached, the oldest run's evidence is removed first and the run that is running right now is
   removed last. Every file is written inside the store's own directory.

A screenshot the store refused is evidence that does not exist, and the run says so rather than
leaving the report pointing at a file that was never written.

After the run, the verification stage adds a fifth file: the **verification record** — the verdict
for each assertion, the classification it carries, and the reason, in words a report can quote. It
follows the same rule as the rest: the target's own words are quoted, and the plan's expectation is
written down as a length and a digest, because an assertion may name a secret on purpose.

**A refusal is a refusal.** An action the navigation guard refused — the request was not allowed to
be made — is a failure of the action, recorded as such. It is never recorded as a success that did
nothing, and never recorded as a defect of the target: it is the runner's own policy saying no.

#### When a run fails

A run fails in ways that belong to different people, and the runner must say which is which.

Every failure is judged before the run decides anything. The judgement names the kind of failure,
**whose failure it is**, the classification it carries, and whether the run may go on:

| the failure | whose it is | what it is | may the run go on |
| --- | --- | --- | --- |
| the browser, its page or its context fell over | the machinery | infrastructure failure | **no** |
| the target never answered — refused, unresolvable, or gone quiet before answering | the machinery | infrastructure failure | **no** |
| the target answered and then the page stalled | **the product** | suspected defect | yes |
| the page was there and did not have the element the action named | **the product** | suspected defect | yes |
| the navigation guard refused the URL | the guard | blocked | yes |
| the action was not one of the permitted ones | the runner | blocked | yes |
| the runner cannot tell | nobody knows | inconclusive | yes |

The split that matters is **whether the target answered**. A document that never arrived says
nothing about the page, so it is the infrastructure's failure and the run ends as
`infra_failure`. A document that arrived and then never finished loading is a fact about the
page, so it is a suspected defect — calling that the infrastructure's would excuse a shop that
hangs, which is exactly the defect the arena exists to find.

Two rules follow from the table:

1. **A failure of the machinery stops the run.** Every action after a dead browser or an
   unreachable target would fail for the same reason, and each of those failures would look like
   a defect of the product in the log. A run that keeps going after the machinery broke invents
   findings.
2. **A failure is never a confirmed defect.** The runner saw a failure; it did not prove a bug.
   Confirming one is the verification stage's work, and it is not the runner's.

The crash is detected by behaviour — is the page closed, is the browser still connected — and not
by matching an error message, because the message depends on why the browser closed and the
error class is not exported at runtime.

### Stage 3 — Exploration

The Explorer and Chaos Tester may suggest additional tests based on evidence.

New actions must:
- Stay within the authorized scope.
- Respect the remaining action budget.
- Avoid destructive operations.
- Be validated before execution.
- Require human confirmation when the action is ambiguous or risky.

### Stage 4 — Verification

Use deterministic assertions where possible.

Examples:
- Expected URL matches the actual URL.
- A required element is visible.
- A success message is present.
- A required field rejects invalid input.
- An expected record appears in the demo application's state.

An LLM may assist with semantic evaluation but must not be the only basis for critical claims.

#### What a plan expects, and who judges it

A plan states its expectations as explicitly as it states its steps, and the expectations are part of
what the user confirms. The confirmation covers the assertions as well as the actions: a user who
approved *"walk the shop and check that the total is the sum of the lines"* did not approve a plan
that checks something else, and a plan whose assertions changed after the approval is refused
before the run starts.

Each assertion is one of a fixed catalogue, validated before it is used:

| the assertion | what it compares |
| --- | --- |
| `amounts_match` | a total against a signed sum of the amounts above it |
| `text_is` | what a step read against the exact text expected |
| `text_contains` | what a step read against a fragment expected |
| `text_lacks` | what a step read against a fragment that must **not** be there |
| `amount_is` | what a step read against one amount |
| `url_is` | where the page ended up against the URL expected |
| `element_present` | that the element the step named was there |

The catalogue grows when a mission needs a new kind of assertion, and it grows in the same shape
every time: a pure comparison against what the run recorded, with no model in the loop.

**A rule and a value are not the same claim.** An assertion over the target's *own* numbers — the
total against the lines above it — is a **rule**: when it fails, the target contradicts *itself*,
and nothing outside the target has to be right for that to be a defect. An assertion over something
the *plan* wrote down is a **value**: the target may be wrong, or the plan may be. The strength of
an assertion is a property of its kind, not something the plan may declare about itself, so a plan
cannot promote its own guess into a confirmed bug.

**An assertion that could not be judged is inconclusive, never a failure.** A step the run never
reached, a read that found nothing, a page that printed no number: in each of those the assertion
has no answer. *"We could not look"* is not *"there was nothing to find"*, and it is not a failure
of the target either.

The one case where the two answers meet is decided **before** the run: an assertion about a step
that could never answer it — a text assertion about a step that navigates, a URL assertion about a
step that reads — is refused when the plan is validated, rather than allowed to come back
inconclusive forever. It is the same distinction, kept at the point where it can still be fixed.

**A plan with no assertions verifies nothing**, and says so rather than reporting a pass.

One assertion of the catalogue above is weaker than the example it comes from, and the gap is
stated rather than papered over: *"a required field rejects invalid input"* is checked on **the
page's own words** — the rejection message the page prints. The permitted actions read an element's
*text*, which for an input is empty by construction, so there is no honest way to judge the field
itself without a new permitted action, and the permitted action set is a security boundary. The
check therefore proves that the page *said* it rejected the input; it does not prove the submitted
value was rejected. Reading a field's value means a new permitted action with its own redaction
rule, and it comes back to the PM, because it moves the boundary rather than adding to it.

### Stage 5 — Reporting

Generate the report from structured execution records and evidence.

A failed browser action is not automatically a product bug. Distinguish:
- Confirmed failure.
- Suspected defect.
- Test infrastructure failure.
- Blocked test.
- Inconclusive result.

The distinction is drawn by the execution stage, which judges every failure as it happens (see
Stage 2, *When a run fails*). The report repeats that judgement and never softens it: a failure of
the machinery is reported as an infrastructure failure, and a page that answered and then stalled
is reported as a suspected defect.

The verification stage adds the other half: it turns what the run saw into a verdict, and a
**failed rule** into a confirmed failure while a **failed value** stays a suspected defect, because
only the first is the target contradicting itself (see Stage 4). A run that found nothing carries
**no classification at all** — the vocabulary above is a vocabulary of failures, and a clean run has
none of them. A verification that could not be judged is inconclusive, and is reported as such.

---

## 7. Data Model

Use a small local database for the initial implementation.

### Mission

- id
- title
- description
- objective
- targetType
- difficulty
- createdAt

### TestRun

- id
- missionId
- targetUrl
- status
- startedAt
- completedAt
- actionCount
- resultSummary

### TestStep

- id
- runId
- sequence
- agentRole
- actionType
- sanitizedActionInput
- status
- expectedOutcome
- actualOutcome
- errorMessage
- durationMs

### Evidence

- id
- runId
- stepId
- type
- relativePath
- description
- createdAt

### BugReport

- id
- runId
- title
- description
- severity
- confidence
- verificationStatus
- reproductionSteps
- expectedBehavior
- actualBehavior
- evidenceIds
- createdAt

Do not store API secrets in ordinary mission or test-run records.

Use database migrations or a documented schema initialization process. Do not silently delete existing data when changing the schema.

---

## 8. Technical Architecture

Recommended initial stack:

- Next.js with TypeScript.
- Tailwind CSS and reusable UI components.
- Playwright for browser automation.
- Zod for runtime validation.
- SQLite for local persistence.
- Vitest for unit tests.
- Playwright Test for end-to-end tests.
- A server-side LLM adapter with a configurable provider.

Before implementation, inspect the existing repository and preserve a working stack if one is already present.

### Architecture boundaries

**Frontend**
- Mission selection.
- Arena UI.
- Player commands.
- Evidence viewer.
- Report presentation.

**Application layer**
- Mission orchestration.
- Test-run lifecycle.
- Agent workflow.
- Report generation.

**Browser runner**
- Executes only validated actions.
- Enforces navigation and action limits.
- Collects screenshots and logs.
- Reports structured results.

**LLM adapter**
- Uses environment-provided credentials.
- Enforces structured output.
- Handles timeouts, errors, and malformed responses.
- Never exposes credentials to the client.

**Persistence**
- Stores runs, steps, evidence metadata, and reports.
- Keeps file paths relative to a controlled storage directory.

**Extension (v1.1)** — a second product, with its own manifest, its own `node_modules` and its own
database (D-055, D-056).
- `extension/src/core/**` — the workflow: git, project, impact, planning, execution, evidence.
- `extension/src/store/**` — the extension's **own** SQLite file. The arena's database is never
  opened here, and this database is never opened there.
- `extension/src/ui/**` — the only code that may touch the VS Code host.
- **The one boundary that is a lint rule, not a convention:** `extension/src/core/execution/executor.ts`
  is the **only** module that may spawn a process, and `no-playwright-in-extension` keeps the
  browser out of the extension entirely.
- **The reuse is deliberate:** the six statuses, the rule-vs-value distinction and the
  plan-confirm gate are **shared with the arena**, not copied. Two copies of a status machine is
  one more place for a bug to live.

Keep modules small and interfaces explicit. Avoid unnecessary microservices and premature abstractions.

---

## 9. Security and Reliability Requirements

1. Never expose API keys in browser code, logs, screenshots, or reports.
2. Never execute LLM-generated shell commands or arbitrary JavaScript.
3. Restrict browser navigation to authorized targets.
4. Protect against SSRF, redirects to blocked addresses, and private-network access.
5. Use isolated browser contexts for each run.
6. Set execution timeouts and maximum action counts.
7. Do not test real transactions or destructive operations by default.
8. Do not collect unnecessary personal information.
9. Sanitize logs and error messages.
10. Limit screenshot and artifact storage.
11. Handle failed and interrupted runs without corrupting saved records.
12. Do not invent test results when an API call or browser action fails.
13. Clearly label simulated demo results.
14. Require human approval for risky or irreversible operations.

---

## 10. Testing and Acceptance Criteria

### A. Basic product

- The app starts using documented commands.
- The landing page loads without console errors.
- A user can enter the demo flow without configuring a model API key.
- Every visible primary button works.
- Loading, empty, error, and completed states are present.

### B. Browser runner

- Can navigate to the controlled demo website.
- Can click and fill supported elements.
- Can capture screenshots and action logs.
- Rejects unsupported action types.
- Stops at the configured action limit.
- Rejects disallowed target URLs and blocked network destinations.
- Handles timeouts and browser failures cleanly.

### C. Bug detection

- The demo contains at least three reproducible defects or deliberately failing assertions.
- Each demo defect has a known expected result.
- The system records the actual result.
- A report contains reproduction steps and evidence.
- A failed test is not automatically classified as a confirmed bug.
- An assertion the runner could not judge is inconclusive, not a failure.
- An invalid plan is refused before anything runs, and the refusal is recorded.
- Rerunning a test produces a new run record.

### D. User experience

- Users can select a mission.
- Users can make at least one meaningful testing decision during a raid.
- Users can inspect evidence before finalizing a report.
- The experience does not require users to watch a passive dashboard throughout the test.

### E. Delivery quality

- Unit tests pass.
- Critical integration tests pass.
- Core end-to-end flow passes.
- No known critical security issues remain.
- Setup and troubleshooting instructions are documented.
- All known limitations are reported honestly.

### F. The extension (v1.1)

- It detects the project and the commands the project itself declared.
- It reads a change over **real git**, and the numbers it reports are the numbers git reported.
- It refuses a command the project did not declare, and says why.
- **Nothing runs without a named person's approval** of the exact argv and working directory.
- An approval for one command cannot be spent on another (the digest binds it).
- A command that would leave the workspace is refused.
- It collects the project's own artefacts, and **never** takes a screenshot itself.
- Every one of the **six statuses** is reachable and provable; a check that never ran reads **Not
  Verified**, never Passed.
- The report is **a function of the stored rows**; the panel, the Markdown and the JSON export say
  the same thing.
- The migrations are versioned and **never destructive**; a destructive one is refused when it is
  applied.
- It ships as one `.vsix` with **no credential** in it.

Do not claim a criterion passes without actual test evidence.

---

## 11. 30-Day Development Plan

### Days 1–3: Repository and foundation

- Inspect environment and repository.
- Document the proposed architecture.
- Create project instructions and implementation plan.
- Set up the app, linting, formatting, and testing.
- Confirm the app starts successfully.

**Gate:** The project runs locally and the architecture is approved.

### Days 4–7: Demo world and missions

- Build the landing page.
- Create the controlled demo website.
- Add three reproducible demo defects.
- Build mission selection and the initial arena layout.
- Add a basic test for each demo defect.

**Gate:** A user can open a mission and reproduce a known defect manually.

### Days 8–12: Browser automation

- Integrate Playwright.
- Build the bounded browser action schema.
- Implement action execution, screenshots, and logs.
- Add timeouts and navigation restrictions.
- Test failure and recovery paths.

**Gate:** The browser runner completes a predefined mission and records evidence.

### Days 13–17: AI testing workflow

- Implement the LLM adapter.
- Create the Planner workflow.
- Generate validated test plans.
- Add Explorer and Chaos Tester suggestions.
- Implement Verifier assertions.
- Add structured error handling.

**Gate:** AI-assisted tests can run against the demo without bypassing the action policy.

### Days 18–22: Interactive gameplay

- Build the Squad panel.
- Add player decisions.
- Show the current action and evidence.
- Add investigation and verification flows.
- Add raid progress and completion states.

**Gate:** The player actively influences the testing process.

### Days 23–26: Reports and persistence

- Add the database schema.
- Save runs, steps, and evidence metadata.
- Generate reproducible bug reports.
- Implement reruns.
- Test report accuracy.

**Gate:** A completed mission produces a report that another developer can follow.

### Days 27–30: Stabilization and user testing

- Run the automated test suite.
- Fix critical bugs.
- Test setup from a clean environment.
- Test with several users.
- Document limitations.
- Prepare a short product demo.

**Gate:** The complete demo flow works reliably and the project is ready for supervised pilot testing.

If the schedule slips, prioritize the controlled demo, reliable browser execution, evidence, and reports. Cut advanced gameplay and arbitrary website support before cutting reliability.

---

## 12. PM Operating Rules for Claude

At the start of each task:

1. Read this specification and all relevant project instructions.
2. Inspect the current repository and git status.
3. Identify the current milestone and unfinished acceptance criteria.
4. Propose a small implementation plan.
5. Implement only the agreed scope.
6. Run relevant tests and inspect their actual output.
7. Fix regressions introduced by the change.
8. Update documentation and the project task list.
9. Report changed files, commands executed, test results, limitations, and the next recommended task.

Do not:
- Rewrite the whole project without approval.
- Change the technology stack without approval.
- Remove working features to make a failing test pass.
- Disable tests or security controls to achieve a green result.
- Claim success without verifying it.
- Add unrequested dependencies or expensive services without explaining the trade-off.
- Perform destructive operations without confirmation.

For a change that affects architecture, security, database migrations, credentials, external services, or production deployment, present the plan and wait for approval.

### Required completion report

Every task must end with:

- **Implemented:** What changed.
- **Files changed:** Relevant paths.
- **Verification:** Exact tests and commands run.
- **Results:** Passes, failures, and skipped checks.
- **Known limitations:** What remains incomplete.
- **Risks:** Any concern requiring PM attention.
- **Next step:** The smallest logical task.

---

## 13. Definition of Done

The MVP is done only when:

1. The app can be started from the documented setup.
2. The demo is playable without an external LLM API key.
3. A user can control at least one testing decision.
4. Browser automation runs a real test against the controlled demo website.
5. Evidence is collected from actual execution.
6. The final report reflects the actual test result.
7. At least three demo defects or failing assertions can be reproduced.
8. The critical automated tests pass.
9. The target authorization and browser restrictions are enforced.
10. The known limitations and setup instructions are documented.

**Final product principle:** Make the testing process feel like a game, but make every reported bug defensible with evidence.

---

## 14. Definition of Done for the platform (v1.1)

The **extension** — the platform — is done only when:

1. It installs from one `.vsix` into a clean VS Code, and the archive is **proved by reading it
   back** (D-065) — five entries, no sources, no tooling credential.
2. It runs **the project's own declared test command**, and refuses a command the project did not
   declare.
3. **Nothing runs without a named person's approval** of that exact argv and working directory
   (G1), and the refusal is recorded with its reason.
4. It **never drives a browser** (FR-06), and the lint rule says so.
5. The result is judged in the **six statuses**, and a check that never ran reads **Not Verified**,
   never Passed.
6. The evidence is **what the project produced** — exit code, stdout, stderr, duration, and the
   artefacts the project's own configuration names.
7. The records live in the extension's **own** database, with **versioned, never-destructive**
   migrations.
8. The report is **a function of the stored rows** — the panel, the Markdown export and the JSON
   export are the same builder, and the builder contains **no free text**.
9. Every guard is **proved to fail** when the thing it guards is broken, in a throwaway worktree
   (rule 9, D-047's method).
10. The known limitations are documented honestly.

**And the arena, which is the demo world and the engine, stays true:** its own suite is green, its
security rules are enforced, its five defects are still reproducible by hand, and it still works
with no LLM key.