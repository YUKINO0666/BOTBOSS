#!/usr/bin/env python3
"""The rule-9 mutation proof for M9 — the fault grammar, the level, and the
shop's active scenario.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m9-mutation-proof.py \\
        eslint.config.mjs \\
        src/domain/rogue/app-kind.ts \\
        src/domain/rogue/app-kinds.ts \\
        src/domain/rogue/apps/shop.ts \\
        src/domain/rogue/apps/task-board.ts \\
        src/domain/rogue/apps/booking.ts \\
        src/domain/rogue/apps/helpdesk.ts \\
        src/domain/rogue/level-app.ts \\
        src/domain/rogue/fault-grammar.ts \\
        src/domain/rogue/level-brief.ts \\
        src/domain/rogue/page-archetypes.ts \\
        src/domain/rogue/private-face.ts \\
        src/domain/rogue/wording.ts \\
        src/domain/rogue/public-level.ts \\
        src/domain/rogue/level.ts \\
        src/domain/rogue/scenario.ts \\
        src/domain/rogue/page-content.ts \\
        src/domain/rogue/level-allowlist.ts \\
        src/domain/shop/store-paths.ts \\
        src/runner/shop/arm-scenario.ts \\
        src/domain/targets/allowlist.ts \\
        demo/apps.mjs \\
        demo/registry.mjs \\
        demo/scenario.mjs \\
        demo/pages.mjs \\
        demo/server.mjs \\
        demo/board.mjs \\
        demo/board-defects.mjs \\
        demo/board-pages.mjs \\
        demo/booking.mjs \\
        demo/booking-defects.mjs \\
        demo/booking-pages.mjs \\
        demo/helpdesk.mjs \\
        demo/helpdesk-defects.mjs \\
        demo/helpdesk-pages.mjs \\
        demo/ledger.mjs \\
        demo/ledger-defects.mjs \\
        demo/ledger-pages.mjs \\
        src/domain/rogue/apps/ledger.ts \\
        src/db/migrations.ts \\
        tests/unit/db-migrations.test.ts \\
        tests/unit/helpers/demo-probes.ts \\
        tests/unit/helpers/board-faults.ts \\
        tests/unit/helpers/booking-faults.ts \\
        tests/unit/helpers/helpdesk-faults.ts \\
        tests/unit/helpers/ledger-faults.ts \\
        tests/unit/rogue-fault-grammar.test.ts \\
        tests/unit/rogue-level.test.ts \\
        tests/unit/rogue-scenario.test.ts \\
        tests/unit/demo-scenario.test.ts \\
        tests/unit/demo-board.test.ts \\
        tests/unit/demo-booking.test.ts \\
        tests/unit/demo-helpdesk.test.ts \\
        tests/unit/demo-ledger.test.ts \\
        tests/unit/arm-scenario.test.ts \\
        tests/unit/demo-pages.test.ts \\
        tests/unit/rogue-page-content.test.ts \\
        tests/unit/rogue-level-allowlist.test.ts \\
        tests/unit/rogue-app-kinds.test.ts \\
        tests/unit/rogue-app-guards.test.ts \\
        tests/unit/fixtures/default-page-words.json \\
        tests/unit/fixtures/default-board-words.json \\
        tests/unit/fixtures/default-board-pages.json \\
        tests/unit/fixtures/default-booking-words.json \\
        tests/unit/fixtures/default-booking-content.json \\
        tests/unit/fixtures/default-helpdesk-words.json \\
        tests/unit/fixtures/default-helpdesk-content.json \
        tests/unit/fixtures/default-ledger-words.json \
        tests/unit/fixtures/default-ledger-content.json \
        src/runner/orchestrator/level-runs.ts \
        src/domain/rogue/level/scenario.ts \
        src/runner/orchestrator/pending-plans.ts \
        src/runner/orchestrator/shop-worlds.ts \
        src/runner/shop/open-world.ts \
        src/app/api/levels/route.ts \
        src/app/level/level-panel.tsx \
        tests/unit/rogue-level-runs.test.ts \
        tests/unit/rogue-level-panel.test.ts \
        tests/unit/levels-route.test.ts \
        tests/unit/open-world.test.ts \
        tests/unit/shop-worlds.test.ts \
        src/domain/rogue/level/draft.ts \
        src/domain/rogue/level/author.ts \
        src/domain/rogue/level/procedural.ts \
        src/domain/rogue/level/prompt-guard.ts \
        src/llm/level-prompt.ts \
        src/llm/model-level.ts \
        src/runner/orchestrator/level-author-factory.ts \
        src/domain/rogue/level/plan.ts \
        src/domain/rogue/level/walk.ts \
        src/domain/rogue/level/shop-walks.ts \
        src/domain/rogue/level/board-walks.ts \
        src/domain/rogue/level/booking-walks.ts \
        src/domain/rogue/level/helpdesk-walks.ts \
        src/domain/rogue/level/ledger-walks.ts \
        src/domain/rogue/level/app-plans.ts \
        src/domain/plans/board-pages.ts \
        src/domain/plans/booking-pages.ts \
        src/domain/plans/helpdesk-pages.ts \
        src/domain/plans/ledger-pages.ts \
        tests/unit/rogue-level-author.test.ts \
        tests/unit/rogue-procedural-level.test.ts \
        tests/unit/rogue-helpdesk-plan.test.ts \
        tests/unit/rogue-ledger-plan.test.ts \
        tests/unit/llm-level-prompt.test.ts \
        tests/unit/llm-model-level.test.ts \
        tests/unit/rogue-level-plan.test.ts \
        tests/unit/rogue-board-plan.test.ts \
        tests/unit/rogue-booking-plan.test.ts \
        src/domain/reports/level-report.ts \
        src/domain/reports/build-report.ts \
        src/domain/reports/vocabulary.ts \
        src/db/repositories/levels.ts \
        src/db/read-report.ts \
        src/app/_components/run-level.tsx \
        src/app/runs/[runId]/page.tsx \
        src/app/level/level-panel.tsx \
        src/app/level/page.tsx \
        src/app/inventory/page.tsx \
        src/app/campaigns/[campaignId]/page.tsx \
        src/app/_components/run-earned-item.tsx \
        src/app/api/runs/[runId]/export/[format]/route.ts \
        src/app/api/campaigns/[campaignId]/export/[format]/route.ts \
        src/domain/campaign/campaign-report.ts \
        src/domain/campaign/campaign-export.ts \
        src/domain/reports/export.ts \
        src/domain/rogue/item/inventory-view.ts \
        src/domain/rogue/item/wording.ts \
        src/db/repositories/items.ts \
        src/proxy.ts \
        tests/unit/campaign-earned.test.ts \
        tests/unit/report-campaign-export.test.ts \
        tests/unit/rogue-level-report.test.ts \
        tests/unit/design-system.test.ts \
        tools/proofs/m9-mutation-proof.py

The list is **every file the proof may write and every file it needs to
carry**: the app catalogue and the app kinds' own data (M9-T17, M9-T18,
M9-T19, M9-T20), the grammar, the public brief, the archetype list, the private-face
scanner, the wording rule, the public level, the level descriptor, the lint
rule, the scenario's two checkers, the shop's seams, the door, the adapter,
the probe, the page catalogue's two checkers, the level's own allowlist, the
one place that names the shop's back door, the **second app** — its dispatch
table, its behaviour, its own copy catalogue and its own answer key — the
**third and fourth apps** — a booking desk and a helpdesk, each with its own
behaviour, its own copy catalogue and its own answer key — the **fifth app**,
the program with a command line, with the same three — the **level's
plan** (M9-T11), the **level's door** (M9-T10) with its own store of
prepared plans, its own registry of worlds, its own arrival at the shop and
its own route, and the **level's report** (M9-T12) — the report's own block,
the builder that reads it, the table its sentences come from, the row it is
read from, the panel that draws it and the two pages that show it — the
**apps' own plans** (M9-T22 — the table that wires each app to the plan it
brings, the board's own walks beside it, and the board's own selectors) — and
the test files that guard them.

**The list had drifted, and the drift was found on 2026-11-12** (M9-T10). The
level's two authors and the level's plan were added to the proof as
mutations, but their files were never added to the list above — so **sixty-one
mutations were refused** instead of proved, and the summary said "broken /
other: 63" where it should have said "red". The list is now the whole set, and
the refusal that caught it — a mutation whose file is not on the list — is
exactly the refusal that should catch it. **A refusal is not a proof.**

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, carries the main checkout's uncommitted work
across, breaks one guard at a time, runs the test file that guards it, and
puts the file back after every mutation. The worktree is removed at the end,
so the checkout is never modified.

Three guards the script keeps on itself:

- **It writes only inside its own worktree**, and only to the files named on
  the command line. A mutation whose file is not on that list is refused.
- **It restores each file from the bytes it read at the start**, so no two
  mutations can land on each other, and the file goes back exactly as it was.
- **It never writes to the checkout it was run from**, at all.

**Why it carries the working tree, and how.** The roguelike's first tasks have
not been committed, so a worktree of `HEAD` alone would not contain the thing
being proved — and a proof of a state that does not exist would prove
nothing. Tracked files are carried with `git apply`; untracked files are
copied, because `git diff` cannot carry a file the repository has never heard
of. When the change is committed both steps are no-ops.

`ONLY=M901` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary. `PROOF_KEEP=1` keeps the worktree and prints its path.

The tasks it covers (docs/IMPLEMENTATION_PLAN.md §5, **M9-T1**, **M9-T2**,
**M9-T3**, **M9-T4**, **M9-T5**, **M9-T6**, **M9-T10**, **M9-T11**,
**M9-T12**, **M9-T17**, **M9-T18** and **M9-T19**):

> **M9-T1 — the fault grammar:** the catalogue of fault families: the public
> face (the guarantee), the private face (the symptom), the judging check kind
> and the step it needs, the area, the difficulty, the closed list of variants;
> the instance type and the enumeration; and the public brief — the only thing
> a player or a model's prompt may hold.
>
> **M9-T2 — the level descriptor:** the strict Zod shape of a level: its seed,
> its page archetypes, its products, its boss instance, its objective, its
> route; the public and private faces kept apart.
>
> **M9-T3 — the shop's active scenario:** the shop reads its products, its
> rules and its armed fault from the active scenario, with the default scenario
> byte-identical to today's; the arming endpoint is server-only, guarded like
> the reset hook, and not in the runner's allowlist.
>
> **M9-T4 — the generated pages:** a catalogue of page archetypes the shop
> already knows how to render, filled with the level's own content; every piece
> of model-written text bounded by a schema and escaped by the shop's own
> `esc()`.
>
> **M9-T5 — the level's own allowlist:** the run's target policy is built from
> the level's closed list of paths and product ids.
>
> **M9-T6 — the records:** an additive migration (v6) for the levels, their
> runs, the items and the person's own inventory; v1→…→v6 preserves every row,
> re-running is idempotent, and a migration that would destroy data is refused
> when it is applied.
>
> **M9-T17 — the app catalogue:** the app kind is a parameter of the level: the
> closed catalogue of projects under test, each with its own kinds of page,
> paths, content, scenario, copy slots and areas; the shop is the first kind
> and its behaviour does not move.
>
> **M9-T18 — the second app:** the task board: a to-do board with its own
> surfaces, content, copy slots and faults; the demo hosts it as an app of a
> world; each of its families is proved on → the check fails, off → it passes;
> and its default pages are proved byte-for-byte against the app of today.
>
> **M9-T19 — the third and fourth apps:** the booking desk and the helpdesk:
> two more projects under test, each with its own surfaces, content, copy
> slots, rules and faults; the demo hosts them as apps of a world; each of
> their families is proved on → the check fails, off → it passes; and their
> default pages are proved against the apps of today.
>
> **M9-T20 — the fifth app, the program:** the **ledger**: a program with a
> command line, and the first app that is not a website. It is reached with
> the actions that already exist — a `fill` into its prompt and a `click` on
> its **Run** button — so the permitted action set is not widened; it brings
> its own surfaces, reach, content, rules, copy slots and faults; one of its
> four families is a **rule** (the total of a statement against the entries
> above it) and the other three are values; and each of its families is
> proved on → the check fails, off → it passes.
>
> **M9-T10 — the level's door:** the third door, beside the mission's door and
> the hunt's door: create a level, arm the shop for that person's session,
> prepare the plan, show it, and confirm it (D-035) — the plan is shown before
> anything runs, the browser names the plan by its id, and the world's name
> stays a capability.
>
> **M9-T11 — the level's plan:** the plan a level produces, derived by pure
> code from the level: the walk of the level's family, the one check that can
> judge it, and the level's own allowlist and account.
>
> **M9-T12 — the level's report:** the report of a run that played a level: the
> level's seed, its app, its objective, the boss's **public** face and who
> wrote it are **rows the report reads** — never redrawn from the seed — and
> the `levelMode` label stands beside the plan's own label. The boss's family
> is the answer to *"which fault is this?"* and it stays on the server
> (D-072 §5), so the report names the boss by its **code**, and a brief that
> carries the family is **refused, not trimmed** (D-105).

**What is proved, in one line each.**

*The grammar (M9-T1).*

- The **judge is expressible** (M901): a sense no check kind can say is
  refused, so a fault no check can judge cannot be written down.
- The **family's needs are real** (M902, M903): a page no variant's route
  reaches is refused, and an offered family has to need something.
- The **offer flag is honest** (M904, M905, M907): a family that is not
  offered says why, a family that is offered does not, and a family that is
  not offered carries no variants.
- A **route walks each page once** (M906).
- The **judgeability is a refusal** (M908, M909): a route that misses a
  needed page is refused with a reason, and so is a judge no kind can
  express.
- The **instance is refused** (M910, M911, M912, M913): an unknown family, a
  family that is not offered, an unknown variant, and an extra field.
- The **enumeration is complete** (M914): every offered family times its
  variants — a number, not a hope.
- The **public brief is the public face** (M915, M916, M920): it hands out
  the guarantee and not the symptom, it hands out no family id, and a whole
  family is **refused** rather than trimmed into one.
- The **catalogue and the registry agree** (M917, M918, M919), in both
  directions, and a family that is not offered keeps its reason.
- The **page list is closed** (M921).
- The **private face stays private** (M922, M923): the scanner finds the
  vocabulary, and the lint rule refuses the import.

*The level descriptor (M9-T2).*

- The **level's pages are a set** (M931, M932): a page listed twice, and a
  route that walks a page twice, are both refused.
- The **route stays inside the level** (M933) and **walks the scenario**
  (M936): a page the level does not have, and a page the scenario walks that
  the route does not, are both refused.
- The **products are distinct** (M934) and their **numbers are bounded**
  (M940, M941): two products may not share an id, a seed is a seed, and a
  price is a whole number of baht.
- The **boss is a boss** (M935): a level may not hide a family the catalogue
  does not have, does not offer, or does not have a variant of.
- The **objective is a guarantee** (M937, M938): the English side is a
  word-level difference and the Thai side is a containment rule, and both
  refuse an objective that gives the diagnosis away.
- The **two faces stay apart** (M939, M942, M943): a public level carrying a
  private field is refused, a level carrying a field it does not name is
  refused, and the public view hands out the brief and not the boss.
- The **descriptor stays server-side** (M944, M945): the lint rule refuses a
  client that imports it, and the scanner finds its vocabulary.

*The shop's active scenario (M9-T3).*

- The **arena's shape is a shape** (M946, M947, M948, M949, M950, M951): a
  field the scenario does not name is refused, a price is a whole number of
  baht, a product has a price, the tax rate is a rate, an armed fault is a
  fault's name, and the same fault is not armed twice.
- The **two checkers agree** (M952, M953): the shop refuses a fault it has
  never heard of, and it refuses a scenario that carries a field it does not
  name — the same refusals the arena makes.
- The **default scenario is the shop of today** (M954): the shipped faults
  are in it.
- The **door is the arena's** (M955, M956, M957): it asks for the header, it
  refuses a body carrying a field it does not name, and it refuses a world it
  has never heard of.
- The **shop really reads the scenario** (M958, M959, M960): a new world
  inherits the scenario that was armed, the shop quotes with the scenario's
  rules, and the shop reads the scenario's armed faults.
- The **door is out of a run's reach** (M961): the allowlist does not carry
  it.
- The **probe can fail** (M962): a probe that always says "the fault is
  there" is refused by the test that asks it of a shop with the fault off.
- The **adapter is careful** (M963, M964, M965, M966): it sends the header,
  it checks the scenario before the socket, it never puts the world's name in
  a reason, and it never throws.

*The shop's page catalogue (M9-T4).*

- The **catalogue is closed** (M967, M968): a page the shop has never heard of,
  and a word it has no slot for, are both refused.
- The **words are words** (M969, M970): a word that is not text, and a word
  that is longer than its slot allows, are both refused.
- The **shop's own words stand** (M971): a word the level did not write is the
  shop's own, so a shop nobody armed says what it has always said.
- The **shop really reads the words** (M972, M973, M982): the level's words
  reach the page, they are escaped, and the page prints the catalogue's word
  rather than its own.
- The **door applies the words** (M974, M975, M976, M983): it applies them to
  the world it is armed on and to the world the next visitor walks into, it
  refuses words that do not check out, and it does not arm half a shop.
- The **arena's copy is the same shape** (M977, M978, M979, M980): the same
  refusals, and the same bounds.
- The **shop of today is the shop of today** (M981): the catalogue's default
  words are the words the shop printed before the catalogue existed.

*The level's own allowlist (M9-T5).*

- The **level's paths are the level's** (M988, M992): a path outside the level
  is refused even when the demo allows it, and the table names no path the
  demo does not allow.
- The **products are the level's** (M986, M987): the level's own product ids
  are the ones a run may reach, and there is no product collection when the
  level walks no product page.
- The **back door is out of a run's reach** (M984, M985, M991, M993): the
  builder refuses a table that names it, the back door is recognised as one
  whatever is written on it, and the table itself names none.
- The **target is the level's** (M990, M994, M989): the run's target carries
  the level's own paths, a level it cannot build a policy for is refused, and
  a kind of page the shop does not know is refused.
- The **basket's operations belong to the basket** (M995): the add, the change
  and the removal are the basket's, not the page the click came from — so a
  level with no basket may not change one, and a route that walks the basket
  may change it wherever the click came from.

*The app catalogue (M9-T17, D-085).*

- The **catalogue is closed** (M1201): an app nobody knows is refused, and the
  refusal names the apps that **are** known.
- The **level fits its app** (M1202, M1203, M1204, M1205): the brief's area is
  the app's area, the content is the app's content, the route walks only the
  app's kinds of page, and the level has only the app's kinds of page.
- The **policy is the app's** (M1206): a level of an app nobody knows is
  refused rather than quietly measured against the shop.
- The **family belongs to the app** (M1207, M1208, M1209): a fault is filed
  under an area the app has, needs only the app's pages, and walks only the
  app's pages.
- The **shop knows what it is** (M1210): a scenario naming an app the store
  does not host is refused at the door.
- The **two faces stay two faces** (M1211): the public level names its app,
  so the app kind's own modules are in the client's reach — and none of them
  speaks the private vocabulary.

*The second app — the task board (M9-T18, D-094).*

- **One world is one app** (M1212, M1213, M1214): the app a scenario names is
  the app the world is, and the store's dispatch hands a board world to the
  board.
- **The board is not the shop with another name** (M1215, M1216, M1217): the
  board's scenario is checked against the board's shape, its words against the
  board's catalogue, and it brings its own tasks.
- **The rule 9 of the board** (M1218, M1219, M1220, M1221): the sprint's total,
  the Done filter, the name a move control announces and the over-capacity
  notice each stop misbehaving when their fault is switched off — so the check
  that sees the fault **can** fail.
- **The board's words and pages are the ones it first shipped** (M1222).
- **The catalogue holds the board** (M1223), and **the board's own reach
  table** names the sprint (M1224).

*The third and fourth apps — the booking desk and the helpdesk (M9-T19).*

- **The desk is not the shop with another name** (M1229, M1230, M1231): the
  desk's scenario is checked against the desk's shape, its words against the
  desk's catalogue, and it brings its own services.
- **The rule 9 of the desk** (M1225, M1226, M1227, M1228): the day's total,
  the slot that was taken, the name a book control announces and the
  over-limit notice each stop misbehaving when their fault is switched off —
  so the check that sees the fault **can** fail.
- **The desk's words and numbers are the ones it first shipped** (M1232,
  M1233), and **the desk's own reach table** names the schedule (M1234).
- **The helpdesk is not the shop with another name** (M1240, M1241, M1242):
  the helpdesk's scenario is checked against the helpdesk's shape, its words
  against the helpdesk's catalogue, and it brings its own tickets.
- **The rule 9 of the helpdesk** (M1235, M1236, M1237, M1238, M1239): the
  queue's total, the state of a closed ticket, the name of the agent handling
  it, the report's waiting line and the over-limit notice each stop
  misbehaving when their fault is switched off.
- **The helpdesk's words and numbers are the ones it first shipped** (M1243,
  M1244), and **the helpdesk's own reach table** names the queue (M1245).
- **The catalogue holds the desk and the helpdesk** (M1246, M1247).

*The three that stayed green, and what they found (M9-T6).*

- **M1217, M1231 and M1242 stayed GREEN** when the whole file was run over
  the tree. They were aimed at `applyScenario` — the path a **named** world
  takes — and **no test walked that path**, so breaking it changed nothing a
  test could see. A guard no test could fail is a finding, not a pass.
- They are **re-aimed** at `freshWorld`, which decides what a world holds
  when a visitor arrives — the code the board's, the desk's and the helpdesk's
  own tests walk.
- The path they used to name now has a **test of its own**
  (`tests/unit/demo-scenario.test.ts`: *"arms the world it is given, and that
  world takes the scenario"*) and a **mutation of its own** (M1258): the world
  the arena names — the one a run walks in — takes the scenario it is given.
  **No test was weakened**: one was added.

*The records (M9-T6).*

- **The level and its boss are two rows** (M1250): the boss is private, so it
  is kept in a table of its own and a read of the public level cannot take the
  family id with it — there is nothing there to take.
- **The owner is real** (M1248, M1249): a level may belong to nobody — a row
  that belongs to nobody belongs to nobody — and it may not point at a person
  who was never stored.
- **A level has one boss** (M1251), and **a person holds one of each item**
  (M1252): there is one item per family, so the same item twice would be the
  same fact twice.
- **The inventory says what it says** (M1253, M1254): the run that earned an
  item must exist, and a row must name an item.
- **The level is a level** (M1255): it has a seed, so the same seed can draw
  the same level.
- **The run says what it played and what it did** (M1256, M1257): the level it
  played, and the effect the item had — recorded when it fired, not inferred
  afterwards (D-073 §5).

*The level's authors (M9-T8, M9-T9).*

- **An answer is judged before it is used** (M1259, M1260): the draft is strict
  at both levels, so a field the level does not have is **refused** rather
  than trimmed — a trimmed answer was still offered, and the offer is what has
  to be refused.
- **Every refusal is a refusal** (M1261–M1266): a boss code nobody knows, a
  family the catalogue does not offer, a boss of another app, a scenario the
  family does not have, a boss the route cannot judge and content the app
  cannot draw. The last two are reached by **handing in** a doctored
  catalogue or app, because the real ones make them unreachable — and a
  refusal no test could walk is a guard, not a check.
- **The prompt carries no answer** (M1267–M1271): no family id, no symptom,
  no symptom in Thai, no scenario's note, and no block may use its own
  family's diagnostic words. The guard lives in the **source**, so it can be
  broken on purpose; a rule written inside a test could not.
- **A prompt that leaks is not sent** (M1272).
- **There is no fallback** (M1273, M1277): a level the model wrote says so,
  and the arena picks its author **once**, from the environment — a model path
  that cannot write a level refuses rather than drawing one and calling it
  `llm` (rule 8).
- **The one retry is a retry, and only a retry** (M1274, M1275, M1276): an
  answer that arrived and could not be used is asked for once more, with the
  complaint; a timeout or a rate limit is not asked for again.
- **The seed decides the level** (M1278, M1279, M1280, M1281, M1288): the same
  seed draws the same level, the seed — and not the clock — decides **the boss**
  and **the catalogue**, an app with no boss to play is refused, content the
  app cannot draw is refused, and the objective is the **promise** and not the
  symptom.

*The level's plan (M9-T11).*

- The **plan is refused in its own words** (M1302, M1307, M1310): a check that
  could never be answered, a level with no allowlist of its own and a plan the
  schema does not accept each carry a reason of their own — a refusal that
  shares a reason with another refusal is a refusal nobody can act on.
- The **bindings are the walk's own** (M1303, M1304, M1305): a check, a term
  and a total each name a step that is not there, and each is refused.
- The **check is the family's own** (M1306): a check of a kind the family
  cannot be judged by is refused — the family decides, not the plan.
- The **plan fits the run** (M1308, M1309): a plan longer than the run's
  budget is refused, and a plan the schema would have to repair is refused
  rather than repaired.
- The **plan says which level it is for** (M1311) and **what it quotes**
  (M1312): the tax line carries the level's own rate.
- The **names are the shop's own** (M1313, M1314, M1315, M1316, M1317): a name
  that carries a line of the shop's summary, a quote, a backslash or a control
  character is refused, and so are two names that are the same or alike.
- The **account is one the shop would accept** (M1318, M1319) — and the
  arena's copies of the shop's own rules **do not drift** (M1320, M1321,
  M1322).

*The level's door (M9-T10).*

- The **boss is the level's own** (M1323, M1324): the scenario arms the
  level's fault and nothing else, and a level of another app is not armed as
  the shop.
- The **refusals tell each other apart** (M1325, M1326, M1329, M1333): the two
  scenario refusals, the door's own refusal of a broken public face and the
  shop's two refusals each have a code of their own.
- **Nothing is touched until it can be** (M1327, M1328, M1330, M1331, M1332):
  the plan is built against the run's own budget, the public face is checked,
  the level is written down before the shop is armed, and the shop is armed
  only when it opened and would take the level.
- **The world's name is a capability** (M1334, M1335, M1336, M1337): it
  reaches neither a reason, nor the browser, nor the pending plan, nor the
  run's row — only the run.
- **The label is a fact** (M1338): a plan never says `llm` because a fallback
  said so.
- **The plan is the server's own** (M1339, M1340): the level's plan is
  recorded as the level's, and a plan from the mission's door is refused.
- **The plan belongs to a person, and is spent once** (M1344, M1345): a plan
  prepared for somebody else is neither found nor taken, and a run spends the
  plan it started with.
- **The run stands in the shop that was armed** (M1341, M1342, M1343): the
  row is written before the screen is released, the screen is released when
  the run is over, and the approval carries the name that was given.
- **The world is the one the shop was armed in** (M1346, M1347, M1348, M1349):
  the plan's world is in a namespace of its own, it does not slide, and a name
  the shop would reject is never remembered.
- **The arrival carries the name and nothing else** (M1350, M1351, M1352,
  M1353, M1354): a name that is not a world's name never reaches the shop, the
  name never travels in a reason, the cookie is the world's and the world's
  alone, the world is not a cacheable thing, and the shop's own answer is
  checked.
- **The route knows its callers and its body** (M1355, M1356, M1357, M1358,
  M1359, M1360): another site's request, a request with no session, a body
  that carries anything else, a confirm that names no plan and a confirm that
  names nobody are all refused.

*The level's report (M9-T12, D-105).*

- The **report reads the rows** (M1401, M1403, M1409): the report carries the
  level, the objective is the level's own sentence, and the level is handed to
  the builder from the row it was read from — a level redrawn from its seed
  would be a level that may not be the one that was played.
- The **label says who wrote it** (M1402, M1404, M1414): the `levelMode` is
  the level's **author** and not the plan's mode, an author this build does
  not know is not called the generator, and the two known authors are not
  given the same words.
- The **boss is named by its code** (M1405, M1406): a brief that carries the
  family is **refused** rather than trimmed, and a brief this build cannot
  read is said so rather than hidden.
- The **row belongs to its person** (M1407): the level's own row is read
  through the scope, so another person's level is not there.
- **A broken row is not a crash** (M1408): a brief that is not JSON reads as
  nothing, and the page says the boss is not named.
- The **panel writes no sentence of its own** (M1410, M1411, M1413): the
  note, the boss's code and the seed are drawn, and the Thai half of the
  title is **marked** (M1412).
- **The two pages show it** (M1415, M1416, M1417): the run's page draws the
  level and shows the label, and the level's door links to the run's report.

*The fifth app, the program (M9-T20, D-107).*

- The **seams are the faults** (M1418, M1419, M1420, M1421): the statement's
  total leaves the last line out, the program does not say that it does not
  know a command, does not say that a statement has nothing to show, and does
  not warn about a balance below the minimum — and each of the four is
  **switched off** when the mutation takes the seam away.
- The **program says what it means** (M1422, M1423, M1432): the output block
  is **always** on the page, an amount carries the sign its kind gives it,
  and a filter is the filter it says it is.
- The **two copies do not drift** (M1424, M1425): the demo's own bound and
  the arena's own bound are one bound, and a bound that moves on one side
  only is caught by the other.
- The **program is its own project** (M1426, M1428, M1429): a run of the
  program is held to the terminal's own paths, the app a family is filed under
  is consulted, and the program's one **rule** is still a rule.
- The **two checkers agree** (M1427, M1430): the arena refuses a transaction
  the program could not count, and the program refuses two entries with one
  id.
- The **router hands a world to one app** (M1431): a ledger's world never
  reaches the shop's handlers.
"""

