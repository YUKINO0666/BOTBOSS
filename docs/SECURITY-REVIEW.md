# BOT BOSS ARENA — Security self-review (spec §9)

**M6-T3**, and **re-read after M8** — a per-item review of **all fourteen** requirements in
[`docs/PRODUCT_SPEC.md`](PRODUCT_SPEC.md) §9, with the evidence for each — plus **the room's own
surface** (§15), because M8 opened the arena to the internet and that created a surface §9 does
not itemise.

**Date:** 2026-10-29 · **Re-read:** 2026-11-06 (M8) · **Reviewer:** the agent that built it, against the PM's approved plan
**Rule observed:** every claim below is a **file and a line**, or a **test that was run**. Nothing
here is asserted from memory. Where a requirement is only *partly* covered, it says so.

---

## How to read the verdicts

| Verdict | Meaning |
| --- | --- |
| ✅ **Proved** | there is a guard in the code **and** a test that fails when the guard is broken |
| 🟡 **Partly** | the guard exists and is tested, but something in the requirement is **not** covered — the gap is named |
| ⬜ **Open** | not implemented; named as a gap |

**The three ways a requirement is proved here:**

1. **A unit test** that fails when the guard is broken.
2. **A mutation proof** — the guard is broken on purpose in a throwaway worktree and the suite is
   shown going **red** (rule 9). The scripts are in `tools/proofs/`.
3. **An end-to-end test** against a real browser and the real demo store.

**A requirement that only has a code pointer is not proved.** Where that is all there is, the
verdict says so.

---

## 1 · Never expose API keys in browser code, logs, screenshots, or reports

**The guards.**

| Where | Guard |
| --- | --- |
| the browser bundle | `eslint.config.mjs` — `NO_LLM` forbids `@/llm` (and `@/llm/*`) in `src/app/**` **and** in `src/domain/**`. Only `src/runner/**` may import the adapter that holds the key. |
| the tool's own credential file | `eslint.config.mjs` — `NO_TOOLING_SECRETS` forbids reading `**/.claude/settings.json` everywhere under `src/` (D-006, D-031). `tools/check-settings.mjs` reports that file's *shape* without printing a value. |
| the model's own answer | `src/llm/redact.ts` — `redactSecrets`, `redactCredentialShaped`, `redactAnswer`. Three defences: the exact secret given, the credential **shapes** it has never seen (`sk-ant-…`, `x-api-key: …`, `Authorization: Bearer …`), and any string shorter than **four** characters. |
| an error message | `src/llm/redact.ts` — `errorMessage()` (line 131). This exists because the SDK puts an HTTP error's **response body** into `APIError.message`, so a body quoting the key is exactly how a key reaches a log. |
| the evidence | `src/domain/evidence/secret-scan.ts` — `scanPlaces()` (line 101) is the policy; `src/runner/evidence/secret-scan.ts` — `scanRunEvidence()` (line 81) is the disk. After a run, the action log, the console log, the plan record, the verification report and every screenshot's **bytes and name** are looked for the credentials the arena holds. A finding says **which** secret and **where** — never the secret. |
| a response's cookie | `src/domain/actions/response-evidence.ts` — `REDACTED_HEADERS` (line 122) keeps `set-cookie`'s name and flags and loses its value. |
| the report | `src/domain/reports/build-report.ts` — `buildRunReport()` (line 98) writes **no free text**; every sentence is looked up by a word the records hold, so a secret cannot be smuggled into prose. |

**The proofs.** `tests/unit/llm-redact.test.ts` · `tests/unit/secret-scan.test.ts` ·
`tests/unit/secret-leak-scan.test.ts` · `tests/unit/check-settings.test.ts`.
**Mutation proof:** `tools/proofs/m3-t5-t7-mutation-proof.py` covers
`src/llm/redact.ts`, `src/domain/evidence/secret-scan.ts` and
`src/runner/evidence/secret-scan.ts`.

> **The history worth keeping.** M3-T1's audit found that the "scrubbed a token out of the base
> URL" test had been passing on a string that was **never there** — the SDK's connection error
> never contains the base URL, so a proxy's token in the base URL's *query string* could reach the
> message the arena shows a person. The scrubber now replaces credentials **inside** a URL secret
> as well. No test was weakened; the five that could not fail were made stricter.

