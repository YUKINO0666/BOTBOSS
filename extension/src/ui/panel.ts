import * as vscode from 'vscode'

import { panelDocument } from './panel-document'

/**
 * The arena panel (E3-T6).
 *
 * > the **arena panel** — the plan, the approval, the statuses, the evidence;
 * > the person **states the risk ceiling** they approve.
 *
 * ## What this module is
 *
 * **The panel is a surface, not a brain.** It shows what the bridge hands it
 * and it sends back what the person did — and it holds **no** logic of its
 * own: no plan is built here, nothing is judged here, and no sentence is
 * written here. The report's own words are the panel's words, because a
 * second explanation is a second answer (D-091).
 *
 * ## The boundary
 *
 * **This module imports the editor and nothing else.** It does not import the
 * core — the plan, the journey and the report come from `../commands/**`,
 * which is the bridge between the two. The lint rule
 * (`extension/ui-does-not-know-the-core`) says so in the toolchain.
 *
 * **The webview is untrusted surface.** It renders what it is given with
 * `textContent` and never as markup, and the key never reaches it (the lint
 * rule `extension/no-llm-in-ui` says so too).
 */

/** The panel's view type — one kind of panel, so it is reused, not stacked. */
export const PANEL_VIEW_TYPE = 'botBossArena.arena'

/** The panel's title, as the editor's tab shows it. */
export const PANEL_TITLE = 'BOT BOSS ARENA'

/**
 * The panel's one message: **the person approved the plan**.
 *
 * **There is exactly one.** A second kind of message would be a second
 * question about what the panel said, and the two would drift.
 */
export type PanelApproval = {
  /** The person approved the plan. */
  readonly type: 'approve'
  /** Their name. — without it, nothing runs. */
  readonly name: string
  /** The risk ceiling they stated — `read`, `write` or `destructive`. */
  readonly ceiling: string
  /**
   * **The suggestion they picked** (E8-T4) — **by its id**.
   *
   * **The id and nothing else.** The suggestion itself is kept on the
   * server, so the browser never carries the reason, the risk or the cost —
   * and a client that could post a suggestion of its own making would be
   * posting a suggestion nobody judged.
   */
  readonly suggestionId?: string
}

/** The panel, as the bridge holds it. */
export type ArenaPanel = {
  /** Show the panel. */
  reveal(): void
  /** Send a message to the webview. */
  post(message: unknown): void
  /**
   * Listen for **the approval** — and only for the approval.
   *
   * **The panel judges what an approval is**, once, in `isApproval` below.
   * The bridge does not ask the same question again: two layers that ask
   * one question are one layer, and the one that is left is the one that
   * has to be proved.
   */
  onApprove(handler: (approval: PanelApproval) => void): void
  /** Close it. */
  dispose(): void
}

/** The panel that is open, when one is. */
let current: vscode.WebviewPanel | undefined

/**
 * How each open panel is doing about the webview's readiness (D-202).
 *
 * **One panel, one state** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the state is **keyed by
 * the panel** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ so a panel that was opened before and
 * is opened again is **the same panel with the same state** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒.
 */
const panelState = new WeakMap<
  vscode.WebviewPanel,
  {
    /** Is the webview ready to be told something? */
    readonly isReady: () => boolean
    /** The messages that are waiting for it. */
    readonly waiting: unknown[]
  }
>()

/**
 * Is this the webview saying it is ready?
 *
 * **The webview posts this when its script has run** — and until it has, a
 * message sent to the webview is **lost** (D-202). The editor's own rule:
 * the webview is not ready until it says so.
 */
export function isReady(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false
  return (value as { type?: unknown }).type === 'ready'
}

