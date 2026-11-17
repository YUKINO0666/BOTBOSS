import next from 'eslint-config-next'
import nextTypescript from 'eslint-config-next/typescript'

/**
 * Architectural boundaries from the spec (§8) enforced as lint errors rather
 * than as a convention we hope people follow. See CLAUDE.md.
 */

const RUNNER_ONLY = {
  group: ['playwright', 'playwright-core', '@playwright/test'],
  message:
    'Only src/runner/** and tools/** may import Playwright. See CLAUDE.md "Architecture boundaries".',
}

const NO_TOOLING_SECRETS = {
  group: ['**/.claude/settings.json'],
  message:
    'Never read tooling configuration. The application must never read .claude/settings.json.',
}

const NO_FRAMEWORK = {
  group: ['next', 'next/*'],
  message: 'src/domain/** must stay framework-free so it can be unit-tested without a runtime.',
}

/**
 * The LLM adapter is server-only.
 *
 * It holds a credential and talks to the network, so nothing that can reach
 * a browser may import it — the UI must not, and the domain must not either
 * (the domain is pure, and a domain that imported the adapter could no
 * longer be unit-tested without a network). `src/runner/**` may import it:
 * that is where the wiring lives.
 */
const NO_LLM = {
  group: ['@/llm', '@/llm/*'],
  message:
    'src/llm/** is server-only: it holds a credential and talks to the network. Only src/runner/** may import it.',
}

/**
 * The extension's own boundaries (EXTENSION_SPEC §5.5).
 *
 * Five rules, and **every one of them protects something**:
 *
 * - `NO_VSCODE_IN_CORE` — the core must be callable from a hook, so it may
 *   not import the editor's API (G6).
 * - `NO_PLAYWRIGHT_IN_EXTENSION` — the extension runs the *project's* commands;
 *   it does not drive a browser. Artifacts are what the project produced.
 * - `NO_NEXT_IN_EXTENSION` — the extension is not part of the Next app.
 * - `NO_TOOLING_SECRETS` — the arena's own rule (D-006/D-031) applies here too.
 * - `NO_LLM_IN_UI` — the webview is untrusted surface; the key stays in the
 *   extension host.
 */
const EXTENSION_NO_VSCODE_IN_CORE = {
  group: ['vscode'],
  message:
    'The extension core must be callable from a hook: no module under extension/src/core/** may import "vscode".',
}

/**
 * The headless entry may not import the editor either (G6).
 *
 * The core is callable from a hook outside the editor, and the **headless
 * entry is that proof made real** — it is the door a caller outside VS Code
 * comes through. A headless path that imports the editor's API is not a
 * headless path, and a proof of G6 that imports the editor proves nothing.
 */
const EXTENSION_NO_VSCODE_IN_HEADLESS = {
  group: ['vscode'],
  message:
    'The headless entry is the core\'s answer to a caller outside the editor: it may not import "vscode", or it is not headless.',
}

const EXTENSION_NO_PLAYWRIGHT = {
  group: ['playwright', 'playwright-core', '@playwright/test'],
  message:
    "The extension runs the project's own commands; it does not drive a browser. Artifacts are what the project produced.",
}

const EXTENSION_NO_NEXT = {
  group: ['next', 'next/*'],
  message: 'The extension is not part of the Next app.',
}

const EXTENSION_NO_LLM_IN_UI = {
  group: ['@/llm', '@/llm/*'],
  message:
    'The webview is untrusted surface: the key stays in the extension host, so no UI module may import the LLM adapter.',
}

/**
 * The fault grammar is the **private face** of a boss (D-072 §5).
 *
 * It holds the symptom and the family's id — the answer to "which fault is
 * this?" — so it must never reach the browser, where anybody with devtools
 * could read it. The public face lives in `src/domain/rogue/level-brief.ts`:
 * a shape and a parser, with no catalogue in it, and a client may import
 * that.
 *
 * **The level descriptor is private for the same reason** — it holds the
 * boss, and the boss names the fault. The public level lives in
 * `src/domain/rogue/public-level.ts`, which imports no catalogue, and that is
 * the one a client may import.
 *
 * The unit guard (`tests/unit/rogue-fault-grammar.test.ts`) walks every
 * client file and reads its source, which catches the import **and** the
 * naming of the private vocabulary. This rule is the second layer: it fires
 * in the editor, on the exact import, before the file is saved.
 */
