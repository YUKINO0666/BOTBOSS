import path from 'node:path'

import { digestOfScript, type Binding } from '../../src/core/planning/script-binding'

/**
 * The script-binding fixtures (E3-T8).
 *
 * > A command like `npm test` is a **pointer** — what runs is whatever
 * > `scripts.test` says today — so a test that uses one has to say what the
 * > script says, or the re-check at the spawn has nothing to compare against.
 *
 * **These helpers keep that honest.** A fixture cannot say *"this command is
 * bound to a script"* and then serve a `package.json` that says something
 * else: the binding and the file are made from the **same text**, so the
 * re-check has a chance of passing for the right reason — and the tests that
 * want it to fail change the **file**, not the binding.
 */

/** The text of a `package.json` holding these scripts. */
export function packageJsonWith(scripts: Readonly<Record<string, string>>): string {
  return `${JSON.stringify({ name: 'fixture', version: '1.0.0', scripts }, null, 2)}\n`
}

/**
 * The binding of a script, computed from the script's own text.
 *
 * **The return type is the script binding itself**, not the union — so a
 * fixture can read `binding.digest` without a narrowing dance, and the
 * narrowing is a fact rather than a hope.
 */
export function aScriptBinding(
  file: string,
  name: string,
  text: string,
): Extract<Binding, { kind: 'script' }> {
  return { kind: 'script', file, name, digest: digestOfScript({ file, name }, text) }
}

/**
 * A reader over a small map of files, **keyed by their base name**.
 *
 * **The base name is enough** because the extension only ever asks for a
 * name it knows — `package.json`, `Makefile` — and joins it to the project's
 * own root. So `/workspace/project/package.json` and `/other/package.json`
 * are the same file as far as a test is concerned.
 */
export function aReader(
  files: Readonly<Record<string, string>>,
): (file: string) => Promise<string | null> {
  return async (file: string): Promise<string | null> => files[path.basename(file)] ?? null
}
