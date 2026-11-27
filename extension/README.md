# BOT BOSS ARENA — VS Code extension

> **Evidence over confidence.** The extension's value is that its claims are checkable — that a
> developer can look at the evidence, see that the check really ran, and disagree with the verdict
> if they like.

This is a **second product** that lives beside the arena. The arena (`src/`) is a game-driven AI
testing arena; this extension is a **change-aware testing assistant for the project you are
working in**. It does not change the arena's behaviour, data or milestones.

**What it does:** it reads *your* project and *your* change, works out **what might break**, and
proposes **the test command your project itself declared**. It runs that command **only after you
approve it by name**, gathers the evidence, judges every step, and hands you a report that says
plainly what was checked — and what was not.

**What it does not do:** it never edits your code. It hands you a **fix prompt** instead.

---

## 1. Requirements

| | |
| --- | --- |
| VS Code | `^1.102.0` (the measured host floor) |
| A project | the extension needs a **folder open** — there is nothing to analyse without one |
| The project must **declare** its own commands | a command the project did not declare is never offered |

A project declares its commands in the files it already has: `package.json` scripts, `pytest.ini`,
`Makefile`, `Cargo.toml`, `go.mod`. The extension reads them; it does not guess.

---

## 2. Install

**From the marketplace** — it is published, so on another machine it is **found
by its id**:

```bash
code --install-extension atithepchar.bot-boss-arena-extension
```

**From a package** — the same extension as a file, for a machine that cannot
reach the marketplace. Copy the file over, then install it:

```bash
code --install-extension /path/to/bot-boss-arena-extension-0.0.2.vsix
```

On a machine that reaches the editor **over SSH**, the `code` on the PATH is the
client's; the server has its own, and that is the one that installs into the
server's extension directory:

```bash
~/.vscode-server/cli/servers/*/server/bin/remote-cli/code \
  --install-extension /path/to/bot-boss-arena-extension-0.0.2.vsix
```

**The model key must be set up on that machine too** — the extension reads it
where it runs, and a key on one machine is a key on one machine. §7 says how
(the environment, or **a key file** — which is the way that reaches a machine
whose editor server is started over SSH).

**From this repository:**

```bash
npm --prefix extension install
npm --prefix extension run build          # bundles into extension/dist/
npm --prefix extension run package        # produces the .vsix
node tools/package-extension.mjs          # reads the archive back and judges it (22 checks)
```

**Publishing it to the marketplace** — the publisher is the Azure DevOps
organisation **`atithepchar`**, and the person doing it mints a **Personal Access
Token** and hands it over in the environment — **never** in a file, **never** in
this repository:

```bash
export VSCE_PAT=...                      # the marketplace token
npm --prefix extension run publish        # publishes a full release — findable by its id
npm --prefix extension run publish:pre-release   # publishes it marked as unfinished
node tools/package-extension.mjs          # reads the archive back and judges it (22 checks)
```

**A published version number is spent**: the next release is a new number. A
**pre-release** is **not** found by the marketplace's own search — the listing
says *"unpublished"* for everybody else — so it is the wrong thing to publish when
the point is to be found.

The extension has **its own** `package.json`, its own `node_modules` and its own migrations. It
does not share anything with the arena's.

### After every source change

The editor loads the **bundle**, not the sources. So after editing anything under `extension/src/`:

```bash
npm --prefix extension run build
```

then reload the window (`Ctrl+Shift+P` → **Developer: Reload Window**). Without the rebuild you are
running the previous build, and the panel will look like it ignored your change.

---

## 3. The three commands

Open the command palette (`Ctrl+Shift+P`) and type `BOT BOSS ARENA`.

### 3.1 **BOT BOSS ARENA: Open the Arena Panel** — the main journey

This is the full journey, and it is the one to start with.

1. **The plan** — the project, who made the plan (`scripted` or `llm`), how many steps, and the
   reason the planner gave.
