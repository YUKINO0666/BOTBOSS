# CLAUDE.md — BOT BOSS ARENA

Game-inspired AI software testing arena. Users pick missions, direct AI test agents, inspect evidence, and produce defensible bug reports.

## Source of truth

`docs/PRODUCT_SPEC.md` is authoritative. If code and spec disagree, the spec wins — raise the conflict in `docs/DECISIONS.md` rather than silently choosing.

Read before working: `docs/PRODUCT_SPEC.md` → `docs/DECISIONS.md` → `docs/PROGRESS.md` (current milestone and unfinished criteria).

**`docs/GAME-PDS.md` is the primary document for the game's design** (the PM's PDS v1.0, 2026-11-28). It governs **the player's experience** — the loop, the economy, the shield's rules, the screens, the language, the playtest. Where it disagrees with `docs/GAME.md` (written 2026-11-21 and stale in places), **the PDS wins**; where it disagrees with `docs/PRODUCT_SPEC.md`, the spec wins on the arena's *rules* and the PDS wins on the *game*. The work is three sprints in `docs/IMPLEMENTATION_PLAN.md` §5 — **M13** (Stabilize), **M14** (Redesign), **M15** (Playtest & Polish) — and every task in them cites a PDS section.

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
endpoint, and the **live** call is proved too ✅ ✅ — **D-128** ✅ ✅ (2026-11-20 ✅ ✅): the
roguelike's **level author** ✅ ✅ over the **real** socket ✅ ✅, with the **real** key ✅ ✅
(**never printed** ✅ ✅), writing **a level the game can play** ✅ ✅ ✅ while the private face
stayed private ✅ ✅ ✅. The file **skips** when there is no key ✅ ✅ — and **a skip is not a
pass** ✅ ✅ — so only the person who runs it with a key may say it passed ✅ ✅ ✅.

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
so two approvals arriving at the same moment cannot both be granted — the demo store was **one
world** then, and is **one world per visitor** now (**D-079**, M8-T3), so the **order** is kept for
the team's own sake: the Chaos Tester follows the Explorer's evidence, and it stands in the
Explorer's world. The **150-action pool is reused, not rewritten**. The team's
report is **a function of the stored rows**, with **no free text** in the builder. **38 mutations,
38 red** — and the audit found **one guard with no test at all** (the first run's shop check) and
**one mutation that stayed green** (the run that ends was asked about by *screen*, not by *run* —
the test was **strengthened**, not weakened).

**M8 is built and signed off** (PM, **2026-11-07** — *"ลงนาม M8"*; D-071, **APPROVED** by the PM on 2026-11-06: *"A2+
เข้าได้เลยแค่ login ตอนแรก + C2"*; D-076). All six tasks are built, the milestone's proof is red at **111 / 111** — the sign-off was given at
**107 / 107**, and the **decision-number guard** added four more (**D-095** — **signed by the PM on
2026-11-07**, after the guard's own suite passed **11 / 11**) — and the e2e is green
at **86 passed**. The sign-off came **after** the room's
**rehearsal** found **two real defects** in the arena's own pages (**D-089**, **D-091**) and after
the **mutation ids** were namespaced (**D-093**). **M8-T1 — the identity** is built: the accounts
(`src/domain/people/account.ts`, `scrypt` from `node:crypto`, no new dependency), the **signed
session** (`src/runner/http/session.ts` — `bba1.<personId>.<expiresAt>.<HMAC>`, the signature
checked **before** the expiry), the **door** (`src/app/api/session/route.ts` — rate-limited,
and a wrong password says the same thing as a name that is not there), the **gate in front of the
pages** (`src/proxy.ts` — Next.js 16's Proxy convention, because `middleware.ts` runs on the Edge
runtime and the door needs `node:crypto`; D-074) and the **deployment's own refusals** (a room
without a secret refuses to start; the wildcard address is refused; D-025 is **amended**, not
dropped). **M8-T2 — the rows are scoped** is built: the scope is a **value**, not an id
(`src/domain/people/scope.ts` — `{ personId, includesUnowned }`, because *"mine"* has two answers:
in the room a row that belongs to nobody belongs to nobody, and on loopback the machine is the
perimeter so the rows written before the room existed were the operator's), it is a **required
argument** in `src/db/**` (so a read that forgets whose rows it wants **does not compile**), and
the **narrowest** reading is the default in the three process-wide stores (so a caller that forgets
breaks the product rather than leaking it). **One place** builds the SQL
(`src/db/scope.ts` — `personPredicate`), and the campaign's four statements carry the owner in
their `WHERE`, so the pool's bound and the pool's owner are checked in the **same statement**.
**The id is not the question — the owner is.** **M8-T3 — the shop is per session** is built
(D-079, which **amends D-071 §3**): the store's mutable state — the basket, the promo code, the
stock, the **search cache**, the accounts and the orders — lives in a **world** per visitor, and
the catalogue stays shared. The **arena names the world** (the PM's answer: *"ให้สนามตั้งชื่อโลก
เอง"*): a **uuid v4** per run chain, seeded into the run's browser as the **one** cookie it starts
with (`src/domain/shop/world.ts`, `src/runner/orchestrator/shop-worlds.ts`). Only a uuid v4 is a
world's name — `world=main` would put every visitor in one shop, and a v1 uuid can be guessed —
and the store's own copy of that rule is compared with the arena's **name by name** in a test.
**The world's name is a capability**: whoever holds it can read that shop's basket, its accounts
and its orders, so it is held in the arena's **process memory**, expires after an hour, is
compared as a **digest**, and **never** reaches the plan, the evidence, the report, the URL, the
database or the client. A run's context holds **that cookie and nothing else**
(`src/domain/runs/isolation.ts` → `findSeedBreaches`; the seed goes in **after** the emptiness
check and the context is checked again afterwards), and a **follow-up run inherits the parent's
world**, so the Explorer and the Chaos Tester carry on in the same shop. The **34 seeded-defect
probes still pass**, and the new guard is proved by **12 mutations, 12 red**. **M8-T4 — the room is
open** is built too (D-071 §8): the arena serves the shop's pages **from its own origin** and
forwards them to the store on loopback, server-side (`src/app/shop/[[...path]]/route.ts`,
`src/runner/shop/shop-proxy.ts`) — the frame points at the arena and the browser never learns the
store's address, while the **runner still drives the store directly** and the navigation guard is
unchanged. The **published paths are a closed list** (`src/domain/shop/store-paths.ts`), and the
store's **back door** (`/__test__`) has **two locks** — the list and the namespace — which are
**told apart**, because two layers that cannot be told apart are one layer that cannot be proved
(the back door's own reason stays on the server, and the visitor's answer is the same *not found*
any unpublished path gets). The proxy **strips `X-Demo-Reset`** (D-024), **does not carry the
arena's session cookie** to the shop (a credential, D-071 §7 rule 2), and **replaces the client's
`world` cookie** with the one the arena holds — a client cannot choose which shop it walks into
(D-079) — and the links and the `Location` header are rewritten to `/shop/…`. **The PM changed
this task's own instruction while it was built**: the store's **auth pages are published**
(`m1-guard-the-gate` is *about* them) and the **proxy rate-limits the shop's door** (60 attempts
per 15 minutes per caller); the PM's second answer keeps the **reset global** and the
confirmation says so, in English and Thai. **M8-T5 — the pages are per person** is built too (D-084): the live screens are **one screen per person**, and the person is **never the request's to choose** — it is what the request's own **cookie** proves, asked **once** (`src/app/_lib/caller.ts`) and the same way everywhere (`src/app/_lib/scope.ts`), because a second copy of "who is calling" is a second answer. The screen's key is `kind:person:id` (`src/runner/orchestrator/run-progress.ts`), so a request that names somebody else's screen finds **nothing there** — a 404, not an empty panel dressed up as *"nothing happened"*. A run's row is written when the run is **over**, so while a run is happening the row that says whose it is does not exist yet: **two authorities answer, in a fixed order** (`src/runner/orchestrator/run-ownership.ts`) — the **live registry** while the run is in flight, the **rows** (read through the caller's scope) once it is over — and the handover has **no gap**, because the row is written **before** the live entry is released. **"Nobody" has three spellings** — a row's `NULL`, a value's `undefined` and the **empty id** — and all three mean the same thing (`scopeOwns`), so the two layers cannot disagree about it. The picture route asks **whose run** it is and refuses a stranger at the door (**403**) **before the store is opened**; the owner gets the store's own *"not in the store"* (**404**), and the difference between the two answers is the proof. **M8-T6 — the milestone's own proof** is built too: one script (`tools/proofs/m8-mutation-proof.py`), one throwaway git worktree, **111 mutations, 111 red** — **32** for T1, **22** for T2, **12** for T3, **15** for T4, **11** for T5, **7** for the board and the report, **3** for the 404, **3** for the **id guard**, **2** for the **citation guard** and **4** for the **decision-number
guard** (**D-093**: the mutation ids are namespaced — **M801–M892**, **M996–M1016** and
**M1101–M1154** — and `tests/unit/proof-ids.test.ts` holds that one id names one guard in one proof
**and** that a citation reaches a guard, so a collision cannot land silently again; **D-095**: the
decision numbers are the same shape — `tests/unit/decision-citations.test.ts` holds that one number
names one decision, that a citation reaches a decision, that every decision from **D-071** on says
which milestone it belongs to, and that **every file the sweep reads is readable as text**). **The gate is met**: two people sign in, each runs a mission, and neither can see **or touch** the other's — the **4 e2e** put two real people in two browser contexts and showed that neither hunt, neither live screen nor one person's picture is the other's, that a **plan id is a handle and not a credential** (Grace takes Ada's plan id off the wire, names herself on the approval, and is refused), and the unit tests hold the other half — a plan cannot be **spent**, a hunt cannot be **settled or released**, a run cannot be **finished**. **The door's honest answer for a forgotten password** (D-071 §6, **D-087**) is built too: the arena has **no reset path** — no link, no administrator's page, and no copy of the password (it is only ever a `scrypt` hash) — so `src/domain/people/forgotten-password.ts` says so plainly, in English and Thai, and says who to ask instead; a page that promised a recovery it cannot deliver would be a dead end (M855, red).

**The detective's board is per person** (D-088, the PM's answer: *"แยกตามคน ในเบราว์เซอร์เดิม"*), and the honest finding comes first: **nothing had leaked** — the board was keyed by the hunt alone and the hunt is the person's own, so the guarantee was **incidental**, leaning on another rule. The key now names **both** (`bot-boss-arena:board:<personId>:<campaignId>`, both parts URI-encoded), the old board is **adopted** rather than deleted, and **nobody** (the empty id) gets no board at all. The PM's other answers: another person's report page answers **"not found"** (already the behaviour, and the rehearsal **measured** the 404); the demo store on 3101 is **not** restarted until M9 lands; and **M8 is not signed off** — the PM asked to see something more first, and **`tools/room-rehearsal.mjs`** is it: the room walked by hand, in seven pictures.

**That rehearsal found a real defect — in the arena's own report page** (D-089). A hunt that had never run a wave was shown *"The hunt never ran a wave."* and *"Every wave found something."* **on the same screen** — the first true, the second not, and the second is the one a reader takes away (a hunt that never started reads as a hunt that was thorough). The cause was structural: the sentence was written into the **page**, not computed from the rows. It is fixed in the domain (`emptyWavesSentence` — **two reasons, two sentences**, computed from the *waves*, not from the empty list it sits under) and the page now renders the builder's words; the builder still writes **no free text**. The field is **not** called a note — the report's own guard (`/note|board/`) would have tripped for the wrong reason, and **it was not weakened**.

