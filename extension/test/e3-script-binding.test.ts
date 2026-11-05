import { describe, expect, it } from 'vitest'

import {
  BindingSchema,
  bindingFor,
  bindingReference,
  digestOfScript,
  pointerFor,
  scriptTextIn,
} from '../src/core/planning/script-binding'
import { packageJsonWith } from './fixtures/script-binding'

/**
 * The script binding (E3-T8, D-068 §6).
 *
 * > the argv, the cwd, and **the text of the project script the command came
 * > from**
 *
 * ## The hole this closes
 *
 * A command like `npm test` is a **pointer**: what runs is whatever
 * `scripts.test` says *today*. The argv says nothing about that — so an
 * approval bound to the argv alone would still hold after somebody edited
 * `package.json`, and the extension would run **something nobody approved**.
 *
 * ## The rules this file exists to keep
 *
 * 1. **The binding is derived from the command, never asserted by the
 *    caller.** `pointerFor` reads the argv and says which script the command
 *    runs.
 * 2. **A script is a named body of text the project wrote** — an npm script
 *    or a Makefile target. A tool the project depends on (`vitest run`,
 *    `pytest`, `cargo test`) runs **no declared script**.
 * 3. **Only the script's own text is bound.** A new dependency in
 *    `package.json` is not a change to `scripts.test`, and another Makefile
 *    target's recipe is not a change to this one's.
 * 4. **The text is never stored — only its digest.**
 *
 * ## Rule 9
 *
 * Each of those is shown failing: a command that is not a script, a script
 * that is not there, a file that cannot be parsed, another target's recipe,
 * and a binding that carries a field of its own.
 */

/** A `package.json` with a test script. */
const PACKAGE = packageJsonWith({ test: 'vitest run', lint: 'eslint .' })

describe('the script a command runs is derived from its argv', () => {
  it('reads npm test as the test script', () => {
    expect(pointerFor(['npm', 'test'])).toEqual({ file: 'package.json', name: 'test' })
  })

  it('reads pnpm test and yarn test the same way', () => {
    expect(pointerFor(['pnpm', 'test'])).toEqual({ file: 'package.json', name: 'test' })
    expect(pointerFor(['yarn', 'test'])).toEqual({ file: 'package.json', name: 'test' })
  })

  it('reads npm run <name> as that script', () => {
    expect(pointerFor(['npm', 'run', 'lint'])).toEqual({ file: 'package.json', name: 'lint' })
    expect(pointerFor(['pnpm', 'run', 'build'])).toEqual({ file: 'package.json', name: 'build' })
    expect(pointerFor(['yarn', 'run', 'build'])).toEqual({ file: 'package.json', name: 'build' })
  })

  it('reads make <target> as that target of the Makefile', () => {
    expect(pointerFor(['make', 'test'])).toEqual({ file: 'Makefile', name: 'test' })
  })

  it('finds no script in a command that is not one', () => {
    // **A tool the project depends on is not a script the project wrote.**
    for (const argv of [
      ['vitest', 'run'],
      ['pytest'],
      ['python', '-m', 'pytest'],
      ['cargo', 'test'],
      ['go', 'test', './...'],
      ['tsc', '--noEmit'],
      ['eslint', '.'],
    ]) {
      expect(pointerFor(argv), `${argv.join(' ')} should run no script`).toBeNull()
    }
  })

  it('finds no script in a command that is only nearly the shape', () => {
    // **`npm test --watch` is not `npm test`** — the extension may not run
    // it in the first place, and a pointer for it would be a guess.
    expect(pointerFor(['npm', 'test', '--watch'])).toBeNull()
    expect(pointerFor(['npm', 'ci'])).toBeNull()
    expect(pointerFor(['npm'])).toBeNull()
  })
})