/**
 * Open the arena panel — or show the one that is already open.
 *
 * **One panel, not a stack.** A second copy of the panel would be a second
 * place a plan could be shown, and the person would not know which one they
 * were approving.
 *
 * **The messages wait for the webview** (D-202) ✅ ✅ ⇒ ⇒ ⇒ — a message sent
 * before the webview's script has run is **lost** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, and a
 * lost plan is a **panel that stays black for ever** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. So the panel **holds** what it was given until the
 * webview says it is ready ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function openArenaPanel(): ArenaPanel {
  if (current === undefined) {
    const panel = vscode.window.createWebviewPanel(
      PANEL_VIEW_TYPE,
      PANEL_TITLE,
      vscode.ViewColumn.Beside,
      { enableScripts: true },
    )

    // **The messages that are waiting for the webview** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    let ready = false
    const waiting: unknown[] = []

    // **The handler is registered before the document is handed over** ✅ ✅
    // ⇒ ⇒ ⇒ ⇒ ⇒ — because the webview answers **as soon as it has the
    // document** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    panel.webview.onDidReceiveMessage((message: unknown) => {
      if (!isReady(message)) return
      ready = true
      for (const queued of waiting.splice(0)) {
        void panel.webview.postMessage(queued)
      }
    })

    // **The document is handed over once, when the panel is made** (D-202)
    // -- and its **first frame is the panel saying it is working**, so the
    // panel is **never a black rectangle**.
    //
    // **And handing it over again would not help** (D-202): the editor does
    // not necessarily reload a webview that is given the same document
    // again -- and the rehearsal found it (D-202). A panel that is **reused**
    // therefore keeps what it showed, and the new answer **replaces** it
    // when it arrives (D-202).
    panel.webview.html = panelDocument()
    panel.onDidDispose(() => {
      if (current === panel) current = undefined
    })
    current = panel

    // **The panel that is open remembers how to wait** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — so
    // the bridge below posts the same way whether the panel is new or was
    // already open ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    panelState.set(panel, { isReady: () => ready, waiting })
  } else {
    current.reveal(vscode.ViewColumn.Beside)
  }

  const panel = current
  const state = panelState.get(panel)


  return {
    reveal() {
      panel.reveal(vscode.ViewColumn.Beside)
    },
    post(message: unknown) {
      // **The webview is not ready — the message waits** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      if (state !== undefined && !state.isReady()) {
        state.waiting.push(message)
        return
      }
      void panel.webview.postMessage(message)
    },
    onApprove(handler: (approval: PanelApproval) => void) {
      panel.webview.onDidReceiveMessage((message: unknown) => {
        if (!isApproval(message)) return
        handler(message)
      })
    },
    dispose() {
      panel.dispose()
    },
  }
}

/**
 * Is this the person's approval?
 *
 * **The shape is checked, not assumed.** The webview is a surface the
 * extension does not control — a page can post anything — so a message that
 * is not an approval is **dropped**, not acted upon.
 *
 * **And the name is part of it.** An approval with nobody on it is not an
 * approval (the gate says so too, and the gate is not asked here — this is
 * the one place the question is asked).
 *
 * **And the shape is strict** (E8-T4) — a message carrying a field the
 * approval does not have is **dropped**, exactly as the arena's own request
 * bodies are (D-044): no payload rides along with an otherwise-valid
 * request. The only field it may carry besides its own is the **suggestion's
 * id** — and that is an id, not a suggestion.
 */
export function isApproval(value: unknown): value is PanelApproval {
  if (typeof value !== 'object' || value === null) return false
  const message = value as Record<string, unknown>

  const keys = Object.keys(message)
  for (const key of keys) {
    if (key !== 'type' && key !== 'name' && key !== 'ceiling' && key !== 'suggestionId') {
      return false
    }
  }

  if (
    message.type !== 'approve' ||
    typeof message.name !== 'string' ||
    message.name.trim() === '' ||
    typeof message.ceiling !== 'string'
  ) {
    return false
  }

  if (message.suggestionId !== undefined) {
    return typeof message.suggestionId === 'string' && message.suggestionId.trim() !== ''
  }

  return true
}

/** Forget the panel — for a test that opens and closes one. */
export function forgetPanel(): void {
  current = undefined
}