2. **What will run** — every step, its **risk class**, its **reason**, and whether it is bound by
   the project's own **argv** or by its **script**.
3. **What was refused** — commands that were considered and declined, each with the reason.
4. **The risk hypotheses** — what might break, and what the model does not know. *These are
   guesses, not findings.*
5. **The approval** — a **Risk ceiling** dropdown, an **Approve as** field, and the
   **Approve and run** button.
6. **The result** — the **headline** (one line, before anything else), then **What went
   wrong** — one card per step that did not pass, carrying **the command's own words** about
   what happened and **what to do about it** — then the counts, the steps, **What was not
   checked**, the evidence, **What was found**, and **The fix prompts**.

**Nothing runs until you type your name.** Pressing the button with an empty name does nothing and
marks the field. Running the command again **reuses** the same tab — a second copy of the panel
would be a second place a plan could be approved.

#### What the panel does while a run is in flight

**It keeps showing the plan.** The panel posts the plan, waits for your approval, and posts the
result **when the run is over** — there is no progress bar and no "running" line. A run that looks
frozen is usually just a run that is still going.

**A single command may take ten minutes.** The executor kills a command that has not finished after
ten minutes (`DEFAULT_TIMEOUT_MS`), and a killed command is reported as an **Infrastructure
Failure** — the machine stopped it, so nothing was established about your project.

**The evidence appears as each step finishes**, under the extension's own evidence directory. A
run whose last step is still running has no record yet — the record is written when the whole run
is over.

So, on a project whose test suite takes minutes, the honest expectation is: *press the button, wait,
and watch the evidence directory rather than the panel.*

### 3.2 **BOT BOSS ARENA: Analyze Change** — the quick one

This one reads the **git diff** (the working tree by default) and proposes the commands your
project declared. It is the short path while you are editing.

1. It reads the change and says how many files changed (`+X −Y`).
2. If your project declared nothing the extension understands, it **stops** and says why
   (`nothing here may be run`).
3. A **quick pick** lists the proposals — the command, its risk, its reason. `Esc` = nothing runs.
4. It shows the command that will run and **asks for your name**.
5. It runs and prints the output to the **`BOT BOSS ARENA` output channel**
   (`Ctrl+Shift+U`, or *View → Output* → pick the channel).

### 3.3 **BOT BOSS ARENA: Compare Runs** — two runs side by side

1. Pick **two** runs from this project's history (multi-select).
2. The comparison puts them in order by time — the **earlier run is the "before" column**, always.
3. It shows **what changed in the statuses**, not merely the output.

It refuses, with a reason: fewer than two runs, anything but two runs, a run that is not in this
project's history, and two different projects.

---

## 4. The risk ceiling — the one thing you choose

| Ceiling | What it means | Examples |
| --- | --- | --- |
| `read` | looks and nothing else | `tsc --noEmit`, `eslint` |
| `write` | may write files inside the project | `npm test`, `npm run check` |
| `destructive` | may remove what is there, or send something away | deploy, publish |

The dropdown opens on **the plan's own strongest risk** — the safe reading, not the convenient one.
Lower it if you want, but know what a lower ceiling does:

> A step whose risk is **above** the ceiling you stated is **refused**, not run.
> *"the approval covers "read", and this command may "write""*

---

## 5. The six statuses

| Status | What it means |
| --- | --- |
| **Passed** | the check ran and the result was what the expected outcome says it should be |
| **Failed** | the check ran and the result was not what the expected outcome says it should be |
| **Inconclusive** | the check ran and the result could not be judged |
| **Skipped** | the check was deliberately not run |
| **Infrastructure Failure** | the check could not run because the machine failed, not because the project is wrong |
| **Not Verified** | the check was never run, and nothing was established about the project |

**A check that never ran is never "Passed".** There is no "everything is safe" line in this
product.

### How to read the result

The panel puts **what went wrong first**, because a reader who has to hunt for it is a reader
who does not read it.

