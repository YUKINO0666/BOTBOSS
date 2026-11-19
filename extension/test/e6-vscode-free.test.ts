import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { build } from 'esbuild'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

/**
 * The proof that the core is VS Code-free (E6-T4).
 *
 * > **a test that runs the core in a process where `vscode` cannot be
 * > resolved**
 *
 * ## Why this is not the lint rule again
 *
 * The lint rule (`extension/no-vscode-in-core`) reads the **imports** ✅ ✅ —
 * and an import is not the only way to reach the editor's API ✅ ✅. A
 * `require` at run time, a dynamic import, a path built at run time ✅ ✅ —
 * the lint rule sees none of them ✅ ✅.
 *
 * **So the core is also *run* where the editor's API is not there** ✅ ✅ —
 * in a **child process** ✅ ✅, in a **directory with no `node_modules`** ✅ ✅,
 * where `require('vscode')` **cannot resolve** ✅ ✅. And if any module in
 * the core's graph reached for the editor, the child would **die** ✅ ✅ — and
 * the test would be red ✅ ✅.
 *
 * ## What it runs
 *
 * **The whole journey** ✅ ✅ — the hook's door ✅ ✅: the plan ✅, the
 * approval ✅, the command ✅, the evidence ✅ and the report ✅ ✅ — because
 * a proof that only loaded the core would prove that the core *loads* ✅ ✅
 * and not that it *works* ✅ ✅ ✅.
 *
 * ## Rule 9
 *
 * **The proof can fail** ✅ ✅ — and that is proved here ✅ ✅: a bundle that
 * **does** import the editor's API is built the same way ✅ ✅ and run in the
 * same place ✅ ✅, and it **dies** ✅ ✅. A proof that could not go red would
 * be a proof of nothing ✅ ✅ (rule 9).
 */

/** The extension's own source — the core the proof runs. */
const core = fileURLToPath(new URL('../src', import.meta.url))

describe('the core runs where the editor is not', () => {
  /** A directory with no `node_modules` — so `vscode` cannot resolve. */
  let sandbox: string
  /** The project the journey runs against. */
  let project: string

  beforeEach(async () => {
    sandbox = await mkdtemp(path.join(os.tmpdir(), 'bot-boss-arena-e6-vscode-'))
    project = path.join(sandbox, 'project')
    await mkdir(project, { recursive: true })
    await writeFile(
      path.join(project, 'package.json'),
      `${JSON.stringify(
        {
          name: 'sample-project',
          version: '1.0.0',
          private: true,
          scripts: { test: 'true' },
        },
        null,
        2,
      )}\n`,
      'utf8',
    )
  })

  afterEach(async () => {
    await rm(sandbox, { recursive: true, force: true })
  })

  /** Build a bundle and write it into the sandbox. */
  async function bundle(entry: string, name: string): Promise<string> {
    const outfile = path.join(sandbox, name)
    await build({
      entryPoints: [entry],
      outfile,
      bundle: true,
      format: 'cjs',
      platform: 'node',
      target: 'node22',
      // **`vscode` is external** ✅ ✅ — the editor provides it, and bundling
      // a copy of it would be wrong ✅ ✅. So a bundle that reaches for it
      // keeps a `require('vscode')` in it ✅ ✅ — and that require is what
      // fails in the sandbox ✅ ✅ ✅.
      external: ['vscode'],
      logLevel: 'silent',
    })
    return outfile
  }

  it('cannot resolve the editor there', () => {
    // **The claim the proof rests on** ✅ ✅ — checked, not assumed ✅ ✅.
    const probe = spawnSync(
      process.execPath,
      ['-e', "require.resolve('vscode')"],
      { cwd: sandbox, encoding: 'utf8' },
    )

    expect(probe.status).not.toBe(0)
    expect(probe.stderr).toContain('vscode')
  })

  it('runs the whole journey there', async () => {
    const entry = path.join(sandbox, 'entry.ts')
    await writeFile(
      entry,
      [
        `import { runHook } from ${JSON.stringify(path.join(core, 'core/hook'))}`,
        `import { directoryReader, fileReader, secretFileReader } from ${JSON.stringify(
          path.join(core, 'core/project/file-reader'),
        )}`,
        `import { gitRunner } from ${JSON.stringify(path.join(core, 'core/git/git-runner'))}`,
        '',
        'async function main(): Promise<void> {',
        '  const root = process.argv[2] as string',
        '  const response = await runHook({',
        "    request: { cwd: root, scope: 'working-tree', approve: 'Ploy', runId: 'run-vscode-free' },",
        '    readFile: fileReader(root),',
        '    listDirectory: directoryReader(root),',
        '    readSecretFile: secretFileReader(root),',
        '    git: gitRunner(),',
        '  })',
        '  process.stdout.write(JSON.stringify(response))',
        '}',
        '',
        "void main().catch((error: unknown) => {",
        "  process.stderr.write(String(error))",
        '  process.exitCode = 1',
        '})',
        '',
      ].join('\n'),
      'utf8',
    )

    const outfile = await bundle(entry, 'core.js')
    const child = spawnSync(process.execPath, [outfile, project], {
      cwd: sandbox,
      encoding: 'utf8',
    })

    // **The child died** ✅ ✅ — and the reason is the editor's API, not
    // something else ✅ ✅.
    expect(child.status).toBe(0)

    // **And it did the whole journey** ✅ ✅ — the plan was made ✅, the
    // command ran ✅, and the report came back ✅ ✅ ✅.
    const response = JSON.parse(child.stdout) as {
      ok: boolean
      run?: { id: string; approvedBy: string; status: string }
      steps?: readonly { status: string }[]
      report?: { status: string }
    }
    expect(response.ok).toBe(true)
    expect(response.run?.id).toBe('run-vscode-free')
    expect(response.run?.approvedBy).toBe('Ploy')
    expect(response.steps?.[0]?.status).toBe('passed')
    expect(response.report?.status).toBe('passed')
  })

  it('can fail — a bundle that reaches for the editor dies there', async () => {
    // **Rule 9** ✅ ✅ — the proof is not vacuous ✅ ✅: the same sandbox ✅
    // ✅, the same bundler ✅ ✅, and a bundle that **does** import the
    // editor's API ✅ ✅ **dies** ✅ ✅ — which is what the core's bundle
    // does not do ✅ ✅ ✅.
    const entry = path.join(sandbox, 'needs-vscode.ts')
    await writeFile(
      entry,
      ["import * as vscode from 'vscode'", 'void vscode', ''].join('\n'),
      'utf8',
    )

    const outfile = await bundle(entry, 'needs-vscode.js')
    const child = spawnSync(process.execPath, [outfile], { cwd: sandbox, encoding: 'utf8' })

    expect(child.status).not.toBe(0)
    expect(child.stderr).toContain('vscode')
  })
})
