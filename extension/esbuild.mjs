import { build, context } from 'esbuild'
import { fileURLToPath } from 'node:url'

/**
 * The extension's bundler (EXTENSION_SPEC §5.2).
 *
 * **One file out.** `dist/extension.js` is what `package.json`'s `main`
 * points at, and it is the only file VS Code loads. The bundle has **no
 * `node_modules` at run time** — which is what lets the extension keep its
 * dependencies **dev-only**, the way the arena does.
 *
 * **`vscode` is external.** The editor's API is provided by the extension
 * host; bundling a copy of it would be wrong, and a stub would hide a real
 * mismatch. Every other import is bundled.
 *
 * **The target is Node 22**, because the floor measured in E0-T3 is VS Code
 * 1.102, whose server runs Node 22.15.1. Emitting anything newer would
 * break the very editors the floor promises to support.
 */

const here = fileURLToPath(new URL('.', import.meta.url))
const watch = process.argv.includes('--watch')

/** The build's options — the same for both modes. */
const options = {
  entryPoints: [`${here}src/extension.ts`],
  outfile: `${here}dist/extension.js`,
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node22',
  external: ['vscode'],
  sourcemap: true,
  logLevel: 'info',
}

if (watch) {
  const ctx = await context(options)
  await ctx.watch()
} else {
  await build(options)
}