import json
import os
import shutil
import subprocess
import sys
import tempfile

# **The rules both proofs share** — what an anchor is, and what a run earned.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from proof_rules import (  # noqa: E402
    EXIT_ALL_RED,
    EXIT_NOT_PROVED,
    EXIT_STALE,
    check_source,
    classify_run,
    clear_results,
    edit_source,
    failed_names,
    report,
    report_stale,
    stale_anchors,
    write_results,
)

# The checkout this script was run from: `tools/proofs/<this file>`.
MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)

# The throwaway worktree, created by `main()` and removed when it is done.
WORKTREE = None

# The bytes of each allowed file, as they were when the proof started.
PRISTINE = {}

# The test file that guards every mutation below.
GRAMMAR_TEST = "tests/unit/rogue-fault-grammar.test.ts"

# **The level descriptor's own test file** (M9-T2).
LEVEL_TEST = "tests/unit/rogue-level.test.ts"

# The files the mutations break.
GRAMMAR = "src/domain/rogue/fault-grammar.ts"
BRIEF = "src/domain/rogue/level-brief.ts"
ARCHETYPES = "src/domain/rogue/page-archetypes.ts"
PRIVATE_FACE = "src/domain/rogue/private-face.ts"
ESLINT = "eslint.config.mjs"

# **The level half** (M9-T2): the descriptor, its public face, and the wording
# rule the objective is checked against.
LEVEL = "src/domain/rogue/level.ts"
PUBLIC_LEVEL = "src/domain/rogue/public-level.ts"
WORDING = "src/domain/rogue/wording.ts"

# **The shop's active scenario** (M9-T3): the arena's copy of the shape, the
# shop's own copy, the shop's seams, the door, and the adapter that walks
# through it.
SCENARIO = "src/domain/rogue/scenario.ts"
ARM_SCENARIO = "src/runner/shop/arm-scenario.ts"
DEMO_SCENARIO = "demo/scenario.mjs"
DEMO_SERVER = "demo/server.mjs"
ALLOWLIST = "src/domain/targets/allowlist.ts"

# The probes the scenario suite asks — one copy of a probe, two ways of arming
# the fault (M9-T3).
PROBES = "tests/unit/helpers/demo-probes.ts"

# **The shop's page catalogue** (M9-T4): the shop's own copy of the words a
# level may write, and the arena's copy of the same shape.
DEMO_PAGES = "demo/pages.mjs"
PAGE_CONTENT = "src/domain/rogue/page-content.ts"

# The test files that guard them.
SCENARIO_TEST = "tests/unit/rogue-scenario.test.ts"
DEMO_SCENARIO_TEST = "tests/unit/demo-scenario.test.ts"
ARM_SCENARIO_TEST = "tests/unit/arm-scenario.test.ts"
PAGES_TEST = "tests/unit/demo-pages.test.ts"
PAGE_CONTENT_TEST = "tests/unit/rogue-page-content.test.ts"

# **The level's own allowlist** (M9-T5): the policy a level's run is held to,
# and the shop's back door — the one place that names it.
LEVEL_ALLOWLIST = "src/domain/rogue/level-allowlist.ts"
STORE_PATHS = "src/domain/shop/store-paths.ts"
LEVEL_ALLOWLIST_TEST = "tests/unit/rogue-level-allowlist.test.ts"

# **The app catalogue** (M9-T17, D-085): the app kind is a **parameter** of a
# level, so the shop's own data moved into the app kind's own module and the
# catalogue became a place where several kinds could live.
#
# - `APP_KIND` holds the **shape** every kind answers to — no data, so the
#   catalogue and the kind cannot make a circle;
# - `APP_KINDS` is the **catalogue** itself, and the place a level's app name
#   is looked up;
# - `SHOP_APP` is the **shop's** own data: its kinds of page, what each may
#   reach, the shape of its content and of its scenario, its copy slots and
#   its areas;
# - `LEVEL_APP` is the **judgement** a level and its app are held to, in one
#   place, so the private level and the public one cannot disagree.
APP_KIND = "src/domain/rogue/app-kind.ts"
APP_KINDS = "src/domain/rogue/app-kinds.ts"
SHOP_APP = "src/domain/rogue/apps/shop.ts"
LEVEL_APP = "src/domain/rogue/level-app.ts"
APP_KINDS_TEST = "tests/unit/rogue-app-kinds.test.ts"

# **The task board** (M9-T18, D-094): the demo's **second** app. The store
# hosts two apps now, and a world is **one** app — so the board has its own
# words, its own scenario, its own pages and its own faults, and the store's
# router hands a board world to the board and a shop world to the shop.
#
# - `DEMO_APPS` is the **dispatch table** the store asks "whose words are
#   these?", and the one place the rule "the app a scenario names" lives;
# - `DEMO_BOARD` is the board's **behaviour**, with every fault injected at a
#   named seam — the rule-9 cases break exactly those seams;
# - `DEMO_BOARD_PAGES` is the board's **copy catalogue**, and the checked-in
#   fixture holds it to the words the board printed when it first shipped;
# - `BOARD_APP_KIND` is the board's own **app kind** — its kinds of page, what
#   each may reach, its content, its scenario, its copy slots and its areas.
DEMO_APPS = "demo/apps.mjs"
DEMO_BOARD = "demo/board.mjs"
DEMO_BOARD_PAGES = "demo/board-pages.mjs"
DEMO_BOARD_DEFECTS = "demo/board-defects.mjs"
DEMO_REGISTRY = "demo/registry.mjs"
BOARD_APP_KIND = "src/domain/rogue/apps/task-board.ts"

# The board's own test file, and the two files it needs beside it.
BOARD_TEST = "tests/unit/demo-board.test.ts"
BOARD_FAULTS = "tests/unit/helpers/board-faults.ts"
BOARD_WORDS_FIXTURE = "tests/unit/fixtures/default-board-words.json"
BOARD_PAGES_FIXTURE = "tests/unit/fixtures/default-board-pages.json"

# **The third and fourth apps** (M9-T19): the demo's **booking desk** and its
# **helpdesk**. Two more projects under test, and each answers the same three
# questions the board answered: is the app the app it says it is, can each of
# its faults be **seen** by a check, and is the app nobody armed the app of
# today?
#
# - `DEMO_BOOKING` and `DEMO_HELPDESK` are the two desks' **behaviour**, with
#   every fault injected at a named seam — the rule-9 cases break exactly
#   those seams;
# - `DEMO_BOOKING_PAGES` and `DEMO_HELPDESK_PAGES` are the two copy
#   catalogues, and the checked-in fixtures hold them to the words the desks
#   printed when they first shipped;
# - `BOOKING_APP_KIND` and `HELPDESK_APP_KIND` are the two apps' own **app
#   kinds** — their kinds of page, what each may reach, their content, their
#   scenario, their copy slots and their areas.
DEMO_BOOKING = "demo/booking.mjs"
DEMO_BOOKING_PAGES = "demo/booking-pages.mjs"
DEMO_BOOKING_DEFECTS = "demo/booking-defects.mjs"
BOOKING_APP_KIND = "src/domain/rogue/apps/booking.ts"
DEMO_HELPDESK = "demo/helpdesk.mjs"
DEMO_HELPDESK_PAGES = "demo/helpdesk-pages.mjs"
DEMO_HELPDESK_DEFECTS = "demo/helpdesk-defects.mjs"
HELPDESK_APP_KIND = "src/domain/rogue/apps/helpdesk.ts"

# **The fifth app — the program** (M9-T20, D-107): the demo's **ledger**, the
# first app that is not a website. It is a program with a command line, and it
# answers the same three questions the other four apps answered: is the app the
# app it says it is, can each of its faults be **seen** by a check, and is the
# app nobody armed the app of today?
#
# - `DEMO_LEDGER` is the program's **behaviour**, with every fault injected at
#   a named seam — the rule-9 cases break exactly those seams;
# - `DEMO_LEDGER_PAGES` is the program's **copy catalogue**, and the
#   checked-in fixture holds it to the words it printed when it first shipped;
# - `LEDGER_APP_KIND` is the program's own **app kind** — its kinds of page,
#   what each may reach, its content, its scenario, its copy slots and its
#   areas.
DEMO_LEDGER = "demo/ledger.mjs"
DEMO_LEDGER_PAGES = "demo/ledger-pages.mjs"
DEMO_LEDGER_DEFECTS = "demo/ledger-defects.mjs"
LEDGER_APP_KIND = "src/domain/rogue/apps/ledger.ts"
LEDGER_TEST = "tests/unit/demo-ledger.test.ts"
LEDGER_FAULTS = "tests/unit/helpers/ledger-faults.ts"
LEDGER_WORDS_FIXTURE = "tests/unit/fixtures/default-ledger-words.json"
LEDGER_CONTENT_FIXTURE = "tests/unit/fixtures/default-ledger-content.json"

# **The app half's own guards** (M9-T21): the claims the apps hold **about
# themselves** — the drawer, the world's narrowing, and the store's own refusal
# of an app it does not host.
#
# Each app was proved app by app (its own faults, its own dispatch, its own
# copy), and none of that proved the guards **the app keeps on itself**. So
# they are proved here, one at a time, in one file:
#
# - the **drawer** refuses a shape its app does not perform, and never serves
#   content its app cannot serve;
# - a shape an app **names** is a shape its drawer can **draw** — the two lists
#   are held to each other here, because two lists that drift is a boss nobody
#   can be sent to play;
# - a **world is one app**: each app narrows the world before it reads a rule
#   out of it;
# - the **store** refuses the words of an app it does not host, by name.
APP_GUARDS_TEST = "tests/unit/rogue-app-guards.test.ts"
BOARD_PLAN_TEST = "tests/unit/rogue-board-plan.test.ts"
BOARD_WALKS = "src/domain/rogue/level/board-walks.ts"
BOOKING_PLAN_TEST = "tests/unit/rogue-booking-plan.test.ts"
BOOKING_WALKS = "src/domain/rogue/level/booking-walks.ts"
BOOKING_PAGES = "src/domain/plans/booking-pages.ts"
HELPDESK_PLAN_TEST = "tests/unit/rogue-helpdesk-plan.test.ts"
HELPDESK_WALKS = "src/domain/rogue/level/helpdesk-walks.ts"
HELPDESK_PAGES = "src/domain/plans/helpdesk-pages.ts"
LEDGER_PLAN_TEST = "tests/unit/rogue-ledger-plan.test.ts"
LEDGER_WALKS = "src/domain/rogue/level/ledger-walks.ts"
LEDGER_PAGES = "src/domain/plans/ledger-pages.ts"
APP_PLANS = "src/domain/rogue/level/app-plans.ts"
LEVEL_SCENARIO = "src/domain/rogue/level/scenario.ts"

# **The records** (M9-T6): the migration that gives the game its levels, the
# runs that play them and the inventory — and the test that guards them.
#
# The migration is **pure data** (a list of SQL statements), so a mutation of
# it is a change to a statement rather than to a function: the owner stops
# being checked, the key stops being a key, a column stops being there.
MIGRATIONS_FILE = "src/db/migrations.ts"
DB_MIGRATIONS_TEST = "tests/unit/db-migrations.test.ts"

# The two desks' own test files, and the files they need beside them.
BOOKING_TEST = "tests/unit/demo-booking.test.ts"
BOOKING_FAULTS = "tests/unit/helpers/booking-faults.ts"
BOOKING_WORDS_FIXTURE = "tests/unit/fixtures/default-booking-words.json"
BOOKING_CONTENT_FIXTURE = "tests/unit/fixtures/default-booking-content.json"
HELPDESK_TEST = "tests/unit/demo-helpdesk.test.ts"
HELPDESK_FAULTS = "tests/unit/helpers/helpdesk-faults.ts"
HELPDESK_WORDS_FIXTURE = "tests/unit/fixtures/default-helpdesk-words.json"
HELPDESK_CONTENT_FIXTURE = "tests/unit/fixtures/default-helpdesk-content.json"

# **The app half's own guards** (M9-T21).
#
# The five apps were proved app by app — each app's faults through the real
# check, each app's own task with its own mutations. What was left unguarded
# were the guards the apps hold **about themselves**: the drawer that refuses a
# shape it does not perform, the drawer that never serves what the app cannot
# serve, the shape an app names and its drawer cannot draw, the store that
# refuses the words of an app it does not host, and the narrowing that makes a
# world one app.
#
# The test file is one file for all of them, because the guards are one family:
# each app's own claims about itself.
APP_GUARDS_TEST = "tests/unit/rogue-app-guards.test.ts"
BOARD_PLAN_TEST = "tests/unit/rogue-board-plan.test.ts"
BOARD_WALKS = "src/domain/rogue/level/board-walks.ts"
BOOKING_PLAN_TEST = "tests/unit/rogue-booking-plan.test.ts"
BOOKING_WALKS = "src/domain/rogue/level/booking-walks.ts"
BOOKING_PAGES = "src/domain/plans/booking-pages.ts"
HELPDESK_PLAN_TEST = "tests/unit/rogue-helpdesk-plan.test.ts"
HELPDESK_WALKS = "src/domain/rogue/level/helpdesk-walks.ts"
HELPDESK_PAGES = "src/domain/plans/helpdesk-pages.ts"
LEDGER_PLAN_TEST = "tests/unit/rogue-ledger-plan.test.ts"
LEDGER_WALKS = "src/domain/rogue/level/ledger-walks.ts"
LEDGER_PAGES = "src/domain/plans/ledger-pages.ts"
APP_PLANS = "src/domain/rogue/level/app-plans.ts"
LEVEL_SCENARIO = "src/domain/rogue/level/scenario.ts"

# **The level's authors** (M9-T8, M9-T9): the model writes the level, and the
# grammar's own draw writes it too — and the prompt that carries the model's
# answer is **checked** before it is sent.
#
# - `LEVEL_DRAFT` is the shape an answer has, strict at both levels: a field
#   the level does not have is refused rather than trimmed;
# - `LEVEL_AUTHOR` is the **judgement** of an answer — the one place a draft
#   becomes a level, and every refusal it has;
# - `LEVEL_PROCEDURAL` is the draw, and the seed is its only input;
# - `PROMPT_GUARD` is the **check on the prompt**, and it lives in the source
#   rather than in a test — a rule written inside a test cannot be shown to
#   fail, because breaking it only weakens the test;
# - `LEVEL_PROMPT` builds the prompt and refuses to build one that leaks;
# - `MODEL_LEVEL` is the model path: the one retry, and **no fallback**;
# - `LEVEL_AUTHOR_FACTORY` is where the arena chooses, **once**, which author
#   writes its levels (rule 8).
LEVEL_DRAFT = "src/domain/rogue/level/draft.ts"
LEVEL_AUTHOR = "src/domain/rogue/level/author.ts"
LEVEL_PROCEDURAL = "src/domain/rogue/level/procedural.ts"
PROMPT_GUARD = "src/domain/rogue/level/prompt-guard.ts"
LEVEL_PROMPT = "src/llm/level-prompt.ts"
MODEL_LEVEL = "src/llm/model-level.ts"
LEVEL_AUTHOR_FACTORY = "src/runner/orchestrator/level-author-factory.ts"

# The four test files that hold them.
LEVEL_AUTHOR_TEST = "tests/unit/rogue-level-author.test.ts"
LEVEL_PROCEDURAL_TEST = "tests/unit/rogue-procedural-level.test.ts"
LEVEL_PROMPT_TEST = "tests/unit/llm-level-prompt.test.ts"
MODEL_LEVEL_TEST = "tests/unit/llm-model-level.test.ts"

# **The level's plan** (M9-T11). Three files and the one test file that
# holds them:
# - `LEVEL_PLAN` turns a level into a plan, and refuses a level it cannot
#   turn into one — in words, because the reader is a person;
# - `LEVEL_WALK` is the **one** place a check is bound to a step, so a walk
#   that does not read what its check names can be refused in one place;
# - `SHOP_WALKS` is the shop's own walks, and the arena's copies of the
#   shop's own rules (the address shape, the password length, the rounding).
LEVEL_PLAN = "src/domain/rogue/level/plan.ts"
LEVEL_WALK = "src/domain/rogue/level/walk.ts"
SHOP_WALKS = "src/domain/rogue/level/shop-walks.ts"
LEVEL_PLAN_TEST = "tests/unit/rogue-level-plan.test.ts"

# **The level's door** (M9-T10). The third door, beside the mission's door and
# the hunt's door: a level is drawn, the shop is armed for it, the plan is
# shown, and a person approves it before anything runs (D-035).
#
# - `LEVEL_RUNS` is the door itself — the order, the refusals, the world and
#   the plan that the server keeps;
# - `LEVEL_SCENARIO` turns a level into a scenario the shop can serve, and
#   **arms the level's own boss** and nothing else;
# - `PENDING_PLANS` is the store of prepared plans the three doors share, and
#   the scope that says whose plan it is;
# - `SHOP_WORLDS` holds the names of the worlds — one namespace each, so a
#   run's world, a person's world and a prepared plan's world cannot be
#   confused for one another;
# - `OPEN_WORLD` is the arrival that makes the shop **have** the world, and it
#   carries the name and nothing else;
# - `LEVELS_ROUTE` is the seam between the browser and the door: who may
#   call it, what it accepts, and what it refuses.
LEVEL_RUNS = "src/runner/orchestrator/level-runs.ts"
LEVEL_SCENARIO = "src/domain/rogue/level/scenario.ts"
PENDING_PLANS = "src/runner/orchestrator/pending-plans.ts"
SHOP_WORLDS = "src/runner/orchestrator/shop-worlds.ts"
OPEN_WORLD = "src/runner/shop/open-world.ts"
LEVELS_ROUTE = "src/app/api/levels/route.ts"

# **The level's panel** (D-110) — the room's own page for the door, and the
# place where the person **names the app** they want to play.
LEVEL_PANEL = "src/app/level/level-panel.tsx"
LEVEL_PANEL_TEST = "tests/unit/rogue-level-panel.test.ts"

# The four test files that hold them.
LEVEL_RUNS_TEST = "tests/unit/rogue-level-runs.test.ts"
LEVELS_ROUTE_TEST = "tests/unit/levels-route.test.ts"
OPEN_WORLD_TEST = "tests/unit/open-world.test.ts"
SHOP_WORLDS_TEST = "tests/unit/shop-worlds.test.ts"

# **The level's report** (M9-T12). The report is a function of the stored rows,
# so the level is **read** and never redrawn from its seed (D-072 §7 rule 4) —
# and the boss is named by its **code**, because the family it belongs to is
# the answer to "which fault is this?" and it stays on the server (D-072 §5,
# D-105).
#
# - `LEVEL_REPORT` is the block the report carries: the seed, the app, the
#   objective, the boss's public face and who wrote the level — and **no free
#   text**: every sentence is looked up;
# - `BUILD_REPORT` is the builder, and it reads the level from the input;
# - `REPORT_WORDS` is the table the sentences come from;
# - `LEVELS_DB` reads the level's row, **scoped**, and only the public columns;
# - `READ_REPORT` is the seam between the database and the builder;
# - `RUN_LEVEL` is the panel, and it writes no sentence of its own;
# - `RUN_PAGE` and `LEVEL_DOOR` are the two pages that show it.
LEVEL_REPORT = "src/domain/reports/level-report.ts"
BUILD_REPORT = "src/domain/reports/build-report.ts"
REPORT_WORDS = "src/domain/reports/vocabulary.ts"
LEVELS_DB = "src/db/repositories/levels.ts"
READ_REPORT = "src/db/read-report.ts"
RUN_LEVEL = "src/app/_components/run-level.tsx"
RUN_PAGE = "src/app/runs/[runId]/page.tsx"
LEVEL_DOOR = "src/app/level/level-panel.tsx"

# The two test files that hold them: the report's own, and the design system's
# (the Thai half of the boss's title is marked there).
LEVEL_REPORT_TEST = "tests/unit/rogue-level-report.test.ts"
DESIGN_SYSTEM_TEST = "tests/unit/design-system.test.ts"

# **The export** (M9-T26, D-114). The report, leaving the arena as a file —
# the machine's copy as JSON ✅ and the person's copy as Markdown ✅.
#
# - `EXPORT` is the export itself: a **view** of the report ✅, never a second
#   builder ✅, and the file name it is offered under ✅;
# - `EXPORT_ROUTE` is the seam between the browser and the report ✅: the
#   shared guard ✅, the room's door ✅, the format ✅ and **whose run** ✅;
# - the two test files hold the export's own guards ✅ and the route's four
#   locks ✅.
EXPORT = "src/domain/reports/export.ts"
EXPORT_ROUTE = "src/app/api/runs/[runId]/export/[format]/route.ts"
EXPORT_TEST = "tests/unit/report-export.test.ts"
EXPORT_ROUTE_TEST = "tests/unit/report-export-route.test.ts"

# **The item a run earned** (M9-T27). The inventory's row says which run
# unlocked the item ✅, and the report now says it ✅ — so a reader of a
# level's report sees **what the run won** ✅, not only what it carried ✅.
#
# - `ITEMS_REPO` holds the inventory's rows ✅ — the read ✅ and the write ✅;
# - `ITEM_WORDING` holds the sentences ✅;
# - `EARNED_ITEM` is the panel the page draws ✅.
ITEMS_REPO = "src/db/repositories/items.ts"
ITEM_WORDING = "src/domain/rogue/item/wording.ts"
EARNED_ITEM = "src/app/_components/run-earned-item.tsx"
EARNED_ITEM_TEST = "tests/unit/report-earned-item.test.ts"

# **The hunt's export** (M9-T28 — D-114's second half ✅). The hunt's report
# leaving the arena as a file ✅: the same report, as **JSON** ✅ (the machine's
# copy ✅) and as **Markdown** ✅ (the person's copy ✅).
CAMPAIGN_EXPORT = "src/domain/campaign/campaign-export.ts"
CAMPAIGN_EXPORT_TEST = "tests/unit/report-campaign-export.test.ts"
CAMPAIGN_EXPORT_ROUTE = "src/app/api/campaigns/[campaignId]/export/[format]/route.ts"
CAMPAIGN_EXPORT_ROUTE_TEST = "tests/unit/report-campaign-export-route.test.ts"
CAMPAIGN_PAGE = "src/app/campaigns/[campaignId]/page.tsx"

# **The inventory's screen** (M9-T29 ✅): the screen of its own ✅ ✅ — what a
# person holds ✅ ✅ ✅ — and the **level's door** ✅ ✅ carrying the item the
# person named ✅ ✅ ✅.
LEVEL_RUNS = "src/runner/orchestrator/level-runs.ts"
LEVEL_RUNS_TEST = "tests/unit/rogue-level-runs.test.ts"
LEVELS_ROUTE = "src/app/api/levels/route.ts"
LEVELS_ROUTE_TEST = "tests/unit/levels-route.test.ts"
ITEM_VIEW = "src/domain/rogue/item/inventory-view.ts"
ITEM_VIEW_TEST = "tests/unit/rogue-inventory-view.test.ts"
ITEM_WORDING = "src/domain/rogue/item/wording.ts"
INVENTORY_PAGE = "src/app/inventory/page.tsx"
INVENTORY_SCREEN_TEST = "tests/unit/rogue-inventory-screen.test.ts"
PROXY = "src/proxy.ts"
LEVEL_PAGE = "src/app/level/page.tsx"
LEVEL_PANEL = "src/app/level/level-panel.tsx"

# **The hunt's report: what the waves earned** (M9-T30 ✅): the PM's answer ✅
# ✅ — **the rows decide** ✅ ✅ ✅. The hunt's report names what each wave
# earned ✅ ✅, and when no wave of the hunt earned anything ✅ ✅ the list is
# **empty** ✅ ✅ ✅ and the report **says so** ✅ ✅ ✅ ✅ — because a report
# that hid the empty state would read as *"the hunt was thorough"* ✅ ✅ ✅
# (D-089's own lesson ✅ ✅ ✅).
CAMPAIGN_REPORT = "src/domain/campaign/campaign-report.ts"
CAMPAIGN_EARNED_TEST = "tests/unit/campaign-earned.test.ts"

