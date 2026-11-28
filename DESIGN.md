---
name: BOT BOSS ARENA
description: An instrumented operations console where a person commands AI testers and sees only what the evidence supports.
colors:
  canvas: "#07080a"
  surface: "#0d0d0d"
  surface-elevated: "#101111"
  surface-card: "#121212"
  hairline: "#242728"
  hairline-soft: "rgba(255, 255, 255, 0.08)"
  hairline-strong: "rgba(255, 255, 255, 0.16)"
  primary: "#ffffff"
  on-primary: "#000000"
  primary-pressed: "#e8e8e8"
  ink: "#f4f4f6"
  strong: "#d3d3d4"
  body: "#cdcdcd"
  mute: "#9c9c9d"
  ash: "#6a6b6c"
  stone: "#434345"
  signal-cyan: "#22d3ee"
  phosphor-green: "#59d499"
  ember-red: "#ff6161"
  marigold: "#ffc533"
  info-blue: "#57c1ff"
typography:
  display:
    fontFamily: "'Inter', 'Noto Sans Thai', ui-sans-serif, system-ui, sans-serif"
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.025em"
    fontFeatureSettings: "'calt', 'kern', 'liga', 'ss03'"
  headline:
    fontFamily: "'Inter', 'Noto Sans Thai', ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.2
    fontFeatureSettings: "'calt', 'kern', 'liga', 'ss03'"
  title:
    fontFamily: "'Inter', 'Noto Sans Thai', ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.3
    fontFeatureSettings: "'calt', 'kern', 'liga', 'ss03'"
  body:
    fontFamily: "'Inter', 'Noto Sans Thai', ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
    fontFeatureSettings: "'calt', 'kern', 'liga', 'ss03'"
  label:
    fontFamily: "'Inter', 'Noto Sans Thai', ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.4
    fontFeatureSettings: "'calt', 'kern', 'liga', 'ss03'"
  telemetry:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "16px"
  full: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  section: "96px"
components:
  button-cta:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "8px 16px"
  button-cta-pressed:
    backgroundColor: "{colors.primary-pressed}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "8px 16px"
  button-secondary:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
  card:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.hairline}"
    textColor: "{colors.body}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "24px"
  panel:
    backgroundColor: "{colors.surface}"
    borderColor: "{colors.hairline}"
    textColor: "{colors.body}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "16px"
  chip-pass:
    backgroundColor: "transparent"
    textColor: "{colors.phosphor-green}"
    typography: "{typography.label}"
    rounded: "{rounded.xs}"
    padding: "2px 8px"
  chip-fail:
    backgroundColor: "transparent"
    textColor: "{colors.ember-red}"
    typography: "{typography.label}"
    rounded: "{rounded.xs}"
    padding: "2px 8px"
  bar-fuel:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.signal-cyan}"
    height: "8px"
    rounded: "{rounded.full}"
---

# Design System: BOT BOSS ARENA

## Overview

**Creative North Star: "The Operations Room"**

This is a console, not a poster. A person comes here to direct two AI testers at a suspect
website and to find out what actually happened — so the room's job is to make state legible at a
glance and keep one thing in focus: **the next decision**. The register is a darkened operations
room with instrument panels: near-black grounds, hairline separations, one lit accent, and numbers
set in a mono face because they are measurements rather than prose.

Density is a feature here. The evidence in this product is dense by nature — action budgets,
digests, verdicts, counts of actions left — and a person defending a bug report needs to see those
numbers together, not one card at a time. So the interface speaks in 12- and 14-pixel type, in
tight groups with generous separation between groups, and it never pads a row to fill space.

The mood is **instrumented, not theatrical**. That is a hard line, and it is the one that decides
most arguments about this system: a control may be **white** because it is *the action*, never
because white looks impressive; a bar may drain because the pool of actions is genuinely being
spent, never as a progress flourish; the room's own colour appears only where the system has
measured something or where the reader is standing. Nothing pulses for attention, nothing
celebrates, and there are no gamified scoreboards in the product chrome. The game is in the
target, not in the frame around it.

**Key Characteristics:**

- **One white action, one lit accent.** White is the primary action — one pill per screen, the
  thing the reader is supposed to do next. The room's own colour means *this was measured* or
  *you are here*, and nothing else: never a link, never a button, never a heading.
- **Flat, tonal depth.** Four near-black grounds and a 1px hairline; **no drop shadow and no glow
  anywhere**. Depth is the colour of the ground and nothing else.