- **The headline** — one line: *"3 of 6 steps did not pass — what went wrong is below"*.
- **What went wrong** — one card per step that did not pass. Each card carries **the command's
  own output** (its first and last lines, with the escape codes removed and the cut announced),
  **what happened** in one sentence, and **what to do about it** in one sentence.
- A step that was **deliberately skipped**, or that **never ran** because the plan stopped, is
  **not** in that list — it is in **What was not checked**, with the reason.

The same words are in the export, so the file and the screen cannot disagree.

### What was not checked

The **What was not checked** section is **always there** — an empty list is a fact, and a missing
section is not. It has six kinds, and every kind is counted so that a zero is visible:

| Kind | Label |
| --- | --- |
| `not_approved` | Not approved |
| `skipped` | Skipped |
| `not_verified` | Not verified |
| `unjudged` | Could not be judged |
| `not_read` | Not read |
| `untested` | Not tested |

---

## 6. The CLI — the same core, with no editor

The headless entry runs the **same** core the panel runs: the same journey, the same gate, the
same rows.

```bash
node extension/dist/headless.js <mode> --cwd <dir> [options]
```

| Mode | What it does |
| --- | --- |
| `analyze` | read the change and propose what may run — **nothing runs** |
| `run` | the same, and then run the approved command — **without `--approve` nothing runs** |
| `verify` | the whole journey: the plan, the run, the evidence and the report |
| `hook` | the same journey, spoken as JSON — the request on stdin, the answer on stdout |

**Options**

```
--scope working-tree|staged|range   what "the change" means
--from <a> --to <b>                a commit range (with --scope range)
--approve <name>                   the person's name — without it, nothing runs
--covers read|write|destructive     the risk ceiling the approval covers
--proposal <id>                    which proposal to run (the first one by default)
--format markdown|json             the report's format (verify mode)
--log <file>                       where the decisions are recorded
```

**Exit codes** — so a script can tell them apart:

| Code | Meaning |
| --- | --- |
| `0` | every step passed |
| `1` | the analysis failed, or a step did not pass |
| `2` | the arguments were wrong |
| `3` | **refused** — nothing ran at all |

```bash
# Look without running anything.
node extension/dist/headless.js analyze --cwd "$PWD" --scope working-tree

# The whole journey, with the report on stdout.
node extension/dist/headless.js verify --cwd "$PWD" --approve "your name" --format markdown
```

### The hook's door

JSON in, JSON out, and **nothing else is printed** — a hook that reads its answer with one `read`
must not find a paragraph in front of it.

```bash
echo '{"cwd":"/path/to/project","name":"someone","covers":"read"}' \
  | node extension/dist/headless.js hook --cwd "$PWD"
```

The request is **strict**: a field it does not know is refused. **Without a name, nothing runs.**

---

## 7. The model path (optional)

The extension reads the model from the environment, with the **same** names the arena uses — one
reader, no second list:

```bash
export BOT_BOSS_LLM_PROVIDER=anthropic
export ANTHROPIC_API_KEY=...
export BOT_BOSS_LLM_MODEL=...       # optional
export ANTHROPIC_BASE_URL=...       # optional, for a gateway
```

| Environment | What happens |
| --- | --- |
| no provider, no key | the **scripted** planner |
| a provider **and** a key | the **model** planner |
| `BOT_BOSS_LLM_PROVIDER=none` | the model path is switched off, whatever else is set |

**The key may live in a file** (D-192) — and on a machine where the editor's server is
launched over SSH, **that is the only way it reaches the extension**: an SSH command
reads no dotfile, so the server the VS Code client starts has no `ANTHROPIC_*` of its
own.

```bash
export BOT_BOSS_LLM_KEY_FILE=~/.config/bot-boss-arena/llm.env
```

The file holds **the same names the environment uses** — one line each:

