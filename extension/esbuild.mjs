import { build, context } from 'esbuild'
import { fileURLToPath } from 'node:url'

/**
 * The extension's bundler (EXTENSION_SPEC §5.2).
 *
 * **Two files out.**
 *
 * 1. `dist/extension.js` — what `package.json`'s `main` points at, and the
 *    only file VS Code loads. The bundle has **no `node_modules` at run
 *    time** — which is what lets the extension keep its dependencies
 *    **dev-only**, the way the arena does.
 * 2. `dist/headless.js` — the same core, with no editor in it (E1-T8). The
 *    editor never loads it; a person runs it from a terminal, and a hook
 *    outside the editor runs the same code.
 *
 * **`vscode` is external.** The editor's API is provided by the extension
 * host; bundling a copy of it would be wrong, and a stub would hide a real
 * mismatch. Every other import is bundled.
 *
 * **The headless bundle must not contain the editor.** `vscode` is external
 * for both bundles, and the headless entry imports nothing that reaches it
 * — so the headless bundle has no route to the editor's API at all, which is
 * what makes it proof of goal G6 rather than a claim about it.
 *
 * **The target is Node 22**, because the floor measured in E0-T3 is VS Code
 * 1.102, whose server runs Node 22.15.1. Emitting anything newer would
 * break the very editors the floor promises to support.
 */

const here = fileURLToPath(new URL('.', import.meta.url))
const watch = process.argv.includes('--watch')

/** The options both bundles share. */
const shared = {
  bundle: true,
  format: 'cjs',
  platform: 'node',
  target: 'node22',
  external: ['vscode'],
  sourcemap: true,
  logLevel: 'info',
}

/** The bundles, in the order they are built. */
const BUNDLES = [
  { entryPoints: [`${here}src/extension.ts`], outfile: `${here}dist/extension.js` },
  { entryPoints: [`${here}src/headless-cli.ts`], outfile: `${here}dist/headless.js` },
]

if (watch) {
  for (const bundle of BUNDLES) {
    const ctx = await context({ ...shared, ...bundle })
    await ctx.watch()
  }
} else {
  for (const bundle of BUNDLES) {
    await build({ ...shared, ...bundle })
  }
}
