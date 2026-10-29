# The setup transcript — a clean checkout, start to finish

**M6-T2** — *"Clean-checkout setup test (`git clone` to a temp dir → running app). Documented
transcript of the exact commands."*

This is a **transcript**, not a description. Every block below is the **real output** of the
command above it, copied out of the terminal, on **2026-10-29**. Nothing here is paraphrased,
and nothing was skipped without saying so.

**What was proved:** a person who has the repository and nothing else can install it, start it,
and **run a mission against the demo store and read the report** — on a machine with no root, a
missing system font, and a Chromium that has to be made to launch by hand.

**The machine this ran on** is the lab's shared box: Ubuntu 24.04, Node **v22.23.3**, **5.0 GB**
free before the test and **4.05 GB** after it (the clean checkout itself takes ≈1 GB).

---

## 0 · The starting point

The repository was cloned from the working copy. `git clone` of a **local path** hardlinks the
object store, so the clone costs almost nothing:

```console
$ git clone "/home/dsi67040/dsi122lab/BOT BOSS ARENA" /tmp/m6-clean-ND1VWR
Cloning into '/tmp/m6-clean-ND1VWR'...
done.

$ du -sh /tmp/m6-clean-ND1VWR
20M	/tmp/m6-clean-ND1VWR
```

**20 MB** — the source, the lockfile and the docs. The 779 MB of `node_modules` and the 84 MB of
`.next` are **not** in the clone; they are what the next two commands produce, from scratch.

> **The clone is of the committed tree** (`HEAD` = `bc7de5d`), not of the working directory. That is
> the point of the test: this is what a person who clones the repository actually gets.

---

## 1 · Install the exact pinned dependencies

```console
$ cd /tmp/m6-clean-ND1VWR && npm ci
npm warn deprecated eslint@9.39.5: This version is no longer supported. Please see https://eslint.org/version-support for other options.

added 412 packages, and audited 413 packages in 8s

159 packages are looking for funding
  run `npm fund` for details

found 0 vulnerabilities

real	0m8.237s
```

**Exit 0.** The lockfile is committed and the versions are pinned exactly, so `npm ci` installs the
same tree every time — **0 vulnerabilities**.

**No browser was downloaded.** The `playwright` package's install step looked in
`~/.cache/ms-playwright`, found `chromium-1248` — the exact revision Playwright **1.64.1** asks
for — and did nothing. The cache was measured before and after and is unchanged:

```console
$ du -sh ~/.cache/ms-playwright/*
403M	/home/dsi67040/.cache/ms-playwright/chromium-1248
273M	/home/dsi67040/.cache/ms-playwright/chromium_headless_shell-1248
5.1M	/home/dsi67040/.cache/ms-playwright/ffmpeg-1013
```

> **The step that was NOT run.** `docs/DEVELOPMENT.md` §2 lists `npx playwright install chromium`
> as the third step. **It was skipped on purpose**: the browser is already in the shared cache at
> the right revision, and running it would have been a no-op that risked a re-download on a
> volume with 4 GB free. **Its requirement is proved by the next step instead** — `npm run doctor`
> launches Chromium and checks it, and it reports the revision it found.

---

## 2 · Make Chromium launchable — with no root

This machine has **no `sudo`** and **no usable system font**. The step below downloads 43 Ubuntu
`.deb` packages, unpacks them into `~/.tooling/syslibs` and writes a fontconfig file — **nothing
is installed system-wide**, and deleting one directory reverts it (D-014).

```console
$ npm run setup:browser-libs

==> Downloading 43 packages into /home/dsi67040/.tooling/debs
Get:1 http://archive.ubuntu.com/ubuntu noble/main amd64 libfribidi0 amd64 1.0.13-3build1 [26.1 kB]
Fetched 26.1 kB in 2s (14.3 kB/s)
==> Extracting into /home/dsi67040/.tooling/syslibs (nothing is installed system-wide)
==> Verifying Chromium can resolve its libraries
    All libraries resolved.
==> Writing /home/dsi67040/.tooling/fonts.conf
==> Done. Run: npm run doctor
```

**Exit 0.** The step is **idempotent** — 42 of the 43 packages were already in `~/.tooling/debs`
from a previous run, so only the one that was missing was fetched (26.1 kB). "All libraries
resolved" is the check that matters: it is the difference between a browser that starts and one
that does not.

---

## 3 · Prove the machine is ready

