#!/usr/bin/env python3
"""The rule-9 mutation proof for the item category (M9-T13, D-073).

The item category is the sixth piece of the roguelike's metagame: one item is
equipped for a run, it gives its benefit **only when its condition holds**,
and the report says whether it fired and why. D-073 §3 puts three rules on it,
and each one is a guard somewhere in the code:

- **an item that does not fire says so** — the report carries a line about an
  item that did not fire, and the line says why;
- **an item never changes what a check is** — it never turns a value into a
  rule, and it never removes a finding;
- **the item is the server's** — the browser names it by its id, and the row
  carries what happened.

This script is the proof. Each mutation breaks one guard on purpose, and the
proof is that the guard named for it goes RED. A mutation that stays GREEN is
a guard no test could fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/item-mutation-proof.py

**How it works.** The proof makes its own **copy** of the working tree in a
temporary directory — a copy, not the checkout — and runs the guard there.
The copy is made *after* the last edit to any file the proof may mutate, and
it is checked against the working tree before the run, so the number belongs
to the tree a reader would get.

Three guards the script keeps on itself:

- **It writes only inside its own copy**, and only to the files named in
  `MUTATIONS`. The checkout it was run from is never written to, at all.
- **It restores each file from the bytes it read at the start**, so no two
  mutations can land on each other and the file goes back exactly as it was.
- **It proves the copy is green before it breaks anything.** A red run means
  the mutation did it, not the copy.

The copy needs a real `node_modules` rather than a symlink: Turbopack resolves
`next/package.json` only inside the workspace root and answers *"files outside
of the workspace root are not compiled"* when it is a symlink.

**What the mutations cover**

- **M2020–M2043** — the catalogue, the condition language, the effect
  language, the wording, the report's item line, the row, and the panel.
- **M2044–M2048** — the last five: the item module reaching for the
  verification layer, an item built with a condition nobody could read, an
  item carrying a finding away, a boundary that is only one language, and a
  refusal that does not say what is wrong.
- **M2049–M2065** — **the inventory** (M9-T14): an item a person has not
  earned still being carried, a run that filed nothing still earning, an item
  nobody wrote still being carried, nobody holding an item, a second run
  rewriting which run earned it, the inventory not narrowing to its owner, a
  level's boss found whatever its owner, the item falling out of the plan's
  digest, the plan not carrying the equipped item, the arena carrying an item
  the inventory refused, the equip asked with nobody's scope, a prepare that
  may carry an item of its own making, a request that may name an item that is
  not a name, the scanner forgetting the item catalogue's private half, the
  unlock reading the boss with nobody's scope, the line the item stays inside
  not shown to the person who approves the run, and the gift showing the
  boundary instead.
- **M2087** — **the item's two languages naming different things** ✅ ✅: the
  guard that holds them to the same thing ✅ ✅ (added 2026-11-21 ✅ ✅ — the
  two sentences were **not** identical ✅ ✅, they were **about different
  things** ✅ ✅ ⚠️ ✅, and the guard that only asked *"is the Thai the
  English?"* ✅ ✅ could not see it ✅ ✅ ⚠️ ✅).

**Eight of the M2020s followed the code to its new home.** The item catalogue
was **split in two** for M9-T14 (the public face and the private half), so the
mutations that broke the item's own words and its judgement were re-aimed at
`public-item.ts`, where that code now lives, and the one that broke the family
link was re-aimed at `catalogue.ts`. A mutation that names a file that no
longer holds the code would have stopped the proof with *"the text to break
was not found"* — which is the proof refusing to lie, not the proof passing.

**One mutation stayed green the first time, and it was a finding.**
**M2045** emptied the *reason* inside the schema's refusal message, and the
suite was still green — the guard held the refusal but not the reason. The
test was **added** (the reason is now named, one problem at a time), not
weakened, and **M2048** was added beside it so the reason itself cannot be
emptied without the suite noticing.

**A gap the item's split opened, and it was closed.** The **lint rule**
already refused a client that imported the item catalogue's private half —
but the *scanner* (`src/domain/rogue/private-face.ts`), which is the half that
can be **proved** to fail, knew only about the fault grammar. So the family
ids could have reached the browser with only the editor to say no. The
scanner now knows the item's private half too, and **M2062** breaks that to
show it can go red.

**The one guard with no e2e.** The report's item panel is proved by a unit
test that renders the component, and **not** by an e2e — because no run
carries an item yet (the item is equipped with the plan's digest, which is
M9-T10–T12's business), and a run written into the database behind the app's
back would be a record nobody produced.

**The files this proof may write**

    src/app/_components/run-item.tsx
    src/app/api/runs/route.ts
    src/app/arena/[missionId]/run-panel.tsx
    src/db/repositories/items.ts
    src/db/repositories/levels.ts
    src/db/repositories/runs.ts
    src/domain/campaign/campaign.ts
    src/domain/plans/plan-view.ts
    src/domain/plans/plan.ts
    src/domain/reports/build-report.ts
    src/domain/rogue/after-run.ts
    src/domain/rogue/item/catalogue.ts
    src/domain/rogue/item/condition.ts
    src/domain/rogue/item/effect-ledger.ts
    src/domain/rogue/item/effect.ts
    src/domain/rogue/item/facts.ts
    src/domain/rogue/item/inventory.ts
    src/domain/rogue/item/public-item.ts
    src/domain/rogue/item/wording.ts
    src/domain/rogue/private-face.ts
    src/domain/runs/budget.ts
    src/domain/verification/verifier.ts
    src/runner/orchestrator/arena-runs.ts
    src/runner/orchestrator/item-unlock.ts
    src/runner/orchestrator/lead-market.ts
    src/runner/orchestrator/persist-run.ts
    src/runner/plan/plan-runner.ts
"""