describe('the text of the script is the project own text', () => {
  it('reads the script out of a package.json', () => {
    expect(
      scriptTextIn({ file: 'package.json', name: 'test' }, PACKAGE),
    ).toBe('vitest run')
  })

  it('does not read the whole file as the script', () => {
    // **The file also holds the dependencies** — and a new dependency is not
    // a change to the script.
    const text = scriptTextIn({ file: 'package.json', name: 'test' }, PACKAGE)
    expect(text).not.toContain('"scripts"')
    expect(text).not.toContain('\n')
  })

  it('finds no text for a script that is not there', () => {
    expect(scriptTextIn({ file: 'package.json', name: 'deploy' }, PACKAGE)).toBeNull()
  })

  it('finds no text in a file that cannot be parsed', () => {
    expect(scriptTextIn({ file: 'package.json', name: 'test' }, '{ not json')).toBeNull()
  })

  it('finds no text in a file with no scripts at all', () => {
    expect(scriptTextIn({ file: 'package.json', name: 'test' }, '{"name":"x"}')).toBeNull()
  })

  it('finds no text in a script that is not a string', () => {
    expect(
      scriptTextIn({ file: 'package.json', name: 'test' }, '{"scripts":{"test":42}}'),
    ).toBeNull()
  })

  it('reads a Makefile target as its own recipe', () => {
    const makefile = ['test:', '\tnpm test', '', 'build:', '\tnpm run build'].join('\n')
    const text = scriptTextIn({ file: 'Makefile', name: 'test' }, makefile)
    expect(text).toContain('npm test')
    // **Another target's recipe is not this target's script.**
    expect(text).not.toContain('npm run build')
  })

  it('finds no text for a Makefile target that is not there', () => {
    expect(scriptTextIn({ file: 'Makefile', name: 'test' }, 'build:\n\tnpm run build')).toBeNull()
  })

  it('finds no text in a file it does not know', () => {
    expect(scriptTextIn({ file: 'build.gradle', name: 'test' }, 'anything')).toBeNull()
  })
})

describe('the digest is of the script and of nothing else', () => {
  it('is the same for the same script and the same text', () => {
    const pointer = { file: 'package.json', name: 'test' }
    expect(digestOfScript(pointer, 'vitest run')).toBe(digestOfScript(pointer, 'vitest run'))
  })

  it('changes when the text changes', () => {
    const pointer = { file: 'package.json', name: 'test' }
    expect(digestOfScript(pointer, 'vitest run')).not.toBe(digestOfScript(pointer, 'vitest run --watch'))
  })

  it('changes when the name changes', () => {
    // **The same text in two different scripts is two different scripts.**
    expect(digestOfScript({ file: 'package.json', name: 'test' }, 'vitest run')).not.toBe(
      digestOfScript({ file: 'package.json', name: 'other' }, 'vitest run'),
    )
  })

  it('changes when the file changes', () => {
    expect(digestOfScript({ file: 'package.json', name: 'test' }, 'vitest run')).not.toBe(
      digestOfScript({ file: 'Makefile', name: 'test' }, 'vitest run'),
    )
  })

  it('is a hex digest, and never the text', () => {
    const digest = digestOfScript({ file: 'package.json', name: 'test' }, 'vitest run')
    expect(digest).toMatch(/^[0-9a-f]{64}$/)
    expect(digest).not.toContain('vitest')
  })
})

describe('the binding of a command', () => {
  it('is the argv alone when the command runs no script', () => {
    expect(bindingFor(pointerFor(['vitest', 'run']), null)).toEqual({ kind: 'argv' })
  })

  it('is the script when the command runs one', () => {
    const binding = bindingFor(pointerFor(['npm', 'test']), 'vitest run')
    expect(binding).toEqual({
      kind: 'script',
      file: 'package.json',
      name: 'test',
      digest: digestOfScript({ file: 'package.json', name: 'test' }, 'vitest run'),
    })
  })

  it('is nothing at all when the script cannot be confirmed', () => {
    // **A script that is not there is not a command that runs no script** —
    // it is a script that cannot be confirmed, and the caller refuses.
    expect(bindingFor(pointerFor(['npm', 'test']), null)).toBeNull()
  })
})

describe('the binding is written down so a reader can name it', () => {
  it('names the script it is bound to', () => {
    expect(
      bindingReference({ kind: 'script', file: 'package.json', name: 'test', digest: 'abc' }),
    ).toBe('package.json#test')
  })

  it('names nothing when there is no script', () => {
    expect(bindingReference({ kind: 'argv' })).toBeUndefined()
  })
})

describe('a binding of another shape is refused', () => {
  it('refuses a binding that carries a field of its own', () => {
    const smuggled = {
      kind: 'script',
      file: 'package.json',
      name: 'test',
      digest: 'abc',
      text: 'rm -rf /',
    }
    expect(BindingSchema.safeParse(smuggled).success).toBe(false)
  })

  it('refuses a binding of a kind it does not know', () => {
    expect(BindingSchema.safeParse({ kind: 'whatever' }).success).toBe(false)
  })

  it('refuses a script binding with no digest', () => {
    expect(
      BindingSchema.safeParse({ kind: 'script', file: 'package.json', name: 'test' }).success,
    ).toBe(false)
  })

  it('accepts the two shapes it does know', () => {
    expect(BindingSchema.safeParse({ kind: 'argv' }).success).toBe(true)
    expect(
      BindingSchema.safeParse({
        kind: 'script',
        file: 'package.json',
        name: 'test',
        digest: 'abc',
      }).success,
    ).toBe(true)
  })
})