MUTATIONS = [
    # --- the judge has to be expressible --------------------------------------
    ("M901", GRAMMAR, GRAMMAR_TEST,
     "the schema no longer refuses a judge no check kind can express",
     [("""    const supported = JUDGE_SENSE_KINDS[family.judge.sense]
    if (!supported.includes(family.judge.kind)) {""",
       """    const supported = JUDGE_SENSE_KINDS[family.judge.sense]
    if (false) {""")]),

    # --- the family's needs are real ------------------------------------------
    ("M902", GRAMMAR, GRAMMAR_TEST,
     "the schema no longer refuses a family needing a page no variant reaches",
     [("""      if (family.variants.length > 0 && !family.variants.every((variant) => variant.route.includes(page))) {""",
       """      if (false) {""")]),

    ("M903", GRAMMAR, GRAMMAR_TEST,
     "the schema no longer refuses an offered family that needs nothing",
     [("""    if (family.offered && family.needs.length === 0) {""",
       """    if (false) {""")]),

    # --- the offer flag is honest ---------------------------------------------
    ("M904", GRAMMAR, GRAMMAR_TEST,
     "the schema no longer refuses a family that is not offered without a reason",
     [("""    if (!family.offered && family.notOfferedBecause === undefined) {""",
       """    if (false) {""")]),

    ("M905", GRAMMAR, GRAMMAR_TEST,
     "the schema no longer refuses an offered family carrying a reason",
     [("""    if (family.offered && family.notOfferedBecause !== undefined) {""",
       """    if (false) {""")]),

    ("M906", GRAMMAR, GRAMMAR_TEST,
     "the schema no longer refuses a route that walks a page twice",
     [("""        if (seen.has(page)) {""",
       """        if (false) {""")]),

    ("M907", GRAMMAR, GRAMMAR_TEST,
     "the schema no longer refuses a family that is not offered with variants",
     [("""    if (!family.offered && family.variants.length > 0) {""",
       """    if (false) {""")]),

    # --- judgeability is a refusal ---------------------------------------------
    ("M908", GRAMMAR, GRAMMAR_TEST,
     "a route that misses a needed page is no longer refused",
     [("""  const missing = family.needs.filter((need) => !route.includes(need))
  if (missing.length > 0) {""",
       """  const missing = family.needs.filter((need) => !route.includes(need))
  if (false) {""")]),

    ("M909", GRAMMAR, GRAMMAR_TEST,
     "a judge no check kind can express is no longer refused",
     [("""  const supported = JUDGE_SENSE_KINDS[family.judge.sense]
  if (!supported.includes(family.judge.kind)) {
    return {""",
       """  const supported = JUDGE_SENSE_KINDS[family.judge.sense]
  if (false) {
    return {""")]),

    # --- the instance is refused -----------------------------------------------
    ("M910", GRAMMAR, GRAMMAR_TEST,
     "an unknown family is no longer refused",
     [("""  const family = faultFamily(parsed.data.familyId)""",
       """  const family =
    faultFamily(parsed.data.familyId) ?? faultFamily('cart-total-omits-shipping')""")]),

    ("M911", GRAMMAR, GRAMMAR_TEST,
     "a family that is not offered is no longer refused",
     [("""  if (!family.offered) {
    return {""",
       """  if (false) {
    return {""")]),

    ("M912", GRAMMAR, GRAMMAR_TEST,
     "an unknown variant is no longer refused",
     [("""  const variant = family.variants.find((candidate) => candidate.id === parsed.data.variant)
  if (variant === undefined) {""",
       """  const variant = family.variants.find((candidate) => candidate.id === parsed.data.variant)
  if (false) {""")]),

    ("M913", GRAMMAR, GRAMMAR_TEST,
     "the instance schema stops refusing a field it does not know",
     [("""    familyId: z.string().min(1).max(80),
    variant: z.string().min(1).max(60),
  })
  .strict()""",
       """    familyId: z.string().min(1).max(80),
    variant: z.string().min(1).max(60),
  })""")]),

    # --- the enumeration is complete -------------------------------------------
    ("M914", GRAMMAR, GRAMMAR_TEST,
     "the enumeration skips a family’s later variants",
     [("""    for (const variant of family.variants) {
      instances.push({ familyId: family.id, variant: variant.id })
    }""",
       """    for (const variant of family.variants.slice(0, 1)) {
      instances.push({ familyId: family.id, variant: variant.id })
    }""")]),

    # --- the public brief is the public face ----------------------------------
    ("M915", GRAMMAR, GRAMMAR_TEST,
     "the brief hands out the symptom as the guarantee",
     [("""    guaranteeEn: family.guaranteeEn,""",
       """    guaranteeEn: family.symptomEn,""")]),

    ("M916", GRAMMAR, GRAMMAR_TEST,
     "the brief hands out the family’s id",
     [("""  return {
    code: family.code,
    area: family.area,""",
       """  return {
    code: family.code,
    familyId: family.id,
    area: family.area,""")]),

    ("M920", BRIEF, GRAMMAR_TEST,
     "the brief’s schema stops refusing a family — it trims it instead",
     [("""  })
  .strict()

export type FaultBrief""",
       """  })

export type FaultBrief""")]),

    # --- the catalogue and the registry agree ----------------------------------
    ("M917", GRAMMAR, GRAMMAR_TEST,
     "the catalogue’s guarantee drifts from the registry’s",
     [("""    guaranteeEn: 'The total equals subtotal, minus discount, plus shipping, plus VAT.',""",
       """    guaranteeEn:
      'The total equals subtotal, minus discount, plus shipping, plus VAT, plus a small fee.',""")]),

    ("M918", GRAMMAR, GRAMMAR_TEST,
     "a family’s id drifts from the registry’s",
     [("""    id: 'quantity-zero-keeps-line',""",
       """    id: 'quantity-zero-keeps-entry',""")]),

    ("M919", GRAMMAR, GRAMMAR_TEST,
     "a family that is not offered loses its reason",
     [('''    notOfferedBecause:
      'The quantity input carries min="1", so the browser refuses to submit a zero and a run cannot reach the fault through the shop’s own pages (D-023 rule 3). It is reachable over HTTP, but a player following the objective cannot get there.',''',
       """    notOfferedBecause: 'n/a',""")]),

    # --- the page list is closed -----------------------------------------------
    ("M921", ARCHETYPES, GRAMMAR_TEST,
     "a page outside the closed list is accepted",
     [("""export const PageArchetypeSchema = z.enum(PAGE_ARCHETYPES)""",
       """export const PageArchetypeSchema = z.string()""")]),

    # --- the private face stays private ----------------------------------------
    ("M922", PRIVATE_FACE, GRAMMAR_TEST,
     "the scanner no longer finds the import of the catalogue",
     [("""  { path: 'rogue/fault-grammar', says: 'imports the catalogue' },""",
       """  { path: 'rogue/fault-grammar-typo', says: 'imports the catalogue' },""")]),

    ("M923", ESLINT, GRAMMAR_TEST,
     "the lint rule no longer refuses the import of the catalogue",
     [("""            NO_LLM,
            NO_SQLITE_OUTSIDE_STORES,
            NO_ROGUE_PRIVATE_IN_UI,""",
       """            NO_LLM,
            NO_SQLITE_OUTSIDE_STORES,""")]),

    # --- the level descriptor: the pages are a set (M9-T2) ----------------------
    ("M931", LEVEL, LEVEL_TEST,
     "the level no longer refuses a page it lists twice",
     [("""    if (new Set(level.archetypes).size !== level.archetypes.length) {""",
       """    if (false) {""")]),

    ("M932", LEVEL, LEVEL_TEST,
     "the route may now walk the same page twice",
     [("""    if (new Set(level.route).size !== level.route.length) {""",
       """    if (false) {""")]),

    ("M933", LEVEL, LEVEL_TEST,
     "the route may now walk a page the level does not have",
     [("""    const unknownPage = level.route.find((page) => !level.archetypes.includes(page))""",
       """    const unknownPage = undefined""")]),

    ("M936", LEVEL, LEVEL_TEST,
     "the route may now skip the pages the scenario walks",
     [("""    const unwalked = variant.route.filter((page) => !level.route.includes(page))""",
       """    const unwalked = [] as typeof variant.route""")]),

    # --- the level descriptor: the products and the numbers --------------------
    ("M934", LEVEL_APP, LEVEL_TEST,
     "two items may now share an id",
     [("""  if (new Set(ids).size !== ids.length) {""",
       """  if (false) {""")]),

    ("M940", PUBLIC_LEVEL, LEVEL_TEST,
     "a seed may now be any string",
     [("""  .max(40)
  .regex(/^[a-z0-9-]+$/, 'a seed is lowercase letters, digits and dashes')""",
       """  .max(40)""")]),

    ("M941", SHOP_APP, LEVEL_TEST,
     "a price may now be a fraction of a baht",
     [("""    price: z.number().int().min(0).max(1_000_000),""",
       """    price: z.number().min(0).max(1_000_000),""")]),

    # --- the level descriptor: the boss is a boss ------------------------------
    ("M935", LEVEL, LEVEL_TEST,
     "the level no longer refuses a boss that is not a boss",
     [("""    const boss = parseFaultInstance(level.boss)
    if (!boss.ok) {""",
       """    const boss = parseFaultInstance(level.boss)
    if (false) {""")]),

    # --- the level descriptor: the objective is a guarantee ---------------------
    ("M937", WORDING, LEVEL_TEST,
     "the objective may now spend the symptom’s words",
     [("""  const words = [...latinTokens(symptom)].filter(
    (token) => !STOP_WORDS.has(token) && !allowed.has(token),
  )""",
       """  const words: string[] = []""")]),

    ("M938", WORDING, LEVEL_TEST,
     "a Thai objective may now contain the symptom",
     [("""  return normalise(text).includes(wanted)""",
       """  return false""")]),

    # --- the level descriptor: the two faces stay apart ------------------------
    ("M939", PUBLIC_LEVEL, LEVEL_TEST,
     "the public level no longer refuses a private field",
     [("""    /** The boss's public face. */
    brief: FaultBriefSchema,
  })
  .strict()""",
       """    /** The boss's public face. */
    brief: FaultBriefSchema,
  })""")]),

    ("M942", LEVEL, LEVEL_TEST,
     "the level no longer refuses a field it does not name",
     [("""  })
  .strict()
  .superRefine((level, ctx) => {""",
       """  })
  .superRefine((level, ctx) => {""")]),

    ("M943", LEVEL, LEVEL_TEST,
     "the public view now carries the family’s id",
     [("""    route: level.route,
    brief: publicBrief(family),
  }""",
       """    route: level.route,
    brief: publicBrief(family),
    familyId: family.id,
  }""")]),

    # --- the level descriptor stays server-side --------------------------------
    ("M944", ESLINT, LEVEL_TEST,
     "the lint rule no longer refuses the import of the level descriptor",
     [("""    '@/domain/rogue/fault-grammar/*',
    '@/domain/rogue/level',
    '@/domain/rogue/level/*',""",
       """    '@/domain/rogue/fault-grammar/*',""")]),

    ("M945", PRIVATE_FACE, LEVEL_TEST,
     "the scanner no longer finds the level descriptor’s vocabulary",
     [("""  'LevelSchema',
  'parseLevel',""",
       """  'LevelSchema',""")]),

    # --- the shop's active scenario: the arena's copy of the shape -------------
    ("M946", SHOP_APP, SCENARIO_TEST,
     "the scenario schema stops refusing a field it does not name",
     [("""      .refine((faults) => new Set(faults).size === faults.length, 'a fault is armed twice'),
  })
  .strict()""",
       """      .refine((faults) => new Set(faults).size === faults.length, 'a fault is armed twice'),
  })""")]),

    ("M947", SHOP_APP, SCENARIO_TEST,
     "a price may now be a fraction of a baht",
     [("""      .record(z.string().regex(/^\\d+$/, 'a weight is a number of grams'), z.number().int().min(0).max(SCENARIO_PRICE_MAX))""",
       """      .record(z.string().regex(/^\\d+$/, 'a weight is a number of grams'), z.number().min(0).max(SCENARIO_PRICE_MAX))""")]),

    ("M948", SHOP_APP, SCENARIO_TEST,
     "a product may now have no price at all",
     [("""      .refine((prices) => Object.keys(prices).length > 0, 'a product has at least one price'),""",
       """      .refine(() => true, 'a product has at least one price'),""")]),

    ("M949", SHOP_APP, SCENARIO_TEST,
     "the tax rate may now be one",
     [("""    vatRate: z.number().finite().min(0).lt(1, 'the tax rate is a rate'),""",
       """    vatRate: z.number().finite().min(0),""")]),

    ("M950", SHOP_APP, SCENARIO_TEST,
     "an armed fault may now be any string at all",
     [("""      .array(z.string().min(1).max(80).regex(/^[a-z0-9-]+$/, 'a fault name is lowercase and dashed'))""",
       """      .array(z.string().min(1).max(80))""")]),

    ("M951", SHOP_APP, SCENARIO_TEST,
     "the same fault may now be armed twice",
     [("""      .refine((faults) => new Set(faults).size === faults.length, 'a fault is armed twice'),""",
       """      .refine(() => true, 'a fault is armed twice'),""")]),

    # --- the shop's own copy of the shape --------------------------------------
    ("M952", DEMO_SCENARIO, SCENARIO_TEST,
     "the shop stops refusing a fault it has never heard of",
     [("""    if (typeof id !== 'string' || DEFECTS[id] === undefined) {
      return { ok: false, reason: `"${String(id)}" is not a fault this shop knows` }
    }""",
       """    if (typeof id !== 'string') {
      return { ok: false, reason: `"${String(id)}" is not a fault this shop knows` }
    }""")]),

    ("M953", DEMO_SCENARIO, SCENARIO_TEST,
     "the shop stops refusing a scenario that carries a field it does not name",
     [("""function hasExactKeys(value, keys) {
  const names = Object.keys(value)
  if (names.length !== keys.length) return false
  return keys.every((key) => names.includes(key))
}""",
       """function hasExactKeys(value, keys) {
  const names = Object.keys(value)
  return keys.every((key) => names.includes(key))
}""")]),

    ("M954", DEMO_SCENARIO, DEMO_SCENARIO_TEST,
     "the default scenario stops carrying the registry’s shipped faults",
     [("""    armedFaults: Object.keys(DEFECTS).filter((id) => DEFECTS[id]?.enabled === true),""",
       """    armedFaults: [],""")]),

    # --- the door --------------------------------------------------------------
    ("M955", DEMO_SERVER, DEMO_SCENARIO_TEST,
     "the arming door no longer asks for the arena’s header",
     [("""async function handleScenario(req, res) {
  if (req.headers['x-demo-reset'] !== '1') {""",
       """async function handleScenario(req, res) {
  if (false) {""")]),

    ("M956", DEMO_SERVER, DEMO_SCENARIO_TEST,
     "the arming door no longer refuses a body carrying a field it does not name",
     [("""  if (names.length === 0 || names.some((name) => !allowed.includes(name))) {""",
       """  if (names.length === 0) {""")]),

    ("M957", DEMO_SERVER, DEMO_SCENARIO_TEST,
     "the arming door no longer refuses a world it has never heard of",
     [("""    namedWorld = worlds.get(worldId)
    if (!namedWorld) {""",
       """    namedWorld = worlds.get(worldId)
    if (false) {""")]),

    # --- the shop really reads the scenario -------------------------------------
    ("M958", DEMO_SERVER, DEMO_SCENARIO_TEST,
     "a new world no longer inherits the scenario that was armed",
     [("""function freshWorld(id) {
  const scenario = pendingScenario""",
       """function freshWorld(id) {
  const scenario = defaultScenario()""")]),

    ("M959", DEMO_SERVER, DEMO_SCENARIO_TEST,
     "the shop quotes with the rules of today, not with the scenario’s rules",
     [("""  const base = quote(
    world.cart,
    (id) => productById(id, scenario.products),
    world.promoCode,
    scenario.rules,
  )""",
       """  const base = quote(
    world.cart,
    (id) => productById(id, scenario.products),
    world.promoCode,
  )""")]),

    ("M960", DEMO_SERVER, DEMO_SCENARIO_TEST,
     "the shop no longer reads the scenario’s armed faults",
     [("""  return applyDefects(base, { page: 'cart' }, scenario.rules, scenario.armedFaults)""",
       """  return applyDefects(base, { page: 'cart' }, scenario.rules, [])""")]),

    # --- the door is out of a run's reach ---------------------------------------
    ("M961", ALLOWLIST, DEMO_SCENARIO_TEST,
     "the arming door is put back into the runner’s allowlist",
     [("""export const DEMO_ALLOWED_PATHS = [
  '/',
  '/cart',""",
       """export const DEMO_ALLOWED_PATHS = [
  '/',
  '/__test__/scenario',
  '/cart',""")]),

    # --- the probe has to be able to fail ----------------------------------------
    ("M962", PROBES, DEMO_SCENARIO_TEST,
     "the probe can no longer fail — it always says the fault is there",
     [("""      const q = cartTotals(html)
      return q.total !== roundMoney(q.subtotal - q.discount + q.shipping + q.vat)""",
       """      const q = cartTotals(html)
      return q.total === q.total""")]),

    # --- the arena's way through the door ----------------------------------------
    ("M963", ARM_SCENARIO, ARM_SCENARIO_TEST,
     "the adapter stops sending the header the door asks for",
     [("""      headers: {
        'content-type': 'application/json; charset=utf-8',
        'X-Demo-Reset': '1',
      },""",
       """      headers: {
        'content-type': 'application/json; charset=utf-8',
      },""")]),

    ("M964", ARM_SCENARIO, ARM_SCENARIO_TEST,
     "the adapter no longer checks the scenario before it reaches the socket",
     [("""  const parsed = parseScenario(scenario)
  if (!parsed.ok) {
    return { ok: false, reason: parsed.reason }
  }""",
       """  const parsed = parseScenario(scenario)
  if (false) {
    return { ok: false, reason: parsed.reason }
  }""")]),

    ("M965", ARM_SCENARIO, ARM_SCENARIO_TEST,
     "the adapter carries the world’s name in a reason",
     [("""      if (options.worldId !== undefined && reason.includes(options.worldId)) {
        reason = `the demo store answered ${response.status}`
      }""",
       """      if (false) {
        reason = `the demo store answered ${response.status}`
      }""")]),

    ("M966", ARM_SCENARIO, ARM_SCENARIO_TEST,
     "the adapter throws instead of answering with a reason",
     [("""  } catch {
    return { ok: false, reason: 'the demo store did not answer' }
  }""",
       """  } catch (error) {
    throw error
  }""")]),

    # --- the shop's page catalogue (M9-T4) -------------------------------------
    # **These two were re-aimed on 2026-11-12** (D-104 §4). They used to break
    # the refusal by letting the shop walk into a `TypeError` — and the shop
    # then **never answered**, so the guarding test timed out and the file's
    # `afterAll` hook timed out with it. The guard was broken and the test did
    # fail, but the red came from a hang rather than from the guard's own
    # assertion, and the hang left a *failed suite* beside it that had to be
    # told apart from a file that never ran.
    #
    # The re-aim breaks **the same refusal** — the shop now *accepts* what it
    # must refuse — so the guard's own assertion fails, at once, with nothing
    # else broken. Not weakened: the guard still goes red, and it goes red for
    # the reason it exists.
    ("M967", DEMO_PAGES, PAGES_TEST,
     "the shop stops refusing a page it has never heard of",
     [("""    const groupCatalogue = catalogue[group]
    if (groupCatalogue === undefined) {
      return { ok: false, reason: `the ${owner} has no part called "${group}"` }
    }""",
       """    const groupCatalogue = catalogue[group]
    if (groupCatalogue === undefined) {
      return { ok: true, content: {} }
    }""")]),

    ("M968", DEMO_PAGES, PAGES_TEST,
     "the shop stops refusing a word it has no slot for",
     [("""      const word = groupCatalogue[slot]
      if (word === undefined) {
        return { ok: false, reason: `the "${group}" part has no word called "${slot}"` }
      }""",
       """      const word = groupCatalogue[slot] ?? { value: '', max: Number.MAX_SAFE_INTEGER }
      if (word === undefined) {
        return { ok: false, reason: `the "${group}" part has no word called "${slot}"` }
      }""")]),

    ("M969", DEMO_PAGES, PAGES_TEST,
     "the shop stops refusing a word that is not text",
     [("""      if (typeof value !== 'string' || value.length === 0) {
        return { ok: false, reason: `the word "${slot}" of "${group}" is not text` }
      }""",
       """      if (false) {
        return { ok: false, reason: `the word "${slot}" of "${group}" is not text` }
      }""")]),

    ("M970", DEMO_PAGES, PAGES_TEST,
     "the shop stops refusing a word that is longer than its slot allows",
     [("""      if (value.length > word.max) {""",
       """      if (false) {""")]),

    ("M971", DEMO_PAGES, PAGES_TEST,
     "the shop stops falling back to its own words",
     [("""    copy[slot] = written[slot] ?? word.value""",
       """    copy[slot] = written[slot] ?? ''""")]),

    # --- the shop really reads the words ---------------------------------------
    ("M972", DEMO_SERVER, PAGES_TEST,
     "the shop stops reading the world’s words",
     [("""function copy(world, group) {
  return copyFor(world.content, group)
}""",
       """function copy(world, group) {
  return copyFor({}, group)
}""")]),

    ("M973", DEMO_SERVER, PAGES_TEST,
     "the shop stops escaping a word it prints",
     [("""<h1>${esc(w(home, 'heading'))}</h1>""",
       """<h1>${w(home, 'heading')}</h1>""")]),

    ("M982", DEMO_SERVER, PAGES_TEST,
     "the shop prints its own heading instead of the catalogue’s word",
     [("""<h1>${esc(w(basket, 'heading'))}</h1>""",
       """<h1>${esc('Cart')}</h1>""")]),

    # --- the door applies the words ---------------------------------------------
    ("M974", DEMO_SERVER, PAGES_TEST,
     "the door no longer applies the words to the world it is armed on",
     [("""    if (content !== undefined) namedWorld.content = content""",
       """    if (false) namedWorld.content = content""")]),

    ("M975", DEMO_SERVER, PAGES_TEST,
     "the door no longer refuses words that do not check out",
     [("""    if (!validated.ok) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, reason: validated.reason }))
      return
    }
    content = validated.content""",
       """    if (!validated.ok) {
      content = {}
    } else {
      content = validated.content
    }""")]),

    ("M976", DEMO_SERVER, PAGES_TEST,
     "the door does not stop at the first refusal — it arms the words anyway",
     [("""    if (!validated.ok) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, reason: validated.reason }))
      return
    }
    scenario = validated.scenario""",
       """    if (!validated.ok) {
      scenario = undefined
    } else {
      scenario = validated.scenario
    }""")]),

    ("M983", DEMO_SERVER, PAGES_TEST,
     "the door no longer arms the words for the world the next visitor walks into",
     [("""  if (content !== undefined) pendingContent = content""",
       """  if (false) pendingContent = content""")]),

    # --- the arena's own copy of the shape --------------------------------------
    ("M977", PAGE_CONTENT, PAGE_CONTENT_TEST,
     "the arena stops refusing a page it has never heard of",
     [("""  return z.object(shape).strict() as unknown as z.ZodType<Record<string, unknown>>""",
       """  return z.object(shape) as unknown as z.ZodType<Record<string, unknown>>""")]),

    ("M978", PAGE_CONTENT, PAGE_CONTENT_TEST,
     "the arena stops refusing a word it has no slot for",
     [("""  )
  return z.object(shape).strict()""",
       """  )
  return z.object(shape)""")]),

    ("M979", PAGE_CONTENT, PAGE_CONTENT_TEST,
     "the arena’s bound is not a bound any more",
     [("""    Object.entries(bounds).map(([slot, max]) => [slot, z.string().min(1).max(max).optional()]),""",
       """    Object.entries(bounds).map(([slot, max]) => [slot, z.string().min(1).optional()]),""")]),

    ("M980", PAGE_CONTENT, PAGE_CONTENT_TEST,
     "the arena accepts a word that is not text",
     [("""    Object.entries(bounds).map(([slot, max]) => [slot, z.string().min(1).max(max).optional()]),""",
       """    Object.entries(bounds).map(([slot, max]) => [slot, z.unknown()]),""")]),

    # --- the shop of today is the shop of today ----------------------------------
    ("M981", DEMO_PAGES, PAGES_TEST,
     "the catalogue’s own default word changes",
     [("""    name: { value: SHOP.name, max: 60 },""",
       """    name: { value: 'R Grounds', max: 60 },""")]),

    # --- the level's own allowlist (M9-T5) ---------------------------------------
    ("M984", LEVEL_ALLOWLIST, LEVEL_ALLOWLIST_TEST,
     "the builder no longer refuses a table that names the back door",
     [("""    for (const path of page.paths) {
      if (isBackDoorPath(path)) {""",
       """    for (const path of page.paths) {
      if (false) {""")]),

    ("M985", LEVEL_ALLOWLIST, LEVEL_ALLOWLIST_TEST,
     "the back door is not recognised as one",
     [("""  return (
    pathname === SHOP_PRIVATE_NAMESPACE || pathname.startsWith(`${SHOP_PRIVATE_NAMESPACE}/`)
  )""",
       """  return false""")]),

    ("M986", LEVEL_ALLOWLIST, LEVEL_ALLOWLIST_TEST,
     "the level’s own product ids are not in the policy",
     [("""    collections.push({ prefix, ids })""",
       """    collections.push({ prefix, ids: [] })""")]),

    ("M987", LEVEL_ALLOWLIST, LEVEL_ALLOWLIST_TEST,
     "the product collection is there whether or not the level walks a product page",
     [("""  const allowed = new Set<string>()
  const collections: { prefix: string; ids: readonly string[] }[] = []""",
       """  const allowed = new Set<string>()
  const collections: { prefix: string; ids: readonly string[] }[] = [
    { prefix: '/product/', ids: level.items.map((item) => item.id) },
  ]""")]),

    ("M988", LEVEL_ALLOWLIST, LEVEL_ALLOWLIST_TEST,
     "the level’s own paths are replaced by the whole shop’s",
     [("""    for (const path of page.paths) {
      if (isBackDoorPath(path)) {""",
       """    for (const path of [...page.paths, '/checkout', '/orders', '/login']) {
      if (isBackDoorPath(path)) {""")]),

    ("M989", LEVEL_ALLOWLIST, LEVEL_ALLOWLIST_TEST,
     "a kind of page the app does not know is accepted",
     [("""    if (page === undefined) {
      return { ok: false, reason: `"${archetype}" is not a kind of page the app knows` }
    }""",
       """    if (page === undefined) continue""")]),

    ("M990", LEVEL_ALLOWLIST, LEVEL_ALLOWLIST_TEST,
     "the run’s target keeps the shop’s own paths",
     [("""  return { ok: true, target: { ...base, paths: policy.policy } }""",
       """  return { ok: true, target: { ...base } }""")]),

    ("M991", LEVEL_ALLOWLIST, LEVEL_ALLOWLIST_TEST,
     "the back door is asked about with the query string still on it",
     [("""  const pathname = path.split('?')[0] ?? '/'""",
       """  const pathname = path""")]),

    ("M992", SHOP_APP, LEVEL_ALLOWLIST_TEST,
     "the table names a path the demo does not allow",
     [("""  home: { paths: ['/'] },""",
       """  home: { paths: ['/', '/admin'] },""")]),

    ("M993", SHOP_APP, LEVEL_ALLOWLIST_TEST,
     "the table names the shop’s back door",
     [("""  home: { paths: ['/'] },""",
       """  home: { paths: ['/', '/__test__/scenario'] },""")]),

    ("M994", LEVEL_ALLOWLIST, LEVEL_ALLOWLIST_TEST,
     "the run’s target is built even when the policy cannot be",
     [("""  const policy = buildLevelPolicy(level)
  if (!policy.ok) return { ok: false, reason: policy.reason }""",
       """  const policy = buildLevelPolicy(level)
  if (!policy.ok) return { ok: true, target: { ...base } }""")]),

    ("M995", SHOP_APP, LEVEL_ALLOWLIST_TEST,
     "the basket’s operations belong to the page the click came from",
     [("""  home: { paths: ['/'] },""",
       """  home: { paths: ['/', '/cart/add', '/cart/update', '/cart/remove'] },"""),
      ("""  basket: { paths: ['/cart', '/cart/add', '/cart/update', '/cart/remove'] },""",
       """  basket: { paths: ['/cart'] },""")]),

    # --- the app catalogue (M9-T17, D-085) --------------------------------------
    # **M1201–M1211, and not M1007–M1017.** M8 owns M1000–M1006 and M1101–M1162
    # in its own script, but its **written** range reaches M1016 — so an id that
    # two tasks' documents both name is an id that says nothing about which
    # proof it came from. These ids therefore sit above every id any other
    # proof has taken, and M9's own next task continues from here.
    ("M1201", APP_KINDS, APP_KINDS_TEST,
     "the catalogue accepts an app nobody knows",
     [("""  const app = APP_KINDS[id as AppKindId]""",
       """  const app = APP_KINDS[id as AppKindId] ?? APP_KINDS.shop""")]),

    ("M1202", PUBLIC_LEVEL, APP_KINDS_TEST,
     "the brief’s area is not the app’s area",
     [("""  if (!app.areas.includes(level.brief.area)) {""",
       """  if (false) {""")]),

    ("M1203", LEVEL_APP, APP_KINDS_TEST,
     "the level’s content is not checked against the app’s",
     [("""  const parsed = app.contentSchema.safeParse(content)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    problems.push(`the content is not the ${app.id}'s: ${issues}`)
    return problems
  }""",
       """  const parsed = app.contentSchema.safeParse(content)
  if (!parsed.success) {
    return problems
  }""")]),

    ("M1204", LEVEL_APP, APP_KINDS_TEST,
     "the route may walk a page the app does not have",
     [("""  for (const page of route) {
    if (!hasSurface(app, page)) {""",
       """  for (const page of route) {
    if (false) {""")]),

    ("M1205", LEVEL_APP, APP_KINDS_TEST,
     "the level may have a page the app does not have",
     [("""  for (const page of archetypes) {
    if (!hasSurface(app, page)) {""",
       """  for (const page of archetypes) {
    if (false) {""")]),

    ("M1206", LEVEL_ALLOWLIST, APP_KINDS_TEST,
     "the policy falls back to the shop for an app nobody knows",
     [("""  const app = APP_KINDS[level.app]
  if (app === undefined) {""",
       """  const app = APP_KINDS[level.app] ?? APP_KINDS.shop
  if (app === undefined) {""")]),

    ("M1207", GRAMMAR, GRAMMAR_TEST,
     "a family is filed under an area the app does not have",
     [("""    if (!kind.areas.includes(family.area)) {""",
       """    if (false) {""")]),

    ("M1208", GRAMMAR, GRAMMAR_TEST,
     "a family may need a page the app does not have",
     [("""    for (const page of family.needs) {
      if (!hasSurface(kind, page)) {""",
       """    for (const page of family.needs) {
      if (false) {""")]),

    ("M1209", GRAMMAR, GRAMMAR_TEST,
     "a variant may walk a page the app does not have",
     [("""      for (const page of variant.route) {
        if (!hasSurface(kind, page)) {""",
       """      for (const page of variant.route) {
        if (false) {""")]),

    ("M1210", DEMO_SCENARIO, BOARD_TEST,
     "a scenario naming an app the store does not host is not refused",
     [("""  if (app !== SHOP_APP_ID) {
    return { ok: false, reason: `"${String(app)}" is not an app this store hosts` }
  }""",
       """  if (false) {
    return { ok: false, reason: `"${String(app)}" is not an app this store hosts` }
  }""")]),

    ("M1211", SHOP_APP, APP_KINDS_TEST,
     "the app’s own module holds the private face",
     [("""export const SHOP_ID = 'shop' as const""",
       """export const SHOP_ID = 'shop' as const

export const FAULT_FAMILIES = ['cart-total-omits-shipping']""")]),

    # --- the second app: the task board (M9-T18, D-094) ------------------------
    # **M1212–M1224.** The board is the proof that the app catalogue is a
    # catalogue and not a name: a level of a task board is a level of a
    # **different project**, and every guard below is a guard about **that**
    # difference.
    #
    # The four seams (M1218–M1221) are the rule-9 cases of the board: each one
    # breaks the board's own injection, so the check that sees the fault stops
    # seeing it — and a rule-9 test that cannot go red is a test that proves
    # nothing.
    ("M1212", DEMO_APPS, BOARD_TEST,
     "the app a scenario names is always the shop",
     [("""  const named = scenario.app
  if (typeof named !== 'string') return SHOP_APP
  return demoAppOf(named) ?? SHOP_APP""",
       """  const named = scenario.app
  if (typeof named !== 'string') return SHOP_APP
  return SHOP_APP""")]),

    ("M1213", DEMO_SERVER, BOARD_TEST,
     "a fresh world is the shop whatever the scenario says",
     [("""  const app = appOfScenario(scenario)""",
       """  const app = 'shop'""")]),

    ("M1214", DEMO_SERVER, BOARD_TEST,
     "the store’s dispatch sends a board world to the shop",
     [("""const APP_HANDLERS = {
  [BOARD_APP]: handleBoard,""",
       """const APP_HANDLERS = {""")]),

    ("M1215", DEMO_SCENARIO, BOARD_TEST,
     "the board’s scenario is checked as the shop’s",
     [("""  if (app === BOARD_APP) return validateBoardScenario(input)""",
       """  if (false) return validateBoardScenario(input)""")]),

    ("M1216", DEMO_APPS, BOARD_TEST,
     "the words are checked against the shop’s catalogue",
     [("""  return pages.validate(input)""",
       """  return validatePageContent(input)""")]),

    ("M1217", DEMO_SERVER, BOARD_TEST,
     "the board’s scenario brings no tasks",
     [("""    tasks:
      'app' in scenario && scenario.app === BOARD_APP
        ? scenario.tasks.map((task) => ({ ...task }))
        : [],""",
       """    tasks: [],""")]),

    ("M1218", DEMO_BOARD, BOARD_TEST,
     "the sprint total counts the finished work even with the fault off",
     [("""  if (isBoardDefectEnabled('sprint-total-counts-finished-work', armed)) {""",
       """  if (false) {""")]),

    ("M1219", DEMO_BOARD, BOARD_TEST,
     "the Done filter keeps the open tasks even with the fault off",
     [("""  if (status === 'done' && isBoardDefectEnabled('done-filter-shows-open-tasks', armed)) {""",
       """  if (false) {""")]),

    ("M1220", DEMO_BOARD, BOARD_TEST,
     "every move control announces the same name even with the fault off",
     [("""  if (isBoardDefectEnabled('move-controls-share-accessible-name', world.scenario.armedFaults)) {""",
       """  if (false) {""")]),

    ("M1221", DEMO_BOARD, BOARD_TEST,
     "the over-capacity notice is printed even with the fault on",
     [("""  return !isBoardDefectEnabled('sprint-over-capacity-is-not-reported', world.scenario.armedFaults)""",
       """  return true""")]),

    ("M1222", DEMO_BOARD_PAGES, BOARD_TEST,
     "the board’s default words are not the words it first shipped",
     [("""    heading: { value: 'Board', max: 60 },""",
       """    heading: { value: 'Boards', max: 60 },""")]),

    ("M1223", APP_KINDS, APP_KINDS_TEST,
     "the catalogue does not hold the board",
     [("""export const APP_KIND_IDS = [SHOP_ID, BOARD_ID, BOOKING_ID, HELPDESK_ID, LEDGER_ID] as const""",
       """export const APP_KIND_IDS = [SHOP_ID, BOOKING_ID, HELPDESK_ID, LEDGER_ID] as const""")]),

    ("M1224", BOARD_APP_KIND, BOARD_TEST,
     "the board’s own reach table loses the sprint",
     [("""  sprint: { paths: ['/sprint'] },""",
       """  sprint: { paths: [] },""")]),

    # --- the third and fourth apps: the booking desk and the helpdesk (M9-T19) --
    # **M1225–M1247.** The desk and the helpdesk are the proof that the
    # catalogue is a catalogue and not a name: a level of a booking desk is a
    # level of a **different project**, and so is a level of a helpdesk.
    #
    # The nine seams (M1225–M1228, M1235–M1239) are the rule-9 cases of the
    # two desks: each one breaks the desk's own injection, so the check that
    # sees the fault stops seeing it — and a rule-9 test that cannot go red is
    # a test that proves nothing.
    ("M1225", DEMO_BOOKING, BOOKING_TEST,
     "the day's total counts every booking even with the fault off",
     [("""  if (isBookingDefectEnabled('schedule-total-skips-the-last-booking', armed)) {""",
       """  if (false) {""")]),

    ("M1226", DEMO_BOOKING, BOOKING_TEST,
     "a taken slot is still offered even with the fault off",
     [("""  if (isBookingDefectEnabled('taken-slot-is-still-offered', armed)) {""",
       """  if (false) {""")]),

    ("M1227", DEMO_BOOKING, BOOKING_TEST,
     "every book control announces the same name even with the fault off",
     [("""  if (isBookingDefectEnabled('book-controls-share-accessible-name', world.scenario.armedFaults)) {""",
       """  if (false) {""")]),

    ("M1228", DEMO_BOOKING, BOOKING_TEST,
     "the over-limit notice is printed even with the fault on",
     [("""  return !isBookingDefectEnabled('over-the-limit-day-is-not-reported', world.scenario.armedFaults)""",
       """  return true""")]),

    ("M1229", DEMO_SCENARIO, BOOKING_TEST,
     "the desk’s scenario is checked as the shop’s",
     [("""  if (app === BOOKING_APP) return validateBookingScenario(input)""",
       """  if (false) return validateBookingScenario(input)""")]),

    ("M1230", DEMO_APPS, BOOKING_TEST,
     "the desk’s words are checked against the shop’s catalogue",
     [("""    validate: validateBookingPageContent,""",
       """    validate: validatePageContent,""")]),

    ("M1231", DEMO_SERVER, BOOKING_TEST,
     "the desk’s world brings no services",
     [("""    services:
      'app' in scenario && scenario.app === BOOKING_APP
        ? scenario.services.map((service) => ({
            ...service,
            slots: service.slots.map((slot) => ({ ...slot })),
          }))
        : [],""",
       """    services: [],""")]),

    ("M1232", DEMO_BOOKING_PAGES, BOOKING_TEST,
     "the desk’s default words are not the words it first shipped",
     [("""    name: { value: 'Booking Desk', max: 60 },""",
       """    name: { value: 'Booking Counter', max: 60 },""")]),

    ("M1233", DEMO_BOOKING, BOOKING_TEST,
     "the desk’s numbers are not the numbers it first shipped",
     [("""    price: 900,""",
       """    price: 950,""")]),

    ("M1234", BOOKING_APP_KIND, BOOKING_TEST,
     "the desk’s own reach table loses the schedule",
     [("""  schedule: { paths: ['/schedule'] },""",
       """  schedule: { paths: [] },""")]),

    ("M1235", DEMO_HELPDESK, HELPDESK_TEST,
     "the queue’s total counts every group even with the fault off",
     [("""  if (isHelpdeskDefectEnabled('queue-count-misses-the-last-group', world.scenario.armedFaults)) {""",
       """  if (false) {""")]),

    ("M1236", DEMO_HELPDESK, HELPDESK_TEST,
     "a closed ticket is shown as closed even with the fault on",
     [("""  if (isHelpdeskDefectEnabled('a-closed-ticket-is-still-open', world.scenario.armedFaults)) {""",
       """  if (false) {""")]),

    ("M1237", DEMO_HELPDESK, HELPDESK_TEST,
     "the ticket page names its handler even with the fault on",
     [("""    'the-ticket-page-does-not-say-who-handles-it',""",
       """    'the-ticket-page-does-not-say-who-handles-it-never',""")]),

    ("M1238", DEMO_HELPDESK, HELPDESK_TEST,
     "the report’s waiting line is printed even with the fault on",
     [("""    'the-report-does-not-say-what-is-waiting',""",
       """    'the-report-does-not-say-what-is-waiting-never',""")]),

    ("M1239", DEMO_HELPDESK, HELPDESK_TEST,
     "the queue’s over-limit notice is printed even with the fault on",
     [("""    'the-queue-does-not-say-when-an-agent-is-over-the-limit',""",
       """    'the-queue-does-not-say-when-an-agent-is-over-the-limit-never',""")]),

    ("M1240", DEMO_SCENARIO, HELPDESK_TEST,
     "the helpdesk’s scenario is checked as the shop’s",
     [("""  if (app === HELPDESK_APP) return validateHelpdeskScenario(input)""",
       """  if (false) return validateHelpdeskScenario(input)""")]),

    ("M1241", DEMO_APPS, HELPDESK_TEST,
     "the helpdesk’s words are checked against the shop’s catalogue",
     [("""    validate: validateHelpdeskPageContent,""",
       """    validate: validatePageContent,""")]),

    ("M1242", DEMO_SERVER, HELPDESK_TEST,
     "the helpdesk’s world brings no tickets",
     [("""    tickets:
      'app' in scenario && scenario.app === HELPDESK_APP
        ? scenario.tickets.map((ticket) => ({ ...ticket }))
        : [],""",
       """    tickets: [],""")]),

    ("M1243", DEMO_HELPDESK_PAGES, HELPDESK_TEST,
     "the helpdesk’s default words are not the words it first shipped",
     [("""    name: { value: 'Support Desk', max: 60 },""",
       """    name: { value: 'Help Desk', max: 60 },""")]),

    ("M1244", DEMO_HELPDESK, HELPDESK_TEST,
     "the helpdesk’s numbers are not the numbers it first shipped",
     [("""    title: 'Where is my parcel',""",
       """    title: 'Where is my order',""")]),

    ("M1245", HELPDESK_APP_KIND, HELPDESK_TEST,
     "the helpdesk’s own reach table loses the queue",
     [("""  queue: { paths: ['/queue'] },""",
       """  queue: { paths: [] },""")]),

    ("M1246", APP_KINDS, APP_KINDS_TEST,
     "the catalogue does not hold the booking desk",
     [("""export const APP_KIND_IDS = [SHOP_ID, BOARD_ID, BOOKING_ID, HELPDESK_ID, LEDGER_ID] as const""",
       """export const APP_KIND_IDS = [SHOP_ID, BOARD_ID, HELPDESK_ID, LEDGER_ID] as const""")]),

    ("M1247", APP_KINDS, APP_KINDS_TEST,
     "the catalogue does not hold the helpdesk",
     [("""export const APP_KIND_IDS = [SHOP_ID, BOARD_ID, BOOKING_ID, HELPDESK_ID, LEDGER_ID] as const""",
       """export const APP_KIND_IDS = [SHOP_ID, BOARD_ID, BOOKING_ID, LEDGER_ID] as const""")]),

    # **M1248–M1257.** The **records** (M9-T6): migration v6, the levels, the
    # runs that play them, and the inventory.
    #
    # The migration is **pure data** — a list of SQL statements — so every one
    # of these mutations is a change to a statement, and the guard is the
    # migration's own test. A schema that can be quietly loosened — an owner
    # that stops being checked, a key that stops being a key, a column that
    # stops being there — is a schema that says something it does not mean.
    ("M1248", MIGRATIONS_FILE, DB_MIGRATIONS_TEST,
     "a level must have an owner, so a level that belongs to nobody cannot be written",
     [("""         person_id   TEXT REFERENCES people(id),""",
       """         person_id   TEXT NOT NULL REFERENCES people(id),""")]),

    ("M1249", MIGRATIONS_FILE, DB_MIGRATIONS_TEST,
     "a level may point at a person who was never stored",
     [("""         person_id   TEXT REFERENCES people(id),""",
       """         person_id   TEXT,""")]),

    ("M1250", MIGRATIONS_FILE, DB_MIGRATIONS_TEST,
     "the boss's family id is in the public table, so a read of the public level can take the answer with it",
     [("""         id          TEXT PRIMARY KEY,
         person_id   TEXT REFERENCES people(id),""",
       """         id          TEXT PRIMARY KEY,
         person_id   TEXT REFERENCES people(id),
         family_id   TEXT NOT NULL,""")]),

    ("M1251", MIGRATIONS_FILE, DB_MIGRATIONS_TEST,
     "a level may have two bosses",
     [("""         level_id   TEXT PRIMARY KEY REFERENCES levels(id),""",
       """         level_id   TEXT REFERENCES levels(id),""")]),

    ("M1252", MIGRATIONS_FILE, DB_MIGRATIONS_TEST,
     "a person may hold the same item twice",
     [("""         unlocked_at        INTEGER NOT NULL,
         PRIMARY KEY (person_id, item_id)""",
       """         unlocked_at        INTEGER NOT NULL""")]),

    ("M1253", MIGRATIONS_FILE, DB_MIGRATIONS_TEST,
     "an item may say it was unlocked by a run that never existed",
     [("""         unlocked_by_run_id TEXT REFERENCES test_runs(id),""",
       """         unlocked_by_run_id TEXT,""")]),

    ("M1254", MIGRATIONS_FILE, DB_MIGRATIONS_TEST,
     "an inventory row may name no item at all",
     [("""         item_id            TEXT NOT NULL,""",
       """         item_id            TEXT,""")]),

    ("M1255", MIGRATIONS_FILE, DB_MIGRATIONS_TEST,
     "a level may have no seed, so the same seed cannot draw the same level",
     [("""         seed        TEXT NOT NULL,""",
       """         seed        TEXT,""")]),

    ("M1256", MIGRATIONS_FILE, DB_MIGRATIONS_TEST,
     "a run says nothing about the level it played",
     [("""      `ALTER TABLE test_runs ADD COLUMN level_id TEXT REFERENCES levels(id)`,\n""",
       "")]),

    ("M1257", MIGRATIONS_FILE, DB_MIGRATIONS_TEST,
     "the item's effect is not recorded, so the report would have to infer it",
     [("""      `ALTER TABLE test_runs ADD COLUMN item_effect TEXT`,\n""",
       "")]),

    # **M1258.** The **world the arena names** (D-079). This one is here
    # because of a finding: **M1217, M1231 and M1242 stayed GREEN** when this
    # file was run over the whole tree, and the reason was that they were
    # aimed at `applyScenario` — the path a **named** world takes — and **no
    # test walked that path**. They have been re-aimed at the code that
    # decides what a world holds when a visitor arrives (`freshWorld`), and
    # the path they used to name now has a test of its own and a mutation of
    # its own.
    ("M1258", DEMO_SCENARIO, DEMO_SCENARIO_TEST,
     "a world the arena names keeps the catalogue it had",
     [("""  world.stock = Object.fromEntries(scenario.products.map((product) => [product.id, product.stock]))""",
       """  world.stock = {}""")]),

    # **M1259–M1281.** The **level's authors** (M9-T8, M9-T9): the model that
    # writes the level, the grammar's own draw that writes it without one, and
    # the prompt that carries the model's answer.
    #
    # Three properties are held here, and each has a mutation of its own:
    #
    # 1. **An answer is judged before it is used.** The draft is strict, and the
    #    mapping refuses an answer that names a boss nobody knows, a family the
    #    catalogue does not offer, a boss of another app, a scenario that does
    #    not exist, a boss the route cannot judge, and content the app cannot
    #    draw. Each refusal is a branch a test walks, and two of them — the
    #    judge and the drawer — are reached by **handing in** a doctored
    #    catalogue or app, because the real ones make them unreachable.
    # 2. **The prompt carries no answer.** No family id, no symptom, no
    #    scenario's note, and no block may use its own family's diagnostic
    #    words. The guard lives in the **source**, so it can be broken on
    #    purpose — a rule written inside a test could not.
    # 3. **There is no fallback** (rule 8). The model path **refuses** rather
    #    than drawing a level and calling it `llm`; a level the model wrote
    #    says so; and the arena picks its author **once**, from the
    #    environment.
    ("M1259", LEVEL_DRAFT, LEVEL_AUTHOR_TEST,
     "the draft no longer refuses a field the level does not have",
     [("""    objectiveTh: z.string().min(10).max(400),
  })
  .strict()""",
       """    objectiveTh: z.string().min(10).max(400),
  })""")]),

    ("M1260", LEVEL_DRAFT, LEVEL_AUTHOR_TEST,
     "the boss no longer refuses a third thing beside the code and the scenario",
     [("""        scenario: z.string().min(1).max(60),
      })
      .strict(),""",
       """        scenario: z.string().min(1).max(60),
      }),""")]),

    ("M1261", LEVEL_AUTHOR, LEVEL_AUTHOR_TEST,
     "a boss code nobody knows is no longer refused",
     [("""  const family = familyByCode(answer.boss.code, families)""",
       """  const family = familyByCode(answer.boss.code, families) ?? families[0]""")]),

    ("M1262", LEVEL_AUTHOR, LEVEL_AUTHOR_TEST,
     "a family the catalogue does not offer is no longer refused",
     [("""  if (!family.offered) {""",
       """  if (false) {""")]),

    ("M1263", LEVEL_AUTHOR, LEVEL_AUTHOR_TEST,
     "a boss of another app is no longer refused",
     [("""  if (family.app !== context.app.id) {""",
       """  if (false) {""")]),

    ("M1264", LEVEL_AUTHOR, LEVEL_AUTHOR_TEST,
     "a scenario the family does not have is no longer refused",
     [("""  const variant = family.variants.find((candidate) => candidate.id === answer.boss.scenario)""",
       """  const variant =
    family.variants.find((candidate) => candidate.id === answer.boss.scenario) ?? family.variants[0]""")]),

    ("M1265", LEVEL_AUTHOR, LEVEL_AUTHOR_TEST,
     "a boss the route cannot judge is no longer refused",
     [("""  if (!judgeable.ok) {""",
       """  if (false) {""")]),

    ("M1266", LEVEL_AUTHOR, LEVEL_AUTHOR_TEST,
     "content the app cannot draw is no longer refused",
     [("""  if (!drawn.ok) {""",
       """  if (false) {""")]),

    ("M1267", PROMPT_GUARD, LEVEL_PROMPT_TEST,
     "a family id in the prompt is no longer refused",
     [("""    if (text.includes(id) || text.includes(id.replace(/-/g, ' '))) {""",
       """    if (false) {""")]),

    ("M1268", PROMPT_GUARD, LEVEL_PROMPT_TEST,
     "a symptom in the prompt is no longer refused",
     [("""    if (containsSentence(prompt, family.symptomEn)) {""",
       """    if (false) {""")]),

    ("M1269", PROMPT_GUARD, LEVEL_PROMPT_TEST,
     "a symptom in Thai in the prompt is no longer refused",
     [("""    if (containsSentence(prompt, family.symptomTh)) {""",
       """    if (false) {""")]),

    ("M1270", PROMPT_GUARD, LEVEL_PROMPT_TEST,
     "a scenario's note in the prompt is no longer refused",
     [("""      if (containsSentence(prompt, variant.note)) {""",
       """      if (false) {""")]),

    ("M1271", PROMPT_GUARD, LEVEL_PROMPT_TEST,
     "a diagnostic word in a block is no longer refused",
     [("""    for (const word of diagnosticWordsIn(block.own, block.family)) {""",
       """    for (const word of [] as string[]) {""")]),
    ("M1272", LEVEL_PROMPT, LEVEL_PROMPT_TEST,
     "a prompt that would carry the answer is sent anyway",
     [("""  if (leaks.length > 0) {""",
       """  if (false) {""")]),

    ("M1273", MODEL_LEVEL, MODEL_LEVEL_TEST,
     "a level the model wrote says it was drawn",
     [("""    mode: 'llm',""",
       """    mode: 'procedural',""")]),

    ("M1274", MODEL_LEVEL, MODEL_LEVEL_TEST,
     "an answer that could not be read is not asked for again",
     [("""          if (answer.code === 'MALFORMED' && attempt < retries) {""",
       """          if (false) {""")]),

    ("M1275", MODEL_LEVEL, MODEL_LEVEL_TEST,
     "an answer that is not a level is not asked for again",
     [("""        if (attempt < retries) {""",
       """        if (false) {""")]),

    ("M1276", MODEL_LEVEL, MODEL_LEVEL_TEST,
     "a timeout is asked for again",
     [("""          if (answer.code === 'MALFORMED' && attempt < retries) {""",
       """          if (attempt < retries) {""")]),

    ("M1277", LEVEL_AUTHOR_FACTORY, MODEL_LEVEL_TEST,
     "with no provider the arena no longer plays the drawn game",
     [("""  if (!config.ok) {
    return proceduralLevelAuthor()
  }""",
       """  if (!config.ok) {
    return modelLevelAuthor({
      provider: anthropicProvider({
        apiKey: 'sk-not-a-real-key',
        model: config.model,
        baseUrl: config.baseUrl,
      }),
    })
  }""")]),

    ("M1278", LEVEL_PROCEDURAL, LEVEL_PROCEDURAL_TEST,
     "the seed no longer decides the boss",
     [("""  const family = seedPick(context.seed, FAMILY_SALT, families)
  const variant = seedPick(context.seed, VARIANT_SALT, family.variants)""",
       """  const family = seedPick('a-fixed-seed', FAMILY_SALT, families)
  const variant = seedPick('a-fixed-seed', VARIANT_SALT, family.variants)""")]),

    ("M1279", LEVEL_PROCEDURAL, LEVEL_PROCEDURAL_TEST,
     "an app with no boss to play is no longer refused",
     [("""  if (families.length === 0) {""",
       """  if (false) {""")]),

    ("M1280", LEVEL_PROCEDURAL, LEVEL_PROCEDURAL_TEST,
     "content the app cannot draw is no longer refused",
     [("""  const drawn = context.app.drawContent({ seed: context.seed, shape: variant.shape })
  if (!drawn.ok) {""",
       """  const drawn = context.app.drawContent({ seed: context.seed, shape: variant.shape })
  if (false) {""")]),

    ("M1281", LEVEL_PROCEDURAL, LEVEL_PROCEDURAL_TEST,
     "the objective is the symptom, so the level says what is broken",
     [("""    objectiveEn: family.guaranteeEn,""",
       """    objectiveEn: family.symptomEn,""")]),

    # --- the diagnosis: what the symptom says and the project does not -------
    ("M1282", LEVEL_PROMPT, LEVEL_PROMPT_TEST,
     "a family’s own name is no longer checked",
     [("""    family.titleEn,
    family.titleTh,""",
       """    'a name that says nothing at all',""")]),

    ("M1283", LEVEL_PROMPT, LEVEL_PROMPT_TEST,
     "a scenario’s own name is no longer checked",
     [("""    ...family.variants.flatMap((variant) => [variant.id, variant.route.join(', ')]),""",
       """    ...family.variants.flatMap(() => [] as string[]),""")]),

    ("M1284", GRAMMAR, LEVEL_TEST,
     "the app’s own pages are no longer public",
     [("""  const already = [family.guaranteeEn, ...app.surfaces, ...app.areas].join(' ')""",
       """  const already = [family.guaranteeEn].join(' ')""")]),

    ("M1285", GRAMMAR, LEVEL_TEST,
     "the promise is no longer public",
     [("""  const already = [family.guaranteeEn, ...app.surfaces, ...app.areas].join(' ')""",
       """  const already = [...app.surfaces, ...app.areas].join(' ')""")]),

    ("M1286", PROMPT_GUARD, LEVEL_PROMPT_TEST,
     "a family is held to another family’s diagnosis",
     [("""    for (const word of diagnosticWordsIn(block.own, block.family)) {""",
       """    for (const word of FAULT_FAMILIES.flatMap((family) => diagnosticWordsIn(block.own, family))) {""")]),

    ("M1287", WORDING, LEVEL_TEST,
     "an ordinary word is a diagnosis again",
     [("""  'up', 'down', 'over', 'under', 'about', 'not', 'no', 'nor', 'do', 'does', 'did', 'has', 'have',""",
       """  'up', 'down', 'over', 'under', 'not', 'no', 'nor', 'do', 'does', 'did', 'has', 'have',""")]),

    ("M1288", LEVEL_PROCEDURAL, LEVEL_PROCEDURAL_TEST,
     "the seed no longer decides the catalogue",
     [("""  const drawn = context.app.drawContent({ seed: context.seed, shape: variant.shape })""",
       """  const drawn = context.app.drawContent({ seed: 'a-fixed-seed', shape: variant.shape })""")]),

    # --- the level's plan (M9-T11) --------------------------------------------
    #
    # The plan is the last step before the gate, and it is **pure**. Every one
    # of these breaks a refusal the plan makes, so that the level is refused
    # in words instead of walked — or so that the reason it gives is another
    # reason, which is the same fault in a quieter dress: a refusal a reader
    # cannot tell from another refusal is a refusal that teaches nothing.
    ("M1289", LEVEL_PLAN, LEVEL_PLAN_TEST,
     "a level whose boss names no family is walked anyway",
     [("""  const family = faultFamily(level.boss.familyId)
  if (family === undefined) {""",
       """  const family = faultFamily(level.boss.familyId) ?? faultFamily('cart-total-omits-shipping')
  if (family === undefined) {""")]),

    ("M1290", LEVEL_PLAN, LEVEL_PLAN_TEST,
     "a level whose boss names no variant is walked anyway",
     [("""  const variant = family.variants.find((candidate) => candidate.id === level.boss.variant)
  if (variant === undefined) {""",
       """  const variant = family.variants.find((candidate) => candidate.id === level.boss.variant) ?? family.variants[0]
  if (variant === undefined) {""")]),

    ("M1291", LEVEL_PLAN, LEVEL_PLAN_TEST,
     "a boss of another app is accepted",
     [("""  if (family.app !== level.app) {
    return {
      ok: false,
      reason: `the boss is a fault of the ${family.app}, and this level is a level of the ${level.app}`,
    }
  }""",
       """  if (family.app === level.app) {
    return {
      ok: false,
      reason: `the boss is a fault of the ${family.app}, and this level is a level of the ${level.app}`,
    }
  }""")]),

    ("M1292", APP_PLANS, LEVEL_PLAN_TEST,
     "an app with no walks is walked anyway",
     [("""  return () => ({
    ok: false,
    reason: `the ${appId} has no walks yet — nothing can play a level of it yet`,
  })""",
       """  return () => ({
    ok: true,
    steps: [],
    check: { kind: 'element_present', read: { selector: 'body' } },
  })""")]),

    ("M1293", SHOP_WALKS, LEVEL_PLAN_TEST,
     "a shop armed with a scenario it cannot serve is walked anyway",
     [("""  const scenario = ShopScenarioSchema.safeParse(input.scenario)
  if (!scenario.success) {""",
       """  const scenario = { success: true as const, data: input.scenario as ShopScenario }
  if (!scenario.success) {""")]),

    ("M1294", SHOP_WALKS, LEVEL_PLAN_TEST,
     "a family with no walk is walked anyway",
     [("""  const build = table[input.family]
  if (build === undefined) {""",
       """  const build = table[input.family] ?? shopWalkTable()[input.family]
  if (build === undefined) {""")]),

    ("M1295", SHOP_WALKS, LEVEL_PLAN_TEST,
     "a shop armed with another level's catalogue is walked anyway",
     [("""  if (levelIds.size !== contentIds.size || [...levelIds].some((id) => !contentIds.has(id))) {""",
       """  if (levelIds.size !== contentIds.size && [...levelIds].some((id) => !contentIds.has(id))) {""")]),

    ("M1296", SHOP_WALKS, LEVEL_PLAN_TEST,
     "a product name the shop could not read is walked anyway",
     [("""  const nameProblems = levelNameProblems(names, scenario.data.rules.vatRate)
  if (nameProblems.length > 0) {""",
       """  const nameProblems = levelNameProblems(names, scenario.data.rules.vatRate)
  if (nameProblems.length > 99) {""")]),

    ("M1297", SHOP_WALKS, LEVEL_PLAN_TEST,
     "an account the shop would refuse is walked anyway",
     [("""  const accountProblems = levelAccountProblems(input.account)
  if (accountProblems.length > 0) {""",
       """  const accountProblems = levelAccountProblems(input.account)
  if (accountProblems.length > 99) {""")]),

    ("M1298", SHOP_WALKS, LEVEL_PLAN_TEST,
     "a walk with no context is refused for another reason",
     [("""  const context = shopWalkContext(input.origin, input.account, scenario.data, input.variant)
  if (!context.ok) {
    return { ok: false, reason: context.reason }
  }""",
       """  const context = shopWalkContext(input.origin, input.account, scenario.data, input.variant)
  if (!context.ok) {
    return { ok: false, reason: 'the walk has no context' }
  }""")]),

    ("M1299", SHOP_WALKS, LEVEL_PLAN_TEST,
     "a product sold at no weight the level can buy is priced at nothing",
     [("""    const price = product.prices[LEVEL_WEIGHT_GRAMS]
    if (price === undefined) {""",
       """    const price = product.prices[LEVEL_WEIGHT_GRAMS] ?? 0
    if (price === undefined) {""")]),

    ("M1300", SHOP_WALKS, LEVEL_PLAN_TEST,
     "a walk that refuses is refused for another reason",
     [("""  const walked = build(context.context)
  if (!walked.ok) {
    return { ok: false, reason: walked.reason }
  }""",
       """  const walked = build(context.context)
  if (!walked.ok) {
    return { ok: false, reason: 'the walk refused' }
  }""")]),

    ("M1301", SHOP_WALKS, LEVEL_PLAN_TEST,
     "a basket above the free-postage threshold is walked anyway",
     [("""  if (!postageIsCharged(context, item.amount)) {
    return {
      ok: false,
      reason:
        'the basket is above the free-postage threshold, so the postage is nothing and a total that forgot it would still add up',
    }
  }""",
       """  if (!postageIsCharged(context, item.amount) && item.name.length > 99) {
    return {
      ok: false,
      reason:
        'the basket is above the free-postage threshold, so the postage is nothing and a total that forgot it would still add up',
    }
  }""")]),

    ("M1302", LEVEL_PLAN, LEVEL_PLAN_TEST,
     "a check that could never be answered is refused for another reason",
     [("""  const resolved = resolveCheck(draft, steps)
  if (!resolved.ok) {
    return { ok: false, reason: resolved.reason }
  }""",
       """  const resolved = resolveCheck(draft, steps)
  if (!resolved.ok) {
    return { ok: false, reason: 'the check could not be bound to a step' }
  }""")]),

    ("M1303", LEVEL_WALK, LEVEL_PLAN_TEST,
     "a check is bound to a step that is not there",
     [("""    case 'amount_is': {
      const index = stepOf(draft.read)
      if (index === undefined) {""",
       """    case 'amount_is': {
      const index = stepOf(draft.read)
      if (index === undefined && draft.read.selector.length > 99) {""")]),

    ("M1304", LEVEL_WALK, LEVEL_PLAN_TEST,
     "a term is bound to a step that is not there",
     [("""        const index = stepOf(term)
        if (index === undefined) {
          return { ok: false, reason: `the walk has no step that reads ${quote(term.selector)}` }
        }
        terms.push({ step: index, sign: term.sign })""",
       """        const index = stepOf(term)
        if (index === undefined && term.selector.length > 99) {
          return { ok: false, reason: `the walk has no step that reads ${quote(term.selector)}` }
        }
        terms.push({ step: index ?? 0, sign: term.sign })""")]),

    ("M1305", LEVEL_WALK, LEVEL_PLAN_TEST,
     "a total is bound to a step that is not there",
     [("""      const total = stepOf(draft.total)
      if (total === undefined) {""",
       """      const total = stepOf(draft.total)
      if (total === undefined && draft.total.selector.length > 99) {""")]),

    ("M1306", LEVEL_PLAN, LEVEL_PLAN_TEST,
     "a check of the wrong kind for the family is accepted",
     [("""  if (check.kind !== family.judge.kind) {
    return {
      ok: false,
      reason: `the walk judges "${family.id}" with a ${check.kind}, and the catalogue says a ${family.judge.kind} is what judges it`,
    }
  }""",
       """  if (check.kind === family.judge.kind) {
    return {
      ok: false,
      reason: `the walk judges "${family.id}" with a ${check.kind}, and the catalogue says a ${family.judge.kind} is what judges it`,
    }
  }""")]),

    ("M1307", LEVEL_PLAN, LEVEL_PLAN_TEST,
     "a level with no allowlist of its own is refused for another reason",
     [("""  const target = levelTarget(baseTarget, route)
  if (!target.ok) {
    return { ok: false, reason: target.reason }
  }""",
       """  const target = levelTarget(baseTarget, route)
  if (!target.ok) {
    return { ok: false, reason: 'the level has no target of its own' }
  }""")]),

    ("M1308", LEVEL_PLAN, LEVEL_PLAN_TEST,
     "a plan that does not fit the run's budget is accepted",
     [("""  if (steps.length > budget.maxActions) {""",
       """  if (steps.length > budget.maxActions + 99) {""")]),

    ("M1309", LEVEL_PLAN, LEVEL_PLAN_TEST,
     "a plan the schema would have to repair is accepted",
     [("""  if (validated.repaired.length > 0) {""",
       """  if (validated.repaired.length > 99) {""")]),

    ("M1310", LEVEL_PLAN, LEVEL_PLAN_TEST,
     "a plan the schema does not accept is refused for another reason",
     [("""  if (!validated.ok) {
    return { ok: false, reason: validated.reason }
  }""",
       """  if (!validated.ok) {
    return { ok: false, reason: 'the plan was not accepted' }
  }""")]),

    ("M1311", LEVEL_PLAN, LEVEL_PLAN_TEST,
     "the plan no longer says which level it is for",
     [("""export function levelMissionId(level: Level): string {
  return `level:${level.seed}`
}""",
       """export function levelMissionId(level: Level): string {
  return 'level'
}""")]),

    ("M1312", SHOP_WALKS, LEVEL_PLAN_TEST,
     "the tax line is named without the level's own rate",
     [("""  return [SUBTOTAL_LABEL, DISCOUNT_LABEL, SHIPPING_LABEL, `VAT ${Math.round(vatRate * 100)}%`]""",
       """  return [SUBTOTAL_LABEL, DISCOUNT_LABEL, SHIPPING_LABEL, 'VAT']""")]),

    ("M1313", SHOP_WALKS, LEVEL_PLAN_TEST,
     "a name that carries a line of the shop's own summary is accepted",
     [("""      if (lower.includes(label.toLowerCase())) {""",
       """      if (lower.includes(label.toLowerCase()) && label.length > 99) {""")]),

    ("M1314", SHOP_WALKS, LEVEL_PLAN_TEST,
     "a name that carries a quote or a backslash is accepted",
     [("""    if (name.includes('"') || name.includes('\\\\')) {""",
       """    if ((name.includes('"') || name.includes('\\\\')) && name.length > 99) {""")]),

    ("M1315", SHOP_WALKS, LEVEL_PLAN_TEST,
     "a name that carries a control character is accepted",
     [("""    if (/[\\u0000-\\u001f]/.test(name)) {""",
       """    if (/[\\u0000-\\u001f]/.test(name) && name.length > 99) {""")]),

    ("M1316", SHOP_WALKS, LEVEL_PLAN_TEST,
     "two names that are the same are accepted",
     [("""      if (lowerA === lowerB) {""",
       """      if (lowerA === lowerB && a.length > 99) {""")]),

    ("M1317", SHOP_WALKS, LEVEL_PLAN_TEST,
     "two names that are alike are accepted",
     [("""      } else if (lowerA.includes(lowerB) || lowerB.includes(lowerA)) {""",
       """      } else if ((lowerA.includes(lowerB) || lowerB.includes(lowerA)) && a.length > 99) {""")]),

    ("M1318", SHOP_WALKS, LEVEL_PLAN_TEST,
     "an address the shop would refuse is accepted",
     [("""  if (!SHOP_EMAIL_SHAPE.test(account.email)) {""",
       """  if (!SHOP_EMAIL_SHAPE.test(account.email) && account.email.length > 99) {""")]),

    ("M1319", SHOP_WALKS, LEVEL_PLAN_TEST,
     "a password shorter than the shop insists on is accepted",
     [("""  if (account.password.length < SHOP_MINIMUM_PASSWORD) {""",
       """  if (account.password.length < SHOP_MINIMUM_PASSWORD && account.password.length > 99) {""")]),

    ("M1320", SHOP_WALKS, LEVEL_PLAN_TEST,
     "the arena's copy of the shop's own address rule drifts",
     [("""export const SHOP_EMAIL_SHAPE = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/""",
       """export const SHOP_EMAIL_SHAPE = /^.*$/""")]),

    ("M1321", SHOP_WALKS, LEVEL_PLAN_TEST,
     "the arena's copy of the shop's own password rule drifts",
     [("""export const SHOP_MINIMUM_PASSWORD = 8""",
       """export const SHOP_MINIMUM_PASSWORD = 4""")]),

    ("M1322", SHOP_WALKS, LEVEL_PLAN_TEST,
     "the arena's copy of the shop's own rounding drifts",
     [("""export function moneyOf(value: number): number {
  return Math.round(value * 100) / 100
}""",
       """export function moneyOf(value: number): number {
  return value
}""")]),

    # --- the level's door (M9-T10) ---------------------------------------------
    #
    # The door has two orders to keep — **nothing runs until a person says so**
    # and **nothing is touched until it can be** — and one secret to keep: the
    # world's name is a capability (D-079), and it reaches the run and nothing
    # else.
    ("M1323", LEVEL_SCENARIO, LEVEL_RUNS_TEST,
     "the level's own boss is not armed",
     [("""    armedFaults: [family.id],""",
       """    armedFaults: [],""")]),

    ("M1324", LEVEL_SCENARIO, LEVEL_RUNS_TEST,
     "a level of another app is armed as the shop",
     [("""  switch (level.app) {
    case SHOP_ID:
      derived = deriveShopScenario(request)
      break""",
       """  switch (level.app) {
    case SHOP_ID:
    case 'task-board':
      derived = deriveShopScenario(request)
      break""")]),

    ("M1325", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the door no longer refuses a level it cannot turn into a scenario",
     [("""    const scenario = this.#scenario(level)
    if (!scenario.ok) {
      return { ok: false, code: 'NO_SCENARIO', reason: scenario.reason }
    }""",
       """    const scenario = this.#scenario(level)
    if (false) {
      return { ok: false, code: 'NO_SCENARIO', reason: scenario.reason }
    }""")]),

    ("M1326", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the two scenario refusals share a code again",
     [("""        code: 'WRONG_SHAPE',""",
       """        code: 'NO_SCENARIO',""")]),

    ("M1327", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the plan is built against a budget that is not the run's",
     [("""      budget: this.#budget,""",
       """      budget: { maxActions: 30, maxDurationMs: 120_000 },""")]),

    ("M1328", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the level's public face is not checked",
     [("""    const face = publicLevel(level)
    if (!face.ok) {
      return { ok: false, code: 'INVALID_FACE', reason: face.reason }
    }""",
       """    const face = publicLevel(level)
    if (!face.ok) {
      // **The mutation: the broken face is not refused.**
    }"""),
      ("""      levelRow(level, levelId, scope.personId, preparedAt, authored.mode, face.level.brief),""",
       """      levelRow(level, levelId, scope.personId, preparedAt, authored.mode, face.level?.brief),""")]),

    ("M1329", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the door's own refusal of a broken face shares the author's code",
     [("""      return { ok: false, code: 'INVALID_FACE', reason: face.reason }""",
       """      return { ok: false, code: 'INVALID_LEVEL', reason: face.reason }""")]),

    ("M1330", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the shop is armed though the level could not be written down",
     [("""    if (saved !== undefined && !saved.saved) {
      return {
        ok: false,
        code: 'NO_RECORD',
        reason: saved.reason ?? 'the level could not be written down',
      }
    }""",
       """    if (saved !== undefined && !saved.saved) {
      // **The mutation: the refusal is off.**
    }""")]),

    ("M1331", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the shop is armed though it could not be opened",
     [("""    const opened = await this.#open(worldId)
    if (!opened.ok) {
      return { ok: false, code: 'SHOP_UNREACHABLE', reason: opened.reason }
    }""",
       """    const opened = await this.#open(worldId)
    if (!opened.ok) {
      // **The mutation: the refusal is off.**
    }""")]),

    ("M1332", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the shop is armed though the arming was refused",
     [("""    const armed = await this.#arm(appScenario.scenario, worldId)
    if (!armed.ok) {
      return { ok: false, code: 'SHOP_UNARMED', reason: armed.reason }
    }""",
       """    const armed = await this.#arm(appScenario.scenario, worldId)
    if (!armed.ok) {
      // **The mutation: the refusal is off.**
    }""")]),

    ("M1333", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the shop's two refusals share a code again",
     [("""      return { ok: false, code: 'SHOP_UNARMED', reason: armed.reason }""",
       """      return { ok: false, code: 'SHOP_UNREACHABLE', reason: armed.reason }""")]),

    ("M1334", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the world's name travels in a reason",
     [("""      return { ok: false, code: 'SHOP_UNREACHABLE', reason: opened.reason }""",
       """      return { ok: false, code: 'SHOP_UNREACHABLE', reason: `${opened.reason} (${worldId})` }""")]),

    ("M1335", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the world's name travels to the browser",
     [("""      level: face.level,
      levelId,
    }""",
       """      level: face.level,
      levelId,
      worldId,
    }""")]),

    ("M1336", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the world's name travels with the pending plan",
     [("""      source: 'level',
      levelId,
      ownerId: scope.personId,
    })""",
       """      source: 'level',
      levelId,
      ownerId: scope.personId,
      worldId,
    })""")]),

    ("M1337", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the world's name travels with the run's row",
     [("""      persisted = this.#persist?.(run, pending.plan, name, {
        agentRole: 'explorer',
        personId: scope.personId,
        levelId: pending.levelId,
      })""",
       """      persisted = this.#persist?.(run, pending.plan, name, {
        agentRole: 'explorer',
        personId: scope.personId,
        levelId: pending.levelId,
        worldId,
      })""")]),

    ("M1338", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the label lies about who wrote the level",
     [("""export function plannerModeOf(mode: LevelAuthorMode): PlannerMode {
  return mode === 'llm' ? 'llm' : 'scripted'
}""",
       """export function plannerModeOf(mode: LevelAuthorMode): PlannerMode {
  return mode === 'llm' ? 'scripted' : 'scripted'
}""")]),

    ("M1339", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the level's plan is recorded as the mission's",
     [("""      source: 'level',""",
       """      source: 'mission',""")]),

    ("M1340", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "a plan from the mission's door is accepted by the level's door",
     [("""    if (pending.source !== 'level' || pending.levelId === undefined) {""",
       """    if (false) {""")]),

    ("M1341", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the run's row is written after the live entry is released",
     [("""      persisted = this.#persist?.(run, pending.plan, name, {
        agentRole: 'explorer',
        personId: scope.personId,
        levelId: pending.levelId,
      })
    } finally {
      endRun(runId)
    }""",
       """      // **The mutation: the row is written after the screen is released.**
    } finally {
      endRun(runId)
    }
    persisted = this.#persist?.(run, pending.plan, name, {
      agentRole: 'explorer',
      personId: scope.personId,
      levelId: pending.levelId,
    })""")]),

    ("M1342", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the live entry is never released",
     [("""    } finally {
      endRun(runId)
    }""",
       """    } finally {
      // **The mutation: the screen is never released.**
    }""")]),

    ("M1343", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the approval is bound to somebody else's name",
     [("""    const confirmation = confirmPlan(
      pending.plan,
      name,
      this.#now(),
      this.#fingerprint,
    ).confirmation""",
       """    const confirmation = confirmPlan(
      pending.plan,
      'somebody else',
      this.#now(),
      this.#fingerprint,
    ).confirmation""")]),

    ("M1344", PENDING_PLANS, LEVEL_RUNS_TEST,
     "a plan prepared for somebody else is found, and taken",
     [("""  if (!scopeOwns(scope, pending.ownerId)) return undefined

  return pending""",
       """  if (false) return undefined

  return pending"""),
      ("""  if (!scopeOwns(scope, pending.ownerId)) return undefined
  store.delete(id)
  return pending""",
       """  if (false) return undefined
  store.delete(id)
  return pending""")]),

    ("M1345", PENDING_PLANS, LEVEL_RUNS_TEST,
     "the plan is not spent when the run starts",
     [("""  if (!scopeOwns(scope, pending.ownerId)) return undefined
  store.delete(id)
  return pending""",
       """  if (!scopeOwns(scope, pending.ownerId)) return undefined
  return pending""")]),

    ("M1346", SHOP_WORLDS, LEVEL_RUNS_TEST,
     "the plan's world is looked up in the run's namespace",
     [("""export function findPlanWorld(
  planId: string,
  now: number,
  ttlMs: number = WORLD_TTL_MS,
): string | undefined {
  return liveEntry(`${PLAN_NAMESPACE}${planId}`, now, ttlMs)?.worldId
}""",
       """export function findPlanWorld(
  planId: string,
  now: number,
  ttlMs: number = WORLD_TTL_MS,
): string | undefined {
  return liveEntry(`${RUN_NAMESPACE}${planId}`, now, ttlMs)?.worldId
}""")]),

    ("M1347", SHOP_WORLDS, SHOP_WORLDS_TEST,
     "a prepared plan's world and a person's world share a namespace",
     [("""const PLAN_NAMESPACE = 'plan:'""",
       """const PLAN_NAMESPACE = 'person:'""")]),

    ("M1348", SHOP_WORLDS, SHOP_WORLDS_TEST,
     "the plan's world slides, the way a person's does",
     [("""export function findPlanWorld(
  planId: string,
  now: number,
  ttlMs: number = WORLD_TTL_MS,
): string | undefined {
  return liveEntry(`${PLAN_NAMESPACE}${planId}`, now, ttlMs)?.worldId
}""",
       """export function findPlanWorld(
  planId: string,
  now: number,
  ttlMs: number = WORLD_TTL_MS,
): string | undefined {
  const entry = liveEntry(`${PLAN_NAMESPACE}${planId}`, now, ttlMs)
  if (entry === undefined) return undefined
  entry.namedAt = now
  return entry.worldId
}""")]),

    ("M1349", SHOP_WORLDS, SHOP_WORLDS_TEST,
     "a name the shop would reject is remembered",
     [("""function rememberWorldFor(key: string, worldId: string, namedAt: number): void {
  if (!isWorldName(worldId)) return""",
       """function rememberWorldFor(key: string, worldId: string, namedAt: number): void {
  if (false) return""")]),

    ("M1350", OPEN_WORLD, OPEN_WORLD_TEST,
     "a name that is not a world's name is put in front of the shop",
     [("""  if (!isWorldName(worldId)) {
    return { ok: false, reason: 'the shop was asked for a world whose name is not a world’s name' }
  }""",
       """  if (false) {
    return { ok: false, reason: 'the shop was asked for a world whose name is not a world’s name' }
  }""")]),

    ("M1351", OPEN_WORLD, OPEN_WORLD_TEST,
     "the world's name travels in a reason",
     [("""    return { ok: false, reason: 'the demo store did not answer' }""",
       """    return { ok: false, reason: `the demo store did not answer (${worldId})` }""")]),

    ("M1352", OPEN_WORLD, OPEN_WORLD_TEST,
     "the arrival carries somebody else's cookie",
     [("""      headers: { cookie: `${WORLD_COOKIE_NAME}=${worldId}` },""",
       """      headers: { cookie: 'session=somebody-else' },""")]),

    ("M1353", OPEN_WORLD, OPEN_WORLD_TEST,
     "the world is a cacheable thing",
     [("""      cache: 'no-store',""",
       """      cache: 'default',""")]),

    ("M1354", OPEN_WORLD, OPEN_WORLD_TEST,
     "the shop's own answer is not checked",
     [("""    if (!response.ok) {
      return { ok: false, reason: `the demo store answered ${response.status}` }
    }""",
       """    if (false) {
      return { ok: false, reason: `the demo store answered ${response.status}` }
    }""")]),

    ("M1355", LEVELS_ROUTE, LEVELS_ROUTE_TEST,
     "a request from another site is answered",
     [("""    const guard = checkLocalRequest(request)
    if (!guard.ok) {
      return json({ ok: false, reason: guard.reason }, guard.status)
    }""",
       """    const guard = checkLocalRequest(request)
    if (false) {
      return json({ ok: false, reason: guard.reason }, guard.status)
    }""")]),

    ("M1356", LEVELS_ROUTE, LEVELS_ROUTE_TEST,
     "a request with no session is answered",
     [("""    const caller = identify(request)
    if (caller === null) {
      return json({ ok: false, reason: 'sign in first' }, 401)
    }""",
       """    const caller = identify(request)
    if (false) {
      return json({ ok: false, reason: 'sign in first' }, 401)
    }""")]),

    ("M1357", LEVELS_ROUTE, LEVELS_ROUTE_TEST,
     "a prepare that carries anything else is accepted",
     [("""    const extra = Object.keys(raw).filter(
      (key) => key !== 'action' && key !== 'app' && key !== 'itemId',
    )
    if (extra.length > 0) {""",
       """    const extra = Object.keys(raw).filter((key) => key !== 'action')
    if (extra.length > 0) {""")]),

    ("M1358", LEVELS_ROUTE, LEVELS_ROUTE_TEST,
     "a confirm that carries anything else is accepted",
     [("""    const extra = Object.keys(raw).filter(
      (key) => key !== 'action' && key !== 'planId' && key !== 'by',
    )
    if (extra.length > 0) {""",
       """    const extra = Object.keys(raw).filter(
      (key) => key !== 'action' && key !== 'planId' && key !== 'by',
    )
    if (false) {""")]),

    ("M1359", LEVELS_ROUTE, LEVELS_ROUTE_TEST,
     "a confirm that names no plan is accepted",
     [("""    const planId = raw.planId
    if (typeof planId !== 'string' || planId.trim() === '') {
      return { ok: false, reason: 'the request does not say which plan it approves' }
    }""",
       """    const planId = raw.planId
    if (false) {
      return { ok: false, reason: 'the request does not say which plan it approves' }
    }""")]),

    ("M1360", LEVELS_ROUTE, LEVELS_ROUTE_TEST,
     "a confirm that names nobody is accepted",
     [("""    const by = raw.by
    if (typeof by !== 'string') {
      return { ok: false, reason: 'the request does not say who approves the plan' }
    }""",
       """    const by = raw.by
    if (false) {
      return { ok: false, reason: 'the request does not say who approves the plan' }
    }""")]),

    # --- the level's report (M9-T12) -------------------------------------------
    #
    # The report is a function of the stored rows, so the level is **read**
    # (D-072 §7 rule 4) and the boss is named by its **code** (D-072 §5, D-105).
    # The guards below are the ones that keep those two true.

    ("M1401", BUILD_REPORT, LEVEL_REPORT_TEST,
     "the report does not carry the level",
     [("""    ...(level === undefined ? {} : { level }),""",
       """    ...(level === undefined ? {} : { level: undefined }),""")]),

    ("M1402", BUILD_REPORT, LEVEL_REPORT_TEST,
     "the levelMode label reads the planner's mode instead of the level's author",
     [("""    ...(input.level === undefined ? {} : { levelMode: input.level.author }),""",
       """    ...(input.level === undefined ? {} : { levelMode: run.plannerMode }),""")]),

    ("M1403", BUILD_REPORT, LEVEL_REPORT_TEST,
     "the objective does not come from the level",
     [("""  const objective =
    mission?.objective ?? level?.objective ?? run.objective ?? NO_OBJECTIVE""",
       """  const objective =
    mission?.objective ?? run.objective ?? NO_OBJECTIVE""")]),

    ("M1404", LEVEL_REPORT, LEVEL_REPORT_TEST,
     "an author this build does not know is called the generator",
     [("""  return LEVEL_MODE_PHRASES[author] ?? UNKNOWN_LEVEL_MODE""",
       """  return LEVEL_MODE_PHRASES[author] ?? LEVEL_MODE_PHRASES.procedural""")]),

    ("M1405", LEVEL_REPORT, LEVEL_REPORT_TEST,
     "the boss is hidden without saying why",
     [("""    ...(boss === undefined
      ? { bossNote: UNREADABLE_BOSS_NOTE.en, bossNoteTh: UNREADABLE_BOSS_NOTE.th }
      : { boss }),""",
       """    ...(boss === undefined ? {} : { boss }),""")]),

    ("M1406", "src/domain/rogue/level-brief.ts", LEVEL_REPORT_TEST,
     "a brief that carries the family is trimmed instead of refused",
     [("""    guaranteeTh: z.string().min(1).max(400),
  })
  .strict()""",
       """    guaranteeTh: z.string().min(1).max(400),
  })""")]),

    ("M1407", LEVELS_DB, LEVEL_REPORT_TEST,
     "the level's row is read without the scope",
     # **Re-aimed on 2026-11-20** ✅ — migration v8 added the Thai objective
     # ✅ ✅, so the SELECT names one more column ✅ ✅ — and the mutation is
     # **the same** ✅ ✅: the row is read without the scope ✅ ✅. **No test
     # was weakened** ✅ ✅.
     [("""    `SELECT l.id, l.seed, l.app, l.objective, l.objective_th, l.brief, l.author
       FROM levels l
      WHERE l.id = ? AND ${where.sql}`,
    [levelId, ...where.params],""",
       """    `SELECT l.id, l.seed, l.app, l.objective, l.objective_th, l.brief, l.author
       FROM levels l
      WHERE l.id = ?`,
    [levelId],""")]),

    ("M1408", LEVELS_DB, LEVEL_REPORT_TEST,
     "a brief that is not JSON crashes the read instead of reading as nothing",
     [("""  try {
    return JSON.parse(value) as unknown
  } catch {
    return null
  }""",
       """  return JSON.parse(value) as unknown""")]),

    ("M1409", READ_REPORT, LEVEL_REPORT_TEST,
     "the level is not given to the builder",
     [("""    ...(level === undefined ? {} : { level }),""",
       """    ...(level === undefined ? {} : { level: undefined }),""")]),

    ("M1410", RUN_LEVEL, LEVEL_REPORT_TEST,
     "the panel draws no note about a boss it cannot name",
     [("""        <p className="mt-3 max-w-sm text-xs text-slate-400" data-testid="report-level-boss-note">
          <Bilingual en={level.bossNote ?? ''} th={level.bossNoteTh ?? level.bossNote ?? ''} />
        </p>""",
       """        <p className="mt-3 max-w-sm text-xs text-slate-400" data-testid="report-level-boss-note">
          {''}
        </p>""")]),

    ("M1411", RUN_LEVEL, LEVEL_REPORT_TEST,
     "the panel draws no boss",
     [("""          <p className="text-xs font-semibold text-arena-accent" data-testid="report-level-boss-code">
            {level.boss.code} · {level.boss.area} · {level.boss.difficulty}
          </p>""",
       """          <p className="text-xs font-semibold text-arena-accent" data-testid="report-level-boss-code">
            {''}
          </p>""")]),

    ("M1412", RUN_LEVEL, DESIGN_SYSTEM_TEST,
     "the Thai half of the boss's title is not marked",
     [("""            <p className="text-base font-semibold" lang="th" data-testid="report-level-boss-title-th">""",
       """            <p className="text-base font-semibold" data-testid="report-level-boss-title-th">""")]),

    ("M1413", RUN_LEVEL, LEVEL_REPORT_TEST,
     "the panel draws no seed",
     [("""          <dd className="mt-1 max-w-sm break-all font-mono text-xs" data-testid="report-level-seed">
            {level.seed}
          </dd>""",
       """          <dd className="mt-1 max-w-sm break-all font-mono text-xs" data-testid="report-level-seed">
            {''}
          </dd>""")]),

    ("M1414", REPORT_WORDS, LEVEL_REPORT_TEST,
     "the two authors are given the same words",
     [("""  llm: { en: 'the level was written by a model, from the seed below', th: 'ด่านนี้เขียนด้วยโมเดล จากเมล็ดด้านล่าง' },""",
       """  llm: 'the level was written by the arena’s own generator, from the seed below',""")]),

    ("M1415", RUN_PAGE, LEVEL_REPORT_TEST,
     "the run's page draws no level",
     [("""      {report.level === undefined ? null : <RunLevel level={report.level} />}""",
       """      {report.level === undefined ? null : null}""")]),

    ("M1416", RUN_PAGE, LEVEL_REPORT_TEST,
     "the run's page shows no levelMode label",
     [("""          {report.levelMode === undefined ? null : (
            <>
              {' '}
              · <span className="font-mono" data-testid="report-level-mode">{report.levelMode}</span>
            </>
          )}{' '}""",
       """          {report.levelMode === undefined ? null : null}{' '}""")]),

    ("M1417", LEVEL_DOOR, LEVEL_REPORT_TEST,
     "the level's door links somewhere other than the run's report",
     [("""              href={`/runs/${phase.run.runId}`}""",
       """              href={`/campaign`}""")]),

    # --- the fifth app, the program (M9-T20) ----------------------------------
    #
    # The **ledger** is the demo's fifth app and the first that is not a
    # website: it is a program, reached through a terminal. It is reached with
    # the actions that already exist — a `fill` and a `click` — so the
    # permitted action set is not widened, and it brings its own surfaces,
    # reach, content, rules, copy slots and faults.
    #
    # One of its four families is a **rule** (the total of a statement against
    # the entries printed above it), so its failure is a `confirmed_failure`;
    # the other three are values (D-041, D-045).

    ("M1418", DEMO_LEDGER, LEDGER_TEST,
     "the statement's total leaves the last line out even with the fault off",
     [("""  if (isLedgerDefectEnabled('statement-total-misses-the-last-line', world.scenario.armedFaults)) {""",
       """  if (false) {""")]),

    ("M1419", DEMO_LEDGER, LEDGER_TEST,
     "the program says it does not know a command even with the fault on",
     [("""  return !isLedgerDefectEnabled('unknown-command-is-not-reported', world.scenario.armedFaults)""",
       """  return true""")]),

    ("M1420", DEMO_LEDGER, LEDGER_TEST,
     "the program says a statement has nothing to show even with the fault on",
     [("""  return !isLedgerDefectEnabled('empty-statement-is-not-reported', world.scenario.armedFaults)""",
       """  return true""")]),

    ("M1421", DEMO_LEDGER, LEDGER_TEST,
     "the program warns about a balance below the minimum even with the fault on",
     [("""  return !isLedgerDefectEnabled('negative-balance-is-not-warned', world.scenario.armedFaults)""",
       """  return true""")]),

    ("M1422", DEMO_LEDGER, LEDGER_TEST,
     "the output block is not always on the page",
     [("""<div id="ledger-output">""",
       """<div id="ledger-output-block">""")]),

    ("M1423", DEMO_LEDGER, LEDGER_TEST,
     "an amount is printed without the sign its kind gives it",
     [("""  return entry.kind === 'credit' ? entry.amount : -entry.amount""",
       """  return entry.amount""")]),

    ("M1424", DEMO_LEDGER_PAGES, APP_KINDS_TEST,
     "the demo's own copy bound drifts from the arena's",
     [("""    name: { value: 'Ledger Terminal', max: 60 },""",
       """    name: { value: 'Ledger Terminal', max: 600 },""")]),

    ("M1425", LEDGER_APP_KIND, APP_KINDS_TEST,
     "the arena's own copy bound drifts from the demo's",
     [("""  ledger: { name: 60 },""",
       """  ledger: { name: 600 },""")]),

    ("M1426", LEDGER_APP_KIND, LEDGER_TEST,
     "a run of the program may reach the shop's pages",
     [("""  terminal: { paths: ['/terminal', '/terminal/run'] },""",
       """  terminal: { paths: ['/terminal', '/terminal/run', '/cart'] },""")]),

    ("M1427", LEDGER_APP_KIND, LEDGER_TEST,
     "the arena takes a transaction the program could not count",
     [("""    amount: z.number().int().min(1).max(1_000_000),""",
       """    amount: z.number().int().min(0).max(1_000_000),""")]),

    ("M1428", DEMO_SCENARIO, LEDGER_TEST,
     "the program takes two transactions that share an id",
     [("""    if (ids.has(id)) return { ok: false, reason: `two transactions share the id "${id}"` }""",
       """    if (false) return { ok: false, reason: `two transactions share the id "${id}"` }""")]),

    # **M1429 was re-aimed, and the reason is worth keeping.** Its first form
    # filed the program's family under another app **in the source** — and the
    # catalogue parses itself when the module is loaded, so the schema refused
    # it at *import*: the file could not be collected, and the harness read
    # that as `BROKE` rather than as the red it was (D-104, D-106). The guard
    # was real, but it stood where no test could see it fail.
    #
    # So the guard was given a way to fail: `tests/unit/rogue-fault-grammar.test.ts`
    # now files the family's app at **run time** and asks for the refusal. And
    # this mutation is aimed at the **consultation** — the app a family is
    # filed under is what decides the area it may live in, the pages it may
    # need and the scenarios it may perform. Take the consultation away and
    # every one of those checks goes with it, so a family filed under another
    # project is accepted.
    ("M1429", GRAMMAR, GRAMMAR_TEST,
     "the app a family is filed under is never consulted",
     [("""import { AppKindNameSchema, hasSurface } from '@/domain/rogue/app-kinds'""",
       """import { APP_KINDS, AppKindNameSchema, hasSurface } from '@/domain/rogue/app-kinds'"""),
      ("""    const kind = appOf(family.app)""",
       """    const kind = {
      ...appOf(family.app),
      areas: Object.values(APP_KINDS).flatMap((app) => app.areas),
      surfaces: Object.values(APP_KINDS).flatMap((app) => app.surfaces),
    }"""),
      ("""    const shapes = SHAPES_BY_APP[kind.id] ?? []""",
       """    const shapes = Object.values(SHAPES_BY_APP).flat()""")]),

    ("M1430", GRAMMAR, LEDGER_TEST,
     "the program's one rule is no longer a rule",
     [("""    symptomTh: 'ยอดรวมตัดรายการสุดท้ายออกไป รายการจึงขาดไปหนึ่งบรรทัด',
    judge: { kind: 'amounts_match', sense: 'must_add_up' },""",
       """    symptomTh: 'ยอดรวมตัดรายการสุดท้ายออกไป รายการจึงขาดไปหนึ่งบรรทัด',
    judge: { kind: 'text_contains', sense: 'must_say' },""")]),

    ("M1431", DEMO_SERVER, LEDGER_TEST,
     "the store's router hands a ledger's world to the shop",
     [("""  [HELPDESK_APP]: handleHelpdesk,
  [LEDGER_APP]: handleLedger,
}""",
       """  [HELPDESK_APP]: handleHelpdesk,
}""")]),

    ("M1432", DEMO_LEDGER, LEDGER_TEST,
     "a filter is not the filter it says it is",
     [("""  if (filter === null) return entries
  return entries.filter((entry) => entry.kind === filter)""",
       """  if (filter === null) return entries
  return entries""")]),

    # --- the app half's own guards (M9-T21) ----------------------------------
    #
    # The five apps were proved **app by app**: each app's faults through the
    # real check, and each app's own task with its own mutations. What was left
    # unguarded were the guards an app holds **about itself** — and they are the
    # app half's own claims:
    #
    # - **the drawer refuses a shape it does not perform** (M1433–M1437);
    # - **the drawer never serves what the app cannot serve** (M1438–M1442);
    # - **a shape an app names, its own drawer can draw** (M1443–M1447) — the
    #   app kind holds two lists, the shapes it performs and the plans its
    #   drawer draws them with, and **nothing held them together**: a shape in
    #   the first and not the second is a boss the grammar accepts and the
    #   drawer refuses, so nobody can be sent to play it;
    # - **the store refuses the words of an app it does not host** (M1448);
    # - **a world is one app** (M1449–M1452) — the dispatch is proved, and the
    #   narrowing is the second lock: an app that read a shop's rules out of a
    #   board's world would answer with a number that was never the board's.
    #
    # The first of those twenty is the finding: the two lists **could** drift,
    # and a shape that drifts makes a boss that cannot be played — which is
    # exactly what the milestone's own rule says may not happen ("every boss
    # the grammar can produce must be shown to fail when it is on").
    ("M1433", SHOP_APP, APP_GUARDS_TEST,
     "the shop's drawer draws for a shape it does not perform",
     [("""  const plan = SHOP_SHAPE_PLANS[request.shape as ShopScenarioShape]
  if (plan === undefined) {""",
       """  const plan = SHOP_SHAPE_PLANS[request.shape as ShopScenarioShape]
  if (false) {""")]),

    ("M1434", BOARD_APP_KIND, APP_GUARDS_TEST,
     "the board's drawer draws for a shape it does not perform",
     [("""  const plan = BOARD_SHAPE_PLANS[request.shape as BoardScenarioShape]
  if (plan === undefined) {""",
       """  const plan = BOARD_SHAPE_PLANS[request.shape as BoardScenarioShape]
  if (false) {""")]),

    ("M1435", BOOKING_APP_KIND, APP_GUARDS_TEST,
     "the desk's drawer draws for a shape it does not perform",
     [("""  const plan = BOOKING_SHAPE_PLANS[request.shape as BookingScenarioShape]
  if (plan === undefined) {""",
       """  const plan = BOOKING_SHAPE_PLANS[request.shape as BookingScenarioShape]
  if (false) {""")]),

    ("M1436", HELPDESK_APP_KIND, APP_GUARDS_TEST,
     "the helpdesk's drawer draws for a shape it does not perform",
     [("""  const plan = HELPDESK_SHAPE_PLANS[request.shape as HelpdeskScenarioShape]
  if (plan === undefined) {""",
       """  const plan = HELPDESK_SHAPE_PLANS[request.shape as HelpdeskScenarioShape]
  if (false) {""")]),

    ("M1437", LEDGER_APP_KIND, APP_GUARDS_TEST,
     "the ledger's drawer draws for a shape it does not perform",
     [("""  const plan = LEDGER_SHAPE_PLANS[request.shape as LedgerScenarioShape]
  if (plan === undefined) {""",
       """  const plan = LEDGER_SHAPE_PLANS[request.shape as LedgerScenarioShape]
  if (false) {""")]),

    # **M1438–M1442 are compound on purpose, and the reason is the finding.**
    #
    # The guard is *"the drawer never serves what the app cannot serve"*, and
    # its **subject** — content the app cannot serve — **cannot arise from the
    # drawer alone**: the drawer builds its content from the app's own plan,
    # and the app's own schema accepts what that plan draws. So a mutation
    # that removes the refusal *alone* changes **nothing observable** — the
    # first form of these five came back **green**, and that is the finding,
    # not a pass.
    #
    # So the mutation brings the **subject** into being as well — the plan
    # draws an empty catalogue, which the app's schema cannot hold — and takes
    # away the **protection**: the drawer serves what it drew instead of
    # refusing. With the subject and no protection the guard's own test goes
    # red. One guard, two edits, and the reason is written down here.
    ("M1438", SHOP_APP, APP_GUARDS_TEST,
     "the shop's drawer serves a catalogue it cannot serve",
     [("""  'single-light-item': {
    count: 1,""",
       """  'single-light-item': {
    count: 0,"""),
      ("""  return { ok: true, content: parsed.data }""",
       """  return { ok: true, content: products }""")]),

    ("M1439", BOARD_APP_KIND, APP_GUARDS_TEST,
     "the board's drawer serves tasks it cannot serve",
     [("""  'sprint-with-open-work': {
    count: 3,""",
       """  'sprint-with-open-work': {
    count: 0,"""),
      ("""  return { ok: true, content: parsed.data }""",
       """  return { ok: true, content: tasks }""")]),

    ("M1440", BOOKING_APP_KIND, APP_GUARDS_TEST,
     "the desk's drawer serves services it cannot serve",
     [("""  'day-with-three-bookings': {
    count: 3,""",
       """  'day-with-three-bookings': {
    count: 0,"""),
      ("""  return { ok: true, content: parsed.data }""",
       """  return { ok: true, content: services }""")]),

    ("M1441", HELPDESK_APP_KIND, APP_GUARDS_TEST,
     "the helpdesk's drawer serves tickets it cannot serve",
     [("""  'queue-with-three-groups': {
    count: 3,""",
       """  'queue-with-three-groups': {
    count: 0,"""),
      ("""  return { ok: true, content: parsed.data }""",
       """  return { ok: true, content: tickets }""")]),

    ("M1442", LEDGER_APP_KIND, APP_GUARDS_TEST,
     "the ledger's drawer serves transactions it cannot serve",
     [("""  'a-ledger-with-three-transactions': {
    count: 3,""",
       """  'a-ledger-with-three-transactions': {
    count: 0,"""),
      ("""  return { ok: true, content: parsed.data }""",
       """  return { ok: true, content: transactions }""")]),

    ("M1443", SHOP_APP, APP_GUARDS_TEST,
     "the shop's drawer cannot draw a shape the shop performs",
     [("""  'one-more-than-stock': {
    count: 1,
    price: (seed, index) => seedRange(seed, `shop:price:${index}`, 400, 1_500),
    stock: 2,
  },
""", "")]),

    ("M1444", BOARD_APP_KIND, APP_GUARDS_TEST,
     "the board's drawer cannot draw a shape the board performs",
     [("""  'sprint-over-capacity': {
    count: 3,
    statuses: ['todo', 'todo', 'todo'],
    // Every task is worth more than the board's own capacity on its own, so
    // the sprint is over it however the capacity is derived.
    points: (seed, index) => seedRange(seed, `board:points:${index}`, 4, 7),
  },
""", "")]),

    ("M1445", BOOKING_APP_KIND, APP_GUARDS_TEST,
     "the desk's drawer cannot draw a shape the desk performs",
     [("""  'day-over-the-limit': {
    // More services than the desk takes in a day: the limit is two, and the
    // day has to be able to hold a third booking.
    count: 3,
    // **Three bookings** ✅ — against a limit of two ✅, so the day really is
    // over it ✅ and the notice is there to be missing (BK-04).
    takenBookings: 3,
    price: (seed, index) => seedRange(seed, `booking:price:${index}`, 450, 1_500),
  },
""", "")]),

    ("M1446", HELPDESK_APP_KIND, APP_GUARDS_TEST,
     "the helpdesk's drawer cannot draw a shape the helpdesk performs",
     [("""  'an-agent-over-the-limit': {
    // Three open tickets on one person: the desk takes two, so the agent is
    // over its limit however the limit is derived.
    count: 3,
    priorities: ['normal', 'normal', 'normal'],
    statuses: ['open', 'open', 'open'],
    oneAgent: true,
  },
""", "")]),

    ("M1447", LEDGER_APP_KIND, APP_GUARDS_TEST,
     "the ledger's drawer cannot draw a shape the ledger performs",
     [("""  'a-ledger-below-the-minimum': {
    count: 3,
    kinds: ['debit', 'debit', 'debit'],
  },
""", "")]),

    ("M1448", DEMO_APPS, APP_GUARDS_TEST,
     "the store accepts the words of an app it does not host",
     [("""  const pages = APP_PAGES[app]
  if (pages === undefined) {""",
       """  const pages = APP_PAGES[app]
  if (false) {""")]),

    ("M1449", DEMO_BOARD, APP_GUARDS_TEST,
     "the board reads a world that is not a board's",
     [("""  if (!('app' in scenario) || scenario.app !== 'task-board') {
    throw new Error(`the world ${world.id} is not a task board`)
  }""",
       """  if (false) {
    throw new Error(`the world ${world.id} is not a task board`)
  }""")]),

    ("M1450", DEMO_BOOKING, APP_GUARDS_TEST,
     "the desk reads a world that is not a desk's",
     [("""  if (!('app' in scenario) || scenario.app !== 'booking') {
    throw new Error(`the world ${world.id} is not a booking desk`)
  }""",
       """  if (false) {
    throw new Error(`the world ${world.id} is not a booking desk`)
  }""")]),

    ("M1451", DEMO_HELPDESK, APP_GUARDS_TEST,
     "the helpdesk reads a world that is not a help desk's",
     [("""  if (!('app' in scenario) || scenario.app !== 'helpdesk') {
    throw new Error(`the world ${world.id} is not a help desk`)
  }""",
       """  if (false) {
    throw new Error(`the world ${world.id} is not a help desk`)
  }""")]),

    ("M1452", DEMO_LEDGER, APP_GUARDS_TEST,
     "the ledger reads a world that is not a ledger's",
     [("""  if (!('app' in scenario) || scenario.app !== 'ledger') {
    throw new Error(`the world ${world.id} is not a ledger`)
  }""",
       """  if (false) {
    throw new Error(`the world ${world.id} is not a ledger`)
  }""")]),

    # --- the board is playable (M9-T22) ---------------------------------------
    #
    # **The app brings its own plan** (D-085's rule, one step further): the
    # board's walks are the board's ✅, the board's refusals are the board's ✅,
    # and the plan module holds nothing that is one app's ✅. These are the
    # guards of that half — the board's walks ✅, the board's scenario ✅, the
    # door's arming ✅ and the table that wires the apps to their plans ✅.
    ("M1453", BOARD_WALKS, BOARD_PLAN_TEST,
     "the board's plan does not check that the cards are the level's own",
     [("""  if (levelIds.size !== contentIds.size || [...levelIds].some((id) => !contentIds.has(id))) {""",
       """  if (false) {""")]),

    ("M1454", BOARD_WALKS, BOARD_PLAN_TEST,
     "the board's plan does not check the scenario it is armed with",
     [("""  const scenario = BoardScenarioSchema.safeParse(input.scenario)
  if (!scenario.success) {""",
       """  const scenario = BoardScenarioSchema.safeParse(input.scenario)
  if (false) {""")]),

    ("M1455", BOARD_WALKS, BOARD_PLAN_TEST,
     "the board's plan does not check the titles it cannot name",
     [("""  const titleProblems = boardTitleProblems(titles)
  if (titleProblems.length > 0) {""",
       """  const titleProblems = boardTitleProblems(titles)
  if (false) {""")]),

    ("M1456", BOARD_WALKS, BOARD_PLAN_TEST,
     "the board's plan does not ask for the family's walk",
     [("""  const build = table[input.family]
  if (build === undefined) {""",
       """  const build = table[input.family]
  if (false) {""")]),

    ("M1457", BOARD_APP_KIND, BOARD_PLAN_TEST,
     "the board's scenario accepts a shape it does not perform",
     [("""  const shape = BOARD_SCENARIO_SHAPES.find((candidate) => candidate === request.shape)
  if (shape === undefined) {""",
       """  const shape = BOARD_SCENARIO_SHAPES.find((candidate) => candidate === request.shape)
  if (false) {""")]),

    ("M1458", BOARD_APP_KIND, BOARD_PLAN_TEST,
     "the board's scenario accepts cards that are not the board's",
     [("""  const content = BoardLevelContentSchema.safeParse(request.content)
  if (!content.success) {""",
       """  const content = BoardLevelContentSchema.safeParse(request.content)
  if (false) {""")]),

    ("M1459", BOARD_WALKS, BOARD_PLAN_TEST,
     "the sprint's walk reads something else than the points it sums",
     [("""    steps.push(readOf(sprintTaskPoints(item.id)))""",
       """    steps.push(readOf(boardCardPoints(item.id)))""")]),

    ("M1460", BOARD_WALKS, BOARD_PLAN_TEST,
     "the filter's walk reads something else than the list it filters",
     [("""    readOf(FILTER_LIST),""",
       """    readOf(SPRINT_TOTAL),""")]),

    ("M1461", BOARD_WALKS, BOARD_PLAN_TEST,
     "the mover's walk reads something else than the control it names",
     [("""  const steps = [goTo(`${context.origin}${BOARD_PATH}`), readOf(moveControl(task.title))]""",
       """  const steps = [goTo(`${context.origin}${BOARD_PATH}`), readOf(boardCardPoints(task.id))]""")]),

    ("M1462", BOARD_WALKS, BOARD_PLAN_TEST,
     "the capacity's walk reads something else than the notice it asks for",
     [("""  steps.push(readOf(SPRINT_OVER_CAPACITY))""",
       """  steps.push(readOf(SPRINT_TOTAL))""")]),

    ("M1463", LEVEL_SCENARIO, BOARD_PLAN_TEST,
     "the door cannot arm the board",
     [("""    case BOARD_ID:""",
       """    case BOARD_ID_DISABLED:""")]),

    ("M1464", APP_PLANS, BOARD_PLAN_TEST,
     "the board's plan is the refusal an app without walks answers with",
     [("""  [BOARD_ID]: { builder: boardPlanBuilder },""",
       """  [BOARD_ID]: { withoutWalks: BOARD_ID },""")]),

    # --- the door, and the app the person names (D-110) ----------------------
    #
    # The app is a **parameter** of a level (D-085), and **the person names
    # it** (D-110): the door asks the **catalogue** what the name is ✅, asks
    # the **author** for **that** app ✅, asks the **app's own** schema about
    # the scenario ✅, and arms **the app the level is a level of** ✅.
    #
    # The room's **choice** is the catalogue's own public answer ✅, and it is
    # held to the **server's** table by a test ✅ — two lists, one test (D-108).

    ("M1465", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "an app nobody knows is played anyway",
     [("""    const known = requireAppKind(app)
    if (!known.ok) {""",
       """    const known = requireAppKind(app)
    if (false) {""")]),

    ("M1466", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the author is asked for the shop, and not the app the person named",
     [("""    const authored = await this.#author.author({ seed, app: known.app.id })""",
       """    const authored = await this.#author.author({ seed, app: 'shop' })""")]),

    ("M1467", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the scenario is checked as the shop's, and a board is refused",
     [("""    const appScenario = parseScenario(scenario.scenario)""",
       """    const appScenario = parseScenario({ ...(scenario.scenario as object), app: 'shop' })""")]),

    ("M1468", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the shop is armed in place of the app the level is a level of",
     [("""    const armed = await this.#arm(appScenario.scenario, worldId)""",
       """    const armed = await this.#arm(
      { ...appScenario.scenario, app: 'shop' } as unknown as Scenario,
      worldId,
    )""")]),

    ("M1469", LEVELS_ROUTE, LEVELS_ROUTE_TEST,
     "a prepare that does not say which app to play is accepted",
     [("""    const app = raw.app
    if (typeof app !== 'string' || app.trim() === '') {""",
       """    const app = raw.app
    if (false) {""")]),

    ("M1470", APP_KINDS, APP_GUARDS_TEST,
     "the catalogue says the shop cannot be played, and the walks say otherwise",
     [("""    id: SHOP_ID,
    label: SHOP_LABEL,
    playable: true,""",
       """    id: SHOP_ID,
    label: SHOP_LABEL,
    playable: false,""")]),

    # **M1471 was re-aimed, and the reason is worth keeping.**
    #
    # The mutation it used to be — *"the server's answer ignores the table"* —
    # became **vacuous** when the last app got its walks: with every app
    # playable, `filter(() => true)` and the table's own answer are **the same
    # list**, so the mutation **changed nothing** and stayed green.
    #
    # The defect it guarded is real but **conditional**: it only misbehaves in a
    # state the product is **not** in today — an app that has **no walks** — and
    # in that state the **two-lists guard** sees it ✅, because the catalogue
    # and the server's answer would disagree ✅.
    #
    # So the mutation was **re-aimed at the state itself** ✅: the table
    # forgets an app's walks ✅ while the catalogue still says the app can be
    # played ✅ — the **server's own half** of the two-lists guard ✅ — and the
    # **shop** is the app whose row had **no mutation at all** ✅ (the board's,
    # the desk's, the helpdesk's and the program's each have one ✅).
    #
    # **No test was weakened** ✅ — the guard that fires is the same one M1470
    # fires from the catalogue's half ✅.

    ("M1471", APP_PLANS, APP_GUARDS_TEST,
     "the walks are forgotten and the catalogue still says the app can be played",
     [("""  [SHOP_ID]: { builder: shopPlanBuilder },""",
       """  [SHOP_ID]: { withoutWalks: SHOP_ID },""")]),

    ("M1472", LEVEL_PANEL, LEVEL_PANEL_TEST,
     "the panel does not send the app the person chose",
     [("""        body: JSON.stringify({
          action: 'prepare',
          app,""",
       """        body: JSON.stringify({
          action: 'prepare',""")]),

    ("M1473", SHOP_APP, APP_GUARDS_TEST,
     "the shop has no name to show the person",
     [("""export const SHOP_LABEL = { en: 'Coffee shop', th: 'ร้านกาแฟ' } as const""",
       """export const SHOP_LABEL = { en: '', th: '' } as const""")]),

    # --- the desk, and its own plan (M9-T23) ---------------------------------
    #
    # The **third** app that can be played ✅ — the desk's walks are the desk's
    # ✅, the desk's refusals are the desk's ✅, and the door arms **the app the
    # level is a level of** ✅. The guards below are the ones that make that
    # true ✅ — and the **drawer** is among them ✅, because a shape that did
    # not make the bookings its own boss is about would be a boss the level
    # could never find ✅.

    ("M1474", BOOKING_WALKS, BOOKING_PLAN_TEST,
     "the desk's plan does not check that the services are the level's own",
     [("""  if (levelIds.size !== contentIds.size || [...levelIds].some((id) => !contentIds.has(id))) {""",
       """  if (false) {""")]),

    ("M1475", BOOKING_WALKS, BOOKING_PLAN_TEST,
     "the desk's plan does not check the scenario it is armed with",
     [("""  const scenario = BookingScenarioSchema.safeParse(input.scenario)
  if (!scenario.success) {""",
       """  const scenario = BookingScenarioSchema.safeParse(input.scenario)
  if (false) {""")]),

    ("M1476", BOOKING_WALKS, BOOKING_PLAN_TEST,
     "the desk's plan does not ask for the family's walk",
     [("""  const build = table[input.family]
  if (build === undefined) {""",
       """  const build = table[input.family]
  if (false) {""")]),

    ("M1477", BOOKING_WALKS, BOOKING_PLAN_TEST,
     "the desk's plan does not check the names it cannot name",
     [("""  const nameProblems = bookingNameProblems(scenario.data.services)
  if (nameProblems.length > 0) {""",
       """  const nameProblems = bookingNameProblems(scenario.data.services)
  if (false) {""")]),

    ("M1478", BOOKING_WALKS, BOOKING_PLAN_TEST,
     "the short day's walk reads something else than the lines it sums",
     [("""    steps.push(readOf(scheduleLinePrice(booking.service.id, booking.time)))""",
       """    steps.push(readOf(SCHEDULE_TOTAL))""")]),

    ("M1479", BOOKING_WALKS, BOOKING_PLAN_TEST,
     "the slot's walk reads something else than the list it filters",
     [("""    readOf(SERVICE_SLOTS),""",
       """    readOf(SCHEDULE_TOTAL),""")]),

    ("M1480", BOOKING_WALKS, BOOKING_PLAN_TEST,
     "the book control's walk reads something else than the control it names",
     [("""    readOf(bookControl(service.name)),""",
       """    readOf(SCHEDULE_TOTAL),""")]),

    ("M1481", BOOKING_WALKS, BOOKING_PLAN_TEST,
     "the silent day's walk reads something else than the notice it asks for",
     [("""    readOf(SCHEDULE_OVER_LIMIT),""",
       """    readOf(SCHEDULE_TOTAL),""")]),

    ("M1482", BOOKING_APP_KIND, BOOKING_PLAN_TEST,
     "the desk's scenario accepts a shape it does not perform",
     [("""  const shape = BOOKING_SCENARIO_SHAPES.find((candidate) => candidate === request.shape)
  if (shape === undefined) {""",
       """  const shape = BOOKING_SCENARIO_SHAPES.find((candidate) => candidate === request.shape)
  if (false) {""")]),

    ("M1483", BOOKING_APP_KIND, BOOKING_PLAN_TEST,
     "the desk's scenario accepts content that is not the desk's",
     [("""  const content = BookingLevelContentSchema.safeParse(request.content)
  if (!content.success) {""",
       """  const content = BookingLevelContentSchema.safeParse(request.content)
  if (false) {""")]),

    ("M1484", LEVEL_SCENARIO, BOOKING_PLAN_TEST,
     "the door cannot arm the desk",
     [("""    case BOOKING_ID:""",
       """    case BOOKING_ID_DISABLED:""")]),

    ("M1485", APP_PLANS, BOOKING_PLAN_TEST,
     "the desk's plan is the refusal an app without walks answers with",
     [("""  [BOOKING_ID]: { builder: bookingPlanBuilder },""",
       """  [BOOKING_ID]: { withoutWalks: BOOKING_ID },""")]),

    ("M1486", BOOKING_APP_KIND, BOOKING_PLAN_TEST,
     "the desk's shape does not make the day's bookings",
     [("""  'day-with-three-bookings': {
    count: 3,
    // **Three bookings** ✅ — the day holds three ✅, so the total has three
    // lines above it and one price to leave out ✅ (BK-01).
    takenBookings: 3,""",
       """  'day-with-three-bookings': {
    count: 3,
    // **Three bookings** ✅ — the day holds three ✅, so the total has three
    // lines above it and one price to leave out ✅ (BK-01).
    takenBookings: 0,""")]),

    ("M1487", APP_KINDS, APP_GUARDS_TEST,
     "the catalogue says the desk cannot be played, and the walks say otherwise",
     [("""    id: BOOKING_ID,
    label: BOOKING_LABEL,
    playable: true,""",
       """    id: BOOKING_ID,
    label: BOOKING_LABEL,
    playable: false,""")]),

    ("M1488", HELPDESK_WALKS, HELPDESK_PLAN_TEST,
     "the helpdesk's plan does not check that the tickets are the level's own",
     [("""  if (levelIds.size !== contentIds.size || [...levelIds].some((id) => !contentIds.has(id))) {""",
       """  if (false) {""")]),

    ("M1489", HELPDESK_WALKS, HELPDESK_PLAN_TEST,
     "the helpdesk's plan does not check the scenario it is armed with",
     [("""  const scenario = HelpdeskScenarioSchema.safeParse(input.scenario)
  if (!scenario.success) {""",
       """  const scenario = HelpdeskScenarioSchema.safeParse(input.scenario)
  if (false) {""")]),

    ("M1490", HELPDESK_WALKS, HELPDESK_PLAN_TEST,
     "the helpdesk's plan does not ask for the family's walk",
     [("""  const build = table[input.family]
  if (build === undefined) {""",
       """  const build = table[input.family]
  if (false) {""")]),

    ("M1491", HELPDESK_WALKS, HELPDESK_PLAN_TEST,
     "the helpdesk's plan does not check the tickets it cannot tell apart",
     [("""  const idProblems = helpdeskTicketProblems(scenario.data.tickets)
  if (idProblems.length > 0) {""",
       """  const idProblems = helpdeskTicketProblems(scenario.data.tickets)
  if (false) {""")]),

    ("M1492", HELPDESK_WALKS, HELPDESK_PLAN_TEST,
     "the quiet sum's walk reads something else than the groups it sums",
     [("""    steps.push(readOf(queueCount(priority)))""",
       """    steps.push(readOf(QUEUE_TOTAL))""")]),

    ("M1493", HELPDESK_WALKS, HELPDESK_PLAN_TEST,
     "the stubborn state's walk reads something else than the state it judges",
     [("""    readOf(ticketStatus(closed.id)),""",
       """    readOf(QUEUE_TOTAL),""")]),

    ("M1494", HELPDESK_WALKS, HELPDESK_PLAN_TEST,
     "the night shift's walk reads something else than the ticket it names",
     [("""    readOf(ticketCard(ticket.id)),""",
       """    readOf(QUEUE_TOTAL),""")]),

    ("M1495", HELPDESK_WALKS, HELPDESK_PLAN_TEST,
     "the wordless morning's walk reads something else than the line it asks for",
     [("""    readOf(REPORT_WAITING),""",
       """    readOf(QUEUE_TOTAL),""")]),

    ("M1496", HELPDESK_WALKS, HELPDESK_PLAN_TEST,
     "the silent desk's walk reads something else than the notice it asks for",
     [("""    readOf(QUEUE_OVER_LIMIT),""",
       """    readOf(QUEUE_TOTAL),""")]),

    ("M1497", HELPDESK_WALKS, HELPDESK_PLAN_TEST,
     "the night shift's walk takes a ticket whose customer carries the handler's name",
     [("""  const ticket = context.tickets.find((candidate) => candidate.customer !== candidate.assignee)""",
       """  const ticket = context.tickets.find(() => true)""")]),

    ("M1498", HELPDESK_APP_KIND, HELPDESK_PLAN_TEST,
     "the helpdesk's scenario accepts a shape it does not perform",
     [("""  const shape = HELPDESK_SCENARIO_SHAPES.find((candidate) => candidate === request.shape)
  if (shape === undefined) {""",
       """  const shape = HELPDESK_SCENARIO_SHAPES.find((candidate) => candidate === request.shape)
  if (false) {""")]),

    ("M1499", HELPDESK_APP_KIND, HELPDESK_PLAN_TEST,
     "the helpdesk's scenario accepts content that is not the helpdesk's",
     [("""  const content = HelpdeskLevelContentSchema.safeParse(request.content)
  if (!content.success) {""",
       """  const content = HelpdeskLevelContentSchema.safeParse(request.content)
  if (false) {""")]),

    ("M1500", LEVEL_SCENARIO, HELPDESK_PLAN_TEST,
     "the door cannot arm the helpdesk",
     [("""    case HELPDESK_ID:""",
       """    case HELPDESK_ID_DISABLED:""")]),

    ("M1501", APP_PLANS, HELPDESK_PLAN_TEST,
     "the helpdesk's plan is the refusal an app without walks answers with",
     [("""  [HELPDESK_ID]: { builder: helpdeskPlanBuilder },""",
       """  [HELPDESK_ID]: { withoutWalks: HELPDESK_ID },""")]),

    ("M1502", APP_KINDS, APP_GUARDS_TEST,
     "the catalogue says the helpdesk cannot be played, and the walks say otherwise",
     [("""    id: HELPDESK_ID,
    label: HELPDESK_LABEL,
    playable: true,""",
       """    id: HELPDESK_ID,
    label: HELPDESK_LABEL,
    playable: false,""")]),

    ("M1503", HELPDESK_APP_KIND, HELPDESK_PLAN_TEST,
     "the drawer names the handler as the customer",
     [("""      HELPDESK_PEOPLE.filter((person) => person !== assignee),""",
       """      HELPDESK_PEOPLE,""")]),

    ("M1504", LEDGER_WALKS, LEDGER_PLAN_TEST,
     "the program's plan does not check that the transactions are the level's own",
     [("""  if (levelIds.size !== contentIds.size || [...levelIds].some((id) => !contentIds.has(id))) {""",
       """  if (false) {""")]),

    ("M1505", LEDGER_WALKS, LEDGER_PLAN_TEST,
     "the program's plan does not check the scenario it is armed with",
     [("""  const scenario = LedgerScenarioSchema.safeParse(input.scenario)
  if (!scenario.success) {""",
       """  const scenario = LedgerScenarioSchema.safeParse(input.scenario)
  if (false) {""")]),

    ("M1506", LEDGER_WALKS, LEDGER_PLAN_TEST,
     "the program's plan does not ask for the family's walk",
     [("""  const build = table[input.family]
  if (build === undefined) {""",
       """  const build = table[input.family]
  if (false) {""")]),

    ("M1507", LEDGER_WALKS, LEDGER_PLAN_TEST,
     "the program's plan does not check the transactions it cannot tell apart",
     [("""  const idProblems = ledgerTransactionProblems(scenario.data.transactions)
  if (idProblems.length > 0) {""",
       """  const idProblems = ledgerTransactionProblems(scenario.data.transactions)
  if (false) {""")]),

    ("M1508", LEDGER_WALKS, LEDGER_PLAN_TEST,
     "the partial sum's walk reads something else than the lines it sums",
     [("""    steps.push(readOf(ledgerAmount(transaction.id)))""",
       """    steps.push(readOf(LEDGER_TOTAL))""")]),

    ("M1509", LEDGER_WALKS, LEDGER_PLAN_TEST,
     "the silent prompt's walk reads something else than the output it judges",
     [("""    ...typeAndRun('something it has never heard of, so it says so', 'wat'),
    readOf(LEDGER_OUTPUT),""",
       """    ...typeAndRun('something it has never heard of, so it says so', 'wat'),
    readOf(LEDGER_TOTAL),""")]),

    ("M1510", LEDGER_WALKS, LEDGER_PLAN_TEST,
     "the silent filter's walk reads something else than the output it judges",
     [("""    ...typeAndRun('one kind of movement, so it says when there is none', 'statement credit'),
    readOf(LEDGER_OUTPUT),""",
       """    ...typeAndRun('one kind of movement, so it says when there is none', 'statement credit'),
    readOf(LEDGER_TOTAL),""")]),

    ("M1511", LEDGER_WALKS, LEDGER_PLAN_TEST,
     "the quiet account's walk reads something else than the output it judges",
     [("""    ...typeAndRun('what it holds, so it warns when that is low', 'balance'),
    readOf(LEDGER_OUTPUT),""",
       """    ...typeAndRun('what it holds, so it warns when that is low', 'balance'),
    readOf(LEDGER_TOTAL),""")]),

    ("M1512", LEDGER_APP_KIND, LEDGER_PLAN_TEST,
     "the program's scenario accepts a shape it does not perform",
     [("""  const shape = LEDGER_SCENARIO_SHAPES.find((candidate) => candidate === request.shape)
  if (shape === undefined) {""",
       """  const shape = LEDGER_SCENARIO_SHAPES.find((candidate) => candidate === request.shape)
  if (false) {""")]),

    ("M1513", LEDGER_APP_KIND, LEDGER_PLAN_TEST,
     "the program's scenario accepts content that is not the program's",
     [("""  const content = LedgerLevelContentSchema.safeParse(request.content)
  if (!content.success) {""",
       """  const content = LedgerLevelContentSchema.safeParse(request.content)
  if (false) {""")]),

    ("M1514", LEVEL_SCENARIO, LEDGER_PLAN_TEST,
     "the door cannot arm the program",
     [("""    case LEDGER_ID:""",
       """    case LEDGER_ID_DISABLED:""")]),

    ("M1515", APP_PLANS, LEDGER_PLAN_TEST,
     "the program's plan is the refusal an app without walks answers with",
     [("""  [LEDGER_ID]: { builder: ledgerPlanBuilder },""",
       """  [LEDGER_ID]: { withoutWalks: LEDGER_ID },""")]),

    ("M1516", APP_KINDS, APP_GUARDS_TEST,
     "the catalogue says the program cannot be played, and the walks say otherwise",
     [("""    id: LEDGER_ID,
    label: LEDGER_LABEL,
    playable: true,""",
       """    id: LEDGER_ID,
    label: LEDGER_LABEL,
    playable: false,""")]),

    ("M1517", LEDGER_WALKS, LEDGER_PLAN_TEST,
     "the step that presses Run is not a write",
     [("""    press(TERMINAL_RUN, `run the program ${why}`),""",
       """    { action: { type: 'click', selector: TERMINAL_RUN }, risk: 'read' },""")]),

    ("M1518", LEDGER_WALKS, LEDGER_PLAN_TEST,
     "the reason repeats the text that was typed",
     [("""    press(TERMINAL_RUN, `run the program ${why}`),""",
       """    press(TERMINAL_RUN, `run the program ${why} (${command})`),""")]),

    ("M1519", LEDGER_WALKS, LEDGER_PLAN_TEST,
     "the silent filter's walk does not refuse a level that has credits",
     [("""  const credits = context.transactions.filter((transaction) => transaction.kind === 'credit')
  if (credits.length > 0) {""",
       """  const credits = context.transactions.filter((transaction) => transaction.kind === 'credit')
  if (false) {""")]),

    ("M1520", LEDGER_WALKS, LEDGER_PLAN_TEST,
     "the quiet account's walk does not refuse a balance that is fine",
     [("""  if (balance >= context.minBalance) {""",
       """  if (false) {""")]),

    ("M1521", APP_PLANS, LEVEL_PLAN_TEST,
     "the refusal an app without walks answers with names another app",
     [("""    reason: `the ${appId} has no walks yet — nothing can play a level of it yet`,""",
       """    reason: `the app has no walks yet — nothing can play a level of it yet`,""")]),

    # --- the export (M9-T26, D-114) -------------------------------------------
    #
    # The report **leaving the arena as a file** ✅ — and the file is the thing
    # that leaves ✅, so it is the place where a word could turn a check that
    # could not be judged into a check that passed ✅. The export is a **view**
    # of the report ✅, never a second builder ✅, and the route that serves it
    # asks **whose run** it is ✅ before it says anything ✅.
    #
    # The guards below are the export's own ✅ — one list ✅, nothing invented
    # ✅, nothing private ✅, a name that cannot walk out of a folder ✅ — and
    # the route's four locks ✅: the shared guard ✅, the room's door ✅, the
    # format ✅ and the caller's scope ✅.

    ("M1522", EXPORT, EXPORT_TEST,
     "the JSON does not carry the report's fields",
     [("""JSON.stringify(report, null, 2)""",
       """JSON.stringify({ runId: report.runId }, null, 2)""")]),

    ("M1523", EXPORT, EXPORT_TEST,
     "a check that could not be judged arrives as one that passed",
     [("""**${escapeCell(check.verdict)}**""",
       """**pass**""")]),

    ("M1524", EXPORT, EXPORT_TEST,
     "a run that found nothing arrives with a finding in it",
     [("""    lines.push(oneLine(field(report.statusPhrase, report.statusPhraseTh)))""",
       """    lines.push('a finding was established about the target')""")]),

    ("M1525", EXPORT, EXPORT_TEST,
     "the file name keeps the characters that could name a path",
     [("""  const cleaned = text.replace(/[^A-Za-z0-9._-]/g, '-')""",
       """  const cleaned = text""")]),

    ("M1526", EXPORT, EXPORT_TEST,
     "the export carries the family the boss belongs to",
     [("""JSON.stringify(report, null, 2)""",
       """JSON.stringify({ ...report, familyId: 'cart-total-omits-shipping' }, null, 2)""")]),

    ("M1527", EXPORT, EXPORT_TEST,
     "the Markdown does not copy the finding's classification",
     [("""oneLine(finding.classification)""",
       """'confirmed_failure'""")]),

    ("M1528", EXPORT_ROUTE, EXPORT_ROUTE_TEST,
     "the route reads the report through a scope that is not the caller's",
     [("""    const report = read(params.runId, scopeOf(caller))""",
       """    const report = read(params.runId, { personId: caller.id, includesUnowned: true })""")]),

    ("M1529", EXPORT_ROUTE, EXPORT_ROUTE_TEST,
     "the route accepts a format nobody wrote",
     [("""    if (!isExportFormat(params.format)) {""",
       """    if (false) {""")]),

    ("M1530", EXPORT_ROUTE, EXPORT_ROUTE_TEST,
     "the route answers a request that came from another site",
     [("""    if (!guard.ok) {""",
       """    if (false) {""")]),

    ("M1531", EXPORT_ROUTE, EXPORT_ROUTE_TEST,
     "the route answers a request that belongs to nobody",
     [("""      return json({ ok: false, reason: 'sign in first' }, 401)""",
       """      return json({ ok: false, reason: 'sign in first' }, 200)""")]),

    ("M1532", EXPORT_ROUTE, EXPORT_ROUTE_TEST,
     "the route serves the file as the wrong kind of file",
     [("""        'content-type': exported.contentType,""",
       """        'content-type': 'text/plain',""")]),

    # --- the item a run earned (M9-T27) ----------------------------------------
    #
    # The inventory's row says **which run unlocked the item** ✅, and the
    # report now says it ✅ — so a reader of a level's report sees **what the
    # run won** ✅. The guards below are the four that make it true ✅: the
    # report carries it ✅, the sentence is **looked up** ✅ and says a **later
    # run** ✅, the read is **scoped** ✅, and the write says what it did ✅.

    ("M1533", BUILD_REPORT, EARNED_ITEM_TEST,
     "the report does not carry the item the run earned",
     [("""    ...(earnedItem === undefined ? {} : { earnedItem }),""",
       """    ...(earnedItem === undefined ? {} : { earnedItem: undefined }),""")]),

    ("M1534", BUILD_REPORT, EARNED_ITEM_TEST,
     "the sentence about the earned item is assembled by hand",
     [("""  const sentence = earnedItemSentence({ en: known.nameEn, th: known.nameTh })""",
       """  const sentence = { en: "This run earned it.", th: "ได้รับของ" }""")]),

    ("M1535", ITEM_WORDING, EARNED_ITEM_TEST,
     "the sentence says a run, and not a later run",
     [("""  return {
    en: `This run earned ${name.en}, and it waits in the inventory for a later run.`,
    th: `รอบนี้ได้รับ${name.th} และมันรออยู่ในของที่คุณมี สำหรับรอบถัดไป`,
  }""",
       """  return `This run earned ${name}, and it waits in the inventory for a run.`""")]),

    ("M1536", READ_REPORT, EARNED_ITEM_TEST,
     "the report never asks the inventory what the run earned",
     [("""    ...(earned === undefined ? {} : { earnedItem: { id: earned.itemId } }),""",
       """    ...(earned === undefined ? {} : {}),""")]),

    ("M1537", ITEMS_REPO, EARNED_ITEM_TEST,
     "the read lets any run's row answer, whoever owns it",
     [("""      WHERE unlocked_by_run_id = ? AND ${where.sql}`,""",
       """      WHERE unlocked_by_run_id = ? OR ${where.sql}`,""")]),

    ("M1538", ITEMS_REPO, EARNED_ITEM_TEST,
     "the unlock says it saved a row it did not write",
     [("""  if (written.changes === 0) {""",
       """  if (false) {""")]),

    ("M1539", EARNED_ITEM, EARNED_ITEM_TEST,
     "the panel writes a sentence of its own about the item",
     [("""        <Bilingual en={earned.sentence} th={earned.sentenceTh} />""",
       """        This run won something.""")]),

    ("M1540", EXPORT, EXPORT_TEST,
     "the export does not carry the item the run earned",
     [("""  if (report.earnedItem !== undefined) {""",
       """  if (false) {""")]),

    ("M1541", EXPORT, EXPORT_TEST,
     "the export writes a sentence of its own about the earned item",
     [("""    lines.push(oneLine(field(report.earnedItem.sentence, report.earnedItem.sentenceTh)))""",
       """    lines.push('This run won something.')""")]),

    # --- three guards that had no mutation of their own (M9-T27) -------------
    #
    # **Found by an adversarial review** ✅ — three of the new guards were
    # **true** ✅ and **never broken** ✅, and a guard that cannot fail is not
    # a check ✅ (rule 9 ✅). Each of them now has a mutation ✅ that breaks
    # **that** guard ✅ — and the mutation ids are named in the test's own
    # comment ✅, so a reader of the test can find the proof ✅ ✅.

    ("M1542", BUILD_REPORT, EARNED_ITEM_TEST,
     "the report invents an earned item when the run earned nothing",
     [("""  const earnedItem = input.earnedItem === undefined ? undefined : buildEarnedItem(input.earnedItem)""",
       """  const earnedItem = buildEarnedItem(input.earnedItem ?? { id: 'invented' })""")]),

    ("M1543", ITEMS_REPO, EARNED_ITEM_TEST,
     "the read asks for the person's whole inventory, and not for this run's",
     [("""      WHERE unlocked_by_run_id = ? AND ${where.sql}`,""",
       """      WHERE ${where.sql}`,"""),
      ("""    [runId, ...where.params],""",
       """    [...where.params],""")]),

    ("M1544", BUILD_REPORT, EARNED_ITEM_TEST,
     "the report hides an item this build does not know",
     [("""  if (known === undefined) {
    const sentence = unknownEarnedItemSentence(earned.id)
    return {
      id: earned.id,""",
       """  if (known === undefined) {
    return {
      id: '',""")]),

    # --- two guards the adversarial review found (M9-T27's follow-up) ---------
    #
    # **Found by the review** ✅ — a review that tried to break the change ✅
    # rather than to praise it ✅ ✅ — and both were **fixed rather than left
    # alone** ✅ ✅.

    ("M1545", RUN_PAGE, EARNED_ITEM_TEST,
     "the report page does not draw the item the run earned",
     [("""import { RunEarnedItem } from '../../_components/run-earned-item'""",
       """import { RunEarnedItemUnused } from '../../_components/run-earned-item'"""),
      ("""      {report.earnedItem === undefined ? null : <RunEarnedItem earned={report.earnedItem} />}""",
       """      {report.earnedItem === undefined ? null : null}""")]),

    ("M1546", BUILD_REPORT, EARNED_ITEM_TEST,
     "the earned item shows a promise the arena will not keep",
     [("""    boundary: availability.available ? known.boundary.en : gives.en,""",
       """    boundary: known.boundary.en,""")]),

    # --- the hunt's export (M9-T28 — D-114's second half) ---------------------
    #
    # The hunt's report leaves the arena as a file ✅ — the same report the page
    # shows ✅ — and the rule it keeps is D-114's ✅: **the export says exactly
    # what the report says** ✅ ✅.

    ("M1547", CAMPAIGN_EXPORT, CAMPAIGN_EXPORT_TEST,
     "the JSON does not carry the hunt's fields",
     [("""  return `${JSON.stringify(report, null, 2)}\\n`""",
       """  return `${JSON.stringify({ id: report.id }, null, 2)}\\n`""")]),

    ("M1548", CAMPAIGN_EXPORT, CAMPAIGN_EXPORT_TEST,
     "the Markdown writes a sentence of its own",
     [("""  lines.push(`- ${oneLine(field(report.poolLeft, report.poolLeftTh))}`)""",
       """  lines.push('- The hunt was thorough.')""")]),

    ("M1549", CAMPAIGN_EXPORT, CAMPAIGN_EXPORT_TEST,
     "the export says a hunt that is not over was won",
     [("""  lines.push(`- **${label(CAMPAIGN_EXPORT_LABELS.won)}:** ${yesNo(report.won, language)}`)""",
       """  lines.push(`- **${CAMPAIGN_EXPORT_LABELS.won}:** ${CAMPAIGN_EXPORT_WORDS.yes}`)""")]),

    ("M1550", CAMPAIGN_EXPORT, CAMPAIGN_EXPORT_TEST,
     "the export says every wave found something",
     [("""  lines.push(oneLine(field(report.emptyWavesSentence, report.emptyWavesSentenceTh)))""",
       """  lines.push('Every wave found something.')""")]),

    ("M1557", CAMPAIGN_EXPORT, CAMPAIGN_EXPORT_TEST,
     "the export says no wave ran",
     [("""  lines.push(oneLine(field(report.emptyWavesSentence, report.emptyWavesSentenceTh)))""",
       """  lines.push('No wave ran, so there was nothing to find.')""")]),

    ("M1558", CAMPAIGN_EXPORT, CAMPAIGN_EXPORT_TEST,
     "the export says the boss in an order that reads backwards",
     [("""    `- **${label(CAMPAIGN_EXPORT_LABELS.boss)}:** ${report.boss.broken} ${label(CAMPAIGN_EXPORT_WORDS.of)} ${report.boss.shields} ${label(CAMPAIGN_EXPORT_WORDS.shieldsBroken)}`""",
       """    `- **${CAMPAIGN_EXPORT_LABELS.boss}:** ${report.boss.shields} ${CAMPAIGN_EXPORT_LABELS.shields} ${CAMPAIGN_EXPORT_LABELS.broken} ${report.boss.broken}`""")]),

    ("M1551", CAMPAIGN_EXPORT_ROUTE, CAMPAIGN_EXPORT_ROUTE_TEST,
     "the route answers a request that came from another site",
     [("""    if (!guard.ok) {""",
       """    if (false) {""")]),

    ("M1552", CAMPAIGN_EXPORT_ROUTE, CAMPAIGN_EXPORT_ROUTE_TEST,
     "the route answers a request that belongs to nobody",
     [("""      return json({ ok: false, reason: 'sign in first' }, 401)""",
       """      return json({ ok: false, reason: 'sign in first' }, 200)""")]),

    ("M1553", CAMPAIGN_EXPORT_ROUTE, CAMPAIGN_EXPORT_ROUTE_TEST,
     "the route accepts a format nobody wrote",
     [("""    if (!isExportFormat(params.format)) {""",
       """    if (false) {""")]),

    ("M1554", CAMPAIGN_EXPORT_ROUTE, CAMPAIGN_EXPORT_ROUTE_TEST,
     "the route reads the hunt through a scope that is not the caller's",
     [("""    const report = read(params.campaignId, scopeOf(caller))""",
       """    const report = read(params.campaignId, { personId: caller.id, includesUnowned: true })""")]),

    ("M1555", CAMPAIGN_EXPORT_ROUTE, CAMPAIGN_EXPORT_ROUTE_TEST,
     "the route serves the file as the wrong kind of file",
     [("""        'content-type': exported.contentType,""",
       """        'content-type': 'text/plain',""")]),

    ("M1556", CAMPAIGN_PAGE, CAMPAIGN_EXPORT_TEST,
     "the hunt's report page does not offer the export",
     [("""            href={`/api/campaigns/${campaignId}/export/markdown`}""",
       """            href={`/api/campaigns/${campaignId}/export/nothing`}""")]),

    # --- the inventory's screen, and the door carrying an item (M9-T29) ------
    #
    # **The screen of its own** ✅ ✅ — what a person holds ✅ ✅ ✅ — and the
    # **level's door** ✅ ✅ taking the item the person named ✅ ✅ ✅ ✅.

    ("M1559", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the level's door drops the item the person named",
     [("""      carriedItemId = equipped.itemId""",
       """      carriedItemId = undefined""")]),

    ("M1560", LEVEL_RUNS, LEVEL_RUNS_TEST,
     "the level's door accepts an item the person does not hold",
     [("""      const owned = this.#ownedItems(scope)""",
       """      const owned = this.#ownedItems(scope).concat(itemId)""")]),

    ("M1561", LEVELS_ROUTE, LEVELS_ROUTE_TEST,
     "the level's door's route drops the item the person named",
     [("""        parsed.body.itemId,""",
       """        undefined,""")]),

    ("M1562", ITEM_VIEW, ITEM_VIEW_TEST,
     "the inventory's view drops the item's name",
     [("""      name: { en: known.nameEn, th: known.nameTh },""",
       """      name: { en: known.id, th: known.id },""")]),

    ("M1563", ITEM_VIEW, ITEM_VIEW_TEST,
     "the inventory's view shows a promise the arena will not keep",
     [("""      gives: itemGives(known),""",
       """      gives: known.boundary,""")]),

    ("M1564", ITEM_VIEW, ITEM_VIEW_TEST,
     "the inventory's view hides an item this build does not know",
     [("""        name: { en: entry.itemId, th: entry.itemId },
        when: unknownHeldItemSentence(entry.itemId),""",
       """        name: { en: 'unknown', th: 'unknown' },
        when: unknownHeldItemSentence(entry.itemId),""")]),

    ("M1565", ITEM_WORDING, ITEM_VIEW_TEST,
     "the condition's words come from anywhere but the table",
     [("""  '>=': { en: '{n} or more', th: 'อย่างน้อย {n}' },""",
       """  '>=': { en: '{n}', th: '{n}' },""")]),

    ("M1566", ITEM_WORDING, ITEM_VIEW_TEST,
     "the plain conditions' words come from anywhere but the table",
     [("""  afterAFailedAction: { en: 'an action failed', th: 'มีการกระทำหนึ่งครั้งที่ล้มเหลว' },""",
       """  afterAFailedAction: { en: 'something happened', th: 'มีอะไรบางอย่างเกิดขึ้น' },""")]),

    ("M1567", INVENTORY_PAGE, INVENTORY_SCREEN_TEST,
     "the inventory's page does not read the person's own rows",
     [("""  const owned = listOwnedItems(arenaDatabase(), scope)""",
       """  const owned: ReturnType<typeof listOwnedItems> = []""")]),

    ("M1568", PROXY, INVENTORY_SCREEN_TEST,
     "the inventory's page is not behind the room's door",
     [("""    '/inventory',""",
       """    '/inventory-not-a-page',""")]),

    ("M1569", LEVEL_PAGE, INVENTORY_SCREEN_TEST,
     "the level's door does not offer the items the person holds",
     [("""      <LevelPanel carryable={carryable} language={language} />""",
       """      <LevelPanel carryable={[]} language={language} />""")]),

    ("M1570", LEVEL_PANEL, INVENTORY_SCREEN_TEST,
     "the level's door does not send the item the person picked",
     [("""          ...(itemId === '' ? {} : { itemId }),""",
       """          ...(itemId === '' ? {} : {}),""")]),

    ("M1571", LEVEL_PANEL, INVENTORY_SCREEN_TEST,
     "the level's door does not show what the plan carries",
     [("""                  values={{ name: phase.prepared.item.name }}""",
       """                  values={{ name: phase.prepared.item.id }}""")]),

    # --- the hunt's report: what the waves earned (M9-T30) ------------------
    #
    # **The rows decide** ✅ ✅ ✅ — the PM's answer ✅ ✅ ✅ ✅ — and the guards
    # below hold that answer in place ✅ ✅ ✅ ✅: the list is **the rows'** ✅
    # ✅ ✅, the name is **looked up** ✅ ✅ ✅, another hunt's wave is not this
    # hunt's ✅ ✅ ✅, the sentence is **true in every state** ✅ ✅ ✅ ✅, the
    # export carries the section ✅ ✅ ✅, and the page shows it ✅ ✅ ✅ ✅.
    ("M1572", CAMPAIGN_REPORT, CAMPAIGN_EARNED_TEST,
     "the report drops what the waves earned",
     [("""  const earned: CampaignEarned[] = (input.items ?? [])
    .filter((fact) => waveRunIds.has(fact.runId))""",
       """  const earned: CampaignEarned[] = (input.items ?? [])
    .filter(() => false)""")]),

    ("M1573", CAMPAIGN_REPORT, CAMPAIGN_EARNED_TEST,
     "the report hides an item this build does not know",
     [("""        name: known === undefined ? fact.itemId : known.nameEn,""",
       """        name: known === undefined ? 'unknown' : known.nameEn,""")]),

    ("M1574", CAMPAIGN_REPORT, CAMPAIGN_EARNED_TEST,
     "the report counts another hunt's wave",
     [("""    .filter((fact) => waveRunIds.has(fact.runId))""",
       """    .filter(() => true)""")]),

    ("M1575", CAMPAIGN_REPORT, CAMPAIGN_EARNED_TEST,
     "the report's sentence is hard-coded to one state",
     [("""  const earnedSentence =
    wavesThatEarned === 0
      ? EARNED_SENTENCES.none
      : wavesThatEarned === state.waves.length
        ? EARNED_SENTENCES.every
        : EARNED_SENTENCES.some""",
       """  const earnedSentence = EARNED_SENTENCES.none""")]),

    ("M1576", CAMPAIGN_EXPORT, CAMPAIGN_EXPORT_TEST,
     "the export drops the section that says what the waves earned",
     [("""  lines.push(`## ${label(CAMPAIGN_EXPORT_LABELS.earned)}`)""",
       """  lines.push(`## ${CAMPAIGN_EXPORT_LABELS.findings}`)""")]),

    ("M1577", CAMPAIGN_REPORT, CAMPAIGN_EXPORT_TEST,
     "the report drops the item's id",
     [("""        itemId: fact.itemId,""",
       """        itemId: '',""")]),

    ("M1578", CAMPAIGN_EXPORT, CAMPAIGN_EXPORT_TEST,
     "the export writes another report's sentence under the earned items",
     [("""  lines.push(oneLine(field(report.earnedSentence, report.earnedSentenceTh)))""",
       """  lines.push(oneLine(report.emptyWavesSentence))""")]),

    ("M1579", CAMPAIGN_PAGE, CAMPAIGN_EXPORT_TEST,
     "the page does not show what the waves earned",
     [("""          {report.earned.map((earned) => (""",
       """          {report.emptyWaves.map((earned) => (""")]),

    # --- the proof's own command names every file it writes ------------------
    #
    # **Found for real on 2026-11-19** ✅ — the M9 proof ✅ ✅ names **most** of
    # its files through constants ✅ ✅ ✅, and the standing guard ✅ ✅
    # understood **only the literal spelling** ✅ ✅ ✅ — so it saw **none** of
    # them ✅ ✅ ✅, and the guard's own drift ✅ ✅ (thirteen files ✅ ✅ ✅) went
    # unnoticed ✅ ✅ ✅ ✅ ✅. The reader was fixed ✅ ✅ ✅, the list was brought
    # up to date ✅ ✅ ✅ — and this mutation holds it there ✅ ✅ ✅ ✅.
    ("M1580", "tools/proofs/m9-mutation-proof.py",
     "tests/unit/proof-scripts.test.ts",
     "the proof's own command stops naming a file its mutations write",
     [("""        src/domain/campaign/campaign-report.ts \\
""",
       "")]),

]

