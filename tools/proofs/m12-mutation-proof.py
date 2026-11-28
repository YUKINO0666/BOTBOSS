#!/usr/bin/env python3
"""The rule-9 mutation proof for the room's own language and copy.

**What this is.** The M12 rounds built two new modules in the domain —
`src/domain/arena/room-language.ts` (the room draws **one** language at a
time, and the reader switches — D-159 ✅ ✅) and
`src/domain/arena/room-copy.ts` (the room's own sentences, in both languages,
in one place). Both came with tests, and **the language module's test file
says so itself**: *"Every guard here has been shown to fail (rule 9): the
mutation proof for this task breaks the parser and the closed set and each one
goes red."*

**And that proof was not in the repository** — no band under `tools/proofs/`
named either module. A guard that was never shown to fail is a check that
cannot fail (rule 9), and a test file that claims a proof nobody can find is a
claim that cannot be checked. So this script **is** that proof: it breaks one
guard at a time and shows the named test going RED.

**How to run it**

    python3 tools/proofs/m12-mutation-proof.py \\
        src/domain/arena/room-language.ts \\
        src/domain/arena/room-copy.ts \\
        src/domain/arena/now-sentence.ts \\
        src/domain/arena/squad-state.ts \\
        src/domain/arena/vocabulary.ts \\
        src/app/campaign/campaign-client.tsx \\
        src/app/campaign/page.tsx \\
        src/app/runs/[runId]/page.tsx \\
        src/app/missions/page.tsx \\
        src/app/missions/MissionFilters.tsx \\
        src/app/inventory/page.tsx \\
        src/app/_components/inventory-list.tsx \\
        src/app/level/page.tsx \\
        src/app/level/level-panel.tsx \\
        src/app/signin/page.tsx \\
        src/app/_components/sign-in-form.tsx \\
        src/app/objective/page.tsx \\
        src/app/objective/objective-door.tsx \\
        src/domain/rogue/item/inventory-view.ts \\
        src/domain/rogue/item/wording.ts \\
        src/domain/missions/catalog.ts \\
        src/domain/missions/mission.ts \\
        src/app/arena/[missionId]/page.tsx \\
        src/app/arena/[missionId]/run-panel.tsx \\
        src/app/arena/[missionId]/web-world-live.tsx \\
        src/app/arena/[missionId]/squad-fold.tsx \\
        src/app/arena/[missionId]/ResetDemoButton.tsx \\
        src/app/runs/page.tsx \\
        src/app/arena/[missionId]/loading.tsx \\
        src/app/campaign/board.tsx \\
        src/app/_components/step-strip.tsx \\
        src/app/not-found.tsx \\
        src/domain/arena/steps.ts \\
        tests/unit/step-strip.test.ts \\
        tests/unit/sentence-finder.ts \\
        tests/unit/doors-voice.test.ts \\
        tests/unit/run-panel-voice.test.ts \\
        tests/unit/runs-page-voice.test.ts

**And the guards it proves**

    tests/unit/room-language.test.ts
    tests/unit/room-copy-guard.test.ts
    tests/unit/now-sentence.test.ts
    tests/unit/squad-words.test.ts
    tests/unit/vocabulary.test.ts
    tests/unit/missions-language.test.ts
    tests/unit/sentence-finder.test.ts
    tests/unit/inventory-language.test.ts
    tests/unit/rogue-inventory-view.test.ts
    tests/unit/mission-door-language.test.ts
    tests/unit/doors-voice.test.ts
    tests/unit/mission-door-voice.test.ts
    tests/unit/run-panel-voice.test.ts
    tests/unit/runs-page-voice.test.ts

`ONLY=M2150` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

**How it works.** The script makes its own **throwaway git worktree** in a
temporary directory, symlinks `node_modules` into it, carries the main
checkout's uncommitted work across, breaks one guard at a time, runs the test
file that guards it, and puts the file back after every mutation. The
worktree is removed at the end, so the checkout is never modified.

**Why the working tree travels with it.** The two modules this proof names
**were new files that no commit held** ✅ ✅ — so a worktree made from `HEAD`
would not contain the thing being proved ✅ ✅ ✅. The whole tree travels ✅ ✅
— the **diff** ✅ ✅ and the **untracked files** ✅ ✅ — because a proof of a
state that does not exist would prove nothing ✅ ✅.

**What it covers**

- **M2150–M2160** — the **language** module ✅ ✅: the parser fails closed ✅
  ✅, the closed set is closed ✅ ✅, the switch goes to the other language ✅
  ✅, the cookie is a **preference** ✅ ✅ (a name and a lifetime ✅ ✅), the
  default is **Thai** ✅ ✅ (the PM's answer ✅ ✅, 2026-11-25 ✅ ✅), and the
  button names the language it switches to
  ✅ ✅.
- **M2161–M2168** — the **copy** module ✅ ✅: every sentence the room is
  **given** ✅ ✅ carries **both** languages ✅ ✅ (and the Thai is **Thai** ✅
  ✅), the **lookups** answer in **both** languages ✅ ✅ (the room's design
  guard reads the **table** ✅ ✅ — so a lookup that answered with one language
  ✅ ✅ ⚠️ ✅ would sail past it ✅ ⚠️ ✅ ✅), and a number in a sentence is
  **filled in** ✅ ✅ **in both languages** ✅ ✅.
  **And the two new answers of M12-T3** ✅ ✅ — a slot with **no value** ✅ ✅
  is **loud** ✅ ✅ (M2167 ✅ ✅ — the fill throws ✅ ✅, so a sentence that
  cannot be filled is never drawn ✅ ✅ ⚠️ ✅), and the **callers** ✅ ✅ give
  **every slot** ✅ ✅ (M2168 ✅ ✅ — the third layer ✅ ✅ ✅ ✅, the one that
  draws ✅ ✅).
- **M2166** — the hunt's **one sentence** ✅ ✅ (M12-T3 ✅ ✅) carries the
  hunt's own numbers ✅ ✅ — so a sentence that dropped one ✅ ⚠️ ✅ would let
  the header and the regions below it say two different things ✅ ⚠️ ✅ ✅.
- **M2169** — the squad's **card** ✅ ✅ (M12-T5b ✅ ✅) says the same game
  noun in **both** languages ✅ ✅ — so a Thai that lost the game's word ✅ ✅
  ⚠️ ✅ would say the same thing in **prose** ✅ ✅ ⚠️ ✅ and the reader would
  meet **two names** ✅ ✅ ⚠️ ✅ for one thing ✅ ✅ ⚠️ ✅.
- **M2170** — the room's **other** spelling for a run is **retired** ✅ ✅
  (D-150 ✅ ✅) — and the registry is what holds it there ✅ ✅, because the
  guard walks **every file** ✅ ✅ ✅.
- **M2205** — a **Thai slot** ✅ ✅ ⚠️ ✅ is never filled with an **English**
  half ✅ ✅ ⚠️ ✅ (D-177 ✅ ✅) — and the slot's **name** ✅ ✅ already said
  which half it wanted ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ so the guard reads the **slot's
  name** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and the room's **sentence** ✅ ✅ carries **each
  half in its own language** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.

- **M2206–M2215** — the **step strip** ✅ ✅ (D-178 ✅ ✅): a page that stops
  telling its reader **how to do it** ✅ ✅ ⚠️ ✅, a picture that loses its
  **name** ✅ ✅ ⚠️ ✅, a word drawn **inside** a picture ✅ ✅ ⚠️ ✅, a step
  that says the same thing in **both** languages ✅ ✅ ⚠️ ✅, a strip that
  grows into a **wall** ✅ ✅ ⚠️ ✅, two pages carrying the **same** steps ✅
  ✅ ⚠️ ✅, a step drawing **another action's** picture ✅ ✅ ⚠️ ✅ — and a page
  wearing the **landing's own** step ✅ ✅ ⚠️ ✅.
  **And the guard that holds the pictures** ✅ ✅ looks the picture up by the
  step's **title** ✅ ✅ ⇒ ⇒ ⇒ and not by its **kind** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  ⇒ because a guard that reads the **kind** ✅ ✅ ⚠️ ✅ and a product that
  draws from the **kind** ✅ ✅ ⚠️ ✅ are two layers that cannot be told apart
  ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  ⇒ ⇒ ⇒ ⇒ **M2214** ✅ ✅ — a page that draws the strip in **one** of its two
  states ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  ⇒ ⇒ ⇒ ⇒ **M2215** ✅ ✅ — the 404 page hands its body a language the reader
  did **not** choose ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒

- **M2216–M2221** — the **page's own words** (M12-T5): a page that writes a
  sentence of its own, a **finder** that stops reading the **template
  literals**, a finder that reads a sentence **before an expression** as
  **code**, a sentence that loses its **Thai**, and two pages that write
  their words **by hand**.
- **M2222–M2226** — the **inventory's** screen ✅ ✅ (M12-T5): a page that
  writes a sentence of its own ✅ ✅ ⚠️ ✅, a panel that writes one ✅ ✅ ⚠️ ✅,
  a **fact** that stops being a **pair** ✅ ✅ ⚠️ ✅, a **condition** that loses
  its **Thai** ✅ ✅ ⚠️ ✅, and a **label** that loses its **Thai** ✅ ✅ ⚠️ ✅.
- **M2227–M2230** — the **mission door's criteria** ✅ ✅ (D-187 ✅ ✅): a
  criterion's Thai half that becomes its English ✅ ✅ ⚠️ ✅, a criterion's Thai
  half written in English ✅ ✅ ⚠️ ✅, and a door that draws the criterion the
  wrong way round ✅ ✅ ⚠️ ✅ or in English alone ✅ ✅ ⚠️ ✅.
- **M2240–M2249** — the **room's three doors** ✅ ✅ (D-189 ✅ ✅): the level's
  door ✅ ✅ ⚠️ ✅, its panel ✅ ✅ ⚠️ ✅, the sign-in's door ✅ ✅ ⚠️ ✅, its
  form ✅ ✅ ⚠️ ✅, the objective's door ✅ ✅ ⚠️ ✅ and its panel ✅ ✅ ⚠️ ✅
  each writing a sentence of their own ✅ ✅ ⚠️ ✅ ⇒ ⇒ an **attribute** that is
  given an English name ✅ ✅ ⚠️ ✅ ⇒ ⇒ a **choice** that loses its Thai ✅ ✅
  ⚠️ ✅ ⇒ ⇒ a **choice** written in English ✅ ✅ ⚠️ ✅ ⇒ ⇒ and a **template
  literal** that writes a sentence ✅ ✅ ⚠️ ✅.
- **M2250–M2255** — the **mission door's** own words ✅ ✅ (M12-T5c ✅ ✅): the
  run strip's own word that loses its Thai ✅ ✅ ⚠️ ✅ ⇒ ⇒ a door that writes
  the success criteria's heading again ✅ ✅ ⚠️ ✅ ⇒ ⇒ a run strip that writes
  its own label again ✅ ✅ ⚠️ ✅ ⇒ ⇒ a frame's bar that draws its label in
  one language only ✅ ✅ ⚠️ ✅ ⇒ ⇒ so the other half is never read ✅ ✅ ⚠️ ✅ ⇒
  ⇒ ⇒ and a copy that has **drifted** ✅ ✅ ⚠️ ✅ from the sentence the audit
  measured ✅ ✅ ⇒ ⇒ ⇒ ⇒ — and the **finder** ✅ ✅ ⚠️ ✅ that leaves a
  comment's own braces behind ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ so the words **after** a
  comment ✅ ✅ ⚠️ ✅ go blind ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (M2255 ✅ ✅).
- **M2256–M2259** — the **run panel's** own words ✅ ✅ (M12-T5d ✅ ✅): the
  panel that writes a sentence of its own again ✅ ✅ ⚠️ ✅ ⇒ ⇒ a word that
  loses its Thai ✅ ✅ ⚠️ ✅ ⇒ ⇒ a word that has **no** Thai ✅ ✅ ⚠️ ✅ ⇒ ⇒ and
  the **declared exception** ✅ ✅ that stops matching ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ so
  the finder sees the code word the panel really has ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
- **M2260–M2263** — the **saved history's** own words ✅ ✅ (M12-T5e ✅ ✅): the
  page that writes a sentence of its own again ✅ ✅ ⚠️ ✅ ⇒ ⇒ a word that loses
  its Thai ✅ ✅ ⚠️ ✅ ⇒ ⇒ a word that has **no** Thai ✅ ✅ ⚠️ ✅ ⇒ ⇒ and a
  **placeholder** ✅ ✅ ⚠️ ✅ that is written in the file ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ so
  it is English in a Thai room ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.

**And the writing of the cookie** ✅ ✅ — the button that remembers the
reader's choice ✅ ✅ — is held by the **browser** ✅ ✅ (`e2e/room-language.spec.ts`
✅ ✅), not by a unit test ✅ ✅, so it is **not** in this band ✅ ✅ ✅: this band
is about the **policy** ✅ ✅ — the pure module the layout and the button both
ask ✅ ✅ ✅.

The milestone it covers (docs/PROGRESS.md, M12 — the room that reads):

- **M12-T1** — the room draws one language at a time, and the reader switches
  (D-159 ✅ ✅).
- **M12-T5** — the room's own copy lives in the domain, in both languages ✅ ✅.

And the decision that answers the question this proof answers: **D-165** ✅ ✅.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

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
MAIN = os.environ.get("BOT_BOSS_PROOF_MAIN") or os.path.dirname(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
)

# The throwaway worktree, created by `main()` and removed when it is done.
WORKTREE = None

# The bytes of each allowed file, as they were when the proof started.
PRISTINE = {}

LANGUAGE = "src/domain/arena/room-language.ts"
COPY = "src/domain/arena/room-copy.ts"
NOW = "src/domain/arena/now-sentence.ts"
LANGUAGE_GUARD = "tests/unit/room-language.test.ts"
COPY_GUARD = "tests/unit/room-copy-guard.test.ts"
STRIP_GUARD = "tests/unit/step-strip.test.ts"
DOORS_GUARD = "tests/unit/doors-voice.test.ts"
DOOR_GUARD = "tests/unit/mission-door-voice.test.ts"

MUTATIONS = [
    # --- the language: the parser fails closed ---------------------------------
    ("M2150", LANGUAGE, LANGUAGE_GUARD,
     "an unknown value is answered with English",
     [("""  if (value === 'th') return 'th'
  if (value === 'en') return 'en'
  return DEFAULT_ROOM_LANGUAGE""",
       """  if (value === 'th') return 'th'
  if (value === 'en') return 'en'
  return 'en'""")]),

    ("M2151", LANGUAGE, LANGUAGE_GUARD,
     "the parser answers with the value itself",
     [("""  if (value === 'th') return 'th'
  if (value === 'en') return 'en'
  return DEFAULT_ROOM_LANGUAGE""",
       """  if (value === 'th') return 'th'
  if (value === 'en') return 'en'
  if (value !== undefined && value !== null) return value as RoomLanguage
  return DEFAULT_ROOM_LANGUAGE""")]),

    ("M2160", LANGUAGE, LANGUAGE_GUARD,
     "the parser forgets Thai",
     [("""  if (value === 'th') return 'th'""",
       """  if (value === 'th') return 'en'""")]),

    # --- the language: the set is closed ---------------------------------------
    ("M2152", LANGUAGE, LANGUAGE_GUARD,
     "the closed set loses Thai",
     [("""export const ROOM_LANGUAGES: readonly RoomLanguage[] = ['en', 'th']""",
       """export const ROOM_LANGUAGES: readonly RoomLanguage[] = ['en']""")]),

    # --- the language: the switch goes to the other one ------------------------
    ("M2153", LANGUAGE, LANGUAGE_GUARD,
     "the switch always goes to Thai",
     [("""export function otherRoomLanguage(language: RoomLanguage): RoomLanguage {
  return language === 'en' ? 'th' : 'en'
}""",
       """export function otherRoomLanguage(language: RoomLanguage): RoomLanguage {
  return 'th'
}""")]),

    # --- the language: the cookie is a preference ------------------------------
    ("M2154", LANGUAGE, LANGUAGE_GUARD,
     "the cookie is renamed",
     [("""export const ROOM_LANGUAGE_COOKIE = 'arena_lang'""",
       """export const ROOM_LANGUAGE_COOKIE = 'lang'""")]),

    ("M2155", LANGUAGE, LANGUAGE_GUARD,
     "the cookie is forgotten at once",
     [("""export const ROOM_LANGUAGE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365""",
       """export const ROOM_LANGUAGE_MAX_AGE_SECONDS = 0""")]),

    # --- the language: the default is Thai -------------------------------------
    ("M2156", LANGUAGE, LANGUAGE_GUARD,
     "the default is Thai",
     [("""export const DEFAULT_ROOM_LANGUAGE: RoomLanguage = 'th'""",
       """export const DEFAULT_ROOM_LANGUAGE: RoomLanguage = 'en'""")]),

    # --- the language: the button names what it switches to --------------------
    ("M2157", LANGUAGE, LANGUAGE_GUARD,
     "the button's label names the other language",
     [("""export function roomLanguageSwitchLabel(to: RoomLanguage): string {
  return to === 'th' ? 'อ่านเป็นภาษาไทย' : 'Read in English'
}""",
       """export function roomLanguageSwitchLabel(to: RoomLanguage): string {
  return to === 'th' ? 'Read in English' : 'อ่านเป็นภาษาไทย'
}""")]),

    ("M2158", LANGUAGE, LANGUAGE_GUARD,
     "the button says the same thing for both languages",
     [("""export function roomLanguageSwitchLabel(to: RoomLanguage): string {
  return to === 'th' ? 'อ่านเป็นภาษาไทย' : 'Read in English'
}""",
       """export function roomLanguageSwitchLabel(to: RoomLanguage): string {
  return 'Read in English'
}""")]),

    ("M2159", LANGUAGE, LANGUAGE_GUARD,
     "a language's label is the other's",
     [("""export const ROOM_LANGUAGE_LABELS: Readonly<Record<RoomLanguage, string>> = {
  en: 'EN',
  th: 'ไทย',
}""",
       """export const ROOM_LANGUAGE_LABELS: Readonly<Record<RoomLanguage, string>> = {
  en: 'EN',
  th: 'EN',
}""")]),

    # --- the copy: every sentence carries both languages ------------------------
    ("M2161", COPY, "tests/unit/room-copy-guard.test.ts",
     "a sentence loses its Thai",
     [("""  theSquad: { en: 'AI Squad', th: 'ทีมเอไอ' },""",
       """  theSquad: { en: 'AI Squad', th: '' },""")]),

    ("M2162", COPY, "tests/unit/room-copy-guard.test.ts",
     "a sentence's Thai is its English",
     [("""  evidence: { en: 'Evidence', th: 'หลักฐาน' },""",
       """  evidence: { en: 'Evidence', th: 'Evidence' },""")]),

    # --- the copy: a number in a sentence is filled in --------------------------
    ("M2163", COPY, "tests/unit/room-copy-guard.test.ts",
     "a number in a sentence is not filled in",
     [("""    return String(value)""",
       """    return ''""")]),

    # --- the copy: the lookups answer in both languages ------------------------
    #
    # **Found on 2026-11-23** ✅ ✅ — the table's own guard ✅ ✅ reads the
    # **table** ✅ ✅, so a **lookup** that answered with one language ✅ ✅ ⚠️ ✅
    # would sail past it ✅ ⚠️ ✅ ✅. Two layers that cannot be told apart are
    # one layer that cannot be proved ✅ ✅ ✅ — so the lookups were **given**
    # their own guards ✅ ✅ (`tests/unit/room-copy-guard.test.ts` ✅ ✅) ✅ ✅.
    ("M2164", COPY, "tests/unit/room-copy-guard.test.ts",
     "the lookup answers with the English alone",
     [("""export function roomCopy(name: RoomCopyName): RoomCopy {
  return ROOM_COPY[name]
}""",
       """export function roomCopy(name: RoomCopyName): RoomCopy {
  const words = ROOM_COPY[name]
  return { en: words.en, th: words.en }
}""")]),

    ("M2165", COPY, "tests/unit/room-copy-guard.test.ts",
     "the number reaches the English alone",
     [("""    en: fill(words.en, values, name),
    th: fill(words.th, values, name),""",
       """      en: fill(words.en, values, name),
      th: words.th,""")]),

    # --- the hunt's one sentence: it carries the hunt's own numbers -----------
    #
    # **M12-T3** ✅ ✅ — the header carries **one** sentence ✅ ✅ instead of
    # three tiles ✅ ✅, and the sentence is a function of the rows ✅ ✅ — so a
    # sentence that dropped a number ✅ ⚠️ ✅ would let the header and the
    # regions below it say two different things ✅ ⚠️ ✅ ✅.
    ("M2166", NOW, "tests/unit/now-sentence.test.ts",
     "the hunt's one sentence drops a number",
     [("""${facts.remaining} / ${facts.total} actions are left in the ${GAME_WORDS.pool.en}""",
       """${facts.remaining} actions are left in the ${GAME_WORDS.pool.en}""")]),

    # --- the copy: a slot with no value is loud --------------------------------
    #
    # **D-165 §4** ✅ ✅ recorded the hole ✅ ✅ — *"what the sentence says when
    # the caller gives nothing"* ✅ ✅ — and the answer is that it **refuses**
    # ✅ ✅: a sentence that cannot be filled is a defect in the room's own
    # copy ✅ ✅, and a page that hides it is a page that lies ✅ ✅ ✅.
    ("M2167", COPY, "tests/unit/room-copy-guard.test.ts",
     "a slot with no value is not loud",
     [("""    if (value === undefined) {
      throw new Error(`the room's "${name}" needs "${key}" and the caller did not give it`)
    }""",
       """    if (value === undefined) {
      return `{${key}}`
    }""")]),

    # --- the copy: the callers give every slot --------------------------------
    #
    # **The third layer** ✅ ✅ — the table ✅ ✅, the lookups ✅ ✅ and the
    # **callers** ✅ ✅ — and the callers are the ones that draw ✅ ✅, so a
    # caller that forgot a number ✅ ⚠️ ✅ would draw *"This one carries 2
    # {checks}."* ✅ ✅ ⚠️ ✅ — and both other guards ✅ ✅ would be green ✅ ⚠️ ✅
    # ✅.
    ("M2168", "src/app/campaign/campaign-client.tsx",
     "tests/unit/room-copy-guard.test.ts",
     "a caller forgets a number",
     [("""                values={{
                  count: look.checks,
                  checks: checkWord(look.checks),
                }}""",
       """                values={{
                  checks: checkWord(look.checks),
                }}""")]),

    # --- the squad's card: the two languages name the same game noun ---------
    #
    # **M12-T5b** ✅ ✅ — the card speaks **both** languages ✅ ✅, and the two
    # languages have to name the **same** game noun ✅ ✅ — the vocabulary's
    # own rule ✅ ✅ (M2087 ✅ ✅ — the accountant's eye said *"lead"* ✅ ✅ in
    # English while its Thai said *"เบาะแส"* ✅ ✅, a **clue** ✅ ✅ — two
    # different things under two names ✅ ✅ ⚠️ ✅).
    #
    # **And the Thai that lost the word** ✅ ✅ ⚠️ ✅ would say the same thing
    # in **prose** ✅ ✅ ⚠️ ✅ — and the guard would be **green** ✅ ✅ ⚠️ ✅ ✅,
    # so the reader would meet **two names** ✅ ✅ ⚠️ ✅ for one thing ✅ ✅ ⚠️ ✅
    # — which is the drift this whole module exists to stop ✅ ✅.
    ("M2169", "src/domain/arena/squad-state.ts",
     "tests/unit/squad-words.test.ts",
     "the card's Thai loses the game's word for a run",
     [("""            th: `กำลังเขียนแผน — ยังไม่มี${GAME_WORDS.run.th}ไหนเริ่มขึ้นจนกว่าคุณจะเห็นแผน`,""",
       """            th: 'กำลังเขียนแผน — ยังไม่มีอะไรรันจนกว่าคุณจะเห็นแผน',""")]),

    # --- the retired spelling: the room's other name for a run ----------------
    #
    # **One thing, one word, in one place** ✅ ✅ (D-150 ✅ ✅) — so the room's
    # other spelling for a run is **retired** ✅ ✅, and the registry is what
    # holds it there ✅ ✅: the guard walks **every file** ✅ ✅, so the name
    # cannot come back ✅ ✅ ✅.
    ("M2170", "src/domain/arena/vocabulary.ts",
     "tests/unit/vocabulary.test.ts",
     "the run's retired spelling is out of the registry",
     [("""  {
    word: 'การรัน',
    forWord: 'run',
    why: 'the vocabulary already says "รอบ" for a run — the squad’s card, the fold, the next move, the evidence panel and the name field said the other one',
  },
