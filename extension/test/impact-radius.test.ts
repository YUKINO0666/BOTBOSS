import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { AnalysisSession } from '../src/core/analyze'
import type { GitRunner } from '../src/core/git/diff-reader'
import { analyzeImpact, ImpactAnalysisSchema } from '../src/core/impact/radius'
import type { FileReader } from '../src/core/project/detector'

/**
 * The Impact Analyzer (E3-T3b).
 *
 * > **a radius computed from the wrong file, or from the model instead of
 * > from the code, goes red too**
 *
 * **The radius is the product's first differentiator**, and every claim this
 * file makes about it has to be able to fail:
 *
 * - **The radius follows the imports** — and the path to each file is kept,
 *   because a path is what a risk hypothesis points at.
 * - **The radius comes from the changed file**, and from no other: two
 *   changed files with different imports get different radii.
 * - **A radius that was not computed says so.** A file in a language the
 *   analyzer has no extractor for, and a file that is not in the working
 *   tree, both get no radius — and **an empty radius would be a claim that
 *   the change reaches nothing**, which is not what either of them says.
 * - **An edge that leads nowhere is recorded, not dropped.** An external
 *   import and an unresolved import are both in the record, with what they
 *   turned out to be.
 * - **The analyzer reads code, not words.** No model is anywhere near it,
 *   and the files say so.
 */

/** The root every test pretends the project lives at. */
const ROOT = '/workspace/project'

/** A reader over a map of files, as the detector's seam is used. */
function readerFor(files: Record<string, string>): FileReader {
  return async (file) => files[file] ?? null
}

/**
 * A git that reports the given files as changed.
 *
 * **The three calls git makes, answered the way git makes them** — the file
 * list, the line counts, and the changed lines.
 */
function gitWith(paths: readonly string[]): GitRunner {
  return async (args) => {
    const question = args.join(' ')
    if (question.includes('--name-status')) {
      return { code: 0, stdout: paths.map((file) => `M\0${file}\0`).join(''), stderr: '' }
    }
    if (question.includes('--numstat')) {
      return { code: 0, stdout: paths.map((file) => `1\t0\t${file}\0`).join(''), stderr: '' }
    }
    return {
      code: 0,
      stdout: paths.map((file) => `+++ b/${file}\n+import { x } from './x'`).join('\n'),
      stderr: '',
    }
  }
}

/** The paths in a radius. */
function radiusOf(
  analysis: { changed: readonly { path: string; radius: readonly { path: string }[] }[] },
  path: string,
): string[] {
  const found = analysis.changed.find((entry) => entry.path === path)
  return (found?.radius ?? []).map((entry) => entry.path)
}

describe('the radius follows the imports', () => {
  const files = {
    [`${ROOT}/src/a.ts`]: "import { b } from './b'\n",
    [`${ROOT}/src/b.ts`]: "import { c } from './c'\n",
    [`${ROOT}/src/c.ts`]: 'export const c = 1\n',
  }

  it('reaches the files the change reaches', async () => {
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
    })
    expect(radiusOf(analysis, 'src/a.ts')).toEqual(['src/b.ts', 'src/c.ts'])
  })

  it('keeps the path to each file it reaches', async () => {
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
    })
    const reached = analysis.changed[0]?.radius ?? []
    expect(reached.map((entry) => entry.via)).toEqual([
      ['src/a.ts', 'src/b.ts'],
      ['src/a.ts', 'src/b.ts', 'src/c.ts'],
    ])
  })

  it('records the edges it followed', async () => {
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
    })
    expect(analysis.edges.map((edge) => `${edge.from} -> ${edge.to}`)).toEqual([
      'src/a.ts -> src/b.ts',
      'src/b.ts -> src/c.ts',
    ])
  })

  it('records the files it read', async () => {
    // **The list of files read is evidence, not a claim** — a reader can see
    // exactly what the radius was computed from.
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
    })
    expect(analysis.read).toEqual(['src/a.ts', 'src/b.ts', 'src/c.ts'])
  })

  it('computes the radius of each changed file from that file', async () => {
    // **The wrong file would give one answer for both.** This is the guard
    // for "a radius computed from the wrong file".
    const twoFiles = {
      ...files,
      [`${ROOT}/src/other.ts`]: "import { c } from './c'\n",
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts', 'src/other.ts'],
      readFile: readerFor(twoFiles),
    })
    expect(radiusOf(analysis, 'src/a.ts')).toEqual(['src/b.ts', 'src/c.ts'])
    expect(radiusOf(analysis, 'src/other.ts')).toEqual(['src/c.ts'])
  })

  it('says the same thing every time it is asked', async () => {
    const first = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
    })
    const second = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
    })
    expect(JSON.stringify(second)).toBe(JSON.stringify(first))
  })
})