```console
$ npm run doctor

✓ PASS  Node.js version        v22.23.3
✓ PASS  Free disk space        4.05 GB free
✓ PASS  Chromium libraries     /home/dsi67040/.tooling/syslibs/usr/lib/x86_64-linux-gnu
✓ PASS  Playwright browsers    chromium-1248
✓ PASS  Browser launch         Chromium launched
✓ PASS  Font configuration     /home/dsi67040/.tooling/fonts.conf
✓ PASS  Dependencies           node_modules present

✓ Environment ready
```

**Exit 0 — 7 of 7 PASS.**

Two of these are the ones that are easy to get wrong on a machine like this:

- **`Browser launch — Chromium launched`** is the step that replaced the skipped
  `playwright install`: it launches the browser, so it covers the same requirement and proves more.
- **`Font configuration`** — without this, Chromium lays every glyph out at **zero height**. The
  DOM is right, the text is in the markup, and the screenshot comes back **blank**. That failure
  looks exactly like a product bug, so `tools/browser-check.mjs` asserts the rendered text has a
  height of at least 8 px.

---

## 4 · Build

```console
$ npm run build

▲ Next.js 16.4.2 (Turbopack)
✓ Running next.config.ts took 20ms

⚠ The "middleware" file convention is deprecated. Please use "proxy" instead.

  Creating an optimized production build ...
✓ Compiled successfully in 3.5s
  Running TypeScript ...
  Finished TypeScript in 4.7s ...
  Collecting page data using 15 workers ...
  Generating static pages using 15 workers (5/5) in 424ms
  Finalizing page optimization ...

Route (app)
┌ ○ /
├ ○ /_not-found
├ ƒ /api/campaigns
├ ƒ /api/demo/reset
├ ƒ /api/evidence/screenshot
├ ƒ /api/runs
├ ƒ /api/runs/progress
├ ƒ /arena/[missionId]
├ ƒ /campaign
├ ƒ /campaigns/[campaignId]
├ ƒ /missions
├ ƒ /runs/[runId]
└ ○ /target

ƒ Proxy (Middleware)

○  (Static)   prerendered as static content
ƒ  (Dynamic)  server-rendered on demand
```

**Exit 0.** All thirteen routes are there.

> **The one warning.** `⚠ The "middleware" file convention is deprecated. Please use "proxy"
> instead.` — Next.js 16 wants `proxy.ts` where this project has `middleware.ts`. **It is a
> warning, not a failure**, and the middleware still runs (the build prints `ƒ Proxy
> (Middleware)` in the route table). Changing it would touch the request guard — **D-051's
> same-origin check** — for a message from a framework, and that is not a trade this milestone
> makes. It is recorded as a limitation in [`docs/LIMITATIONS.md`](LIMITATIONS.md).

---

## 5 · Start the arena and the store

```console
$ BOT_BOSS_PORT=3066 npm run start

[run] binding the arena to 127.0.0.1:3066
▲ Next.js 16.4.2
- Local:         http://127.0.0.1:3066
- Network:       http://127.0.0.1:3066
✓ Ready in 128ms
```

```console
$ npm run demo

Demo store (sandbox, no real payments) → http://127.0.0.1:3101
```

Two servers, **both on loopback**. The arena is **not** reachable from another machine (D-025),
and the store was never reachable from anywhere but here (D-017).

---

## 6 · Every page answers

```console
$ curl -s -o /dev/null -w "GET / -> %{http_code}\n" http://127.0.0.1:3066/
GET / -> 200
$ curl -s -o /dev/null -w "GET /missions -> %{http_code}\n" http://127.0.0.1:3066/missions
GET /missions -> 200
$ curl -s -o /dev/null -w "GET /campaign -> %{http_code}\n" http://127.0.0.1:3066/campaign
GET /campaign -> 200
$ curl -s -o /dev/null -w "GET /arena/m1-price-check -> %{http_code}\n" http://127.0.0.1:3066/arena/m1-price-check
GET /arena/m1-price-check -> 200
$ curl -s -o /dev/null -w "GET /target -> %{http_code}\n" http://127.0.0.1:3066/target
GET /target -> 200
$ curl -s -o /dev/null -w "GET :3101/ -> %{http_code}\n" http://127.0.0.1:3101/
GET :3101/ -> 200
```

**A 200 is not a page.** The content was checked too — the missions page lists **all five** of the
catalogue, and the blocked target page says the honest thing:

