# Design References — BOT BOSS ARENA

This document is the **reference set** chosen for BOT BOSS ARENA's visual system: what each
reference contributed, what was refused, and what was screened out. It is a decision record, not a
mood board.

Its companions: `PRODUCT.md` (the product truth — who this is for and what it must never become)
and `DESIGN.md` (the system itself, which is **normative**). If a reference and `DESIGN.md`
disagree, `DESIGN.md` wins. A reference is evidence for a decision, never a licence to copy a
screen.

---

## How the set was chosen

The PM named the starting point on 2026-11-05: the Awwwards UI-design collection
(`https://www.awwwards.com/websites/ui-design/`). Two honest notes about it:

- **That collection lists marketing sites, not operator interfaces.** Its entries are campaigns
  and landing pages; the listing pages carry a description and a screenshot rather than a
  described style. Useful as a register of taste, useless as a source of interface rules.
- **Awwwards' "Inspiration" pages are the useful half.** An Inspiration entry describes *one
  screen* — a hero section, an analytics dashboard, a product panel — which is the level at which a
  rule can actually be borrowed.

So the screen was widened to the collections that hold instruments rather than campaigns, and the
shortlist was judged on five questions:

1. Does it show an **interface**, or a page about a product?
2. Is the ground **near-black**, and is the accent *lit* rather than decorative?
3. Is the density **high** — panels, readouts, status, not whitespace?
4. Is **mono type used for measurement** rather than as a costume?
5. Does it **separate states by color** (pass / fail / needs-attention) instead of by vibe?

The PM then chose the direction — **Security Operations Console** — and the deliverable: **this
document plus `DESIGN.md`**, before any screen code was touched.