describe('a radius that was not computed says so', () => {
  it('does not compute one for a language it has no extractor for', async () => {
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['cmd/main.go'],
      readFile: readerFor({}),
    })
    const changed = analysis.changed[0]
    expect(changed?.computed).toBe(false)
    expect(changed?.radius).toEqual([])
    expect(changed?.reason).toContain('not computed')
  })

  it('does not compute one for a file that is not there', async () => {
    // **A deletion is the case where a radius matters most**, and the
    // analyzer cannot read the imports of a file that is gone. It says so
    // rather than reporting an empty radius.
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/gone.ts'],
      readFile: readerFor({}),
    })
    const changed = analysis.changed[0]
    expect(changed?.computed).toBe(false)
    expect(changed?.radius).toEqual([])
    expect(changed?.reason).toContain('working tree')
  })

  it('does not give a deleted file the reading of another one', async () => {
    // **A file that is gone is not a file that reaches nothing** — and it is
    // not another file's imports either. The walk is per changed file, and so
    // is the check that says whether the file is there at all.
    const files = {
      [`${ROOT}/src/a.ts`]: "import { b } from './b'\n",
      [`${ROOT}/src/b.ts`]: 'export const b = 1\n',
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts', 'src/gone.ts'],
      readFile: readerFor(files),
    })
    const gone = analysis.changed.find((entry) => entry.path === 'src/gone.ts')
    expect(gone?.computed).toBe(false)
    expect(gone?.reason).toContain('working tree')
  })

  it('computes one, and an empty one, for a file that imports nothing', async () => {
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/plain.ts'],
      readFile: readerFor({ [`${ROOT}/src/plain.ts`]: 'export const x = 1\n' }),
    })
    const changed = analysis.changed[0]
    expect(changed?.computed).toBe(true)
    expect(changed?.radius).toEqual([])
    // **An empty radius that was computed has no reason** — it is the whole
    // answer, not a gap in one.
    expect(changed?.reason).toBeNull()
  })
})

describe('an edge that leads nowhere is recorded', () => {
  it('says that an import of a package is outside the project', async () => {
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor({ [`${ROOT}/src/a.ts`]: "import { thing } from 'react'\n" }),
    })
    expect(analysis.edges).toEqual([
      { from: 'src/a.ts', specifier: 'react', to: null, kind: 'external', reason: null },
    ])
    expect(radiusOf(analysis, 'src/a.ts')).toEqual([])
  })

  it('says that an import of nothing in the project could not be resolved', async () => {
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor({ [`${ROOT}/src/a.ts`]: "import { x } from './missing'\n" }),
    })
    expect(analysis.edges).toEqual([
      {
        from: 'src/a.ts',
        specifier: './missing',
        to: null,
        kind: 'unresolved',
        reason: 'no file in the project answers the import "./missing"',
      },
    ])
    expect(radiusOf(analysis, 'src/a.ts')).toEqual([])
  })

  it('does not put the changed file in its own radius when the imports cycle', async () => {
    const files = {
      [`${ROOT}/src/a.ts`]: "import { b } from './b'\n",
      [`${ROOT}/src/b.ts`]: "import { a } from './a'\n",
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
    })
    expect(radiusOf(analysis, 'src/a.ts')).toEqual(['src/b.ts'])
    // **The cycle is still in the record** — the edge is there, it is just
    // not a place the radius goes twice.
    expect(analysis.edges.map((edge) => `${edge.from} -> ${edge.to}`)).toEqual([
      'src/a.ts -> src/b.ts',
      'src/b.ts -> src/a.ts',
    ])
  })

  it('refuses an import that points outside the project', async () => {
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor({ [`${ROOT}/src/a.ts`]: "import { x } from '../../outside'\n" }),
    })
    expect(analysis.edges).toEqual([
      {
        from: 'src/a.ts',
        specifier: '../../outside',
        to: null,
        kind: 'unresolved',
        // **The reason says which thing happened** — the import walked out of
        // the project, which is not the same as "nothing answered it".
        reason: 'the import points outside the project',
      },
    ])
  })
})

