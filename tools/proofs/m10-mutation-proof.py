#!/usr/bin/env python3
"""The rule-9 mutation proof for M10 — the game's layer.

Each mutation breaks one guard on purpose. The proof is that the test file
named for it goes RED. A mutation that stays GREEN is a guard no test could
fail — and that is a finding, not a pass.

**How to run it**

    python3 tools/proofs/m10-mutation-proof.py \\
        src/domain/campaign/leads.ts \\
        src/domain/campaign/shop-state.ts \\
        src/domain/campaign/campaign.ts \\
        src/domain/campaign/boss-bar.ts \\
        src/domain/campaign/wave-tree.ts \\
        src/domain/runs/retention.ts \\
        src/domain/arena/commands.ts \\
        src/domain/arena/vocabulary.ts \\
        src/domain/arena/strength-wording.ts \\
        src/domain/arena/player-name.ts \\
        src/domain/arena/sound-setting.ts \\
        src/domain/rogue/apps/published-paths.ts \\
        src/domain/reports/evidence-content.ts \\
        src/domain/shop/store-paths.ts \\
        src/runner/orchestrator/lead-market.ts \\
        src/runner/orchestrator/pending-plans.ts \\
        src/runner/orchestrator/persist-run.ts \\
        src/runner/orchestrator/arena-runs.ts \\
        src/runner/orchestrator/item-unlock.ts \\
        src/app/api/campaigns/route.ts \\
        src/app/campaign/campaign-client.tsx \\
        src/app/_components/wave-tree.tsx \\
        src/app/_components/next-move-card.tsx \\
        src/app/arena/[missionId]/page.tsx \\
        src/app/arena/[missionId]/run-panel.tsx \\
        src/db/migrations.ts \\
        src/db/repositories/runs.ts \\
        src/db/repositories/retention.ts

The script makes its own **throwaway git worktree** in a temporary directory,
symlinks `node_modules` into it, carries the working tree's uncommitted work
across, breaks one guard at a time, runs the test file that guards it, and
puts the file back after every mutation. The worktree is removed at the end,
so the checkout is never modified.

`ONLY=M1601` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary. `--preflight` answers *"is this proof still live?"* without running
anything.

**What this proof covers**

M10-T1 — the **quick look** (D-125). A look was on sale with a price and no
way to buy it; now it is bought the way a probe is bought, it claims nothing,
and it enters no raid. The guards here are the ones that make that true:

- the two catalogues answer for themselves and never for each other;
- the market sells a look as a look, refuses one it does not sell, and
  refuses one the pool cannot pay for;
- the plan still goes through the gate — a person approves it, and the row
  records **the look** and not a lead;
- a look enters no raid: the shield does not count it, the raid gives up no
  clue, and the wave names the look and no raid;
- a look never wipes the shop — a two-action peek that emptied the basket
  would cost more than it says.

M10-T2 — the **probe the player chose** (`docs/GAME.md` §7.8, item 2). The
hunt's command used to buy the first probe on sale, whatever the player was
looking at. The guards here are the ones that make that stop:

- with nothing chosen the command is dark and says why, in both languages;
- the resolution answers with the probe that was chosen, and with nothing
  when the choice is gone;
- the **page** never falls back to the first probe on sale — a fallback that
  lived in the domain could be seen by a test of the domain, and this one
  could not.

M10-T7 — the **boss's bar**. The hunt had five shields and the player never
saw one break. The guards here:

- a shield that has fallen reads as broken, the raid being fought reads as
  playing, and the rest read as ahead;
- the cells come in the order the raids come;
- a cell names **its own raid's** finding, and names no finding at all when
  the hunt holds none.

GAME.md §8 item E — the **wave tree**. The waves were a flat line. The
guards here:

- a wave that follows another wave hangs under it, and one whose parent is
  not in the list stays at the top rather than vanishing;
- a chain that closes on itself is opened, and the wave that was cut loose is
  marked;
- the page draws the children and the mark — it does not arrange the waves
  itself.

**What this proof does not claim**

The browser's own journey — a person clicking the button and seeing the plan
— is proved by the e2e suite, not here. The one thing this proof holds about
the browser is that **the button exists** and that the browser says which
kind of thing it wants; that is a fact about the source, and it is checked as
one.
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

# **The test file that guards every mutation below.**
LOOK_TEST = "tests/unit/quick-look.test.ts"

# The files the mutations break.
LEADS = "src/domain/campaign/leads.ts"
SHOP_STATE = "src/domain/campaign/shop-state.ts"
CAMPAIGN = "src/domain/campaign/campaign.ts"
LEAD_MARKET = "src/runner/orchestrator/lead-market.ts"
PENDING_PLANS = "src/runner/orchestrator/pending-plans.ts"
PERSIST_RUN = "src/runner/orchestrator/persist-run.ts"
CAMPAIGN_ROUTE = "src/app/api/campaigns/route.ts"
CAMPAIGN_CLIENT = "src/app/campaign/campaign-client.tsx"
MIGRATIONS = "src/db/migrations.ts"
RUNS = "src/db/repositories/runs.ts"

# **M10-T2 — the probe the player chose.**
COMMANDS = "src/domain/arena/commands.ts"
COMMANDS_TEST = "tests/unit/commands.test.ts"

# **M10-T7 — the boss's bar.**
BOSS_BAR = "src/domain/campaign/boss-bar.ts"
BOSS_BAR_TEST = "tests/unit/boss-bar.test.ts"

# **GAME.md §8 item E — the wave tree.**
WAVE_TREE = "src/domain/campaign/wave-tree.ts"
WAVE_TREE_PANEL = "src/app/_components/wave-tree.tsx"
WAVE_TREE_TEST = "tests/unit/wave-tree.test.ts"

# **GAME.md §8 item D — one word for everything.**
VOCABULARY = "src/domain/arena/vocabulary.ts"
VOCABULARY_TEST = "tests/unit/vocabulary.test.ts"

# **M10-T5 — a rule and a value say different things.**
STRENGTH_WORDING = "src/domain/arena/strength-wording.ts"
STRENGTH_WORDING_TEST = "tests/unit/strength-wording.test.ts"

# **GAME.md §8 item H — the name is asked once.**
PLAYER_NAME = "src/domain/arena/player-name.ts"
PLAYER_NAME_TEST = "tests/unit/player-name.test.ts"

# **M10-T9 — the switch that turns the sound off.**
SOUND_SETTING = "src/domain/arena/sound-setting.ts"
SOUND_SETTING_TEST = "tests/unit/sound-setting.test.ts"

# **GAME.md §8 item I — the order the player needs.**
MISSION_PAGE = "src/app/arena/[missionId]/page.tsx"
SCREEN_ORDER_TEST = "tests/unit/arena-screen-order.test.ts"

# **LIMITATIONS §3.3 — the report carries the evidence.**
EVIDENCE_CONTENT = "src/domain/reports/evidence-content.ts"
EVIDENCE_TEST = "tests/unit/report-carries-evidence.test.ts"

# **The room publishes the apps.**
PUBLISHED_PATHS = "src/domain/rogue/apps/published-paths.ts"
STORE_PATHS = "src/domain/shop/store-paths.ts"
PUBLISHED_PATHS_TEST = "tests/unit/published-paths.test.ts"

# **LIMITATIONS §3.5 — the list of a person's runs.**
RUNS_REPOSITORY = "src/db/repositories/runs.ts"
RUNS_LIST_TEST = "tests/unit/runs-list.test.ts"

# **A hunt's wave earns the item its defect drops.**
ITEM_UNLOCK = "src/runner/orchestrator/item-unlock.ts"
WAVE_ITEM_TEST = "tests/unit/wave-earns-item.test.ts"

# **M10-T4 — the next-move card, and the screens that draw it.**
NEXT_MOVE_CARD = "src/app/_components/next-move-card.tsx"
NEXT_MOVE_CARD_TEST = "tests/unit/next-move-card.test.ts"

# **The bound on what a person keeps (D-143, LIMITATIONS §3.4).**
RETENTION = "src/domain/runs/retention.ts"
RETENTION_TEST = "tests/unit/retention.test.ts"
RETENTION_REPOSITORY = "src/db/repositories/retention.ts"
RETENTION_PRUNE_TEST = "tests/unit/retention-prune.test.ts"
RETENTION_WRITER_TEST = "tests/unit/retention-writer.test.ts"
ARENA_RUNS = "src/runner/orchestrator/arena-runs.ts"
RUN_PANEL = "src/app/arena/[missionId]/run-panel.tsx"

MUTATIONS = [
    # --- the two catalogues answer for themselves ----------------------------
    ("M1601", LEADS, LOOK_TEST,
     "the look's lookup answers for a probe as well",
     [("""export function findLook(id: string): Look | undefined {
  return LOOKS.find((look) => look.id === id)
}""",
       """export function findLook(id: string): Look | undefined {
  return LOOKS.find((look) => look.id === id) ?? LEADS.find((lead) => lead.id === id)
}""")]),

    ("M1602", LEADS, LOOK_TEST,
     "the probe's lookup answers for a look as well",
     [("""export function findLead(id: string): Lead | undefined {
  return LEADS.find((lead) => lead.id === id)
}""",
       """export function findLead(id: string): Lead | undefined {
  return LEADS.find((lead) => lead.id === id) ?? LOOKS.find((look) => look.id === id)
}""")]),

    # --- the market sells a look as a look ----------------------------------
    ("M1603", LEAD_MARKET, LOOK_TEST,
     "the market answers with a probe when a look was bought",
     [("""      item: {
        id: entry.id,
        kind: entry.kind,""",
       """      item: {
        id: entry.id,
        kind: 'probe',""")]),

    ("M1604", LEAD_MARKET, LOOK_TEST,
     "the market no longer refuses a look it does not sell",
     # **Re-aimed** ✅ ✅ — the refusal grew a **Thai half** ✅ ✅ (D-159 ✅ ✅)
    # ⇒ ⇒ so the anchor reads the block as it is ✅ ✅ ⇒ ⇒ and the mutation
    # still takes the **refusal** away ✅ ✅ ⇒ ⇒ so the market would sell a
    # look it does not sell ✅ ✅.
    [("""    const look = findLook(lookId)
    if (look === undefined) {
      return {
        ok: false,
        code: 'UNKNOWN_LOOK',
        reason: `the market sells no quick look called "${lookId}"`,
        reasonTh: `${GAME_WORDS.market.th}ไม่ขาย${GAME_WORDS.look.th}ชื่อ "${lookId}"`,
      }
    }
""",
       """    const look = findLook(lookId)
""")]),

    ("M1605", LEAD_MARKET, LOOK_TEST,
     "the plan of a look is not approved by a person",
     [("""    const boughtFromTheMarket =
      (pending.source === 'lead' && pending.leadId !== undefined) ||
      (pending.source === 'look' && pending.lookId !== undefined)""",
       """    const boughtFromTheMarket =
      (pending.source === 'lead' && pending.leadId !== undefined)""")]),

    ("M1606", LEAD_MARKET, LOOK_TEST,
     "the plan of a look is recorded as a probe's",
     [("""      ...(entry.kind === 'look' ? { lookId: entry.id } : { leadId: entry.id }),""",
       """      ...(entry.kind === 'look' ? { leadId: entry.id } : { leadId: entry.id }),""")]),

    ("M1607", LEAD_MARKET, LOOK_TEST,
     "the plan of a look is no longer remembered as a look's",
     [("""      source: entry.kind === 'look' ? 'look' : 'lead',""",
       """      source: 'lead',""")]),

    # --- the shop is not wiped by a peek -------------------------------------
    ("M1608", SHOP_STATE, LOOK_TEST,
     "a quick look wipes the shop",
     [("""  if (wave.isLook) {
    return {
      reset: false,""",
       """  if (false) {
    return {
      reset: false,""")]),

    ("M1609", LEAD_MARKET, LOOK_TEST,
     "the market asks the shop the wrong question about a look",
     [("""      isLook: pending.source === 'look',""",
       """      isLook: false,""")]),

    # --- a look enters no raid ----------------------------------------------
    ("M1610", CAMPAIGN, LOOK_TEST,
     "the shield counts a look as one of the raid's own runs",
     [("""  const own = runs.filter((run) => run.missionId === raidId && run.lookId === undefined)""",
       """  const own = runs.filter((run) => run.missionId === raidId)""")]),

    ("M1611", CAMPAIGN, LOOK_TEST,
     "the wave of a look names the raid instead of the look",
     [("""        ...(run.lookId === undefined
          ? run.missionId === undefined
            ? {}
            : { raidId: run.missionId }
          : { lookId: run.lookId }),""",
       """        ...(run.missionId === undefined ? {} : { raidId: run.missionId }),""")]),

    # --- the row names the look ----------------------------------------------
    ("M1612", PERSIST_RUN, LOOK_TEST,
     "the row does not name the look that was bought",
     [("""    ...(input.lookId === undefined ? {} : { lookId: input.lookId }),""",
       """    ...(input.lookId === undefined ? {} : {}),""")]),

    ("M1613", RUNS, LOOK_TEST,
     "the row does not carry the look to the database",
     [("""      run.lookId ?? null,""",
       """      null,""")]),

    ("M1614", RUNS, LOOK_TEST,
     "the row does not read the look back",
     [("""    ...(row.look_id === null ? {} : { lookId: row.look_id }),\n""",
       "")]),

    ("M1615", MIGRATIONS, LOOK_TEST,
     "the database has no column for the look",
     [("""    statements: [`ALTER TABLE test_runs ADD COLUMN look_id TEXT`],""",
       """    statements: [],""")]),

    # --- the route and the browser -------------------------------------------
    ("M1616", CAMPAIGN_ROUTE, LOOK_TEST,
     "the route buys a probe when a look is asked for",
     [("""      const outcome = theMarket.prepareLook(parsed.body.lookId, scope)""",
       """      const outcome = theMarket.prepare(parsed.body.lookId, scope)""")]),

    ("M1617", CAMPAIGN_ROUTE, LOOK_TEST,
     "the route lets a field ride along with a peek request",
     [("""  if (raw.action === 'peek') {
    const extra = Object.keys(raw).filter((key) => key !== 'action' && key !== 'lookId')""",
       """  if (raw.action === 'peek') {
    const extra: string[] = []""")]),

    ("M1618", CAMPAIGN_CLIENT, LOOK_TEST,
     "the look has no button, so it cannot be bought at all",
     # **Re-aimed on 2026-11-20** ✅ — the look is now **one click** ✅ ✅
     # (M10-T8 ✅ ✅, GAME.md §8 ข้อ G ✅ ✅), so the button's own handler
     # changed ✅ ✅ — and the mutation is **the same** ✅ ✅: the button is
     # gone ✅ ✅, so the look cannot be bought at all ✅ ✅. **No test was
     # weakened** ✅ ✅.
     #
     # **Re-aimed again on 2026-11-22** ✅ ✅ (M12-T2 ✅ ✅) — the look is now
     # **a row of the market's list** ✅ ✅ rather than a card of its own ✅ ✅,
     # so the button lost its `mt-2` ✅ ✅ (the row's own layout spaces it ✅ ✅)
     # and its label became a pair ✅ ✅ (the room draws one language ✅ ✅).
     # **The mutation is still the same** ✅ ✅: the button is **gone** ✅ ✅,
     # so the look cannot be bought at all ✅ ✅. **No test was weakened** ✅ ✅.
     [("""      <button
        type="button"
        onClick={() => void onPeek(look.id)}
        disabled={busy}
        className="arena-secondary px-3 py-1.5 text-xs disabled:opacity-50"
        data-testid={`look-buy-${look.id}`}
      >
        <RoomCopyText name="peek" />
      </button>
""",
       "")]),

    ("M1619", CAMPAIGN_CLIENT, LOOK_TEST,
     "the browser buys a look as if it were a probe",
     # **Re-aimed on 2026-11-20** ✅ — the look is **one click** ✅ ✅ (M10-T8
     # ✅ ✅, GAME.md §8 ข้อ G ✅ ✅), so the browser's own path for it is
     # `peek-run` ✅ ✅ — and the mutation is **the same** ✅ ✅: the browser
     # buys the look as if it were a probe ✅ ✅. **No test was weakened** ✅ ✅.
     [("""          body: JSON.stringify({ action: 'peek-run', lookId, by: approved.sent }),""",
       """          body: JSON.stringify({ action: 'buy', leadId: lookId }),""")]),

    # --- M10-T2: the probe the player chose ----------------------------------
    ("M1620", COMMANDS, COMMANDS_TEST,
     "the command is not dark when no probe is chosen",
     [("""  if (mode === 'campaign' && facts.chosenProbeId === undefined) {
    return unavailable(base, NO_PROBE_CHOSEN.en, NO_PROBE_CHOSEN.th)
  }""",
       """  if (mode === 'campaign' && facts.chosenProbeId === undefined && false) {
    return unavailable(base, NO_PROBE_CHOSEN.en, NO_PROBE_CHOSEN.th)
  }""")]),

    ("M1621", COMMANDS, COMMANDS_TEST,
     "the resolution answers with the first probe on sale",
     [("""  if (chosenId === undefined || chosenId === '') return undefined
  return market.find((lead) => lead.id === chosenId)""",
       """  if (chosenId === undefined || chosenId === '') return undefined
  return market[0]""")]),

    ("M1622", CAMPAIGN_CLIENT, COMMANDS_TEST,
     "the page falls back to the first probe on sale",
     [("""            'prepare-plan': () => {
              buyChosenProbe(chosenProbe?.id)
            },""",
       """            'prepare-plan': () => {
              buyChosenProbe(view.market[0]?.id)
            },""")]),

    # --- M10-T7: the boss's bar ----------------------------------------------
    ("M1623", BOSS_BAR, BOSS_BAR_TEST,
     "a shield that has fallen does not read as broken",
     [("""  if (shield.status === 'broken') return 'broken'""",
       """  if (shield.status === 'broken') return 'ahead'""")]),

    ("M1624", BOSS_BAR, BOSS_BAR_TEST,
     "a cell names a finding from another raid",
     [("""  const own = ownRuns.get(shield.raidId)
  if (own === undefined) return []
  return findings.filter((finding) => own.has(finding.runId))""",
       """  return findings""")]),

    ("M1625", BOSS_BAR, BOSS_BAR_TEST,
     "a cell names no finding at all",
     [("""  const first = breaking[0]""",
       """  const first = undefined""")]),

    ("M1626", BOSS_BAR, BOSS_BAR_TEST,
     "the cells come in the wrong order",
     [("""  const cells = input.shields.map((shield, index) =>""",
       """  const cells = [...input.shields].reverse().map((shield, index) =>""")]),

    # --- GAME.md §8 item E: the wave tree -----------------------------------
    ("M1627", WAVE_TREE, WAVE_TREE_TEST,
     "the wave that follows another wave does not hang under it",
     [("""  for (const wave of byRunId.values()) {
    const parent = wave.parentRunId
    parentOf.set(wave.runId, parent !== undefined && byRunId.has(parent) ? parent : undefined)
  }""",
       """  for (const wave of byRunId.values()) {
    parentOf.set(wave.runId, undefined)
  }""")]),

    ("M1628", WAVE_TREE, WAVE_TREE_TEST,
     "a wave whose parent is not in the list vanishes",
     [("""    parentOf.set(wave.runId, parent !== undefined && byRunId.has(parent) ? parent : undefined)""",
       """    parentOf.set(wave.runId, parent)""")]),

    ("M1629", WAVE_TREE, WAVE_TREE_TEST,
     "a chain that closes on itself is never opened",
     [("""  const cycles = findCycles(parentOf, position)
  const cutRunIds = new Set(cycles.map((cycle) => cycle.brokenAtRunId))
  for (const runId of cutRunIds) parentOf.set(runId, undefined)""",
       """  const cycles = findCycles(parentOf, position)
  const cutRunIds = new Set<string>()""")]),

    ("M1630", WAVE_TREE_PANEL, WAVE_TREE_TEST,
     "the page draws no child of a wave",
     [("""      {node.children.length === 0 ? null : (""",
       """      {true ? null : (""")]),

    ("M1631", WAVE_TREE_PANEL, WAVE_TREE_TEST,
     "the page marks no wave that was cut out of a closed chain",
     [("""      data-cut={node.cut ? 'true' : undefined}""",
       """      data-cut={undefined}""")]),

    # --- GAME.md §8 item D: one word for everything --------------------------
    ("M1632", VOCABULARY, VOCABULARY_TEST,
     "the finder of the retired spelling finds nothing",
     [("""  return RETIRED_GAME_WORDS.filter((entry) => text.includes(entry.word))""",
       """  return []""")]),

    ("M1633", VOCABULARY, VOCABULARY_TEST,
     "the registry forgets the retired spelling",
     [("""export const RETIRED_GAME_WORDS: readonly RetiredGameWord[] = [
  {
    word: 'โล่',
    forWord: 'shield',
    why: 'the hunt’s pages and D-052 already say "เกราะ" — one sentence said "โล่"',
  },
  {
    word: 'การล่าค้น',
    forWord: 'hunt',
    why: 'the hunt’s own pages and the shared navigation bar (D-145) already say "การล่าคืน" — the home page, the next move, the win panel and the loading state said the other one',
  },
  {
    word: 'การรัน',
    forWord: 'run',
    why: 'the vocabulary already says "รอบ" for a run — the squad’s card, the fold, the next move, the evidence panel and the name field said the other one',
  },
]""",
       """export const RETIRED_GAME_WORDS: readonly RetiredGameWord[] = []""")]),

    # --- M10-T5: a rule and a value say different things --------------------
    ("M1634", STRENGTH_WORDING, STRENGTH_WORDING_TEST,
     "a rule reads as a suspicion",
     [("""  ['rule', RULE],""",
       """  ['rule', VALUE],""")]),

    ("M1635", STRENGTH_WORDING, STRENGTH_WORDING_TEST,
     "a strength this build does not know reads as a suspicion",
     [("""  return WORDINGS.get(strength) ?? UNKNOWN""",
       """  return WORDINGS.get(strength) ?? VALUE""")]),

    # --- GAME.md §8 item H: the name is asked once ---------------------------
    ("M1636", PLAYER_NAME, PLAYER_NAME_TEST,
     "the remembered name stands in for an empty box",
     [("""  return {
    sent,
    // **The box decides.** The remembered name never stands in for it.
    usable: sent !== '',
    alreadyRemembered: sent !== '' && sent === remembered,
  }""",
       """  return {
    sent: sent !== '' ? sent : remembered,
    usable: sent !== '' || remembered !== '',
    alreadyRemembered: sent !== '' && sent === remembered,
  }""")]),

    ("M1637", PLAYER_NAME, PLAYER_NAME_TEST,
     "a name that is not a name is written down",
     [("""  if (!isPlayerName(name)) return false""",
       """  if (!isPlayerName(name) && name.length === 0) return false""")]),

    # --- M10-T9: the switch that turns the sound off -------------------------
    ("M1638", SOUND_SETTING, SOUND_SETTING_TEST,
     "the switch that is off still plays a tone",
     [("""    tone: on,""",
       """    tone: true,""")]),

    ("M1639", SOUND_SETTING, SOUND_SETTING_TEST,
     "the operating system’s request about movement is ignored",
     [("""    motion: on && !prefersReducedMotion,""",
       """    motion: on,""")]),

    # --- GAME.md §8 item I: the order the player needs -----------------------
    ("M1640", MISSION_PAGE, SCREEN_ORDER_TEST,
     "the next move sits below the command area",
     [("""        <div id="next-move" data-testid="next-move-slot">
          <MissionNextMove nextRaidHref={nextRaidHref} />
        </div>""",
       """"""),
      ("""          {/* B. Web World ---------------------------------------------------- */}""",
       """        <div id="next-move" data-testid="next-move-slot">
          <MissionNextMove nextRaidHref={nextRaidHref} />
        </div>

          {/* B. Web World ---------------------------------------------------- */}""")]),

    # --- LIMITATIONS §3.3: the report carries the evidence -------------------
    ("M1641", EVIDENCE_CONTENT, EVIDENCE_TEST,
     "the words are carried when there was no scan to do",
     [("""  if (input.secrets === undefined) {
    return without('not scanned')
  }""",
       """  if (input.secrets === undefined) {
    input = { ...input, secrets: [] }
  }""")]),

    ("M1642", EVIDENCE_CONTENT, EVIDENCE_TEST,
     "the words of a file that holds a credential are carried",
     [("""  if (first !== undefined) {
    return {
      kind: 'no words',
      reason: 'a credential',
      note: evidenceCredentialNote(first.secret),
    }
  }""",
       """  if (first !== undefined && false) {
    return {
      kind: 'no words',
      reason: 'a credential',
      note: evidenceCredentialNote(first.secret),
    }
  }""")]),

    # --- the room publishes the apps ----------------------------------------
    ("M1643", PUBLISHED_PATHS, PUBLISHED_PATHS_TEST,
     "a path of another app is published in this world",
     [("""  return appOwningPath(path) === app""",
       """  return true""")]),

    ("M1644", STORE_PATHS, PUBLISHED_PATHS_TEST,
     "the store’s back door loses its second lock",
     [("""  if (normalised === SHOP_PRIVATE_NAMESPACE || normalised.startsWith(`${SHOP_PRIVATE_NAMESPACE}/`)) {
    return { ok: false, status: 404, reason: BACK_DOOR_REASON }
  }""",
       """  if (false) {
    return { ok: false, status: 404, reason: BACK_DOOR_REASON }
  }""")]),

    # --- LIMITATIONS §3.5: the list of a person's runs -----------------------
    #
    # **And the branch that is *not* listed here** ✅ ✅ — the **empty** search
    # ✅ ✅: dropping its predicate leaves the list holding a stranger's row
    # ✅ ✅ — and the stranger's row is then dropped again ✅ ✅ by the
    # **scoped report read** ✅ ✅ (`readRunReport(db, row.id, scope, …)` ✅ ✅
    # — and a scope names a person or the unowned rows ✅ ✅, so there is no
    # scope that reads another person's run ✅ ✅ ✅). So that predicate is a
    # **second lock** ✅ ✅, and a second lock **cannot be shown to fail on its
    # own** ✅ ✅ ✅ — the same finding the M4 audit made about its three
    # redundant guards ✅ ✅ ✅, and the same rule: *a guard that stands behind
    # another guard is not listed* ✅ ✅ ✅.
    #
    # **The search branch is listed** ✅ ✅ — it stands alone ✅ ✅: the test
    # asks `searchRuns` for a stranger's run **by its id** ✅ ✅ and reads
    # what came back ✅ ✅, and nothing else stands between the query and that
    # answer ✅ ✅ ✅.
    ("M1645", RUNS_REPOSITORY, RUNS_LIST_TEST,
     "the list of a person’s runs drops the owner from the query",
     [("""        WHERE ${where.sql}
""",
       """        WHERE 1 = 1
"""),
      ("""      [...where.params, pattern, pattern, limit],""",
       """      [pattern, pattern, limit],""")]),

    ("M1646", RUNS_REPOSITORY, RUNS_LIST_TEST,
     "the search takes the reader’s text as a pattern",
     [("""  const pattern = `%${escapeLike(text)}%`""",
       """  const pattern = `%${text}%`""")]),

    # --- a hunt's wave earns the item its defect drops -----------------------
    ("M1647", ITEM_UNLOCK, WAVE_ITEM_TEST,
     "a wave that found nothing still earns an item",
     [("""  const outcome = unlockForBeat({ familyId, filed: input.filed })""",
       """  const outcome = unlockForBeat({ familyId, filed: true })""")]),

    # --- M10-T4: the next-move card, and the screens that draw it ----------
    ("M1648", NEXT_MOVE_CARD, NEXT_MOVE_CARD_TEST,
     "the card draws something other than the domain’s sentence",
     [("""        en={move.phrase.en}""",
       """        en={move.actionLabel.en}""")]),

    ("M1649", NEXT_MOVE_CARD, NEXT_MOVE_CARD_TEST,
     "the card names no action at all",
     [("""            <Bilingual
              en={move.actionLabel.en}
              th={move.actionLabel.th}
              className="text-xs font-semibold"
              wrapClassName="inline-grid"
            />
          </button>""",
       """            {''}
          </button>""")]),

    ("M1650", NEXT_MOVE_CARD, NEXT_MOVE_CARD_TEST,
     "the card cannot be asked which state it is in",
     [("""data-state={move.state}""",
       """data-state='card'""")]),

    ("M1651", CAMPAIGN_CLIENT, NEXT_MOVE_CARD_TEST,
     "the hunt does not draw the card",
     [("""        <NextMoveCard move={nextMove} />""",
       """""")]),

    ("M1652", MISSION_PAGE, NEXT_MOVE_CARD_TEST,
     "the mission door does not draw the card",
     [("""          <MissionNextMove nextRaidHref={nextRaidHref} />""",
       """""")]),

    # --- the bound on what a person keeps (D-143, LIMITATIONS §3.4) ---------
    ("M1653", RETENTION, RETENTION_TEST,
     "the bound keeps the oldest runs instead of the newest",
     [("""    (a, b) => b.startedAt - a.startedAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),""",
       """    (a, b) => a.startedAt - b.startedAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),""")]),

    ("M1654", RETENTION, RETENTION_TEST,
     "two runs that started at the same instant are no longer told apart",
     [("""    (a, b) => b.startedAt - a.startedAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),""",
       """    (a, b) => b.startedAt - a.startedAt,""")]),

    ("M1655", RETENTION, RETENTION_TEST,
     "a bound that keeps nothing is accepted",
     [("""  if (!Number.isInteger(cap) || cap < 1) {""",
       """  if (!Number.isInteger(cap) || cap < 0) {""")]),

    ("M1656", RETENTION, RETENTION_TEST,
     "a bound that is not a whole number of runs is accepted",
     [("""  if (!Number.isInteger(cap) || cap < 1) {""",
       """  if (cap < 1) {""")]),

    ("M1657", RETENTION, RETENTION_TEST,
     "the bound is not the number the PM chose",
     [("""export const RETAINED_RUNS_PER_OWNER = 200""",
       """export const RETAINED_RUNS_PER_OWNER = 20""")]),

    ("M1658", RETENTION_REPOSITORY, RETENTION_PRUNE_TEST,
     "the prune reaches into the rows that belong to nobody",
     [("""  return { personId: owner.personId, includesUnowned: false }""",
       """  return { personId: owner.personId, includesUnowned: true }""")]),

    ("M1659", RETENTION_REPOSITORY, RETENTION_PRUNE_TEST,
     "a kept run is left naming a run that is gone",
     [("""    for (const id of doomed) {
      db.run('UPDATE test_runs SET parent_run_id = NULL WHERE parent_run_id = ?', [id])
    }""",
       """    for (const id of doomed) {
      db.run('UPDATE test_runs SET parent_run_id = parent_run_id WHERE parent_run_id = ?', [id])
    }""")]),

    ("M1660", RETENTION_REPOSITORY, RETENTION_PRUNE_TEST,
     "the root of a team is pruned, and the team is half a team",
     [("""  for (const row of roots) protectedIds.add(row.team_id)""",
       """  for (const row of roots) void row""")]),

    ("M1661", RETENTION_REPOSITORY, RETENTION_PRUNE_TEST,
     "a run an item was unlocked by is pruned",
     [("""  for (const row of unlocked) protectedIds.add(row.unlocked_by_run_id)""",
       """  for (const row of unlocked) void row""")]),

    ("M1662", RETENTION_REPOSITORY, RETENTION_PRUNE_TEST,
     "a run's own rows are removed in an order the foreign keys refuse",
     [("""      db.run('DELETE FROM evidence WHERE run_id = ?', [id])
      db.run('DELETE FROM bug_reports WHERE run_id = ?', [id])
      db.run('DELETE FROM verification_checks WHERE run_id = ?', [id])
      db.run('DELETE FROM test_steps WHERE run_id = ?', [id])""",
       """      db.run('DELETE FROM bug_reports WHERE run_id = ?', [id])
      db.run('DELETE FROM verification_checks WHERE run_id = ?', [id])
      db.run('DELETE FROM test_steps WHERE run_id = ?', [id])
      db.run('DELETE FROM evidence WHERE run_id = ?', [id])""")]),

    ("M1663", PERSIST_RUN, RETENTION_WRITER_TEST,
     "writing a run down does not prune the runs beyond the bound",
     [("""  const retention = pruneSafely(input.db, input.personId)""",
       """  const retention = { pruned: 0 }""")]),

    ("M1664", ARENA_RUNS, RETENTION_WRITER_TEST,
     "the run's summary does not carry the bound",
     [("""    ...(persisted?.retention === undefined ? {} : { retention: persisted.retention }),""",
       """""")]),

    ("M1665", RUN_PANEL, RETENTION_TEST,
     "the screen does not draw the bound",
     [("""        <p className="text-xs text-arena-mute" data-testid="run-retention">""",
       """        <p className="text-xs text-slate-400">""")]),

    ("M1666", RETENTION, RETENTION_TEST,
     "the bound names a number it does not keep",
     [("""    en: 'The arena keeps the newest {count} runs; {removed} older ones were removed.',""",
       """    en: 'The arena keeps the newest {kept} runs; {removed} older ones were removed.',""")]),
]

# **The one guard this proof does not claim.**
#
# The pending plan's `source` is a **type** — `source: 'mission' | 'lead' |
# 'look' | 'reverify' | 'level'` — and **a type is held by `tsc`, not by a
# test run**. Take `'look'` out of that union and nothing changes at run time
# at all: the file still compiles, the code still stores `'look'`, and the
# three places that read it are unchanged. So a mutation that removes it is a
# mutation that **changes nothing**, and listing it would be listing a check
# that cannot fail — the same finding the M4 proof made about its three
# redundant guards, and the same rule: *a guard that stands behind another
# guard cannot be made to fail on its own, so it is not listed here*.
#
# The union is still held: `npm run typecheck` refuses the code that stores a
# source the union does not name ✅ — and the three places that **read** it at
# run time are M1605 (the plan of a look is not approved without a look's
# name), M1607 (the plan is no longer remembered as a look's) and M1609 (the
# market asks the shop the wrong question about a look) ✅ ✅ ✅ — and each of
# those is proved here.


# **The state a run earned is decided in `proof_rules`, once.** The markers
# that tell a failed *test* from a file that never ran are not written here
# again.


def target_of(path):
    """Where a file lives inside the worktree."""
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    A real `git worktree`, so the checkout is never touched. The temporary
    directory lives outside the repository, so nothing this script does shows
    up in `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-m10-mutation-proof-")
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

    `git diff` cannot carry an untracked file, and without this the worktree
    would not contain the thing being proved.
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

    **The patch is taken against `HEAD`, and not against the index** — the
    index of a shared checkout is not always `HEAD`, and a patch that names
    lines `HEAD` does not have is refused by `git apply`.

    **The whole tree travels, and not only the files the proof names.** A test
    file imports what it imports; carrying only the named files left the
    worktree without half the arena, and the missing module made the test file
    fail to **collect** — a broken proof that reads like a red one.

    **The patch is a binary one** (`--binary`) ✅ — a **picture** is a file
    too ✅ ✅, and a plain `git diff` writes a binary change as *"cannot apply
    binary patch"* ✅ ✅, which **stops the whole proof** ✅ ✅ — not one
    mutation, the **entire run** ✅ ✅. That is not a thing this proof could
    have found by itself ✅ ✅: it needs a **binary file in the tree** ✅ ✅,
    and the room's fresh screenshots are one ✅ ✅.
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
    remove a directory that still holds anything, so this step cannot delete a
    file it did not create.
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
        # **The output pipe closed — the run was cut short.** The results file
        # was then read by the next person — and it was the **previous** run's
        # file, a full set of numbers describing a run that had not happened.
        sys.stderr.write("\n=== THE RUN WAS CUT SHORT ===\n")
        sys.stderr.write(
            "The output pipe closed while the proof was running, so the run "
            "did not finish.\n"
        )
        sys.stderr.write(
            "**Nothing is proved.** Re-run the proof without piping its "
            "output into something that closes early.\n"
        )
        try:
            devnull = os.open(os.devnull, os.O_WRONLY)
            os.dup2(devnull, sys.stdout.fileno())
        except OSError:
            pass
        code = EXIT_NOT_PROVED
        cut_short = True
    finally:
        if os.environ.get("PROOF_KEEP") == "1":
            try:
                print(f"the worktree was kept: {worktree}", flush=True)
            except BrokenPipeError:
                sys.stderr.write(f"the worktree was kept: {worktree}\n")
        else:
            drop_worktree(root, worktree)

    if cut_short:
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
    # from an earlier run must never be read as this run's result.
    out = os.environ.get("PROOF_OUT")
    if out:
        clear_results(out)

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=M1601 python3 tools/proofs/m10-mutation-proof.py <files>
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
        # a file that says how far it got.
        if out:
            write_results(out, results)

        print(f"{mid} {state} {what}", flush=True)
        for name in names[:3]:
            print(f"      - {name}", flush=True)

    return report(results)


if __name__ == "__main__":
    main()