**The same rehearsal turned up a second defect — the room's 404 answered about the wrong kind** (D-091, the PM's answer: *"แก้หน้า 404 เดียว ให้ครอบคลุมทั้งสอง"*). It said *"No mission is registered under that id"* — **true for a mission, false for a path, a hunt and a run** — and the case a **stranger** asks for is exactly a **hunt**: the second person, asking for the first person's hunt, was told about the **catalogue**. **One page now answers for all four with one true sentence** — *"There is nothing to show for that id here"* — which says nothing about **existence** and nothing about **ownership**, keeps the *"not a temporary outage"* reassurance and speaks **both** languages. The words live in the domain (`src/domain/arena/not-found.ts`), a pure judgement holds them to a **rulebook** (no claim about a *kind*, no claim about an *owner*, the reassurance present), and the page renders them and **adds none of its own** — the page's own copy would be a sentence no test could fail. **3 more mutations** (M1014–M1016), **+14 unit**, **+3 e2e**, and the stranger's e2e now reads the body.

**M9 is built and signed off — the roguelike** (D-072, D-073, D-077, D-080, D-081; **the PM signed
it off on 2026-11-14** — *"เซ็น m9 แล้วเริ่มขั้นตอนถัดไปได้เลย"*). Every playthrough rolls a **new
level**: the model authors it, and the character carries **one item** whose benefit depends on a
condition. **A boss is composed, not invented** — a **family** plus a **variant**, drawn from a
closed catalogue (`src/domain/rogue/fault-grammar.ts`), so "every boss the game can make" is a
**number** and every boss is **judgeable**: a family whose judge no check kind can express is
refused by the schema. The **secret has two faces** — the guarantee is public, the symptom and the
family id stay on the server, kept apart by a lint rule and a scanner that can both be shown to
fail. **M9-T2 — the level descriptor** is built too: the level is **two files** (the public one
imports no catalogue, the private one holds the boss), a public level carrying a private field is
refused, an objective that spends the symptom's words is refused, and the route must walk the pages
the scenario walks. **M9-T3 — the shop's active scenario** is built as well: the shop reads its
**products**, its **rules** and its **armed fault** from the scenario the world carries
(`demo/scenario.mjs`, `src/domain/rogue/scenario.ts`), and the **default scenario is derived** from
the code it came from — the catalogue is the catalogue, the rules are the rules, and the armed
faults are the registry's shipped flags — so it cannot drift and the characterisation tests still
pass **unchanged**. The **arming door** (`POST /__test__/scenario`) answers only to a request
carrying `X-Demo-Reset: 1`, exactly like the reset hook, and is **not in the runner's
allowlist**; the arena's way through it is server-side (`src/runner/shop/arm-scenario.ts`), checks
the scenario **before** the socket, and never puts the world's name — a **capability** (D-079) —
in a reason. **M9-T4 — the generated pages** is built too: the shop's wording is a **catalogue**
of copy slots (`demo/pages.mjs`), one group per page archetype plus the shop's own identity, and
a level writes **only the copy** — the words that make a level feel like a different shop. The
words a **finding is read through** ("Subtotal", "In stock", "Add to cart") are the **shop's own**
and there is no slot for them: a level that could rewrite them could write a finding off the
page. Every word is bounded by a schema and reaches the page through the shop's own `esc()`, so a
word that carries markup is **text on the page**, never markup in it. The arena holds its own
copy of the same shape (`src/domain/rogue/page-content.ts`, Zod) and a unit test holds the two
checkers to each other. The **default pages are unchanged** — the shop nobody armed renders the
shop of today **byte for byte** (proved against the shop at `HEAD`), and a checked-in fixture
locks the shop's wording in place. The arming door now takes the **words** as well as the
scenario and applies them **together**: both, or neither. **M9-T5 — the level's own allowlist**
is built too: a level's run is held to the **level's** paths, not to the demo's whole shop. The
paths come from a **closed table** (`src/domain/rogue/level-allowlist.ts`) that says what each
kind of page reaches — its own path, and the operations **it owns** (the basket's add, change and
removal belong to the **basket**, not to the page the click came from, or the grammar's search boss
could never be judged) — so a level says which kinds it walks and never names a path; a level that
walks **every** kind may touch exactly what a demo mission may touch and no more, and the table is
held to the demo's own list. The
**product ids are the level's own**, matched exactly. The **arming endpoint is never one of
them**: the table names no back-door path, the builder **refuses** a table that does (the table
is a parameter, so that refusal can be **shown** to fail), and the namespace is named in one
place — the same place the proxy refuses it for the room's visitors. **M9-T17 — the app
catalogue** is built too (D-085): the thing under test is a **parameter**, so a level is a
**project under test** and not a coffee shop. The app kind brings the **kinds of page** it has,
the **paths** each reaches, the **shape of its content**, the **shape of its scenario**, its
**copy slots** and its **areas**; the level brings only what varies. The **catalogue is closed**
(`src/domain/rogue/app-kinds.ts`) and an app nobody knows is **refused** with the catalogue's own
reason; the shop's own data moved into its own app module (`src/domain/rogue/apps/shop.ts`) and
**its behaviour does not move** — the default scenario's bytes and the default pages are what
they were, and the **34 seeded-defect probes pass unchanged**. The **app kind carries no fault
family**: the families stay in the **private face** (`fault-grammar.ts`), keyed by the app, because
the app kind is a shape a client may import and a catalogue that carried the boss's answer would
put the answer in the wrong place. The level and its app are held to **one** judgement
(`src/domain/rogue/level-app.ts`), so the private level and the public one cannot disagree. The
shop's **scenario names the app it arms** (`app: 'shop'`, optional — absent means the shop), and
the shop refuses a scenario that names another app. **99 mutations, 99 red.**

**M9-T18 is built — the second app, the task board** (D-094). A **world is one app**, and the app is
the **scenario's answer**: the board's scenario says `app: 'task-board'` (required, so a board cannot
be armed into the shop), the shop's names nothing, and absent means the shop — one rule, one
function (`appOfScenario`, `demo/apps.mjs`), read by the store's dispatcher, the store's scenario and
the store's arming door alike. The store's **router dispatches once**: a board's request never
reaches a shop's handler, a shop's request never reaches the board's, and **each app's own paths 404
in the other's world**. The words are checked against **that app's** catalogue, and the arming door
still takes the scenario and the words **together — both, or neither**. The board brings its own
**surfaces** (board, card, sprint, filter), its own **reach** table (the move belongs to the board,
the way the basket's operations belong to the basket), its own **copy catalogue**
(`demo/board-pages.mjs`), its own **rules** (the sprint's capacity) and its own **fault registry**
(`demo/board-defects.mjs`, every entry shipping **off**). Its four families are proved through the
**real** check — the real verifier over the real executor's outcomes against the real pages in a real
browser — **on → the check fails, off → it passes**, and `TB-01` is a **rule** (`amounts_match`, the
board's own total against the board's own points) so its failure is a `confirmed_failure` while the
other three are values and say `suspected_defect`. The board's default words and pages are locked by
**two checked-in fixtures**, and the shop's behaviour does not move: the 34 seeded-defect probes pass
unchanged. The **narrowing is written once per app** (`shopScenario`, `boardRules`) and each refuses
rather than guesses; the casts that were there before are gone. **112 mutations, 112 red**
(`tools/proofs/m9-mutation-proof.py`, M1212–M1224). **M9-T19 is built too** (D-097): the **desk**
and the **helpdesk** are apps like the board — one rule (`appOfScenario`) read by the store's
dispatcher, its scenario and its arming door alike, so each app's paths 404 in the other's world,
and each brings its own words, its own pages and its own faults. **M9-T6 is built** (D-098):
migration **v6** gives the game its **levels**, the runs that play them and the person's own
inventory — the level and its boss are **two rows** (the public table has no column that could hold
the family id), the item's catalogue stays **code** (the ids in the rows are plain text, like
`lead_id`), and the item's **effect is recorded when it fires**. The whole M9 proof is **146
mutations, 146 red** — and three of them had to be **re-aimed** and one **added**, because they
named a path no test walked. **The item half is built** (M9-T13–T16): the item's category (one
relic, one condition, and the report saying whether it fired), the inventory (a run that filed a
finding earns an item, and the server keeps whose it is), the item's effects in the run (each
effect changes the run exactly as it says, and no further), and the item half's **own rule-9
proof** — **68 mutations, 68 red**, with three guards that had no test that could fail each
**given** one rather than a test weakened. **And the item's two languages were checked against
each other** (2026-11-21 ✅ ✅): an item's English and its Thai must name **the same game
nouns** ✅ ✅ — the accountant's eye said *"lead"* ✅ ✅ while its Thai said *"เบาะแส"* ✅ ✅ (a
**clue** ✅ ✅), and the guard that could have seen it ✅ ✅ (the catalogue's own *"the Thai is
not the English"* ✅ ✅) could not ✅ ✅ ⚠️ ✅, because the two sentences were **not identical**
✅ ✅ — they were **about different things** ✅ ✅ ⚠️ ✅ (**M2087** ✅ ✅). **The level's door is built** (M9-T10, D-103): the
**third** door, beside the mission's door and the hunt's door. It does **three** things and
everything else is derived — it draws the level (D-099), it **arms the shop** for that level in a
**world of its own**, and it runs the plan — and the plan itself is **derived by pure code** from
the level (M9-T11), because a door that wrote its own plan would be a **second answer** to *"what
does this level mean?"*. **The browser may send two things and nothing else**: `prepare` carries
**no parameters at all** (a body that named a level would be a request choosing its own boss, and
the boss is the private face, D-072 §5), and `confirm` carries the plan's **id** and the **name**
of the person approving it — **the plan itself is not sent** (D-044). **The world's name is a
capability** (D-079): it reaches neither the plan, the evidence, the report, the URL, the
database nor the client, and a plan whose world has gone is refused with `NO_WORLD` — a run in
another world would walk a shop that is not the level's and **call it a clean run**. The level
and its boss are written down **before** the shop is armed, and the **eleven refusals are words
with their own codes** (`NO_SCENARIO` and `WRONG_SHAPE` are two on purpose). The e2e is **92
passed** and the T10 half of the M9 proof is **38 mutations, 38 red** (M1323–M1360).

**And the proof itself found a defect in the harness, not in the product** (D-104): a test file
that cannot be **collected** exits 1, and every proof script read that non-zero exit as *"the
guard went red"* — **six mutations had been recorded as proved that had proved nothing**. The
rule is now **one rule in one place** (`tools/proofs/proof_rules.py`) and it says **five** things
— `GREEN`, `RED`, `SYNTAX`, `BROKE`, `ERROR` — it asks for the **failed test** first, and **the
whole tree travels** into a proof's worktree, not only the files the proof names. The M9 proof's
first full run under the new rule found **three** things the old rule would have hidden: **61
mutations were REFUSED** because the proof's own file list had drifted, **M945 stayed green**
(the test was **strengthened**), and **M967/M968 read as BROKE** (re-aimed, not weakened). **No
test was weakened.**

**M9-T12 — the level's report — is built** (D-105). The report **reads the level's rows** and never
**redraws** the level (D-072 §7 rule 4): `findLevel` asks the `levels` row in a **scoped**
statement, and the boss is read from the row's **brief**. **One conflict was recorded rather than
settled silently**: the plan's row says *"its boss **family**"*, and D-072 §5 says the family id is
the **private face** and stays on the server — **the spec wins**, so the report names the boss by its
**code** (`BOSS-07`, a name that says nothing), its area, its difficulty, its name in two languages
and the promise the shop makes, and the family id reaches neither the report, the page, the browser,
the evidence nor the database. A brief that carries a `familyId` is **refused by the parser**, not
**trimmed** — a trimmed brief would still have been *offered* to the parser, and the offer is the
thing to refuse. The **`levelMode`** label is the level's **author** (`procedural` | `llm`) and sits
at the **report's root** beside `plannerMode` — the arena has **no export yet** (JSON and Markdown
are **P1**) and a label that lived only in a page would be lost the moment the report was exported.
Every sentence the level's block shows is **looked up** by a word the row holds, so the builder
writes **no free text**. The **item** is not in the report yet: a level's run is not in the
inventory's reach, and the report says nothing about an item it cannot see. The e2e is **93
passed**, the T12 half of the M9 proof is **17 mutations, 17 red** (M1401–M1417), and the whole
M9 file measured **265 out of 265** at the **committed** tree — measured 2026-11-13.