**Verdict: ✅ Proved.**

---

## 2 · Never execute LLM-generated shell commands or arbitrary JavaScript

**The guards.**

| Where | Guard |
| --- | --- |
| the action set | `src/domain/actions/action-schema.ts` — **eleven** permitted actions (`navigate`, `click`, `fill`, `select`, `read_text`, `screenshot`, `wait_for`, `read_console`, `read_response`, `read_source`, `read_cookies`), each a **Zod `.strict()`** schema, so no payload can ride along with an otherwise-valid action. Unknown action types are rejected. |
| the executor | `src/runner/executor/executor.ts` — it executes an action **only** after the schema has validated it. There is no `evaluate()`, no `addScriptTag`, no `page.evaluate` of model text. |
| the model's output | `src/llm/plan-schema.ts` and `src/domain/plans/plan-schema.ts` — the answer is **flat** and **strict**. A step with a field its action does not have, a step with no reason, a `destructive` step, a **click called `read`**, and a check about a step that could never answer it are all **refused**. |
| the whole application | `grep -rn "child_process\|execSync\|execFile\|spawn(" src/` — **no matches**. The application cannot run a shell command, from a model or from a user. |

**The proofs.** `tests/unit/action-schema.test.ts` · `tests/unit/action-policy.test.ts` ·
`tests/unit/step-authorisation.test.ts` · `tests/unit/executor.test.ts` ·
`tests/unit/llm-plan-schema.test.ts` · `tests/unit/plan-schema.test.ts`.
**Mutation proof:** `tools/proofs/m3-t5-t7-mutation-proof.py` covers `src/runner/executor/executor.ts`
and both plan schemas.

**Verdict: ✅ Proved.**

---

## 3 · Restrict browser navigation to authorized targets

**The guards.** A target **declares** the addresses it lives at and the paths of itself a run may
touch — `src/runner/target/target-url.ts:31` (`DEMO_TARGET`) is the declaration. The policy is
pure and lives in `src/domain/targets/`:

| Guard | Where |
| --- | --- |
| the URL's shape | `src/domain/targets/target-guard.ts:81` — `checkUrlShape()` |
| the path | `src/domain/targets/target-guard.ts:182` — `checkPath()`; `src/domain/targets/allowlist.ts:86` — `isAllowedPath()`, and `isAllowedDemoPath()` (line 106) for the demo's own list |
| the resolved address | `src/domain/targets/target-guard.ts:115` — `checkResolvedAddresses()`; `:151` — `checkPublicAddresses()` |
| the enforcement | `src/runner/target/target-url.ts:65` — `validateTargetUrl()` |

**The proof.** `tests/unit/target-guard.test.ts` · `tests/unit/address-range.test.ts` ·
`tests/unit/target-pages.test.ts`. The demo store is reachable because it **declared**
`127.0.0.1` — not because loopback is allowed; `127.0.0.2` is **refused** (D-029, approved by the
PM).

**Verdict: ✅ Proved.**

---

## 4 · Protect against SSRF, redirects to blocked addresses, and private-network access

**The guards.**

| Guard | Where |
| --- | --- |
| the DNS lookup | `src/runner/target/target-url.ts:44` — `resolveHost()` |
| the address classes | `src/domain/targets/address-range.ts:117` — `classifyAddress()` returns one of loopback / private / link-local / CGNAT / cloud-metadata; the cloud metadata addresses are **named individually** (line 113) |
| the redirect chain | `src/domain/targets/target-guard.ts:238` — `judgeRedirectChain()`; every hop is **re-validated**, and a hop that leaves the target is **never fetched** |
| fail closed | the guard refuses when it cannot decide — it never guesses |

**The distinction that makes this right (D-033, approved by the PM).** A `navigate` is
**prevented**: the chain is resolved before the browser moves. A redirect the *page* caused by
itself can only be **noticed** — Playwright calls a route handler only for the first URL of a
chain, so the browser follows the rest itself. `route.fetch()` + `route.fulfill()` is **not** used
for the guard, because it drops `set-cookie` and the demo store's session cookie is the whole
reason a signed-in run sees a signed-in page.

