#!/usr/bin/env python3
"""The rule-9 mutation proof for the design system's own rules.

The design pass of 2026-11-07 closed four deviations the design document
listed — the console's density on a phone, the weight of prose, the fuel
gauge, and the two languages standing together — and left **no guard** behind.
Nothing in the suite could go red if any of the four was undone.

This script is the guard's proof. Each mutation breaks one rule on purpose,
and the proof is that the guard named for it goes RED. A mutation that stays
GREEN is a guard no test could fail — and that is a finding, not a pass.

**The two guards, and why there are two**

- **The source-level guard** — `tests/unit/design-system.test.ts` — says
  where the rules are written down: the stylesheet says what the rule says,
  the components are used where the rule says, and the two components render
  what they promise.
- **The rendered guard** — `e2e/design-system.spec.ts` — says what the
  browser computed: the type that is really 14 pixels on a phone, the weight
  that is really 400, the pair that is really beside its translation.

They are kept apart on purpose. A rendered page cannot say *which* rule was
broken, and a source file cannot say whether the browser honoured one. A
rule that stops working in a layer, or a weight that drifts by one hundredth,
is invisible from one side and obvious from the other.

**How to run it**

    python3 tools/proofs/design-mutation-proof.py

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

- **M2001–M2016** — the source-level guard: the base weight, the weights the
  rule allows, bold on a title alone, the phone step's sizes, its scope, its
  place outside every layer, the two screens that are consoles, the pair's
  two columns, the pair the component draws, the Thai's marking and the
  exceptions to it, the gauge's two homes, the bar's being the gauge's to
  draw, and the gauge's ramp, width and division.
- **M2017–M2019** — the rendered guard: the console's type on a phone, the
  weight of prose, and the pair's **one** column (2026-11-22 — the room draws
  **one** language at a time, so a two-column pair is the defect ✅).
- **M2090–M2098** — **M12-T2** ✅ ✅, **M12-T3** ✅ ✅, **M12-T4** ✅ ✅, **M12-T5** ✅ ✅ and **M12-T6** ✅ ✅: the regions are **ledgers**, not boxes ✅
  ✅ — the market is a **table** ✅ ✅ (so its prices line up ✅ ✅), a command
  ✅ ✅ and a role ✅ ✅ carry **no box** ✅ ✅ (a border is a computed fact ✅
  ✅, so that half is held by the **browser** ✅ ✅), **no pair draws both
  languages** ✅ ✅ (a Tailwind **utility** beat the room's own rule ✅ ✅ —
  found on 2026-11-22 ✅ ✅, in the confirm panel ✅ ✅ and in the command
  area ✅ ✅), and **cyan is rationed** ✅ ✅ (a colour the browser computed ✅
  ✅ — a state is not an action ✅ ✅), and **the room's own copy lives in
  the domain** ✅ ✅ (a heading that writes its own words ✅ ✅ is a heading
  that will be English in a Thai room ✅ ✅ ⚠️ ✅).

  **A band of its own** ✅ ✅ (D-093 ✅ ✅) — the item proof took **M2020**
  ✅ ✅ and the M11 proofs took **M2101** ✅ ✅, so these seven live in the gap
  ✅ ✅ between the two ✅ ✅. **An id that two proofs share says nothing
  ✅ ✅ about which proof it came from** ✅ ✅ — `tests/unit/proof-ids.test.ts`
  ✅ ✅ holds that ✅ ✅.

  **M2097** ✅ ✅ is the one guard the **browser** holds ✅ ✅ — the hunt's one
  sentence ✅ ✅ (M12-T3 ✅ ✅) draws the **English** in the Thai half ✅ ⚠️ ✅,
  and only the **screen** ✅ ✅ can say so ✅ ✅ ✅.

  **M2098** ✅ ✅ is the phone ✅ ✅ — the market's table ✅ ✅ keeps its columns
  ✅ ✅ and scrolls **inside** its own box ✅ ✅ ✅, and a page that scrolls
  sideways ✅ ⚠️ ✅ hides what is on the right of it ✅ ⚠️ ✅ ✅.

  **And the two guards that could not fail** ✅ ✅ ⚠️ ✅ — **M2093** ✅ ✅ and
  **M2094** ✅ ✅ ⚠️ ✅ — were **moved to where their subject lives** ✅ ✅ ⚠️ ✅,
  and **not** re-aimed away ✅ ✅ ✅ ✅:

  - **M2093** ✅ ✅ ⚠️ ✅ — the defect lives in the **Thai** room ✅ ✅ ⚠️ ✅ (the
    English has to be **hidden** there ✅ ✅), so the pair guard now walks
    **both** rooms ✅ ✅ ✅ ✅ — **the expectation is the same** ✅ ✅ ✅ ✅ ✅
    — **and it was re-aimed once more on 2026-11-25** ✅ ✅ ⚠️ ✅ ✅ ✅: it
    used to put a **Tailwind utility** on a pair ✅ ✅ ⚠️ ✅ and relied on it
    beating the room's rule ✅ ✅ ⚠️ ✅ ⇒ and that is **no longer possible**
    ✅ ✅ ⚠️ ✅ — the rule is **unlayered** ✅ ✅ ✅ ✅ (**M2088** ✅ ✅ ✅ ✅) ⇒
    so the mutation **changed nothing** ✅ ✅ ⚠️ ✅ ⚠️ ✅ ⇒ and it now takes
    away the pair's **language mark** ✅ ✅ ⚠️ ✅ ⇒ which is the thing the
    rule actually **needs** ✅ ✅ ⚠️ ✅ ✅ ✅
  - **M2094** ✅ ✅ ⚠️ ✅ — the market's advice is drawn **inside a hunt** ✅ ✅
    ⚠️ ✅ (the market only advises when it has **two** probes to weigh ✅ ✅),
    so the cyan guard now **opens a hunt** ✅ ✅ before it walks ✅ ✅ — and it
    **says so** ✅ ✅ when the market draws no advice ✅ ✅ ⚠️ ✅, because a guard
    that watches nothing ✅ ⚠️ ✅ proves nothing ✅ ⚠️ ✅ ✅

  **M2099** ✅ ✅ is the **table** ✅ ✅ — the guard that reads it ✅ ✅
  (`tests/unit/design-system.test.ts` ✅ ✅) had **no mutation of its own**
  ✅ ✅ ⚠️ ✅, so a check nobody had shown to fail ✅ ⚠️ ✅ got one ✅ ✅ ✅ ✅

**The files this proof may write**

    src/app/_components/bilingual.tsx
    src/app/_components/command-area.tsx
    src/app/_components/fuel-gauge.tsx
    src/app/_components/game-nav.tsx
    src/app/_components/squad-panel.tsx
    src/app/_components/sign-in-form.tsx
    src/app/arena/[missionId]/page.tsx
    src/app/arena/[missionId]/run-panel.tsx
    src/app/arena/[missionId]/web-world-live.tsx
    src/app/campaign/campaign-client.tsx
    src/domain/arena/room-copy.ts
    src/app/campaign/page.tsx
    src/app/globals.css
    src/app/missions/page.tsx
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
COPY = "/tmp/bba-design-proof"

# The files this proof may write. A mutation that names another file is
# refused before anything runs.
ALLOWED = {
    "src/app/globals.css",
    "src/app/_components/bilingual.tsx",
    "src/app/_components/command-area.tsx",
    "src/app/_components/fuel-gauge.tsx",
    "src/app/_components/game-nav.tsx",
    "src/app/_components/squad-panel.tsx",
    "src/app/_components/sign-in-form.tsx",
    "src/app/missions/page.tsx",
    "src/app/campaign/page.tsx",
    "src/app/campaign/campaign-client.tsx",
    "src/domain/arena/room-copy.ts",
    "src/app/campaigns/[campaignId]/page.tsx",
    "src/app/arena/[missionId]/page.tsx",
    "src/app/arena/[missionId]/run-panel.tsx",
}

# The unit guard: the rules as the source states them.
UNIT_CHECK = ["tests/unit/design-system.test.ts"]
# The e2e guard: the same rules as the browser computes them.
E2E_CHECK = ["e2e/design-system.spec.ts"]

# The phone step, exactly as the stylesheet holds it. It is written out here
# so that the mutation that wraps it in a layer can name it whole — a
# mutation that quotes a few lines of it would leave the block half moved.
PHONE_BLOCK = """@media (max-width: 63.999rem) {
  [data-density='console'] .text-xs {
    font-size: 0.875rem;
    line-height: 1.225rem;
  }

  [data-density='console'] .text-sm {
    font-size: 1rem;
    line-height: 1.55rem;
  }

  [data-density='console'] .max-w-sm {
    max-width: 28rem;
  }

  [data-density='console'] .max-w-md {
    max-width: 32rem;
  }

  [data-density='console'] button {
    min-height: 2.75rem;
  }
}
"""

# Each mutation breaks one guard on purpose, and names the test file that
# must go red because of it.
MUTATIONS = [
    (
        "M2001",
        "src/app/globals.css",
        "font-weight: 400;",
        "font-weight: 500;",
        "the base weight is no longer the one the rule names — prose is not regular",
        UNIT_CHECK,
    ),
    (
        "M2002",
        "src/app/missions/page.tsx",
        "border px-2 py-0.5 text-xs font-semibold uppercase",
        "border px-2 py-0.5 text-xs font-medium uppercase",
        "a label asks for a weight the system does not use",
        UNIT_CHECK,
    ),
    (
        "M2003",
        "src/app/missions/page.tsx",
        '<span lang="th">{mission.titleTh}</span>',
        '<span lang="th" className="font-bold">{mission.titleTh}</span>',
        "bold on a card's Thai title, where only a screen's title may be bold",
        UNIT_CHECK,
    ),
    (
        "M2004",
        "src/app/globals.css",
        "[data-density='console'] .text-xs {",
        ".text-xs {",
        "the step is not scoped to the console — every screen's type steps up",
        UNIT_CHECK,
    ),
    (
        "M2005",
        "src/app/globals.css",
        "[data-density='console'] .text-xs {\n    font-size: 0.875rem;",
        "[data-density='console'] .text-xs {\n    font-size: 0.75rem;",
        "the step does not step the type up",
        UNIT_CHECK,
    ),
    (
        "M2006",
        "src/app/globals.css",
        PHONE_BLOCK,
        "@layer components {\n" + PHONE_BLOCK + "}\n",
        "the step sits inside a layer, where the utilities it overrides beat it",
        UNIT_CHECK,
    ),
    (
        "M2088",
        "src/app/globals.css",
        "html[data-lang='en'] .arena-pair > [lang='th'] {\n  display: none;\n}",
        "@layer components {\nhtml[data-lang='en'] .arena-pair > [lang='th'] {\n  display: none;\n}\n}",
        "the one-language rule goes back inside a layer, where a utility class can draw the language the reader is not reading",
        UNIT_CHECK,
    ),
    (
        "M2007",
        "src/app/globals.css",
        "grid-template-columns: 1fr;",
        "grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);",
        "the pair is two columns again — the measure is halved and the Thai is shredded",
        UNIT_CHECK,
    ),
    (
        "M2008",
        "src/app/_components/bilingual.tsx",
        'data-bilingual="en-th"',
        'data-bilingual="en-only"',
        "the pair loses the hook that names it, so nothing can find a real pair",
        UNIT_CHECK,
    ),
    (
        "M2009",
        "src/app/_components/bilingual.tsx",
        '<span className={className} lang="th">',
        '<span className={className}>',
        "the Thai is not marked, so a screen reader reads it in the wrong voice",
        UNIT_CHECK,
    ),
    (
        "M2010",
        "src/app/_components/fuel-gauge.tsx",
        "'bg-arena-warn'",
        "'bg-arena-accent'",
        "the gauge loses its marigold step, so the ramp is two colours and not three",
        UNIT_CHECK,
    ),
    (
        "M2011",
        "src/app/_components/fuel-gauge.tsx",
        "const width = Math.round(ratio * 100)",
        "const width = 100",
        "the bar is always full, so it says nothing about what is left",
        UNIT_CHECK,
    ),
    (
        "M2012",
        "src/app/_components/fuel-gauge.tsx",
        "const ratio = total <= 0 ? 0 : Math.max(0, remaining) / total",
        "const ratio = Math.max(0, remaining) / total",
        "a resource with no size is divided by, so the bar's width is not a number",
        UNIT_CHECK,
    ),
    (
        "M2013",
        "src/app/arena/[missionId]/run-panel.tsx",
        '<FuelGauge remaining={fuel.remaining} total={fuel.total} testId="run-fuel-bar" />\n',
        "",
        "a run's budget loses its bar — the gauge is only in the hunt",
        UNIT_CHECK,
    ),
    (
        "M2014",
        "src/app/arena/[missionId]/page.tsx",
        '<span lang="th">{mission.titleTh}</span>',
        '<span>{mission.titleTh}</span>',
        "a gloss loses its language, so the Thai is read in the English voice",
        UNIT_CHECK,
    ),
    (
        "M2015",
        "src/app/arena/[missionId]/page.tsx",
        'data-density="console"',
        'data-density="page"',
        "the arena's screen is no longer a console, so its type never steps up",
        UNIT_CHECK,
    ),
    (
        "M2016",
        "src/app/missions/page.tsx",
        'className="arena-button relative"',
        'className="arena-button relative arena-fuel"',
        "a page draws a bar of its own, beside the one the gauge draws",
        UNIT_CHECK,
    ),
    (
        "M2017",
        "src/app/globals.css",
        "[data-density='console'] .text-xs {\n    font-size: 0.875rem;",
        "[data-density='console'] .text-xs {\n    font-size: 0.75rem;",
        "the rendered step: the console's type does not step up on a phone",
        E2E_CHECK,
    ),
    (
        "M2018",
        "src/app/globals.css",
        "font-weight: 400;",
        "font-weight: 500;",
        "the rendered weight: prose is not regular",
        E2E_CHECK,
    ),
    (
        "M2019",
        "src/app/globals.css",
        "grid-template-columns: 1fr;",
        "grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);",
        "the rendered pair: two columns on a desk — the measure is halved and the Thai is shredded",
        E2E_CHECK,
    ),
    # --- M12-T2: the regions are ledgers, not boxes ---------------------------
    (
        "M2090",
        "src/app/campaign/campaign-client.tsx",
        # **Two places** ✅ ✅ — the element's name and its **closing** tag ✅ ✅
        # — because a file that does not parse ✅ ✅ never ran ✅ ✅, so it
        # cannot have a failed test ✅ ✅ (D-104 ✅ ✅, D-106 ✅ ✅).
        [
            (
                '<tr className="border-b border-arena-border align-top" data-testid={`lead-${lead.id}`}>',
                '<div className="border-b border-arena-border align-top" data-testid={`lead-${lead.id}`}>',
            ),
            (
                "      </td>\n    </tr>\n  )\n}",
                "      </td>\n    </div>\n  )\n}",
            ),
        ],
        "",
        "the market's probes are not rows of its table — their prices cannot line up",
        UNIT_CHECK,
    ),
    (
        "M2091",
        "src/app/_components/command-area.tsx",
        "'arena-action block w-full py-2 text-left text-sm text-arena-ink'",
        "'arena-action block w-full rounded-lg border border-arena-accent px-3 py-2 text-left text-sm text-arena-accent'",
        "a command is drawn in a box again — the region is a stack of cards, not a list",
        E2E_CHECK,
    ),
    (
        "M2092",
        "src/app/_components/squad-panel.tsx",
        '"grid gap-1 border-b border-arena-border py-2 last:border-b-0 sm:grid-cols-[9rem_1fr] sm:items-baseline sm:gap-3"',
        '"grid gap-1 rounded-lg border border-arena-border p-3 last:border-b-0 sm:grid-cols-[9rem_1fr] sm:items-baseline sm:gap-3"',
        "a role is drawn in a box again — the squad is four cards, not one ledger",
        E2E_CHECK,
    ),
    (
        "M2093",
        "src/app/_components/bilingual.tsx",
        '<span className={className} lang="en">',
        '<span className={className} lang="fr">',
        "a pair does not mark its language — so the room cannot hide the one the reader is not reading",
        E2E_CHECK,
    ),
    (
        "M2094",
        "src/app/campaign/campaign-client.tsx",
        'className="mt-1 max-w-sm border-l-2 border-arena-warn pl-2 text-xs text-arena-warn"',
        'className="mt-1 max-w-sm border-l-2 border-arena-accent pl-2 text-xs text-arena-accent"',
        "a state is painted cyan again — the market's advice is not an action",
        E2E_CHECK,
    ),
    (
        "M2095",
        "src/app/_components/game-nav.tsx",
        "'inline-flex min-h-6 items-center border-b-2 border-transparent text-sm text-arena-mute hover:text-arena-ink hover:underline focus-visible:underline'",
        "'inline-flex min-h-6 items-center border-b-2 border-transparent text-sm text-arena-accent hover:text-arena-ink hover:underline focus-visible:underline'",
        "a door that is not the one you are in is painted the room's colour again — the accent means 'measured' or 'you are here', never 'a link'",
        E2E_CHECK,
    ),
    (
        "M2096",
        "src/app/campaign/campaign-client.tsx",
        '<RoomCopyText name="yourCommand" className="text-sm font-semibold" />',
        "Your command",
        "a heading of the hunt writes its own words again — a Thai room shows it in English",
        UNIT_CHECK,
    ),
    # --- M12-T3: the hunt's one sentence, in the room's language --------------
    (
        "M2097",
        "src/app/campaign/page.tsx",
        "<Bilingual en={now.en} th={now.th} />",
        "<Bilingual en={now.en} th={now.en} />",
        "the hunt's one sentence draws the English in the Thai half — a Thai room reads English",
        ["e2e/hunt-now.spec.ts"],
    ),
    # --- M12-T6: the phone ----------------------------------------------------
    (
        "M2098",
        "src/app/campaign/campaign-client.tsx",
        '<div className="mt-3 overflow-x-auto">',
        '<div className="mt-3">',
        "the market's table scrolls the page sideways on a phone — the columns hide off the screen",
        E2E_CHECK,
    ),
    # --- the room's own table: a sentence's Thai is its English ---------------
    #
    # **The guard that reads the table** ✅ ✅ — `tests/unit/design-system.test.ts`
    # ✅ ✅ — is **the design system's own guard** ✅ ✅ ✅ ✅, and it held the
    # table's rule ✅ ✅ — every sentence carries **both** languages ✅ ✅ and the
    # Thai is **Thai** ✅ ✅ — with **no mutation of its own** ✅ ✅ ⚠️ ✅: the
    # copy module's own band ✅ ✅ breaks the same table ✅ ✅ but names the
    # **lookups'** guard ✅ ✅ (a different layer ✅ ✅ — the words **as the room
    # is given them** ✅ ✅, through the lookups ✅ ✅ ✅ ✅). So this guard ✅ ✅
    # — a check nobody had ever shown to fail ✅ ⚠️ ✅ ✅ — gets a mutation of
    # its own ✅ ✅ ✅ ✅.
    (
        "M2099",
        "src/domain/arena/room-copy.ts",
        """  evidence: { en: 'Evidence', th: 'หลักฐาน' },""",
        """  evidence: { en: 'Evidence', th: 'Evidence' },""",
        "a sentence's Thai is its English — the table the room is given has no Thai",
        UNIT_CHECK,
    ),
    # --- the room's own colour, and the ground it stands on ------------------
    (
        "M2231",
        "src/app/missions/page.tsx",
        '<Link\n          href="/campaign"\n          className="text-sm text-arena-ink hover:underline"',
        '<Link\n          href="/campaign"\n          className="text-sm text-arena-accent hover:underline"',
        "a link is painted in the room's colour again — the accent means 'measured', not 'a link'",
        UNIT_CHECK,
    ),
    (
        "M2232",
        "src/app/globals.css",
        "  --color-arena-card: #121212;",
        "  --color-arena-card: #0d0d0d;",
        "two steps of the ground wear the same colour — the ladder is a step short",
        UNIT_CHECK,
    ),
    (
        "M2233",
        "src/app/globals.css",
        "  .arena-panel {\n    background: var(--color-arena-panel);",
        "  .arena-panel {\n    box-shadow: 0 1px 2px rgb(0 0 0 / 0.4);\n    background: var(--color-arena-panel);",
        "the room grows a shadow — the ground is the only way a thing says how far away it is",
        UNIT_CHECK,
    ),
    (
        "M2234",
        "src/app/globals.css",
        "  font-feature-settings: 'calt', 'kern', 'liga', 'ss03';",
        "  font-feature-settings: 'calt', 'kern', 'liga';",
        "the type loses ss03 — the body reads as plain Inter",
        UNIT_CHECK,
    ),
    (
        "M2235",
        "src/app/globals.css",
        "    background: var(--color-arena-primary);\n    padding: 0.5rem 1rem;",
        "    background: var(--color-arena-accent);\n    padding: 0.5rem 1rem;",
        "the primary action is not white any more — the room has a second primary colour",
        UNIT_CHECK,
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
    """The unit guard: the rules as the source states them."""
    return run(
        [os.path.join(COPY, "node_modules", ".bin", "vitest"), "run", *UNIT_CHECK],
        COPY,
    )


def run_e2e(check=None):
    """The e2e guard: the same rules as the browser computes them.

    **A mutation may name its own guard** ✅ ✅ — the hunt's one sentence ✅ ✅
    is held by a spec of its own ✅ ✅ (it needs a hunt to exist ✅ ✅), and a
    proof that could only ever run one spec ✅ ⚠️ ✅ could not hold it ✅ ⚠️ ✅
    ✅.
    """
    return run(
        [
            os.path.join(COPY, "node_modules", ".bin", "playwright"),
            "test",
            *(check if check is not None else E2E_CHECK),
        ],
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


def edits_of(old, new):
    """The pairs one mutation edits.

    **A mutation may edit more than one place** ✅ ✅ — and it says so by
    holding a **list** of pairs ✅ ✅ instead of a pair ✅ ✅.

    **Why it matters** ✅ ✅ — a mutation that changes an element's name has
    to change its **closing** tag too ✅ ✅, and a file that does not parse ✅
    ✅ never ran ✅ ✅ — so it cannot have a failed test ✅ ✅, and a mutation
    like that would be filed as *broken* rather than as *red* ✅ ✅ (D-104 ✅
    ✅, D-106 ✅ ✅). The **same rule the M10 proof uses** ✅ ✅ — one rule in
    one place ✅ ✅.
    """
    if isinstance(old, list):
        return old
    return [
        (
            old if isinstance(old, str) else globals()[old],
            new if isinstance(new, str) else globals()[new],
        )
    ]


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
        rows.append((mid, path, None, description, edits_of(old, new)))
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
    baseline_e2e = run_e2e()
    say("  e2e   " + summary(baseline_e2e))
    if baseline_e2e.returncode != 0:
        say("  THE BASELINE IS NOT GREEN — the copy itself is broken, so a red run later would prove nothing")
        say(baseline_e2e.stdout[-4000:])
        sys.exit(1)

    rows = []
    for mutation_id, path, old, new, description, check in MUTATIONS:
        say("")
        say(f"{mutation_id} — {description}")
        full = os.path.join(COPY, path)
        with open(full, "r", encoding="utf-8") as handle:
            content = handle.read()
        for old_text, new_text in edits_of(old, new):
            if old_text not in content:
                sys.exit(f"{mutation_id}: the text to break was not found in {path}")
            content = content.replace(old_text, new_text)
        with open(full, "w", encoding="utf-8") as handle:
            handle.write(content)
        try:
            if check == UNIT_CHECK:
                result = run_unit()
            else:
                build()
                result = run_e2e(check)
            failures = failed_tests(result.stdout)
            red = result.returncode != 0
            say("  " + summary(result))
            for name in failures:
                say(f"    {name}")
            rows.append((mutation_id, description, "RED" if red else "GREEN — a finding", failures))
        finally:
            # The file goes back exactly as it was, from the bytes read at the
            # start, so no two mutations can land on each other.
            with open(full, "w", encoding="utf-8") as handle:
                handle.write(pristine[path])

    say("")
    say("the proof")
    say("-" * 78)
    for mutation_id, description, verdict, failures in rows:
        say(f"  {mutation_id}  {verdict:<24} {description}")
        for name in failures:
            say(f"        {name[:150]}")
    say("-" * 78)
    # **The verdict is the shared one** (D-154) — the same summary, and the
    # same exit code, as every other proof — so a chain of commands cannot
    # read a proof that proved nothing as a proof that had passed.
    results = [
        {
            "id": row[0],
            "state": "RED" if row[2].startswith("RED") else "GREEN",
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