```console
$ curl -s http://127.0.0.1:3066/missions | grep -o 'm1-[a-z-]*' | sort -u
m1-double-charge
m1-guard-the-gate
m1-indistinguishable-buttons
m1-invisible-inventory
m1-price-check
```

```console
$ curl -s http://127.0.0.1:3066/target | sed -e 's/<[^>]*>/ /g' | tr -s ' \n' ' \n' | grep -v '^\s*$' | head -6
 BOT BOSS ARENA Step 1 of 3 Test My Website Not yet available. Browsing arbitrary URLs is the
last feature we build, and it stays disabled until the target allowlist and SSRF protections are
in place. Target testing is disabled Targets must be explicitly authorized and added to an
allowlist. Navigation is blocked to private, loopback and cloud-metadata addresses. The target
must permit automated access to its own testing.
```

---

## 7 · And the real thing: run a mission and read the report

A setup test that stops at "the pages load" would not prove the product works. This one runs the
**whole loop** against the **demo store**, on the freshly cloned tree.

**7a — prepare.** The plan is asked for and shown; **nothing runs yet** (D-035).

```console
$ curl -s -X POST http://127.0.0.1:3066/api/runs \
    -H 'Content-Type: application/json' -H 'Origin: http://127.0.0.1:3066' \
    -d '{"action":"prepare","missionId":"m1-price-check"}'
{"ok":true,"prepared":{"id":"plan-mvtayhlh-45246f","missionId":"m1-price-check","plannerMode":"scripted",
"preparedAt":1793263786901,"digest":"c3a64b36b08a6839","origin":"http://127.0.0.1:3101","readOnly":false,
"risk":{"read":9,"write":2,"destructive":0},"steps":[ … ]}}
```

**11 steps — 9 read, 2 write, 0 destructive.** The `write` steps are the two "add to basket"
clicks, and each carries its own reason. `plannerMode` is **`scripted`**, because no model
provider is configured on this machine — **rule 8**: the label is the truth, and there is no
fallback that would quietly produce a scripted plan and call itself `llm`.

**7b — confirm.** The browser names the plan it approves; the server runs **its own copy** of it
(D-044).

```console
$ curl -s -X POST http://127.0.0.1:3066/api/runs \
    -H 'Content-Type: application/json' -H 'Origin: http://127.0.0.1:3066' \
    -d '{"action":"confirm","planId":"plan-mvtayhlh-45246f","by":"m6-clean-checkout"}'
{"ok":true,"run":{"runId":"run-mvtayzcl-d7f24f","missionId":"m1-price-check","plannerMode":"scripted",
"status":"verifying","stopReason":"plan_complete","stopDetail":"the plan ran out of actions after 11",
"actionsUsed":11,"maxActions":30,"elapsedMs":348,"outcome":"finding","classification":"confirmed_failure",
"summary":"1 of 1 checks failed: the total equals the sum of the lines above it",
"checks":[{"index":0,"kind":"amounts_match","strength":"rule",
"says":"the total equals the sum of the lines above it","verdict":"fail",
"reason":"the page's total was ฿823.90 but the lines above it add up to ฿873.90
(฿770.00 − ฿0.00 + ฿50.00 + ฿53.90) — ฿50.00 apart, and the difference is the amount of the
line the plan reads at index 7 (`tr:has-text(\"Shipping\") td.num`)","evidenceCount":5}],
"steps":[ … ]}}
```

**The seeded defect was found, from a fresh clone, with no key and no browser installed by the
test:** the shop printed **฿823.90** where its own lines add up to **฿873.90** — exactly the
฿50 shipping it omitted. The check is a **rule** (`amounts_match` — a relation between the
target's *own* numbers), so a failure is a **`confirmed_failure`**: the target contradicts
itself. That is the difference D-041 turns on, and it is not a label the plan chose — the
strength is a property of the check's **kind**, looked up in code.

**7c — the report.** Read back from the database, at a page:

```console
$ curl -s -o /dev/null -w "GET /runs/run-mvtayzcl-d7f24f -> %{http_code}\n" \
    http://127.0.0.1:3066/runs/run-mvtayzcl-d7f24f
