# CLAUDE.md — BOT BOSS ARENA

Game-inspired AI software testing arena. Users pick missions, direct AI test agents, inspect evidence, and produce defensible bug reports.

## Source of truth

`docs/PRODUCT_SPEC.md` is authoritative. If code and spec disagree, the spec wins — raise the conflict in `docs/DECISIONS.md` rather than silently choosing.

Read before working: `docs/PRODUCT_SPEC.md` → `docs/DECISIONS.md` → `docs/PROGRESS.md` (current milestone and unfinished criteria).

`docs/COMMITTEE-GUIDE.md` is the Thai-language guide for an instructor or a committee: what the project is, who it is for, how it works, the numbers behind it, and **what it does not do**. It is a reading document, not a source of truth — where it disagrees with the spec, the spec wins.

## Current state (2026-11-02)

**M0 is complete and M1 is signed off** (PM, 2026-10-24). The application is a framework-free
domain layer (run lifecycle, result classification), a UI shell across five routes, a browser
runner, a planner, a verifier, a SQLite record store and a report. The suite is **1243 unit +
62 e2e** and `npm run verify` passes.

**All five** missions have a deployed environment: `m1-price-check` (one seeded defect), `m1-guard-the-gate` (four auth defects),
`m1-double-charge` (one checkout defect), `m1-indistinguishable-buttons` (one accessibility
defect) and `m1-invisible-inventory` (two inventory defects) — each PM-approved defect by defect,
each reproduced by hand. The catalogue holds no mission that is not deployed, so the
"environment not deployed" notice is currently unreachable in the running app; its wording lives
in `src/domain/missions/deployment-notice.ts` and is pinned by a unit guard (D-026).
`/target` still renders its honest blocked state. Read `docs/PROGRESS.md` → Current milestone and
Next step before starting work; do not assume the state recorded here is current.

**M2 is built — seven tasks of seven, the milestone's gate, and the verification stage.** The
eleven-action Zod schema
(`src/domain/actions/action-schema.ts`: every action object is `.strict()`, so no payload can ride
along with an otherwise-valid action), the navigation guard (`src/domain/targets/` for the
rules, `src/runner/target/target-url.ts` for the DNS lookup), the isolated browser context
(`src/domain/runs/isolation.ts` for the rules, `src/runner/browser/run-context.ts` for the
enforcement), the executor (`src/runner/executor/executor.ts`), the action budget with the wall
clock (`src/domain/runs/budget.ts` for the policy, `src/runner/plan/plan-runner.ts` for the
enforcement), the evidence store (`src/domain/evidence/` for the policy,
`src/runner/evidence/evidence-store.ts` for the disk) and the failure handling
(`src/domain/runs/failure.ts` for the judgement, `src/runner/executor/executor.ts` and
`src/runner/plan/plan-runner.ts` for the enforcement). A target **declares** the
addresses it lives at and the paths of itself a run may touch, so the demo store is reachable
because it declared `127.0.0.1` — not because loopback is allowed, and `127.0.0.2` is refused
(D-029, **approved** by the PM). A run's browser context is ephemeral and checked to be empty
before the run gets it, and a run owns exactly one context (D-032, **approved** by the PM).

**The executor judges every hop of a redirect chain, and the two cases are not the same** (D-033,
**approved** by the PM on 2026-10-25). A `navigate` is **prevented**: the chain is resolved before
the browser moves, and a hop that leaves the target is never fetched. A redirect the *page* caused by
itself can only be **noticed** — Playwright calls a route handler only for the first URL of a chain
(`node_modules/playwright-core/types/types.d.ts:4441`), so the browser follows the rest itself. Do
not use `route.fetch()` + `route.fulfill()` for the guard: it drops `set-cookie`, and the demo
store's session cookie is the whole reason a signed-in run sees a signed-in page.

**A run has an action budget and a wall clock, and both are hard** (D-034, **approved** by the PM on
2026-10-25). The policy is
pure and lives in `src/domain/runs/budget.ts`; the enforcement is
`src/runner/plan/plan-runner.ts`, which checks the budget *before* each action, so a plan longer
than the budget runs exactly as far as the budget allows. The wall clock reaches *inside* an action
that has already started: the remaining time is a cap on the action's own timeout, and a cap may
only ever tighten it (`capTimeout` in `src/domain/actions/action-timeouts.ts`). A run that stopped
short is `inconclusive`, never `completed` — the plan did not finish, so the mission was not
checked.

**A failure is judged before the run decides anything, and the split is on whether the target
answered** (D-037, **approved** by the PM on 2026-10-25; the PM's answer to *"a page that answers
and then hangs — whose failure is it?"*). The judgement is pure and lives in `src/domain/runs/failure.ts`: a kind, an
**attribution** (whose failure it is), a classification, a fatal flag and a status. A browser that
fell over and a target that never answered are the **infrastructure's** — `infra_failure`, and the
plan stops, because every later action would fail the same way and each would look like a defect
of the product. A target that **answered** and then stalled is the **product's** — a
`suspected_defect`, and the plan goes on. No failure is ever a `confirmed_failure`. Three things
the implementation must keep: the crash is detected **behaviourally** (`page.isClosed()`,
`browser.isConnected()`), never by matching Playwright's error text — `errors.TargetClosedError`
is a type-only export and the message varies with the close reason; the **chain resolution may
use at most half of the action's time** (it makes a duplicate request to the target, and against a
target that answers but never finishes that duplicate waits for the whole body — left with the
whole budget it consumed everything and left the navigation a millisecond, so a slow target read
as a silent one); and the **page is closed before the guard is uninstalled**, because `unroute`
waits for an in-flight interception (measured: `unrouteAll` timed out after 5 s; `page.close()`
then `unroute()` took 2 ms and 1 ms).

**All seven tasks of M2 are done, and so is the milestone's own gate.** The gate is *"the runner
completes a predefined mission against the demo and records evidence"* — the run orchestrator
(`src/runner/orchestrator/run-orchestrator.ts`), from the arena's request to a stored result, with
the plan-confirm gate D-035 names **in front of it**: the gate (`src/domain/plans/plan-gate.ts`) is
judged *before a browser is opened*, so a plan that was not confirmed, that changed after it was
confirmed, that calls a click read-only, that gives no reason, or that is not authorised to be
destructive never touches the target at all. The plan is written down **before** the run starts, as
`plan.json` in the evidence store (`src/domain/evidence/plan-record.ts`), so even a refused run
leaves a record — and the typed text is in it as a length and a digest, never as itself. The
predefined mission is `m1-price-check` (`src/domain/plans/mission-plans.ts`). The plan
(`docs/IMPLEMENTATION_PLAN.md` §5) lists no task after M2-T7, so this is the gate, not an invented
task number.

