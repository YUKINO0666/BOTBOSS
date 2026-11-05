import { describe, expect, it } from 'vitest'

import { detectProject, type FileReader } from '../src/core/project/detector'
import { digestOfScript } from '../src/core/planning/script-binding'

/**
 * The project detector (E1-T3).
 *
 * > language, framework, package manager, test framework, and **the project's
 * > own test commands**, read from the project's own files — **no guessing:
 * > a command the project did not declare is not offered**
 *
 * **"Declared" means declared.** The detector reads files through a seam, so
 * the test hands it a map of files rather than a disk, and every command it
 * offers can be traced to the file it came from.
 *
 * ## The binding is read **where the declaration was read** (E3-T8)
 *
 * The script's own text is right there, in the file the declaration came
 * from — so the digest is of that text and of nothing else. **And a command
 * the project declared another way runs no script of its own**, so it is
 * bound by the argv alone.
 *
 * ## Rule 9
 *
 * The refusals are the interesting half, and each one has a case that must
 * fail: **a script the extension cannot read** (`dev`, `build`, `deploy`) is
 * **not offered**, and a project with **no test command at all** offers
 * nothing.
 */

/** A reader over a map of files. */
function reader(files: Record<string, string>): FileReader {
  return async (file) => files[file] ?? null
}

/** The detector, over a map of files. */
async function detect(files: Record<string, string>, root = '/workspace/project') {
  return detectProject({ root, readFile: reader(files) })
}

/** The package.json of a Node project. */
function packageJson(scripts: Record<string, string>, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ name: 'sample', version: '1.0.0', scripts, ...extra })
}

describe('a Node project', () => {
  it('offers the test script the project declared', async () => {
    const project = await detect({
      '/workspace/project/package.json': packageJson({ test: 'vitest run' }),
    })
    expect(project.language).toBe('javascript')
    expect(project.testCommands).toHaveLength(1)
    expect(project.testCommands[0]?.command.argv).toEqual(['npm', 'test'])
    expect(project.testCommands[0]?.source).toBe('package.json#scripts.test')
    expect(project.testCommands[0]?.risk).toBe('write')
  })

  it('uses the package manager the project declared', async () => {
    const project = await detect({
      '/workspace/project/package.json': packageJson(
        { test: 'vitest run' },
        { packageManager: 'pnpm@9.1.0' },
      ),
    })
    expect(project.packageManager).toBe('pnpm')
    expect(project.testCommands[0]?.command.argv).toEqual(['pnpm', 'test'])
  })

  it('uses yarn when the project declared yarn', async () => {
    const project = await detect({
      '/workspace/project/package.json': packageJson(
        { test: 'vitest run' },
        { packageManager: 'yarn@4.1.0' },
      ),
    })
    expect(project.testCommands[0]?.command.argv).toEqual(['yarn', 'test'])
  })

  it('offers another script by its own name', async () => {
    const project = await detect({
      '/workspace/project/package.json': packageJson({
        test: 'vitest run',
        'test:e2e': 'playwright test',
      }),
    })
    const commands = project.testCommands.map((entry) => entry.command.argv.join(' '))
    expect(commands).toContain('npm run test:e2e')
  })

  it('does not offer a script it cannot read', async () => {
    const project = await detect({
      '/workspace/project/package.json': packageJson({
        dev: 'next dev',
        build: 'next build',
        deploy: 'fly deploy',
        test: 'vitest run',
      }),
    })
    const commands = project.testCommands.map((entry) => entry.command.argv.join(' '))
    expect(commands).toEqual(['npm test'])
  })

  it('reads the framework and the test framework from the dependencies', async () => {
    const project = await detect({
      '/workspace/project/package.json': packageJson(
        { test: 'vitest run' },
        { dependencies: { next: '16.0.0' }, devDependencies: { vitest: '5.0.0' } },
      ),
    })
    expect(project.framework).toBe('next')
    expect(project.testFramework).toBe('vitest')
  })

  it('offers the framework\'s own command when the project has the framework and no script', async () => {
    const project = await detect({
      '/workspace/project/package.json': packageJson(
        {},
        { devDependencies: { vitest: '5.0.0' } },
      ),
    })
    expect(project.testCommands.map((entry) => entry.command.argv.join(' '))).toEqual(['vitest run'])
  })
})