Collections screened: [UI Design](https://www.awwwards.com/websites/ui-design/) ·
[Dark Mode](https://www.awwwards.com/websites/dark-mode/) ·
[Black](https://www.awwwards.com/websites/black/) ·
[Data Visualization](https://www.awwwards.com/websites/data-visualization/) ·
[Dark Mode collection](https://www.awwwards.com/awwwards/collections/dark-mode/)

---

## The reference set

### 1. DarkMoon, AI Pentest Platform — **adopted, primary**

- Awwwards: <https://www.awwwards.com/sites/darkmoon-ai-pentest-platform>
- Inspiration: <https://www.awwwards.com/inspiration/editorial-mobile-journey-darkmoon-ai-pentest-platform>
- The product itself: <https://dark-moon.org/>

The closest thing to this product's twin in the set: an AI platform that runs agents against a
target and reports what it found. The jury's own words describe *a live attack-path map in a flat
black dashboard*, with terse uppercase HUD-style labels and a controlled dark control-room
aesthetic.

**Taken:** the flat black ground; a single lit accent against it; the register of small, terse,
instrument labels; the separation of product data onto a dark dashboard rather than a bright one.

**Refused:** the shader-rendered moon, the 3D attack-path map, the liquid-glass cards, the
scroll-driven cinematic. The arena has **no imagery and no brand assets** — `PRODUCT.md` records
that `public/` is empty and that nothing may be fabricated — and the game's drama belongs to the
site under test, not to the frame around it. Copying the cinematic hero would also import the
one register `docs/PRODUCT_SPEC.md` §5 rules out: a toy game rather than a professional product.

### 2. Dontechcenter — Command Center Interface — **adopted, register only**

- Awwwards: <https://www.awwwards.com/sites/dontechcenter>
- Element: <https://www.awwwards.com/inspiration/hero-section-command-center-interface-dontechcenter>

The most literal "command center" screen found in the set: black and charcoal grounds, vivid
accents, bright white text, small gray interface labels, a dense monitoring layout of compact
panels, status readouts, metrics and fine-lined technical overlays.

**Taken:** the *instrument grammar* — a screen as a set of compact, named panels with readouts;
small uppercase labels as the interface's connective tissue; thin borders and grid framing instead
of decoration; asymmetry used to point at one focal element.

**Refused:** its accent is **red**, which in this product means *a check failed* and can never be
the "act here" color; and the fine-lined technical overlay frames, which here would be decoration
rather than measurement. The register is borrowed; the color is not.

### 3. WhisperNode — Analytics Dashboard — **adopted, density only**

- Inspiration: <https://www.awwwards.com/inspiration/analytics-dashboard-whispernode-1>

A dark, data-heavy analytics panel: dark surfaces, contrast-focused charts, multiple metrics
presented at once, moderate-to-high density.

**Taken:** the density — several related numbers visible together, because a person defending a
finding needs the budget, the count and the verdict in the same glance.

**Refused:** charts as content. The arena's evidence is a **record** — actions, verdicts, digests —
not a time series, and `docs/PRODUCT_SPEC.md` §5 rules out a generic dashboard of charts and
tables.

### 4. Blackbook — SaaS product design with dashboard UI — **adopted as a counter-example**

- Inspiration: <https://www.awwwards.com/inspiration/case-study-saas-product-design-with-dashboard-ui-and-data-visualization-blackbook-talk-to-my-agent>

The classic "product dashboard" case study, and the exact shape this product must not take: equal
weight cards, each with a heading and a paragraph, arranged in a grid.

**Taken:** as the negative example named in `DESIGN.md`'s Do's and Don'ts — "Don't build a screen
out of equal-weight cards of an icon, a heading, and a paragraph."

### 5. DarkMoon the open-source project — **adopted, as the domain analogue**

- <https://dark-moon.org/> · <https://github.com/ASCIT31/Dark-Moon>

The closest existing analogue in the *domain*, not just in taste: an open-source platform running
AI agents against a target for a living.

**Taken:** proof that the flat-black, terse-label, agent-console aesthetic can carry a real
security product — and a check on our own ambition, since it shows how much of this register is
already occupied.

**Refused / not settled by it:** the arena's own rules are not in that project — a **named person**
approves every plan (D-035), a **rule** failure is a confirmed failure while a **value** failure is
only a suspected defect (D-041), and there are **no quiet fallbacks** (a planner that cannot
produce a plan refuses). None of that is visible in the reference, and none of it may be inferred
from it.

---

## Screened out

| Entry | URL | Why not |
|---|---|---|
| Monument | <https://www.awwwards.com/sites/monument> | A production company — editorial and marketing. Nothing to borrow about instruments. |
| The Pixel Shop | <https://www.awwwards.com/sites/the-pixel-shop-1> | "An immersive world full of narrative" — a narrative showcase, the opposite of a working console. |
| Genesis FX Markets | <https://www.awwwards.com/sites/genesis-fx-markets> | A trading campaign with a luminous globe. A dark trading *hero* is not an operator console, and the globe is imagery we do not have. |
| SoundWaves World | <https://soundwaves.world/> | A metaverse music concert. During screening the page returned only a title — no readable interface to judge — and a concert is not an operator's screen. |
| yggy.ai | — | The TLS handshake failed during screening. Excluded rather than guessed at. |

Rejected in principle, over the whole screen: the **shader hero / 3D globe / liquid-glass**
register. The arena ships no imagery, has no logo, and is not allowed to invent assets — a
direction that depends on a rendered hero is a direction that depends on a fabrication.

---

## How the references reach the system

| Decision in `DESIGN.md` | Where it came from |
|---|---|
| Near-black ground, one lit accent, tonal layering, no drop shadows | DarkMoon's flat black dashboard; the arena's existing `--color-arena-*` tokens |
| Instrument grammar: compact panels, terse uppercase labels, hairline framing | Dontechcenter's Command Center Interface |
| High density; numbers visible together | WhisperNode; the product's own evidence density |
| Cyan reserved for *act here / measured* | The product's own semantics — the plan-confirm gate and the measured budget |
| Green / red / marigold as pass / fail / needs-a-person | The product's five outcome classes and six extension statuses |
| Mono for measurements only | The product's discipline that typed text never reaches the browser (D-036) |
| The fuel gauge drains | The pool of 150 actions is spent, never earned |
| No charts, no equal-weight card grids | `docs/PRODUCT_SPEC.md` §5; Blackbook as the counter-example |
| No imagery, no logo | `PRODUCT.md` — `public/` is empty and nothing may be fabricated |

---

## Rules for using this document

1. **A reference is evidence for a decision, not a licence to copy a screen.** If a screen does not
   match `DESIGN.md`, `DESIGN.md` wins, and the reference gets updated or dropped.
2. **Nothing here is a brand asset.** There is no logo, no icon set, no photograph. The next
   person to need one must have it made, not borrowed from a screenshot.
3. **New references are added with two lines:** what was adopted, and what was refused. A
   reference without a refusal is a mood board.
4. **The set is allowed to shrink.** A direction that has been absorbed into `DESIGN.md` no
   longer needs its citation; the decision lives in the system, not in the link.