import json
import os
import shutil
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from proof_rules import (  # noqa: E402
    EXIT_ALL_RED,
    report,
    report_stale,
    stale_anchors,
    write_results,
)

# The checkout this proof would run against. **The environment may name it
# instead**, so that a copy of this script can be run against another
# checkout — which is how the standing guard
# (`tests/unit/proof-scripts.test.ts`) proves that the rules below can fail,
# without moving anything in the real one.
MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..")
)
COPY = "/tmp/bba-item-proof"

# The files this proof may write. A mutation that names another file is
# refused before anything runs.
ALLOWED = {
    "src/domain/rogue/item/catalogue.ts",
    "src/domain/rogue/item/public-item.ts",
    "src/domain/rogue/item/inventory.ts",
    "src/domain/rogue/item/condition.ts",
    "src/domain/rogue/item/effect.ts",
    "src/domain/rogue/item/effect-ledger.ts",
    "src/domain/rogue/item/facts.ts",
    "src/domain/rogue/item/wording.ts",
    "src/domain/rogue/after-run.ts",
    "src/domain/rogue/private-face.ts",
    "src/domain/reports/build-report.ts",
    "src/domain/plans/plan.ts",
    "src/domain/plans/plan-view.ts",
    "src/domain/runs/budget.ts",
    "src/domain/campaign/campaign.ts",
    "src/domain/verification/verifier.ts",
    "src/db/repositories/runs.ts",
    "src/db/repositories/items.ts",
    "src/db/repositories/levels.ts",
    "src/runner/orchestrator/arena-runs.ts",
    "src/runner/orchestrator/item-unlock.ts",
    "src/runner/orchestrator/lead-market.ts",
    "src/runner/orchestrator/persist-run.ts",
    "src/runner/plan/plan-runner.ts",
    "src/app/api/runs/route.ts",
    "src/app/_components/run-item.tsx",
    "src/app/arena/[missionId]/run-panel.tsx",
}

# The unit guards: the item's own rules, the inventory's own rules, the door
# that carries the item's name, the scanner that keeps the private half
# private, and the item's **effects in the run** (M9-T15).
UNIT_CHECK = [
    "tests/unit/rogue-item.test.ts",
    "tests/unit/rogue-inventory.test.ts",
    "tests/unit/rogue-item-effects.test.ts",
    "tests/unit/runs-route.test.ts",
    "tests/unit/rogue-fault-grammar.test.ts",
]

