import * as vscode from 'vscode'

import { EXTENSION_COMMANDS } from './commands/ids'

/**
 * The extension's entry point.
 *
 * **This is the only file in the extension that imports `vscode`.** The
 * boundary is enforced by a lint rule, not by this comment
 * (`eslint.config.mjs`, `extension/no-vscode-in-core`): nothing under
 * `src/core/**` may import the editor's API, because the core is the part a
 * hook outside the editor would call.
 *
 * **E0 registers exactly one command, and it runs nothing.** The command is
 * real — it is in the palette, and it answers — and what it answers is that
 * the work behind it has not been built yet. Nothing here starts a process,
 * opens a browser, reads a credential or writes to the user's repository.
 */

/**
 * VS Code calls this when the extension is activated.
 *
 * The handler of every contributed command is registered here, and each
 * handler is pushed onto `context.subscriptions` so the editor disposes of
 * it when the extension is deactivated — the editor's own rule, and the only
 * one that can be relied on for cleanup.
 */
export function activate(context: vscode.ExtensionContext): void {
  for (const command of EXTENSION_COMMANDS) {
    context.subscriptions.push(
      vscode.commands.registerCommand(command.id, () => {
        void vscode.window.showInformationMessage(command.notImplemented)
      }),
    )
  }
}

/**
 * VS Code calls this when the extension is deactivated.
 *
 * There is nothing to undo: the extension owns no state, no process and no
 * file yet. It is here because the editor's contract has it, and because a
 * missing `deactivate` is a smell that says the cleanup was never thought
 * about.
 */
export function deactivate(): void {
  // Nothing to clean up in E0 — the extension holds no resource.
}
