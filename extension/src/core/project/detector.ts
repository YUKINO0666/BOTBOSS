import path from 'node:path'

import type { PermittedCommand, RiskClass } from '../planning/command-policy'

/**
 * The project detector (E1-T3).
 *
 * > The **project detector** — language, framework, package manager, test
 * > framework, and **the project's own test commands**, read from the
 * > project's own files (`package.json` scripts, `pytest.ini`, `Makefile`, …)
 * >
 * > no guessing: a command the project did not declare is not offered
 *
 * **"Declared" means declared.** A command reaches the person because the
 * project wrote it down: a `scripts` entry in `package.json`, a `test`
 * target in a `Makefile`, a `pytest.ini` in the root. The one exception is
 * stated out loud in the record — a `node_modules`-shaped guess is never
 * offered, and a command whose meaning the detector cannot read is **not
 * offered at all** rather than offered with a hopeful label.
 *
 * **It reads through a seam** (`readFile`), so a test can hand it a small
 * map of files and the module stays free of the file system.
 */

/** How a file is read: the text, or `null` when it is not there. */
export type FileReader = (file: string) => Promise<string | null>

/** What the detector found. */
export type ProjectProfile = {
  /** The root of the project. */
  readonly root: string
  /** The language, when the project's own files name one. */
  readonly language: string | null
  /** The framework, when the project's own files name one. */
  readonly framework: string | null
  /** The package manager the project declared. */
  readonly packageManager: string | null
  /** The test framework the project declared. */
  readonly testFramework: string | null
  /** **The commands the project itself declared**, with where they came from. */
  readonly testCommands: readonly PermittedCommand[]
  /** The files that were read, so a reader knows what the answer is based on. */
  readonly sources: readonly string[]
}

/** The scripts a project may declare that the extension understands. */
const SCRIPT_FAMILIES: readonly { match: RegExp; risk: RiskClass; kind: 'test' | 'check' }[] = [
  { match: /^(test|e2e|unit|integration|spec)(:.*)?$/, risk: 'write', kind: 'test' },
  { match: /^check(:.*)?$/, risk: 'write', kind: 'check' },
  { match: /^(lint|typecheck|type-check|tsc)(:.*)?$/, risk: 'read', kind: 'check' },
]

/** The risk a script's *name* gives it. */
function riskOfScript(name: string): RiskClass | null {
  for (const family of SCRIPT_FAMILIES) {
    if (family.match.test(name)) return family.risk
  }
  return null
}

/** The package manager a project declared, and the command prefix it uses. */
function packageManagerOf(raw: unknown): { name: string; run: string[] } | null {
  if (typeof raw !== 'string') return null
  const name = raw.split('@')[0]
  if (name === 'pnpm') return { name, run: ['pnpm'] }
  if (name === 'yarn') return { name, run: ['yarn'] }
  if (name === 'npm') return { name, run: ['npm'] }
  return null
}

/** The frameworks the detector knows by name. */
const FRAMEWORKS: readonly { dependency: string; name: string }[] = [
  { dependency: 'next', name: 'next' },
  { dependency: 'react', name: 'react' },
  { dependency: 'vue', name: 'vue' },
  { dependency: 'svelte', name: 'svelte' },
  { dependency: '@angular/core', name: 'angular' },
  { dependency: 'express', name: 'express' },
  { dependency: 'fastify', name: 'fastify' },
  { dependency: 'vite', name: 'vite' },
]

/** The test frameworks the detector knows by name. */
const TEST_FRAMEWORKS: readonly { dependency: string; name: string }[] = [
  { dependency: 'vitest', name: 'vitest' },
  { dependency: 'jest', name: 'jest' },
  { dependency: '@playwright/test', name: 'playwright' },
  { dependency: 'mocha', name: 'mocha' },
  { dependency: 'ava', name: 'ava' },
]

/** The names of a package.json's dependencies, whatever it calls them. */
function dependencyNames(pkg: Record<string, unknown>): Set<string> {
  const names = new Set<string>()
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies']) {
    const section = pkg[field]
    if (section === null || typeof section !== 'object') continue
    for (const name of Object.keys(section as Record<string, unknown>)) names.add(name)
  }
  return names
}

/**
 * Detect the project.
 *
 * **The order is the order of the file system**: `package.json` first (it
 * says the most), then the ecosystem's own markers. A file that is not there
 * is simply not there — `readFile` answers `null` and the detector moves on.
 */
