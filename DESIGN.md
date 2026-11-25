---
name: BOT BOSS ARENA
description: An instrumented operations console where a person commands AI testers and sees only what the evidence supports.
colors:
  signal-cyan: "#22d3ee"
  signal-cyan-dim: "#0e7490"
  phosphor-green: "#34d399"
  ember-red: "#f87171"
  marigold: "#fbbf24"
  void: "#07090f"
  panel: "#0d1220"
  inset: "#0f172a"
  graphite: "#1e293b"
  text-primary: "#e2e8f0"
  text-strong: "#cbd5e1"
  text-muted: "#94a3b8"
  text-faint: "#64748b"
typography:
  display:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "3rem"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.3
  body:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.4
  telemetry:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
rounded:
  lg: "8px"
  full: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
components:
  button-primary:
    backgroundColor: "transparent"
    textColor: "{colors.signal-cyan}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "6px 12px"
  button-primary-hover:
    backgroundColor: "color-mix(in srgb, #22d3ee 14%, transparent)"
    textColor: "{colors.signal-cyan}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "6px 12px"
  button-cta:
    backgroundColor: "color-mix(in srgb, #22d3ee 8%, transparent)"
    textColor: "{colors.text-primary}"
    typography: "{typography.title}"
    rounded: "{rounded.lg}"
    padding: "20px"
  button-cta-hover:
    backgroundColor: "color-mix(in srgb, #22d3ee 14%, transparent)"
    textColor: "{colors.text-primary}"
    typography: "{typography.title}"
    rounded: "{rounded.lg}"
    padding: "20px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.text-muted}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    padding: "6px 12px"
  card:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "16px"
  card-inset:
    backgroundColor: "{colors.inset}"
    textColor: "{colors.text-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "12px"
  input:
    backgroundColor: "{colors.inset}"
    textColor: "{colors.text-primary}"
    typography: "{typography.body}"
    rounded: "{rounded.lg}"
    padding: "6px 8px"
  chip-pass:
    backgroundColor: "transparent"
    textColor: "{colors.phosphor-green}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  chip-fail:
    backgroundColor: "transparent"
    textColor: "{colors.ember-red}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  chip-warn:
    backgroundColor: "transparent"
    textColor: "{colors.marigold}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "2px 8px"
  bar-fuel:
    backgroundColor: "{colors.inset}"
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
most arguments about this system: an element may glow because it is *live and clickable*, never
because a glow looks impressive; a bar may drain because the pool of actions is genuinely being
spent, never as a progress flourish; an accent color appears only where a person can act or where
the system has measured something. Nothing pulses for attention, nothing celebrates, and there are
no gamified scoreboards in the product chrome. The game is in the target, not in the frame around
it.

**Key Characteristics:**

- **One lit accent.** Cyan means *act here* or *this was measured* — nothing else.
- **Flat, tonal depth.** Three near-black surfaces and a 1px hairline; no drop shadow anywhere.
  The one blur in the product is the glow on an interactive element, and it says "this is live".
- **Instrument type.** Labels at 12px semibold, prose at 14px regular, measurements in mono.
- **One focus per screen.** Every screen has exactly one thing that is the next action.
- **Evidence before assertion.** Empty states and inconclusive results look quiet, not loud.
- **Bilingual by pairing, one at a time.** Every string carries both languages; the room draws
  **one**, English first, and the reader switches (2026-11-22). The Thai is never missing and
  never a footnote — it is the whole screen when the reader asks for it.

## Colors

A near-black room with one lit signal and a small family of state colors that only ever appear
where a verdict is being reported.

### Primary

- **Signal Cyan** (`#22d3ee`): the accent, and the only color that means *you can act here* or *the
  system measured this*. It marks primary buttons, links, the fuel gauge's fill, and the numeric
  evidence a run produced. It is never decoration, never a background wash, and never a heading
  color. Measured contrast: 11.01:1 on the page ground, 10.33:1 on a panel, 9.88:1 on an inset.
- **Signal Cyan Dim** (`#0e7490`): the border of an interactive element at rest, and the active
  edge of a control. It carries no text (3.72:1 — below the text floor, above the 3:1 floor for
  non-text boundaries, which is exactly what it is used for).

### Secondary

