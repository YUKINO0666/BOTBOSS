# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The arena is a web application, played in a browser. Three audiences, all confirmed.

1. **A visitor on the public internet** — the primary audience from 2026-11-05. Someone opens the
   arena with no account, no API key and no setup, picks a mission or the whole hunt, commands the
   AI squad, watches the evidence arrive, and leaves with a bug report they can defend. Their job:
   *find out whether a site behaves correctly, and prove it.* This person is the reason the arena
   has to work without a login and without configuration.
2. **Students and instructors in software engineering** — the same loop used as a teaching artifact.
   A mission is a bug to find; the report is the answer sheet; the class compares reports.
   `docs/COMMITTEE-GUIDE.md` §1.1 names this group as the primary one.
3. **A committee or reviewer** — reads the guide and the reports, and checks the project's claims
   against what the code and the recorded runs actually did.

The **VS Code extension is a separate product** (D-055) with its own spec
(`docs/EXTENSION_SPEC.md`), its own plan and its own record; the freelancer-and-agency persona
(`docs/PRODUCT_SPEC.md` §2, Persona C) belongs to it, not to this one.

## Product Purpose

**Let a person find and prove real defects in a web application, with an AI squad that acts only
under their approval.**

The arena is two things at once, which is the point. It is the **demo world** — a deliberately
imperfect shop with documented defects that a mission sends the player to reproduce — and it is the
**engine** the extension reuses: the browser runner, the evidence store, the verifier and the
report builder (`docs/DECISIONS.md` D-067).

