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

const config = [
  {
    ignores: [
      'node_modules/**',
      '.next/**',
      'storage/**',
      'playwright-report/**',
      'test-results/**',
      'coverage/**',
    ],
  },
  ...next,
  ...nextTypescript,
  {
    // Every part of the application may never read the tooling credential
    // (D-006). This comes first so the narrower blocks below can add their
    // own patterns — in flat config the last matching block wins for a rule,
    // so a later block with fewer patterns would otherwise *weaken* this one.
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [NO_TOOLING_SECRETS] }],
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
    },
  },
  {
    files: ['tests/**/*.ts', 'e2e/**/*.ts'],
    rules: { '@typescript-eslint/no-explicit-any': 'off' },
  },
]

export default config