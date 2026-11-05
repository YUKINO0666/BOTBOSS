import { createHash } from 'node:crypto'

import { z } from 'zod'

/**
 * The script binding (E3-T8, D-068 §6).
 *
 * > **the argv, the cwd, and the text of the project script the command came
 * > from**
 *
 * ## The hole this closes
 *
 * The approval was bound to the **argv and the working directory** — the
 * exact command, hashed. That is enough when the command *is* the thing that
 * runs. But a command like `npm test` is a **pointer**: the thing that runs is
 * whatever `scripts.test` says today, and the argv says nothing about that.
 *
 * So a person could approve `npm test`, and before the command was spawned
 * somebody could edit `package.json` so that `scripts.test` runs something
 * else entirely. The approval would still hold — it is bound to the argv, and
 * the argv did not change — and the extension would run **something nobody
 * approved**.
 *
 * **The binding closes it.** The approval is bound to the **script's own
 * text** as well, and the text is **read again at the moment of the spawn**
 * (the executor's job, `../execution/executor.ts`): if it changed, the
 * approval no longer covers the command, and the step is refused with that
 * reason.
 *
 * ## The rule that makes it work
 *
 * **The binding is derived from the command, never asserted by the caller.**
 * `pointerFor` looks at the argv and says which script the command runs — and
 * the executor uses *that*, not the binding the caller handed in. A caller
 * that said "this command runs no script" to get a script-bound command
 * through would be caught, because the executor reads the argv itself.
 *
 * ## What is *not* a script
 *
 * A **script** is a named body of text the project wrote for a command to
 * run: an npm/pnpm/yarn `scripts` entry, or a Makefile target. A command the
 * project declared another way — `vitest run` because the project depends on
 * vitest, `pytest`, `cargo test`, `go test` — runs **no declared script**, so
 * it is bound by the argv and the working directory alone. **And the report
 * says which is which**, because a reader who does not know which commands
 * were script-bound does not know how far the approval reaches.
 *
 * **Pure.** It reads no file and spawns nothing: it is given the text of a
 * file and answers with the script's own text.
 */

/** Where a project's own script is written. */
export type ScriptPointer = {
  /** The file the script is in — `package.json` or `Makefile`. */
  readonly file: string
  /** The script's own name — `test` in `scripts.test`, or a Makefile target. */
  readonly name: string
}

/**
 * How a command is bound.
 *
 * - `argv` — the command and its working directory, and nothing else.
 * - `script` — the command, its working directory, **and the text of the
 *   project's own script** it runs.
 */
export const BindingSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('argv') }).strict(),
  z
    .object({
      kind: z.literal('script'),
      /** The file the script is in. */
      file: z.string().min(1),
      /** The script's own name. */
      name: z.string().min(1),
      /** A digest of the script's text — never the text itself. */
      digest: z.string().min(1),
    })
    .strict(),
])

/** How a command is bound. */
export type Binding = z.infer<typeof BindingSchema>

/**
 * The script a command runs — **derived from the argv**.
 *
 * **The shape is the one the command policy allows**, and only that one:
 *
 * - `npm test` / `pnpm test` / `yarn test` → the `test` script of the
 *   project's `package.json` (npm's `test` is an alias for `run test`).
 * - `npm run <name>` / `pnpm run <name>` / `yarn run <name>` → that script.
 * - `make <target>` → that target of the project's `Makefile`.
 *
 * **Anything else runs no declared script** and is bound by the argv and the
 * working directory alone.
 *
 * **The argv is matched exactly**, the same way the command policy matches
 * it: `npm test --watch` is not `npm test`, and a command that is not one of
 * these shapes is not one the extension may run in the first place.
 */
export function pointerFor(argv: readonly string[]): ScriptPointer | null {
  const program = argv[0]
  if (program === 'npm' || program === 'pnpm' || program === 'yarn') {
    if (argv.length === 2 && argv[1] === 'test') {
      return { file: 'package.json', name: 'test' }
    }
    if (argv.length === 3 && argv[1] === 'run') {
      return { file: 'package.json', name: argv[2] ?? '' }
    }
    return null
  }
  if (program === 'make' && argv.length === 2) {
    return { file: 'Makefile', name: argv[1] ?? '' }
  }
  return null
}