const NO_ROGUE_PRIVATE_IN_UI = {
  group: [
    '@/domain/rogue/fault-grammar',
    '@/domain/rogue/fault-grammar/*',
    '@/domain/rogue/level',
    '@/domain/rogue/level/*',
    // **The item catalogue's private half** (M9-T14, D-073 §4). The items
    // have two faces like the levels do: `rogue/item/public-item.ts` says
    // what an item *does*, and `rogue/item/catalogue.ts` says which **family
    // of the fault grammar** drops it — and a family id is the answer to
    // "which fault is this?". `rogue/item/inventory.ts` is private for the
    // same reason: the unlock rule reads the family.
    '@/domain/rogue/item/catalogue',
    '@/domain/rogue/item/inventory',
  ],
  message:
    'The fault grammar, the level descriptor and the item catalogue’s private half are the private face: they hold the symptom, the family id and the boss, so no client may import them. Send a FaultBrief (src/domain/rogue/level-brief.ts), a PublicLevel (src/domain/rogue/public-level.ts) or a PublicItem (src/domain/rogue/item/public-item.ts) instead.',
}

/**
 * One place touches the database.
 *
 * The arena's store is `src/db/**` and the extension's own store is
 * `extension/src/store/**` — **two products, two files, two migration
 * histories**, and one migration must never be able to touch the other's
 * tables (EXTENSION_SPEC §5.4). So the rule names both places and refuses
 * the import everywhere else.
 */
const NO_SQLITE_OUTSIDE_STORES = {
  group: ['node:sqlite'],
  message:
    'Only src/db/** and extension/src/store/** may import node:sqlite. One place touches the database.',
}

/**
 * The core produces plans; only the executor may spawn (EXTENSION_SPEC §5.5).
 *
 * This is **G1 expressed as a lint rule**: the planner cannot execute
 * anything even by accident, and the only path from "a plan" to "a command
 * running" runs through the executor, which asks the gate.
 *
 * The **executor itself is exempt** — it is the one module whose whole job
 * is to spawn — and the block that exempts it repeats every other pattern,
 * so the exemption cannot weaken the rules around it.
 */
const NO_RAW_CHILD_PROCESS_IN_CORE = {
  group: ['child_process', 'node:child_process'],
  message:
    'The core produces plans: only extension/src/core/execution/executor.ts may spawn a process. This is the consent boundary (G1) as a lint rule.',
}

/**
 * **One place makes a plan** (E3-T7).
 *
 * The extension has **two** plan-makers — the scripted one and the model one
 * — and **one** place that may reach either of them: the planner factory.
 * That is the no-fallback rule (D-046) written down: a model path that
 * cannot produce a plan **refuses**, and it can only refuse if there is
 * nowhere else for it to get a plan.
 *
 * So the rule is **a lint rule**, not a comment. A second module that
 * imported a maker could build a plan of its own — and a plan built beside
 * the factory is a plan that never went through the door that checks the
 * label, so it could say `llm` when nobody asked a model.
 *
 * **A label that can lie is worse than no label** (rule 8), and this is the
 * rule that keeps the label honest.
 *
 * The pattern matches the **module**, not one of its names, so a namespace
 * import cannot slip past it — and the shapes a plan is made of live in
 * `plan.ts`, which is not a maker and is not restricted.
 */
const NO_SECOND_PLAN_MAKER = {
  group: ['**/scripted-planner', '**/model-planner'],
  message:
    'Only extension/src/core/planning/planner-factory.ts may build a plan. A second place that makes one is a second place a fallback could hide, and a fallback that hides is a label that can lie (rule 8).',
}

/**
 * **The panel does not know the core** (E3-T6).
 *
 * The panel is a **surface**: it shows what it is given and it sends back
 * what the person did. The core is the **brain**: it builds the plan, judges
 * the gate and writes the report. If the panel could reach the core, the
 * surface would be able to decide — and a surface that decides is a second
 * implementation of the journey, and the second one is the one nobody
 * audits.
 *
 * So the two are kept apart by a **lint rule**, and the bridge in
 * `extension/src/commands/**` moves plain data between them.
 *
 * The pattern matches any path into `core/`, from wherever it is written
 * from — so a UI file two folders down cannot reach it either.
 */
const EXTENSION_NO_CORE_IN_UI = {
  group: ['**/core/**'],
  message:
    'The panel is a surface: it shows what it is given and it sends back what the person did. The core is the brain, and the two meet in extension/src/commands/** — never here.',
}

