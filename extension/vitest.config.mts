import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

/**
 * The extension's own test configuration.
 *
 * **`vscode` is aliased to a stub.** The editor's API exists only inside the
 * extension host, so a test that imported the real one could not run. The
 * stub records what the extension does — which commands it registered, what
 * it said — and the test asserts on that record.
 *
 * This is the **whole** reason the extension has a test at all: the command
 * must be **registered**, not merely declared, and only running `activate()`
 * can show that.
 *
 * The tools (`vitest`, `typescript`, `eslint`) are **not** installed here.
 * They come from the repository's root `node_modules`, so the extension adds
 * exactly the two dev dependencies the PM approved — `@types/vscode` and
 * `esbuild` — and nothing else.
 */
export default defineConfig({
  resolve: {
    alias: {
      // The editor's API, stood in for.
      vscode: fileURLToPath(new URL('./test/stubs/vscode.ts', import.meta.url)),
      // The arena's own modules, reached the same way the extension reaches
      // them (EXTENSION_SPEC §5.2: the extension imports `src/domain`,
      // `src/llm` and `src/db`; it never modifies them).
      '@': fileURLToPath(new URL('../src', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    dangerouslyIgnoreUnhandledErrors: false,
    // **The model path is off for the unit suite** (D-180) — so the suite is
    // **hermetic** ✅ ✅: the same on a machine that has a key and on one that
    // has not ✅ ✅ ⇒ ⇒ ⇒ and the model path is proved **apart** ✅ ✅ (over a
    // fake endpoint ✅ ✅ and live ✅ ✅).
    setupFiles: [fileURLToPath(new URL('./test/setup-model-off.ts', import.meta.url))],
  },
})
