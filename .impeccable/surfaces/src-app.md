---
version: 1
slug: "src-app"
primary_target: "src/app"
related_targets: ["src/app/arena/[missionId]/page.tsx","src/app/campaign/page.tsx","src/app/missions/page.tsx","src/app/runs/[runId]/page.tsx","src/app/campaigns/[campaignId]/page.tsx"]
---

# The room that reads

The arena's working screens. The room is an **Operate** surface: a person
arrives to direct two AI testers at a suspect website, and the interface's
job is to make the state legible and keep one thing in focus.

## Direction contract

**THESIS:** The room stops printing everything twice. It carries **both**
languages in every document and **draws one** — English first — and the reader
switches. The old arrangement — every English string printed beside its Thai
twin in a two-column pair — was the source of the room's worst readability
defect: a pair puts each language in *half* the column, so every paragraph ran
at about 35 characters instead of the system's 70, and a pair inside a narrow
cell gave the Thai about 45 pixels, which broke it into one word per line
because Thai has no spaces to break at.

**OWN-WORLD:** The Operations Room, unchanged. Near-black grounds, three
tonal surfaces separated by a 1px hairline, one lit Signal Cyan meaning *act
here or measured*, numbers in a mono stack with tabular figures, 8px radius
everywhere, one 120ms transition. What changes is not the palette but the
**density of the text** and the **shape of each region**: a command area that
is a list, a market that is a table, an evidence panel that is a ledger, a
status that is a sentence — not fourteen bordered cards of one shape.

**STORY:** A visitor reads one language, finds one thing to do, and sees the
evidence arrive. The Thai is never missing and never second — it is the whole
screen when the reader asks for it, and the switch is in the bar every screen
carries.

**FIRST VIEWPORT:** The bar (the doors and the language switch), then the
mission's title, then **one sentence that says what is happening right now**,
then **one action**. The target under test is a frame in the evidence, not the
loudest thing on the screen. On a phone the same order, the type stepped up
one notch, the command first.

**FORM:** The established world's composition, resolved for comprehension —
not a new world. Position 1 of one: the room's own form, its regions given
the shape their content wants. seed: none (unavailable)

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