# Each mutation breaks one guard on purpose, and names the guard that must go
# red because of it. The id is the id the log and the decision cite.
MUTATIONS = [
    (
        "M2020",
        "src/domain/rogue/item/public-item.ts",
        "    id: 'source-lens',",
        "    id: 'accountants-eye',",
        "two items share an id, so the catalogue names one thing twice",
        "gives every item its own id",
    ),
    (
        "M2021",
        "src/domain/rogue/item/catalogue.ts",
        "  'second-attempt': 'oversell-ignores-stock',",
        "  'second-attempt': 'oversell-ignores-the-stock',",
        "an item names a family the grammar does not know",
        "names a family the grammar knows",
    ),
    (
        "M2022",
        "src/domain/rogue/item/public-item.ts",
        "      en: `It gives one more ${GAME_WORDS.clue.en} about where the level is, and it never names the boss’s symptom.`,",
        "      en: `It gives one more ${GAME_WORDS.clue.en} about where the level is, and it names the boss’s symptom.`,",
        "the boundary promises the opposite of what it promises",
        "carries the boundary beside the sentence",
    ),
    (
        "M2023",
        "src/domain/rogue/item/public-item.ts",
        "  if (!outcome.holds) {",
        "  if (false) {",
        "the item fires whatever the run did",
        "does not fire the accountant’s eye when something was already found",
    ),
    (
        "M2024",
        "src/domain/rogue/item/public-item.ts",
        "  const availability = effectAvailability(item.effect)\n  if (!availability.available) {",
        "  const availability = effectAvailability(item.effect)\n  if (false) {",
        "the effect’s refusal is not judged, so a bound change can be used",
        "does not fire the purse even on a hard level",
    ),
    (
        "M2025",
        "src/domain/rogue/item/condition.ts",
        "      if (condition.op === '>=' && condition.n === 0) return 'always'",
        "      if (condition.op === '>=' && condition.n === 0) return 'never'",
        "a condition that always holds is called one that never holds",
        "refuses a condition that always holds",
    ),
    (
        "M2026",
        "src/domain/rogue/item/condition.ts",
        "      if (condition.op === '<' && condition.n === 0) return 'never'",
        "      if (condition.op === '<' && condition.n === 0) return 'always'",
        "a condition that can never hold is called one that always holds",
        "refuses a condition that can never hold",
    ),
    (
        "M2027",
        "src/domain/rogue/item/condition.ts",
        "  if (namesTheOpening && countsTheActions) return { kind: 'twoSpellings' }",
        "  if (false && namesTheOpening && countsTheActions) return { kind: 'twoSpellings' }",
        "the opening and the count may both be asked for",
        "refuses the opening and the count together",
    ),
    (
        "M2028",
        "src/domain/rogue/item/condition.ts",
        "    if (seen.has(condition.kind)) {",
        "    if (false && seen.has(condition.kind)) {",
        "two conditions of the same kind may both be asked for",
        "refuses two conditions of the same kind",
    ),
    (
        "M2029",
        "src/domain/rogue/item/condition.ts",
        "    case 'afterAFailedAction':\n      return facts.hasFailedAction\n    case 'runBlocked':\n      return facts.isBlocked",
        "    case 'afterAFailedAction':\n      return !facts.hasFailedAction\n    case 'runBlocked':\n      return facts.isBlocked",
        "the failed-action flag is read backwards",
        "fires the second attempt after something has gone wrong",
    ),
    (
        "M2030",
        "src/domain/rogue/item/condition.ts",
        "    case 'firstNActions':\n      return facts.actionsUsed < condition.n",
        "    case 'firstNActions':\n      return facts.actionsUsed <= condition.n",
        "the opening includes the action that ends it",
        "fires the source lens only in the opening",
    ),
    (
        "M2031",
        "src/domain/rogue/item/condition.ts",
        "  if (conditions.length === 0) return { kind: 'empty' }",
        "  if (conditions.length === 0) return undefined",
        "a condition list with nothing in it is accepted",
        "refuses a list with nothing in it",
    ),
    (
        "M2032",
        "src/domain/rogue/item/effect.ts",
        "      count: z.number().int().positive(),",
        "      count: z.number().int(),",
        "an effect may count nothing",
        "refuses an effect with no amount",
    ),
    (
        "M2033",
        "src/domain/rogue/item/effect.ts",
        "  extraActions: { kind: 'boundChangeNeedsApproval', effectKind: 'extraActions' },",
        "  // the bound change was never refused",
        "the bound change is no longer refused, so the purse may be used",
        "refuses the effect that changes a bound",
    ),
    (
        "M2034",
        "src/domain/rogue/item/wording.ts",
        "    en: phrase.many.replace('{n}', String(count)),",
        "    en: phrase.many.replace('{n}', '1')",
        "the amount is always one, whatever the row holds",
        "takes the amount from the row, not from the catalogue",
    ),
    (
        "M2035",
        "src/domain/rogue/item/wording.ts",
        "    en: 'it would change the run’s action budget, and that bound is the PM’s word to give',",
        "    en: 'it would change the run’s action budget',",
        "the refusal no longer says whose word the bound is",
        "says the bound change is the PM’s word, for the purse",
    ),
    (
        "M2036",
        "src/domain/rogue/item/wording.ts",
        "    en: `${name.en} did not fire: its condition was not met.`,",
        "    en: `${name.en} fired.`,",
        "an item that did not fire says it fired",
        "says so when the item did not fire, and why",
    ),
    (
        "M2037",
        "src/domain/reports/build-report.ts",
        "  if (run.itemId === undefined) return undefined",
        "  if (run.itemId === undefined) return { id: 'none', name: 'none', fired: false, sentence: 'No item.' }",
        "a run that carried no item is shown as carrying one",
        "has no item line for a run that carried no item",
    ),
    (
        "M2038",
        "src/domain/reports/build-report.ts",
        "  if (run.itemEffect === undefined) {",
        "  if (run.itemEffect === undefined && false) {",
        "a run whose item did not fire is shown as one that did",
        "says so when the item did not fire, and why",
    ),
    (
        "M2039",
        "src/domain/reports/build-report.ts",
        """      id: run.itemId,
      name: run.itemId,
      nameTh: run.itemId,
      fired: false,
      sentence: capitalise(sentence.en),""",
        """      id: run.itemId,
      name: run.itemId,
      nameTh: run.itemId,
      fired: false,
      sentence: '',""",
        "an item this build does not know is hidden",
        "shows an item this build does not know, rather than hiding it",
    ),
    (
        "M2040",
        "src/domain/reports/build-report.ts",
        "  if (!isEffectKind(run.itemEffect)) {",
        "  if (false) {",
        "an effect this build does not know is shown as one it does",
        "shows an effect this build does not know, rather than hiding it",
    ),
    (
        "M2041",
        "src/domain/reports/build-report.ts",
        "  const boundary = known.boundary.en",
        "  const boundary = ''",
        "the item’s boundary is not carried to the reader",
        "carries the boundary beside the sentence",
    ),
    (
        "M2042",
        "src/db/repositories/runs.ts",
        "    ...(row.item_id === null ? {} : { itemId: row.item_id }),",
        "    ...(row.item_id === null ? {} : {}),",
        "the row’s item is not read back",
        "reads the item back out of the run’s row",
    ),
    (
        "M2043",
        "src/app/_components/run-item.tsx",
        "        <Bilingual en={item.sentence} th={item.sentenceTh} />",
        "        {''}",
        "the panel writes its own words instead of the builder’s",
        "renders the builder’s sentence and the boundary",
    ),
    (
        "M2044",
        "src/domain/rogue/item/catalogue.ts",
        "import { z } from 'zod'",
        "import { z } from 'zod'\nimport { classifyStoredCheck } from '@/domain/verification/result-classification'",
        "the item module reaches into the verification layer",
        "reaches for nothing in the verification layer",
    ),
    (
        "M2045",
        "src/domain/rogue/item/public-item.ts",
        "    message: `the condition cannot be read: ${describeProblem(problem)}`,",
        "    message: 'the condition cannot be read',",
        "an item is built with a condition nobody could read",
        "refuses to build an item whose condition cannot be read",
    ),
    (
        "M2046",
        "src/domain/reports/build-report.ts",
        "  const finding = strongest === undefined ? undefined : buildFinding(strongest, input.review)",
        "  const finding = strongest === undefined || run.itemId !== undefined ? undefined : buildFinding(strongest, input.review)",
        "carrying an item takes the finding away",
        "classifies a run with an item exactly as the same run without one",
    ),
    (
        "M2047",
        "src/domain/rogue/item/public-item.ts",
        "      th: `ให้${GAME_WORDS.clue.th}เพิ่มอีกหนึ่งเรื่องว่าอยู่ตรงไหน และไม่บอกอาการของบอสเด็ดขาด`,",
        "      th: `It gives one more ${GAME_WORDS.clue.en} about where the level is, and it never names the boss’s symptom.`,",
        "the item says its boundary in English twice",
        "speaks two languages — the Thai is not the English",
    ),
    (
        "M2048",
        "src/domain/rogue/item/public-item.ts",
        "      return 'a condition list with nothing in it is not a condition'",
        "      return 'the condition list is empty'",
        "the refusal says something else instead of what is wrong",
        "says which problem stopped the item",
    ),

    # ------------------------------------------------------------------
    # **M2049–M2063 — the inventory (M9-T14).**
    #
    # The row says three things and each one is a guard somewhere:
    # an item is unlocked by a run that filed a finding, one item is equipped
    # for a run, and the server keeps it while the browser names it by id.
    # The item is also inside the plan's digest, and the private half of the
    # catalogue stays private.
    # ------------------------------------------------------------------
    (
        "M2049",
        "src/domain/rogue/item/inventory.ts",
        "  if (!ownedItemIds.includes(itemId)) {",
        "  if (false) {",
        "an item the person has not earned may still be carried",
        "refuses an item the person has not earned",
    ),
    (
        "M2050",
        "src/domain/rogue/item/inventory.ts",
        "  if (!facts.filed) {",
        "  if (false) {",
        "a run that filed nothing still earns an item",
        "a run that filed nothing earns nothing",
    ),
    (
        "M2051",
        "src/domain/rogue/item/inventory.ts",
        "  if (publicItem(itemId) === undefined) {",
        "  if (false) {",
        "an item nobody wrote may be carried",
        "refuses an item nobody wrote",
    ),
    (
        "M2052",
        "src/db/repositories/items.ts",
        "  if (input.scope.personId === '') {",
        "  if (false) {",
        "nobody may hold an item",
        "nobody has an inventory",
    ),
    (
        "M2053",
        "src/db/repositories/items.ts",
        "     ON CONFLICT(person_id, item_id) DO NOTHING`,",
        "     ON CONFLICT(person_id, item_id) DO UPDATE SET unlocked_by_run_id = excluded.unlocked_by_run_id`,",
        "a second run rewrites which run earned the item",
        "the first unlock stands",
    ),
    (
        "M2054",
        "src/db/repositories/items.ts",
        "    `SELECT item_id, unlocked_at, unlocked_by_run_id FROM person_items\n      WHERE ${where.sql} ORDER BY unlocked_at, item_id`,\n    [...where.params],",
        "    `SELECT item_id, unlocked_at, unlocked_by_run_id FROM person_items\n      WHERE 1 = 1 ORDER BY unlocked_at, item_id`,\n    [],",
        "the inventory does not narrow to its owner",
        "person B cannot see person A’s item",
    ),
    (
        "M2055",
        "src/db/repositories/levels.ts",
        "    `SELECT b.family_id FROM level_bosses b\n       JOIN levels l ON l.id = b.level_id\n      WHERE b.level_id = ? AND ${where.sql}`,\n    [levelId, ...where.params],",
        "    `SELECT b.family_id FROM level_bosses b\n       JOIN levels l ON l.id = b.level_id\n      WHERE b.level_id = ?`,\n    [levelId],",
        "a level’s boss is found whatever its owner",
        "another person’s level is not another person’s boss",
    ),
    (
        "M2056",
        "src/domain/plans/plan.ts",
        "${plan.authorisesDestructive === true}\\n${plan.itemId ?? ''}`,",
        "${plan.authorisesDestructive === true}\\n`,",
        "the item is not inside the plan’s digest",
        "two plans that differ only in their item have different digests",
    ),
    (
        "M2057",
        "src/runner/orchestrator/arena-runs.ts",
        "    const plan: TestPlan = { ...validation.plan, itemId: equipped }",
        "    const plan: TestPlan = { ...validation.plan }",
        "the plan does not carry the item the arena equipped",
        "the person who earned the item may carry it",
    ),
    (
        "M2058",
        "src/runner/orchestrator/arena-runs.ts",
        "      const equip = this.#equip({ scope: scope ?? unownedScope(), itemId })\n      if (!equip.ok) {\n        return { ok: false, code: equip.code, reason: equip.reason }\n      }\n      equipped = equip.itemId",
        "      const equip = this.#equip({ scope: scope ?? unownedScope(), itemId })\n      equipped = equip.ok ? equip.itemId : itemId",
        "the arena carries an item the inventory refused",
        "person B cannot equip person A’s item",
    ),
    (
        "M2059",
        "src/runner/orchestrator/arena-runs.ts",
        "      const equip = this.#equip({ scope: scope ?? unownedScope(), itemId })",
        "      const equip = this.#equip({ scope: unownedScope(), itemId })",
        "the equip is asked with nobody’s scope, so nobody owns what they hold",
        "the person who earned the item may carry it",
    ),
    (
        "M2060",
        "src/app/api/runs/route.ts",
        "    const extra = Object.keys(raw).filter(\n      (key) =>\n        key !== 'action' &&\n        key !== 'missionId' &&\n        key !== 'itemId' &&\n        key !== 'click' &&\n        key !== 'objective' &&\n        key !== 'expectations',\n    )",
        "    const extra = Object.keys(raw).filter(\n      (key) =>\n        key !== 'action' &&\n        key !== 'missionId' &&\n        key !== 'click' &&\n        key !== 'objective' &&\n        key !== 'expectations',\n    )",
        "a prepare request may carry an item of its own making",
        "refuses a prepare that carries an item of its own making",
    ),
    (
        "M2061",
        "src/app/api/runs/route.ts",
        "    if (itemId !== undefined && (typeof itemId !== 'string' || itemId.trim() === '')) {",
        "    if (false) {",
        "a request may name an item that is not a name",
        "refuses a prepare that names an item with an empty name",
    ),
    (
        "M2062",
        "src/domain/rogue/private-face.ts",
        "  { path: 'rogue/item/catalogue', says: 'imports the item catalogue' },",
        "  // the item catalogue is not listed, so a client may import it",
        "the scanner no longer knows the item catalogue’s private half",
        "the scanner finds a client that imports the item catalogue’s private half",
    ),
    (
        "M2063",
        "src/runner/orchestrator/item-unlock.ts",
        "    return findLevelFamily(input.db, input.levelId, input.scope)",
        "    return findLevelFamily(input.db, input.levelId, { personId: '', includesUnowned: true })",
        "the unlock reads the boss with nobody’s scope",
        "a run that filed a finding earns the item its boss drops",
    ),
    (
        "M2064",
        "src/app/arena/[missionId]/run-panel.tsx",
        "          <p className=\"text-xs text-arena-mute\">{prepared.item.boundary}</p>",
        "          <p className=\"text-xs text-arena-mute\">{''}</p>",
        "the line the item stays inside is not shown to the person who approves the run",
        "shows the item, what it gives and the line it stays inside",
    ),
    (
        "M2065",
        "src/domain/plans/plan-view.ts",
        "      gives: itemGives(known).en,",
        "      gives: known.boundary.en,",
        "the gift shows the boundary instead, so the two are the same line",
        "shows the item, what it gives and the line it stays inside",
    ),

    # ------------------------------------------------------------------
    # **M2066–M2086 — the item's effects in the run (M9-T15).**
    #
    # The task's own acceptance is one sentence: *"each effect changes the run
    # exactly as it says and no further; the permitted action set is **not
    # widened**."* These are the guards that sentence stands on — the free
    # read, the second attempt, the lead, the re-verification, the
    # forgiveness, the pool, and the row that says what happened.
    # ------------------------------------------------------------------
    (
        "M2066",
        "src/domain/runs/budget.ts",
        "    actionsUsed: spend.actionsUsed + 1,\n    elapsedMs: spend.elapsedMs,\n    actionsFree: (spend.actionsFree ?? 0) + 1,",
        "    actionsUsed: spend.actionsUsed,\n    elapsedMs: spend.elapsedMs,\n    actionsFree: (spend.actionsFree ?? 0) + 1,",
        "a free action is not counted against the run's own bound",
        "counts the free action against the run's own bound",
    ),
    (
        "M2067",
        "src/domain/runs/budget.ts",
        "  return spend.actionsUsed - (spend.actionsFree ?? 0)",
        "  return spend.actionsUsed",
        "the hunt is charged for the action an item made free",
        "charges the hunt for what the hunt paid for",
    ),
    (
        "M2068",
        "src/runner/orchestrator/lead-market.ts",
        "      this.#campaigns.settle(cost, paidActions(run), campaign.id, personScope)",
        "      this.#campaigns.settle(cost, run.actionsUsed, campaign.id, personScope)",
        "the pool is charged for every action the run performed",
        "does not charge the hunt for a read an item made free",
    ),
    (
        "M2069",
        "src/runner/orchestrator/persist-run.ts",
        "    ...(bookkeeping.itemEffect === undefined\n      ? {}\n      : { itemEffect: bookkeeping.itemEffect.kind }),",
        "    ...(bookkeeping.itemEffect === undefined\n      ? {}\n      : {}),",
        "the row does not say which effect happened",
        "writes the effect onto the row of the run that was free",
    ),
    (
        "M2070",
        "src/runner/orchestrator/lead-market.ts",
        "  const granted = original.itemEffectCount ?? 0\n  const used = listChildRuns(db, original.id, scope).filter(\n    (child) => child.itemEffect === 'freeReverify',\n  ).length\n\n  return Math.max(0, granted - used)",
        "  const granted = original.itemEffectCount ?? 0\n\n  return granted",
        "the free proof is granted again and again",
        "charges the pool for the second proof — the item granted one",
    ),
    (
        "M2071",
        "src/domain/rogue/after-run.ts",
        "  if (kind === 'forgiveOneInconclusive') {\n    return checks.some((check) => check.verdict.verdict === 'inconclusive')\n  }",
        "  if (kind === 'forgiveOneInconclusive') {\n    return true\n  }",
        "the forgiveness fires with nothing to forgive",
        "does not forgive a check when the run found something instead",
    ),
    (
        "M2072",
        "src/domain/rogue/after-run.ts",
        "  if (kind === 'freeReverify') {\n    return checks.some((check) => check.verdict.verdict === 'fail')\n  }",
        "  if (kind === 'freeReverify') {\n    return true\n  }",
        "the re-verification fires with nothing to prove again",
        "does not give a re-verification when there is nothing to prove again",
    ),
    (
        "M2073",
        "src/domain/verification/verifier.ts",
        "  return {\n    checks: results,\n    outcome: 'no_finding',",
        "  return {\n    checks: results.map((result) =>\n      result.verdict.verdict === 'inconclusive'\n        ? { ...result, verdict: { verdict: 'pass' as const, reason: 'the item forgave it' } }\n        : result,\n    ),\n    outcome: 'no_finding',",
        "the forgiven check is turned into a pass",
        "does not turn the forgiven check into a pass",
    ),
    (
        "M2074",
        "src/runner/plan/plan-runner.ts",
        "            outcomes[outcomes.length - 1] = retryOutcome",
        "            outcomes.push(retryOutcome)",
        "the retry's outcome is kept beside the failed one",
        "the retry's outcome replaces the failed one",
    ),
    (
        "M2075",
        "src/runner/plan/plan-runner.ts",
        "            spend = { ...spendAction(spend), elapsedMs: this.#now() - this.#startedAt }",
        "            spend = { ...spend, elapsedMs: this.#now() - this.#startedAt }",
        "the retry does not spend an action",
        "spends an action for the retry — the item does not refund what was spent",
    ),
    (
        "M2076",
        "src/runner/plan/plan-runner.ts",
        "        if (verdict.fatal) {",
        "        if (verdict.fatal && outcome.code !== 'BROWSER_CRASHED') {",
        "a failure of the machinery is tried again",
        "does not try again a failure of the machinery",
    ),
    (
        "M2077",
        "src/runner/plan/plan-runner.ts",
        "            const retryOutcome = await this.#runner.execute(action, {\n              timeoutCapMs: retryDecision.remainingMs,\n            })",
        "            const retryOutcome = await this.#runner.execute({ type: 'read_source' }, {\n              timeoutCapMs: retryDecision.remainingMs,\n            })",
        "the retry performs an action the plan did not have",
        "the retry performs the plan's own action — the permitted action set is not widened",
    ),
    (
        "M2078",
        "src/domain/campaign/campaign.ts",
        "    const next = RAID_ORDER[index + 1]",
        "    const next = RAID_ORDER[index]",
        "the extra lead points at the raid the run played",
        "gives the next raid's own hint as the extra lead",
    ),
    (
        "M2079",
        "src/domain/campaign/campaign.ts",
        "  return [...clues].map(([raidId, hint]) => ({ raidId, hint }))",
        "  const listed = [...clues].map(([raidId, hint]) => ({ raidId, hint }))\n  for (const raidId of extra) {\n    listed.push({ raidId, hint: 'the extra lead' })\n  }\n  return listed",
        "a raid gets a second clue",
        "keeps one clue for a raid that already has one",
    ),
    (
        "M2080",
        "src/domain/rogue/item/effect-ledger.ts",
        "      ledger: { ...ledger, used: ledger.used + 1 },",
        "      ledger: { ...ledger, used: ledger.used },",
        "the ledger does not count the uses",
        "counts each use of the effect, and refuses the one after the last",
    ),
    (
        "M2081",
        "src/domain/rogue/item/effect-ledger.ts",
        "import { judgeItem, type PublicItem } from '@/domain/rogue/item/public-item'",
        "import { judgeItem, type PublicItem } from '@/domain/rogue/item/public-item'\nimport { isReportableFailure } from '@/domain/verification/result-classification'",
        "the item's effect module reaches into the verification layer",
        "reaches for nothing in the verification layer",
    ),
    (
        "M2082",
        "src/domain/rogue/item/effect-ledger.ts",
        "  if (item.effect.kind !== input.kind) {",
        "  if (false) {",
        "an item may grant an effect it does not have",
        "refuses an effect the item does not grant",
    ),
    (
        "M2083",
        "src/domain/rogue/item/effect-ledger.ts",
        "  if (moment === undefined || moment !== input.moment) {",
        "  if (false) {",
        "an effect may be used at the wrong moment",
        "refuses an effect offered at the wrong moment",
    ),
    (
        "M2084",
        "src/domain/rogue/item/facts.ts",
        "  return findMission(missionId)?.difficulty ?? 'easy'",
        "  return 'easy'",
        "a known level's difficulty is not the catalogue's own word",
        "gives a known level the catalogue's own difficulty",
    ),
    (
        "M2085",
        "src/domain/rogue/item/facts.ts",
        "  return findMission(missionId)?.difficulty ?? 'easy'",
        "  return findMission(missionId)?.difficulty ?? 'hard'",
        "an unknown level is the hardest",
        "gives an unknown level the easiest difficulty",
    ),
    (
        "M2086",
        "src/domain/rogue/after-run.ts",
        "      ? transition(input.stopped, 'inconclusive')\n      : input.stopped",
        "      ? transition(input.stopped, 'inconclusive')\n      : 'inconclusive'",
        "the after-stage overwrites the status the run had reached",
        "keeps the status a run already reached",
    ),
    # **M2087 was added on 2026-11-21** ✅ ✅ — and the reason is written down
    # here ✅ ✅, because a mutation that cannot fail is a guard nobody could
    # see ✅ ✅.
    #
    # **What it breaks** ✅ ✅: the guard that holds **an item's two languages
    # to the same thing** ✅ ✅ — the item's English said *"lead"* ✅ ✅ while
    # its Thai said *"เบาะแส"* ✅ ✅ (a **clue** ✅ ✅) ✅ ✅, so the two
    # languages named **two different things** ✅ ✅ ⚠️ ✅, and the guard that
    # says *"the Thai is not the English"* ✅ ✅ (which is what the catalogue
    # had ✅ ✅) could not see it ✅ ✅ ⚠️ ✅ — the two sentences were **not**
    # identical ✅ ✅, they were **about different things** ✅ ✅ ⚠️ ✅.
    #
    # **The mutation** ✅ ✅ asks the vocabulary for the **wrong word** ✅ ✅ —
    # the Thai says the **probe**'s word *"เบาะ"* ✅ ✅ where the English says
    # the **clue**'s ✅ ✅, so the two languages name **two different things**
    # ✅ ✅ ⚠️ ✅ and the guard that holds them together goes **red** ✅ ✅ ✅.
    #
    # **It was re-aimed on 2026-11-21** ✅ ✅ — D-150 ✅ ✅ moved the game's
    # words into **one place** ✅ ✅ (`src/domain/arena/vocabulary.ts` ✅ ✅)
    # and the item's Thai now **asks** for the clue's word ✅ ✅ instead of
    # typing it ✅ ✅. The old form typed *"เบาะแส"* ✅ ✅ into the item's own
    # file ✅ ✅, which is the thing D-150 forbids ✅ ✅ — so the mutation would
    # have gone red for the **wrong reason** ✅ ✅ ⚠️ ✅ (the retired-spelling
    # guard ✅ ✅ rather than the two-languages guard ✅ ✅). Asking the
    # vocabulary for the **wrong** word ✅ ✅ keeps the rule ✅ ✅ and still
    # breaks exactly the thing this mutation names ✅ ✅ ✅.
    (
        "M2087",
        "src/domain/rogue/item/public-item.ts",
        "      th: `ให้${GAME_WORDS.clue.th}เพิ่มอีกหนึ่งเรื่องว่าอยู่ตรงไหน และไม่บอกอาการของบอสเด็ดขาด`,",
        "      th: `ให้${GAME_WORDS.probe.th}เพิ่มอีกหนึ่งเรื่องว่าอยู่ตรงไหน และไม่บอกอาการของบอสเด็ดขาด`,",
        "the item's two languages name different things",
        "the Thai asks for the probe's word where the English says the clue's",
    ),
]


