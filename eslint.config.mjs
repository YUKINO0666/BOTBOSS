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
      'no-restricted-imports': ['error', { patterns: [NO_TOOLING_SECRETS] }],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // UI must never reach the browser runner or read credentials.
    files: ['src/app/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [RUNNER_ONLY, NO_TOOLING_SECRETS, NO_LLM] },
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
        { patterns: [NO_FRAMEWORK, RUNNER_ONLY, NO_TOOLING_SECRETS, NO_LLM] },
      ],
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
          ],
        },
      ],
      'no-restricted-syntax': ['error', ...TOOLING_SECRET_READ],
    },
  },
  {
    // The core must be callable from a hook, so it may not import the
    // editor's API (G6).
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