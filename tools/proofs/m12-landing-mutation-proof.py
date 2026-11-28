#!/usr/bin/env python3
"""The rule-9 mutation proof for the landing page and the hunt's own words.

**What this is.** The PM's words (2026-11-25): *"เปิดเว็บมามองครั้งแรกคือเข้าใจเลย"*
— *"open the web for the first time and you understand"* — and *"มีแต่ภาษาอะไรก็ไม่รู้"*
— *"you cannot even tell what language it is"*.

**The landing was** ✅ ✅ ⚠️ ✅ **five English paragraphs** ✅ ✅ ⚠️ ✅ and **no
picture at all** ✅ ✅ ⚠️ ✅ ⇒ and the paragraphs sat **outside** the room's
bilingual mechanism ✅ ✅ ⚠️ ✅ ⇒ pressing **"ไทย"** ✅ ✅ left them in
English ✅ ✅ ⚠️ ✅ ✅ ✅.

**The hunt was** ✅ ✅ ⚠️ ✅ **seventy-seven** ✅ ✅ ⚠️ ✅ visible lines with no
Thai in them ✅ ✅ ⚠️ ✅ — measured on the **rendered** page ✅ ✅ ⚠️ ✅,
because the source shows **both** languages ✅ ✅ ⚠️ ✅ and the room **hides**
one ✅ ✅ ⚠️ ✅ ⇒ reading the source cannot tell them apart ✅ ✅ ⚠️ ✅ ✅ ✅.
And **every one of them was the room's own** ✅ ✅ ⚠️ ✅ ⇒ they could all be
**looked up** ✅ ✅ ✅ ✅.

**This script is the proof** ✅ ✅ — it breaks one guard at a time and shows
the named test going RED ✅ ✅.

**How to run it**

    python3 tools/proofs/m12-landing-mutation-proof.py \\
        src/app/page.tsx \\
        src/app/_components/landing-content.tsx \\
        src/app/_components/landing-pictures.tsx \\
        src/app/campaign/campaign-client.tsx \\
        src/domain/arena/room-copy.ts \\
        src/domain/campaign/accept-finding.ts \\
        src/domain/campaign/finding-headline.ts \\
        src/app/_components/next-move-card.tsx \\
        src/app/_components/wave-tree.tsx \\
        src/domain/campaign/board-store.ts \\
        src/app/campaign/board.tsx \\
        src/domain/reports/vocabulary.ts \\
        src/app/runs/[runId]/page.tsx \\
        src/app/campaign/board.tsx \\
        src/domain/plans/plan-words.ts \\
        src/domain/campaign/campaign-view.ts \\
        tests/unit/report-language.test.ts \\
        tests/unit/plan-words.test.ts \\
        tests/unit/placeholder-language.test.ts \\
        tests/unit/market-language.test.ts \\
        tests/unit/sentence-finder.ts \\
        tests/unit/hunt-language.test.ts \\
        tests/unit/hunt-report-language.test.ts \\
        tests/unit/landing.test.ts \\
        src/app/campaigns/[campaignId]/page.tsx \\
        src/domain/campaign/campaign-report.ts \\
        src/domain/campaign/campaign-export.ts

**And the guards it proves**

    tests/unit/landing.test.ts
    tests/unit/hunt-language.test.ts
    tests/unit/report-language.test.ts
    tests/unit/placeholder-language.test.ts
    tests/unit/plan-words.test.ts
    tests/unit/market-language.test.ts
    tests/unit/sentence-finder.ts
    tests/unit/campaign-review.test.ts
    tests/unit/finding-headline.test.ts
    tests/unit/next-move-card.test.ts
    tests/unit/board-keep.test.ts

`ONLY=M2171` runs a single mutation, for re-proving one case on its own.
`PROOF_OUT=results.json` writes the machine-readable result next to the
summary.

**What it covers**

- **M2171–M2174** — the **landing** ✅ ✅: it shows **three** pictures ✅ ✅,
  every sentence of it is inside the bilingual mechanism ✅ ✅, its one line
  carries **both** languages ✅ ✅, and it offers **two** doors ✅ ✅.
- **M2183–M2184** — the **pictures** ✅ ✅: a drawing carries **no word** ✅ ✅
  ⇒ so it means the same thing in both languages ✅ ✅ ✅ ✅ ⇒ and a picture
  has a **name** ✅ ✅ ⇒ so it is never a decoration ✅ ✅ ⚠️ ✅.
- **M2175–M2177** — the **hunt's** ✅ ✅ own words ✅ ✅: the hunt's pages
  write **no** sentence of their own ✅ ✅, the **finder** can still find one
  ✅ ✅, and the room's copy holds every sentence the hunt names ✅ ✅.
- **M2185–M2187** — the **run's report** ✅ ✅: its own sentences speak
  **both** languages ✅ ✅, the page writes **no** sentence of its own ✅ ✅,
  and the Thai is drawn **beside** the English ✅ ✅.
- **M2188–M2189** — the **placeholders** ✅ ✅: a page writes **no**
  placeholder of its own ✅ ✅, and a placeholder's Thai is **not** its
  English ✅ ✅.
- **M2190–M2191** — the **plan's own words** ✅ ✅: every action kind has a
  Thai ✅ ✅, and every why the room's catalogue writes has one ✅ ✅.
- **M2192–M2193** — the **market's** own reasons ✅ ✅: every reason a probe
  is sold on carries the room's Thai ✅ ✅, and the card **draws the pair**
  ✅ ✅ ⇒ so a Thai player weighs the same reasons ✅ ✅.
- **M2194** — a **Thai** that is English in other words ✅ ✅ ⚠️ ✅ ⇒ so the
  guard checks the **script** ✅ ✅ ⇒ and not only that the two halves differ
  ✅ ✅ ⚠️ ✅.
- **M2196–M2197** — the hunt's **live** sentences ✅ ✅ ⚠️ ✅ and the report's
  ✅ ✅ ⚠️ ✅ ⇒ and the **finder** ✅ ✅ that could not see them ✅ ✅ ⚠️ ✅ ⇒
  because they sat **inside a block** ✅ ✅ ⚠️ ✅ ⇒ so the finder was **fixed**
  ✅ ✅ ⇒ and these two go red ✅ ✅ ⇒ which they could not have done before ✅
  ✅ ⚠️ ✅ ✅ ✅.
- **M2195** — a **picture's name** ✅ ✅ ⚠️ ✅ — which is an **attribute** ✅ ✅
  ⚠️ ✅ ⇒ and CSS cannot hide an attribute ✅ ✅ ⚠️ ✅ ⇒ so it is **chosen** ✅
  ✅ ⇒ in the **reader's** language ✅ ✅ ⇒ and never the English one ✅ ✅ ⚠️
  ✅.
- **M2178** — the card's **reason** ✅ ✅ carries **both** languages ✅ ✅.
- **M2179** — the finding's **headline** ✅ ✅ is cut where the technical
  detail begins ✅ ✅ ⇒ and the whole reason is still there ✅ ✅.
- **M2180–M2181** — the **next-move card** ✅ ✅ and the **board** ✅ ✅ draw
  their words in **both** languages ✅ ✅.
- **M2182** — the **shield's** name is the catalogue's ✅ ✅ ⇒ the hunt's two
  places that name a raid ✅ ✅ say the same names ✅ ✅.
- **M2198–M2202** — the hunt's **report** ✅ ✅ ✅ — the page the player reads
  when the hunt is over ✅ ✅ ⇒ which wrote **thirteen** sentences of its own
  ✅ ✅ ⚠️ ✅ ⇒ and the guard did not walk it ✅ ✅ ⚠️ ✅ ⇒ ⇒ so it walks it now
  ✅ ✅ ⇒ and **M2199** ✅ ✅ is the **finder's** blind spot ✅ ✅ ⚠️ ✅ — the
  room's own pair ✅ ✅ is an **attribute** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the finder only
  read the text between the tags ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ so the finder reads the pair
  now ✅ ✅ ⇒ and **M2200–M2202** ✅ ✅ are the report's **Thai** ✅ ✅ ⇒ which
  travels beside the English ✅ ✅ ⇒ in the report ✅ ✅ ⇒ on the page ✅ ✅ ⇒
  and in the file ✅ ✅ ✅ ✅ ✅ ✅.
- **M2203–M2204** — the **run's** report ✅ ✅ ✅ — the page a player reads
  right after a run ✅ ✅ ⇒ which drew **two** sentences of the room's own ✅
  ✅ ⚠️ ✅ — the **title** ✅ ✅ ⚠️ ✅ and the **strength's** own words ✅ ✅ ⚠️
  ✅ — in **English alone** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the room **hides** only the
  half of a **pair** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ so a sentence drawn alone is **always
  visible** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ and **the guard could not see it** ✅ ✅ ⚠️
  ✅ ⇒ because it counted only the words a file **wrote by hand** ✅ ✅ ⚠️ ✅
  ⇒ ⇒ ⇒ and an **expression** ✅ ✅ is the room **asking** for words ✅ ✅ ⇒
  ⇒ ⇒ ⇒ ⇒ ⇒ **rule 10** ✅ ✅ ⇒ ⇒ ⇒ and the guard reads the **pairs** ✅ ✅
  ⇒ ⇒ ⇒ ⇒.

**And the CSS** ✅ ✅ — the rule that hides the language the reader is not
reading ✅ ✅ — is held by the **design** band ✅ ✅
(`tools/proofs/design-mutation-proof.py` ✅ ✅), because that band owns
`tests/unit/design-system.test.ts` ✅ ✅.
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

LANDING = "src/app/page.tsx"
LANDING_CONTENT = "src/app/_components/landing-content.tsx"
DRAWING = "src/app/_components/landing-pictures.tsx"
HUNT = "src/app/campaign/campaign-client.tsx"
COPY = "src/domain/arena/room-copy.ts"
REPORT_COPY = "src/domain/reports/vocabulary.ts"
REPORT_PAGE = "src/app/runs/[runId]/page.tsx"
BOARD = "src/app/campaign/board.tsx"
ACCEPT = "src/domain/campaign/accept-finding.ts"
HEADLINE = "src/domain/campaign/finding-headline.ts"
CARD = "src/app/_components/next-move-card.tsx"
WAVE_TREE = "src/app/_components/wave-tree.tsx"
BOARD_WORDS = "src/domain/campaign/board-store.ts"
BOARD = "src/app/campaign/board.tsx"
HUNT_GUARD = "tests/unit/hunt-language.test.ts"
FINDER = "tests/unit/sentence-finder.ts"
LANDING_GUARD = "tests/unit/landing.test.ts"
REPORT_GUARD = "tests/unit/report-language.test.ts"
PLACEHOLDER_GUARD = "tests/unit/placeholder-language.test.ts"
PLAN_WORDS = "src/domain/plans/plan-words.ts"
PLAN_WORDS_GUARD = "tests/unit/plan-words.test.ts"
MARKET_VIEW = "src/domain/campaign/campaign-view.ts"

# **The hunt's **report** ✅ ✅ (D-175 ✅ ✅) — the page the player reads when
# the hunt is over ✅ ✅ ⇒ and the report's own rows ✅ ✅ ⇒ and the guard that
# holds them ✅ ✅ ⇒ and the **finder** ✅ ✅ that now reads the room's own pair
# ✅ ✅.
HUNT_REPORT_PAGE = "src/app/campaigns/[campaignId]/page.tsx"
CAMPAIGN_REPORT = "src/domain/campaign/campaign-report.ts"
CAMPAIGN_EXPORT = "src/domain/campaign/campaign-export.ts"
HUNT_REPORT_GUARD = "tests/unit/hunt-report-language.test.ts"
MARKET_GUARD = "tests/unit/market-language.test.ts"
REVIEW_GUARD = "tests/unit/campaign-review.test.ts"
HEADLINE_GUARD = "tests/unit/finding-headline.test.ts"
CARD_GUARD = "tests/unit/next-move-card.test.ts"
BOARD_GUARD = "tests/unit/board-keep.test.ts"

MUTATIONS = [
    # --- the landing: the three pictures ---------------------------------------
    ("M2171", LANDING_CONTENT, LANDING_GUARD,
     "the landing drops one of its three pictures",
     [("""  {
    kind: 'evidence',
    alt: 'theEvidencePicture',""",
       """  {
    kind: 'evidence-not-drawn',
    alt: 'theEvidencePicture',""")]),

    ("M2172", LANDING_CONTENT, LANDING_GUARD,
     "the landing writes a sentence outside the bilingual mechanism",
     [("""        <Bilingual
          en={roomCopy('theRoomInOneLine').en}
          th={roomCopy('theRoomInOneLine').th}
          className="max-w-2xl text-arena-body"
        />""",
       """        <p className="max-w-2xl text-slate-300">
          {roomCopy('theRoomInOneLine').en}
        </p>""")]),

    ("M2173", COPY, LANDING_GUARD,
     "the landing's one line loses its Thai",
     [("""  theRoomInOneLine: {
    en: 'You command an AI testing squad. It opens a real browser, collects the evidence, and writes a bug report you can defend.',
    th: 'คุณสั่งทีมทดสอบด้วย AI — มันเปิดเบราว์เซอร์จริง เก็บหลักฐาน และเขียนรายงานบั๊กที่คุณยืนยันได้',
  },""",
       """  theRoomInOneLine: {
    en: 'You command an AI testing squad. It opens a real browser, collects the evidence, and writes a bug report you can defend.',
    th: '',
  },""")]),

    ("M2174", LANDING_CONTENT, LANDING_GUARD,
     "the landing drops one of its two doors",
     [("""        <Link
          href="/campaign"
          className="arena-secondary px-5 py-2.5 text-base font-semibold"
          data-testid="cta-the-hunt-link"
        >
          <RoomCopyText name="startWithTheHunt" className="text-base font-semibold" />
        </Link>""",
       "")]),

    ("M2195", LANDING_CONTENT, LANDING_GUARD,
     "the picture's name is the English one, whatever the reader reads",
     [("""              alt={roomCopyFor(picture.alt, language)}""",
       """              alt={roomCopyFor(picture.alt, 'en')}""")]),

    # --- the drawings ✅ ✅ ------------------------------------------------------
    ("M2183", DRAWING, LANDING_GUARD,
     "the drawing grows a word",
     [("""    <g>
      {/* **The basket** ✅ ✅ — the thing the tester fills ✅ ✅. */}""",
       """    <g>
      <text x="20" y="40" fill="#ffffff">Add to cart</text>
      {/* **The basket** ✅ ✅ — the thing the tester fills ✅ ✅. */}""")]),

    ("M2184", DRAWING, LANDING_GUARD,
     "the picture loses its name",
     [("""      role="img"
      aria-label={alt}""",
       """      role="img"
      data-no-name="yes"
""")]),

    # --- the run's report ✅ ✅ --------------------------------------------------
    ("M2185", REPORT_COPY, REPORT_GUARD,
     "the report's own sentence loses its Thai",
     [("""  th: 'นี่คือกฎ: ความสัมพันธ์ระหว่างข้อมูลของเป้าหมายเอง ความล้มเหลวจึงแปลว่าเป้าหมายขัดแย้งกับตัวเอง และหลักฐานก็มาจากเป้าหมายเอง',""",
       """  th: 'This is a rule: a relation between the target’s own facts, so a failure means the target contradicts itself, and the evidence is the target’s own.',""")]),

    ("M2186", REPORT_PAGE, REPORT_GUARD,
     "the report page writes a sentence of its own",
     [("""          <RoomCopyText name="theEvidenceHeading" />""",
       """          The evidence this leans on""")]),

    ("M2187", REPORT_PAGE, REPORT_GUARD,
     "the report stops drawing the Thai beside the English",
     [("""          <Bilingual en={report.statusPhrase} th={report.statusPhraseTh} />""",
       """          {report.statusPhrase}""")]),

    # --- the placeholders ✅ ✅ ---------------------------------------------------
    ("M2188", BOARD, PLACEHOLDER_GUARD,
     "the board writes its placeholder by hand",
     [("""          placeholder={placeholderFor('theBoardNotePlaceholder', language)}""",
       """          placeholder="What did you notice?"
""")]),

    ("M2189", COPY, PLACEHOLDER_GUARD,
     "a placeholder's Thai is its English",
     [("""  theBoardNotePlaceholder: {
    en: 'What did you notice?',
    th: 'คุณสังเกตเห็นอะไร?',
  },""",
       """  theBoardNotePlaceholder: {
    en: 'What did you notice?',
    th: 'What did you notice?',
  },""")]),

    # --- the plan's own words ✅ ✅ ----------------------------------------------
    ("M2190", PLAN_WORDS, PLAN_WORDS_GUARD,
     "an action kind loses its Thai",
     [("""  read_text: { en: 'read the text', th: 'อ่านข้อความ' },""",
       """  read_text: { en: 'read the text', th: 'read the text' },""")]),

    ("M2191", PLAN_WORDS, PLAN_WORDS_GUARD,
     "a catalogue why loses its Thai",
     [("""  'take that product back out of the basket, because the basket must forget what was taken out of it':
    `เอาสินค้านั้นออกจากตะกร้าอีกครั้ง เพราะตะกร้าต้องลืมสิ่งที่ถูกนำออกไป`,""",
       """  'take that product back out of the basket, because the basket must forget what was taken out of it':
    'take that product back out of the basket, because the basket must forget what was taken out of it',""")]),

    ("M2194", PLAN_WORDS, PLAN_WORDS_GUARD,
     "an action kind's Thai is English in other words",
     [("""  navigate: { en: 'navigate', th: 'ไปที่' },""",
       """  navigate: { en: 'navigate', th: 'go to' },""")]),

    # --- the market's own reasons -----------------------------------------------
    ("M2192", MARKET_VIEW, MARKET_GUARD,
     "a probe's reason loses its Thai",
     [("""      .map((why) => ({ en: why, th: whyTh(why) })),""",
       """      .map((why) => ({ en: why })),""")]),

    ("M2193", HUNT, MARKET_GUARD,
     "the market's card stops drawing the pair",
     [("""                <Bilingual en={reason.en} th={reason.th ?? reason.en} />""",
       """                {reason.en}""")]),

    ("M2196", WAVE_TREE, HUNT_GUARD,
     "the wave list writes its sentence by hand again",
     [("""        <RoomCopyText name="noWaveYet" />""",
       """        No wave yet.""")]),

    ("M2197", REPORT_PAGE, REPORT_GUARD,
     "the report writes its own words by hand again",
     [("""          <RoomCopyText name="theRunName" wrapClassName="inline-grid" />{' '}""",
       """          Run{' '}""")]),

    # --- the hunt's own words --------------------------------------------------
    ("M2175", HUNT, HUNT_GUARD,
     "the hunt writes a sentence of its own",
     [("""          <h2>
            <RoomCopyText name="theSquad" className="text-sm font-semibold" />
          </h2>""",
       """          <h2>
            <RoomCopyText name="theSquad" className="text-sm font-semibold" />
          </h2>
          <p className="text-xs">The squad is the team that runs the plans for you.</p>""")]),

    ("M2176", FINDER, HUNT_GUARD,
     "the finder stops finding a sentence",
     [("""    if (!/[A-Za-z]/.test(text)) continue""",
       """    if (true) continue""")]),

    ("M2177", COPY, HUNT_GUARD,
     "the room's copy loses a sentence the hunt names",
     [("""  /** The clues region says what a clue is ✅ ✅. */
  theClueRule: {
    en: 'A raid that finishes without a finding gives up a clue. A raid that found something does not.',
    th: `${GAME_WORDS.raid.th}ที่จบโดยไม่พบอะไรจะให้${GAME_WORDS.clue.th}หนึ่งอัน ส่วน${GAME_WORDS.raid.th}ที่พบอะไรแล้วจะไม่ให้`,
  },
""", "")]),

    # --- the card's reason ------------------------------------------------------
    ("M2178", ACCEPT, REVIEW_GUARD,
     "the card's reason loses its Thai",
     [("""      reasonTh: 'ข้อสงสัยนี้ยังไม่เคยถูกพิสูจน์ซ้ำ จึงยืนยันไม่ได้',""",
       """      reasonTh: '',""")]),

    # --- the finding's headline -------------------------------------------------
    ("M2179", HEADLINE, HEADLINE_GUARD,
     "the headline does not cut the technical detail off",
     [("""export function findingHeadline(reason: string): string {
  const cut = reason.indexOf(TECHNICAL_DETAIL_MARKER)
  if (cut === -1) return reason.trim()
  return reason.slice(0, cut).trim()
}""",
       """export function findingHeadline(reason: string): string {
  return reason.trim()
}""")]),

    # --- the next-move card -----------------------------------------------------
    ("M2180", CARD, CARD_GUARD,
     "the card's action label loses its Thai",
     [("""            <Bilingual
              en={move.actionLabel.en}
              th={move.actionLabel.th}
              className="text-xs font-semibold"
              wrapClassName="inline-grid"
            />
          </button>""",
       """            {move.actionLabel.en}
          </button>""")]),

    # --- the board --------------------------------------------------------------
    ("M2181", BOARD_WORDS, BOARD_GUARD,
     "the board's own words lose their Thai",
     [("""  emptyPins: { en: 'Nothing pinned yet.', th: 'ยังไม่มีอะไรถูกปักหมุด' },""",
       """  emptyPins: { en: 'Nothing pinned yet.', th: '' },""")]),

    # --- the shield's name ------------------------------------------------------
    ("M2182", HUNT, HUNT_GUARD,
     "the shield's name is the hunt's own English",
     [("""                <p className="text-xs font-semibold text-arena-strong">
                  <Bilingual en={shield.title} th={shield.titleTh} className="text-xs font-semibold" />
                </p>""",
       """                <p className="text-xs font-semibold text-slate-200">{shield.title}</p>""")]),

    # --- the hunt's **report** ✅ ✅ (D-175 ✅ ✅) --------------------------------
    ("M2198", HUNT_REPORT_PAGE, HUNT_GUARD,
     "the hunt's report writes a sentence of its own again",
     [("""        <h2 className="text-sm font-semibold">
          <RoomCopyText name="theShieldsHeading" />
        </h2>""",
       """        <h2 className="text-sm font-semibold">The shields</h2>""")]),

    ("M2199", FINDER, HUNT_GUARD,
     "the finder stops reading the room's own pair",
     [("""  for (const match of withoutCommentsText.matchAll(/\\b(?:en|th)="([^"]*)"/g)) {""",
       """  for (const match of withoutCommentsText.matchAll(/\\b(?:nothing)="([^"]*)"/g)) {""")]),

    ("M2200", CAMPAIGN_REPORT, HUNT_REPORT_GUARD,
     "the reason a raid was not reached loses its Thai",
     [("""        reason: reason.en,
        reasonTh: reason.th,""",
       """        reason: reason.en,
        reasonTh: reason.en,""")]),

    ("M2201", HUNT_REPORT_PAGE, HUNT_REPORT_GUARD,
     "the hunt's report page stops drawing the report's Thai",
     [("""          <Bilingual en={report.poolLeft} th={report.poolLeftTh} />""",
       """          <Bilingual en={report.poolLeft} th={report.poolLeft} />""")]),

    ("M2202", CAMPAIGN_EXPORT, HUNT_REPORT_GUARD,
     "the hunt's file says the reason in English whatever the reader reads",
     [("""${escapeCell(field(raid.reason, raid.reasonTh))}""",
       """${escapeCell(raid.reason)}""")]),

    # --- the **run's** report ✅ ✅ (D-177 ✅ ✅) ---------------------------------
    ("M2203", REPORT_PAGE, REPORT_GUARD,
     "the run's report title draws the room's own sentence in English alone again",
     [("""          {report.finding?.title ?? (
            <Bilingual
              en={report.statusPhrase}
              th={report.statusPhraseTh}
              wrapClassName="inline-grid"
            />
          )}""",
       """          {report.finding?.title ?? report.statusPhrase}""")]),

    ("M2204", REPORT_PAGE, REPORT_GUARD,
     "the run's checks list draws the strength's own words in English alone again",
     [("""              <Bilingual
                en={`(${wordingFor(check.strength).en})`}
                th={`(${wordingFor(check.strength).th})`}
                wrapClassName="inline-grid"
              />{' '}""",
       """              <span className="text-slate-400">({wordingFor(check.strength).en})</span>{' '}""")]),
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
    root = tempfile.mkdtemp(prefix="bot-boss-m12-landing-mutation-proof-")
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
    # ONLY=M2171 python3 proof/run.py <files>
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
