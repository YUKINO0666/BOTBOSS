/**
 * A stand-in for the editor's API.
 *
 * The real `vscode` module exists only inside the extension host, so a test
 * that imported it could not run outside the editor. This stub **records what
 * the extension did** — which commands it registered, what it said, what it
 * asked and what it was told — and the test asserts on that record.
 *
 * **It is deliberately tiny.** A stub that grows a behaviour of its own is a
 * second implementation of the editor, and a test against that proves
 * nothing about the real thing. Here the stub only remembers.
 *
 * **What the stub answers is chosen by the test, not by the stub.** The
 * picker answers with the first choice unless the test queued one; the name
 * box answers with nothing unless the test queued a name — so **the default
 * is the refusal**, and a test that forgets to queue a name proves that
 * nothing runs.
 */

/** A command the extension registered. */
export type RegisteredCommand = {
  /** The id it was registered under. */
  readonly id: string
  /** What it does when it is run. */
  readonly run: () => void | Promise<void>
}

/** Every command the extension registered, in the order it registered them. */
export const registeredCommands: RegisteredCommand[] = []

/** Every message the extension showed, in order. */
export const messages: string[] = []

/** Every warning the extension showed, in order. */
export const warnings: string[] = []

/** Every error the extension showed, in order. */
export const errors: string[] = []

/** Everything the extension wrote to the output channel, in order. */
export const outputs: string[] = []

/** Every question the extension asked, in order. */
export const questions: string[] = []

/** What the picker answers, when the test has queued an answer. */
export const picks: (string | undefined)[] = []

/** What the name box answers, when the test has queued an answer. */
export const names: (string | undefined)[] = []

/** The folders the editor has open. */
export const workspaceFolders: { uri: { fsPath: string } }[] = []

/** The names of the output channels the extension opened, in order. */
export const channels: string[] = []

/** Forget everything — a test that wants a clean record calls this first. */
export function reset(): void {
  registeredCommands.length = 0
  messages.length = 0
  warnings.length = 0
  errors.length = 0
  outputs.length = 0
  questions.length = 0
  picks.length = 0
  names.length = 0
  workspaceFolders.length = 0
  channels.length = 0
}

/** The editor's command registry, as far as this extension uses it. */
export const commands = {
  registerCommand(id: string, run: () => void | Promise<void>): { dispose(): void } {
    registeredCommands.push({ id, run })
    return {
      dispose() {
        const at = registeredCommands.findIndex((command) => command.id === id)
        if (at >= 0) registeredCommands.splice(at, 1)
      },
    }
  },
}

/** One item of the picker. */
export type Picked = { label: string; detail?: string; id?: string }

/** The editor's window, as far as this extension uses it. */
export const window = {
  showInformationMessage(message: string): Promise<undefined> {
    messages.push(message)
    return Promise.resolve(undefined)
  },
  showWarningMessage(message: string): Promise<undefined> {
    warnings.push(message)
    return Promise.resolve(undefined)
  },
  showErrorMessage(message: string): Promise<undefined> {
    errors.push(message)
    return Promise.resolve(undefined)
  },
  showQuickPick(items: readonly Picked[]): Promise<Picked | undefined> {
    if (picks.length > 0) {
      const wanted = picks.shift()
      const found = items.find((item) => item.id === wanted)
      return Promise.resolve(found)
    }
    return Promise.resolve(items[0])
  },
  showInputBox(options: { prompt?: string }): Promise<string | undefined> {
    questions.push(options.prompt ?? '')
    if (names.length > 0) return Promise.resolve(names.shift())
    return Promise.resolve(undefined)
  },
  createOutputChannel(name: string): {
    appendLine(text: string): void
    show(): void
    dispose(): void
  } {
    channels.push(name)
    return {
      appendLine(text: string) {
        outputs.push(text)
      },
      show() {
        // The real editor shows the channel; the stub only remembers.
      },
      dispose() {
        // Nothing to release.
      },
    }
  },
}

/** The editor's workspace, as far as this extension uses it. */
export const workspace = {
  workspaceFolders,
}