Success is not "the agent found something." Success is a report a stranger can reproduce and
believe, backed by recorded actions, a screenshot, and the target's own words. Every mechanic —
the budget, the market of probes, the shield, the re-proof — exists to make a claim defensible
(`docs/PRODUCT_SPEC.md` §13, "Make the testing process feel like a game, but make every reported
bug defensible with evidence").

There are two doors, and both end in a report: the **mission door** (one mission, its own budget)
and the **hunt door** (all five raids, one shared pool) — `docs/GAME.md` §2.1.

## Positioning

The mechanism a neighbouring product could not truthfully copy:

- **Nothing runs without a named person.** The plan-confirm gate (D-035) puts the whole plan in
  front of the user — every action, every check — and a browser opens only after they approve it.
  A refused plan still leaves a record.
- **Rule versus value.** A check that relates the target's *own* numbers to each other — the total
  against the lines above it — is a **rule**: if it fails, the target contradicts itself, and that
  is a `confirmed_failure`. A check against a number the tester wrote down is a **value**: it is a
  `suspected_defect`, because the plan may be the thing that is wrong. The strength is a property
  of the check's kind, in code, so a plan cannot promote its own guess into a confirmed bug.
- **One record, and the report is a function of the rows.** The report builder contains no free
  text; the classification is recomputed from the stored rows rather than copied, so a reader with
  the database open finds exactly what the reader on the page found.
- **No quiet fallbacks.** The planner is chosen once — scripted or model — and a mode that cannot
  produce a plan **refuses** rather than substituting the other one. Every run carries its
  `plannerMode`, in the UI and in the report.
- **The game is a boss with a health bar and a clear win and loss** (PM, 2026-11-05). Five raids,
  five shields, one pool of 150 actions, a market of probes priced in actions, and a finding that
  only counts once it has survived being re-proved against a shop that was just cleared.

## Operating Context

- **Local development.** `npm run dev` (the arena, `127.0.0.1:3066`), `npm run demo` (the store
  under test, port 3101, loopback only), `npm run verify` (lint, typecheck, unit, e2e),
  `npm run doctor` (preflight).
- **Intended deployment: the public internet** (PM, 2026-11-05). Today the arena binds
  `127.0.0.1` (D-025) and the demo store is loopback-only; both change with that goal.
- **The demo store is one world.** Its basket, promo code and stock are global, one button resets
  it for everybody (D-024), and five of its fourteen defects are only safe while it stays on
  loopback (`demo/defects.md`). On a public arena this must become per-visitor.
- **The classroom loop.** An instructor picks a mission; a student runs it; the class compares the
  reports.
- **The review loop.** A reviewer reads `docs/COMMITTEE-GUIDE.md` and reproduces the numbers; §7
  of that guide lists the commands.
- **The browser is a real dependency.** The runner needs a real Chromium, and on this machine the
  rootless libraries in `~/.tooling/syslibs` and the font config in `~/.tooling/fonts.conf`.
  Launching without them produces a page whose DOM is correct and whose every glyph is invisible.

## Capabilities and Constraints

**What it does**

- Two doors — a single mission (`/missions` → `/arena/[missionId]`) and the whole hunt
  (`/campaign` → `/campaigns/[campaignId]`) — both ending in a report (`/runs/[runId]`).
- Five deployed missions (`m1-price-check`, `m1-guard-the-gate`, `m1-double-charge`,
  `m1-indistinguishable-buttons`, `m1-invisible-inventory`), each PM-approved defect by defect
  and reproduced by hand. The store carries fourteen documented seeded defects; nine ship enabled.
- A bounded action set, and nothing else executes: `navigate`, `click`, `fill`, `select`,
  `read_text`, `screenshot`, `wait_for`, `read_console`, `read_response`, `read_source`,
  `read_cookies`. No model and no user can execute JavaScript or shell in the browser context.
- A budget and a wall clock per run: 30 actions for a mission run; 150 for the whole campaign.
- The Explorer and the Chaos Tester as real agents, in that order, each with its own plan, browser
  context and evidence directory (D-061). Thirty probes and five quick looks in the market; six
  commands in the command area; re-proving a finding against a freshly cleared shop; the
  detective's board, which lives in the browser and never in the database.
- The arena's vocabulary of outcomes is five: `confirmed_failure`, `suspected_defect`,
  `inconclusive`, `blocked`, `infra_failure`. The **six statuses** (Passed, Failed, Inconclusive,
  Skipped, Infrastructure Failure, Not Verified) belong to the extension.

**Constraints that do not move**

- The plan-confirm gate and the read-only default, enforced at the gate *and* at the runner
  (D-035, D-051). A plan that changes after approval is refused; a refused run still leaves a
  record.
- Navigation stays inside a validated allowlist. DNS is resolved and every resolved address is
  checked against loopback, private, link-local, CGNAT and cloud-metadata ranges, and
  re-validated after every redirect. Fail closed.
- Credentials stay server-side. The application never reads `.claude/settings.json`. What the
  runner types is never written down — only a length and a digest (D-036).
- A report is a function of the stored rows, and the builder contains no free text.
- No fabricated results. Every run carries its planner mode. A check that cannot fail is not a
  check.
- Dependencies are pinned exactly, and no dependency is added without approval. No Docker, no
  database server, no paid service.
- The evidence store is bounded: 100 MB for the whole store, 10 MB per run, and the run that is
  running now is the last to be evicted.

**Open decisions — settled direction recorded, detail not settled**

- **Per-visitor isolation.** Direction (2026-11-05): no login, and each visitor's data — demo
  shop, campaign rows, board — is kept separate from everyone else's. The mechanism is undecided.
- **The AI quota for public visitors.** Direction (2026-11-05): the operator's key, with a quota
  per day. The number, the unit and the behaviour when it is exhausted are undecided.
- **Mobile.** Direction (2026-11-05): the arena must be usable on a phone. The current screens are
  desktop-density two-column grids; the scope of the work is undecided.
- **Sound and animation.** Direction (2026-11-05): both are wanted. The asset pipeline, the
  off-switch, and the risk to a fragile e2e suite are undecided.
- **The accessibility standard.** Undecided. The PM asked for an audit and a proposal first
  (2026-11-05).
- **Whether "Test My Website" (`/target`) is open to the public at all.** It renders an honest
  blocked state today, and it is the route that would let a stranger point the arena at an
  arbitrary URL.

## Brand Commitments

- **Name:** BOT BOSS ARENA — the arena and the extension share it.
- **Voice: English primary, Thai paired — and the reader switches between them.**
  The Thai sits *with* the English, not after it (2026-11-05), and it is never a footnote and
  never missing. What changed on 2026-11-22 is **how many languages are drawn at once**: the
  room draws **one**, English first, and a button in the bar every screen carries switches to
  the other. The reason was measured on the shipped screens, not guessed — a pair puts each
  language in **half** the column, so every paragraph ran at about **35 characters** instead of
  the system's **70**, and a pair in a narrow column (the hunt's five boss cells, the market's
  probe cards) gave the Thai about **45 pixels**, which broke it into **one word per line**
  because Thai has no spaces to break at. Both languages are still in every document; only one
  is drawn. The game itself is still one vocabulary — two spellings of the same thing
  (`เกราะ` vs `โล่`, `การล่าคืน` vs `การล่าค้น`) are still a defect, and the command names that
  carried a Thai label that was never drawn are still fixed.