**The proofs.** `tests/unit/target-guard.test.ts` · `tests/unit/address-range.test.ts` ·
`tests/unit/plan-runner-browser.test.ts` (a real browser against the real store).

**Verdict: ✅ Proved.**

---

## 5 · Use isolated browser contexts for each run

**The guards.** The rule is pure — `src/domain/runs/isolation.ts` — and the enforcement is
`src/runner/browser/run-context.ts`: `observeContext()` (line 48) checks the context is **empty**
before the run gets it, and `RunBrowser` (line 105) holds the context so **one run owns exactly
one context** (D-032, approved by the PM).

**The proofs.** `tests/unit/isolation.test.ts` · `tests/unit/run-context.test.ts` ·
`tests/unit/run-context-isolation.test.ts` (a real browser) · `tests/unit/orchestrator-browser.test.ts`.

**Verdict: ✅ Proved.**

---

## 6 · Set execution timeouts and maximum action counts

**The guards.** The policy is pure — `src/domain/runs/budget.ts` (`BudgetDecision`, line 77;
`budget_exhausted`, line 53) — and the enforcement is `src/runner/plan/plan-runner.ts`, which
checks the budget **before each action**, so a plan longer than the budget runs exactly as far as
the budget allows. The wall clock reaches **inside** an action that has already started: the
remaining time is a **cap** on the action's own timeout, and a cap may only ever **tighten** it —
`capTimeout()` in `src/domain/actions/action-timeouts.ts:65` (D-034, approved by the PM).

**The rule that matters.** A run that stopped short is `inconclusive`, **never** `completed` — the
plan did not finish, so the mission was not checked.

**The proofs.** `tests/unit/budget.test.ts` · `tests/unit/plan-runner.test.ts` ·
`tests/unit/plan-runner-browser.test.ts` (a budget of 3 stops a 10-action plan, against a real
Chromium).

**Verdict: ✅ Proved.**

---

## 7 · Do not test real transactions or destructive operations by default

**The guards.**

| Where | Guard |
| --- | --- |
| the gate | `src/domain/plans/plan-gate.ts:79` — `judgePlan()`. Its refusals include `RISK_TOO_LOW` (line 51) and `DESTRUCTIVE_NOT_AUTHORISED` (line 55) — a `destructive` step that is not authorised is refused **before a browser is opened**. |
| the read-only default | enforced at **both** ends: the gate asks *"may this plan run?"* before a browser is opened, and the runner asks *"may this step change the target?"* before each action (D-051, approved by the PM). |
| the risk floor | a step with no risk class is repaired **upwards** to the least its action can carry — a click can never be quietly downgraded to a read. |
| the demo's scope | `src/domain/targets/allowlist.ts:106` — `isAllowedDemoPath()`. `/__test__/reset` is **not** in it (D-024): a test run may never navigate to a reset endpoint. |

**The trade-off the PM chose (D-038).** `/cart/add`, `/cart/update`, `/cart/remove` and
`/cart/promo` **are** in the demo's allowed paths — the PM chose the whole basket over
`/cart/add` alone — but each is reachable only through a `click`, whose risk floor is `write`, so
a plan that reaches one must say why and must carry a confirmation bound to a digest of the exact
plan.

**The proofs.** `tests/unit/plan-gate.test.ts` · `tests/unit/step-authorisation.test.ts` ·
`tests/unit/plan-schema.test.ts` · `tests/unit/demo-reset-route.test.ts`.

**Verdict: ✅ Proved** — with the honest note that the demo store's basket and promo code are
**one per visitor** (D-079, M8-T3): a run that fills the basket changes **that person's** basket,
not anybody else's. The **reset hook is still global** — it clears every visitor's shop — and the
button says so, in English and Thai, because a button that quietly clears other people's shops is
a button that lies.

---

## 8 · Do not collect unnecessary personal information

**The guards.**

| Where | Guard |
| --- | --- |
| the typed text | D-036 — what the runner typed is replaced by a **length and a 16-hex digest**. It is never written down at all. |
| a field's value | D-042, approved by the PM (option **A**) — the permitted actions read an element's *text*, which for an `<input>` is empty by construction. Reading the *value* would let a run read the password it had just typed, so it is **not** a permitted action. |
| a cookie's value | `src/domain/actions/response-evidence.ts` — a cookie's value is replaced by a digest; `set-cookie` keeps its name and flags and loses its value. |
| a check's expected text | the report never carries a check's expected text — only a **length and a digest** — because a check may name a secret on purpose (*"the page must not contain the password I just typed"*). |
| the player's notes | the detective's board is the player's own and lives in the **browser**, never in the database. |

