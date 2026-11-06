#!/usr/bin/env node
/**
 * Prove **what is inside** the extension's package.
 *
 * A `.vsix` is what a person installs. It is a ZIP, and the only way to know
 * what a ZIP carries is to open it — so this script reads the archive and
 * judges every entry in it against a list of what it may and may not contain.
 *
 * **Why this is not "run vsce and look at the list it prints".** The packager
 * prints what it included, and a person can read that list. A list nobody
 * re-reads is a list that stops being true the moment a `.vscodeignore` line
 * is dropped. This script turns that list into a **check**: the archive is
 * opened again, from the outside, and every entry is judged. A stray
 * `node_modules/` in a shipped extension, a stale bundle, or the lab's
 * tooling credential inside the package all turn this script red.
 *
 * **The credential rule is the reason the archive is read at all.** The
 * project's own rule is that nothing may read `.claude/settings.json` — and
 * a package is a copy of the tree handed to somebody else, so a file that
 * never should have been packed is exactly the failure this catches. The
 * script looks for it **by name** and never reads its contents.
 *
 * **This script does not package.** The packaging is the official packager's
 * job (`@vscode/vsce`), and the extension's own manifest declares it as a
 * script so that the exact command is reviewable:
 *
 *   npm --prefix extension run package      # the official packager
 *   node tools/package-extension.mjs        # this script: read it back
 *
 * A path may be given to read **another** package instead — which is how the
 * check is shown to go red without touching the repository: a deliberately
 * broken archive is built in a temporary directory and read with this same
 * code, and it must be refused.
 *
 * Exit code 0 when the package is sound, 1 when it is not.
 */

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '..')
const extensionDir = path.join(repo, 'extension')

/** The entries a package must carry. */
const REQUIRED_ENTRIES = [
  '[Content_Types].xml',
  'extension.vsixmanifest',
  'extension/package.json',
  'extension/dist/extension.js',
  'extension/dist/headless.js',
]

/**
 * The entries a package must **not** carry.
 *
 * Each one is a class of mistake rather than a single file:
 *
 * - `*.ts` — the sources are in the repository; a copy inside the installed
 *   extension is a second copy that can go stale without anyone noticing.
 * - `node_modules/` — **an installed** dependency. The bundle carries
 *   everything it needs, and a library that is *compiled into* the bundle is
 *   not an installed one (D-069): the Anthropic SDK is bundled, so the
 *   package still installs nothing and still patches nothing on its own.
 * - `*.map` — a source map points at a path on the machine that built it.
 * - `*.tsbuildinfo` — the typechecker's cache, a build artifact.
 * - `.claude/` — the lab's tooling credential. **This is the project's own
 *   security rule (D-006/D-031), and a package is a copy of the tree.**
 * - `.env` — the same, one file over.
 *
 * @type {{ label: string, test: (entry: string) => boolean }[]}
 */