GET /runs/run-mvtayzcl-d7f24f -> 200
```

The page carries the real numbers and the honest wording:

```console
$ curl -s http://127.0.0.1:3066/runs/run-mvtayzcl-d7f24f | sed -e 's/<[^>]*>/ /g' | tr -s ' \n' ' \n' | grep -o -i 'confirmed_failure[^|]\{0,60\}\|823\.90\|873\.90\|Severity[^|]\{0,40\}'
confirmed_failure the run found a confirmed failure: the target contradicts i
823.90
873.90
Severity high Confidence 1 Verification status v
confirmed_failure The confidence is complete: the evidence is the target’s ow
Severity is an estimate of the finding’s standin
823.90
873.90
```

**7d — and the machine kept the evidence.** The database and the evidence store were created
**from nothing** by the fresh tree — the migrations ran on their own:

```console
$ ls -la /tmp/m6-clean-ND1VWR/storage
-rw-r--r-- 1 dsi67040 dsi67040   4096 arena.db
-rw-r--r-- 1 dsi67040 dsi67040  32768 arena.db-shm
-rw-r--r-- 1 dsi67040 dsi67040 148352 arena.db-wal
drwxr-xr-x 3 dsi67040 dsi67040   4096 runs

$ find /tmp/m6-clean-ND1VWR/storage -name 'plan.json' -o -name 'actions.jsonl' -o -name 'verification.json'
/tmp/m6-clean-ND1VWR/storage/runs/run-mvtayzcl-d7f24f/plan.json
/tmp/m6-clean-ND1VWR/storage/runs/run-mvtayzcl-d7f24f/actions.jsonl
/tmp/m6-clean-ND1VWR/storage/runs/run-mvtayzcl-d7f24f/verification.json
```

---

## 8 · And the gate still passes in the clone — after two findings

**This is the part of the transcript that earned its keep.** The clone was **red** — twice — and
both failures were real defects that the working tree **could not have found**, because the
working tree has a file the clone does not have.

### 8.1 · First finding: `HEAD` does not typecheck

```console
$ npm run check

> bot-boss-arena@0.1.0 check
> npm run lint && npm run typecheck && npm run test:unit

> bot-boss-arena@0.1.0 lint
> eslint .

> bot-boss-arena@0.1.0 typecheck
> tsc --noEmit && tsc -p tsconfig.check.json --noEmit

tools/shots.mjs(19,41): error TS2322: Type '{ LD_LIBRARY_PATH: string; FONTCONFIG_FILE: string; }' is not assignable to type '{ [key: string]: string | undefined; }'.
  Index signature for type 'string' is missing in type '{ LD_LIBRARY_PATH: string; FONTCONFIG_FILE: string; }'.
```

**Exit 2.** The clone is of `HEAD` = `bc7de5d`, and `tools/shots.mjs` there hands Playwright an
environment object with no index signature:

```js
const browser = await chromium.launch({ env: browserEnv() })
```

**The fix was already in the working tree, one line, and it had not been committed** — so
`HEAD` — which is what a person who clones the repository gets — **is red**. The fix:

```js
const browser = await chromium.launch({ env: { ...process.env, ...browserEnv() } })
```

The same shape `tools/doctor.mjs` launches with, which also gives the browser the rest of this
machine's environment instead of only the two overrides.

### 8.2 · Second finding: a fresh clone could not run the unit suite at all

With that one line applied, the typecheck passed and the unit suite ran — and **one test file
died before a single test had run**:

```console
$ npm run test:unit -- tests/unit/check-settings.test.ts

stdout | tests/unit/check-settings.test.ts
✗ .claude/settings.json could not be read: ENOENT: no such file or directory, open '.claude/settings.json'

 ❯ tests/unit/check-settings.test.ts (0 test)

⎯⎯⎯⎯⎯⎯ Failed Suites 1 ⎯⎯⎯⎯⎯⎯⎯

 FAIL  tests/unit/check-settings.test.ts [ tests/unit/check-settings.test.ts ]
Error: process.exit unexpectedly called with "1" (test file: /tmp/m6-clean-ND1VWR/tests/unit/check-settings.test.ts)
 ❯ tools/check-settings.mjs:120:11
```

**The cause.** `tools/check-settings.mjs` had its **command line at the module's top level**, so
**importing** the module ran the command line with it. The command reads
`.claude/settings.json` — the file that holds **the lab's credential** (D-006/B3) and is
therefore **deliberately not in the repository**:

```console
$ grep -n "claude\|settings" .gitignore
26:.claude/settings.json
27:.claude/settings.local.json

