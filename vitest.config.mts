import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  test: {
    // Domain, runner and llm logic are framework-free and run in Node.
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    // Report every unhandled error rather than letting it pass silently.
    dangerouslyIgnoreUnhandledErrors: false,
  },
})