def say(text):
    print(text, flush=True)


def run(command, cwd):
    """Run one command, and hand back its output."""
    return subprocess.run(
        command,
        cwd=cwd,
        shell=isinstance(command, str),
        capture_output=True,
        text=True,
    )


def make_copy():
    """A copy of the working tree, with a real `node_modules`."""
    if os.path.exists(COPY):
        shutil.rmtree(COPY)
    os.makedirs(COPY)
    result = run(
        [
            "rsync",
            "-a",
            "--exclude=node_modules",
            "--exclude=.next",
            "--exclude=.git",
            "--exclude=test-results",
            "--exclude=playwright-report",
            "--exclude=storage",
            "--exclude=*.vsix",
            "./",
            COPY,
        ],
        MAIN,
    )
    if result.returncode != 0:
        sys.exit(f"the copy failed:\n{result.stderr}")
    say("copying node_modules (a real copy: Turbopack will not build through a symlink) …")
    result = run(["cp", "-a", os.path.join(MAIN, "node_modules"), os.path.join(COPY, "node_modules")], MAIN)
    if result.returncode != 0:
        sys.exit(f"the node_modules copy failed:\n{result.stderr}")
    say("the copy is made")


def check_the_copy():
    """The copy must be the working tree, byte for byte."""
    result = run(
        [
            "diff",
            "-rq",
            "--exclude=node_modules",
            "--exclude=.next",
            "--exclude=.git",
            "--exclude=test-results",
            "--exclude=playwright-report",
            "--exclude=storage",
            "--exclude=*.vsix",
            MAIN,
            COPY,
        ],
        MAIN,
    )
    if result.returncode != 0:
        sys.exit(f"the copy is not the working tree:\n{result.stdout}\n{result.stderr}")
    say("the copy is byte for byte the working tree")


