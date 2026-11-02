/**
 * A stand-in for the editor's API.
 *
 * The real `vscode` module exists only inside the extension host, so a test
 * that imported it could not run outside the editor. This stub **records what
 * the extension did** — which commands it registered, and what it said — and
 * the test asserts on the record.
 *
 * **It is deliberately tiny.** A stub that grows a behaviour of its own is a
 * second implementation of the editor, and a test against that proves
 * nothing about the real thing. Here the stub only remembers.
 */

/** A command the extension registered. */
export type RegisteredCommand = {
  /** The id it was registered under. */
  readonly id: string
  /** What it does when it is run. */
  readonly run: () => void
}

/** Every command the extension registered, in the order it registered them. */
export const registeredCommands: RegisteredCommand[] = []

/** Every message the extension showed, in order. */
export const messages: string[] = []

/** The editor's command registry, as far as this extension uses it. */
export const commands = {
  registerCommand(id: string, run: () => void): { dispose(): void } {
    registeredCommands.push({ id, run })
    return {
      dispose() {
        const at = registeredCommands.findIndex((command) => command.id === id)
        if (at >= 0) registeredCommands.splice(at, 1)
      },
    }
  },
}

/** The editor's window, as far as this extension uses it. */
export const window = {
  showInformationMessage(message: string): Promise<undefined> {
    messages.push(message)
    return Promise.resolve(undefined)
  },
}