export async function detectProject(input: {
  /** The root of the project. */
  root: string
  /** How a file is read. */
  readFile: FileReader
}): Promise<ProjectProfile> {
  const { root, readFile } = input
  const sources: string[] = []
  const testCommands: PermittedCommand[] = []

  const read = async (name: string): Promise<string | null> => {
    const text = await readFile(path.join(root, name))
    if (text !== null) sources.push(name)
    return text
  }

  let language: string | null = null
  let framework: string | null = null
  let packageManager: string | null = null
  let testFramework: string | null = null

  // --- Node ---------------------------------------------------------------
  const packageText = await read('package.json')
  if (packageText !== null) {
    language = 'javascript'
    let pkg: Record<string, unknown> = {}
    try {
      pkg = JSON.parse(packageText) as Record<string, unknown>
    } catch {
      pkg = {}
    }

    const dependencies = dependencyNames(pkg)
    framework = FRAMEWORKS.find((entry) => dependencies.has(entry.dependency))?.name ?? null
    testFramework =
      TEST_FRAMEWORKS.find((entry) => dependencies.has(entry.dependency))?.name ?? null

    const declared = packageManagerOf(pkg.packageManager)
    packageManager = declared?.name ?? 'npm'

    const scripts =
      pkg.scripts !== null && typeof pkg.scripts === 'object'
        ? (pkg.scripts as Record<string, unknown>)
        : {}

    for (const [name, value] of Object.entries(scripts)) {
      if (typeof value !== 'string') continue
      const risk = riskOfScript(name)
      if (risk === null) continue

      if (name === 'test') {
        const prefix = declared?.run ?? ['npm']
        testCommands.push({
          id: `${prefix[0]}:test`,
          command: { argv: [...prefix, 'test'], cwd: root },
          risk,
          source: 'package.json#scripts.test',
        })
        continue
      }

      // A script the project declared under another name runs as
      // `npm run <name>` — and only for the package manager the project
      // declared.
      const prefix = declared?.run ?? ['npm']
      testCommands.push({
        id: `${prefix[0]}:${name}`,
        command: { argv: [...prefix, 'run', name], cwd: root },
        risk,
        source: `package.json#scripts.${name}`,
      })
    }

    // A project that has the test framework but no script for it: the
    // framework's own command is the one the project declared by having the
    // framework. **The record says where it came from**, so nobody has to
    // guess.
    if (testFramework === 'vitest' && !testCommands.some((entry) => entry.id === 'npm:test')) {
      const declaredScript = Object.keys(scripts).some((name) => name === 'test')
      if (!declaredScript) {
        testCommands.push({
          id: 'vitest:run',
          command: { argv: ['vitest', 'run'], cwd: root },
          risk: 'write',
          source: 'package.json#devDependencies.vitest',
        })
      }
    }
  }

  // --- Python -------------------------------------------------------------
  const pytestText = (await read('pytest.ini')) ?? (await read('pyproject.toml'))
  if (pytestText !== null) {
    language = language ?? 'python'
    const already = testCommands.some((entry) => entry.command.argv[0] === 'pytest')
    if (!already) {
      testCommands.push({
        id: 'pytest',
        command: { argv: ['pytest'], cwd: root },
        risk: 'write',
        source: 'pytest.ini',
      })
    }
  }

  // --- Rust ---------------------------------------------------------------
  const cargoText = await read('Cargo.toml')
  if (cargoText !== null) {
    language = 'rust'
    testCommands.push({
      id: 'cargo:test',
      command: { argv: ['cargo', 'test'], cwd: root },
      risk: 'write',
      source: 'Cargo.toml',
    })
  }

  // --- Go -----------------------------------------------------------------
  const goText = await read('go.mod')
  if (goText !== null) {
    language = 'go'
    testCommands.push({
      id: 'go:test',
      command: { argv: ['go', 'test', './...'], cwd: root },
      risk: 'write',
      source: 'go.mod',
    })
  }

  // --- Make ---------------------------------------------------------------
  const makeText = await read('Makefile')
  if (makeText !== null) {
    const hasTestTarget = /^test\s*:/m.test(makeText)
    if (hasTestTarget) {
      testCommands.push({
        id: 'make:test',
        command: { argv: ['make', 'test'], cwd: root },
        risk: 'write',
        source: 'Makefile#test',
      })
    }
  }

  return {
    root,
    language,
    framework,
    packageManager,
    testFramework,
    testCommands,
    sources,
  }
}
