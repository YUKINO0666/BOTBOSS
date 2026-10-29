# Development Guide

How to set up, run, and verify BOT BOSS ARENA on a machine like this one — including the
workarounds that are not obvious from the code.

If you only remember one command, it is:

```bash
npm run doctor
```

It checks everything that can go wrong before you write a line of product code.

---

## 1. Prerequisites

| Requirement | Version | Checked by `npm run doctor` |
| --- | --- | --- |
| Node.js | ≥ 22 (uses the built-in `node:sqlite`) | yes |
| npm | ≥ 10 | yes |
| Free disk | ≥ 1.5 GB minimum, 3 GB recommended | yes |
| Chromium shared libraries | Ubuntu 24.04 set, 61 MB | yes |
| Playwright Chromium build | revision `1248` | yes |
| Font configuration | ≥ 1 usable font | yes |
| Project dependencies | installed | yes |

**No `sudo` is required, and none is available.** Every browser workaround below is rootless
and lives entirely in `~/.tooling/`.

---

## 2. First-time setup

```bash
npm ci                       # install exact pinned dependencies
npm run setup:browser-libs   # download + extract Chromium libs and fonts (~81 MB)
npx playwright install chromium
npm run doctor               # must report PASS before you continue
```

`npm run setup:browser-libs` is idempotent — re-run it after an OS upgrade or if `doctor`
reports missing libraries. It is the only step that touches the network outside `npm ci`.

> **This sequence is a test, not a suggestion.** On 2026-10-29 the arena ran it as a
> **clean checkout** — `git clone` to a temporary directory, then the four commands above — and
> it found **two defects the working tree could not have found**: `HEAD` did not typecheck, and
> a fresh clone **could not run the unit suite at all** (a tool's command line ran when the
> module was imported, and it read a file the repository deliberately does not contain).
> The full transcript, with the real output, is
> [`docs/SETUP-TRANSCRIPT.md`](SETUP-TRANSCRIPT.md); the rule it established is **D-059**.
>
> **Run it yourself** before you believe a change is installable:
>
> ```bash
> git clone <this repository> /tmp/arena-check && cd /tmp/arena-check
> npm ci && npm run setup:browser-libs && npm run doctor && npm run build
> npm run check
> ```
>
> It needs **≈1 GB** of free disk — which matters on this machine, and it is why the clone is
> deleted afterwards.

### What the setup script does

1. `apt-get download` the Ubuntu `.deb` packages Chromium needs (no root, download only)
2. `dpkg -x` them into `~/.tooling/syslibs/`
3. Write `~/.tooling/fonts.conf` so fontconfig can see the extracted fonts

`libllvm20` and `mesa-libgallium` are skipped on purpose: they are GPU libraries, and headless
Chromium renders with SwiftShader (software rasterisation) without them. Skipping them saves
40 MB of disk — which matters on this machine.

### Why `FONTCONFIG_FILE` is required

This machine has **no usable system fonts**. Without a font override, Chromium lays out every
glyph at **zero height**: the page renders, the DOM is correct, the text is present in the
markup — but it is invisible, and screenshots come back blank. This is the single most
dangerous failure mode in this project, because every "is this text visible?" assertion
would fail in a way that looks like a product bug rather than a missing font.

`tools/browser-check.mjs` asserts that rendered text has `boundingBox().height >= 8`, which
catches this. If `doctor` ever reports the font check passing while pages look blank, trust
the measurement over the screenshot.

---

## 3. Commands

