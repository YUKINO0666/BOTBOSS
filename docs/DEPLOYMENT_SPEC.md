# BOT BOSS ARENA — A public room: per-person accounts and a deployment the committee can reach

**Status: ANSWERED — the PM chose A2, "a login at the first visit", and C2 on 2026-11-06.**
The decision, what each answer means in code, and what it costs are in
**[D-071](DECISIONS.md#d-071--the-room-has-an-account-per-person-and-the-shop-is-per-session)**;
the milestone it opens is **M8** in
[`docs/IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) §5.

This is the fourth of the four decisions the PM took on 2026-11-05 (*"public deployment with
per-person accounts"*). The other three were a layout and an accessibility change, and they are
built. This one is not a screen change: it touches **architecture, security, migrations,
credentials and deployment**, so per the project's own rule it is written down first and brought to
the PM before a line of code.

---

## 1. What the PM asked for

> public deployment with per-person accounts

Read plainly, that is two promises:

1. **A person in the committee can reach the arena** from their own machine — not from the
   operator's screen.
2. **What one person does is theirs**: their runs, their campaigns, their findings, their notes.
   Person B does not see person A's hunt, and cannot re-open it.

And one promise the project already keeps and must not break while doing this:

3. **The evidence still belongs to the person who caused it.** A finding in a public room is still
   a defensible bug report: the same plan, the same browser, the same store, the same records.

---

## 2. The facts this has to be built on (measured, not remembered)

| Fact | Where | Why it matters here |
| --- | --- | --- |
| The demo store's **basket, promo code and stock are global**; its **users are already per-session** and its **orders are already filtered by user** | `demo/server.mjs:99` (`cart: []`), `:657` (`state.cart.push`), `:139`/`:193` (`session` cookie → `state.users`), `:547` (`state.orders.filter(o => o.userId === user.id)`) | Three things leak between two people in one room: the basket, the promo code and the stock. A run that assumes an empty cart can find another person's cart. |
| The **runs and the campaigns live in server-side SQLite**; the **detective's board lives in the browser** | `src/db/migrations.ts` (v1–v4), `src/app/campaign/board.tsx` (`localStorage`) | Half the product is already per-person. The other half is one shared table set. |
| **20 read/write functions** would have to learn whose rows they are reading | `src/db/repositories/runs.ts` (7), `campaigns.ts` (8), `src/db/read-campaign.ts` (5) | This is the size of the scoping work. It is not a rewrite. |
| A **same-origin guard already exists** and is used by the reset route | `src/runner/http/same-origin.ts`, `src/app/api/demo/reset/route.ts` | The sign-in route reuses it rather than inventing a second one. |
| **One run at a time** is already refused | `src/domain/arena/team-order.ts` (`A_RUN_IS_IN_FLIGHT`) | The room needs the queue, and the queue is already there. |
| The arena **binds `127.0.0.1`** and must not bind `0.0.0.0` | D-025, `tools/run.mjs` | A room on the lab's network needs a *specific private address*, which is a change to D-025, not a removal of it. |
| The runner's target is the store on **loopback, server-side** | `src/runner/target/target-url.ts` (`DEMO_TARGET`) | The runner never leaves the server. Only the **preview frame** in a person's browser needs the store to be reachable from the room. |
| The seeded defects are proved against the store as it is | `tests/unit/demo-defects.test.ts` (D-023, rule 9) | **Any change to the store's state model re-opens every one of those proofs.** This is the largest hidden cost below. |

---

## 3. The three decisions the PM has to take

Each option below is stated with what it costs, because the costs are not comparable.

### D-A — Is the demo store one world, or one per person?

**A1 — One world, serialised runs, reset before each run.** *(smallest)*
The store stays exactly as it is. The arena keeps the existing one-run-at-a-time lock, and resets
the store before every run so each run starts from the state the mission promises. The preview
frame is a **shared window on one exhibit**: two people in the room see each other's basket, and a
manual reproduction can be wiped by another person's run.
*Cost:* the store is untouched → **no defect proof is re-opened**; the frame needs one honest
sentence added ("this shop is shared with the room"). *Price:* two people cannot browse the shop
at the same time without stepping on each other.

**A2 — One process, per-session state.** *(recommended)*
The store keeps its process, its defect registry and its rules; only its **mutable state moves
from global to per-session**: the basket, the promo code and the stock are keyed by the `session`
cookie that already exists. Each person's browser session gets its own basket; the runner's own
browser context gets its own session, so **a run never inherits another person's leftovers** — and
that is a correctness win for the evidence, not only a convenience.
*Cost:* the store's state model changes → **every seeded-defect probe is re-run** and the store
gains a new rule to prove ("one person's basket is not another's"), which the D-047 method then
breaks on purpose. The preview no longer mirrors a run's basket (the runner has its own session),
so the frame's caption changes from "a preview of the store" to "your own copy of the store".

**A3 — One store process per person.** *(the most isolation, the most work)*
Each signed-in person gets their own store process on its own port, and the run's target address
becomes per-person. Nothing is shared at all — not the basket, not the stock, not the accounts.
*Cost:* the target declaration, the guard's address check, the mission's target path and the
frame's source all become per-person; N processes mean N ports and a supervisor. It also makes
the **preview frame and the runner point at different origins**, which is a second source of
truth about "the store".

### D-B — How does a person sign in?

**B1 — A name and the room's code.** *(recommended for the lab)*
The person types their name and the room's passcode; the arena issues a signed session cookie
(HMAC over the person id and an expiry, keyed by a secret from the environment). No password is
stored, no e-mail is sent, no external service is used, and the passcode never leaves the server.
*Cost:* small. *Limit:* anyone in the room who knows a person's name can claim it — acceptable for
a lab, **not** acceptable for the open internet.

**B2 — A password per person.** The standard. `node:crypto`'s `scrypt` is built in, so no
dependency is added, but there is now a credential to store, protect, rotate and reset — and the
"forgot my password" path has to exist before a committee arrives.

**B3 — A name only, no secret.** The fastest to use and the weakest: the name is the identity, so
one person can simply *be* another person and read their hunt.

### D-C — Where does the arena live?

**C1 — The lab's network, behind the lab's own door.** *(recommended)*
The arena binds a **specific private address** (not `0.0.0.0` — D-025 stands), the store binds the
same host, and the room's passcode (B1) is the door. A committee of a dozen people on the same
network can reach it. This changes D-025 from *"loopback only"* to *"loopback by default, one
named private address when the room is opened"* — and it says so in the decision log.

**C2 — The open internet.** A tunnel or a public host. Then the store cannot stay on loopback for
the preview frame (it would need a public origin), the passcode is no longer enough of a door,
and HTTPS, rate limiting and CSRF on the session route become the project's problem rather than
the lab's. **This is a much larger security surface, and it is the one option I would not
recommend for a committee demo.**

---

## 4. What I recommended, and what the PM chose

**I recommended A2 + B1 + C1**: one store process whose mutable state is per session, a name and
the room's code for the door, and the room on the lab's network behind its own address.

The reasoning: A2 is the only option that makes a run's evidence *provably* the person's own
without pretending the store is private; B1 and C1 keep the security surface at what the lab can
police; and together they are the smallest change that is still true.

**The PM chose A2 + "a login at the first visit" + C2.** The first answer is mine. The second is
a **login** rather than a room code — closer to B2 than to B1, because on the open internet a
name and a room code are one secret between a room, and a password is one secret per person. The
third is the option I said I would not recommend, and it is why D-071 carries the costs C2 brings:
the session secret comes from the environment, the cookie is `Secure` wherever the transport is,
the sign-in route is rate-limited, and **the demo store never becomes public** — the arena proxies
it, so the only thing facing the internet is the arena.

---

## 5. If it is approved, the milestone (M8)

| ID | Task | Verification |
| --- | --- | --- |
| **M8-T1** | **The identity** — a `people` table (additive migration **v5**) and a signed session cookie issued by a sign-in route that reuses `src/runner/http/same-origin.ts`. The secret comes from the environment; it is never in the client, the database, a log or a report | Unit: a cookie is refused when it is unsigned, expired, or signed for another person. E2e: the sign-in route refuses a request from another site |
| **M8-T2** | **The rows are scoped** — `test_runs.person_id` and `campaigns.person_id` (additive migration **v5**); every read and write of a run or a campaign names its person. The migration is never destructive | Migration test: v1→…→v5 preserves every row and re-running is idempotent. Unit: person B cannot read, count, finish or spend person A's run or campaign |
| **M8-T3** | **The store's mutable state is per session** (A2) — the basket, the promo code and the stock are keyed by the session that already exists | **Rule 9**: the seeded-defect probes are re-run and the new isolation guard is broken on purpose and shown red. `tools/proofs/m8-mutation-proof.py` |
| **M8-T4** | **The room is open** — the arena and the store bind one named private address (D-025 amended, not dropped); the reset hook and the sign-in route accept that origin and refuse every other | Unit: the bind address is never `0.0.0.0`. E2e: the frame loads from the room's address and the reset hook still refuses another origin |
| **M8-T5** | **The pages are per person** — the arena, the hunt, the reports and the board show only that person's work; the board's pins (already in `localStorage`) point only at their own runs | E2e: two signed-in people, two hunts, and neither page shows the other's |
| **M8-T6** | **The guards are proved** — the D-047 method, one guard at a time, each shown red, **no test weakened** | `tools/proofs/m8-mutation-proof.py` — every mutation red, with the output pasted into PROGRESS.md |

The **gate**: *two people sign in, each runs a mission against the demo store, and neither can see
or touch the other's records — while the run's evidence is still the run's own.*

---

## 6. What this costs, honestly

- **The seeded-defect proofs are re-run** (D-023, rule 9). No test is weakened; the probes are
  made stricter, because a run that inherits another person's basket is a **false finding**, and
  the product's whole claim is that a finding can be defended.
- **D-025 is amended.** The arena stops being loopback-only *when the room is opened*, and the
  decision log says exactly which address and which origin.
- **The store stops being one world** under A2. Every place that says "one world" (M7's team
  order, the hunt's pool) is re-checked: the pool is still one per hunt ✓, but the shop is now one
  per session, and the hunt's own wording must not claim otherwise.
- **The room is a security surface.** A passcode on a lab network is a door, not a vault; the
  session cookie must be `HttpOnly`, `SameSite=Strict` and `Secure` wherever the transport is.
- **Nothing is deployed until the PM says where.** The deployment itself (the host, the address,
  the firewall, the tunnel) is outside this repository.

---

## 7. What the PM answered

1. **D-A** — one world (A1), per-session state (A2), or one store per person (A3)?
   → **A2.** The store's basket, promo code and stock are keyed by the session it already has.
2. **D-B** — name + room code (B1), passwords (B2), or a name only (B3)?
   → **"a login at the first visit"** — one form, two actions; the first visit **creates** the
   account. It is a **name and a password**, because on the open internet a name alone is not an
   identity.
3. **D-C** — the lab's network (C1) or the open internet (C2)?
   → **C2.** The arena binds one **named** address (never `0.0.0.0`), the session secret comes
   from the environment, and **the store stays on loopback behind the arena's proxy**.

M8 is written into `docs/IMPLEMENTATION_PLAN.md` §5 as a milestone with its tasks and its gate, the
decision is recorded in `docs/DECISIONS.md` as **D-071** (amending D-025), and the work proceeds —
one task at a time, with `npm run check` at the end of each.