- **Form: a region is a ledger, not a stack of boxes.**
  The room used to draw everything the same way — a rounded rectangle with a border, and the
  same one inside it — so six probes on sale were six boxes and their prices could not be put
  side by side. What changed on 2026-11-22: a **row of a list** carries a hairline and **no
  box**; the **market is a table** (the probe | what it costs | what it may change | buy); the
  **command area** and the **squad** are lists. A box says *"this is an object you open"*, and a
  command that does not open something, a role in the squad and a probe on sale are **lines of
  one thing**. Where the lines on offer can be **compared**, they line up in columns: six prices
  in six boxes cannot be weighed; six prices in six rows of one table can.
- The demo shop's own copy is Thai throughout. It is the system under test, not the product's
  chrome, and its language is its own.
- **The visual direction is fixed in `docs/PRODUCT_SPEC.md` §5**: a dark, futuristic testing arena;
  a professional software product rather than a toy game; high information clarity; restrained
  neon accents; distinct visual states for running, passed, failed, blocked and needs-review; and
  no generic dashboard of charts and tables. This record does not restate or extend it.
- The game's vocabulary is fixed in `docs/GAME.md` (§4, and Appendix C for the English/Thai
  glossary).
- **There are no brand assets.** `public/` is empty; there is no logo and no committed icon set.
  Future work must not fabricate one.

## Evidence on Hand

- **The demo store** — `demo/`: a zero-dependency Node server with fourteen documented seeded
  defects, nine of them enabled, generated into `demo/defects.md`. It is the product *and* the
  evidence.
- **Screenshots** — `screenshots/play/` (landing, missions, hunt, arena — the four shots
  `docs/GAME.md` §7 argues from) and `docs/screenshots/` (nineteen milestone shots).
- **Mutation proofs** — `tools/proofs/`: ten scripts that break one guard at a time in a throwaway
  worktree and show it go red. The method is the project's own proof that a check can fail.
- **The decision record** — `docs/DECISIONS.md`, D-001 through D-067.
- **The two reader documents** — `docs/COMMITTEE-GUIDE.md` and `docs/GAME.md`, both in Thai.
- **The honest limits** — `docs/LIMITATIONS.md` and `docs/SECURITY-REVIEW.md`.
- **The suite** — `npm run verify` (lint, typecheck, unit, e2e). The current figure is recorded in
  `CLAUDE.md`; it moves every milestone, so read it there and not here.
- **Not on hand, and never to be invented:** no logo or brand assets; no testimonials, customer
  names or usage numbers; no coverage or benchmark claims; no public deployment and no public
  user data; no accessibility audit; no recorded play-test data from real visitors.

## Product Principles

1. **Evidence before claims.** A screenshot that does not exist is not evidence, and a check that
   could not be judged is not a failure.
2. **Nothing runs without a named person.** Every risky action, every plan, every probe and every
   suggestion waits for a person who says yes — by name.
3. **No quiet fallbacks.** A mode that cannot do its job refuses and says why. A label that can
   lie is worse than no label.
4. **One record, and the report is a function of the rows.** What the reader sees is what the
   database holds, and the classification is recomputed rather than copied.
5. **The boss is the site under test.** The game exists to make a finding survive being re-proved,
   not to flatter the player. The player is a detective: they choose what to believe and what to
   spend their budget proving.

## Accessibility & Inclusion

- **The standard is undecided.** The PM asked for an audit and a proposal before choosing one
  (2026-11-05). Until it is chosen, treat it as open — and do not silently pick WCAG level in a
  single component.
- **Known state.** The arena carries some `aria-label`, `aria-pressed`, `aria-live` and a
  `role="group"`; the board's notes are labelled. The demo store ships an accessibility defect on
  purpose — `remove-buttons-share-accessible-name`, where the Remove control's accessible name does
  not identify the product it removes, which is the mission `m1-indistinguishable-buttons`.
- **Mobile is a requirement** (2026-11-05), not a nicety.
- **Sound and animation must never be the only channel for information**, and must have an
  off-path (`docs/GAME.md` §10.3).
- The interface carries **both** languages in every document and **draws one of them**, and the
  reader switches (2026-11-22), so both languages must be able to grow without one of them being
  silently truncated, and the Thai must not be the place where meaning is lost.