The product's report vocabulary has more than two states, and each must be distinguishable at a
glance. These are not brand secondaries; they are the **signal family**, and they appear only
where an outcome is being shown.

- **Phosphor Green** (`#34d399`): a check passed, a check was satisfied, a finding is confirmed.
  10.35:1 on the ground.
- **Ember Red** (`#f87171`): a check failed, a target contradicted itself, the pool is nearly
  exhausted. 7.20:1 on the ground.
- **Marigold** (`#fbbf24`): needs a person's judgement — a plan awaiting approval, a suggestion
  that needs a reason, a resource running low, an outcome that is not yet a verdict. 11.92:1 on the
  ground.

### Neutral

- **Void** (`#07090f`): the page ground. The room is lit only where something happens.
- **Panel** (`#0d1220`): a raised surface — the `.arena-panel` card, a card in the hunt, the
  report's sections.
- **Inset** (`#0f172a`): a recessed surface — an input's well, the fuel track, a code or digest
  block. This is the third surface, and it is tokenized and in use: `--color-arena-inset` is the
  code's name for it, and the wells, the tracks and the code blocks all sit on it.
- **Graphite** (`#1e293b`): the hairline. Every border in the product is 1px of graphite.
- **Text Primary** (`#e2e8f0`): body prose and the default text color. 16.15:1 on the ground.
- **Text Strong** (`#cbd5e1`): prose that must read above the muted body — a mission objective, a
  lead line, a value. The text scale runs **Primary → Strong → Muted → Faint**, and only a
  heading takes the brightest step. 13.41:1.
- **Text Muted** (`#94a3b8`): supporting text, captions, the Thai that sits beside English.
  7.76:1.
- **Text Faint** (`#64748b`): **decoration only** — rules, disabled marks, a label whose meaning is
  carried by the element beside it. At 4.18:1 on the ground and 3.92:1 on a panel it fails AA for
  text. It was the most-used muted color in the code (152 uses of `text-slate-500` plus 8 of
  `text-slate-600`, the latter 2.63:1 on the ground); **all of those were replaced with
  `text-slate-400`**, which clears 4.5:1 on every surface the product uses. Text Faint stays a
  decoration token, used only where nothing has to be read.

### Named Rules

**The One Meaning Rule.** Signal Cyan means exactly one thing: *act here, or this was measured*.
It is never a background, never a heading, never a bar that grows. If a second meaning is needed,
the answer is a different token, not a second use of cyan.

**The 4.5 Rule.** Any text a person must read clears **4.5:1** against the surface it actually
sits on. `#64748b` is decoration; it is never the last word on a screen, and a label that needs it
must carry the meaning somewhere else.

**The Readability Rule.** The four state colors are chosen to be read as *text* (6.45:1 or better
on every surface), not as swatches. If a state color is ever used as a small dot or a 3px bar, the
name of the state must also be written in words next to it.

**The Fuel Rule.** A bar that shrinks means a resource being spent. The arena has exactly one
kind of bar and it only ever drains: the hunt's pool of actions and a run's action budget are
the same gauge, drawn twice.

## Typography

**Display Font:** the platform sans stack — `ui-sans-serif, system-ui, -apple-system, 'Segoe UI',
sans-serif`
**Body Font:** the same platform sans stack, at 400 for prose
**Label/Mono Font:** the platform mono stack — `ui-monospace, SFMono-Regular, Menlo, Consolas,
'Liberation Mono', monospace`

**Character:** one voice in two registers. The sans stack carries language — labels, headings,
prose, the Thai; the mono stack carries measurement — counts, budgets, digests, status codes,
version-ish strings. The split is functional, never decorative: monospace is not a costume for
"technical". The product ships no webfont and adds no dependency; the stacks are what the
operating system already has, which also keeps the arena usable on a phone with no network.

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