describe('the file an import names', () => {
  it('is the file beside it', async () => {
    const files = {
      [`${ROOT}/src/a.ts`]: "import { price } from './price'\n",
      [`${ROOT}/src/price.ts`]: 'export const price = 1\n',
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
    })
    expect(radiusOf(analysis, 'src/a.ts')).toEqual(['src/price.ts'])
  })

  it('is the index file, when there is one', async () => {
    const files = {
      [`${ROOT}/src/a.ts`]: "import { price } from './price'\n",
      [`${ROOT}/src/price/index.ts`]: 'export const price = 1\n',
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
    })
    expect(radiusOf(analysis, 'src/a.ts')).toEqual(['src/price/index.ts'])
  })

  it('is the TypeScript file, even when the import wrote ".js"', async () => {
    // **This is TypeScript's own convention**, and a project that follows it
    // writes `./price.js` for a file called `price.ts`.
    const files = {
      [`${ROOT}/src/a.ts`]: "import { price } from './price.js'\n",
      [`${ROOT}/src/price.ts`]: 'export const price = 1\n',
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
    })
    expect(radiusOf(analysis, 'src/a.ts')).toEqual(['src/price.ts'])
  })
})

describe('the project’s own configuration is read', () => {
  it('follows an alias the project declared', async () => {
    const files = {
      [`${ROOT}/tsconfig.json`]: JSON.stringify({
        compilerOptions: { baseUrl: '.', paths: { '@app/*': ['src/app/*'] } },
      }),
      [`${ROOT}/src/app/a.ts`]: "import { b } from '@app/b'\n",
      [`${ROOT}/src/app/b.ts`]: 'export const b = 1\n',
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/app/a.ts'],
      readFile: readerFor(files),
    })
    expect(radiusOf(analysis, 'src/app/a.ts')).toEqual(['src/app/b.ts'])
  })

  it('reads a configuration that holds comments', async () => {
    const files = {
      [`${ROOT}/tsconfig.json`]: '{\n  // the aliases\n  "compilerOptions": { "baseUrl": "." },\n}\n',
      [`${ROOT}/src/a.ts`]: 'export const a = 1\n',
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
    })
    expect(analysis.problems).toEqual([])
  })

  it('says so when the configuration cannot be read', async () => {
    const files = {
      [`${ROOT}/tsconfig.json`]: '{ this is not json',
      [`${ROOT}/src/a.ts`]: 'export const a = 1\n',
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
    })
    expect(analysis.problems).toHaveLength(1)
    expect(analysis.problems[0]).toContain('tsconfig.json')
  })
})