**And the harness found a second defect in the harness** (D-106): the rule asked *"could the file
be parsed?"* **before** it asked *"did a test fail?"*, so a guard whose **subject** is a
`SyntaxError` thrown at run time — *"a value that is not JSON"* — was read as a file that does not
parse, and **M1408 was filed as a broken mutation when it was really red**. The failed test is now
asked for **first**, and the parse error only when no test failed — a file that does not parse never
ran, and a file that never ran cannot have a failed test. **P119** is the new mutation, and **it
stayed green the first time round**: the new test had wrapped the error in an assertion, so the word
`SyntaxError` never reached the start of a line, and the test was **strengthened** to the shape
M1408 really has. **No test was weakened.**

**M9-T20 — the fifth app, the program — is built** (D-107). The program is the **ledger** and the
**terminal** is its **page**: the PM's name correction is recorded, so the fifth app kind is
`ledger` and `terminal` is the name of its **surface** — `app: 'terminal'` is **refused by name**,
because a name that can lie is worse than no name (rule 8). The rule is **D-094's** rule applied a
fifth time and **no second rule was invented**: the ledger's scenario says `app: 'ledger'`
(**required**), one function (`appOfScenario`) is read by the store's **dispatcher**, the store's
**scenario** and the store's **arming door** alike, the store **dispatches once** (each app's own
paths 404 in the other's world), the words are checked against **that app's** catalogue, and the
world's paths come from the app kind's **reach table** — **`/terminal` and `/terminal/run`**, and
nothing else. **The terminal is a form, not a shell** (D-085 §3): the tester **types** with a
`fill` and presses **Run** with a `click` — the actions that already existed — and reads the output
with `read_text`, so **the permitted action set is not widened** (spec §9 rule 4); the `click` is
the one step that may change the target's state, so it carries **why**, and the text the tester
typed never reaches the evidence (D-036). The ledger holds **transactions** (the **kind** carries
the sign, so a number can never mean two things at once), its own **rules** (the minimum balance),
its own **words**, its own **faults** and **four named seams**. **One rule and three values**:
`LG-01` (`amounts_match`, the statement's total against the entries printed above it — both sides
the program's **own** numbers) is a `confirmed_failure`; `LG-02`, `LG-03` and `LG-04`
(`text_contains`) are `suspected_defect`. The **output block is always on the page**, so *"the
program said nothing"* is an answer the check can judge — an empty output is a **fail**, never an
**inconclusive**. **The terminal is not published in the room** (the PM's answer) and **there is no
level of the ledger to play** (*"ยังไม่มี level ของโปรแกรมให้เล่น"*), so the ledger is a project
under test that nobody has been sent to yet. **Proved on 2026-11-13:** the **15 mutations** (M1418–M1432) are in the proof and the guards are in
the tests — the proof over the whole file reads **280 mutations, 280 red**, and the suite is green
at **2142 unit** and **93 e2e**. **One finding was fixed rather than left alone**: M1429's first
form filed the program's family under another app **in the source**, where the catalogue's own
parse refused it at *import* — so the test file could not be collected and the harness read that
as `BROKE` rather than as the red it was (D-104, D-106). **The guard was real, but it stood where
no test could see it fail**, so it was **given a way to fail** (a run-time refusal in
`tests/unit/rogue-fault-grammar.test.ts`) and the mutation was **re-aimed** — **no test was
weakened**.

**M9-T21 — the app half's own guards — is built** (D-108). The five apps were proved **app by app**
(M9-T17 … M9-T20: each app's faults through the **real** check, each app's own task with its own
mutations), and what was left were the guards an app holds **about itself** — with **no test that
could fail**. There are **five** families of them, and the first is a **finding**: every app kind
holds **two lists** — the shapes it *performs* (`*_SCENARIO_SHAPES`) and the **plans** its drawer
draws them with (`*_SHAPE_PLANS`) — the grammar checks a family's shape against the first and the
drawer looks it up in the second, and **nothing held the two together**. A shape in the first and
not the second is a boss the catalogue offers and **nobody can be sent to play**: the drawer
refuses it and the level's door refuses the level. The two lists stay two lists — the plans are the
app's own numbers and the shapes its own vocabulary — and a **test** holds them together, the way
the copy bounds are held (D-085 §7's rule). The other four: the drawer **refuses a shape it does
not perform**; the drawer **never serves what the app cannot serve**; the **store refuses the words
of an app it does not host**; and **a world is one app** — the narrowing inside each app, which is
the second lock beside the store's dispatch (D-094). Each app has a **canary** (it must read its
own world and refuse the others'), so a narrowing that refused everything would not pass. **29 new
unit tests** and **20 new mutations** (M1433–M1452), and the app half's proof reads **82 mutations,
82 red** — and the **whole file**, run on the committed tree, reads **300 mutations, 300 red**. **One finding, fixed rather than left alone:** the five mutations that took the drawer's
refusal away **stayed green** — the content the drawer cannot serve **cannot arise from the drawer
alone** (the drawer builds it from the app's own plan, and the app's own schema accepts it), so the
refusal is a **last line**. The mutations were **re-aimed**: each now brings the **subject** into
being (the plan draws an empty catalogue) **and** takes the **protection** away — one guard, two
edits, and the reason is written down beside the mutation. **No test was weakened.**

**M9-T22 — the app brings its own plan, the person names it, and the board can be played — is
built** (D-110). The plan module held the **shop's** rules — its names, its account, its
catalogue, its walks — and refused every other app with one sentence about the shop, so a board, a
desk, a helpdesk and a program could not be played at all, and every new app would have meant
another `if` in the longest module of the roguelike. **The app brings its own plan** (D-085's rule,
one step further): the shop answers with its own steps and its own check, the board answers with
its own, and the plan module is left with what is the same for every app — binding the check to
its step, the budget, and the catalogue's judge. **The table is server-side, and the private-face
guard said so**: the first form put the builder on the app kind, and
`tests/unit/rogue-app-kinds.test.ts` fired — the app kind's modules are **in the client's reach**
(the public level names its app) and a walk table is keyed by the **family's own id**, which is the
boss's identity. The guard was right, so the app kind's shape is unchanged and the table lives
beside the level's plan (`src/domain/rogue/level/app-plans.ts`).

**The person names the app** (the PM's answer, D-110 §4): `prepare` carries the app and **nothing
else**, and the app is **public** — the catalogue is in the client's reach and the public level
names its app — so naming it says *what to test* and not *what is wrong with it*. **D-103's rule
does not move**: a `prepare` still names no **level**, so nobody chooses their own boss. The name
is checked against the catalogue before anything is drawn (`NO_APP`, with the catalogue's own
reason), the author is asked for **that** app, the **app's own** schema is asked about the
scenario, and the door arms **the app the level is a level of**. The app kind's public half gained
the app's **name** in two languages (not a level's to write — a level that could rename the board
would make the room's own buttons lie) and **`playable`** — a public statement about the arena and
not about the boss, held to the **server's** walks by a **test** (D-108's rule: two lists, one
test).

**The board is playable**: four walks — the sprint's points against the total the sprint prints (a
**rule**, so its failure is a `confirmed_failure`), the Done filter's list against an open task's
title, the move control named by what it announces, and the notice a sprint over its capacity must
print. **Every boss the board can offer is found**, through the real orchestrator, the real store, a
real browser and the real verifier: **on → the check fails, off → it passes**, for all four
families and all four variants — and the **door** plays it: a `prepare` that names `task-board`
arms the board in a world of its own and shows a plan that walks `/board` and `/sprint`, and
nothing the shop owns. The shape of the walk's own item grew a field: `price` is now `amount` (a
price, or a quantity of story points) and `state` carries the app's own state of a thing (a task's
column). The shop's refusals moved with the shop's rules, so **sixteen of the proof's anchors named
code that had moved** — the proof **refused to run** and said which mutation had gone stale and in
which file (D-104's own rule), and each anchor was **re-aimed at its new home**. **No test was
weakened.**

**M9-T23 — the desk brings its own walks, and the desk can be played — is built** (D-111), and it
is the **next step** that the sign-off named. The **desk** was an app (D-094 — the store hosts it,
a world's paths come from its own reach table, the grammar holds its four families) but not
**playable**: the plan module held only the shop's and the board's walks and answered a desk with
the **board's** sentence — *"the board has no walks yet"* — so a person who chose the desk was told
about the board. **A walk belongs to the app whose pages it reads**: the desk's walks live in the
desk's module (`src/domain/rogue/level/booking-walks.ts`), and the arena holds **its own copy of
the desk's selectors** (`src/domain/plans/booking-pages.ts`) — a copy is a thing that can drift, so
**a test holds the two to each other**. The desk's four walks are the day's total against the
prices above it (a **rule**, so its failure is a `confirmed_failure`), the slot that is already
gone, the control named by **what it announces**, and the notice a day over the desk's limit must
print — and **a walk that would fail for the wrong reason refuses to walk**: the control is asked
for by name only of a service that **can** be booked, and the notice is looked for only on a day
that is **really over** the limit. **The desk has no basket, no shipping and no tax**, so its walks
ask for no account and compare no money.

**And the drawer was wrong — a real defect, found by the desk's own boss.** The desk's shapes were
drawn with **one boolean** (*"this shape has a taken slot"*) while **BK-01's shape is a day with
three bookings**, so the desk's own boss could not be put on the page. The field became a **count**
(`takenSlot: boolean` → `takenBookings: number`) — in the **drawer**, not in the walk, because a
walk that compensated for a drawer that draws the wrong thing would judge the shop's mistake as the
desk's. **Fourteen new mutations** (M1474–M1487) and the proof over the whole M9 file is **335
mutations, 335 red**; **16 new unit tests** (the suite is green at **2214 unit (132 files)**) and
the e2e at **97 passed**.

**M9-T24 — the helpdesk brings its own walks, and the helpdesk can be played — is built**
(D-112), and it is the **next step** the sign-off named. The **helpdesk** was an app (D-094 — the
store hosts it, a world's paths come from its own reach table, the grammar holds its five families)
but not **playable**: the plan module held only the shop's, the board's and the desk's walks, so a
helpdesk was answered with a refusal that named **another app**. **A walk belongs to the app whose
pages it reads**: the helpdesk's walks live in the helpdesk's module
(`src/domain/rogue/level/helpdesk-walks.ts`), and the arena holds **its own copy of the helpdesk's
selectors** (`src/domain/plans/helpdesk-pages.ts`). The five walks are the queue's total against the
groups above it (a **rule** — both sides the helpdesk's own numbers — so its failure is a
`confirmed_failure`), the state a closed ticket is shown in, the ticket's handler, the report's
waiting line, and the queue's notice that an agent is over the limit.

**And the finding is worth keeping: a check that reads only the line the fault removes can never
fail.** HD-03's fault removes the *"Handled by"* line, so a check that read **that line** would find
**nothing** — and a check that found nothing is **inconclusive**, never a failure, so it could not
see the fault at all. So the walk reads **the ticket's card** — the whole ticket, the way a person
reads it — and a walk that would fail for the **wrong reason** refuses to walk: the card prints the
**customer** too, so the walk picks a ticket whose customer is **not** its handler, and the walk for
the over-limit notice counts the open tickets **each** handler holds and refuses a desk where nobody
is over. **And the drawer could have drawn a level no walk could see** — it drew the customer and
the handler **independently**, so **one level in a hundred** carried the same name in both columns
(and the demo's own six tickets never do, so the rule is the **desk's own**) — and the drawer now
keeps it: the customer is drawn from the people **without** the handler. **Sixteen new mutations**
(M1488–M1503) and the proof over the whole M9 file is **351 mutations, 351 red**; **19 new unit
tests** (the suite is green at **2233 unit (133 files)**) and the e2e at **99 passed**.

**M9-T25 — the program brings its own walks, and the game's first **write-walk** — is built**
(D-113). The PM's scope said *"ยังไม่มี level ของโปรแกรมให้เล่น"* and the PM then **lifted it**
(*"โปรแกรม (ledger) — ปลดขอบเขตเดิม"*), so the program is playable ✅ — and it is the first walk
that **may change the target's state** ✅. **The terminal is a form, not a shell** ✅ (D-085 §3):
the tester **types** with a `fill` ✅ and presses **Run** with a `click` ✅ — the actions the arena
**already had** ✅ — so **the permitted action set did not widen** ✅ (spec §9 rule 4) ✅; the click
is a **write** ✅ with **why** ✅ (D-035) and a person approves the plan first ✅ (D-051). Its four
walks are the program's own ✅ — the statement's total against the lines above it (a **rule** ✅),
the program saying it does not know a command ✅, the program saying a statement has nothing in it
✅, and the program warning about a balance below its minimum ✅.

**And the typed text must not reach the evidence — not even in the reason** ✅: D-036 replaces it
with a **length and a digest** ✅, and the plan record writes the step's `why` **whole** ✅ — so a
reason that repeated the typed text would write it down ✅. **The walk's first form did** ✅ — and
**the test caught it** ✅ before the proof did ✅. **And every check that asks whether the program
*said* something reads the output block** ✅ — always on the page ✅, so *"the program said
nothing"* is an empty answer a check can judge ✅.

**Every app in the catalogue can now be played** ✅ — the shop ✅, the board ✅, the desk ✅, the
helpdesk ✅ and the program ✅ — so the room's choice offers all five ✅, and the table's *"no
walks"* arm is **empty** ✅ (the refusal it would answer with is still **proved** ✅, asked for
**directly** ✅). The **demo store on 3101 was restarted** ✅ — it predated the program ✅ and
refused to arm one ✅ — and the PM's answer said, in the option's own words, that the store would
have to be restarted ✅. **What is left of the roguelike** is the **export** (the report as JSON
and Markdown ✅ — D-105 calls it P1 ✅) and the **item in the level's report** ✅ (the inventory
exists ✅, and a level's run is **not** in its reach ✅ — a **data model** question ✅).

**And one finding, fixed rather than left alone** ✅: the M9 proof's **last** mutation — *"the
server says every app can be played"* ✅ — **stayed green** ✅, because now that **every app has its
walks** ✅ the mutation **changes nothing** ✅ (the server's answer and the table's own answer are
the same list ✅). The defect it guarded is **conditional** ✅ — it only misbehaves in a state the
product is **not** in today ✅ (an app with **no walks** ✅) — so the mutation was **re-aimed at
that state** ✅: the table forgets an app's walks ✅ while the catalogue still says the app can be
played ✅ (the **shop's** row ✅ — the one app whose row had **no mutation at all** ✅). **No test
was weakened** ✅ — the guard that fires is the same one **M1470** fires from the catalogue's half
✅ — and the whole M9 file reads **369 mutations, 369 red** ✅.

**M9-T26 — the **export**: the report, leaving the arena as a file — is built** (D-114). The PM
chose **A1** ✅ — the **run's report** ✅, the page D-105 named ✅ — so the report now leaves the
arena as **JSON** ✅ (the machine's copy ✅) and **Markdown** ✅ (the person's copy ✅). **The export
is a view of the report, never a second builder** ✅: the **JSON is the report, as data** ✅ (the
same fields ✅, the same words ✅, the same statuses ✅, and **no second copy** of the report's
fields ✅), and the **Markdown is the report, written out** ✅ — every word it writes is a
**label** ✅, one of the export's **own words** ✅, or a **string the report holds** ✅. **Nothing is
softened** ✅: a run that found **nothing** carries **no finding** ✅, a check that could **not** be
judged arrives as **inconclusive** ✅ and never as *pass* ✅, and a finding that was **never
established** arrives with **no confidence** ✅. **Nothing private leaves** ✅ — no boss's family ✅
(D-072 §5 ✅), no world's name ✅ (D-079 ✅), no typed text ✅ (D-036 ✅) — and the **file name** is
built from the run's id with only the characters a file name may hold ✅. The **route** asks **four
things, in order** ✅: the **shared guard** ✅, the **room's door** ✅ (**401** ✅), the **format**
✅ (**400** ✅), and **whose run** ✅ (**404** ✅ — the report is read **through the caller's scope**
✅, M8-T2 ✅). **The hunt's report is not in this export** ✅ (the PM's scope ✅) — it is a different
shape ✅ and would be a second renderer ✅ — and the **item in the level's report** ✅ is still open
✅ (a **data model** question ✅). **Eleven new mutations** (M1522–M1532 ✅) and the whole M9 file
reads **380 mutations, 380 red** ✅ — and **two of the export's own guards came back green first**
✅ (they asserted a word appeared **somewhere** ✅ in a document that says a lot ✅), so they were
**made exact** ✅ and **no test was weakened** ✅.

**M9-T27 — the **item the run won** is in the report — is built** (D-115). D-105 wrote the item out
of the level's report and called it **a data model question** ✅ — and the **measurement** answered
it ✅: the inventory's row **already** named the run that unlocked the item ✅
(`person_items.unlocked_by_run_id` ✅, migration v6 ✅), so the story was **already written down**
✅ and what was missing was a **read** ✅ and a place to show it ✅ — **no migration** ✅, no change
to the model ✅, and nothing written down twice ✅. So the report now says what the run **earned**
✅ and not only what it **carried** ✅: the item's **id** ✅ (the fact ✅) and the **builder** looks
the rest up ✅ — the name ✅, the **boundary** ✅ (what it does *not* do ✅), and a sentence that is
**looked up** ✅, never assembled by hand ✅. **An item this build does not know is shown by its id**
✅ (the same rule the carried item follows ✅), and the boss's **family** never leaves the server
✅ (D-072 §5 ✅). The **read is scoped** ✅ — the run's id **and** the owner are asked **in one
statement** ✅ (M8-T2 ✅). **Two items are two things** ✅ — the tool in the hand ✅ and the reward
✅ — so they are **two panels** ✅ and neither borrows the other's words ✅. The sentence says **a
later run** ✅ and the rows back it up ✅: the item is unlocked **after** the run ✅ and equipped
**before** one ✅, so this run could not have carried what it earned ✅ ✅. **And the first unlock
stands** ✅ — a later run that earns the same item finds **nothing** ✅, so its report says
**nothing** ✅ about a reward it did not win ✅ ✅. **One finding came out of it** ✅: the write
answered **`saved: true`** ✅ even when the row was **not** written ✅ — a **label that can lie**
✅ (rule 8 ✅) — and it is fixed ✅ (`saved: false` ✅ and the reason ✅, with the first run still
the one the row names ✅ ✅). **An adversarial review found two more gaps** ✅ — the **page
wiring** had no check that could fail ✅ (the e2e's positive branch needs an item to have been
earned ✅, and only some bosses drop one ✅), so the page's own source is now read and held ✅
✅ (M1545 ✅ ✅) — and the earned panel **promised** what the arena would not do ✅ (the
**purse** ✅ — *six more actions* ✅, a refused effect ✅ ✅), so its boundary now carries the
**refusal** ✅ ✅ instead ✅ ✅ (M1546 ✅ ✅). **Fourteen new mutations** (M1533–M1546 ✅) and the
whole M9 file reads **394 mutations, 394 red** ✅; **no test was weakened** ✅. **And an adversarial review found
three of the new guards had no mutation of their own** ✅ — they were true ✅ and never broken ✅,
which is a check that cannot fail ✅ (rule 9 ✅) — so **three mutations were added** ✅ (M1542–M1544
✅) and **one was re-aimed** ✅ (M1537 ✅: it had been going red through a **parameter mismatch**
✅ rather than through the **scope** ✅ it names ✅). **The inventory still has no screen of
its own** ✅ — a person can read **what a run won** ✅ but cannot **browse** what they hold ✅ —
and that is written down in `docs/LIMITATIONS.md` ✅ rather than quietly left out ✅.

**M9-T28 — the **hunt's export**: the hunt's report, leaving the arena as a file — is built**
(D-118). The PM chose **A** ✅ — the **hunt's report** ✅, the other half of D-114 ✅ ✅. **The
export is a view of the report, never a second builder** ✅: **one builder** ✅
(`buildCampaignReport` ✅) that the **page** renders ✅ and the **file** is a view of ✅ ✅, so the
file and the screen cannot disagree ✅ ✅. The **JSON is the report, as data** ✅ (the same fields
✅, the same words ✅, **no second copy** ✅), and the **Markdown is the report, written out** ✅ —
every word it writes is a **label** ✅, one of the export's **own words** ✅, or a **string the
report holds** ✅ ✅ ✅. **Nothing is softened** ✅: a hunt that found **nothing** carries **no
findings** ✅ ✅, a hunt that is **not over** says it was **not won** ✅ ✅, and the sentence under
*"the waves that found nothing"* ✅ ✅ is **the report's own** ✅ ✅ — and **true in every state**
✅ ✅: *"No wave ran…"* ✅ ✅, *"Every wave found something."* ✅ ✅, and — **the PM's third
sentence** ✅ ✅ (2026-11-18 ✅ ✅) — *"Some waves found nothing."* ✅ ✅ ✅, so a file cannot
contradict the table it writes above it ✅ ✅ ✅ (D-089's own lesson ✅ ✅, one state further on
✅ ✅). **Nothing private leaves** ✅ — no player's **notes** ✅ (the board lives in the **browser**
✅, D-052's second rule ✅ ✅), no boss's **family** ✅ (D-072 §5 ✅), no typed text ✅ (D-036 ✅) —
and the **file name** is built from the hunt's id with only the characters a file name may hold
✅ ✅. The **route** asks **four things, in order** ✅ ✅ — **one rule, two routes** ✅ ✅ (a second
order would be a second answer ✅): the **shared guard** ✅ (**403** ✅), the **room's door** ✅
(**401** ✅), the **format** ✅ (**400** ✅), and **whose hunt** ✅ (**404** ✅ — the report is read
**through the caller's scope** ✅, M8-T2 ✅). **An adversarial review** ✅ ✅ — six lenses ✅ ✅ and
two skeptics per finding ✅ ✅ — found **three** ✅ ✅ ✅: the file contradicting itself ✅ ✅ (the
third sentence ✅ ✅ ✅), no guard for the mixed state ✅ ✅ (**M1017** ✅ ✅), and the boss line
reading backwards ✅ ✅ (*"1 of 5 shields broken"* ✅ ✅ — **M1558** ✅ ✅). **Thirteen new
mutations** (M1547–M1558 ✅ and **M1017** ✅ ✅) and the whole M9 file reads **406 mutations, 406
red** ✅ and the M8 file **112 mutations, 112 red** ✅ ✅; **no test was weakened** ✅. **The hunt's
report still carries no item** ✅ — a hunt is not a run ✅ — and that is the report's own shape
✅ ✅ rather than a thing the export left out ✅ ✅.

**M9-T29 — the **inventory's screen**, and the level's door **carries an item** — is built**
(D-119). The PM chose **A** ✅ ✅ — the screen **and** the door ✅ ✅ ✅ ✅ ✅ ✅. **The screen of
its own** ✅ ✅ (`/inventory` ✅ ✅ ✅ ✅) reads the **person's own rows** ✅ ✅ ✅ ✅ through the
caller's scope ✅ ✅ ✅ ✅ (M8-T2 ✅ ✅ ✅ ✅) ✅ ✅, and shows the item's **name** ✅ ✅ ✅ ✅, **when
it fires** ✅ ✅ ✅ ✅ (the condition ✅ ✅ ✅ ✅ — **every word looked up** ✅ ✅ ✅ ✅, comparison
and number ✅ ✅ ✅ ✅), **what it gives** ✅ ✅ ✅ ✅ and **what it does not do** ✅ ✅ ✅ ✅ (the
boundary ✅ ✅ ✅ ✅ — and the **one** item whose effect the arena will not use ✅ ✅ ✅ ✅ says so
✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅. **And the level's door carries it** ✅ ✅ ✅ ✅: the `prepare` ✅ ✅
names the **app** ✅ ✅ ✅ ✅ (D-110 ✅ ✅ ✅ ✅) **and** the **item** ✅ ✅ ✅ ✅ — and **nothing
else** ✅ ✅ ✅ ✅ ✅ ✅, so a request naming a **level** ✅ ✅ ✅ ✅ is still refused ✅ ✅ ✅ ✅ ✅ ✅
(the boss is the private face ✅ ✅ ✅ ✅ — D-072 §5 ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅. **The
item's id is public** ✅ ✅ ✅ ✅ (the catalogue's ✅ ✅ ✅ ✅ — *what to carry* ✅ ✅ ✅ ✅, not *what
is wrong* ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅, and **the server checks it** ✅ ✅ ✅ ✅ ✅ ✅ (D-073 §3's
rule 2 ✅ ✅ ✅ ✅ ✅ ✅): the person must **hold** it ✅ ✅ ✅ ✅ ✅ ✅, and the two refusals say
different things ✅ ✅ ✅ ✅ ✅ ✅ (`NOT_OWNED` ✅ ✅ ✅ ✅ / `UNKNOWN_ITEM` ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅
✅ ✅ ✅ ✅. **Thirteen new mutations** (M1559–M1571 ✅ ✅) and the whole M9 file reads **428
mutations, 428 red** ✅ ✅ (M1572–M1580 ✅ ✅ and M1018–M1019 ✅ ✅ came later ✅ ✅); **two anchors were re-aimed** ✅ ✅ ✅ ✅ (M1357 ✅ ✅ ✅ ✅ and M1472 ✅
✅ ✅ ✅ ✅ — the door's body changed ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ and **no test was weakened** ✅ ✅ ✅ ✅ ✅
✅ ✅ ✅ ✅ ✅ ✅.

**M9-T30 — the hunt's report names what each wave earned — is built** (D-121). The PM chose **the
rows decide** ✅ ✅ ✅ ✅ — over making a hunt's wave able to earn an item ✅ ✅ (a change to the
hunt's **design** ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ and over treating the work as already delivered ✅ ✅ ✅ ✅
✅ ✅ ✅ ✅. **And the rows were measured before anything was built** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅: the live
database ✅ ✅ — **2,465** runs ✅ ✅ ✅ (**596** a hunt's wave ✅ ✅ ✅ ✅, **121** a level's run ✅ ✅
✅ ✅, **0** both ✅ ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ and **5** item rows ✅ ✅ ✅ ✅ (**5** naming a **level**
run ✅ ✅ ✅ ✅ ✅ ✅ ✅, **0** naming a **hunt's** wave ✅ ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅ — because
only a **level** run earns an item ✅ ✅ ✅ ✅ ✅ ✅ ✅ (a hunt's wave is a **mission** run ✅ ✅ ✅ ✅
✅ ✅ ✅, and a mission run has no boss ✅ ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅. **So the report says the
truth** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅: the list is **empty** ✅ ✅ ✅ ✅ and the sentence under it says **no wave
of this hunt earned an item** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — **three facts, three sentences** ✅ ✅ ✅
✅ (none ✅ ✅ ✅, some ✅ ✅ ✅, every ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅, every one **looked up** ✅ ✅ ✅ ✅ ✅ ✅ ✅,
so the **file** ✅ ✅ ✅ ✅ cannot contradict the table it writes above it ✅ ✅ ✅ ✅ ✅ ✅ ✅ (D-089's
lesson ✅ ✅ ✅ ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅. **The read is scoped** ✅ ✅ ✅ ✅ (the runs' ids ✅ ✅ ✅
and the owner ✅ ✅ ✅ in **one** statement ✅ ✅ ✅ ✅ — M8-T2 ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ and **no
migration** ✅ ✅ ✅ ✅ (the rows already name the run that earned it ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅.
**Ten new mutations** (M1572–M1579 ✅ ✅ ✅ ✅ and M1018–M1019 ✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ — **and a
finding** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅: the **standing guard** ✅ ✅ ✅ ✅ did not cover the M9 proof ✅ ✅ ✅ ✅
✅ ✅ ✅ ✅ (nor two others ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅), and its reader ✅ ✅ ✅ ✅ understood only the
**literal** spelling of a mutation's file ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — so **thirteen** files ✅ ✅ ✅ ✅ the
M9 proof writes ✅ ✅ ✅ ✅ were missing from its own command ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — a person
copying it ✅ ✅ ✅ ✅ would have got thirteen mutations **REFUSED** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅
✅ ✅ ✅. **The guard was fixed** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ (it resolves the **constants** ✅ ✅ ✅ ✅ ✅ ✅
✅ ✅ and reads the **docstring** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — not the whole script ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅
✅, where a mutation's **own anchor** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ quotes the line it removes ✅ ✅ ✅ ✅ ✅ ✅
✅ ✅ ✅ ✅) ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ and **three scripts** ✅ ✅ ✅ ✅ ✅ ✅ ✅ were added ✅ ✅ ✅ ✅ ✅ ✅
✅ ✅ — one of them did not have the **seam** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ that lets the guard make it
stale ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ — and **M1580** ✅ ✅ ✅ ✅ ✅ ✅
✅ proves the new coverage can fail ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅.

**The PM marked everything that is finished — 2026-11-19** (D-122) ✅ ✅ ✅. *"เซ็นผ่านทั้งหมดที่ทำเสร็จ แล้วทำขั้นตอนถัดไป"* — *"sign off on everything that is finished, then do the next step"* ✅ ✅ ✅. **The mark covers** ✅ ✅ ✅: the **eight tasks built after the 2026-11-14 sign-off** ✅ ✅ ✅ (M9-T23 … M9-T30 ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅) and the milestones whose **gate** was met but whose **own mark** was never recorded ✅ ✅ ✅ — the arena's **M2**, **M3**, **M4**, **M5**, **M6** ✅ ✅ ✅ ✅ ✅ ✅ and the extension's **E1**, **E3**, **E4** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅. **It is a decision, not work** ✅ ✅ ✅ — no line of code, no migration and no rule changed because of it ✅ ✅ ✅ ✅ — and it does **not** reach the extension's **E5** and **E6** ✅ ✅ ✅, which were **not finished** then ✅ ✅ ✅ — **E6** was signed on **2026-11-19** ✅ ✅ (D-124 ✅ ✅) and **E5** on **2026-11-21** ✅ ✅ (D-151 ✅ ✅) ✅ ✅.

**M10 — the game's layer — is built, and the PM signed it off on 2026-11-21** (D-125 … D-151 ✅ ✅ ✅). It is the
UX the PM asked for in `docs/GAME.md` §7–§8 ✅ ✅ ✅ — *"มันไม่เป็นเกมเลย UX งงมาก ไม่สนุก"* ✅ ✅
✅ — and **the PM chose the order** ✅ ✅ ✅ (2026-11-19 ✅ ✅ ✅): *"ข้อ 0 ก่อน — บั๊กจริง 3 ข้อ แล้วค่อย
UX"* ✅ ✅ ✅ (the three **real** defects of §7.8 ✅ ✅ ✅, then the UX ✅ ✅ ✅), *"ทั้งสองอย่าง — เริ่ม
A + C + F"* ✅ ✅ ✅ (a win/lose game **and** a thinking game ✅ ✅ ✅), and *"เพิ่ม แต่มีทางปิดและไม่ทำ
e2e เปราะ"* ✅ ✅ ✅ (sound and animation, with an off switch ✅ ✅ ✅). **M10-T1 — the quick look can
be bought** ✅ ✅ ✅ — the market's five looks had a **price and no way to buy them** ✅ ✅ ✅ (the
PM's own finding ✅ ✅ ✅, §7.8 item 1 ✅ ✅ ✅), and now they are bought **the way a probe is
bought** ✅ ✅ ✅ — priced ✅ ✅ ✅, reserved from the pool ✅ ✅ ✅, and **approved by a person**
✅ ✅ ✅ (D-035 ✅ ✅ ✅). **A look claims nothing** ✅ ✅ ✅ (no check ✅ ✅ ✅), so it can never break a
shield ✅ ✅ ✅ and can never become a finding ✅ ✅ ✅; and — **the PM's answer** ✅ ✅ ✅, *"ไม่เข้า raid
— มองไว้คือการแอบดู"* ✅ ✅ ✅ — it **enters no raid** ✅ ✅ ✅, so the raid it looked at gives up
**no clue** ✅ ✅ ✅ and the wave names the look and **names no raid** ✅ ✅ ✅ ✅ ✅. The row records
it in a **column of its own** ✅ ✅ ✅ (`test_runs.look_id` ✅ ✅ ✅ — migration **v7** ✅ ✅ ✅,
additive ✅ ✅ ✅ — because a row that names a look in a column called `lead_id` would be a **label
that lies** ✅ ✅ ✅). **The proof is 19 mutations, 19 red** ✅ ✅ ✅ (`tools/proofs/m10-mutation-proof.py`
✅ ✅ ✅) and the **e2e walks the journey** ✅ ✅ ✅ — the button ✅ ✅ ✅, the plan ✅ ✅ ✅, **nothing
runs** ✅ ✅ ✅, and after the approval the raid's shield is **exactly as it was** ✅ ✅ ✅ ✅ ✅.
**One mutation stayed green and was dropped with its reason written down** ✅ ✅ ✅ — it removed a
word from a **type** union ✅ ✅ ✅, and a type changes nothing at run time ✅ ✅ ✅ — and the
**runtime** guards were named in its place ✅ ✅ ✅ (M1605 ✅ ✅ ✅, M1607 ✅ ✅ ✅, M1609 ✅ ✅ ✅).
**No test was weakened** ✅ ✅ ✅. **And the next steps came** ✅ ✅ ✅ — **M10-T2** ✅ ✅ ✅ (ข้อ 0.2 ✅ ✅ ✅ —
the command buys the probe the player chose ✅ ✅ ✅) and **M10-T3** ✅ ✅ ✅ (ข้อ 0.3 ✅ ✅ ✅ — the
command area confirms ✅ ✅ ✅), and then the **rest of the layer** ✅ ✅ ✅ — the **boss's bar** ✅ ✅ ✅
(M10-T7 ✅ ✅ ✅), a **rule and a value** saying different things ✅ ✅ ✅ (M10-T5 ✅ ✅ ✅), the
**sound switch** ✅ ✅ ✅ (M10-T9 ✅ ✅ ✅), **one word** for the game's nouns ✅ ✅ ✅ (D-150 ✅ ✅ ✅),
the **waves as a tree** ✅ ✅ ✅, the **name asked once** ✅ ✅ ✅ and the **screen in the order the
player needs it** ✅ ✅ ✅ — with the PM's **four answers of 2026-11-20** ✅ ✅ ✅ as **D-135 … D-138**
✅ ✅ ✅ ✅ ✅ ✅. **The proof reads 66 mutations, 66 red** ✅ ✅ ✅ and the suite is green at **2822
unit** ✅ ✅ ✅ with the **e2e at 121 passed** ✅ ✅ ✅. **And the PM signed it off on 2026-11-21** ✅ ✅
✅ — *"เซ็น m10 และ E5"* ✅ ✅ ✅ (**D-151** ✅ ✅ ✅), **together with the extension's E5** ✅ ✅ ✅ — so
**every milestone of the arena and of the extension carries a mark** ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅ ✅.

**M11 is built — the objective a person writes** (D-156, **built and proved** 2026-11-22; the PM's
three answers of 2026-11-22). The spec's P1 list names **user-configured test objectives** ✅ ✅ —
and until now every question the arena could ask was **the project's** ✅ ✅: five missions, five
seeded defects ✅ ✅. **M11-T1** is the **fourth door** ✅ ✅ beside the mission door ✅ ✅, the hunt
✅ ✅ and the level's door ✅ ✅ — **`/objective`** ✅ ✅ (`src/app/objective/page.tsx` ✅ ✅). The
person writes the question in **their own words** ✅ ✅ (**one field** ✅ ✅ — the PM's answer ✅ ✅:
**no translation** ✅ ✅, **no second field** ✅ ✅) and the arena's own labels stay bilingual ✅ ✅
(the house's rule ✅ ✅) — a person's question is **content** ✅ ✅, not a label ✅ ✅.

**The scripted planner refuses** ✅ ✅ (`NO_PLAN` ✅ ✅ — *"the project ships no plan for an objective
someone wrote — the model planner writes one, and this arena is running the scripted planner"* ✅ ✅),
so **the door needs the model path** ✅ ⚠️ ✅ and **no fallback, ever** ✅ ✅ (rule 8 ✅ ✅). The
**model planner** is shown the question ✅ ✅ in the person's own words ✅ ✅ (`src/llm/plan-prompt.ts`
✅ ✅) and its answer is held to the same schema ✅ ✅ as every other plan ✅ ✅. The plan is
**shown before anything runs** ✅ ✅ and **confirmed by name** ✅ ✅ (D-035 ✅ ✅); the browser names
the plan by its id ✅ ✅ (D-044 ✅ ✅) and the server runs **its own copy** ✅ ✅.

**The question is kept in a column of its own** ✅ ✅ — `test_runs.objective` ✅ ✅ (migration **v9**
✅ ✅, additive ✅ ✅, nullable ✅ ✅) — and the **mission** column stays **empty** for an objective
run ✅ ✅, so a row that named a mission and a row that named an objective **cannot be confused**
✅ ✅. The report **names** the question ✅ ✅ and is still a **function of the stored rows** ✅ ✅
(`src/domain/reports/build-report.ts` ✅ ✅), and the builder still writes **no free text** ✅ ✅.

**And the strength of a finding does not move** ✅ ✅ — D-041 ✅ ✅ and D-045 ✅ ✅ hold **unchanged**
✅ ✅: the strength is a property of the check's **kind** ✅ ✅, looked up in code ✅ ✅, and **not**
of who wrote the question ✅ ✅. So a check that compares the target's words with **something the
person wrote down** ✅ ✅ is a **value** ✅ ✅ and its failure is a **`suspected_defect`** ✅ ✅ — *"the
target disagreed with something the tester wrote down"* ✅ ✅ — while a check that is a relation
between the target's **own** numbers ✅ ✅ (`amounts_match` ✅ ✅) is a **rule** ✅ ✅ and its failure
is a **`confirmed_failure`** ✅ ✅ — *"the target contradicts itself"* ✅ ✅ — **whoever** asked ✅ ✅.
The door's own screen says so ✅ ✅, in the arena's two languages ✅ ✅. **The proof reads 16
mutations, 16 red** ✅ ✅ (`tools/proofs/m11-mutation-proof.py` ✅ ✅ — **M2101–M2116** ✅ ✅, a band
of its own ✅ ✅ because an id two proofs share says nothing ✅ ✅, D-093 ✅ ✅) and the suite is
green at **2943 unit** ✅ ✅ ✅ with **1 skipped** ✅ ✅. **And the e2e covers the door's plumbing,
not the journey past it** ✅ ✅ — **six checks** ✅ ✅ against the **running** arena ✅ ✅
(`e2e/objective-door.spec.ts` ✅ ✅): the door is there ✅ ✅, the question is the person's ✅ ✅, the
button waits ✅ ✅, and the route refuses what the door should never send ✅ ✅ — a request naming a
mission **and** an objective ✅ ✅, an objective that says nothing ✅ ✅, and a request carrying a
**plan of its own making** ✅ ✅ (D-044 ✅ ✅). The journey **past** the question needs the
**model** ✅ ⚠️ ✅, so the journey past the question is proved **live** and **apart** ✅ ✅
(`tests/unit/live-model-objective.test.ts` ✅ ✅ — **the key from the environment** ✅ ✅, **never**
from the lab's settings file ✅ ✅, and **without a key the file skips** ✅ ✅, which is **not** a
pass ✅ ✅): the model wrote a plan for a person's own question ✅ ✅ — a **click** on the basket's
add button ✅ ✅ (**write** ✅ ✅) and a **read** of the basket page ✅ ✅ (**read** ✅ ✅) — and the
plan's id is the **objective's own digest** ✅ ✅ (`objective:…` ✅ ✅), not a mission's ✅ ✅.

**M11-T3 — the room's own identity — is built** (D-157, **built and proved** 2026-11-22). The
spec's P1 list names **limited white-label customization** ✅ ✅ — and the arena's **own**
identity was written into three places ✅ ✅ with no way for a deployment to change it ✅ ✅.
**A deployment may now name the room** ✅ ✅ (`BOT_BOSS_ARENA_NAME` ✅ ✅, one field ✅ ✅, any
language ✅ ✅, with `BOT_BOSS_ARENA_NAME_TH` ✅ ✅ optional ✅ ✅ and falling back to the
English one ✅ ✅ — **one rule** ✅ ✅, **one answer** ✅ ✅) **and choose the accent it wears**
✅ ✅ (`BOT_BOSS_ARENA_ACCENT` ✅ ✅ — **the name of an accent** ✅ ✅, never a colour a person
wrote ✅ ✅: the stylesheet holds the colours ✅ ✅ and a rule for **every** accent the
catalogue names ✅ ✅, and two lists are held together by a **test** ✅ ✅, D-108's rule ✅ ✅).

**The deployment carries it** ✅ ✅ (`src/runner/http/deployment.ts` ✅ ✅ — with the room's
**mode** ✅ ✅, **address** ✅ ✅, **origin** ✅ ✅ and **secret** ✅ ✅) and **refuses an
identity it cannot wear** ✅ ✅ — the same rule as the **bind address** ✅ ✅ (D-025 ✅ ✅). **The
wrapper refuses to start** ✅ ✅ too ✅ ✅ — *"[run] refusing to start the arena: the accent
\"#ff0000\" is not one this room wears"* ✅ ✅ ✅ — exactly as it refuses a wildcard address ✅ ✅
and a room without a key ✅ ✅ ✅.
**The room wears it** ✅ ✅: the shell's `<html data-accent>` ✅ ✅, the browser's title ✅ ✅
and the landing heading ✅ ✅ — and **the pages ask the brand** ✅ ✅ and carry **no name of
their own** ✅ ✅. **The files that leave carry it** ✅ ✅: the run report ✅ ✅ and the hunt
report ✅ ✅ are titled with the room's name ✅ ✅, and the export builders **take it as an
argument** ✅ ✅, so a caller **cannot forget** whose room the file is from ✅ ✅.

**And it reaches nothing it must not** ✅ ✅: the **target's words** ✅ ✅ (the shop's copy
✅ ✅, and the words a **finding** is read through ✅ ✅ — *"Subtotal"* ✅ ✅, *"In stock"* ✅ ✅
— are the shop's ✅ ✅, D-085 ✅ ✅), the **game's nouns** ✅ ✅ (*"shield"* ✅ ✅, *"probe"* ✅ ✅
— one thing, one word, in one place ✅ ✅, D-150 ✅ ✅), and the **model's system prompt** ✅ ✅
— it still says what the arena **is** ✅ ✅, because that is the **product** ✅ ✅ and not the
deployment's label ✅ ✅. **The proof reads 10 mutations, 10 red** ✅ ✅
(`tools/proofs/m11-t3-mutation-proof.py` ✅ ✅ — **M2117–M2126** ✅ ✅) and **two of them came
back green first** ✅ ⚠️ ✅ — one read **the constant the code reads** ✅ ⚠️ ✅ (the test now
pins the **literal** ✅ ✅) and one **changed nothing** ✅ ⚠️ ✅ (re-aimed at the read itself
✅ ✅) — **no test was weakened** ✅ ✅.

**M11-T2 — a mission of another app — is built** (D-158, **built and proved** 2026-11-22). The
spec's P1 list names **more test mission templates** ✅ ✅ — and every mission the catalogue
held was **the shop's** ✅ ✅. **The first mission of another app** ✅ ✅ is the **task
board** ✅ ✅ (`m1-board-sprint-total` ✅ ✅) ✅ ✅.

**A mission of another app is the roguelike with the randomness taken out** ✅ ✅: a level is
drawn from a **seed** ✅ ✅ — the boss ✅ ✅, the variant ✅ ✅, the content ✅ ✅ — and a mission
has **no** randomness ✅ ✅: the **boss is the mission's own** ✅ ✅ and the **seed is fixed**
✅ ✅, so the same mission plays the same level ✅ ✅, every time ✅ ✅ ✅. Everything else ✅ ✅
is the machinery the levels already use ✅ ✅ — the app's **own walk** ✅ ✅, the app's **own
scenario** ✅ ✅, the app's **own rules** ✅ ✅ ✅.

**The shop is armed for it** ✅ ✅ — in a **world of its own** ✅ ✅ (D-079 ✅ ✅), **opened**
✅ ✅ before it is armed ✅ ✅ (the store creates a world when a request carries its cookie
✅ ✅, and the arming door refuses a world it does not hold ✅ ✅ ✅), armed **on the server**
✅ ✅ before any browser opens ✅ ✅ ✅ — and the run is played in **that** world ✅ ✅ ✅. The
plan carries the **mission's own id** ✅ ✅, so the row ✅ ✅ and the report ✅ ✅ name the
mission ✅ ✅ and not a level ✅ ✅ ✅.

**And the boss's own id stays on the server** ✅ ✅ — it is in the mission's `defectIds` ✅ ✅,
which the page never renders ✅ ✅ ✅ (D-072 §5 ✅ ✅), and the **e2e proves it** ✅ ✅ ✅. The
mission door **branches** ✅ ✅ — and **every other mission** ✅ ✅ goes exactly as it did ✅ ✅
(the branch is **additive** ✅ ✅) ✅ ✅; and **the planner is not asked** ✅ ✅, because the
mission's plan is the **app's own walk** ✅ ✅ ✅. The finding is a **rule** ✅ ✅ — the
sprint's total against the points above it are the board's **own** numbers ✅ ✅ — so it is a
**`confirmed_failure`** ✅ ✅ (D-041 ✅ ✅). **The proof reads 7 mutations, 7 red** ✅ ✅
(`tools/proofs/m11-t2-mutation-proof.py` ✅ ✅ — **M2127–M2133** ✅ ✅) and **two of them came
back green first** ✅ ⚠️ ✅ — **no test at all** ✅ ⚠️ ✅ — so **two tests were added** ✅ ✅ ✅.

**M11-T4 — every app has a mission of its own — is built** (D-160, **built and proved**
2026-11-22). The **desk** ✅ ✅ (`m1-desk-day-total` ✅ ✅), the **helpdesk** ✅ ✅
(`m1-helpdesk-queue-total` ✅ ✅) and the **program** ✅ ✅ (`m1-program-statement-total` ✅ ✅)
join the **task board** ✅ ✅ — so **every** app in the catalogue ✅ ✅ has a mission ✅ ✅ ✅.
**No new seeded defect** ✅ ✅: each names **one fault of its own app's registry** ✅ ✅, already
proved ✅ ✅ (on → the check fails ✅ ✅, off → it passes ✅ ✅) ✅ ✅, and each fault is a **rule**
✅ ✅ (the day's total against the prices above it ✅ ✅, the queue's count against the groups
above it ✅ ✅, the statement's total against the lines above it ✅ ✅) — both sides the app's
**own numbers** ✅ ✅ ✅ — so each mission's finding is a **`confirmed_failure`** ✅ ✅ (D-041 ✅ ✅).

**One table and one loop** ✅ ✅ hold all four ✅ ✅ (`tests/unit/app-mission.test.ts` ✅ ✅) ✅ ✅ —
and a **test holds the table against the catalogue** ✅ ✅, so a mission the table does not name
✅ ⚠️ ✅ would be a mission **no rule holds** ✅ ⚠️ ✅ ✅. The **e2e walks all four** ✅ ✅
(`e2e/app-mission.spec.ts` ✅ ✅) — the mission ✅ ✅, the plan shown before anything runs ✅ ✅, a
person confirms it by name ✅ ✅, and the run finds the fault ✅ ✅ — and it reads the **store's
own answer** ✅ ✅ about the world that was armed ✅ ✅, not the screen ✅ ✅ ✅.

**And the Explorer refuses another app's mission** ✅ ✅ — because its eyes are the **target's
pages** ✅ ✅ and a mission of another app ✅ ✅ is played on **that** app ✅ ✅, so a suggestion
written from them would be about the **shop** ✅ ⚠️ ✅ ✅. The refusal is in the **seam** ✅ ✅ —
the one place both sources go through ✅ ✅ — so the answer is **the same whichever source is
configured** ✅ ✅ (rule 8 ✅ ✅), it happens **before the source is asked** ✅ ✅ (no model is paid
for an answer that would be thrown away ✅ ✅ ✅), and the reason **names the app** ✅ ✅ ✅. The
**shop's** five missions keep their ten suggestions ✅ ✅ ✅. **The proof reads 10 mutations, 10
red** ✅ ✅ (`tools/proofs/m11-t4-mutation-proof.py` ✅ ✅ — **M2134–M2143** ✅ ✅), and the
standing guard caught the M3-T4 proof's **M34** ✅ ✅ going **stale** ✅ ⚠️ ✅ (the code this
work moved ✅ ✅) — the anchor was **re-aimed at its new home** ✅ ✅ and **no test was
weakened** ✅ ✅ ✅ (D-104 ✅ ✅).

**And the catalogue may not name a defect that does not exist** (D-161 ✅ ✅, **found by
measuring the claim** ✅ ✅ ✅). A mission of **another app** ✅ ✅ made the hole visible ✅ ✅ ✅:
adding an id that **no registry holds** ✅ ⚠️ ✅ to the catalogue left the **whole suite green**
✅ ⚠️ ✅ ✅ — because the shop's own guard held only the **shop's** missions ✅ ✅, and a mission
of the desk ✅ ✅ is held by the **desk's own registry** ✅ ✅ (in `tests/unit/app-mission.test.ts`
✅ ✅). Both directions are now held ✅ ✅ — **a defect that exists** ✅ ✅ (per app ✅ ✅) and **a defect
that does not** ✅ ✅ (`tests/unit/demo-defects.test.ts` ✅ ✅) — and `liveDefectIds()` ✅ ✅ was
**narrowed to the shop's** ✅ ✅, because the shop's registry does not hold another app's ids ✅ ✅ ✅.

**And the room's own modules are proved, not claimed** (D-165 ✅ ✅, **built and proved**
2026-11-23). M12's two new domain modules ✅ ✅ — the room's **language** ✅ ✅ and the room's
**copy** ✅ ✅ — came with tests ✅ ✅, and the language module's test file says **so itself**
✅ ✅: *"Every guard here has been **shown to fail** ✅ ✅"* ✅ ✅ — and **no band under
`tools/proofs/` named either module** ✅ ⚠️ ✅ ✅, so the claim was **not there to be checked**
✅ ⚠️ ✅ ✅. **`tools/proofs/m12-mutation-proof.py`** ✅ ✅ — **M2150–M2165** ✅ ✅, a band of
its own ✅ ✅ — proves them ✅ ✅: **sixteen mutations, sixteen red** ✅ ✅ ✅.

**And M2163 came back green the first time** ✅ ⚠️ ✅ — the copy's **lookups** had **no guard
at all** ✅ ⚠️ ✅ ✅, because the room's own guard reads the **table** ✅ ✅ (two layers that
cannot be told apart are one layer that cannot be proved ✅ ✅ ✅) — so the lookups were
**given** their own guards ✅ ✅ (`tests/unit/room-copy-guard.test.ts` ✅ ✅) and the same
mutation went red ✅ ✅ ✅. **No test was weakened** ✅ ✅.

**And two standing guards were drifting** ✅ ✅ ⚠️ ✅ — the list of proof scripts could leave
**out** a script ✅ ✅ ⚠️ ✅ (nothing walked it ✅ ⚠️ ✅ ✅) and it named `m11-t4` **twice** ✅ ✅
⚠️ ✅; and the **log** ✅ ✅ had **no heading guard** ✅ ✅ ⚠️ ✅ — the decisions file had one ✅
✅, and the log carried the same defect **twice** ✅ ✅ ⚠️ ✅ (the other session's D-160 ✅ ✅
⚠️ ✅ and **my own** D-161 ✅ ✅ ⚠️ ✅) **in silence** ✅ ⚠️ ✅ ✅. Both are held now ✅ ✅ ✅, and
**both were shown to go red** ✅ ✅ ✅.

**And every band in the repository was swept** ✅ ✅ — **1,621** mutations ✅ ✅
against **1,619** red ✅ ✅ ✅ (2026-11-23 ✅ ✅): each band run with the command
read out of **its own docstring** ✅ ✅, in the house's method ✅ ✅. **And the two
that stayed green** ✅ ⚠️ ✅ are **the other session's live work** ✅ ⚠️ ✅ — a
rewrite that moved the **table's** rule out of the **lookup's** guard ✅ ✅ ⚠️ ✅,
and the proof **said so** ✅ ✅ ✅ ✅. **Four bands looked red for a reason that
was mine** ✅ ⚠️ ✅ — the sweep left `eslint.config.mjs` out of the file list ✅ ✅
⚠️ ✅ — and run again with it ✅ ✅: **e0 7/7** ✅ ✅, **e1 35/35** ✅ ✅, **e3
254/254** ✅ ✅, **m9 428/428** ✅ ✅ ✅.

**The Next.js advisory is no longer held — the upgrade is done** (D-116 ✅ ✅ ✅). The build used to
stop with Next.js's own `SecurityFatalError` ✅ ✅ ✅ (*"your version of Next.js is affected by a known
security vulnerability"* ✅ ✅) and needed the **same command again** ✅ ✅ ✅; that was **D-116's**
answer — **held, not ignored** ✅ ✅ ✅, with the PM's word *"ยังไม่อัปเกรดตอนนี้"* ✅ ✅ ✅. On
**2026-11-19** the PM said *"ทำเลย"* ✅ ✅ ✅ and the upgrade was made ✅ ✅ ✅ — **in a separate git
worktree** ✅ ✅ ✅, the shape the advisory itself offered ✅ ✅ ✅, so the checkout the other session
was working in was never the one being upgraded ✅ ✅ ✅. **Next.js 16.4.2 → 16.4.6** ✅ ✅ ✅ — the
**same major** ✅ ✅ ✅, four packages ✅ ✅ ✅, and **React (19.3.1) and Playwright (1.64.1) did not
move** ✅ ✅ ✅ ✅ — so **the browser was not re-downloaded** ✅ ✅ ✅ (checked with
`npx playwright install --dry-run chromium` ✅ ✅ ✅ — the cache is still dated 2026-10-20 ✅ ✅ ✅).
**The version stays pinned exactly** ✅ ✅ ✅ (npm wrote `^16.4.6` ✅ ✅ ✅ and the caret came off ✅
✅ ✅), and `next.config.ts` carries **`experimental.agentUpgrade: 'security'`** ✅ ✅ ✅ so a later
upgrade can tell that this one has been through ✅ ✅ ✅ — a **label for the framework** ✅ ✅ ✅
that changes nothing the app does ✅ ✅ ✅. **Verified** ✅ ✅ ✅ — the build ✅ ✅ ✅ (**and it no
longer stops on the advisory** ✅ ✅ ✅), typecheck ✅ ✅ ✅, lint ✅ ✅ ✅, the **unit suite 2409**
✅ ✅ ✅ and the **e2e 108** ✅ ✅ ✅ — and **`npm audit` goes from 8 moderate advisories to 7** ✅ ✅
✅, the one that left being the **app's** ✅ ✅ ✅ (the rest are the **ESLint** chain ✅ ✅ ✅ and
`minimatch` ✅ ✅ ✅ — **dev** dependencies ✅ ✅ ✅ ✅).

**A second product — the VS Code extension** (approved as a separate product on 2026-10-29,
D-055; its own spec and plan: `docs/EXTENSION_SPEC.md`, `docs/EXTENSION_PLAN.md`). **E0 is
closed** (2026-11-01): the disk cleanup, the three approved dependencies in the extension's own
manifest, the **measured** host floor (`engines.vscode` = `^1.102.0`, with a run-time capability
check), the lint rules (12 tests, each rule shown to go red on a violation), and the skeleton
(2.3 kb bundle, one command **registered**, 8 green tests, seven mutations seven red). **E1 is
built** (2026-11-02): the **consent boundary** — the diff reader, the project detector, the
command policy, the gate, the executor, the first command and the core's headless entry — with
**35 mutations, 35 red**. The `.vsix` is **built and installed** (the PM approved `@vscode/vsce`
on 2026-11-02): **250 KB**, five entries, no sources and **no tooling credential**, proved by
`tools/package-extension.mjs` **reading the archive back** (22 checks, two failure modes proved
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
out. Proved **over a real socket** against a fake endpoint; the **live** call is proved too ✅ ✅
— the rehearsal ran it against the **lab's gateway** ✅ ✅ (**D-126** ✅ ✅: the panel said *"Made
by: llm"* ✅ ✅ and showed the model's own reason ✅ ✅). **19 more mutations, 19 red** (E430–E448, `tools/proofs/e3-mutation-proof.py`,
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
against a fake endpoint; the **live** call is proved too ✅ ✅ — the rehearsal ran the extension's
model path against the **lab's gateway** ✅ ✅ (**D-126** ✅ ✅). **30 more
mutations, 30 red** (E449–E478, `tools/proofs/e3-mutation-proof.py`, **128 mutations, 128 red** in
all); **no test was weakened**. The **price, measured** — both ends built at **one** path, because
the bundle embeds its own absolute build path: the **editor bundle is byte for byte the same**
(823,457 bytes), the headless bundle grows **+17,110** bytes and the `.vsix` **+4,055** zipped
(466.21 KB → 470.17 KB), because the model path is reached through the **headless** journey until
E3-T6 gives the editor one. **One thing this task broke and then fixed**: moving the scripted
planner's judgement loop into the shared file left the **E2** proof's E226 pointing at code that
had moved, so the working tree was green and the **commit** was red — the **committed tree** is
the one that counts, and it is checked in a throwaway worktree every time.

**E3's last three tasks are built — T7, T5 and T6 (D-117, 2026-11-18).** The **PM's three
answers** (2026-11-18): the arena panel is a **webview**, the command *"Analyze Change"* **stays**
and the panel is a **second** command, and the **fix prompt** lives **in the report and in the
export**. **E3-T7 — the no-fallback rule** is now **structural**: a **lint rule**
(`extension/one-plan-maker`) says that **only the factory may build a plan**, and the plan's
**shapes** moved into `core/planning/plan.ts` so importing the shape and importing the maker are
no longer the same import; the **journey** (`core/run/journey.ts`) is the one door the headless
entry and the panel both come through, and it carries the factory's refusal **untouched** and
**no plan** when it refuses; the **ceiling** is chosen in **one place** (`ceilingFor`) with **two
doors into it** — the headless's `--covers` and the panel's control (D-068 §7) — and the default
(the plan's own strongest risk) can only be **stated** by a person, never raised silently.
**E3-T5 — the fix prompt** carries the failing check, the reason, the evidence **by reference**
and the change's **shape** — and **no source code** and **no output text** (the extension's own
rule for the model path is that no source leaves the machine, and a prompt that travels is a place
a credential travels to); a prompt with **no reason** is **refused**, and the refusal is carried
by the report. **E3-T6 — the arena panel** is a webview that shows the plan, the ceiling control,
the six statuses, the evidence and the fix prompt; **the surface and the brain are apart** — a
**lint rule** (`extension/ui-does-not-know-the-core`) keeps the panel out of the core, and the
bridge in `extension/src/commands/panel.ts` moves plain data between them; the panel writes **no
words of its own** and renders the data as **text, never as markup**. **The price, measured at one
path**: the **editor bundle 830,230 → 2,158,764 bytes** and the **`.vsix` 492,309 → 718,835 bytes**,
because **the SDK is in the editor bundle for the first time** — D-069 §6 said it would be *"when
E3-T2/E3-T6 give the editor a plan"*, and this is that promise, paid; the packaging proof reads
the archive back: **21/21 checks passed**. **Twenty-five new mutations** (E601–E608, E611–E618,
E621–E629) and the **whole E3 proof is red on every one of them**. **And the proof found a
shadow**: **E626** — *"a message the panel did not send is acted upon"* — **stayed green** the
first time, because the panel judged the message's shape **and** the bridge judged its kind again;
the fix was **not** a weaker test — the shadow was **removed** (the panel judges an approval,
**once**) and the test was **strengthened** to send a message that **would** have been acted upon.
**No test was weakened.**

**E4 is built — all five tasks (D-120, 2026-11-18).** The **PM's three answers** (2026-11-18): in a
multi-root/monorepo workspace **the change decides the package** (nearest package, person may
change it); the dependents index covers **only "the test files that read the files that changed"**;
and the **comparison** is **a new command + a two-column panel**. **E4-T1 — the workspace**
(`extension/src/core/project/workspace.ts`): a workspace is a checkout and the packages its **own
files** declare, and **each package is its own project** with **its own commands**; the **change
decides** the package — the **deepest** one that holds it ✅ — and **the person may change it** ✅,
and a choice that is **not among the packages** is **refused with the reason** ✅ (never quietly
replaced by the default ✅); a workspace shape this build does not read is **said, not skipped** ✅.
**E4-T2 — the discovery** (`extension/src/core/impact/dependents.ts`): the **dependents index** is
the forward radius's **other direction**, inverted — a test is found by **what it reads** ✅, a
module that reads the change is **not** a test ✅, the **bound is reported** ✅, and a framework this
build does not read is **said** ✅. **E4-T3 — the history**: keyed by the **workspace root** (the
spec's Q4 ✅) — **no migration** ✅, because for every row written before this work the project
root *was* the checkout's root ✅; the **package** is said by the step's own working directory ✅.
**E4-T4 — the comparison** (`extension/src/core/reports/compare.ts`): a **pure** function over two
runs' rows — **what changed in the statuses** ✅; a step is matched by **what it is** (its command
**and** the directory it ran in ✅) and **never by its number** ✅; the earlier run is the *before*
column ✅; two different projects, a run with itself, anything but two runs, and a run that is not
in this project's history are all **refused** ✅. **E4-T5 — the honest answer**: *"no test reads
this change"* is said **only when the extension may say it** ✅ — never when the answer may be
short ✅ and never when this build cannot say which files are tests ✅. **Thirty-one new mutations**
(E701–E706, E710–E715, E720–E722, E730–E732, E740–E746, E750–E752, E760–E761, E770) and the
**whole E4 proof is red on every one of them**. **And the proof found a test that could not fail**:
**E714** (the closed list of directories) **stayed green** because the fixture's skipped directory
held no listing of its own — the **fixture was made whole** and the same mutation went red.
**No test was weakened.**

**E5 is built — all four tasks (D-123, 2026-11-19).** The **PM's three answers** (2026-11-19):
**keep the refusal's code** (a migration), **keep the discovery as a row** (the same migration),
and **the section is always there** — the spec says it is *"not empty when nothing was skipped"* and
the plan says *"empty when nothing was"*, and the conflict is **recorded in D-123 §4** rather than
settled silently. **E5-T1 — the limitations** (`extension/src/core/reports/limitations.ts`): a
**list** of **six kinds** — `not_approved`, `skipped`, `not_verified`, `unjudged`, `not_read`,
`untested` — and it is a **function of the rows and of nothing else** ✅; **every kind is counted,
always** ✅, so a zero is visible ✅; and **no free text** ✅ — every sentence is the row's own words
or a sentence looked up in code ✅. **The refusal's code is kept** ✅ (migration **v4**, additive ✅):
the executor's own six codes plus the runner's two ✅, in **one list** ✅
(`extension/src/core/execution/refusal-codes.ts`) — so **a command nobody approved is told apart
from a command the extension refused on purpose** ✅, and each is **counted** on its own ✅.
**E5-T2 — the unknowns** travel with the limitation they produce ✅, and the discovery's **bound** ✅
and its **"this build cannot say"** ✅ are limitations of their own ✅; the discovery is a **row**
now (`runs.discovery` ✅), so the report read back from the database says what was not read ✅.
**E5-T3 — the not-verified list**: the checks that never ran, **each with why** ✅ — the row's
detail carries the reason (*"the step was never run: the plan stopped before this step"*) ✅, and
the verifier passes it on ✅. **E5-T4**: the section is **always there** ✅ and holds **one sentence
looked up in code** when nothing was limited ✅, while the **list** is empty ✅. **Twenty-two new
mutations** (E801–E822) and the **whole E5 proof is red on every one of them**. **And the proof
found two guards that no test could fail**: *"a check that never run does not say why"* ✅ (the
test had only ever built the row by hand ✅) and *"the panel does not show what was not checked"*
✅ (the panel's heading also appears in the document's own comment ✅, so the assertion could not
fail ✅) — both were **fixed rather than left alone** ✅ ✅. **No test was weakened.**

**E6 is built — all four tasks (D-124, 2026-11-19).** The **PM's three answers** (2026-11-19):
**the hook may run** ✅, and **the person's name travels in the request** ✅; **the hook's door is
a `hook` mode on the existing CLI** ✅ (JSON on stdin, JSON on stdout ✅); and **the core's
surface is closed with a facade, and only a facade** ✅ — **no new lint rule** ✅ ✅.
**E6-T1 — the headless and the panel are ONE journey** ✅ ✅:
`extension/src/core/run/verification-journey.ts` holds `prepareVerificationJourney` and
`runVerificationJourney` ✅, and **both doors come through it** ✅ ✅ — the editor's bridge
(`extension/src/commands/panel.ts` ✅) and the headless CLI (`extension/src/core/headless.ts` ✅).
Before E6 they were **two** journeys ✅ ✅ — the panel knew the workspace's packages and the
discovery ✅ and the headless did not ✅ — so the **same project produced different records**
through the two doors ✅ ✅, and a hook would have got a **third** answer ✅ ✅ ✅. **The change is
read once** ✅ ✅ — a working tree can move between two readings ✅ ✅, and two answers about two
changes are two answers to one question ✅ ✅. **E6-T2 — the hook's door**
(`extension/src/core/hook.ts` ✅): the request is **strict** ✅ (a field it does not know is
refused ✅ — a door that runs what it is handed is not a door ✅ ✅); **the name travels in the
request** ✅ and without it **nothing runs** ✅ (the spawner is never called ✅ ✅); the refusal
**never repeats the request** ✅ (a request could hold a credential ✅ ✅); and the answer is
**one object of JSON** ✅ — a refusal is an object too ✅ ✅. **E6-T3 — the core's public surface**
(`extension/src/core/facade.ts` ✅): **one typed entry per role** ✅ ✅ — the **Planner** ✅ (what
should we test, and why?), the **Verifier** ✅ (did the check run, and what does the evidence
say?) and the **Executor** ✅ (run what was approved — **the only one that touches the machine**
✅ ✅) — and each **delegates** ✅ ✅, so the facade **cannot drift** from the product ✅ ✅ (there is
nothing in it to drift ✅ ✅). **A refusal is an answer** ✅ — with a **named** code ✅ ✅
(`NO_MODEL`, `INVALID_PLAN`, `NO_PLAN`, `NOT_WHOLE`, `INVALID_CEILING` ✅) — so a caller outside
the editor does not have to catch an exception to learn that nothing ran ✅ ✅. **E6-T4 — the core
is VS Code-free, and it is RUN to prove it** ✅ ✅: the lint rule reads the **imports** ✅ ✅ — and
an import is not the only way to reach the editor's API ✅ ✅ — so the core is also **run** in a
**child process** ✅ ✅, in a **directory with no `node_modules`** ✅ ✅, where `require('vscode')`
**cannot resolve** ✅ ✅; the child walks the **whole journey** ✅ ✅ (a proof that only loaded the
core would prove that the core *loads* ✅ ✅ and not that it *works* ✅ ✅ ✅), and a bundle that
**does** import the editor **dies** there ✅ ✅ — so the proof can fail ✅ ✅. **The exit criterion
is met and proved** ✅ ✅: `extension/test/e6-parity.test.ts` compares the two doors' rows **as
JSON** ✅ ✅ — every field, in order ✅ ✅ — against a **monorepo** ✅ ✅, because in a checkout with
**one** package the two doors would agree even if one of them ignored the workspace ✅ ✅ ✅.
**Fifteen new mutations** (E901–E915) and the **whole E6 proof is red on every one of them** ✅
✅. **And the proof found two mutations that stayed green** ✅ ✅ — the discovery rides on the
run's row by **two** paths ✅ ✅ and a fallback the code never takes ✅ ✅ — and both were
**re-aimed at the code that decides** ✅ ✅ rather than left alone ✅ ✅. **No test was weakened** ✅
✅ — and the **older** proofs were **re-aimed too** ✅ ✅: E6 moved the code that **ten** mutations
in the E2, E3 and E4 proofs named ✅ ✅, and each was re-aimed at its new home ✅ ✅ ✅.

**The extension has been rehearsed in the real editor, and it found three real defects** (D-126
and D-127, 2026-11-19). **`tools/extension-rehearsal.mjs`** starts the **VS Code Server** on loopback, opens
the workbench in a real browser, and walks the journey — the **panel** (the plan, the approval by
name, the run, the report, and **the panel reused**), **"Analyze Change"**, and **"Compare
Runs"** — and photographs every step. **It found two things** ✅ ✅: the **second** run of the same
project could not write its own steps (**the row's id was the plan's step id, and the row's id is
the table's primary key** ✅ ✅ — so the row's id now **carries the run with it** ✅ ✅, and **no
migration** was needed ✅ ✅), and **the panel said nothing when the journey broke** ✅ ✅ (the
console had the reason ✅ ✅ and the **screen had nothing** ✅ ✅ — so the bridge now **posts the
refusal to the panel** ✅ ✅) — and **a third** ✅ ✅ (D-127 ✅ ✅): only the **model** path has risk
hypotheses ✅ ✅, and the model's hypothesis named the **plan's** step ✅ ✅ while the step's own
row carries the run with it ✅ ✅ — so the limitations looked for a row that was not there ✅ ⚠️
✅, and a hypothesis that named a step which **ran** was reported as one that **never ran** ✅ ⚠️
✅; the hypothesis's row now names the step by the **row's** id ✅ ✅. **Four mutations, four red**
✅ ✅ (`tools/proofs/extension-rehearsal-mutation-proof.py` ✅, **E920–E923** ✅) and **no test was
weakened** ✅ ✅ — when the first half of the fix landed, **three existing tests went red** ✅ ✅
and the **lookup was fixed** ✅ ✅ rather than the tests being touched ✅ ✅. The rehearsal is a
**probe**, not a test ✅ ✅: it reports what happened ✅ ✅ and fails when the journey cannot be
walked ✅ ✅.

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

**A running arena serves the build it started with** — so a **build** under a running server
breaks that server's assets (the old manifest names chunks the new build replaced, and they
answer **500**), and the server must be **restarted** to serve the new build. The same is true of
the demo store, which reads its registry and its pricing rules once at startup (see above).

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
10. **A guard must be able to fail where the thing it guards now lives.** When the subject of a guard moves — from the **file** to a **sentence**, from a **sentence** to the **rendered screen**, from the **source** to the **rendered markup** — the guard must move with it, or be given a way to fail there. A guard that still reads the whole file while the subject has moved into one sentence of it **cannot go red** and therefore proves nothing (D-150; found four times in one day, in two sessions). The same holds for a **list**: a guard that names the files it holds must keep naming the files that now speak the word. Fix the **guard**, never the test's expectation — and when a mutation stays green, that is a **finding**, not a pass.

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