/**
 * Reading the tooling credential's file, by any route.
 *
 * `no-restricted-imports` catches an **import** of `.claude/settings.json`.
 * It does not catch a `readFileSync` of it — and the extension reads files for
 * a living, so that is the route it would actually take.
 *
 * The selector matches **the string literal itself**, wherever it appears.
 * That is deliberately broader than "only as an argument of a read": a
 * secret's path has no business being in the file at all, and a rule that
 * waits to be sure is a rule that can be talked out of the check.
 */
const TOOLING_SECRET_PATH = /\.claude.*settings\.json/

/**
 * `no-restricted-syntax` takes **one selector per rule entry** — a string or an
 * object, never an array of them. Two selectors therefore mean two entries.
 */
const TOOLING_SECRET_READ_MESSAGE =
  'Never read tooling configuration. The application must never read .claude/settings.json — that credential belongs to the lab, not to this project.'

const TOOLING_SECRET_READ = [
  {
    selector: `Literal[value=/${TOOLING_SECRET_PATH.source}/]`,
    message: TOOLING_SECRET_READ_MESSAGE,
  },
  {
    selector: `TemplateElement[value.raw=/${TOOLING_SECRET_PATH.source}/]`,
    message: TOOLING_SECRET_READ_MESSAGE,
  },
]

