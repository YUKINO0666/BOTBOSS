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
| `npm run dev` | Next.js dev server on port 3000 |
| `npm run build` | Production build |
| `npm run start` | Serve the production build on port 3000 |
| `npm run lint` | ESLint (flat config, `eslint-config-next`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test:unit` | Vitest — 93 tests over the domain layer, the demo store and the mission catalogue |
| `npm run test:e2e` | Builds, then runs Playwright Test — 28 tests |
| `npm run check` | lint + typecheck + unit (fast loop, ~5 s) |
| `npm run verify` | `check` + e2e (the full gate) |
| `npm run setup:browser-libs` | Regenerate the rootless browser libraries |

`npm run test:e2e` deliberately runs `npm run build` first: tests run against the production
server, not `next dev`. The dev server opens an HMR WebSocket that logs a console error on
every page load, and dev-mode rendering is not what users will actually run.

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