**The proofs.** `tests/unit/response-evidence.test.ts` · `tests/unit/action-log.test.ts` ·
`tests/unit/plan-record.test.ts` · `tests/unit/secret-leak-scan.test.ts`.
**Mutation proof:** `tools/proofs/m3-t5-t7-mutation-proof.py` covers `src/domain/evidence/action-log.ts`
and `src/domain/evidence/plan-record.ts`.

**Verdict: ✅ Proved.**

---

## 9 · Sanitize logs and error messages

**The guards.** `src/llm/redact.ts` — `errorMessage()` (line 131) scrubs the secret it was given,
the credential shapes it knows, and anything shorter than four characters. The **evidence store**
is the other half: `src/domain/evidence/secret-scan.ts` reads the evidence back and looks for the
arena's own credentials (D-050).

**The rule that is easy to get wrong.** A scan that **could not be done** says so (`ok: false`) and
never tells a reader *"nothing was found"*. A string shorter than four characters is **refused**.

**The proofs.** `tests/unit/llm-redact.test.ts` · `tests/unit/secret-scan.test.ts` ·
`tests/unit/secret-leak-scan.test.ts`.
**Mutation proof:** `tools/proofs/m3-t5-t7-mutation-proof.py` covers all three of those modules.

**Verdict: ✅ Proved.**

---

## 10 · Limit screenshot and artifact storage

**The guards.** `src/domain/evidence/evidence-policy.ts` — the PM's numbers: **100 MB for the whole
store** (line 57) and **10 MB for one run** (line 58), so the disk cannot fill up however many
runs happen, and one greedy run cannot push every other run's evidence out. When the cap is
reached, the **oldest** run's evidence goes first and the run that is **running right now** goes
last. Every path is sanitised **and** checked against the store's root, so a name cannot walk out
of it.

**A screenshot the store refused is reported as `saveRefused`** — evidence that does not exist is
never reported as evidence.

**The proofs.** `tests/unit/evidence-policy.test.ts` · `tests/unit/evidence-store.test.ts` ·
`tests/unit/evidence-run.test.ts` · `tests/unit/evidence-names.test.ts`.

**Verdict: ✅ Proved.**

---

## 11 · Handle failed and interrupted runs without corrupting saved records

**The guards.** `src/db/database.ts` — `PRAGMA journal_mode = WAL` (line 77, so a reader is never
stopped dead by a writer) and `transaction()` (line 122) wraps the whole write. The migrations are
**versioned** and **never destructive**: a migration that would `DROP`, `DELETE` or `TRUNCATE` is
**refused when it is applied**, not when it is written, and `src/db/migrations.ts` has no SQLite
import and no I/O.

**The proof — and it is the strongest one in this document.**
`tests/unit/interrupted-run.test.ts` **SIGKILLs a child node process** mid-transaction and then
reopens the database: the earlier run's row is intact, the killed transaction's row is absent, and
the database still accepts writes.

**Mutation proof.** `tools/proofs/m5-mutation-proof.py` covers `src/db/database.ts`,
`src/db/migrations.ts` and the repositories — **36 mutations, 36 red**, and the audit found a
**wrong lever** (removing `PRAGMA foreign_keys = ON` did not disable foreign keys, because
`node:sqlite` enables them **by default** — the constraint is the `REFERENCES` clause) and a
**missing test** (a write that failed was reported as one that had succeeded).

**Verdict: ✅ Proved.**

---

## 12 · Do not invent test results when an API call or browser action fails

**The guards.**