- **Instrument type.** Labels at 12px semibold, prose at 14px regular, measurements in mono.
- **One focus per screen.** Every screen has exactly one thing that is the next action.
- **Evidence before assertion.** Empty states and inconclusive results look quiet, not loud.
- **Bilingual by pairing, one at a time.** Every string carries both languages; the room draws
  **one**, English first, and the reader switches (2026-11-22). The Thai is never missing and
  never a footnote — it is the whole screen when the reader asks for it.

## Colors

A near-black room with one lit signal, one white action, and a small family of state colours
that only ever appear where a verdict is being reported.

### The ground — four steps

The room's depth is **one thing**: the colour of the ground. There are no shadows in the room at
all, so a panel that is not one step closer to the reader than its page is not a panel.

- **Canvas** (`#07080a`): the page ground. The room is lit only where something happens.
- **Surface** (`#0d0d0d`): a raised surface — the `.arena-panel` region, a card, a report's
  section.
- **Surface Elevated** (`#101111`): one step closer again — a filled button, an input's well, the
  fuel track, a badge.
- **Surface Card** (`#121212`): the closest step — a keycap-sized tile, an in-card panel.

**The hairline** (`#242728`) carries every edge in the room: 1px, and nothing else. Two quieter
edges exist for the rare place that needs them — **hairline soft** (`rgba(255,255,255,0.08)`) and
**hairline strong** (`rgba(255,255,255,0.16)`).

### The action — white

- **White** (`#ffffff`): the room's **primary action**, and the only white thing in it. It is a
  pill (`border-radius: 9999px`, 36px high, 14px/500), and there is **one per screen**: the thing
  the reader is supposed to do next. Pressed, it dims to **white pressed** (`#e8e8e8`).
- **On primary** (`#000000`): the text on the white pill. Black text appears in the room **here
  and nowhere else**.

### The room's own colour

- **Signal cyan** (`#22d3ee`): the one colour a deployment may choose (`BOT_BOSS_ARENA_ACCENT` —
  cyan, amber, violet or rose). It means **"the system measured this"** or **"you are here"**,
  and nothing else: the focus ring, the gauge, a measured verdict, the door you are standing in,
  the raid being fought. It is never a link, never a button, never a heading, never a background
  wash. Measured contrast: 11.01:1 on the canvas, 10.33:1 on a panel, 9.88:1 on an inset.

### The states

The report vocabulary has more than two states, and each must be distinguishable at a glance.
These are not brand secondaries; they are the **signal family**, and they appear only where an
outcome is being shown.

- **Phosphor green** (`#59d499`): a check passed, a finding is confirmed. 10.35:1 on the ground.
- **Ember red** (`#ff6161`): a check failed, a target contradicted itself. 7.20:1 on the ground.
- **Marigold** (`#ffc533`): needs a person's judgement — a plan awaiting approval, a resource
  running low, an outcome that is not yet a verdict. 11.92:1 on the ground.
- **Info blue** (`#57c1ff`): information that is not a verdict.

### The text — six steps

- **Ink** (`#f4f4f6`): headings, and the title of a screen.
- **Strong** (`#d3d3d4`): a heading inside a card, a label that must read above the body.
- **Body** (`#cdcdcd`): prose, and the default text colour.
- **Mute** (`#9c9c9d`): supporting text, captions, metadata, a link in a sentence.
- **Ash** (`#6a6b6c`): a disabled thing.
- **Stone** (`#434345`): the faintest note — a rule, a decoration, nothing a person has to read.

### Named Rules

**The One Meaning Rule.** The room's own colour means exactly one thing: *the system measured
this, or you are here*. It is never a link, never a button, never a background, never a heading.
**White** is the primary action, so the accent does not mean *"act here"* any more — and a second
meaning is the answer of a **different token**, never a second use of the accent.

**The 4.5 Rule.** Any text a person must read clears **4.5:1** against the surface it actually
sits on. Ash and stone are decoration; they are never the last word on a screen, and a label that
needs one must carry the meaning somewhere else.

**The Readability Rule.** The state colours are chosen to be read as *text* (6.45:1 or better on
every surface), not as swatches. If a state colour is ever used as a small dot or a 3px bar, the
name of the state must also be written in words next to it.

**The Fuel Rule.** A bar that shrinks means a resource being spent. The arena has exactly one
kind of bar and it only ever drains: the hunt's pool of actions and a run's action budget are
the same gauge, drawn twice.


## Typography

**Display Font:** **Inter** — self-hosted in `public/fonts/`, with **Noto Sans Thai** for the Thai
**Body Font:** the same, at 400 for prose
**Label/Mono Font:** the platform mono stack — `ui-monospace, SFMono-Regular, Menlo, Consolas,
'Liberation Mono', monospace`