| Command | What it does |
| --- | --- |
| `npm run doctor` | 7 preflight checks; exit 1 on any failure |
| `npm run dev` | Next.js dev server on port 3066, bound to `127.0.0.1` |
| `npm run build` | Production build |
| `npm run start` | Serve the production build on port 3066, bound to `127.0.0.1` |
| `npm run lint` | ESLint (flat config, `eslint-config-next`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test:unit` | Vitest — 132 tests over the domain layer, the demo store and the mission catalogue |
| `npm run test:e2e` | Builds, then runs Playwright Test — 36 tests |
| `npm run check` | lint + typecheck + unit (fast loop, ~5 s) |
| `npm run verify` | `check` + e2e (the full gate) |
| `npm run setup:browser-libs` | Regenerate the rootless browser libraries |
| `node tools/demo-rehearsal.mjs` | Rehearse the whole demo against the running arena and photograph it |
| `node tools/shots.mjs` | Photograph the arena's screens (landing, missions, hunt, arena) |

### The port is a decision, and it can be moved

The arena's port is decided in one place — `tools/run.mjs`, beside the bind address — and
`BOT_BOSS_PORT` moves it. The default is **3066**:

```bash
BOT_BOSS_PORT=3067 npm run build && BOT_BOSS_PORT=3067 npm run start
# → http://127.0.0.1:3067
```

This machine is shared, and on 2026-10-26 another user's Next.js dev server was holding
`0.0.0.0:3000`; the arena refused to start with `EADDRINUSE`. The default moved up to **3066**
on 2026-10-27 — a port nobody in the lab holds — so the arena starts without being told where
to go. A port that is not a number is handed to Next as it is, and Next refuses it out loud —
there is no silent fallback to another port, because an arena on a port nobody asked for is
worse than an arena that did not start.

The **demo store is not affected**: it binds itself, to `127.0.0.1:3101` (D-017). The **e2e
suite is not affected** either — it runs on its own port (3010, `PLAYWRIGHT_PORT`), so a
running arena never collides with it.

`npm run test:e2e` deliberately runs `npm run build` first: tests run against the production
server, not `next dev`. The dev server opens an HMR WebSocket that logs a console error on
every page load, and dev-mode rendering is not what users will actually run.

### Proving a check can fail (the rule-9 proof)

Spec §12 rule 9: *a check that cannot fail is not a check*. Every guard this project writes has to
be shown to go **red** when the thing it guards is broken. The proof lives in
[tools/proofs/](../tools/proofs/) and is run with `python3`:

```bash
python3 tools/proofs/m3-t4-mutation-proof.py \
  src/domain/exploration/mission-suggestions.ts \
  src/domain/exploration/suggestion.ts \
  src/runner/orchestrator/arena-suggestions.ts \
  src/llm/suggestion-prompt.ts \
  src/llm/model-suggestions.ts \
  src/app/api/runs/route.ts
```

It makes its own throwaway git worktree in a temporary directory, breaks one guard at a time,
runs the test file that guards it, and puts the file back after every mutation — so the checkout
is never modified and the state under proof is a commit. The files it may write are the ones
named on the command line; anything else is refused. `ONLY=M11` re-proves a single mutation.

**The one that works slightly differently** is `tools/proofs/m6-mutation-proof.py`, because the
guard it proves was written on 2026-10-29 and was **not committed when the proof was first run**:
it applies the main checkout's uncommitted diff to the worktree as well, so the proof covers the
state as it **will be** committed. The guard is committed now (`aabc296`), so the diff is empty
and the script behaves exactly like the others — but the ability to carry an uncommitted diff is
kept, because the next guard will be written the same way.

```bash
python3 tools/proofs/m6-mutation-proof.py \
  tools/check-settings.mjs \
  tests/unit/check-settings.test.ts
```

The demo store has to be running (`npm run demo`, port 3101): the ten shipped suggestions are
proved against a real shop and a real browser.

### The e2e suite needs the demo store, and it changes the store's state

The suite expects the demo store on **port 3101**. `playwright.config.ts` starts one if the port
is free, and **reuses** a store that is already running — a store you started is yours to keep.

Two consequences worth knowing before you run it:

- The reset spec (`e2e/reset-demo.spec.ts`) empties the store's cart, accounts and orders, and
  leaves it empty. If you have a shop set up that you care about, reset it afterwards.
- A **reused** store may have been started from an older registry, so it may not be the store the
  source describes. Anything that depends on the registry must start its own store — which is why
  the one test that asserts the store's current reset behaviour starts its own store from
  `demo/server.mjs` on a port of its own.

If port 3010 is taken, run with `PLAYWRIGHT_PORT=3025 npm run test:e2e`.

### Resetting the store by hand

The store's reset hook answers only to a request carrying `X-Demo-Reset: 1`, because it is
reachable from the player's browser and a bare form post from any website could otherwise empty
their shop:

```bash
curl -s -X POST -H "X-Demo-Reset: 1" http://127.0.0.1:3101/__test__/reset
```

In the arena, the "Reset demo store" button in the Web World header does the same thing
(`POST /api/demo/reset`, D-024).

---

## 4. Environment overrides

`LD_LIBRARY_PATH` and `FONTCONFIG_FILE` are applied automatically by three places. If you
change the list, keep all three in sync:

| File | Applies to |
| --- | --- |
| [tools/run.mjs](../tools/run.mjs) | `npm run dev` / `build` / `start` |
| [playwright.config.ts](../playwright.config.ts) | `npm run test:e2e` |
| [tools/doctor.mjs](../tools/doctor.mjs) | the browser-launch check |

Both paths honour `BOT_BOSS_LIB_DIR` and `BOT_BOSS_FONTS_CONF` overrides, so a different
machine can point them elsewhere without editing code:

```bash
BOT_BOSS_LIB_DIR=/opt/libs BOT_BOSS_FONTS_CONF=/opt/fonts.conf npm run doctor
```

### Calling `run.mjs` by hand

```bash
node tools/run.mjs node_modules/.bin/next start -p 3000
```

`next` is **not** on your `PATH` outside npm scripts. Always call the binary by path, or use
`npm run start`.

### The arena binds loopback, and `run.mjs` is where that is decided

The arena listens on `127.0.0.1`, not on `0.0.0.0` (D-025) — the demo store has always done the
same (D-017), and on a shared network a wide bind put the app and the store's reset route in
reach of other machines.

`tools/run.mjs` adds `--hostname 127.0.0.1` to any Next **server** command it starts, unless the
caller already chose a hostname. So the four ways of starting the arena — `npm run dev`,
`npm run start`, the Playwright `webServer`, and the command above — all get it, and there is one
place to change.

Two things to know:

- `next build` has no such option, so the wrapper leaves it alone. Only `next start` and
  `next dev` are touched.
- To put the app on the network on purpose, set `BOT_BOSS_HOST` (`BOT_BOSS_HOST=0.0.0.0 npm run
  dev`). Nothing in the product needs that, and the demo store's auth defects are only safe while
  the demo binds loopback.

Check what you actually got:

```bash
ss -ltnp | grep next-server     # want 127.0.0.1:3066, not 0.0.0.0:3066
```

### Reaching the arena from another machine

The arena binds loopback. That means:

- **From the machine itself** — open `http://127.0.0.1:3066`. Always works.
- **From a laptop on the same network** — `http://127.0.0.1:3066` will *not* work, and neither
  will `http://10.4.53.25:3066`. The first address means *your* machine; the second is refused on
  purpose, because the app is not published on the network. You need a tunnel, and there are
  three ways to get one.

**1. A forwarded port in VS Code (easiest).** With the remote connected, open the **Ports** tab
in the bottom panel → **Forward a Port** → `3066` → click the globe icon on the row. VS Code
opens a tunnel to this machine and gives you a local URL. The tunnel terminates here, so the
arena can stay on loopback.

**2. An SSH tunnel (no IDE needed).** On your laptop:

```bash
ssh -N -L 3066:127.0.0.1:3066 <user>@<this-machine>
```

Leave it running and open `http://127.0.0.1:3066/missions`. This machine is `dsi213`, address
`10.4.53.25`; the user is whoever owns the checkout (`git config user.name`).

**3. Binding the app to every interface (needs a deliberate decision).**

```bash
BOT_BOSS_HOST=0.0.0.0 npm run start
```

Then `http://10.4.53.25:3066` works from anywhere on the network. This re-opens exactly the
exposure D-025 closed — the app *and* the demo store's reset route become reachable by other
machines — and the e2e guard `the arena is not reachable from the network` fails while it is in
that state. Use it only while you are on a trusted network, and put it back afterwards.

To check which one you have:

```bash
ss -ltnp | grep -E 'next-server|:3101'
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3066/missions   # 200 from here
```

---

## 5. Architecture boundaries

These are enforced by ESLint `no-restricted-imports`, so a violation fails `npm run lint`
rather than being a code-review note.

| Layer | May import | Must never import |
| --- | --- | --- |
| `src/domain/**` | nothing — plain TypeScript | Next, React, Playwright, `node:sqlite` |
| `src/app/**` (UI) | domain | `playwright` |
| runner (M2+) | domain, `node:sqlite` | `src/app/**` |

The domain layer stays framework-free so it can be unit-tested without a browser and reused
if the UI is ever replaced. The UI must not drive Playwright directly — that is what the
runner is for, and it keeps every browser action inside one auditable place.

---

## 6. Troubleshooting

### `npm run doctor` fails: browser libraries

```bash
npm run setup:browser-libs && npm run doctor
```

Extracted libraries are tied to Ubuntu 24.04. After an OS upgrade, re-run the script.

### Pages render but all text is invisible

`FONTCONFIG_FILE` is not reaching the browser. Confirm the file exists:

```bash
ls -l ~/.tooling/fonts.conf
```

If it is missing, re-run `npm run setup:browser-libs`. If it exists, the process launching
the browser bypassed `tools/run.mjs` — see §4.

### `spawn next ENOENT`

`next` is not on `PATH`. Use `npm run start`, or call `node_modules/.bin/next` explicitly.

### The arena URL does not load in my browser

Two different causes, and they look the same from the browser.

**"This site can't be reached" / the connection is refused.** Almost always: the browser is on
*another* machine. `127.0.0.1` means the machine the browser is running on, not the one running
the app — and the app deliberately does not listen on the lab address. See
§"Reaching the arena from another machine" above. Check from the machine itself:

```bash
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3066/missions
```

`200` here and nothing in the browser means the browser is elsewhere — fix the tunnel, not the
app.

**The page loads but is blank, or the text is invisible.** That is the font trap of §2, not a
server problem: a page whose DOM is correct but whose every glyph has zero height. Run
`npm run doctor`, and check that the process serving the app went through `tools/run.mjs`.

**The page loads but shows the old build.** A server started before the last `npm run build`
keeps serving the build it started with. Restart it — `npm run start` again — rather than
trusting it.

### E2E tests fail with `ERR_CONNECTION_REFUSED`

The production server did not start. Check the reason before rerunning — usually disk
exhaustion. `npm run build` fails in a way that is easy to misread; run it alone.

### Disk full

Check `df -h /` first, then:

```bash
du -sh ~/.npm/_cacache node_modules .next
```

`npm cache clean --force` reclaims ~697 MB and is safe — the cache is re-downloaded on
demand. Nothing else should be deleted without explicit approval.

### Thai text shows as `????` or mojibake

A missing `charset` in a `data:` URL or an HTML `<meta>`. `data:text/html;charset=utf-8,`
is required; without it the page is decoded as windows-1252. This looks exactly like a font
problem but is not one.

---

## 7. Offline / air-gapped notes

This project is designed to work without network access after setup:

- All runtime dependencies are vendored in `node_modules/` at exact pinned versions
- The browser runner uses the Chromium build already in `~/.cache/ms-playwright/`
- The demo target (M1) is a local `node:http` server with zero external dependencies
- The test planner defaults to scripted mode (D-004), so no LLM API key is needed to
  exercise the full run lifecycle

The only network-dependent steps are `npm ci`, `npm run setup:browser-libs`, and
`npx playwright install`.