| Where | Guard |
| --- | --- |
| whose failure is it | `src/domain/runs/failure.ts:147` — `judgeFailure()`. A browser that fell over and a target that never answered are the **infrastructure's** (`infra_failure`) and the plan stops; a target that **answered** and then stalled is the **product's** (`suspected_defect`) and the plan goes on. The crash is detected **behaviourally** (`page.isClosed()`, `browser.isConnected()`), never by matching Playwright's error text. |
| a check that could not be judged | `src/domain/verification/verifier.ts` — a check that could not be judged is **`inconclusive`, never `fail`**. |
| a run that found nothing | `src/domain/verification/result-classification.ts:112` — `classifyOutcome()` **refuses** to classify a run whose assertions passed (`NoFailureToClassifyError`, line 95). A run that found nothing carries **no classification at all**. |
| a finding never established | `result-classification.ts:191` — `isReportableFailure()`: only `confirmed_failure` and `suspected_defect` are things a `bug_reports` row can be about. `inconclusive`, `blocked` and `infrastructure_failure` say that **nothing was established**. |
| a refused navigation | D-040 — an action that caused a refused navigation is `failed` with the code `BLOCKED`. Before this, a click whose form post the guard refused was written down as `ok` — **a success that did nothing**, which is worse than a failure. |

**The proofs.** `tests/unit/failure.test.ts` · `tests/unit/failure-run.test.ts` ·
`tests/unit/verifier.test.ts` · `tests/unit/result-classification.test.ts` ·
`tests/unit/executor.test.ts`.
**Mutation proof:** `tools/proofs/m3-t5-t7-mutation-proof.py` covers
`src/domain/verification/verifier.ts` and `src/runner/executor/executor.ts`.

**Verdict: ✅ Proved.**

---

## 13 · Clearly label simulated demo results

**The guards.** Every run carries `plannerMode: 'llm' | 'scripted'` — stored
(`src/db/repositories/runs.ts:55`, read back at `:132`), put in the report
(`src/domain/reports/build-report.ts:115`) and shown in the UI.

**The rule that gives the label its value (rule 8).** The planner is chosen **once**, from the
environment, in `src/runner/orchestrator/planner-factory.ts`: no provider → the **scripted**
planner; a provider → the **model** planner. A model path that cannot produce a plan **refuses**
(`NO_MODEL`) and **never quietly produces the scripted plan and calls itself `llm`** — a label
that can lie is worth nothing. An operator who wants the scripted path says so:
`BOT_BOSS_LLM_PROVIDER=none`.

**The proofs.** `tests/unit/planner-factory.test.ts` · `tests/unit/planner.test.ts` ·
`tests/unit/llm-model-planner.test.ts` · `tests/unit/report-builder.test.ts` ·
`tests/unit/db-repositories.test.ts`.
**Mutation proof:** `tools/proofs/m4-mutation-proof.py` covers
`src/domain/reports/build-report.ts` and the repositories; `tools/proofs/m3-t4-mutation-proof.py`
covers the suggestion path's twin of this rule.

**Verdict: ✅ Proved.**

---

## 14 · Require human approval for risky or irreversible operations

**The guards.**

| Where | Guard |
| --- | --- |
| the gate | `src/domain/plans/plan-gate.ts:79` — `judgePlan()`. Its refusals: `NOT_CONFIRMED` (line 49), `PLAN_CHANGED` (line 51), `RISK_TOO_LOW` (line 53), `MISSING_REASON` (line 55), `DESTRUCTIVE_NOT_AUTHORISED` (line 57). **The gate is judged before a browser is opened**, so a plan that was not confirmed, that changed after it was confirmed, that calls a click read-only, that gives no reason, or that is not authorised to be destructive **never touches the target at all**. |
| the binding | `src/domain/plans/plan.ts:243` — `planDigest()`; `plan.ts:261` — `confirmPlan()`. The confirmation carries the **digest** of the exact plan, so a plan that changed after approval is `PLAN_CHANGED`. |
| who approved | `confirmPlan(plan, by, at, fingerprint)` — the approval is **by name**. |
| the server keeps the plan | D-044, approved by the PM — `POST /api/runs` (`src/app/api/runs/route.ts`) has two actions: `prepare` returns the plan **as shown to a person** and **nothing runs**; `confirm` runs it. The request body is **strict** and a `confirm` carrying a `plan` is **refused** (route line 236), so a client cannot send a plan *and* the digest and have the approval be a formality. |
| the record | the plan is written down **before** the run starts, as `plan.json` in the evidence store (`src/domain/evidence/plan-record.ts`) — so even a refused run leaves a record, and the typed text is in it as a length and a digest, never as itself. |