**Character:** one voice in two registers. The sans stack carries language — labels, headings,
prose, the Thai; the mono stack carries measurement — counts, budgets, digests, status codes,
version-ish strings. The split is functional, never decorative: monospace is not a costume for
"technical".

**The room ships its own type.** Inter is self-hosted in `public/fonts/` (the Latin and Latin-Ext
subsets, 133 KB) with **Noto Sans Thai** beside it (the Thai subset, 27 KB), both under the SIL
Open Font Licence 1.1 and both licensed beside the files. The room asks no font server for its
type, for two reasons: it runs on loopback and must work with the network off, and a page that
asks a font server for its type sends the reader's address to somebody else — which the room's
own rule about data forbids. The Thai has its own face because Inter has no Thai glyphs and the
room draws **one language at a time**: a Thai page must have a Thai face of its own.

**`ss03` is the signature.** The body sets `font-feature-settings: 'calt', 'kern', 'liga',
'ss03'`. The stylistic set swaps in Inter's alternate `g`, and without it the body reads as plain
Inter and loses the one detail that makes it this system. `calt`, `kern` and `liga` are the
ordinary work of a text face.

### Hierarchy

- **Display** (700, 48px / 3rem, line-height 1.05, tracking −0.025em): the wordmark on the
  landing page and nothing else. One per product, on one screen.
- **Headline** (700, 24px / 1.5rem, line-height 1.2): the title of a screen — a mission's name, a
  hunt's name, a report's title.
- **Title** (600, 18px / 1.125rem, line-height 1.3): a title inside a landing card or a major
  block.
- **Body** (400, 14px / 0.875rem, line-height 1.55): prose. Measure is capped at **about 70
  characters of Latin** (`max-w-md`, 28rem) — a Thai line runs to about 81 on the same width.
  A paragraph wider than that is a deviation, not a style.
- **Label** (600, 12px / 0.75rem, line-height 1.4): the workhorse — panel headings, table column
  heads, buttons, field names, chips. It is uppercase only when it is a single short word
  ("Evidence", "The pool"); never for a sentence.
- **Telemetry** (500, 12px / 0.75rem, mono): numbers the system computed and strings that must be
  compared character by character — budgets, digests, action counts, status codes. Set with
  `font-variant-numeric: tabular-nums` so a column of numbers lines up.

**The measure scales with the type, so the measure itself stays the same.** The cap is not a fixed
width; it is a character count, and a smaller type fits fewer characters on the same width. Body
prose at 14px is capped at `max-w-md` (28rem — about 70 characters), small text at 12px at
`max-w-sm` (24rem — about 66), and display prose at 16px at `max-w-lg` (32rem — about 72). These
numbers were measured on the rendered pages, not assumed: the longest line of Latin prose on the
landing, the missions page, the arena and the hunt now runs **66 to 69 characters**, and it ran
**152** before the cap. Thai runs to **81 characters on the same width** — the script has no
spaces to break at, so the cap is a width and the character count follows the script. The rule is
therefore stated as a width, and the character count is the consequence.

### Named Rules

**The Two-Size Rule.** The interface reads at 12 and 14 pixels. A third size is a deliberate
exception, not a habit: the landing's 48px wordmark and a screen's 24px title are the only ones
above 18px, and nothing sits between 14 and 24.

**On a phone the two sizes step up one notch, and the rule stays two sizes.** A working screen
below `lg` reads at 14 and 16 — labels from 12, prose from 14 — because a console read at arm's
length is a desktop screen in a smaller box. It is a *step*, not a third scale: the sizes it
steps to are the ones the system already has, and nothing new is introduced. The measure moves
with the type (a wider measure at a bigger size is the same number of characters), and a control
that stands alone is given a hit area a thumb can find. The step is scoped to
`[data-density="console"]`, so it touches the arena and the hunt and nothing else.

**The Telemetry Rule.** A number the system computed is set in mono; a number a person typed is
not. The same discipline the product applies to evidence — typed text never reaches the browser —
applies here to type.

**The Weight Rule.** Prose is regular (400). Labels and headings are semibold (600). Only the
wordmark and screen titles are bold (700). There is no screen where every word is bold.


## Layout

**Grid model.** The arena is a single column of panels by default. On a wide screen the working
screens split into two: the work on the left (roughly 2/3) and the situation on the right (the
evidence, the squad, the budget), with `lg:grid-cols-2` and a `gap-4`. Inside a panel, rows stack
with `space-y-1` … `space-y-3`; between panels, the gap is `gap-4` to `gap-6`. The spacing scale
is Tailwind's: 4, 8, 12, 16, 20, 24, 32.