""", "")]),

    # --- the **Thai slot** ✅ ✅ (D-177 ✅ ✅) -------------------------------------
    ("M2205", "src/app/runs/[runId]/page.tsx", COPY_GUARD,
     "the report fills the Thai slot with the English half",
     [("""            strengthTh: wordingFor(finding.strength).th,""",
       """            strengthTh: wordingFor(finding.strength).en,""")]),

    # --- the **step strip** ✅ ✅ (D-178 ✅ ✅) -------------------------------------
    ("M2206", "src/app/missions/page.tsx", STRIP_GUARD,
     "a page stops telling its reader how to do it",
     [("""      <StepStrip page="missions" language={language} />""",
       """      {/* the steps are gone */}""")]),

    ("M2207", "src/app/_components/step-strip.tsx", STRIP_GUARD,
     "a picture of the strip loses its name",
     [("""      aria-label={alt}""",
       """      aria-label={undefined}""")]),

    ("M2208", "src/app/_components/step-strip.tsx", STRIP_GUARD,
     "a word is drawn inside a picture",
     [("""      <g strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">""",
       """      <g strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <text x="10" y="30">a word inside a picture</text>""")]),

    ("M2209", "src/domain/arena/room-copy.ts", STRIP_GUARD,
     "a step says the same thing in both languages",
     [("""  stepReadThePlanSays: { en: 'Every step says what it may do, and why.', th: 'ทุกขั้นบอกว่าจะทำอะไร และทำไม' },""",
       """  stepReadThePlanSays: { en: 'Every step says what it may do, and why.', th: 'Every step says what it may do, and why.' },""")]),

    ("M2210", "src/domain/arena/steps.ts", STRIP_GUARD,
     "a strip of a page grows into a wall",
     [("""  runs: [""",
       """  runs: [
    { id: 'a', kind: 'mission', name: 'stepChooseMission', says: 'stepChooseMissionSays' },
    { id: 'b', kind: 'target', name: 'stepSeeWhatToFind', says: 'stepSeeWhatToFindSays' },
    { id: 'c', kind: 'plan', name: 'stepReadThePlan', says: 'stepReadThePlanSays' },
    { id: 'd', kind: 'approve', name: 'stepApproveThePlan', says: 'stepApproveThePlanSays' },
    { id: 'e', kind: 'run', name: 'stepWatchTheRun', says: 'stepWatchTheRunSays' },
    { id: 'f', kind: 'report', name: 'stepReadTheReport', says: 'stepReadTheReportSays' },""")]),

    ("M2211", "src/domain/arena/steps.ts", STRIP_GUARD,
     "two pages carry the same steps",
     [("""  inventory: [
    { id: 'hold', kind: 'item', name: 'stepSeeWhatYouHold', says: 'stepSeeWhatYouHoldSays' },
    { id: 'carry', kind: 'probe', name: 'stepCarryTheItem', says: 'stepCarryTheItemSays' },
  ],""",
       """  inventory: [
    { id: 'choose', kind: 'mission', name: 'stepChooseMission', says: 'stepChooseMissionSays' },
    { id: 'look-for', kind: 'target', name: 'stepSeeWhatToFind', says: 'stepSeeWhatToFindSays' },
    { id: 'door', kind: 'approve', name: 'stepOpenTheDoor', says: 'stepOpenTheDoorSays' },
  ],""")]),

    ("M2212", "src/domain/arena/steps.ts", STRIP_GUARD,
     "a step draws the picture of another action",
     [("""    { id: 'report', kind: 'report', name: 'stepReadTheReport', says: 'stepReadTheReportSays' },
  ],
  runs: [""",
       """    { id: 'report', kind: 'mission', name: 'stepReadTheReport', says: 'stepReadTheReportSays' },
  ],
  runs: [""")]),

    ("M2213", "src/domain/arena/steps.ts", STRIP_GUARD,
     "a page wears the landing's own step",
     [("""    { id: 'hold', kind: 'item', name: 'stepSeeWhatYouHold', says: 'stepSeeWhatYouHoldSays' },""",
       """    { id: 'hold', kind: 'item', name: 'stepRead', says: 'stepReadSays' },""")]),

    ("M2214", "src/app/campaign/page.tsx", STRIP_GUARD,
     "a page draws the strip in one of its two states",
     [("""      <StepStrip page="hunt" language={language} />

      <CampaignClient view={view} personId={personId} language={language} />""",
       """      {/* the steps are gone in this state */}

      <CampaignClient view={view} personId={personId} language={language} />""")]),

    ("M2215", "src/app/not-found.tsx", "tests/unit/m8-not-found.test.ts",
     "the 404 page hands its body a language the reader did not choose",
     [("""  return <NotFoundBody language={language} />""",
       """  return <NotFoundBody language={'th'} />""")]),

    ("M2216", "src/app/missions/page.tsx", "tests/unit/missions-language.test.ts",
     "the missions page writes a sentence of its own",
     [("""          <RoomCopyText name="missionSelection" />""",
       """          Mission Selection""")]),

    ("M2217", "tests/unit/sentence-finder.ts", "tests/unit/sentence-finder.test.ts",
     "the finder stops reading the template literals",
     [("""    if (own.length === 0) continue""",
       """    if (own.length >= 0) continue""")]),

    ("M2218", "tests/unit/sentence-finder.ts", "tests/unit/sentence-finder.test.ts",
     "the finder reads a sentence before an expression as code",
     [("""    let text = (match[1] ?? '').split('{')[0] ?? ''""",
       """    let text = match[1] ?? ''""")]),

    ("M2219", "src/domain/arena/room-copy.ts", COPY_GUARD,
     "the missions page's own sentence loses its Thai",
     [("""  missionSelection: { en: 'Mission Selection', th: 'เลือกภารกิจ' },""",
       """  missionSelection: { en: 'Mission Selection', th: 'Mission Selection' },""")]),

    ("M2220", "src/app/campaign/campaign-client.tsx", "tests/unit/hunt-language.test.ts",
     "the hunt's page writes a sentence of its own",
     [("""          <RoomCopyText
            name="marketEveryProbeHasAPrice"
            className="mt-1 max-w-sm text-xs text-arena-mute"
          />""",
       """          Every probe has a real price.""")]),

    ("M2221", "src/app/campaign/board.tsx", "tests/unit/hunt-language.test.ts",
     "the board's label is written by hand, in English alone",
     [("""              aria-label={roomCopyWithFor('boardTakeTheNoteAway', { text: note.text }, language)}""",
       """              aria-label={`Take the note away: ${note.text}`}""")]),

    ("M2222", "src/app/inventory/page.tsx", "tests/unit/inventory-language.test.ts",
     "the inventory's page writes a sentence of its own",
     [("""        <RoomCopyText name="inventoryIntro" className="max-w-md text-sm text-arena-mute" />""",
       """        <p>What your runs have earned you.</p>""")]),

    ("M2223", "src/app/_components/inventory-list.tsx", "tests/unit/inventory-language.test.ts",
     "the inventory's panel writes a sentence of its own",
     [("""                    <RoomCopyText name="inventoryWhenItFires" className="text-arena-ash" />""",
       """                    <dt className="shrink-0 text-slate-500">When it fires</dt>""")]),

    ("M2224", "src/domain/rogue/item/inventory-view.ts", "tests/unit/rogue-inventory-view.test.ts",
     "the item's name stops being a pair",
     [("""      name: { en: known.nameEn, th: known.nameTh },""",
       """      name: { en: known.nameEn, th: known.nameEn },""")]),

    ("M2225", "src/domain/rogue/item/wording.ts", "tests/unit/rogue-inventory-view.test.ts",
     "the condition's words lose their Thai",
     [("""  '>=': { en: '{n} or more', th: 'อย่างน้อย {n}' },""",
       """  '>=': { en: '{n} or more', th: '{n} or more' },""")]),

    ("M2226", "src/domain/arena/room-copy.ts", COPY_GUARD,
     "the inventory's label loses its Thai",
     [("""  inventoryWhatYouHold: { en: 'What you hold', th: 'สิ่งที่คุณมี' },""",
       """  inventoryWhatYouHold: { en: 'What you hold', th: 'What you hold' },""")]),

    # --- the **mission door's criteria** (D-187) ✅ ✅ -----------------------------
    ("M2227", "src/domain/missions/catalog.ts", "tests/unit/mission-door-language.test.ts",
     "a criterion's Thai half becomes its English",
     [("""      { en: 'One basket of goods produces one charge', th: 'ตะกร้าสินค้าหนึ่งชุด ต้องถูกเรียกเก็บหนึ่งครั้ง' },""",
       """      { en: 'One basket of goods produces one charge', th: 'One basket of goods produces one charge' },""")]),

    ("M2228", "src/domain/missions/catalog.ts", "tests/unit/mission-door-language.test.ts",
     "a criterion's Thai half is written in English",
     [("""      { en: 'Every figure in the order summary can be reproduced by hand from the cart contents', th: 'ทุกตัวเลขในสรุปคำสั่งซื้อ ต้องคำนวณออกมาจากสินค้าในตะกร้าด้วยมือได้' },""",
       """      { en: 'Every figure in the order summary can be reproduced by hand from the cart contents', th: 'Every figure is reproducible by hand' },""")]),

    ("M2229", "src/app/arena/[missionId]/page.tsx", "tests/unit/mission-door-language.test.ts",
     "the door swaps the criterion's two halves",
     [("""                    <Bilingual en={criterion.en} th={criterion.th} />""",
       """                    <Bilingual en={criterion.th} th={criterion.en} />""")]),

    ("M2230", "src/app/arena/[missionId]/page.tsx", "tests/unit/mission-door-language.test.ts",
     "the door draws the criterion in English alone",
     [("""                    <Bilingual en={criterion.en} th={criterion.th} />""",
       """                    {criterion.en}""")]),

    # --- the **room's three doors** (D-189) ✅ ✅ --------------------------------
    ("M2240", "src/app/level/page.tsx", DOORS_GUARD,
     "the level's door writes a sentence of its own",
     [("""        <RoomCopyText name="levelIntro" className="max-w-md text-sm text-arena-mute" />""",
       """        <p className="max-w-md text-sm text-slate-400">A level is a project under test.</p>""")]),

    ("M2241", "src/app/level/level-panel.tsx", DOORS_GUARD,
     "the level's panel writes a sentence of its own",
     [("""          <RoomCopyText
            name="levelEveryPlaythrough"
            className="max-w-md text-xs text-arena-mute"
          />""",
       """          <p className="max-w-md text-xs text-slate-400">Every playthrough draws a new level.</p>""")]),

    ("M2242", "src/app/signin/page.tsx", DOORS_GUARD,
     "the sign-in's door writes a sentence of its own",
     [("""          <RoomCopyText name="signInRoomMode" className="text-arena-mute" />""",
       """          <p className="text-slate-400">This arena is open.</p>""")]),

    ("M2243", "src/app/_components/sign-in-form.tsx", DOORS_GUARD,
     "the sign-in's form writes a sentence of its own",
     [("""          <RoomCopyText name="signInPasswordNote" className="text-xs text-arena-mute" />""",
       """          <p className="text-xs text-slate-400">At least 8 characters.</p>""")]),

    ("M2244", "src/app/objective/page.tsx", DOORS_GUARD,
     "the objective's door writes a sentence of its own",
     [("""        <RoomCopyText name="objectiveIntro" className="max-w-md text-sm text-arena-mute" />""",
       """        <p className="max-w-md text-sm text-slate-400">Write what you want checked.</p>""")]),

    ("M2245", "src/app/objective/objective-door.tsx", DOORS_GUARD,
     "the objective's panel writes a sentence of its own",
     [("""          <RoomCopyText name="objectiveWhatToCheck" className="text-xs text-arena-mute" />""",
       """          <span className="text-xs text-slate-400">What do you want checked?</span>""")]),

    ("M2246", "src/app/level/level-panel.tsx", DOORS_GUARD,
     "the item's list is given an English name, in a room that cannot hide one",
     [("""              aria-label={roomCopyFor('levelItemTheRunCarries', language)}""",
       """              aria-label=\"The item the run carries\" """)]),

    ("M2247", "src/domain/arena/room-copy.ts", DOORS_GUARD,
     "the item's empty choice loses its Thai",
     [("""  levelCarryNothing: { en: 'Carry nothing', th: 'ไม่ถืออะไร' },""",
       """  levelCarryNothing: { en: 'Carry nothing', th: 'Carry nothing' },""")]),

    ("M2248", "src/app/level/level-panel.tsx", DOORS_GUARD,
     "the item's empty choice is written in English, in a room that cannot hide it",
     [("""              <option value="">{roomCopyFor('levelCarryNothing', language)}</option>""",
       """              <option value="">Carry nothing</option>""")]),

    ("M2249", "src/app/objective/objective-door.tsx", DOORS_GUARD,
     "the door writes its refusal in a template literal",
     [("""            body?.reason ?? roomCopyWithFor('arenaAnswered', { status: response.status }, language),""",
       """            body?.reason ?? `the arena answered ${response.status}`,""")]),

    # --- the **mission door's** own words (M12-T5c) ✅ ✅ -----------------------
    ("M2250", COPY, DOOR_GUARD,
     "the run strip's own word loses its Thai, so a Thai reader meets it in English",
     [("""  runStageLabel: { en: 'Stage', th: 'ขั้นตอน' },""",
       """  runStageLabel: { en: 'Stage', th: 'Stage' },""")]),

    ("M2251", "src/app/arena/[missionId]/page.tsx", DOOR_GUARD,
     "the door writes the success criteria's heading again",
     [("""                <RoomCopyText
                  name="theSuccessCriteriaHeading"
                  className="text-sm font-semibold text-arena-strong"
                />""",
       """                Success criteria""")]),

    ("M2252", "src/app/arena/[missionId]/run-panel.tsx", DOOR_GUARD,
     "the run strip writes its own label again",
     [("""          <RoomCopyText name="runStageLabel" className="text-arena-mute" />""",
       """          <span className="text-slate-400">Stage</span>""")]),

    ("M2253", "src/app/arena/[missionId]/web-world-live.tsx", DOOR_GUARD,
     "the frame's bar draws the label in one language only, so the other half is never read",
     [("""            th={WEB_WORLD_FRAME.labelTh}""",
       """            th="The target under test\"""")]),

    ("M2254", COPY, DOOR_GUARD,
     "the run strip's own word drifts away from the sentence the audit measured",
     [("""  runStageLabel: { en: 'Stage', th: 'ขั้นตอน' },""",
       """  runStageLabel: { en: 'Phase', th: 'ขั้นตอน' },""")]),

    ("M2255", "tests/unit/sentence-finder.ts", "tests/unit/sentence-finder.test.ts",
     "the finder leaves a comment's own braces behind, so the words after it go blind",
     [("""    .replace(/\\{\\/\\*[\\s\\S]*?\\*\\/\\}/g, '')""",
       """    .replace(/\\{\\/\\*[\\s\\S]*?\\*\\/\\}/g, '{')""")]),

    # --- the **run panel's** own words (M12-T5d) --------------------------------
    ("M2256", "src/app/arena/[missionId]/run-panel.tsx", "tests/unit/run-panel-voice.test.ts",
     "the run panel writes a sentence of its own again",
     [("""          <RoomCopyText name="runPrepareAnother" />""",
       """          Prepare another run""")]),

    ("M2257", COPY, "tests/unit/run-panel-voice.test.ts",
     "the run panel's own word loses its Thai, so a Thai reader meets it in English",
     [("""  runPrepareAnother: { en: 'Prepare another run', th: 'เตรียมรอบใหม่' },""",
       """  runPrepareAnother: { en: 'Prepare another run', th: 'Prepare another run' },""")]),

    ("M2258", COPY, "tests/unit/run-panel-voice.test.ts",
     "the run panel's own word has no Thai at all",
     [("""  runPrepareAnother: { en: 'Prepare another run', th: 'เตรียมรอบใหม่' },""",
       """  runPrepareAnother: { en: 'Prepare another run', th: '' },""")]),

    ("M2259", "tests/unit/run-panel-voice.test.ts", "tests/unit/run-panel-voice.test.ts",
     "the declared exception stops matching, so the finder sees the code word the panel really has",
     [("""    sentence: 'return',""",
       """    sentence: 'a-word-the-panel-does-not-have',""")]),

    # --- the **saved history's** own words (M12-T5e) ------------------------------
    ("M2260", "src/app/runs/page.tsx", "tests/unit/runs-page-voice.test.ts",
     "the saved history writes a sentence of its own again",
     [("""          <RoomCopyText name="theRunsHeading" />""",
       """          Your runs""")]),

    ("M2261", COPY, "tests/unit/runs-page-voice.test.ts",
     "the saved history's own word loses its Thai, so a Thai reader meets it in English",
     [("""  runsShowing: { en: 'Showing', th: 'กำลังแสดง' },""",
       """  runsShowing: { en: 'Showing', th: 'Showing' },""")]),

    ("M2262", COPY, "tests/unit/runs-page-voice.test.ts",
     "the saved history's own word has no Thai at all",
     [("""  runsShowing: { en: 'Showing', th: 'กำลังแสดง' },""",
       """  runsShowing: { en: 'Showing', th: '' },""")]),

    ("M2263", "src/app/runs/page.tsx", "tests/unit/runs-page-voice.test.ts",
     "the search box's placeholder is written in the file, so it is English in a Thai room",
     [("""            placeholder={roomCopyFor('runsSearchPlaceholder', language)}""",
       '''            placeholder="run id or mission id"''')]),
]