const FORBIDDEN_PATTERNS = [
  { label: 'a source file', test: (entry) => /\.tsx?$/.test(entry) },
  { label: 'a source map', test: (entry) => entry.endsWith('.map') },
  { label: 'the typecheck cache', test: (entry) => entry.endsWith('.tsbuildinfo') },
  { label: 'an installed dependency', test: (entry) => entry.includes('node_modules/') },
  { label: 'the extension sources', test: (entry) => /(^|\/)extension\/(src|test)\//.test(entry) },
  { label: 'the tooling credential', test: (entry) => entry.includes('.claude/') },
  { label: 'an environment file', test: (entry) => /(^|\/)\.env(\.|$)/.test(entry) },
]

/**
 * Run a program and return its output.
 *
 * `execFile` with an **argument array** — never a shell string. A command
 * built by joining text into a string is a command whose words can be
 * rearranged by whoever put a space in a filename; the extension's own
 * policy (EXTENSION_SPEC §6.1) refuses a command that is not an argv, and
 * this script holds itself to the same rule.
 *
 * @param {string} program the program to run
 * @param {string[]} args its arguments, as separate words
 * @returns {string} the program's standard output
 */
function run(program, args) {
  return execFileSync(program, args, {
    cwd: repo,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  })
}

/** The checks, and whether each one held.
 *
 * @type {{ name: string, ok: boolean, detail: string }[]}
 */
const results = []

/**
 * Record one check.
 *
 * @param {string} name what was checked
 * @param {boolean} ok whether it held
 * @param {string} detail the evidence, printed either way
 */
function check(name, ok, detail) {
  results.push({ name, ok, detail })
  console.log(`${ok ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`)
}

/** The main routine: find the package, open the archive, judge it. */
function main() {
  const manifest = JSON.parse(readFileSync(path.join(extensionDir, 'package.json'), 'utf8'))
  const given = process.argv.slice(2).find((argument) => !argument.startsWith('--'))
  const vsixPath = given
    ? path.resolve(repo, given)
    : path.join(extensionDir, `${manifest.name}-${manifest.version}.vsix`)

  if (!existsSync(vsixPath)) {
    console.error(
      `There is no package to read: ${path.relative(repo, vsixPath)} is not there.\n` +
        'Package it first:  npm --prefix extension run package',
    )
    process.exit(1)
  }

  // The archive is read with `unzip` — a system tool, so it is checked for
  // rather than assumed.
  try {
    run('unzip', ['-v'])
  } catch {
    console.error('`unzip` is not on this machine, so the package cannot be read back.')
    process.exit(1)
  }

  // **Open the archive again.** What the packager printed is not the proof;
  // the entries of the ZIP are. `unzip -l` gives the entries *and their
  // sizes*, so the size of a bundle inside the package can be judged too.
  const entries = run('unzip', ['-l', vsixPath])
    .split('\n')
    .map((line) => {
      const match = line.match(/^\s*(\d+)\s+\S+\s+\S+\s+(.+?)\s*$/)
      return match ? { name: match[2] ?? '', size: Number(match[1] ?? 0) } : null
    })
    .filter((entry) => entry !== null)
  const names = entries.map((entry) => entry.name)

  console.log(`The package ${path.relative(repo, vsixPath)} carries ${entries.length} entries:`)
  for (const entry of entries) console.log(`  ${entry.name} [${entry.size} bytes]`)
  console.log('')

  for (const required of REQUIRED_ENTRIES) {
    const present = names.includes(required)
    check('carries ' + required, present, present ? '' : 'missing')
  }

  for (const { label, test } of FORBIDDEN_PATTERNS) {
    const found = names.filter((entry) => test(entry))
    check(
      `carries no ${label}`,
      found.length === 0,
      found.length === 0 ? '' : `found: ${found.join(', ')}`,
    )
  }

  // The packaged manifest must be the manifest that was written — a package
  // built from a stale `dist/` or a rewritten manifest is a package that lies
  // about what it is.
  const packagedManifest = JSON.parse(run('unzip', ['-p', vsixPath, 'extension/package.json']))
  for (const field of ['name', 'version', 'publisher', 'main', 'license']) {
    check(
      `the packaged manifest's ${field} is the written one`,
      packagedManifest[field] === manifest[field],
      `${JSON.stringify(packagedManifest[field])} vs ${JSON.stringify(manifest[field])}`,
    )
  }
  check(
    'the packaged manifest keeps the measured host floor',
    packagedManifest.engines?.['vscode'] === manifest.engines?.['vscode'],
    String(packagedManifest.engines?.['vscode']),
  )

  // A bundle that is tiny or missing is a **stale** bundle: the packager
  // copies whatever `dist/` holds, and `dist/` is a build artifact. The size
  // is read **from the archive**, because that is the copy a person installs.
  const packagedBundle = entries.find((entry) => entry.name === 'extension/dist/extension.js')
  check(
    'the packaged bundle is not a stale one',
    packagedBundle !== undefined && packagedBundle.size > 10_000,
    packagedBundle ? `${packagedBundle.size} bytes` : 'not in the package',
  )

  const vsixmanifest = run('unzip', ['-p', vsixPath, 'extension.vsixmanifest'])
  check(
    'the archive names the extension manifest as its manifest',
    vsixmanifest.includes('Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json"'),
    '',
  )

  // The entry point has to be **in the archive**: a manifest that points at a
  // file the package does not carry is an extension the editor cannot load,
  // and it would install without a word.
  const mainEntry = `extension/${String(packagedManifest.main).replace(/^\.\//, '')}`
  check(
    'the packaged manifest points at a file the archive carries',
    names.includes(mainEntry),
    mainEntry,
  )

  const sizeKb = (statSync(vsixPath).size / 1024).toFixed(2)
  const failed = results.filter((result) => !result.ok)

  console.log(
    `\n${results.length - failed.length}/${results.length} checks passed — ` +
      `${path.relative(repo, vsixPath)} (${sizeKb} KB)`,
  )

  if (failed.length > 0) {
    console.error(`\nThe package is not sound: ${failed.map((f) => f.name).join('; ')}`)
    process.exit(1)
  }
}

main()
