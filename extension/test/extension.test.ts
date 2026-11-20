import { readFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type * as vscode from 'vscode'

import { EXTENSION_COMMANDS } from '../src/commands/ids'
import { activate, deactivate } from '../src/extension'
import { makeRepository, type Fixture } from './fixtures/make-repository'
import { messages, names, outputs, questions, registeredCommands, reset, warnings, workspaceFolders } from './stubs/vscode'

/**
 * The extension's own test (E0-T5, and E1's).
 *
 * ## What it is for
 *
 * E0's exit criterion was *"the extension installs, its one command appears,
 * and nothing else exists that could run anything"*, and E0's proof was
 * *"the extension's own test proves the command is registered"*.
 *
 * **Registered**, not declared. A command that only exists in the manifest
 * appears in the palette and does nothing when it is chosen; a command that
 * only exists in the code is not in the palette at all. The two have to
 * agree, and the only way to show that is to **run `activate()`** and look at
 * what was registered — which is what the stub is for.
 *
 * ## What changed in E1, and why this file changed with it
 *
 * **E0's test said the command "is not built yet" — and that was true then.**
 * In E1 the command is built, so that sentence is a lie and the test that
 * asserted it had to go. **It was replaced, not weakened**: the test now
 * asserts the thing that matters instead of the thing that was true for a
 * while — **the command runs nothing without a person's name**, which is
 * the promise the command now makes in `commands/ids.ts`.
 *
 * ## Rule 9
 *
 * These are checks, so they must be able to fail:
 *
 * - change an id in `commands/ids.ts` and the **manifest** test goes red;
 * - delete the `registerCommand` call and the **registration** test goes red;
 * - make the handler run without asking, and the **consent** test goes red.
 */

/** The manifest, read from the file the editor reads. */
const manifest = JSON.parse(
  readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'),
) as {
  engines?: { vscode?: string }
  main?: string
  contributes?: { commands?: { command?: string; title?: string }[] }
  capabilities?: {
    untrustedWorkspaces?: { supported?: string; restrictedConfigurations?: string[] }
  }
}

/** A context, as small as the editor's contract allows. */
function aContext(storage: string): vscode.ExtensionContext {
  return {
    subscriptions: [],
    globalStorageUri: { fsPath: storage },
  } as unknown as vscode.ExtensionContext
}

describe('the manifest and the code agree on the commands', () => {
  it('contributes exactly the commands the code registers', () => {
    const contributed = (manifest.contributes?.commands ?? []).map((entry) => entry.command)
    expect(contributed).toEqual(EXTENSION_COMMANDS.map((command) => command.id))
  })

  it('contributes a title for every command', () => {
    const contributed = manifest.contributes?.commands ?? []
    for (const entry of contributed) {
      expect(entry.title, `the command ${entry.command} has no title`).toBeTruthy()
    }
  })

  /**
   * **The promise is pinned.** In E0 the command promised *"not built yet"* —
   * the honest answer of a skeleton — and the test held it to that word. In
   * E1 the command is built, so the promise is **the consent boundary
   * itself**, and the test holds it to *that* instead: nothing runs without a
   * name. A promise that drifts into a claim the command does not keep is the
   * E0 failure all over again, so the word is pinned here.
   *
   * **And the command that runs nothing does not claim to** (E4-T4) — the
   * comparison shows two runs side by side ✅, and it **runs nothing** ✅, so
   * a promise that said otherwise would be a promise it does not keep ✅.
   */
  it('promises only what it does — nothing runs without a name', () => {
    for (const command of EXTENSION_COMMANDS) {
      expect(command.promise, `the command ${command.id} promises nothing`).toBeTruthy()
    }

    for (const command of EXTENSION_COMMANDS.filter(
      (entry) => entry.id !== 'botBossArena.compareRuns',
    )) {
      expect(
        command.promise,
        `the command ${command.id} promises more than it does`,
      ).toContain('nothing runs without a name')
    }

    // **The comparison runs nothing** — so it does not promise the
    // consent boundary, and it does not claim to.
    const comparison = EXTENSION_COMMANDS.find(
      (command) => command.id === 'botBossArena.compareRuns',
    )
    expect(comparison?.promise).not.toContain('nothing runs without a name')
  })
})

describe('activate registers the command', () => {
  it('registers every contributed command', () => {
    reset()
    activate(aContext(os.tmpdir()))
    expect(registeredCommands.map((command) => command.id)).toEqual(
      EXTENSION_COMMANDS.map((command) => command.id),
    )
  })

  it('registers exactly the commands it contributes — three, and no more', () => {
    reset()
    activate(aContext(os.tmpdir()))
    // **The number is stated here, once.** E0 built one command; E3-T6
    // added the panel; E4-T4 added the comparison — and the extension still
    // contributes **only** what the manifest says — so the count is a fact
    // about the product, not a number that drifts with the tests.
    expect(EXTENSION_COMMANDS).toHaveLength(3)
    expect(registeredCommands).toHaveLength(EXTENSION_COMMANDS.length)
  })

  it('leaves nothing behind when it is deactivated', () => {
    reset()
    const context = aContext(os.tmpdir())
    activate(context)
    expect(context.subscriptions).toHaveLength(EXTENSION_COMMANDS.length + 1)

    deactivate()
    for (const subscription of context.subscriptions) subscription.dispose()
    expect(registeredCommands).toHaveLength(0)
  })
})

describe('the command asks before it runs anything', () => {
  let fixture: Fixture
  let storage: string

  beforeAll(async () => {
    fixture = await makeRepository()
    storage = await mkdtemp(path.join(os.tmpdir(), 'bot-boss-extension-storage-'))
  })

  afterAll(async () => {
    await fixture.cleanup()
    await rm(storage, { recursive: true, force: true })
  })

  it('does nothing when no folder is open', async () => {
    reset()
    activate(aContext(storage))
    await registeredCommands[0]?.run()

    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toContain('open a folder')
    expect(outputs).toHaveLength(0)
  })

  it('proposes the project\'s own command and asks for a name', async () => {
    reset()
    workspaceFolders.push({ uri: { fsPath: fixture.root } })
    activate(aContext(storage))
    await registeredCommands[0]?.run()

    const shown = messages.join('\n')
    expect(shown).toContain('Command: npm test')
    expect(shown).toContain('Working directory:')
    expect(shown).toContain('Risk: write')
  })

  it('runs nothing when the person types no name', async () => {
    reset()
    workspaceFolders.push({ uri: { fsPath: fixture.root } })
    activate(aContext(storage))
    await registeredCommands[0]?.run()

    // The person was asked, and the name box answered with nothing — the
    // stub's default, and the safe one.
    expect(questions).toHaveLength(1)
    expect(names).toHaveLength(0)
    expect(outputs).toHaveLength(0)
    expect(warnings.join('\n')).toContain('nobody')
  })

  it('runs the command and captures its output once a person says yes', async () => {
    reset()
    names.push('Ploy')
    workspaceFolders.push({ uri: { fsPath: fixture.root } })
    activate(aContext(storage))
    await registeredCommands[0]?.run()

    expect(outputs.join('\n')).toContain('# pass 1')
  })
})

describe('the manifest is one the editor will accept', () => {
  it('names the floor the measurement chose', () => {
    expect(manifest.engines?.vscode).toBe('^1.102.0')
  })

  it('points at the bundle the bundler writes', () => {
    expect(manifest.main).toBe('./dist/extension.js')
  })

  /**
   * What it may do in a folder the editor **does not trust** ✅ ✅ — the PM's
   * answer (2026-11-21 ✅ ✅): **limited** ✅ ✅.
   *
   * **The extension works there** ✅ ✅ ✅ — the person who opened the folder
   * is the one who trusts it ✅ ✅ — and **nothing of its own is restricted**
   * ✅ ✅ ✅: it declares **no** configuration of its own ✅ ✅ ✅, so there is
   * nothing for the editor to hold back ✅ ✅ ✅.
   *
   * **And what makes it safe there is not the editor's rule** ✅ ✅ ✅ — it is
   * the extension's own **consent boundary** ✅ ✅ ✅: **nothing runs without a
   * person saying yes** ✅ ✅ (D-069 ✅ ✅ ✅), so an untrusted folder cannot
   * make this extension run anything on its own ✅ ✅ ✅.
   */
  it('says what it may do in a folder the editor does not trust', () => {
    const untrusted = manifest.capabilities?.untrustedWorkspaces
    expect(untrusted?.supported).toBe('limited')
    expect(untrusted?.restrictedConfigurations).toEqual([])
  })
})