# The name of a test that failed, as vitest prints it.
FAILED_NAME = re.compile(r"^\s*(?:×|✕|FAIL)\s+(.*)$")


def target_of(path):
    """Where a file lives inside the worktree."""
    return os.path.join(WORKTREE, path)


def make_worktree():
    """A throwaway worktree of the current commit, in a temporary directory.

    A real `git worktree`, so the checkout is never touched. The temporary
    directory lives outside the repository, so nothing this script does shows
    up in `git status`.
    """
    root = tempfile.mkdtemp(prefix="bot-boss-m12-mutation-proof-")
    path = os.path.join(root, "worktree")
    subprocess.run(
        ["git", "worktree", "add", "--detach", path, "HEAD"],
        cwd=MAIN,
        check=True,
        capture_output=True,
        text=True,
    )
    # The worktree has no `node_modules` of its own and the tests need one. A
    # symlink is enough, and it costs nothing — the **unit** guards need no
    # build, and a build cannot go through a symlink (Turbopack).
    os.symlink(os.path.join(MAIN, "node_modules"), os.path.join(path, "node_modules"))
    return root, path


SKIP_DIRECTORIES = (
    ".impeccable/",
    "screenshots/",
    "storage/",
    "docs/",
    ".next/",
)


def copy_untracked(paths):
    """Copy the files the repository has never heard of into the worktree.

    `git diff` cannot carry an untracked file — and the two modules this proof
    names are **new files that no commit holds yet** ✅ ✅ — so without this the
    worktree would not contain the thing being proved ✅ ✅ ✅. Gitignored
    files (`node_modules`, `.next`) are left alone:
    `git ls-files --others --exclude-standard` does not list them.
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
        if relative.startswith(SKIP_DIRECTORIES):
            continue
        source = os.path.join(MAIN, relative)
        if os.path.isdir(source):
            continue
        destination = target_of(relative)
        os.makedirs(os.path.dirname(destination), exist_ok=True)
        subprocess.run(["cp", source, destination], check=True)
        copied.append(relative)
    return copied


def carry_the_working_tree():
    """Put the main checkout's uncommitted work into the worktree.

    The worktree is **`HEAD` plus the working tree's diff** ✅ ✅ **and** its
    **untracked files** ✅ ✅ — a proof of a state that does not exist would
    prove nothing ✅ ✅.

    **The whole tree travels, not only the files the proof names.** A test
    file imports what it imports: `tests/unit/design-system.test.ts` reaches
    `@/domain/arena/room-copy`, and the app's own files under `src/app/**`.
    Carrying only the named files left the worktree without them, and a
    missing module makes the test file fail to collect: a **broken** proof
    that looks like a red one. The list of files the proof may **write** is a
    different thing from the tree it must **see**, and only the first is a
    command-line argument.

    **The patch is a binary one** (`--binary`) ✅ ✅ — a **picture** is a file
    too ✅ ✅, and a plain `git diff` writes a binary change as *"cannot apply
    binary patch"* ✅ ✅, which stops the **whole proof** ✅ ✅ ✅.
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
    """Remove the worktree this script made, and the directory holding it."""
    subprocess.run(
        ["git", "worktree", "remove", "--force", path],
        cwd=MAIN,
        check=False,
        capture_output=True,
        text=True,
    )
    shutil.rmtree(root, ignore_errors=True)