**The proofs.** `tests/unit/plan-gate.test.ts` · `tests/unit/plan-record.test.ts` ·
`tests/unit/runs-route.test.ts` · `tests/unit/arena-runs.test.ts` · `tests/unit/run-bind.test.ts`.
**Mutation proof:** `tools/proofs/m5-mutation-proof.py` covers
`src/runner/orchestrator/arena-runs.ts`.

**Verdict: ✅ Proved.**

---

## 15 · The room's own surface (M8) — added because §9 does not itemise it

**Why this section is here at all.** The fourteen above are **spec §9**, and §9 is unchanged. But
M8 opened the arena to the internet (D-071, **approved** by the PM on 2026-11-06), and that created
a surface §9 does not describe: a **password**, a **session**, a **sign-in door**, **rows belonging
to people**, and a **shop with mutable state**. A review that stopped at the fourteen would be a
review of the old arena — the one-operator, loopback-only tool. So this is a **fifteenth item,
added by this review and not by the spec**, and it is written to the same standard: every claim is a
file and a line, or a test that was run.

**The surface, and what guards it.**

| Where | Guard |
| --- | --- |
| the password | `src/domain/people/account.ts:89` — `hashPassword()` is `scrypt` (`node:crypto`, **no new dependency**), with a per-account salt (`newSalt()`, line 78) and `timingSafeEqual` for the comparison (`verifyPassword()`, line 102). The password is **never stored**, only its hash — so it cannot be recovered, and the sign-in page says so. |
| the session | `src/runner/http/session.ts:43` — `signSession()` produces `bba1.<personId>.<expiresAt>.<HMAC>`; `verifySession()` (line 55) checks the **signature before the expiry**, so a tampered cookie is reported as tampered and not as "signed out". The cookie (`sessionCookieHeader()`, line 85) is `HttpOnly`, `SameSite=Strict`, `Path=/`, and **`Secure` whenever the request arrived over https** (or the configured public origin is https — `isSecureRequest()`, `src/runner/http/deployment.ts:192`). A cookie that appears **twice** is refused, not resolved (`readSessionCookie()`, line 115) — two answers to one question is no answer. |
| who is calling | `src/runner/http/person.ts:72` — `personForCookie()` asks the cookie **once**; `src/app/_lib/caller.ts:35` is the one reader the pages use, and `src/app/_lib/scope.ts:33` is the one that turns it into a scope. A second copy of "who is calling" is a second answer, so there is one. |
| the door | `src/app/api/session/route.ts` — rate-limited (`src/runner/http/rate-limit.ts:73` — `checkRateLimit()`), and a wrong password says **the same thing** as a name that is not there, so the route is not a list of who is in the room. The request body is **strict**: a sign-in carrying `isAdmin` is refused. |
| the gate in front of the pages | `src/proxy.ts:66` — `proxy()`. It is a `proxy.ts` and not a `middleware.ts` because the door needs `node:crypto`, and `middleware.ts` runs on the Edge runtime (D-074). |
| the deployment's own refusals | `src/runner/http/deployment.ts:79` — `readDeployment()`. A room with **no session secret cannot be read at all** (line 96: *"a room whose sessions are signed with a guessable key is not a room"*) — and a deployment that cannot be read is treated as **a room with no key**, so `src/proxy.ts:137` (`readConfig()`) refuses to let anybody in: every request is sent to the sign-in page, which says the key is missing and what to set. The **wildcard bind address is refused** (line 87 — D-025 **amended**, not dropped), an empty bind host is refused, and a public origin that is not an `http`/`https` URL is refused. |
| the rows | `src/domain/people/scope.ts:38` — the scope is a **value** (`{ personId, includesUnowned }`), not an id: *"mine"* has two answers (D-076). `src/db/scope.ts:40` — `personPredicate()` is the **one** place that builds the SQL predicate, and the scope is a **required argument** in `src/db/**`, so a read that forgets whose rows it wants **does not compile**. `scopeOwns()` (line 116) asks the same question of a **value** rather than of a row, so the two layers cannot disagree — and all three spellings of *nobody* (`undefined`, `NULL`, `''`) mean the same thing. |
| the world | `src/domain/shop/world.ts:44` — the world's name is a **uuid v4** and only that (`isWorldName()`, line 63). It is a **capability**: whoever holds it can read that shop's basket, its accounts and its orders, so it is held in the arena's **process memory** (`src/runner/orchestrator/shop-worlds.ts`, `WORLD_TTL_MS` = one hour) and **never** reaches the plan, the evidence, the report, the URL, the database or the client. A client's own `world` cookie is **replaced** by the one the arena holds (D-079) — a client cannot choose which shop it walks into. |
| the shop's window | `src/domain/shop/store-paths.ts:159` — `judgeStorePath()` publishes a **closed list**; the store's back door (`SHOP_PRIVATE_NAMESPACE`, line 80) has **two locks** — the list and the namespace — and they are **told apart**, because two layers that cannot be told apart are one layer that cannot be proved. The back door's own reason (`BACK_DOOR_REASON`, line 93) stays on the server, and the visitor gets the same *not found* any unpublished path gets. |
| what the window carries | `src/runner/shop/shop-proxy.ts:92` — `proxyShopRequest()` **strips** `X-Demo-Reset` (D-024), **does not carry** the arena's session cookie to the shop (a credential), and rewrites the links and the `Location` header to `/shop/…`. The arena serves the shop's pages **from its own origin**; the browser never learns the store's address. The **runner still drives the store directly**, and the navigation guard is unchanged. |
| the screens | `src/runner/orchestrator/run-ownership.ts:47` — `scopeOwnsRun()`: the **live registry** while a run is in flight, the **rows** once it is over, handed over with **no gap** (the row is written before the live entry is released). A request that names somebody else's screen finds **nothing there** — a 404, not an empty panel dressed up as *"nothing happened"*. |
| the picture | `src/app/api/evidence/screenshot/route.ts:94` — `createScreenshotHandler()` asks **whose run** it is and refuses a stranger at the door (**403**) **before the store is opened**; the owner gets the store's own *"not in the store"* (**404**). The difference between the two answers is the proof. |
| the board | `src/domain/campaign/board-store.ts` — the board is the **player's own notes in the browser**, never a row (D-052). Its key is `bot-boss-arena:board:<personId>:<campaignId>` (D-088) — **both parts URI-encoded**, so a `:` inside a part cannot make two pairs name one key — and **nobody** (the empty id) is given no board at all, or two people signed out on one machine would share one. The board that existed before the key changed is **adopted**, never deleted, and never written to again. |
| the 404 | `src/domain/arena/not-found.ts` — the room's "nothing here" page answers for a **path**, a **mission**, a **hunt** and a **run**, and it **cannot tell them apart** (`notFound()` and the proxy's rewrite both land on it). That is the design: a *different* answer for a hunt would tell a stranger that the hunt **exists**, so there is **one** answer, and it says **nothing about existence and nothing about ownership** (D-091). `NOT_FOUND_RULES` names the eight phrases the copy may not carry — four that name a kind the id might not be, four that say whose the thing was — and `NOT_FOUND_REQUIREMENTS` the two it must (the *"not a temporary outage"* reassurance, in both languages). `src/app/not-found.tsx` renders the domain's words and **adds none of its own**. |