**The verification stage judges what the run gathered** (D-041, **approved** by the PM on
2026-10-26 — the PM took option **A**: a failed *rule* is a `confirmed_failure`, a failed *value*
is a `suspected_defect`). A plan now declares **what it expects**, in a required
list of checks (`src/domain/verification/checks.ts`: seven kinds, each Zod `.strict()` like an
action), and the verifier (`src/domain/verification/verifier.ts`, pure) turns what the run saw into
a verdict and a classification. The distinction that carries the whole policy is **rule vs. value**:
a **rule** is a relation between the target's *own* numbers (`amounts_match` — the total against
the lines above it), so a failure means the target contradicts *itself*; a **value** is something
the plan wrote down, so the plan may be the thing that is wrong. The strength is a property of the
**kind**, looked up in code (`checkStrength`), so **a plan cannot promote its own guess into a
confirmed bug**. A check that could not be judged — a step the run never reached, a read that found
nothing, a page that printed no number — is `inconclusive`, never `fail`. The checks are in the
plan's **digest**, so the confirmation covers them. The verdict is written beside the other
evidence as `verification.json`. **`classifyOutcome` had a landmine**: a run whose assertions
*passed* was returned as `confirmed_failure` — a run with no failure reported as a confirmed bug —
and it now refuses (`NoFailureToClassifyError`); a run that found nothing carries **no
classification at all**, because the vocabulary of spec §6 stage 5 is a vocabulary of *failures*.
The proof that a check is a check: the same plan, browser and shop say `confirmed_failure` with the
seeded defect on and **nothing found** with it off. The **reporting stage (M5) is built now** — a run
that found something leaves records and a report (see the M5 paragraph below).

