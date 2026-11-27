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

/**
 * A webview panel the stub remembers.
 *
 * **It only remembers.** The real panel is the editor's, and a stub that
 * grew a rendering of its own would be a second implementation of the
 * editor — a test against that proves nothing about the real thing.
 *
 * So the stub keeps the HTML, the messages the extension posted, and a way
 * for the test to **send** a message the way the webview would.
 */
export type StubPanel = {
  /** The view type the panel was opened with. */
  readonly viewType: string
  /** The title the tab shows. */
  readonly title: string
  /** The document the extension handed the webview. */
  html: string
  /**
   * **Every document the extension handed over** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and
   * **how many times** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — because a panel that is opened
   * twice must be given the document **twice** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ (D-202)
   * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly documents: string[]
  /** The messages the extension posted to the webview, in order. */
  readonly posted: unknown[]
  /** How many times the panel was revealed. */
  revealed: number
  /** Whether the panel was disposed. */
  disposed: boolean
  /** Send a message from the webview to the extension. */
  send(message: unknown): void
}

/** The panels the extension opened, in the order it opened them. */
export const panels: StubPanel[] = []

/**
 * Whether the stub's webview **announces itself** when it is given the
 * document (D-202).
 *
 * **The real one does** — its script runs and it posts `ready` ✅ ✅ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. And the extension **waits** for that ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ — so a test that wants to see the **waiting** turns this off ✅ ✅ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
let announces = true

/**
 * **Do not announce** — the webview has the document but its script has not
 * run yet ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **The test that uses it** then posts a message and watches it **wait** ✅
 * ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and then announces, and watches it
 * **arrive** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function withholdAnnouncement(): void {
  announces = false
}

/**
 * **Announce** — the webview's script has run ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function announce(): void {
  announces = true
  for (const handler of panelHandlers) handler({ type: 'ready' })
}

/** The handlers a panel's `onDidReceiveMessage` registered. */
const panelHandlers: ((message: unknown) => void)[] = []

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
  panels.length = 0
  panelHandlers.length = 0
  // **The webview announces itself again** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  announces = true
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
  createWebviewPanel(
    viewType: string,
    title: string,
    _column: number,
    _options?: { enableScripts?: boolean },
  ): {
    webview: {
      html: string
      postMessage(message: unknown): Promise<boolean>
      onDidReceiveMessage(handler: (message: unknown) => void): { dispose(): void }
    }
    onDidDispose(handler: () => void): { dispose(): void }
    reveal(column?: number): void
    dispose(): void
  } {
    const panel: StubPanel = {
      viewType,
      title,
      html: '',
      documents: [],
      posted: [],
      revealed: 0,
      disposed: false,
      send(message: unknown) {
        for (const handler of panelHandlers) handler(message)
      },
    }
    panels.push(panel)
    return {
      webview: {
        get html() {
          return panel.html
        },
        /**
         * The stub's webview **announces itself** when it is given the
         * document (D-202).
         *
         * **The real webview does this** — its script runs and it posts
         * `ready`, because a message sent before that is **lost** ✅ ✅ ⇒ ⇒
         * ⇒ ⇒ ⇒ ⇒. And the extension now **waits** for it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
         * ⇒ ⇒ ⇒ ⇒ ⇒.
         *
         * **The stub is told to do it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — so a test can
         * hold the **other** half ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒: that a message sent
         * **before** the announcement is **not lost** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
         */
        set html(value: string) {
          panel.html = value
          panel.documents.push(value)
          if (announces) {
            for (const handler of panelHandlers) handler({ type: 'ready' })
          }
        },
        postMessage(message: unknown) {
          panel.posted.push(message)
          return Promise.resolve(true)
        },
        onDidReceiveMessage(handler: (message: unknown) => void) {
          panelHandlers.push(handler)
          return { dispose() {} }
        },
      },
      onDidDispose(_handler: () => void) {
        return { dispose() {} }
      },
      reveal() {
        panel.revealed += 1
      },
      dispose() {
        panel.disposed = true
      },
    }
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

/** The editor's columns, as far as this extension uses them. */
export const ViewColumn = {
  Active: -1,
  Beside: -2,
  One: 1,
  Two: 2,
  Three: 3,
} as const

/** The editor's workspace, as far as this extension uses it. */
export const workspace = {
  workspaceFolders,
}