def build():
    result = run(["npm", "run", "build"], COPY)
    if result.returncode != 0:
        sys.exit(f"the build failed:\n{result.stdout[-4000:]}\n{result.stderr[-4000:]}")


def run_unit():
    """The unit guard: the item's own rules, as the source states them."""
    return run(
        [os.path.join(COPY, "node_modules", ".bin", "vitest"), "run", *UNIT_CHECK],
        COPY,
    )


def failed_tests(output):
    """The names of the tests that failed, as the runner prints them."""
    names = []
    for line in output.splitlines():
        line = line.strip()
        if line.startswith("✘") or line.startswith("✗") or line.startswith("×"):
            names.append(line)
    return names


def summary(result):
    """The runner's own count, on one line."""
    tail = [
        line.strip()
        for line in (result.stdout + result.stderr).splitlines()
        if " passed" in line or " failed" in line or "Tests " in line
    ]
    return tail[-1] if tail else "(no summary)"



def the_shared_rule():
    """This proof's mutations, in the shape the shared rule reads.

    The shared rule (`proof_rules`) asks one question — *can this mutation
    still be applied?* — and it reads a mutation as *(id, file, test, what,
    edits)*.  This proof's entries hold the old and the new text in fields of
    their own, so they are handed over in the shape it reads.  The rule is
    asked **before** the copy is made, so a proof that cannot be applied
    refuses instead of reporting a number that reads like a result (D-104).
    """
    rows = []
    for mid, path, old, new, description, _check in MUTATIONS:
        old_text = old if isinstance(old, str) else globals()[old]
        new_text = new if isinstance(new, str) else globals()[new]
        rows.append((mid, path, None, description, [(old_text, new_text)]))
    return rows