```bash
ANTHROPIC_BASE_URL=https://example.test/api
ANTHROPIC_AUTH_TOKEN=...
ANTHROPIC_MODEL=...
```

**The environment wins** over the file. Two paths are **refused**: the lab's own
`~/.claude/settings.json`, and any file **inside the project** — a credential in a
project would be committed. Give the file `chmod 600`.


**There is no fallback between the two.** If the model path cannot produce a plan it **refuses**,
with a reason — it never quietly hands you the scripted plan wearing a label that says `llm`.

The model **chooses and explains**; it never authors. It cannot invent a command, and it cannot
weaken one: the risk class, the binding and the expectation all come from your project's own
declarations.

**No source code leaves the machine on the model path.** The model is shown the change's *shape*,
not its text, and the prompt is checked against your project's own secret files before it is sent
— if the extension cannot read them, the model path refuses (`PROMPT_UNCHECKED`).

---

## 8. Where your data lives

| What | Where |
| --- | --- |
| The extension's records | `storage/extension.db` — **its own** database, separate from the arena's `storage/arena.db`, with its own migrations |
| The evidence (a command's output) | `storage/extension/<runId>/<name>` — **never** inside your repository. The row holds a path, a size and a digest; the bytes live in the file |
| The decisions (approvals and refusals) | the `runs/` log — a refusal is recorded **with its reason** |

---

## 9. What it refuses, and why

Each of these is a refusal with a reason, never a silent nothing:

- **No name** — *"an approval with nobody on it is not one."*
- **A ceiling below the command's risk** — *"the approval covers "read", and this command may "write"."*
- **An approval for a different command** — an approval covers exactly the command it was given for.
- **The project's script changed after you approved it** — *"the project's script ... changed after
  it was approved, so the approval no longer covers it."*
- **A command your project did not declare** — it is never offered in the first place.
- **A change too large to read** — *"git printed more than the reader allows (32,000,000 bytes),
  so its answer is not one — the change is too large to read."* The bound is the reader's own, and
  the reason says so — it never says git died.
- **A request carrying a field it does not know** (hook mode) — a door that runs what it is handed
  is not a door.

---

## 10. Proving it works on your machine

```bash
node tools/extension-rehearsal.mjs
```

This starts a **VS Code Server** on loopback, opens the workbench in a real browser, walks all
three commands and photographs every step into `screenshots/extension-rehearsal/`.

It is a **probe, not a test**: it reports what happened and it fails when the journey cannot be
walked.

---

## 11. What it does not do

- It does not edit your code. It hands you a **fix prompt** (in the panel and in the export).
- It does not know every test runner. It reads the shapes it can read — `npm test`, `npm run <script>`,
  `pnpm`/`yarn` equivalents, `vitest run`, `jest`, `playwright test`, `pytest`, `cargo test`,
  `go test`, `make`, `tsc --noEmit`, `eslint`. Anything else is **refused with a reason**.
- It does not compare two different projects.
- It does not read a change bigger than **32 MB** — the diff is the reader's own bound, and the
  refusal names it.
- It does not choose the scope from the panel: the panel reads the **working tree**, while the CLI
  takes `--scope staged` and `--scope range`.
- It does not claim anything about a check that did not run.

---

## 12. Where the design lives

**These live in the repository, not in the installed package** — so they are **named**, not
linked: a link the packager cannot resolve is a link that would be broken for everyone who
installs it.

| Document | What it holds |
| --- | --- |
| `docs/EXTENSION_SPEC.md` | the specification: the objective, the ranked goals, the functional requirements |
| `docs/EXTENSION_PLAN.md` | the build order and each task's exit criterion |
| `docs/DECISIONS.md` | the decisions (D-055 … D-127) |
| `src/` | the arena — **a different product**, which this extension does not change |

**Boundaries the toolchain enforces** (not convention): `src/core/**` may not import the editor's
API, `src/ui/**` may not import the core, and nothing may read the lab's tooling credential.