describe('the other ecosystems', () => {
  it('reads pytest out of pytest.ini', async () => {
    const project = await detect({ '/workspace/project/pytest.ini': '[pytest]\n' })
    expect(project.language).toBe('python')
    expect(project.testCommands[0]?.command.argv).toEqual(['pytest'])
    expect(project.testCommands[0]?.source).toBe('pytest.ini')
  })

  it('reads cargo test out of Cargo.toml', async () => {
    const project = await detect({ '/workspace/project/Cargo.toml': '[package]\nname = "x"\n' })
    expect(project.language).toBe('rust')
    expect(project.testCommands[0]?.command.argv).toEqual(['cargo', 'test'])
  })

  it('reads go test out of go.mod', async () => {
    const project = await detect({ '/workspace/project/go.mod': 'module example.com/x\n' })
    expect(project.language).toBe('go')
    expect(project.testCommands[0]?.command.argv).toEqual(['go', 'test', './...'])
  })

  it('reads make test out of a Makefile with a test target', async () => {
    const project = await detect({ '/workspace/project/Makefile': 'test:\n\tgo test ./...\n' })
    expect(project.testCommands[0]?.command.argv).toEqual(['make', 'test'])
  })

  it('offers nothing from a Makefile without a test target', async () => {
    const project = await detect({ '/workspace/project/Makefile': 'build:\n\tgo build ./...\n' })
    expect(project.testCommands).toHaveLength(0)
  })
})

describe('the detector reads only what is there', () => {
  it('offers nothing in an empty project', async () => {
    const project = await detect({})
    expect(project.testCommands).toHaveLength(0)
    expect(project.sources).toHaveLength(0)
    expect(project.language).toBeNull()
  })

  it('records the files it read', async () => {
    const project = await detect({
      '/workspace/project/package.json': packageJson({ test: 'vitest run' }),
      '/workspace/project/Makefile': 'test:\n\techo hi\n',
    })
    expect(project.sources).toContain('package.json')
    expect(project.sources).toContain('Makefile')
  })

  it('does not fall over a package.json that is not JSON', async () => {
    const project = await detect({ '/workspace/project/package.json': '{ not json' })
    expect(project.testCommands).toHaveLength(0)
  })

  it('runs every command in the root the project was found in', async () => {
    const project = await detect(
      { '/somewhere/else/package.json': packageJson({ test: 'vitest run' }) },
      '/somewhere/else',
    )
    expect(project.testCommands[0]?.command.cwd).toBe('/somewhere/else')
  })
})

/**
 * **The binding is read where the declaration was read** (E3-T8).
 *
 * The script's text is in the file the declaration came from, so the digest
 * is of **that text** — and a command the project declared another way runs
 * **no script of its own**, so it is bound by the argv alone.
 */
describe('the binding is read where the declaration was read', () => {
  it('binds an npm script to its own text', async () => {
    const project = await detect({
      '/workspace/project/package.json': packageJson({ test: 'vitest run' }),
    })
    expect(project.testCommands[0]?.binding).toEqual({
      kind: 'script',
      file: 'package.json',
      name: 'test',
      digest: digestOfScript({ file: 'package.json', name: 'test' }, 'vitest run'),
    })
  })

  it('binds another script to its own text, under its own name', async () => {
    const project = await detect({
      '/workspace/project/package.json': packageJson({
        test: 'vitest run',
        'test:e2e': 'playwright test',
      }),
    })
    const e2e = project.testCommands.find(
      (entry) => entry.command.argv.join(' ') === 'npm run test:e2e',
    )
    expect(e2e?.binding).toEqual({
      kind: 'script',
      file: 'package.json',
      name: 'test:e2e',
      digest: digestOfScript({ file: 'package.json', name: 'test:e2e' }, 'playwright test'),
    })
  })

  it('binds a Makefile target to its own recipe', async () => {
    const project = await detect({
      '/workspace/project/Makefile': 'test:\n\tgo test ./...\n',
    })
    const binding = project.testCommands[0]?.binding
    expect(binding?.kind).toBe('script')
    if (binding?.kind !== 'script') return
    expect(binding.file).toBe('Makefile')
    expect(binding.name).toBe('test')
    // **The recipe, and not the whole file.**
    expect(binding.digest).toBe(
      digestOfScript({ file: 'Makefile', name: 'test' }, 'test:\n\tgo test ./...'),
    )
  })

  it('binds a tool-declared command by its argv alone', async () => {
    // **The project declared the tool, not a script of its own.**
    const project = await detect({
      '/workspace/project/package.json': packageJson(
        {},
        { devDependencies: { vitest: '5.0.0' } },
      ),
    })
    expect(project.testCommands[0]?.binding).toEqual({ kind: 'argv' })
  })

  it('binds pytest, cargo and go by their argv alone', async () => {
    const projects: readonly (readonly [string, string])[] = [
      ['/workspace/project/pytest.ini', '[pytest]\n'],
      ['/workspace/project/Cargo.toml', '[package]\nname = "x"\n'],
      ['/workspace/project/go.mod', 'module example.com/x\n'],
    ]
    for (const [file, text] of projects) {
      const project = await detect({ [file]: text })
      expect(project.testCommands[0]?.binding, file).toEqual({ kind: 'argv' })
    }
  })
})