def preflight():
    """Is this proof still live? 0 when it is, and the stale code when it is not.

    **Nothing is run.** The question is whether every mutation could still be
    applied to the checkout the proof would run against — because a mutation
    that names a line of code that has moved reports a number that reads like
    a result while proving nothing (D-104).
    """
    stale = stale_anchors(the_shared_rule(), MAIN)
    if stale:
        return report_stale(stale)
    print("=== PREFLIGHT ===")
    print(f"mutations: {len(MUTATIONS)}")
    print("every anchor is live — the proof can be applied.")
    return EXIT_ALL_RED


def verdict_of(path):
    """The exit code the results in this file earned."""
    with open(path, encoding="utf-8") as handle:
        results = json.load(handle)
    return report(results)


def main():
    # **The two modes that answer a question without running anything.**
    arguments = sys.argv[1:]
    if arguments and arguments[0] == "--verdict":
        if len(arguments) < 2:
            raise SystemExit("--verdict needs the file the results were written to")
        raise SystemExit(verdict_of(arguments[1]))
    if arguments and arguments[0] == "--preflight":
        raise SystemExit(preflight())

    # **The proof must be live before it runs** (D-104). A mutation that
    # names code that has moved would report a number that reads like a
    # result while proving nothing — so the proof refuses, and says which
    # mutation went stale and in which file.
    stale = stale_anchors(the_shared_rule(), MAIN)
    if stale:
        raise SystemExit(report_stale(stale))

    say(f"the copy is {COPY}")
    make_copy()
    check_the_copy()

    pristine = {}
    for _, path, _, _, _, _ in MUTATIONS:
        full = os.path.join(COPY, path)
        if path not in ALLOWED:
            sys.exit(f"the proof may not write {path}")
        with open(full, "r", encoding="utf-8") as handle:
            pristine[path] = handle.read()

    say("")
    say("baseline — the copy, unmutated")
    build()
    baseline_unit = run_unit()
    say("  unit  " + summary(baseline_unit))
    if baseline_unit.returncode != 0:
        say("  THE BASELINE IS NOT GREEN — the copy itself is broken, so a red run later would prove nothing")
        say(baseline_unit.stdout[-4000:])
        sys.exit(1)

    rows = []
    for mutation_id, path, old, new, description, guard in MUTATIONS:
        say("")
        say(f"{mutation_id} — {description}")
        full = os.path.join(COPY, path)
        with open(full, "r", encoding="utf-8") as handle:
            content = handle.read()
        if old not in content:
            sys.exit(f"{mutation_id}: the text to break was not found in {path}")
        # **An anchor must name one place** ✅ ✅ — the house's own rule ✅ ✅
        # (the shared harness ✅ ✅ has it ✅ ✅ ✅): an anchor that is in two
        # places breaks **two** things ✅ ✅ ⚠️ ✅, so the run would prove
        # neither ✅ ✅ ⚠️ ✅ — and the reader would not know which one went
        # red ✅ ✅ ⚠️ ✅.
        if content.count(old) > 1:
            sys.exit(
                f"{mutation_id}: the text to break is in {path} {content.count(old)} times, "
                "not once — an anchor that names two places breaks two things and proves neither"
            )
        with open(full, "w", encoding="utf-8") as handle:
            handle.write(content.replace(old, new))
        try:
            result = run_unit()
            failures = failed_tests(result.stdout)
            red = result.returncode != 0
            say("  " + summary(result))
            for name in failures:
                say(f"    {name}")
            rows.append((mutation_id, description, guard, "RED" if red else "GREEN — a finding", failures))
        finally:
            # The file goes back exactly as it was, from the bytes read at the
            # start, so no two mutations can land on each other.
            with open(full, "w", encoding="utf-8") as handle:
                handle.write(pristine[path])

    say("")
    say("the proof")
    say("-" * 78)
    for mutation_id, description, guard, verdict, failures in rows:
        say(f"  {mutation_id}  {verdict:<24} {description}")
        say(f"        the guard: {guard}")
        for name in failures:
            say(f"        {name[:150]}")
    say("-" * 78)
    # **The verdict is the shared one** (D-154) — the same summary, and the
    # same exit code, as every other proof — so a chain of commands cannot
    # read a proof that proved nothing as a proof that had passed.
    results = [
        {
            "id": row[0],
            "state": "RED" if row[3].startswith("RED") else "GREEN",
            "what": row[1],
        }
        for row in rows
    ]

    # **The results are written out** ✅ ✅ — so `--verdict` can read back the
    # run's own answer ✅ ✅, without a second run ✅ ✅.
    out = os.environ.get("PROOF_OUT")
    if out:
        write_results(out, results)

    return report(results)


if __name__ == "__main__":
    code = main()
    raise SystemExit(code)