**Container.** The landing page sits in `max-w-4xl` (56rem) with `p-8`. Working screens sit in a
wider frame (`max-w-6xl`) because they carry more than one column of content. Prose inside any
frame is capped to the measure above — and where a panel is much wider than its prose, the panel
**gains a column** rather than leaving a void beside it: the mission header puts the objective and
the success criteria side by side, and the missions are two to a row. Where the things on offer can
be **compared** — the market's probes, each with a price and a risk — the panel becomes a **table**
rather than a second column of boxes: a column of numbers that cannot line up is not a comparison.

**Density.** Dense by intent and by evidence: 12px labels, 14px prose, rows separated by 4px
inside a group and 12–16px between groups. A panel's internal padding is 16px (`p-4`), a compact
one 12px (`p-3`), a page frame 32px (`p-8`).

**Responsive.** Below the `lg` breakpoint every two-column split collapses to one column and the
panels reorder **by what the player needs right now**, not by the order the data is stored in: the
mission's objective and the next action first, the evidence and the budget after, the reference
material last. Mobile is a requirement, not a courtesy (PM, 2026-11-05). The two-up grid (the
mission list) collapses to one column below `md`/`lg`; the market's table keeps its columns and
scrolls sideways inside its panel, because a table that loses its columns is a list of prose; the
wider working screens are still desktop-density and their collapse is outstanding work, not a done
thing.

**The command comes first.** The command area — the place where a person *acts* — is the first
region of a working screen, in the document and on the screen. On a phone it used to sit two
thousand pixels down, behind the preview of the store under test and the team: "Prepare the run"
was the tenth thing a keyboard reached, and the hunt's three working commands were the tenth,
eleventh and twelfth. The order of a working screen is now the same at every size — **command →
the world it acts on → the situation it reports** — and on a wide screen the grid puts the command
in the first cell of the narrow column, so the panel that moves is the one the person came for.

**One order, three ways.** The **document** order, the **reading** order and the **focus** order
are the same order. A grid may move a panel across the screen; it may not move it in the document.
So the order a screen reader walks, the order the eye takes and the order the Tab key takes never
disagree — and a panel that is moved by CSS alone is a defect, not a layout choice.

**The browser surface ships too.** Text selection, the caret, scrollbars, the focus ring,
underline offset and tabular numerals are part of the design, not the browser's leftovers: the
selection is a cyan wash at low alpha, scrollbars are graphite on the ground, and numbers in
columns are tabular. So is **hit area**: a standalone link — a footer's back link, a page's own
"← All missions" — is a target, and it gets at least a **24×24 CSS pixel** area (WCAG 2.5.8). A
link *inside a sentence* (a run id in a list of runs) keeps its line box: the sentence is what
gives it its context, and there is nothing to hit.

### Named Rules

**The One Focus Rule.** On any screen, exactly one thing is the next action. Everything else is
reference. A screen that cannot name its next action has a layout problem, not a missing button.