**The Cyan Rule.** Signal Cyan paints **three** things and no others: a **control a person can
act on** (the commands, the buy buttons, the links), the **gauge** (the one thing the system
measured), and **the one thing the hunt is on now** (the boss's playing cell). A **state** is
never cyan — a step label, a path, a broken shield, a verified finding, the door the reader is
already in — because a state is not an action, and cyan that means "this is a fact" is cyan that
means two things. (M12-T4, 2026-11-23 ✅ ✅.)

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

**This system has no drop shadows.** No surface in the product is lifted off the surface below it,
and that is the design, not an omission: depth is carried by **tonal layering** — Void → Panel →
Inset — separated by a 1px Graphite hairline. Surfaces never float above each other; they step.

There is one deliberate exception, added by decision (PM, 2026-11-05): **an interactive element
glows.** The glow is a state signal, not a depth cue and not decoration — it says *this is live and
clickable right now*. It therefore never appears on a non-interactive element, never on a
disabled one, and never on a passive panel. Because the product ships no drop shadows, the glow is
the system's only use of blur, and it is spent on exactly one meaning. It is the only
`box-shadow` in the product's CSS, and it is named `--arena-glow-rest` / `--arena-glow-active` so
that the one exception cannot be mistaken for a rule.

The **focus ring is separate and stronger**: a solid 2px Signal Cyan outline at 2px offset. A glow
alone is not an adequate focus indicator, so the two never substitute for each other — the glow
says "interactive", the outline says "here".

### Shadow Vocabulary

- **Glow Signal Rest** (`0 0 0 1px rgba(34,211,238,0.30), 0 0 10px -6px rgba(34,211,238,0.55)`):
  the halo on an interactive control at rest, layered over its 1px border.
- **Glow Signal Active** (`0 0 0 1px rgba(34,211,238,0.75), 0 0 18px -4px rgba(34,211,238,0.75)`):
  the same control under the pointer or keyboard focus. The intensity, not the hue, changes.
- **Focus Outline** (`outline: 2px solid #22d3ee; outline-offset: 2px`): the keyboard focus
  indicator. It is an outline, not a glow, and it is never removed.

### Named Rules

**The Flat Surface Rule.** Surfaces are flat at rest. Nothing is lifted, and nothing casts a
shadow onto the surface below it.

**The Glow Rule.** A glow appears on exactly one thing: an element that is interactive right now.
If it cannot be clicked, it does not glow.

**The Focus Rule.** The focus ring is a solid 2px cyan outline at 2px offset, on every focusable
element, on every surface. It is never replaced by a change of color, a border shift, or a glow.

## Shapes

**One radius: 8 pixels** (`0.5rem`, Tailwind's `rounded-lg`) on every surface and every control.
Bars and counters are fully round (`rounded-full`). The system carried a second radius —
`.arena-panel` and `.arena-button` used 12px (`0.75rem`) — and it is now **8px everywhere**: the
two component classes in `globals.css` carry `border-radius: 0.5rem`, so the code and the system
say the same thing.

**Borders are hairlines.** 1px Graphite (`#1e293b`) on every panel, control and divider. A 1px
accent-dim border marks an interactive control; a 1px accent border marks the primary one. No
border thicker than 1px, and no colored border on a single side of a card.

**Surfaces are square-edged, never clipped.** Nothing is masked, nothing is a circle, and no
photographic silhouette is approximated with a geometric cut-out — the product has no imagery
that would need one, and it has no logo.

### Named Rules

**The One Radius Rule.** 8 pixels everywhere, except bars and counters, which are fully round. A
second radius is a defect, not a variant.

**The Hairline Rule.** Borders are 1px. If a boundary needs more than a hairline to read, the
surfaces need more tonal separation — not a thicker border.

## Components

The arena's components are instrument parts: they hold a number, a state, or an action, and they
say which one they are holding.

### Buttons

- **Shape:** 8px radius (0.5rem), 1px border, no shadow.
- **Primary:** transparent ground, 1px Signal Cyan border, Signal Cyan text at 12px semibold,
  padding 6px × 12px. Hover: the ground fills to 14% cyan and the border goes to full cyan —
  **120ms**, the default transition in the product. This is the "act here" button: confirm a plan,
  run a mission, buy a probe.
- **Call to action (landing only):** a block-level panel — 8% cyan ground, 1px Signal Cyan Dim
  border, 20px padding, 18px semibold title — holding one short heading and one line of prose.
  Hover raises the fill to 14%.
- **Ghost:** transparent ground, no border, Text Muted at 12px semibold. For a link that is
  available but not the main act.
- **Glow:** every interactive control carries **Glow Signal Rest** — a 1px cyan ring at 30% and a
  soft 10px halo — and **Glow Signal Active** under the pointer, where the ring goes to 75% and
  the halo to 18px. A control that cannot be clicked does not glow: disabled is `box-shadow: none`.
- **Focus:** 2px cyan outline at 2px offset, plus the glow. **Disabled:** Text Faint at 50%
  opacity, no glow, `cursor: not-allowed` — disabled means not clickable, so it does not glow.

### Chips / Status

- **Style:** a fully-round pill, 2px × 8px padding, transparent ground, 12px semibold text in the
  state color, 1px border in the same color at low alpha. No fill behind it: the state is named,
  not washed.
- **States:** `phosphor-green` for a passed check, `ember-red` for a failed one, `marigold` for
  "needs a person", `text-muted` for "not verified". The five outcomes of a run — confirmed
  failure, suspected defect, inconclusive, blocked, infrastructure failure — each have a chip, and
  **a chip is always paired with its name in words**: the color is a fast path, never the only
  channel. This mirrors the product rule that sound and animation are never the only channel
  either.

### Cards / Containers

- **Corner Style:** 8px.
- **Background:** Panel (`#0d1220`); Inset (`#0f172a`) for a recessed well inside a card.
- **Shadow Strategy:** none — see Elevation & Depth.
- **Border:** 1px Graphite.
- **Internal Padding:** 16px for a card, 12px for a compact card or an inset well.
- **A card that opens something is a panel with one link in it.** The mission card is a panel; the
  link is the mission's **title**, and the title's `::after` covers the panel — so one click
  anywhere on the card opens the mission, and the panel answers to the focus by lighting up
  (`:focus-within`). The link's **name is the title**: "The Price is Right" is a door, and a link
  named with four hundred characters of objective, criteria and deployment notes is noise. That is
  what a screen reader said before the card was split into a panel and a title.

### Inputs / Fields

- **Style:** 1px Graphite border, Inset ground, 8px radius, 6px × 8px padding, 14px Text Primary.
- **Focus:** the border goes to Signal Cyan, the focus outline appears, and the field gains the
  glow. **Error:** the border goes to Ember Red and the message beneath the field names both the
  problem and the recovery. **Disabled:** Text Faint text on the Inset ground at 60% opacity.
- **Placeholder:** Text Muted, never Text Faint — a placeholder is text a person has to read.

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
takes the focus — Signal Cyan text on the Panel ground, a 1px cyan border, the focus ring, and
the active glow, because it is the one thing on the screen that is interactive at that moment.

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

- **Do** use Signal Cyan only where a person can act or where the system measured something.
- **Do** set computed numbers in the mono stack with tabular numerals, and typed numbers in the
  sans stack.
- **Do** keep every surface flat, and separate layers with a tonal step and a 1px hairline.
- **Do** name the next action on every screen, and give that action the cyan treatment.
- **Do** put the command area first on a working screen, and keep the document order, the reading
  order and the focus order the same.
- **Do** give a card that opens something one link, and name that link after where it goes.
- **Do** check that any text a person must read clears 4.5:1 against the surface it sits on.
- **Do** pair every state color with the state written in words.
- **Do** keep one corner radius (8px) and one default transition duration (120ms) across the
  product.
- **Do** carry both languages in every string, draw one of them at a time, and let the reader
  switch.
- **Do** give a row of a list a hairline and no box, and make the things that can be compared a
  table, so the numbers line up.
- **Do** hold prose to the measure, and give a panel that is wider than its prose a second column
  rather than a void beside it.
- **Do** give an interactive element the glow, and give nothing else one.

### Don't:

- **Don't** let Signal Cyan mean two things — the gauge and a button may not share it.
- **Don't** use `#64748b` (`text-faint`) for text a person has to read; it is a decoration token,
  and the 160 low-contrast uses that carried it have been replaced with `text-slate-400`.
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
- **Don't** glow anything that is not interactive, and don't remove the focus outline.
- **Don't** draw a growing progress bar. The only bar drains.
- **Don't** use monospace as a costume for "technical".
- **Don't** use emoji or Unicode glyphs as icons; there are no icons in the product today, and
  anything added later is drawn, in one stroke weight.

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