describe('the Python radius', () => {
  it('follows an import of the file’s own package', async () => {
    const files = {
      [`${ROOT}/pkg/__init__.py`]: '',
      [`${ROOT}/pkg/mod.py`]: 'from . import helper\n',
      [`${ROOT}/pkg/helper.py`]: 'x = 1\n',
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['pkg/mod.py'],
      readFile: readerFor(files),
    })
    expect(radiusOf(analysis, 'pkg/mod.py')).toEqual(['pkg/__init__.py', 'pkg/helper.py'])
  })

  it('follows an import of a module in the project', async () => {
    const files = {
      [`${ROOT}/app.py`]: 'from pkg.mod import thing\n',
      [`${ROOT}/pkg/__init__.py`]: '',
      [`${ROOT}/pkg/mod.py`]: 'thing = 1\n',
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['app.py'],
      readFile: readerFor(files),
    })
    expect(radiusOf(analysis, 'app.py')).toEqual(['pkg/mod.py'])
  })

  it('follows an import of the package one above', async () => {
    // **Two dots mean one directory above** — and the file that answers is
    // the package up there, not the one the file is sitting in.
    const files = {
      [`${ROOT}/pkg/__init__.py`]: '',
      [`${ROOT}/pkg/sub/__init__.py`]: '',
      [`${ROOT}/pkg/sub/mod.py`]: 'from .. import helper\n',
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['pkg/sub/mod.py'],
      readFile: readerFor(files),
    })
    expect(radiusOf(analysis, 'pkg/sub/mod.py')).toEqual(['pkg/__init__.py'])
  })
})

describe('the walk is bounded, and says so', () => {
  it('stops at the bound and says the change may reach further', async () => {
    const files = {
      [`${ROOT}/src/a.ts`]: "import { b } from './b'\n",
      [`${ROOT}/src/b.ts`]: "import { c } from './c'\n",
      [`${ROOT}/src/c.ts`]: 'export const c = 1\n',
    }
    const analysis = await analyzeImpact({
      root: ROOT,
      changed: ['src/a.ts'],
      readFile: readerFor(files),
      limits: { maxFiles: 1 },
    })
    const changed = analysis.changed[0]
    expect(radiusOf(analysis, 'src/a.ts')).toEqual(['src/b.ts'])
    expect(changed?.reason).toContain('further')
  })
})

describe('the analysis carries the radius', () => {
  it('computes it from the diff that was read', async () => {
    // **The radius is part of the product's answer, not a side experiment.**
    // The analysis says what changed, and the radius says what that change
    // reaches — **from the very same changed files**.
    const files = {
      [`${ROOT}/src/a.ts`]: "import { price } from './price'\n",
      [`${ROOT}/src/price.ts`]: 'export const price = 1\n',
    }
    const session = new AnalysisSession()
    const analysis = await session.analyze({
      cwd: ROOT,
      readFile: readerFor(files),
      git: gitWith(['src/a.ts']),
    })
    expect(analysis.impact.changed.map((entry) => entry.path)).toEqual(['src/a.ts'])
    expect(radiusOf(analysis.impact, 'src/a.ts')).toEqual(['src/price.ts'])
  })
})

describe('the analyzer reads code, not words', () => {
  it('has no model anywhere near it', () => {
    // **The radius is computed by pure code** (D-067 §5): a model may
    // *explain* it in E3-T3, and it may never invent it. There is nothing
    // here it could invent it with.
    const here = fileURLToPath(new URL('.', import.meta.url))
    const sources = ['../src/core/impact/import-edges.ts', '../src/core/impact/resolve.ts', '../src/core/impact/radius.ts'].map(
      (file) => readFileSync(`${here}${file}`, 'utf-8'),
    )
    for (const source of sources) {
      expect(source).not.toMatch(/^\s*import\s+.*(@\/llm|anthropic)/m)
    }
  })

  it('hands back a result of the shape it promises', () => {
    // **The schema is applied, not written down** (D-064) — and a schema
    // that accepted anything would not be a schema.
    const parsed = ImpactAnalysisSchema.safeParse({
      changed: [],
      edges: [],
      read: [],
      problems: [],
    })
    expect(parsed.success).toBe(true)
    const extra = ImpactAnalysisSchema.safeParse({
      changed: [],
      edges: [],
      read: [],
      problems: [],
      somethingElse: true,
    })
    expect(extra.success).toBe(false)
  })
})