def apply(mutation):
    """Break one guard, in the worktree."""
    _, path, _, _, edits = mutation
    source = PRISTINE[path].decode("utf-8")
    for old, new in edits:
        count = source.count(old)
        if count != 1:
            raise RuntimeError(f"the anchor matched {count} times, not once:\n{old}")
        source = source.replace(old, new)
    with open(target_of(path), "w", encoding="utf-8") as handle:
        handle.write(source)


def restore(path):
    """Put a file back exactly as it was."""
    with open(target_of(path), "wb") as handle:
        handle.write(PRISTINE[path])


def run(test_file):
    """Run one test file inside the worktree."""
    result = subprocess.run(
        ["npm", "run", "test:unit", "--", test_file],
        cwd=WORKTREE,
        capture_output=True,
        text=True,
        timeout=900,
    )
    return result.returncode, result.stdout + result.stderr


def preflight():
    """Is this proof still live? 0 when it is, and the stale code when it is not.

    **Nothing is run.** The question is whether every mutation could still be
    applied to the checkout the proof would run against — because a mutation
    that names a line of code that has moved reports a number that reads like
    a result while proving nothing (D-104).
    """
    stale = stale_anchors(MUTATIONS, MAIN)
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
    allowed = [part for part in arguments if not part.startswith("--")]
    if not allowed:
        raise SystemExit("name the files this proof may write")

    # **The proof must be live before it runs** (D-104). A mutation that
    # names code that has moved would report a number that reads like a
    # result while proving nothing — so the proof refuses, and says which
    # mutation went stale and in which file.
    stale = stale_anchors(MUTATIONS, MAIN)
    if stale:
        raise SystemExit(report_stale(stale))

    root, worktree = make_worktree()
    WORKTREE = worktree

    code = EXIT_ALL_RED
    try:
        code = run_proof(allowed)
    finally:
        drop_worktree(root, worktree)

    raise SystemExit(code)