**The Room's-Colour Rule.** The room's own colour paints **four** things and no others: the
**gauge** (the one thing the system measured), the **door the reader is in** and the **one thing
the hunt is on now** (the boss's playing cell) — both *"you are here"* — and a **measured
verdict**. It never paints a **link**, a **button** or a **label**: white is the action now, so
the accent means **one** thing less than it used to, and a link painted in it would be a second
meaning. (M12-T4, 2026-11-23 ✅ ✅ · **moved 2026-11-28** ✅ ✅, D-204 ✅ ✅.)

**The Order-of-Need Rule.** On a narrow screen, panels stack in the order the player needs them
now — never in the order the database happens to hold them.

**The Command-First Rule.** On a working screen, the command area comes before the thing the
command acts on and before the thing it reports. The thing a person came to do is never below the
thing they came to look at.

**The One Order Rule.** Document order, reading order and focus order are one order. A panel moved
by CSS alone has broken the screen for a keyboard or a screen reader.

**The Measure Rule.** Prose is capped at ~70 characters: `max-w-md` at the body size, `max-w-sm`
for small text, `max-w-lg` for 16px prose. A panel wider than its prose gets a second column
rather than a void.

**The Target Size Rule.** A control that stands alone is given a hit area of at least **24×24 CSS
pixels** — a footer's back link, a page's own "← All missions". A link inside a sentence is text,
not a target, and keeps its line box.

**The Ledger Rule.** A **row of a list** carries a **hairline** below it and **no box** around it.
A box says *"this is an object you open"* — and a command that does not open something, a role in
the squad and a probe on sale are **lines of one thing**, not objects. Where the lines on offer can
be **compared**, they are a **table**: the same columns for every line, so the numbers line up and
the eye can weigh them. Six prices in six boxes cannot be weighed; six prices in six rows of one
table can. (M12-T2, 2026-11-22 ✅ ✅.)

## Elevation & Depth

**This system has no drop shadows and no glow.** No surface in the product is lifted off the
surface below it, and that is the design, not an omission: depth is carried by **tonal layering**
— Canvas → Surface → Surface Elevated → Surface Card — separated by a 1px hairline. Surfaces never
float above each other; they step.

The glow that used to mark an interactive control is **gone** (2026-11-28). It was the room's
only use of blur, and it spent the room's own colour on **every** control at once, which is the
opposite of what a single accent is for: a colour that means *"act here"* on forty elements says
nothing on any of them. The room now says *"this is the action"* with **one white pill** per
screen, and everything else that can be pressed is a text button or a filled button.

**The focus ring is separate and stronger**: a solid 2px outline in the room's own colour at 2px
offset. It is an outline, not a glow, and it is never removed.

### Named Rules

**The Flat Surface Rule.** Surfaces are flat at rest. Nothing is lifted, and nothing casts a
shadow — a shadow would be a second way of saying what the ground already says, and two ways is
one too many.


## Shapes

**Five radii, and one pill.** A **badge** is 4px (`rounded-xs`), a **row of a list** is 6px
(`rounded-sm`), a **button or an input** is 8px (`rounded-md`), a **card or a panel** is 10px
(`rounded-lg`), and a **big frame** is 16px (`rounded-xl`). Bars, counters and the white pill are
fully round (`rounded-full`). The room used to carry **one** radius (8px) everywhere; the extra
steps were added on 2026-11-28 because a card, a button and a badge are three different objects
and a card that wears a button's radius reads as a button.

**Borders are hairlines.** 1px hairline (`#242728`) on every panel, control and divider. A 1px
hairline-strong edge (`rgba(255,255,255,0.16)`) marks the edge of a control under the pointer or
the focus. No border thicker than 1px, and no colored border on a single side of a card.

**Surfaces are square-edged, never clipped.** Nothing is masked, nothing is a circle, and no
photographic silhouette is approximated with a geometric cut-out — the product has no imagery
that would need one, and it has no logo.

### Named Rules

**The Radius Rule.** Five radii, each with a job: 4 for a badge, 6 for a row, 8 for a control, 10
for a card, 16 for a frame, and the pill for a bar or the primary action. A sixth radius is a
defect, not a variant.

**The Hairline Rule.** Borders are 1px. If a boundary needs more than a hairline to read, the
surfaces need more tonal separation — not a thicker border.

## Components

The arena's components are instrument parts: they hold a number, a state, or an action, and they
say which one they are holding.

### Buttons

Four buttons, and they are told apart by **what they are**, not by a colour that repeats.

- **The white pill** (`.arena-cta`): the room's **primary action**. White ground, black text,
  14px/500, fully round, 36px high, 8px × 16px of padding. Pressed, it dims to white pressed
  (`#e8e8e8`), **120ms**. There is **one per screen**, and it is the thing the reader is supposed
  to do next — *prepare the run*, *confirm the plan*, *buy it and run it*, *open the hunt*.
- **The filled button** (`.arena-secondary`): the room's middle voice. Surface-elevated ground
  (`#101111`), a hairline, white text, 8px radius, 36px high. Everything that can be pressed and
  is not the primary action: *buy this probe*, *peek at this*, *try again*, *draw another level*.
- **The text button** (`.arena-action`): transparent ground, no border, white text. A command
  in the command area, a link in a sentence. It is the room's most common control and it is
  invisible until the pointer is on it.
- **The card** (`.arena-button`): a thing you open. A surface ground, a hairline, a 10px radius
  and 24px of padding, because a card holds a title and a sentence.

**There is no glow.** It was removed on 2026-11-28: a halo on every control spent the room's one
accent on forty elements at once, which says nothing on any of them. A control that can be
pressed is now told apart by **its shape** — a pill, a fill, or text.

**Focus:** 2px outline in the room's own colour at 2px offset, never removed.
**Disabled:** ash text, no fill, `cursor: not-allowed` — disabled means not clickable, so it
looks like it cannot be clicked.
### Chips / Status

- **Style:** a small box, 4px radius (`rounded-xs`), 2px × 8px padding, transparent ground, 12px
  semibold text in the state colour, 1px border in the same colour at low alpha. No fill behind
  it: the state is named, not washed.
- **States:** `phosphor-green` for a passed check, `ember-red` for a failed one, `marigold` for
  "needs a person", `text-mute` for "not verified". The five outcomes of a run — confirmed
  failure, suspected defect, inconclusive, blocked, infrastructure failure — each have a chip, and
  **a chip is always paired with its name in words**: the color is a fast path, never the only
  channel. This mirrors the product rule that sound and animation are never the only channel
  either.
### Cards / Containers

- **Corner Style:** 10px.
- **Background:** surface (`#0d0d0d`); surface-elevated (`#101111`) for a recessed well inside a
  card, and surface-card (`#121212`) for the smallest tile.
- **Shadow:** none — see Elevation & Depth.
- **Border:** 1px hairline.
- **Internal Padding:** 24px for a card, 16px for a region or a compact card, 12px for an inset
  well.
- **A card that opens something is a panel with one link in it.** The mission card is a panel; the
  link is the mission's **title**, and the title's `::after` covers the panel — so one click
  anywhere on the card opens the mission, and the panel answers to the focus by lighting its edge
  (`:focus-within`). The link's **name is the title**: "The Price is Right" is a door, and a link
  named with four hundred characters of objective, criteria and deployment notes is noise. That is
  what a screen reader said before the card was split into a panel and a title.
### Inputs / Fields

- **Style:** 1px hairline border, surface-elevated ground, 8px radius, 6px × 8px padding, 14px
  strong text.
- **Focus:** the border goes to hairline-strong, the focus outline appears. **Error:** the border
  goes to Ember Red and the message beneath the field names both the problem and the recovery.
  **Disabled:** ash text on the surface-elevated ground at 60% opacity.
- **Placeholder:** mute, never ash — a placeholder is text a person has to read.
### Navigation

**There is a global navigation bar** — added 2026-11-21 (GAME.md §7.9, D-145). The arena was a
set of screens a person moves between by *finishing something*, and GAME.md §7.9 named what that
costs: **every screen had to be reached from its own link**, and the game fell out of the
experience there. The PM's answer was that the bar goes in, and this paragraph is amended rather
than deleted — the rules below still hold, and the bar obeys them.

The bar carries the **doors of the game** — the hunt, the missions, the level and the player's own
things — drawn from **one list** (`src/domain/arena/doors.ts`), so every screen carries the same
doors and a door cannot be called one thing on one screen and another thing on another.

Movement is by link — Text Muted or Signal Cyan at 14px with `hover:underline`, underlined on
focus. A link that stands alone is a **target**: it is given a 24-pixel hit area, so the hand and
the finger find it without aiming. Each door is a **pair**, English and Thai side by side, because
the room is bilingual; the Thai is marked so a screen reader reads it in Thai.

**The door you are in.** The bar says where the player is: the door that leads to the screen they
are on gets the **Signal Cyan** and `aria-current="page"` — the others stay Text Muted. A screen
reader says where you are, and the eye finds it without reading. The rule is here because the bar
is the first thing in the room that knows where it is, and a rule that is not written down is a
rule nobody can follow (D-149).

Each screen still carries its own header (an `.arena-panel` with the title), and the back link
("← Missions") still sits below the header. On a phone the bar is above the fold as well, and the
header is below it — the bar is four pairs, and it wraps.

### The Skip Link (signature)

The first thing in the document, and invisible until a keyboard reaches it: it sits at the top-left
of the viewport, slid up out of sight (`translateY(-250%)`), and slides down over 120ms when it
takes the focus — ink text on the Surface ground, a 1px hairline that goes to the room's own
colour, and the focus ring, because it is the one thing on the screen that is interactive at that
moment.

Where it goes is measured, not assumed. It goes to the **command area** on the screens that have
one — that is the thing the person came to do — and to the **main content** on the screens that do
not. The choice is made **from the document**, not from a list of routes, so a screen that grows a
command area later is followed automatically, and the link never points at nothing: the first
render is the safe one, and the main content always exists.

On the arena this link is the difference between eight wasted stops and none: the first thing a
keyboard used to reach was a button inside the preview of the store under test.

### The Fuel Gauge (signature)

The pool of actions left, and the only kind of bar in the product. It **drains**: the fill
shrinks as actions are spent, never grows. The track is Inset, the fill is Signal Cyan; when the
pool falls below a third the fill turns Marigold, and below a sixth Ember Red. It is 8px tall,
fully round, and always sits under a label that states the number in words ("118 of 150 actions
left"), because a color change alone is not information. It is the visual opposite of a progress
bar and must never be reused as one.

**It is drawn in two places, and it is the same gauge.** The hunt's pool — 150 actions for the
whole campaign — and a single run's action budget — 30 actions for one mission. Both drain,
both carry the same ramp, and both sit under a label that states the number in words. One
component (`src/app/_components/fuel-gauge.tsx`) draws both, so the ramp cannot drift between
them.

The ramp was specified here before it was built: the gauge existed in the hunt, and the run's
budget had none at all. That gap is closed now rather than copied.

In the code it is one pair of classes — `.arena-fuel` (the track) and `.arena-fuel-fill` (the
fill) in `src/app/globals.css` — and the fill's colour is set by a utility on top of it, because
a utility sits above a component in Tailwind's layers. The fill eases as its width changes
(200ms, exponential ease-out); under `prefers-reduced-motion` the easing goes and the width
changes at once.

### The Telemetry Row (signature)

A label-value pair on one line, the shape used throughout the run panel and the evidence list: the
label in Text Muted at 12px, the value in Telemetry (mono, tabular numerals) at 12px. This is
where the mono stack earns its place — the value is a number the system measured and may be
compared against another number.

### The Evidence List (signature)

The record of what happened: one line per action, each with a mono timestamp or index, the action
in the sans stack, and its verdict as a chip. It is a list, not a table of cards — a dense column
of short lines with a 1px divider, because the reader is looking for one line among many.

### The Landing's Pictures (signature)

Three drawn pictures on the landing, one for each of the three things a player meets: the
target, the game, the evidence. They are **drawings**, not photographs — the drawing *is* the
action, so it cannot go stale the way a picture of a screen can, and it says what happens in one
glance instead of making the reader read a screen inside a picture.

**Drawn in one stroke weight**, in the room's own tokens, so a deployment that changes the
accent changes the pictures with it. **No letter and no word is drawn in them** — every mark is
a shape — so a picture means the same thing in Thai and in English, and the room's rule of one
language at a time needs no exception for it.

**No button in them is cyan.** Cyan means one thing — *this was measured* — and the landing's
three pictures sit side by side, so the gauge (the hunt's pool) and the measured line (the
evidence) may both be cyan while every button stays the room's own.

### The Panel Header (signature)

A 16px-padded Panel whose first line is a 12px semibold label — "The pool", "The shields", "The
findings" — and whose body follows. There is no kicker above it and no icon beside it; the label
is the header. This is the product's answer to the dashboard reflex: a named region of a console,
not a card with a big number in it.

## Do's and Don'ts

### Do:

- **Do** use the room's own colour only where the system measured something or where the reader
  is standing, and give the action to **white**.
- **Do** set computed numbers in the mono stack with tabular numerals, and typed numbers in the
  sans stack.
- **Do** keep every surface flat, and separate layers with a tonal step and a 1px hairline.
- **Do** name the next action on every screen, and give that action **the white pill**.
- **Do** put the command area first on a working screen, and keep the document order, the reading
  order and the focus order the same.
- **Do** give a card that opens something one link, and name that link after where it goes.
- **Do** check that any text a person must read clears 4.5:1 against the surface it sits on.
- **Do** pair every state color with the state written in words.
- **Do** keep the radius vocabulary (4 / 6 / 8 / 10 / 16, and the pill) and one default
  transition duration (120ms) across the product.
- **Do** carry both languages in every string, draw one of them at a time, and let the reader
  switch.
- **Do** give a row of a list a hairline and no box, and make the things that can be compared a
  table, so the numbers line up.
- **Do** hold prose to the measure, and give a panel that is wider than its prose a second column
  rather than a void beside it.
- **Do** tell a control apart by its **shape** — a pill, a fill, or plain text — and not by a
  colour that repeats.

### Don't:

- **Don't** let the room's own colour mean two things — the gauge and a link may not share it,
  and a link painted in it is a violation, not a style.
- **Don't** use ash (`#6a6b6c`) or stone (`#434345`) for text a person has to read; they are
  decoration tokens, and the low-contrast uses that carried them were replaced with mute.
- **Don't** put a *decorative* kicker or eyebrow above a heading. A label that **carries
  information** is not a kicker and stays: the step you are on ("Step 2 of 3"), the kind of
  document this is ("Run report"), a status word ("Awaiting a plan"). A kicker is a word chosen to
  look like a label; a status label is a word the reader needs. The heading carries its own weight
  either way.
- **Don't** use tactical or military vocabulary — no *deploy*, *strike*, *target*, *attack*. This
  is an operations room, not a battlefield.
- **Don't** build a screen out of equal-weight cards of an icon, a heading, and a paragraph. The
  panels are named regions of a console.
- **Don't** draw a box around every row of a list. A box says *this is an object you open*; a
  command, a role and a probe on sale are lines of one thing.
- **Don't** lay the things on offer out as cards when they can be compared. Six prices in six
  boxes are six prices that cannot be weighed; six prices in six rows of one table can.
- **Don't** let a link carry a whole card as its name. The name says where it goes.
- **Don't** move a panel with CSS alone: a panel that leaves the document order leaves the
  keyboard behind.
- **Don't** add a drop shadow, a blur, or a gradient to make something feel finished.
- **Don't** add a glow, and don't remove the focus outline.
- **Don't** draw a growing progress bar. The only bar drains.
- **Don't** use monospace as a costume for "technical".
- **Don't** use emoji or Unicode glyphs as icons; there are no icons in the product today, and
  anything added later is drawn, in one stroke weight.

### Closed deviations — fixed on 2026-11-28, not to copy

These were in the room and are **not** the system any more. They are kept here so the next pass does
not re-invent them, and so a reader who remembers them knows they are gone:

- **Every control glowed.** The room spent its one accent on a halo around *every* control at once,
  which says *"this is live"* on forty elements and therefore says nothing on any of them — and it
  made a filled button, a text button and a card look like the same three things. **Closed by the
  white pill**: the action is **white** and singular, a secondary control is a **filled** button, a
  third control is **text**, and a thing you open is a **card**. The blur is gone from the
  product's CSS entirely — the stylesheet holds no `box-shadow` at all, and a guard says so.
- **The accent meant two things.** Cyan meant *"act here"* **or** *"this was measured"*, so a link
  and a gauge wore the same colour, and 111 links and about twenty buttons wore it. **Closed**: the
  accent means **one** thing less — *measured, or you are here* — and a link painted in it is now
  refused by the browser-measured guard. White took the action over.
- **The ground was three steps of blue.** The surfaces were slate (`#07090f`, `#0d1220`,
  `#0f172a`) — near-black with blue in them — and the hairline was `#1e293b`. **Closed** by a
  four-step ground of true near-black (`#07080a` → `#0d0d0d` → `#101111` → `#121212`) and a
  hairline of `#242728`.
- **The type was whatever the machine had.** The room asked the operating system for its
  letters, so it read as one thing on a developer laptop and another in the room's own rehearsal —
  and the machine the room runs on has no usable system font at all. **Closed** by **Inter** and
  **Noto Sans Thai**, self-hosted in `public/fonts/`, with the **`ss03`** stylistic set on — the
  alternate `g` that is the room's one typographic signature.
- **The text ran on Tailwind's slate.** Five shades of slate stood in for the room's own text
  ladder, so the room had a colour scale in two vocabularies. **Closed** by the room's own six
  steps — ink, strong, body, mute, ash, stone — with **502** call sites moved in one sweep.
- **One radius everywhere.** Every surface and control wore 8px, so a card and a button were the
  same shape. **Closed** by five radii, each with a job: 4 for a badge, 6 for a row, 8 for a
  control, 10 for a card, 16 for a frame, and the pill.

### Closed deviations — fixed on 2026-11-07, not to copy

These existed in the code and were **not** the system. They are kept here so the next pass does
not re-invent them, and so a reader who remembers them knows they are gone:

- **The phone kept the desktop's density.** The working screens (the arena, the hunt) collapsed
  to one column on a phone — the command first, which was right — but kept 12px and 14px type,
  the same panels and the same measures: a phone-sized screen of a 12px console. **Closed by the
  console density**: below `lg` the two working screens step their whole type scale up one notch
  (labels 12→14, prose 14→16), the measure moves with the type, and a control that stands alone
  gets a hit area a thumb can find. Scoped to `[data-density="console"]`.
- **No 400 weight in the code.** 122 semibold labels, 10 bold, zero regular — so prose was
  bold-ish. **Closed by stating the base weight**: prose is regular (400) because the body says
  so, a label asks for 600, and only the wordmark and a screen's title ask for 700. Measured
  after the fix: 126 semibold — every one a label or a status line — 13 bold, every one a
  heading, and 0 medium.
- **The ramp existed only in the hunt.** The colour ramp (cyan → marigold below a third → ember
  red below a sixth) was specified here and built in the hunt's pool, and the **run's** action
  budget had no gauge at all. **Closed by one gauge drawn twice** — the hunt's pool and a run's
  budget, one component, one ramp, both draining.
- **The Thai was always the second line.** Every pair was stacked, so the Thai was the quieter
  line under the English rather than the English's equal. **Closed twice**: first by the pair
  (two columns of the same measure, and one set of classes for both sides, so the Thai cannot
  be smaller or dimmer), and then — when the pair was **measured** on the shipped screens
  (2026-11-22) — by **the room drawing one language at a time**. Two columns halved the measure
  (about 35 characters instead of the system's 70) and gave the Thai about 45 pixels in a
  narrow column, which broke it into one word per line, because Thai has no spaces to break at.
  The Thai is still never smaller and never quieter; it is now the whole screen when the reader
  asks for it. A heading is not phrasing content, so a title writes its pair out as a grid by
  hand.