# **The state a run earned is decided in `proof_rules`, once.** The markers
# that tell a failed *test* from a file that never ran are not written here
# again: four scripts that each read a non-zero exit as "the guard went red"
# is how six mutations were once recorded as proved that had proved nothing
# (found on 2026-11-12, on the level's door — M9-T10).


def target_of(path):
    """Where a file lives inside the worktree."""
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    A real `git worktree`, so the checkout is never touched. The temporary
    directory lives outside the repository, so nothing this script does shows
    up in `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-m9-mutation-proof-")
    path = os.path.join(root, "worktree")
    subprocess.run(
        ["git", "worktree", "add", "--detach", path, "HEAD"],
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    )
    # The worktree has no `node_modules` of its own and the tests need one. A
    # symlink is enough, and it costs nothing.
    os.symlink(os.path.join(MAIN, "node_modules"), os.path.join(path, "node_modules"))
    return root, path


def copy_untracked(paths):
    """Copy the files the repository has never heard of into the worktree.

    `git diff` cannot carry an untracked file, and the whole of the rogue
    domain is untracked — so without this the worktree would not contain the
    thing being proved.
    """
    listed = subprocess.run(
        ["git", "ls-files", "--others", "--exclude-standard", "--"] + paths,
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    ).stdout.split("\n")
    copied = []
    for relative in [line.strip() for line in listed if line.strip()]:
        source = os.path.join(MAIN, relative)
        if os.path.isdir(source):
            continue
        destination = target_of(relative)
        os.makedirs(os.path.dirname(destination), exist_ok=True)
        shutil.copy2(source, destination)
        copied.append(relative)
    return copied


def carry_the_working_tree(paths):
    """Put the main checkout's uncommitted work into the worktree.

    Tracked changes arrive as a patch and are applied; untracked files are
    copied. When the change is committed both steps are no-ops.

    **The patch is taken against `HEAD`, and not against the index.** The
    worktree this proof makes is a worktree of `HEAD`, so the patch it can
    apply is the one from `HEAD` to the working tree. A plain `git diff` is
    the difference between the **index** and the working tree — and the index
    of a shared checkout is not always `HEAD`: another session may have
    staged work that is not committed yet, and then the patch names lines
    that `HEAD` does not have, and `git apply` refuses it. That was found
    for real on 2026-11-11, and the fix is the diff the proof always meant:
    `git diff HEAD`.

    **The whole tree travels, and not only the files the proof names.** A test
    file imports what it imports: `tests/unit/levels-route.test.ts` reaches
    `@/app/api/levels/route`, and that route reaches
    `@/runner/orchestrator/arena-persistence`, which gained
    `saveLevelToArenaDatabase` — and no mutation names that file. Carrying
    only the named files left the worktree without it, and the missing
    function made the test file fail to **collect**: a **broken** proof that
    reads like a red one, because the file failed to load and the proof
    counted the failure as a proved guard. It was found for real on
    2026-11-12, on the level's door (M9-T10), and the fix is the one the M8
    proof had already made: **the whole tree travels**. The list of files the
    proof may **write** is a different thing from the tree it must **see**,
    and only the first is a command-line argument.

    **The patch is a binary one** (`--binary`) ✅ — a **picture** is a file
    too ✅ ✅, and a plain `git diff` writes a binary change as *"cannot
    apply binary patch"* ✅ ✅, which stops the **whole proof** ✅ ✅ ✅. Found
    for real on 2026-11-19 ✅ ✅, when the room's fresh screenshots reached
    the tree ✅ ✅ ✅ (M10-T1 ✅ ✅ ✅).
    """
    patch = subprocess.run(
        ["git", "diff", "HEAD", "--binary"],
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    carried = False
    if patch.strip() != "":
        result = subprocess.run(
            ["git", "apply", "-"],
            cwd=WORKTREE,
            input=patch,
            capture_output=True,
            text=True,
        )
        if result.returncode != 0:
            raise RuntimeError(
                f"the working tree's diff did not apply to the worktree:\n{result.stderr}"
            )
        carried = True
    copied = copy_untracked(["."])
    return carried, copied


def drop_worktree(root, path):
    """Remove the worktree this script made, and the directory holding it.

    **The directory is removed only if it is empty.** `os.rmdir` refuses to
    remove a directory that still holds anything, so this step cannot delete
    a file it did not create.
    """
    subprocess.run(
        ["git", "worktree", "remove", "--force", path],
        cwd=MAIN,
        check=False,
        capture_output=True,
        text=True,
    )
    try:
        os.rmdir(root)
    except OSError:
        # Something is still in it — leave it alone rather than delete it.
        pass


def apply(mutation):
    """Break one guard, in the worktree.

    **The rule that decides whether a mutation can be applied lives in
    `proof_rules`** — the same one the pre-flight asks — so the proof can
    never report a mutation as applied when it was not.
    """
    _, path, _, _, edits = mutation
    source = PRISTINE[path].decode("utf-8")
    try:
        broken = edit_source(source, edits)
    except ValueError as error:
        raise RuntimeError(str(error)) from error
    with open(target_of(path), "w", encoding="utf-8") as handle:
        handle.write(broken)


def restore(path):
    """Put a file back exactly as it was."""
    with open(target_of(path), "wb") as handle:
        handle.write(PRISTINE[path])


def run(test_file):
    """Run one test file inside the worktree."""
    command = [
        "node",
        os.path.join(WORKTREE, "node_modules", "vitest", "vitest.mjs"),
        "run",
        test_file,
    ]
    result = subprocess.run(
        command,
        cwd=WORKTREE,
        capture_output=True,
        text=True,
        timeout=900,
    )
    return result.returncode, result.stdout + result.stderr


def preflight():
    """Is this proof still live? 0 when it is, and the stale code when it is not.

    **Nothing is run.** The question is whether every mutation could still be
    applied to the checkout the proof would run against.
    """
    stale = stale_anchors(MUTATIONS, MAIN)
    if stale:
        return report_stale(stale)
    print("=== PREFLIGHT ===")
    print(f"mutations: {len(MUTATIONS)}")
    print("every anchor is live — the proof can be applied.")
    return EXIT_ALL_RED


def verdict_of(path):
    """The exit code the results in this file earned.

    **The same function a run uses** — `report` — fed a results file instead
    of a fresh run.
    """
    with open(path, encoding="utf-8") as handle:
        results = json.load(handle)
    return report(results)


def normalise(paths):
    """The files this proof may write, as paths **inside the checkout**.

    A person may name a file by its absolute path or by its path inside the
    repository — and the proof compares the names it was given with the names
    its mutations carry, so the two have to be in the same shape.
    """
    normalised = []
    for path in paths:
        if os.path.isabs(path):
            try:
                inside = os.path.relpath(path, MAIN)
            except ValueError:
                inside = path
            if not inside.startswith(".."):
                path = inside
        normalised.append(path.replace(os.sep, "/"))
    return normalised


def main():
    global PRISTINE, WORKTREE

    # **The two modes that answer a question without running anything.**
    arguments = sys.argv[1:]
    if arguments and arguments[0] == "--verdict":
        if len(arguments) < 2:
            raise SystemExit("--verdict needs the file the results were written to")
        raise SystemExit(verdict_of(arguments[1]))
    if arguments and arguments[0] == "--preflight":
        raise SystemExit(preflight())

    # The files this proof may write are named on the command line.
    allowed = normalise([part for part in arguments if not part.startswith("--")])
    if not allowed:
        raise SystemExit("name the files this proof may write")

    # **The proof must be live before it runs.** A mutation that names code
    # that has moved would report a number that reads like a result while
    # proving nothing — so the proof refuses, and says which mutation went
    # stale and in which file.
    stale = stale_anchors(MUTATIONS, MAIN)
    if stale:
        raise SystemExit(report_stale(stale))

    root, worktree = make_worktree()
    WORKTREE = worktree

    code = EXIT_ALL_RED
    cut_short = False
    try:
        code = run_proof(allowed)
    except BrokenPipeError:
        # **The output pipe closed — the run was cut short.** This was found
        # for real on 2026-11-06: the proof was run with its output piped
        # into `head`, the pipe closed after a few lines, and the run died
        # half way through. The results file was then read by the next
        # person — and it was the **previous** run's file, a full set of
        # numbers describing a run that had not happened.
        #
        # So the pipe is caught here, the run ends with a message on stderr
        # (which is usually still open), and the exit code says the proof
        # was not satisfied.
        sys.stderr.write("\n=== THE RUN WAS CUT SHORT ===\n")
        sys.stderr.write(
            "The output pipe closed while the proof was running, so the run "
            "did not finish.\n"
        )
        sys.stderr.write(
            "**Nothing is proved.** Re-run the proof without piping its "
            "output into something that closes early.\n"
        )
        # **The interpreter's own final flush would fail on the same broken
        # pipe**, and Python turns that into exit code 120 — a number that
        # says "something went wrong" but not what. The code the run earned
        # is the one that matters, so stdout is put out of the way first.
        try:
            devnull = os.open(os.devnull, os.O_WRONLY)
            os.dup2(devnull, sys.stdout.fileno())
        except OSError:
            pass
        code = EXIT_NOT_PROVED
        cut_short = True
    finally:
        if os.environ.get("PROOF_KEEP") == "1":
            # **The worktree is kept, and its path is printed.** A person can
            # then look at what the mutation broke, and the removal is a
            # decision rather than a side effect.
            try:
                print(f"the worktree was kept: {worktree}", flush=True)
            except BrokenPipeError:
                sys.stderr.write(f"the worktree was kept: {worktree}\n")
        else:
            drop_worktree(root, worktree)

    if cut_short:
        # **The exit code is the code the run earned, and nothing else.**
        # Python turns a failed final flush of a broken stdout into exit code
        # **120** — a number that says "something went wrong" but not what, and
        # a number no caller was told to expect. So the run leaves through
        # `os._exit`, which flushes nothing: the message is already on stderr,
        # and the code the caller reads is `EXIT_NOT_PROVED` (1).
        sys.stderr.flush()
        os._exit(code)

    raise SystemExit(code)


def run_proof(allowed):
    carried, copied = carry_the_working_tree(allowed)
    print(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted diff" if carried else " (the change is committed)"),
        flush=True,
    )
    if copied:
        print(f"untracked files carried over: {len(copied)}", flush=True)

    for path in allowed:
        if os.path.isdir(target_of(path)):
            continue
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # **The results file is cleared before the run starts.** A file left over
    # from an earlier run must never be read as this run's result — that is
    # how a run that was cut short came to look like a run that had passed.
    out = os.environ.get("PROOF_OUT")
    if out:
        clear_results(out)

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=M901 python3 tools/proofs/m9-mutation-proof.py <files>
    only = [part for part in os.environ.get("ONLY", "").split(",") if part.strip()]

    for mutation in MUTATIONS:
        mid, path, test_file, what, _ = mutation
        if only and mid not in only:
            continue
        if path not in allowed:
            print(f"{mid} REFUSED: {path} is not on the list of files this proof may write")
            results.append({"id": mid, "state": "REFUSED", "what": what, "failed": []})
            continue
        try:
            apply(mutation)
        except RuntimeError as error:
            print(f"{mid} ANCHOR: {error}", flush=True)
            results.append({"id": mid, "state": "ANCHOR", "what": what, "failed": []})
            restore(path)
            continue

        code, output = run(test_file)
        restore(path)

        if os.environ.get("PROOF_VERBOSE") == "1":
            print("--- the output of the test run ---", flush=True)
            print(output, flush=True)
            print("--- end of the output ---", flush=True)

        # **One rule, asked of every run.** The state a run earned is decided
        # in `proof_rules`: a file that could not be **collected** is a broken
        # proof, not a guard that went red, and a non-zero exit on its own
        # proves nothing.
        state = classify_run(code, output)
        names = failed_names(output)
        results.append({"id": mid, "state": state, "what": what, "failed": names[:4]})
        # **Written before the line is printed**, so an interrupted run leaves
        # a file that says how far it got — even when the pipe closed on the
        # very line that would have told the reader.
        if out:
            write_results(out, results)

        print(f"{mid} {state} {what}", flush=True)
        for name in names[:3]:
            print(f"      - {name}", flush=True)

    return report(results)


if __name__ == "__main__":
    main()