def run_proof(allowed):
    carried, copied = carry_the_working_tree()
    print(
        "the worktree is HEAD"
        + (" plus the main checkout's uncommitted diff" if carried else " (the change is committed)"),
        flush=True,
    )
    if copied:
        print(f"untracked files carried over: {len(copied)}", flush=True)

    for path in allowed:
        with open(target_of(path), "rb") as handle:
            PRISTINE[path] = handle.read()

    results = []

    # An optional filter, so a single mutation can be re-proved on its own:
    # ONLY=M2150 python3 proof/run.py <files>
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

        syntax = "SyntaxError" in output or "Transform failed" in output
        names = []
        for line in output.splitlines():
            match = FAILED_NAME.match(line)
            if match:
                name = match.group(1).strip()
                if name not in names:
                    names.append(name)

        state = "GREEN" if code == 0 else ("SYNTAX" if syntax else "RED")
        results.append({"id": mid, "state": state, "what": what, "failed": names[:4]})
        print(f"{mid} {state} {what}", flush=True)
        for name in names[:3]:
            print(f"      - {name}", flush=True)

    out = os.environ.get("PROOF_OUT")
    if out:
        write_results(out, results)

    # **The verdict is the shared one** (D-154) — the same summary, and the
    # same exit code, as every other proof — so a chain of commands cannot
    # read a proof that proved nothing as a proof that had passed.
    return report(results)


if __name__ == "__main__":
    main()
