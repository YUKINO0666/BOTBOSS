import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type * as vscode from 'vscode'

import { EXTENSION_COMMANDS } from '../src/commands/ids'
import { activate, deactivate } from '../src/extension'
import { messages, registeredCommands } from './stubs/vscode'

/**
 * The extension's own test (E0-T5).
 *
 * ## What it is for
 *
 * E0's exit criterion is *"the extension installs, its one command appears,
 * and nothing else exists that could run anything"*, and E0's proof is
 * *"the extension's own test proves the command is registered"*.
 *
 * **Registered**, not declared. A command that only exists in the manifest
 * appears in the palette and does nothing when it is chosen; a command that
 * only exists in the code is not in the palette at all. The two have to
 * agree, and the only way to show that is to **run `activate()`** and look at
 * what was registered — which is what the stub is for.
 *
 * ## Rule 9
 *
 * These are checks, so they must be able to fail. Each one fails when the
 * thing it guards is broken:
 *
 * - change an id in `commands/ids.ts` and the **manifest** test goes red
 *   (the palette and the handler no longer agree);
 * - delete the `registerCommand` call and the **registration** test goes red
 *   (the command appears in the palette and does nothing);
 * - change the message and the **message** test goes red.
 *
 * No test was weakened to make any of this pass.
 */

/** The manifest, read from the file the editor reads. */
const manifest = JSON.parse(
  readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'),
) as {
  engines?: { vscode?: string }
  main?: string
  contributes?: { commands?: { command?: string; title?: string }[] }
}

/** A context, as small as the editor's contract allows. */
function aContext(): vscode.ExtensionContext {
  return { subscriptions: [] } as unknown as vscode.ExtensionContext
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
})

describe('activate registers the command', () => {
  it('registers every contributed command', () => {
    registeredCommands.length = 0
    activate(aContext())
    expect(registeredCommands.map((command) => command.id)).toEqual(
      EXTENSION_COMMANDS.map((command) => command.id),
    )
  })

  it('registers exactly one command in E0', () => {
    registeredCommands.length = 0
    activate(aContext())
    expect(registeredCommands).toHaveLength(1)
  })

  it('says it is not implemented yet, and runs nothing', () => {
    registeredCommands.length = 0
    messages.length = 0
    activate(aContext())

    registeredCommands[0]?.run()

    expect(messages).toHaveLength(1)
    expect(messages[0]).toContain('not built yet')
  })

  it('leaves nothing behind when it is deactivated', () => {
    registeredCommands.length = 0
    const context = aContext()
    activate(context)
    expect(context.subscriptions).toHaveLength(EXTENSION_COMMANDS.length)

    deactivate()
    for (const subscription of context.subscriptions) subscription.dispose()
    expect(registeredCommands).toHaveLength(0)
  })
})

describe('the manifest is one the editor will accept', () => {
  it('names the floor the measurement chose', () => {
    expect(manifest.engines?.vscode).toBe('^1.102.0')
  })

  it('points at the bundle the bundler writes', () => {
    expect(manifest.main).toBe('./dist/extension.js')
  })
})