**The proofs.** `tests/unit/m8-deployment.test.ts` · `tests/unit/m8-account.test.ts` ·
`tests/unit/m8-session.test.ts` · `tests/unit/m8-rate-limit.test.ts` ·
`tests/unit/m8-person.test.ts` · `tests/unit/m8-scope.test.ts` · `tests/unit/m8-world.test.ts` ·
`tests/unit/m8-store-paths.test.ts` · `tests/unit/m8-shop-proxy.test.ts` ·
`tests/unit/m8-run-ownership.test.ts` · `tests/unit/arena-read-routes.test.ts` ·
`tests/unit/m8-forgotten-password.test.ts` · `tests/unit/m8-board-store.test.ts` ·
`tests/unit/m8-not-found.test.ts` · `e2e/session.spec.ts` · `e2e/two-people.spec.ts` ·
`e2e/board.spec.ts` · `e2e/not-found.spec.ts`.

**The mutation proof.** `tools/proofs/m8-mutation-proof.py` — **102 mutations, 102 red**, and **no
test weakened**: **32** for T1 (the identity), **22** for T2 (the rows are scoped), **12** for T3
(the shop is per session), **15** for T4 (the room is open), **11** for T5 (the pages are per
person), **7** for the board (D-088) and the hunt report's own sentence (D-089), and **3** for
the 404 (D-091). The whole
milestone's proof is in one script, it runs in a **throwaway git worktree**, it
breaks **one guard at a time**, and it restores each file **from the bytes it read at the start** —
so the checkout is never modified. The table and the red output are in `docs/PROGRESS.md`.