**M3 is built — all seven tasks: the model planner, the no-key planner, the validated
plan, the gate itself, the other four missions' plans, the explorer's suggestions, the security
check catalogue and the secret-leak scan.** The **model
planner** (M3-T1, D-046,
**approved** by the PM on 2026-10-26) lives in **`src/llm/` — server-only**, and ESLint keeps it
out of `src/app/**` and `src/domain/**` the way it keeps `playwright` out of them. It is built on
the **official SDK** (`@anthropic-ai/sdk@1.3.0`, the PM's option **A**): the provider comes from
the environment (`BOT_BOSS_LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `BOT_BOSS_LLM_MODEL`,
`ANTHROPIC_BASE_URL`), the answer is parsed against a **Zod schema that travels with the
request**, and the failures are **named** (`TIMEOUT`, `RATE_LIMITED`, `AUTH`, `NETWORK`,
`PROVIDER_ERROR`, `MALFORMED`, `REFUSED`). A **credential never travels back out**: the adapter
returns a *reason*, never an exception, and `src/llm/redact.ts` scrubs the secret it was given,
the **credential shapes it has never seen** (`sk-ant-…`, `x-api-key: …`, `Authorization: Bearer
…`) and anything shorter than four characters. The SDK puts an HTTP error's **response body** into
`APIError.message`, so a body that quotes the key is exactly how a key ends up in a log.

The model is shown **the brief and the real pages** (the PM's option **B**): the mission's
objective and guarantees, the target's origin and allowed paths, and the markup of the pages the
guard allowed — read **through the same guard a run uses** (`src/runner/target/target-pages.ts`:
one redirect hop at a time, every hop re-validated, a `GET`, no cookie, a body cut while it
arrives). It is shown **neither the defect ids nor the Thai hint** — a planner handed the answer
would not be looking for anything (D-023 rule 3). The answer is **flat** (one object per step)
and the mapping (`src/llm/plan-schema.ts`) is **strict**: a step with a field its action does not
have, a step with no reason, a `destructive` step, a **click called `read`**, and a check about a
step that could never answer it are all **refused**; a **missing** risk is repaired **upwards** to
the least its action can carry. An answer that cannot be used is asked for **once more**, with
the complaint in the prompt; a timeout or a rate limit is **not** retried.

**There is no fallback between the two planners, and that is the rule.** The arena's planner is
chosen **once**, from the environment, in `src/runner/orchestrator/planner-factory.ts`: no
provider → the **scripted** planner; a provider → the **model** planner. A model path that cannot
produce a plan **refuses** (`NO_MODEL`, or `TARGET_UNREACHABLE` when the pages could not be read)
and never quietly produces the scripted plan and calls itself `llm` — rule 8 means a label that
can lie is worse than no label. An operator who wants the scripted path says so:
`BOT_BOSS_LLM_PROVIDER=none`.

The **planner seam** (`src/domain/plans/planner.ts`, pure) has a scripted planner that produces a
**full mission plan with no API key** and labels it `scripted` (M3-T2). The **plan validator**
(`src/domain/plans/plan-schema.ts`, pure) validates a **whole** plan before it is shown and again
before it runs (M3-T3): an action nobody wrote, an assertion of a kind nobody wrote, an assertion
about a step that does not exist, and an assertion about a step that could **never** answer it are
all **refused before a browser is opened**. Only **omissions** are repaired, and only **upwards** —
a step with no risk class gets the least its action can carry, so a click can never be quietly
downgraded to a read; a plan that *claims* a click is `read` is a claim, and the **gate** refuses
claims like that. The orchestrator refuses a plan that is **not whole** (a repair after the
approval is a different plan from the approved one) and a refused run still leaves a record, in the
shape that fits: `"refused": true` plus the reason. **D-043 is APPROVED** (PM, 2026-10-26 —
option **A** on both questions, which is what was built): the planner repairs and the runner
refuses a plan that is not whole, and an assertion that could never be judged is refused while
the plan can still be fixed.

**The arena can start a run** (the M3 gate). `POST /api/runs` (`src/app/api/runs/route.ts`) has
two actions and the order between them is the design: **`prepare`** asks the planner for a plan,
validates it, and returns it **as shown to a person** — every step with what it may do and why,
every check the plan expects — and **nothing runs**; **`confirm`** runs it. The seam is
`src/runner/orchestrator/arena-runs.ts` (the executor is injected, so it is testable without a
browser) and the real executor is `src/runner/orchestrator/browser-execution.ts`. **The server
keeps the plan and the browser names it by id** — a digest is a hash, not a secret, so a client
that could send the plan *and* the digest could send a plan of its own making and the approval
would be a formality; the request body is **strict** and a `confirm` carrying a `plan` is refused
(D-044, **APPROVED** — the PM took option **A** on 2026-10-26). **The text a plan types never reaches the
browser** (D-036): a `fill` shows its field and says the text is not shown, and the run summary
afterwards holds the same rule. The route asks who is calling with the **same guard**
`POST /api/demo/reset` uses, **extracted** into `src/runner/http/same-origin.ts` rather than
copied. The suite is **1243 unit + 62 e2e**
(`npm run verify` green); the model path is proved **over a real socket** against a fake
endpoint, and the **live API call is not proved** — there is no key in this environment.

**The explorer and the chaos tester suggest what could be tried next** (M3-T4, D-048,
**approved** by the PM on 2026-10-26 — three answers: the scripted/model split, the run's
remaining budget, and the person's approval). Once a run has finished, the arena offers the
**Explorer** and the **Chaos Tester**. The judgement is pure
(`src/domain/exploration/suggestion.ts`) and decides in a fixed order: is it a suggestion at all;
does it **understate** what it does (`RISK_TOO_LOW`); does a step that changes the target say why;
is it inside the **authorized scope** (`OUT_OF_SCOPE`); is it **destructive** (`DESTRUCTIVE`); does
it fit in **the actions the run it follows had left** (`BUDGET_EXHAUSTED`); and what confirmation
does it need. A refused suggestion is **shown with its reason** — a suggestion that quietly did
not appear teaches nobody anything.

**The bound is a number the browser cannot touch.** The run's record is kept **on the server**
(`src/runner/orchestrator/run-records.ts`) and the browser names the run it wants suggestions
for, so a client cannot say `actionsUsed: 0` and buy itself a second run's worth of actions; the
follow-up run is handed that number as its **budget**, so the bound is enforced and not merely
announced. **The server keeps the suggestion** and the browser names it by id (D-044), and the
request body is **strict** — a `confirm-suggestion` carrying a suggestion of its own making is
refused. **Every suggestion needs a person** (`NO_NAME`), and one that is **ambiguous** or that
**may change the target's state** needs an **explicit** one: a name **and** a reason
(`NO_REASON`). The **text a suggestion types never reaches the browser or the evidence** (D-036).

**There is no fallback between the two sources of suggestions**, exactly as there is none between
the two planners (rule 8): the source is chosen **once**, from the environment, in
`src/runner/orchestrator/suggestion-factory.ts`; a model source that cannot write a suggestion
**refuses** (`NO_MODEL`, `TARGET_UNREACHABLE` when the pages could not be read) and never quietly
produces the scripted ones. The model is shown the brief, the target's declaration, the run's
**evidence** (its own words, not its conclusion) and the target's **real pages** through the
guard — and **neither the defect ids nor the Thai hint**. The ten shipped suggestions
(`src/domain/exploration/mission-suggestions.ts`) are each proved against a **broken shop**, so
every one of them can fail (rule 9).

**M3-T1's guards were audited by breaking them on purpose** (D-047). **Twenty-six mutations**
in a throwaway worktree, and **five of them stayed green** — five guards no test could fail: the
scrubber's *known secret* rule (every test secret also matched the *shape* rules), the mapping's
*risk floor* (the test also tripped the answerability rule), the mapping's *sign* and *missing
field* refusals (the project schema refuses both too, so the layers could not be told apart), and
the adapter's *an answer with nothing in it* rule (the SDK hands on `parsed_output: null` with no
error). All five are now proved. Probing the sixth turned up a **leak**: the SDK's connection
error never contains the base URL, so the test that "scrubbed a token out of the base URL" was
passing on a string that was never there — and a proxy's token in the base URL's **query string**
could reach the message the arena shows a person. The scrubber now replaces the credentials
**inside** a URL secret as well. **No test was weakened; every one of the five got stricter.**

**M3-T4's guards were audited by breaking them on purpose** (D-048, D-047's method).
**Forty-seven mutations** in a throwaway worktree, and **every one of them went red** — no guard
in this milestone is a check that cannot fail. The table is in `docs/PROGRESS.md` with the red
output.

**A scan now has a catalogue, and exactly one of its checks is a rule** (M3-T5, D-049,
**approved** by the PM on 2026-10-27 — the PM chose **exactly one rule**,
`cookie_secure_on_https`, and a **fixture target in the tests** to prove it, so the demo store's
contract is untouched and no mission was added). Seven kinds: `header_present`, `header_absent`,
`status_is`, `cookie_flagged`, `cookie_samesite`, `source_lacks` — all **values** — and
`cookie_secure_on_https`, which is a **rule** because both of its sides are the target's own: the
connection says it is safe and the cookie says it may travel in the clear. The strength is a
property of the **kind**, in code (`checkStrength`), so a plan cannot promote its own guess
(D-041, D-045). A check that could not be judged is `inconclusive`, never a pass — a response that
was not over https, a response that set no cookie, a document that was cut short, a read **around
a needle**, a cookie that is not in the jar. A check that could **never** be answered is **refused
while the plan can still be fixed** (`CHECK_NEEDS` in `src/domain/verification/checks.ts`). Two
things the report must never carry: the header's **value** (the runner redacts only `set-cookie`,
so a value could be a credential) and a check's **expected text** (a length and a digest — a check
may name a secret on purpose: *"the page must not contain the password I just typed"*). The
**refused chain** is the evidence of an open redirect: the guard stops an off-origin hop *before*
the browser requests it, so the executor keeps the chain on the outcome and
`location_within_origin` reads it.

**The evidence is read back and looked for the arena's own key** (M3-T7, D-050 — spec §9 rule 6
is a rule about the evidence store). `src/domain/evidence/secret-scan.ts` is the policy and
`src/runner/evidence/secret-scan.ts` is the disk: after a run, the action log, the console log,
the plan record, the verification report and every screenshot's **bytes** *and* **name** are looked
for the credentials the arena holds. A finding says **which** secret and **where** — never the
secret itself. A string shorter than four characters is **refused**. A scan that **could not be
done** says so (`ok: false`) and never tells a reader "nothing was found". The three paths that
could have carried a key out are closed: the **model's answer** is scrubbed over its whole shape,
the `read_source` **needle** is a length and a digest (the needle a scan looks for may *be* the
credential), and the **typed text** was never written down at all (D-036).

**M3-T5's and M3-T7's guards were audited by breaking them on purpose** (D-047's method).
**Thirty-four mutations** in a throwaway worktree, and **every one of them went red** — and
**three guards had no test that could fail while the milestone was being written** (the refused
navigation's chain, the wire mapping's keeping of what a check is about, and a scan that could not
be done), so each was **given** a way to fail rather than left alone. **No test was weakened.**
The proof is in the repo at `tools/proofs/m3-t5-t7-mutation-proof.py`, and the table is in
`docs/PROGRESS.md` with the red output.

**Every mission can now be run, and every plan walks the route its objective describes**
(D-023 rule 3). `src/domain/plans/mission-plans.ts` holds a plan for all five missions:
`m1-price-check`, `m1-guard-the-gate` (a malformed address, a sign-out, the wrong password, and
the same address again), `m1-double-charge` (one basket through to one order, and the shop looked
at again), `m1-invisible-inventory` (five presses of *add* on a product the shop says it has four
of, the purchase, and the same search again) and `m1-indistinguishable-buttons` (three products,
then the Remove control that **names** one of them — the name a screen reader reads out is an
attribute, not the word painted on the button). A plan's check finds its step by **what it reads**,
never by counting, so adding a step cannot point a check at the wrong line. **Every plan must fit
the run's budget** (30 actions; the inventory plan is 28). **The gate mission's fourth defect,
`session-survives-logout`, is out of a run's reach** — a run may not replay a cookie (D-036) — and
the plan says so rather than claiming evidence it cannot have. **The four new plans' findings are
`suspected_defect`, not `confirmed_failure`:** their checks are **values** (the shop's own words
against something the plan wrote down), and the strength of a check is a property of its **kind**,
in code (D-041). **D-045 is APPROVED** (PM, 2026-10-26 — option **A**): the table stays as it is,
so **one mission in five reports `confirmed_failure`** and four report `suspected_defect` — and
the second rule kind (a relation between the target's *own* words) was **deferred to the security
check catalogue** (M3-T5/M3-T7), where a scan's checks have exactly that shape. **That is where it
landed**: `cookie_secure_on_https` is the catalogue's **one rule**, and the other six kinds are
values (D-049). The **reporting
stage (M5)** has to carry the difference to the reader in words: a confirmed failure is the
target contradicting itself, a suspected defect is the target disagreeing with something the
tester wrote down.

**A field's value cannot be read, and that is deliberate** (D-042, **approved** by the PM on
2026-10-26 — option **A**). The spec's *"a required field rejects invalid input"* is checked on
**the page's own words** — the rejection message it prints — and the permitted action set does not
change. The permitted actions read an element's *text*, which for an `<input>` is empty by
construction; reading the *value* would let a run read the password it had just typed, so it would
be a new permitted action with its own redaction rule, and it comes back to the PM because it moves
the security boundary rather than adding to it. The check proves the page *said* it rejected the
input; it does not prove the value was rejected.

**The demo's basket is in a run's reach, and the reset hook is not** (D-038, **approved** by the PM
on 2026-10-25 — the PM chose the whole basket over `/cart/add` alone). `/cart/add`, `/cart/update`,
`/cart/remove` and `/cart/promo` are in `DEMO_ALLOWED_PATHS`; `/__test__/reset` is not (D-024).
The path policy is a *path* policy, not a permission — the permission is the gate in front of the
plan: each of those four is reachable only through a `click`, whose risk floor is `write`, so a
plan that reaches one must say why and must carry a confirmation bound to a digest of the exact
plan. Two facts to keep in mind: the demo's basket and promo code are **global**, so a run that
fills the basket changes what the player sees until the store is reset (the arena's "Reset demo
store" button); and `POST /checkout` was already allowed, so a run could already place an order.

**A refused navigation is a refusal, not a success** (D-040). The guard records whether the request
it refused was the page *moving* (`navigation` on `GuardedRequest`), and an action that caused a
refused navigation is `failed` with the code `BLOCKED`. Before this, a click whose form post the
guard refused was written down as `ok` — **a success that did nothing**, which is worse than a
failure, because a report built on it would claim a journey that never happened. Only a refused
*navigation* fails the action: a refused picture or stylesheet leaves the action `ok`, because the
page is still there. This is a different check from the redirect one (D-033): the guard never saw
the hops of a chain, so those are still judged afterwards.

**A run writes its evidence to `storage/`, and what the runner typed is never written down**
(D-036, **approved** by the PM on 2026-10-25; the PM chose the numbers and the rule). The store holds `actions.jsonl` (one line
per action), `console.log` (the messages the page printed) and `screenshots/` (only when the plan
asks). **What the runner typed is replaced by a length and a 16-hex digest** — the target's own
words are kept, cut to a limit that says so; the plan's input is not, because the thing a plan
types into a login form is a password. The store is bounded at **100 MB for the whole store and
10 MB for one run**; when the cap is reached the oldest run's evidence goes first and the run that
is running right now goes last. Every path is sanitised *and* checked against the store's root, so
a name cannot walk out of it. A screenshot the store refused is reported as `saveRefused` — evidence
that does not exist is never reported as evidence. The store is single-process for now; nothing
reads the evidence back into the UI or the report yet.

**The AI may scan an authorized target, and the plan is confirmed before the run** (D-035,
**approved** by the PM on 2026-10-25; the PM's answers were "vulnerability scan — pen-test style"
and "the user confirms the plan first"). Three *readers* were added to the permitted set —
`read_response` (status + headers), `read_source` (the document the server sent, or the excerpts
around a needle) and `read_cookies` (the jar's cookies and their flags) — because a scan reads the
*response*, and a page's visible text cannot show a missing header or an unflagged cookie. What the
runner reads is not what it shows: a `set-cookie` keeps its name and flags and loses its value, and
a cookie's value is replaced by a digest (`src/domain/actions/response-evidence.ts`). The spec's
out-of-scope line changed from "Automated security penetration testing" to "Automated security
testing of a target you are not authorized to test", and the spec now states the plan-confirm gate
and the read-only default. The **readers and the spec's words are built, and so is the gate itself**
— `src/domain/plans/plan-gate.ts` judges a plan before a browser is opened, and the runner is
handed a plan that has been checked. The **catalogue of checks** exists too — the price mission's
seven kinds (D-041) **and** the security catalogue's seven (D-049), which is where a missing
header, an unflagged cookie, a wrong `SameSite`, a document that holds what it must not and an
open redirect are judged; the open redirect is read from the chain the navigation guard **refused**.
The **read-only default is enforced at both the gate and the runner** now (D-051) — the gate asks
*"may this plan run?"* before a browser is opened, and the runner asks *"may this step change the
target?"* before each action is performed.

**M5 is built — all six tasks: the records, the report, and the page** (D-051,
**approved** by the PM on 2026-10-27 — four answers). The run's records are written down in a
**local SQLite database** (`node:sqlite`, which Node 22 ships, so **no new dependency**), and
`src/db/` is the **only** place in the application that touches SQLite. The schema is spec §7's
data model plus a second table for the checks, and the migrations are **versioned**
(`schema_migrations`), **never destructive** — a migration that would `DROP`, `DELETE` or `TRUNCATE`
is **refused when it is applied**, not when it is written, and the migrations are pure data
(`src/db/migrations.ts` has no SQLite import and no I/O).

**The report is a function of the stored rows.** The writer (`src/runner/orchestrator/persist-run.ts`)
and the page (`src/app/runs/[runId]/page.tsx`, via `src/db/read-report.ts`) call the **same**
`buildRunReport`, so a reader with the database open finds the same thing the reader on the page
found. **No free text is written anywhere in the builder** — the title is the target's own words
(the check's reason), the severity comes from a table in the code, the confidence is the number the
run decided, and every other sentence is **looked up** by a word the records hold. The
**classification is recomputed, not copied**: the stored row's strength, verdict and evidence count
go through the same `classifyOutcome` the run used.

**A finding that was never established is not a bug report.** Only `confirmed_failure` and
`suspected_defect` are things a `bug_reports` row can be about (`isReportableFailure` in
`src/domain/verification/result-classification.ts`) — `inconclusive`, `blocked` and
`infrastructure_failure` all say that nothing was established. So a check that failed with
**nothing behind it** is still **shown** to the reader (the check and its verdict are the reader's
business) but it is **not filed**, its confidence is **zero**, and it says *"nothing has been
established about the target"* rather than *"the target contradicts itself"*. The page's confidence
note follows the **classification**, not the strength. This was a real defect the rule-9 audit
found: the builder used to file an `inconclusive` finding as a bug report, with the strength's
confidence and a sentence the records did not support.

**An interrupted run leaves the records alone** (M5-T6). One transaction around the whole write,
`PRAGMA journal_mode = WAL` (so a reader is never stopped dead by a writer), and a proof that
**`SIGKILL`s a child node process** mid-transaction and then reopens the database: the earlier
run's row is intact, the killed transaction's row is absent, and the database still accepts writes.

**M5's guards were audited by breaking them on purpose** (D-047's method). **Thirty-six mutations,
thirty-six red** — `tools/proofs/m5-mutation-proof.py` makes its own throwaway git worktree from
`HEAD`, breaks one guard at a time, and restores the file from its pristine bytes. The audit found
three things: a **wrong anchor** (the severity mutation was filed against the wrong file), a
**wrong lever** (removing `PRAGMA foreign_keys = ON` did not disable foreign keys, because
`node:sqlite` enables them **by default** — the constraint is the `REFERENCES` clause in the
schema), and a **missing test** (a write that failed was reported as one that had succeeded). Each
was fixed and re-proved red. **No test was weakened.**

**M4 is built — the hunt** (D-052, **approved** by the PM on 2026-10-27 — the full campaign,
migration v3 and the 150-action pool; the milestone's own sign-off is not recorded). A
**campaign** of runs over the five raids and a **pool of 150 actions** for the whole hunt, handed
to each run as its own budget; **five shields**, one per raid, each broken by a finding that
could be filed; a **lead market** of thirty probes and five quick looks, each proved against a
broken shop; the **re-verify** — a failed check becomes a card, and proving it **resets the
shop**, re-runs the plan's prefix and **compares the two verdicts**; the **detective's board**,
which is the player's own notes and lives in the browser, never in the database; the **command
area** (six commands, each with a reason in two languages when it is dark); the **squad and the
evidence panel** (the run's current action, its picture, its console, its history); the hunt's
screens; and the **hunt's report**, which is a function of the stored rows like the run's report
before it. **163 mutations, 163 red** — and the audit found three things, each fixed rather than
left alone: a mutation that changed nothing, **two layers that could not be told apart**, and a
classifier that mistook a proof for a syntax error. **No test was weakened; one was added.**

**M6 is built — stabilization** (the milestone's own sign-off is not recorded; the commit that
makes `HEAD` green is made, `aabc296`, PM-approved 2026-10-29). `npm run verify` is green; a
**fresh clone** installs, builds, starts and runs a whole mission against the demo store; the
spec's §9 is reviewed with per-item evidence (`docs/SECURITY-REVIEW.md`); the limitations are
written down honestly (`docs/LIMITATIONS.md`); and the demo is rehearsed by
`tools/demo-rehearsal.mjs`. **The clean-checkout test found two real defects and both are
fixed** — `HEAD` did not typecheck, and a fresh clone could not run the unit suite at all;
**three mutations, three red** for the guard that fixes the second.

**M7 is built and signed off** (PM, **2026-11-02**; D-061, D-063). The "AI Squad" is **two
agents that work, in order**: the **Explorer** runs, then the **Chaos Tester** runs on an
**approved suggestion** over the Explorer's evidence — each with its own plan, browser context
and evidence directory, and the second **never overwrites the first**. The team has **its own
column** (`test_runs.team_id`, migration v4 — additive, never destructive; `agent_role` says
which agent made the run, and a check reaches its agent through its run). The order is a **pure
judgement** (`src/domain/arena/team-order.ts`: `PARENT_UNKNOWN`, `PARENT_RUNNING`,
`A_RUN_IS_IN_FLIGHT`) and the check and the claim sit together with **no `await` between them**,
so two approvals arriving at the same moment cannot both be granted — the demo store is **one
world** (`demo/server.mjs:122`). The **150-action pool is reused, not rewritten**. The team's
report is **a function of the stored rows**, with **no free text** in the builder. **38 mutations,
38 red** — and the audit found **one guard with no test at all** (the first run's shop check) and
**one mutation that stayed green** (the run that ends was asked about by *screen*, not by *run* —
the test was **strengthened**, not weakened).

**A second product — the VS Code extension** (approved as a separate product on 2026-10-29,
D-055; its own spec and plan: `docs/EXTENSION_SPEC.md`, `docs/EXTENSION_PLAN.md`). **E0 is
closed** (2026-11-01): the disk cleanup, the three approved dependencies in the extension's own
manifest, the **measured** host floor (`engines.vscode` = `^1.102.0`, with a run-time capability
check), the lint rules (12 tests, each rule shown to go red on a violation), and the skeleton
(2.3 kb bundle, one command **registered**, 8 green tests, six mutations six red). **E1 is
built** (2026-11-02): the **consent boundary** — the diff reader, the project detector, the
command policy, the gate, the executor, the first command and the core's headless entry — with
**30 mutations, 30 red**. The `.vsix` is **built and installed** (the PM approved `@vscode/vsce`
on 2026-11-02): **250 KB**, five entries, no sources and **no tooling credential**, proved by
`tools/package-extension.mjs` **reading the archive back** (21 checks, two failure modes proved
red), and it **installs into the VS Code Server on this machine**. The packaging also found a
**real defect** — the diff reader read git's line counts from the **wrong record**, and the suite
was green only because the fixture had been written from **the same guess as the parser**; it is
fixed and proved against **real git** (D-066). **E2 is built and signed off** (PM, **2026-11-04**):
the extension's **evidence spine** — the scripted planner, the evidence collector (the artefacts are
**the project's own**, and the extension takes no screenshot of its own), the **six statuses**
(**a check that never ran reads *Not Verified*, never *Passed***), the verifier, the records in the
extension's own SQLite file, the **report that is a function of the stored rows**, the export and
the verify journey — with **59 mutations, 59 red** and **no test weakened**; the audit found
**three real defects**, each fixed rather than left alone. The extension has **its
own `node_modules`** and its own manifest; it does not share the arena's.

**E3 has started — its first task is built** (**E3-T8**, D-068 §6, **2026-11-05**). **The approval
binds what was shown**: the argv, the cwd, **and the text of the project's own script**. `npm test`
is a **pointer** — what runs is whatever `scripts.test` says *today* — so the binding is **derived
from the argv** (`extension/src/core/planning/script-binding.ts`), the script's **own text** is
read again **at the moment of the spawn**, and a script that changed makes the step **refused with
that reason**, with **nothing spawned**. A command that declares a **tool** rather than a script
(`vitest run`, `pytest`, `cargo test`, `go test`) is bound by the argv and the cwd **alone** — and
the **report says which commands were bound how** (migration **v2**: `binding_kind`,
`binding_ref`). **Fail-closed everywhere**: no reader, an unreadable file, a missing script, a
missing digest, a stray digest and a lying proposal all refuse. **50 mutations, 50 red**
(`tools/proofs/e3-mutation-proof.py`), **no test weakened**; the audit found **three things** — the
refusal's **reason was dropped** on the way to the row, the **headless journey never handed its
reader** to the verification, and **two guards could not be told apart** from their neighbours —
and each was **strengthened or fixed**, never left alone. The **stated limitation**: `make test`
may run a **prerequisite target's recipe**, which is **not** bound.

**E3-T3b — the Impact Analyzer** (D-067 §4–§6.2, **2026-11-06**). The **blast radius** of a change
is computed by **pure code** from the changed files' own import edges — **no key, no socket, and the
same answer every time** — so a model may *explain* the radius and can never invent it. **Two
extractors, one per language** (D-067 §6.2): JavaScript/TypeScript and Python, each proved on its
own, each **blanking the strings and the comments first**, so a message that mentions an import has
not imported anything. The **resolver** turns a name into a file the way the project does — the
file beside it, the **index** file, TypeScript's own `./x.js`-for-`x.ts` convention, the project's
**alias**, a **package** (outside), and Python's dots and names. The **shape of the answer refuses
to guess**: a radius that was not computed says **why**, an edge that leads nowhere is **recorded
with its reason**, the walk's **bound is reported** and never applied silently, and the **path** to
every reached file and the **list of files read** are kept. **79 mutations, 79 red**
(`tools/proofs/e3-mutation-proof.py`); the audit found **two things**, each fixed rather than left
alone: a mutation that stayed **green** the first time (it broke a line that did not decide the
radius — **re-aimed at the walk's own read**, with a **new test** added for the existence check),
and an edge that said **what** it was and not **why** (the **reason** was added to the schema). **The
direction of the radius is answered** — **D-078, APPROVED** (PM, 2026-11-06, option **C**): the
**forward** radius now, and the **dependents as a workspace index in E4**, so this module does not
change and the reverse set is scheduled, not dropped.

**E3-T1 — the AI Planner Adapter** (D-069 option **A**, D-082, **2026-11-06**). The extension's
model path is the **arena's**, imported: one implementation of the Anthropic call, **one** reader of
the environment (`readLlmConfig`), and no second list of names. The **planner is chosen once**
(`extension/src/core/planning/planner-factory.ts`): no model → the **scripted** planner, with the
reader's own words as the reason; a model → a **refusal** (`NO_MODEL`), because the **model planner
is E3-T2** and a configured model must never be answered with a scripted plan wearing a label that
lies (rule 8, D-046). The **run builds no plan of its own** — the plan is the caller's, required by
the type and refused at run time (`NoPlanError`), because the extension ships JavaScript. The
**credential's path is one line**: `environment → readLlmConfig → anthropicProvider → the request`,
and no further — the key is not on the shape that comes back, and the provider scrubs **both** ways
out. Proved **over a real socket** against a fake endpoint; the **live API call is not proved** —
there is no key here. **19 more mutations, 19 red** (E430–E448, `tools/proofs/e3-mutation-proof.py`,
**98 mutations, 98 red** in all); the audit found **one thing** and fixed it rather than leaving it
alone: every secret the extension's adapter test used wore a credential's **shape**, so the
scrubber's **knowledge of the secret it was given** was never the only thing that could catch one —
**a test was added** (a key that wears no shape), and no test was weakened. The **price, measured**:
the `.vsix` goes **281,802 → 478,387 bytes** (+196,585 zipped, 467.17 KB — under D-069's ~480 KB,
because the bundle is **not minified**), and the **SDK lands in the headless bundle**
(`dist/headless.js`) and **not** in the editor bundle (`dist/extension.js`) until E3-T2/E3-T6 give
the editor a plan. D-065's proof was re-run **unchanged** — **21/21** — with only its *wording*
changed: no ***installed*** dependencies; the SDK is bundled.

**E3-T2 — the prompt and the answer schema** (D-086, **2026-11-06**). The model is shown the
project, the change's **shape** (the files, the declarations among the changed lines), the **blast
radius** measured by pure code, and **the project's own commands by their own ids** — and **not** the
scripted plan (the arena's rule 3) and **not** the diff's text: **no source code leaves the machine
in this task**. The rules are in the **system** prompt and the facts in the **user** prompt; the
facts are cut at 20,000 characters and **the cut announces itself**, and **the commands are never
cut**. The answer is **flat** and **strict** (`.strict()` at both levels), because the plan's own
discriminated union would turn one field in the wrong branch into a refusal of the whole answer.
**The model chooses and explains; it never authors** — it names a command by the project's own id
and writes the step's `why`, and the command, the binding, the expectation, the strength and the
artefact all come from the project's own declarations and the policy's verdict, so **a model cannot
author a command and cannot weaken one**. A step with a field its kind does not have, a command the
project never declared, the same command twice, a risk **below** the command's own floor, a
`destructive` step, a step with no reason and an answer with no steps are all **refused**; the
**one repair** is a **missing** risk, filled in **upwards** to the floor and **shown** to the person
(D-043). **One judgement, three callers** (`judged-commands.ts`) — the scripted planner, the prompt
and the mapping all call it, so the floor the model is shown is the floor the mapping enforces.
**One retry**, and only for an answer that arrived and is unusable; a timeout or a rate limit is
not retried. **No fallback, ever** (rule 8): a model path that cannot produce a plan **refuses**,
and the **scripted** plan is never labelled `llm`. **D-082's refusal is replaced** — the factory's
model branch is now the model path, and `choosePlanner` is **async**. Proved **over a real socket**
against a fake endpoint; the **live API call is not proved** — there is no key here. **30 more
mutations, 30 red** (E449–E478, `tools/proofs/e3-mutation-proof.py`, **128 mutations, 128 red** in
all); **no test was weakened**. The **price, measured** — both ends built at **one** path, because
the bundle embeds its own absolute build path: the **editor bundle is byte for byte the same**
(823,457 bytes), the headless bundle grows **+17,110** bytes and the `.vsix` **+4,055** zipped
(466.21 KB → 470.17 KB), because the model path is reached through the **headless** journey until
E3-T6 gives the editor one.

**E3-T2 — the prompt and the answer schema** (D-086, **2026-11-06**). The model is shown the
project, the change's **shape** (the files, the declarations among the changed lines), the **blast
radius** measured by pure code, and **the project's own commands by their own ids** — and **not** the
scripted plan (the arena's rule 3) and **not** the diff's text: **no source code leaves the machine
in this task**. The rules are in the **system** prompt and the facts in the **user** prompt; the
facts are cut at 20,000 characters and **the cut announces itself**, and **the commands are never
cut**. The answer is **flat** and **strict** (`.strict()` at both levels), because the plan's own
discriminated union would turn one field in the wrong branch into a refusal of the whole answer.
**The model chooses and explains; it never authors** — it names a command by the project's own id
and writes the step's `why`, and the command, the binding, the expectation, the strength and the
artefact all come from the project's own declarations and the policy's verdict, so **a model cannot
author a command and cannot weaken one**. A step with a field its kind does not have, a command the
project never declared, the same command twice, a risk **below** the command's own floor, a
`destructive` step, a step with no reason and an answer with no steps are all **refused**; the
**one repair** is a **missing** risk, filled in **upwards** to the floor and **shown** to the person
(D-043). **One judgement, three callers** (`judged-commands.ts`) — the scripted planner, the prompt
and the mapping all call it, so the floor the model is shown is the floor the mapping enforces.
**One retry**, and only for an answer that arrived and is unusable; a timeout or a rate limit is
not retried. **No fallback, ever** (rule 8): a model path that cannot produce a plan **refuses**,
and the **scripted** plan is never labelled `llm`. **D-082's refusal is replaced** — the factory's
model branch is now the model path, and `choosePlanner` is **async**. Proved **over a real socket**
against a fake endpoint; the **live API call is not proved** — there is no key here. **30 more
mutations, 30 red** (E449–E478, `tools/proofs/e3-mutation-proof.py`, **128 mutations, 128 red** in
all); **no test was weakened**. The **price, measured** — both ends built at **one** path, because
the bundle embeds its own absolute build path: the **editor bundle is byte for byte the same**
(823,457 bytes), the headless bundle grows **+17,110** bytes and the `.vsix` **+4,055** zipped
(466.21 KB → 470.17 KB), because the model path is reached through the **headless** journey until
E3-T6 gives the editor one. **One thing this task broke and then fixed**: moving the scripted
planner's judgement loop into the shared file left the **E2** proof's E226 pointing at code that
had moved, so the working tree was green and the **commit** was red — the **committed tree** is
the one that counts, and it is checked in a throwaway worktree every time.

**Run the e2e suite with `npm run test:e2e`, not `npx playwright test`.** The first builds first;
the second serves whatever is in `.next`, which may be a build of older source. That mistake once
produced three unrelated-looking failures from one stale build (D-030), and
`e2e/build-freshness.spec.ts` now fails loudly if it happens again.

**The credential in `.claude/settings.json` belongs to the lab, not to this project** (D-006, B3).
No part of the application may read that file — the lint rule covers every file under `src/`,
including `src/runner/**` (D-031). `node tools/check-settings.mjs` reports that file's shape
without printing a value; it is how a rotation is checked. The PM rotated the credential on
2026-10-24 and confirmed the old token was changed — B3 is closed.

`npm run demo` exists and runs the store under test on port 3101. **It must be restarted after
any edit to `demo/defects.mjs` or `demo/pricing.mjs`** — the process reads the registry and the
pricing rules once at startup, so a stale server serves a different store than the source
describes while the UI still claims the mission is deployed. The same is true of an edit to
the store's reset hook: it now answers only to a request carrying `X-Demo-Reset: 1`, and a store
started before that change answers everything.

**An empty basket is charged nothing** (D-027). The store used to charge ฿50 shipping on an empty
basket, which masked `cart-total-omits-shipping` — the defect a player is sent to find first —
exactly when the player starts from a clean shop. Do not reintroduce a flat shipping charge on an
empty basket.

The player resets the demo store from the arena — the "Reset demo store" button in the Web World
header, backed by `POST /api/demo/reset` (D-024). The route is deliberately **not** in the
runner's navigation allowlist: a test run may never navigate to a reset endpoint.

**The arena binds `127.0.0.1`, not `0.0.0.0`** (D-025). `tools/run.mjs` adds `--hostname
127.0.0.1` to any Next server command it starts, so the app is not reachable from another
machine; `BOT_BOSS_HOST` overrides it. Open the arena at `http://127.0.0.1:3066`.

**The arena's port is a decision too, and it lives in the same place** — `tools/run.mjs`, beside
the bind address. `BOT_BOSS_PORT` moves it (**3066 by default**): `BOT_BOSS_PORT=3067 npm run
build && BOT_BOSS_PORT=3067 npm run start`. This machine is shared, and on 2026-10-26 another
user's dev server held `0.0.0.0:3000`, so the arena could not start at all; the default moved up
to **3066** on 2026-10-27 — a port nobody in the lab holds. A caller who chose
a port keeps it (the e2e suite runs on 3010), and a port that is not a number is handed to Next
as it is — Next refuses it out loud, because an arena on a port nobody asked for is worse than
an arena that did not start. The **demo store is unaffected** (it binds itself to 3101).

## Commands

```bash
npm run doctor              # preflight: node, disk, browser launch, env config
npm run setup:browser-libs  # (re)generate the rootless Chromium libraries + font config
npm run dev                 # arena app     → http://127.0.0.1:3066
npm run build && npm run start
npm run demo                # the store under test (port 3101, loopback only)
npm run docs:defects        # regenerate demo/defects.md from the registry

npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
npm run test:unit   # Vitest
npm run test:e2e    # builds, then runs Playwright Test against the production server
npm run check       # lint + typecheck + unit   — gate before any milestone closes
npm run verify      # check + test:e2e          — milestone gate
```

## This machine's browser environment

There is **no sudo** and **no usable system font**. Chromium works only because
`~/.tooling/syslibs` (extracted `.deb` libraries) and `~/.tooling/fonts.conf` exist. Any
process that launches a browser must inherit `LD_LIBRARY_PATH` **and** `FONTCONFIG_FILE`.

`tools/run.mjs` applies both, `playwright.config.ts` applies both, `vitest.config.mts` applies both
(one unit test launches a real browser), and `browserEnv()` is exported for anything else. **Launching a browser without these produces a page whose DOM is
correct but whose every glyph is invisible** — a silent failure that looks like a product bug.
`tools/browser-check.mjs` guards it by asserting text height ≥ 8 px. See
`docs/DEVELOPMENT.md` §2 and `docs/DECISIONS.md` D-014/D-015/D-016.

## Rules that are not negotiable

These come from the spec (§9 Security, §12 Operating Rules). Do not relax them to make something pass or finish faster.

1. **Never weaken a test or disable a security check** to obtain a green result. If a test is wrong, fix the test *and* say so.
2. **Never claim a test passed unless it was actually run** and its output inspected. Paste real output into `docs/PROGRESS.md`.
3. **Never fabricate test results.** A failed browser action is not a bug — classify it as `confirmed_failure`, `suspected_defect`, `infra_failure`, `blocked`, or `inconclusive`.
4. **The browser runner executes only Zod-validated actions** from a fixed set (`navigate`, `click`, `fill`, `select`, `read_text`, `screenshot`, `wait_for`, `read_console`, `read_response`, `read_source`, `read_cookies`). Unknown action types are rejected. There is no path by which a model or a user can execute JavaScript or shell in the browser context.
5. **Navigation stays inside a validated allowlist.** Resolve DNS and check every resolved address against loopback / private / link-local / CGNAT / cloud-metadata ranges, and re-validate after every redirect. Fail closed.
6. **Credentials stay server-side.** Never in client components, `NEXT_PUBLIC_*`, logs, screenshots, or reports. The application must never read `.claude/settings.json`.
7. **Do not invent evidence.** Screenshots and logs come from real execution or they do not exist.
8. **Label simulated results.** Every run carries `plannerMode: 'llm' | 'scripted'`, surfaced in the UI and the report.
9. **A check that cannot fail is not a check.** Every guard written for this project must be shown to fail when the thing it guards is broken — restore the defect, confirm the test goes red, revert. This applies to the seeded-defect probes in `tests/unit/demo-defects.test.ts` (D-023) and to any check added later. A green suite that cannot go red proves nothing about what it measures. A probe must also walk **the route the player's objective describes** (D-023 rule 3): a probe that takes a shortcut the player cannot take will be green while the player sees a correct product (D-026).

## Architecture boundaries

- `src/domain/` — pure logic, no I/O, no framework imports. Fully unit-testable.
- `src/runner/` — **server only.** The only place that may import `playwright`.
- `src/llm/` — **server only.** Enforces structured output; handles timeout/retry/malformed responses.
- `src/db/` — the only place that touches SQLite. Versioned, non-destructive migrations.
- `src/app/` — UI only. Must not import `playwright` or read secrets (enforced by ESLint `no-restricted-imports`, not by convention).
- `demo/` — the system under test. A zero-dependency Node server, deliberately imperfect, with documented seeded defects.
- `extension/` — **a second product** (the VS Code extension), with its own manifest, its own `node_modules` and its own plan (`docs/EXTENSION_PLAN.md`). The arena's ESLint covers it, and its own rules are written to keep the tool's boundaries in place: `extension/src/ui/**` may not import `extension/src/core/**` (the UI is the only thing that touches the host), and **nothing** anywhere may read the lab's tooling credential.

## Dependencies

Versions are pinned exactly and `package-lock.json` is committed. Do not add a dependency without explaining the trade-off and getting approval. Do not add Docker, a database server, or any paid service. The **extension has its own manifest and its own `node_modules`** (`extension/`) — a dependency of the arena's is not a dependency of the extension's, and the extension's are not the arena's.

Watch two environment constraints: **the disk is shared with other users** (101 GB free as of 2026-11-02, but the volume moves underneath us — check `df -h /` before a big build, and **delete nothing without the PM's per-item approval**, D-013) and **Playwright browsers are pre-downloaded at `~/.cache/ms-playwright`**. Never let a dependency change trigger a browser re-download; verify with `npx playwright install --dry-run chromium` if you touch Playwright versions.

## Workflow

One milestone at a time, from `docs/IMPLEMENTATION_PLAN.md` §5 — and the extension's own plan,
`docs/EXTENSION_PLAN.md`, for the extension. At the end of every milestone:

1. Run `npm run check` (and `npm run verify` at a gate).
2. Inspect the actual output.
3. Update `docs/PROGRESS.md` — milestone status, verification log, blockers, limitations.
4. Add or update a decision in `docs/DECISIONS.md` if the change was architectural, security-related, or affected the data model.
5. Report: **Implemented** · **Files changed** · **Commands run** · **Actual results** · **Known limitations** · **Risks** · **Next step**.

**Rule 9 is proved in a throwaway git worktree, never in place** (D-047's method): `git worktree add --detach <tmp> HEAD`, carry the working tree's uncommitted work across, break **one guard at a time**, show it go **red**, restore the file from its pristine bytes. A mutation proof may only touch the files it names on the command line, and it must never write to the checkout it was run from. The proofs are in `tools/proofs/`; the tables are in `docs/PROGRESS.md` with the red output.

Ask the PM before anything touching architecture, security, migrations, credentials, external services, or deployment.