/**
 * The script's **own text**, out of the file it is written in.
 *
 * **For a `package.json`**, it is the entry under `scripts` — the exact
 * string the project wrote, not the whole file (which also holds the
 * dependencies, and a new dependency is not a change to the script).
 *
 * **For a `Makefile`**, it is the target's **recipe** — the target line and
 * the tab-indented lines under it. The rest of the file is not this target's
 * script, and a change to another target must not invalidate an approval of
 * this one.
 *
 * **`null` when the script is not there.** A file that cannot be parsed, a
 * script that was deleted, a target that was renamed: all of them are the
 * same answer, and the caller refuses.
 */
export function scriptTextIn(pointer: ScriptPointer, fileText: string): string | null {
  if (pointer.file === 'package.json') return packageScriptText(fileText, pointer.name)
  if (pointer.file === 'Makefile') return makeTargetText(fileText, pointer.name)
  return null
}

/** The text of a `package.json` script. */
function packageScriptText(fileText: string, name: string): string | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(fileText) as unknown
  } catch {
    return null
  }
  if (parsed === null || typeof parsed !== 'object') return null
  const scripts = (parsed as Record<string, unknown>).scripts
  if (scripts === null || typeof scripts !== 'object') return null
  const text = (scripts as Record<string, unknown>)[name]
  if (typeof text !== 'string') return null
  return text
}

/**
 * The text of a Makefile target — the target line and its recipe.
 *
 * **The recipe is the tab-indented lines under the target.** A line that is
 * not tab-indented ends the recipe, which is how make itself reads it.
 *
 * **Only tab-indented lines count.** The old `.command` syntax is not
 * supported: `.PHONY` and `.echo` look the same from here, and guessing
 * between them would put the wrong text in the digest.
 */
function makeTargetText(fileText: string, target: string): string | null {
  const lines = fileText.split(/\r?\n/)
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? ''
    const match = /^([A-Za-z0-9_.\/-]+)\s*::?(.*)$/.exec(line)
    if (match === null) continue
    if (match[1] !== target) continue

    const recipe: string[] = [line]
    for (let next = index + 1; next < lines.length; next += 1) {
      const recipeLine = lines[next] ?? ''
      if (!recipeLine.startsWith('\t')) break
      recipe.push(recipeLine)
    }
    return recipe.join('\n')
  }
  return null
}

/**
 * A digest of a script's text.
 *
 * **The file and the name are in it as well as the text**, so the same text
 * in two different scripts is two different digests — and a digest never says
 * which script it was of.
 *
 * **The text is never stored, only its digest** — the same rule the arena
 * follows for what a plan types (D-036).
 */
export function digestOfScript(pointer: ScriptPointer, text: string): string {
  const canonical = `${pointer.file}\n${pointer.name}\n${text}`
  return createHash('sha256').update(canonical).digest('hex')
}

/**
 * The binding of a command.
 *
 * **`null` when the pointer is there and the script is not** — the script was
 * deleted, or the file cannot be read. That is not a binding of "no script":
 * it is a script that cannot be confirmed, and the caller refuses.
 */
export function bindingFor(
  pointer: ScriptPointer | null,
  text: string | null,
): Binding | null {
  if (pointer === null) return { kind: 'argv' }
  if (text === null) return null
  return {
    kind: 'script',
    file: pointer.file,
    name: pointer.name,
    digest: digestOfScript(pointer, text),
  }
}

/**
 * How a binding is written down — `package.json#test`.
 *
 * **`undefined` for a command that runs no script**: there is nothing to
 * name, and a reader is shown "no script" rather than an empty string.
 */
export function bindingReference(binding: Binding): string | undefined {
  if (binding.kind !== 'script') return undefined
  return `${binding.file}#${binding.name}`
}