**Verdict: ✅ Proved** — with the honest notes below, which are the limit of what this section
claims.

### What this section does **not** claim

- **The deployment is outside the repository.** The arena's own reverse proxy, TLS, the hostname and
  the room's operator are **not** in this repo and were **not** reviewed. What is reviewed is the
  application behind them. A room on the open internet is only as private as the proxy in front of
  it, and that proxy is somebody else's artefact.
- **There is no password reset path, by design.** No reset link, no administrator's page, and no
  copy of the password — it is only ever a `scrypt` hash. The sign-in page says so plainly, in
  English and in Thai (`src/domain/people/forgotten-password.ts`), because a page that promised a
  recovery it cannot deliver would be a dead end. **A forgotten password is recovered by asking
  whoever runs the room**, and nothing else.
- **The live registry is process-wide.** A room served by two processes would have two registries,
  and a run in flight in one would be invisible to the other. The arena is **single-process** by
  design, and this is the same limit the run records already had.
- **The world's names live in memory.** A restart forgets them. A run's world is re-named when the
  arena restarts, which is correct (the shop's state is gone too) but means a world's name is
  **not** a durable identifier.
- **The store itself is still the system under test** — a deliberately imperfect server with its
  documented seeded defects. What the arena guarantees is that the store is **not published**: the
  arena's proxy is the only thing in front of it, and the runner's allowlist is a second, separate
  lock.

---


| # | Requirement | Verdict |
| --- | --- | --- |
| 1 | Never expose API keys | ✅ Proved |
| 2 | Never execute LLM-generated shell or JavaScript | ✅ Proved |
| 3 | Restrict navigation to authorized targets | ✅ Proved |
| 4 | SSRF, redirects, private-network access | ✅ Proved |
| 5 | Isolated browser contexts per run | ✅ Proved |
| 6 | Timeouts and maximum action counts | ✅ Proved |
| 7 | No real transactions or destructive operations by default | ✅ Proved |
| 8 | Do not collect unnecessary personal information | ✅ Proved |
| 9 | Sanitize logs and error messages | ✅ Proved |
| 10 | Limit screenshot and artifact storage | ✅ Proved |
| 11 | Failed and interrupted runs leave records alone | ✅ Proved |
| 12 | Do not invent test results | ✅ Proved |
| 13 | Clearly label simulated results | ✅ Proved |
| 14 | Human approval for risky or irreversible operations | ✅ Proved |
| **15** | **The room's own surface (M8) — added by this review, not by the spec** | ✅ Proved |

**Fourteen of fourteen** — spec §9, unchanged — **and one more**, because opening the arena to the
internet created a surface §9 does not itemise: a password, a session, a door, rows belonging to
people, and a shop with mutable state. **No requirement is open, and no requirement is proved by a
comment.**

### What this review does **not** claim

- It does not claim the code is **free of defects** — a requirement is proved to be *enforced*,
  not that the enforcement is bug-free.
- It does not claim the **demo store** is secure: it is a deliberately imperfect system under
  test, with its documented seeded defects. What the arena guarantees is that the store is **not
  published** — the arena's own proxy is the only thing in front of it.
- It does not cover the **VS Code extension** (`docs/EXTENSION_SPEC.md`) — that product has its
  own rules, its own manifest and its own boundaries. It **is** built (E0–E3), and this document
  does **not** review it; a claim about it would be a claim about a document that was not read.
- It does not review the **deployment** — the reverse proxy, TLS, the hostname and the room's
  operator are outside this repository. Section 15 reviews the application behind them.
- It does not re-run the mutation proofs. The counts quoted here are the ones recorded in
  `docs/PROGRESS.md` from the runs that produced them; a **fresh** run is M6's own task.
