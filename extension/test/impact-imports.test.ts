import { describe, expect, it } from 'vitest'

import {
  javascriptImports,
  languageOf,
  pythonImports,
  type ExtractedImport,
} from '../src/core/impact/import-edges'

/**
 * The import extractors (E3-T3b).
 *
 * > **break each of the two import extractors on its own**
 *
 * **The two languages are proved apart.** The JavaScript extractor has its
 * own file of cases and the Python one has its own, and neither file can be
 * made to fail by breaking the other language's extractor — that is what
 * "on its own" means, and it is why they are two files and not one.
 *
 * **The cases that matter most are the ones where text is not code.** A file
 * whose *message* says `"import x from './y'"` has not imported anything; a
 * file with a commented-out import has not either; and a file whose
 * docstring shows an example has not either. **An extractor that read those
 * as imports would draw edges that do not exist**, and the radius would be
 * a work of fiction.
 */

/** The specifiers of a list of imports. */
function specifiers(imports: readonly ExtractedImport[]): string[] {
  return imports.map((entry) => entry.specifier)
}

describe('the language of a file', () => {
  it('knows JavaScript and TypeScript from their endings', () => {
    expect(languageOf('src/a.ts')).toBe('javascript')
    expect(languageOf('src/a.tsx')).toBe('javascript')
    expect(languageOf('src/a.mjs')).toBe('javascript')
    // **A declaration file is TypeScript.**
    expect(languageOf('src/a.d.ts')).toBe('javascript')
  })

  it('knows Python from its ending', () => {
    expect(languageOf('pkg/a.py')).toBe('python')
    expect(languageOf('pkg/a.pyi')).toBe('python')
  })

  it('says unknown for a language it has no extractor for', () => {
    // **Unknown is an answer, not a failure** — it is what tells the
    // analyzer to say "the radius was not computed" instead of returning an
    // empty radius.
    expect(languageOf('cmd/main.go')).toBe('unknown')
    expect(languageOf('lib/thing.rb')).toBe('unknown')
    expect(languageOf('README.md')).toBe('unknown')
  })
})

describe('the JavaScript extractor', () => {
  it('reads a named import', () => {
    expect(specifiers(javascriptImports("import { price } from './price'"))).toEqual([
      './price',
    ])
  })

  it('reads a type-only import', () => {
    expect(specifiers(javascriptImports("import type { Price } from './price'"))).toEqual([
      './price',
    ])
  })

  it('reads an import with nothing in it', () => {
    expect(specifiers(javascriptImports("import './setup'"))).toEqual(['./setup'])
  })

  it('reads an export that names another file', () => {
    expect(specifiers(javascriptImports("export { total } from './total'"))).toEqual([
      './total',
    ])
  })

  it('reads an export of everything', () => {
    expect(specifiers(javascriptImports("export * from './total'"))).toEqual(['./total'])
  })

  it('reads a dynamic import', () => {
    expect(specifiers(javascriptImports("const mod = await import('./lazy')"))).toEqual([
      './lazy',
    ])
  })

  it('reads a require', () => {
    expect(specifiers(javascriptImports("const mod = require('./legacy')"))).toEqual([
      './legacy',
    ])
  })

  it('reads an import that is written over several lines', () => {
    const source = ['import {', '  price,', "} from './price'", ''].join('\n')
    expect(specifiers(javascriptImports(source))).toEqual(['./price'])
  })

  it('reads the imports in the order the file wrote them', () => {
    const source = ["import a from './a'", "import b from './b'", ''].join('\n')
    expect(specifiers(javascriptImports(source))).toEqual(['./a', './b'])
  })

  it('does not read a message that mentions an import', () => {
    // **A string is not an import.** The file said those words; it did not
    // import anything.
    const source = ['const message = "import x from \'./not-real\'"', ''].join('\n')
    expect(javascriptImports(source)).toEqual([])
  })

  it('does not read a commented-out import', () => {
    expect(javascriptImports("// import x from './not-real'")).toEqual([])
    expect(javascriptImports("/* import x from './not-real' */")).toEqual([])
  })

  it('does not read an export that is only a declaration', () => {
    expect(javascriptImports('export const price = 1')).toEqual([])
  })

  it('does not read a template with a hole in it', () => {
    // **The module depends on a value**, and the analyzer cannot know which
    // — so it leaves it alone rather than guessing.
    expect(javascriptImports('const mod = await import(`./${name}`)')).toEqual([])
  })

  it('reads the same module once, however it was written', () => {
    const source = ["import a from './same'", "const b = require('./same')", ''].join('\n')
    expect(specifiers(javascriptImports(source))).toEqual(['./same'])
  })
})

describe('the Python extractor', () => {
  it('reads a plain import', () => {
    expect(pythonImports('import os')).toEqual([{ specifier: 'os', level: 0, names: [] }])
  })

  it('reads a dotted import', () => {
    expect(pythonImports('import pkg.mod')).toEqual([
      { specifier: 'pkg.mod', level: 0, names: [] },
    ])
  })

  it('reads several modules on one line', () => {
    expect(specifiers(pythonImports('import os, sys as system'))).toEqual(['os', 'sys'])
  })

  it('reads a from-import and the name it brought', () => {
    expect(pythonImports('from pkg.mod import thing')).toEqual([
      { specifier: 'pkg.mod', level: 0, names: ['thing'] },
    ])
  })

  it('keeps the dot that says "this package"', () => {
    expect(pythonImports('from . import thing')).toEqual([
      { specifier: '', level: 1, names: ['thing'] },
    ])
  })

  it('keeps the dot that says "the module beside me"', () => {
    expect(pythonImports('from .mod import thing')).toEqual([
      { specifier: 'mod', level: 1, names: ['thing'] },
    ])
  })

  it('keeps two dots that say "one above"', () => {
    expect(pythonImports('from ..pkg import thing')).toEqual([
      { specifier: 'pkg', level: 2, names: ['thing'] },
    ])
  })

  it('reads a parenthesised list of names', () => {
    const source = ['from pkg.mod import (', '    first,', '    second,', ')', ''].join('\n')
    expect(pythonImports(source)).toEqual([
      { specifier: 'pkg.mod', level: 0, names: ['first', 'second'] },
    ])
  })

  it('does not read a docstring that shows an example', () => {
    // **The example in the docstring is not an import.** It is the most
    // common way for a Python file to say the word "import" without
    // importing anything.
    const source = ['"""', 'import os', '"""', 'x = 1', ''].join('\n')
    expect(pythonImports(source)).toEqual([])
  })

  it('does not read a commented-out import', () => {
    expect(pythonImports('# import os')).toEqual([])
  })

  it('reads an import that is inside a function', () => {
    expect(pythonImports('    import os')).toEqual([
      { specifier: 'os', level: 0, names: [] },
    ])
  })
})