const config = [
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      'storage/**',
      'playwright-report/**',
      'test-results/**',
      'coverage/**',
      // The extension's own build output and its own dependencies — the
      // bundle is generated, and its node_modules is the extension's.
      'extension/dist/**',
      'extension/node_modules/**',
    ],
  },
  ...next,
  ...nextTypescript,
  {
    // Every part of the application may never read the tooling credential
    // (D-006). This comes first so the narrower blocks below can add their
    // own patterns — in flat config the last matching block wins for a rule,
    // so a later block with fewer patterns would otherwise *weaken* this one.
    //
    // The `no-restricted-imports` half catches an **import** of the file. The
    // `no-restricted-syntax` half catches a **read** of it — `readFileSync`,
    // `fs.promises.readFile`, a path built and passed on. An import rule alone
    // would leave the actual route open, and a rule that catches only the
    // polite spelling of a thing is a rule that can be talked out of.
    //
    // **This is the arena's own security boundary, and the PM approved
    // closing it on 2026-11-01** (D-060). No file under `src/` mentions the
    // path today — the rule costs nothing and stops the route existing.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [NO_TOOLING_SECRETS, NO_SQLITE_OUTSIDE_STORES] },
      ],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // UI must never reach the browser runner or read credentials.
    files: ['src/app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            RUNNER_ONLY,
            NO_TOOLING_SECRETS,
            NO_LLM,
            NO_SQLITE_OUTSIDE_STORES,
            NO_ROGUE_PRIVATE_IN_UI,
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // Domain logic stays pure: no framework, no browser, no model.
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            NO_FRAMEWORK,
            RUNNER_ONLY,
            NO_TOOLING_SECRETS,
            NO_LLM,
            NO_SQLITE_OUTSIDE_STORES,
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // **The store is the one place that touches the database**, so the rule
    // above is lifted here — and **lifted, not widened**: this block repeats
    // every other pattern it inherits, so exempting `src/db/**` from the
    // SQLite rule cannot weaken the tooling-secret rule that came with it.
    name: 'stores-only/arena-store',
    files: ['src/db/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [NO_TOOLING_SECRETS] }],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // **The extension's boundaries** (EXTENSION_SPEC §5.5, E0-T6).
    //
    // The order matters and it is the opposite of the arena's: in flat config
    // the **last** matching block wins for a rule, so the **broad** block comes
    // first and the **narrow** ones after it. And every narrow block
    // **repeats** the patterns of the broad block it narrows — a block that
    // forgot to repeat them would *weaken* the rule for its own files, which
    // is the failure mode the arena's own comment warns about above.
    name: 'extension/boundaries',
    files: ['extension/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            EXTENSION_NO_PLAYWRIGHT,
            EXTENSION_NO_NEXT,
            NO_TOOLING_SECRETS,
            NO_SQLITE_OUTSIDE_STORES,
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // The webview is untrusted surface: the key stays in the extension host.
    name: 'extension/no-llm-in-ui',
    files: ['extension/src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            EXTENSION_NO_LLM_IN_UI,
            EXTENSION_NO_PLAYWRIGHT,
            EXTENSION_NO_NEXT,
            NO_TOOLING_SECRETS,
            NO_SQLITE_OUTSIDE_STORES,
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // The core must be callable from a hook, so it may not import the
    // editor's API (G6) — and it may not spawn anything either: only the
    // executor may, and it asks the gate first (G1).
    name: 'extension/no-vscode-in-core',
    files: ['extension/src/core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            EXTENSION_NO_VSCODE_IN_CORE,
            EXTENSION_NO_PLAYWRIGHT,
            EXTENSION_NO_NEXT,
            NO_TOOLING_SECRETS,
            NO_SQLITE_OUTSIDE_STORES,
            NO_RAW_CHILD_PROCESS_IN_CORE,
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // **The panel does not know the core** (E3-T6) — the surface and the
    // brain are kept apart, and the bridge in `src/commands/**` is where
    // they meet.
    //
    // The patterns are **repeated**, not inherited, for the reason the block
    // below says: in flat config the last matching block wins for a rule,
    // and a block that listed only what it wanted to lift would **weaken**
    // every rule it omitted.
    name: 'extension/ui-does-not-know-the-core',
    files: ['extension/src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            EXTENSION_NO_CORE_IN_UI,
            EXTENSION_NO_LLM_IN_UI,
            EXTENSION_NO_PLAYWRIGHT,
            EXTENSION_NO_NEXT,
            NO_TOOLING_SECRETS,
            NO_SQLITE_OUTSIDE_STORES,
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // **One place makes a plan** (E3-T7) — the no-fallback rule as a lint
    // rule.
    //
    // The **factory is exempt**, because choosing between the two makers is
    // its whole job — and the exemption repeats every other pattern the core
    // block carries, so the exemption cannot weaken the rules around it.
    //
    // The patterns are **repeated** rather than inherited, for the reason the
    // block above says: in flat config the last matching block wins for a
    // rule, and a block that listed only what it wanted to lift would
    // **weaken** every rule it omitted.
    name: 'extension/one-plan-maker',
    files: ['extension/src/core/**/*.{ts,tsx}'],
    ignores: ['extension/src/core/planning/planner-factory.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            NO_SECOND_PLAN_MAKER,
            EXTENSION_NO_VSCODE_IN_CORE,
            EXTENSION_NO_PLAYWRIGHT,
            EXTENSION_NO_NEXT,
            NO_TOOLING_SECRETS,
            NO_SQLITE_OUTSIDE_STORES,
            NO_RAW_CHILD_PROCESS_IN_CORE,
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // **The headless entry is the core's answer to a caller outside the
    // editor** (G6) — so it may not import the editor's API, and it may not
    // spawn anything either: the headless path goes through the executor like
    // every other path.
    //
    // The patterns are **repeated**, not inherited, for the reason the block
    // above says: in flat config the last matching block wins for a rule.
    name: 'extension/headless-has-no-editor',
    files: ['extension/src/headless.ts', 'extension/src/headless-cli.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            EXTENSION_NO_VSCODE_IN_HEADLESS,
            EXTENSION_NO_PLAYWRIGHT,
            EXTENSION_NO_NEXT,
            NO_TOOLING_SECRETS,
            NO_SQLITE_OUTSIDE_STORES,
            NO_RAW_CHILD_PROCESS_IN_CORE,
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // **The executor is exempt from the child-process rule and nothing
    // else.** Spawning a process is its whole job; every other boundary
    // still holds for it — no `vscode`, no Playwright, no Next, no tooling
    // secret, and the database belongs to the store.
    //
    // The patterns are **repeated** rather than inherited, because in flat
    // config the last matching block wins for a rule: a block that listed
    // only what it wanted to lift would *weaken* every rule it omitted.
    name: 'extension/the-executor-may-spawn',
    files: ['extension/src/core/execution/executor.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            EXTENSION_NO_VSCODE_IN_CORE,
            EXTENSION_NO_PLAYWRIGHT,
            EXTENSION_NO_NEXT,
            NO_TOOLING_SECRETS,
            NO_SQLITE_OUTSIDE_STORES,
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // **The extension's own store** — the second of the two places that may
    // touch a database (EXTENSION_SPEC §5.4). Its own file, its own
    // migrations, and the arena's tables are not its business.
    name: 'extension/store-is-the-store',
    files: ['extension/src/store/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            EXTENSION_NO_PLAYWRIGHT,
            EXTENSION_NO_NEXT,
            NO_TOOLING_SECRETS,
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    files: ['tests/**/*.ts', 'e2e/**/*.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
]

export default config