$ git ls-files .claude/
(no output — not tracked)
```

So on a fresh clone the file is **missing**, the command prints a failure and calls
`process.exit(1)`, and the whole test file ends with it.

**The working tree could never have found this**, because there the settings file happens to be
present and the mistake stays quiet. **That is what a clone-to-nothing test is for.**

**The fix.** The command line now runs **only when the file is the entry point**:

```js
function isEntryPoint() {
  const entry = process.argv[1]
  if (entry === undefined) return false
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url))
  } catch {
    return false
  }
}

if (isEntryPoint()) {
  runCli()
}
```

### 8.3 · And the guard was shown to fail (rule 9)

A fix that is not proved to fail is decoration, so the guard got **three mutations and three red**
— run in a throwaway git worktree, by
[`tools/proofs/m6-mutation-proof.py`](proofs/m6-mutation-proof.py):

```console
$ python3 tools/proofs/m6-mutation-proof.py tools/check-settings.mjs tests/unit/check-settings.test.ts
the worktree is HEAD plus the main checkout's uncommitted diff
M601 RED importing the checker runs its command line, and a clone with no settings file dies
      - tests/unit/check-settings.test.ts [ tests/unit/check-settings.test.ts ]
M602 RED a settings file that is not there is not a failure
      - says a file that is not there, and fails 38ms
      - tests/unit/check-settings.test.ts > the checker as a command > says a file that is not there, and fails
M603 RED the command prints the token's value
      - still checks a file when it is run as a command 56ms
      - tests/unit/check-settings.test.ts > the checker as a command > still checks a file when it is run as a command

=== SUMMARY ===
mutations run:   3
proved (red):    3
NOT proved:      0
broken anchors:  0
```

**Three mutations, three red, no broken anchors.** M603 is the one worth naming: it breaks the
tool's own promise — *shapes, never values* — and the test catches it.

### 8.4 · The result: the clone is green

```console
$ npm run check

> bot-boss-arena@0.1.0 lint
> eslint .

> bot-boss-arena@0.1.0 typecheck
> tsc --noEmit && tsc -p tsconfig.check.json --noEmit

> bot-boss-arena@0.1.0 test:unit
> vitest run

 Test Files  76 passed (76)
      Tests  1166 passed (1166)
   Duration  21.09s (tests 82%, import 14%, transform 3%)

CHECK_EXIT=0
```

And the **whole gate**, e2e included, in the clone:

```console
$ npm run verify
…
  60 passed (49.6s)
VERIFY_EXIT=0
```

**1166 unit + 60 e2e, from a clone, with the two fixes carried over.**

> **The fix that is still missing — closed on 2026-10-29.** When this was written, the two fixes
> above lived in the **working tree** and were **not committed**: a person who cloned the
> repository got `HEAD` = `bc7de5d`, and `HEAD` was **red** — §8.1 above is exactly what they
> would have seen. **The PM approved the commit and it is made** (`aabc296`), and the working tree
> and `HEAD` are now the same tree (`git status --porcelain` is empty). **A person who clones the
> repository today gets the green tree.**

> **And the clone itself is gone.** `/tmp/m6-clean-ND1VWR` took **838 MB** of a volume that was
> 99 % full and shared with 117 other accounts. It was **deleted on 2026-10-29 with the PM's
> approval** (D-013: the path was named, measured and approved item by item), and **838 MB came
> back** — free space 4.0 GB → 4.8 GB. **The evidence is this transcript, not the directory**; a
> reader who wants to repeat it clones again and runs `npm ci` (8.2 s).


---

## What this transcript does **not** claim

- **It is not a CI run.** The suite was run by hand, on one machine, with one Node version.
- **It did not prove the `middleware` deprecation away.** The warning is real and is in
  [`docs/LIMITATIONS.md`](LIMITATIONS.md).
- **It did not install the browser.** The browser was already in the shared cache; a machine that
  has *no* Chromium cache needs the `playwright install` step, and that step was **skipped here**
  — see §1.
- **It did not test the model path.** There is no API key on this machine, so the run was
  `scripted`. The model path is proved **over a real socket against a fake endpoint** in the unit
  suite; **the live API call is not proved** — that has been true since M3-T1 and has not changed.
- **It did not prove the extension's setup.** The VS Code extension is a **separate product**
  (D-055) and is **not built** — see [`docs/EXTENSION_PLAN.md`](EXTENSION_PLAN.md).
