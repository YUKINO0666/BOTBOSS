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
 * Open the arena panel — or show the one that is already open.
 *
 * **One panel, not a stack.** A second copy of the panel would be a second
 * place a plan could be shown, and the person would not know which one they
 * were approving.
 */
export function openArenaPanel(): ArenaPanel {
  if (current === undefined) {
    const panel = vscode.window.createWebviewPanel(
      PANEL_VIEW_TYPE,
      PANEL_TITLE,
      vscode.ViewColumn.Beside,
      { enableScripts: true },
    )
    panel.webview.html = panelDocument()
    panel.onDidDispose(() => {
      if (current === panel) current = undefined
    })
    current = panel
  } else {
    current.reveal(vscode.ViewColumn.Beside)
  }

  const panel = current

  return {
    reveal() {
      panel.reveal(vscode.ViewColumn.Beside)
    },
    post(message: unknown) {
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
 */
export function isApproval(value: unknown): value is PanelApproval {
  if (typeof value !== 'object' || value === null) return false
  const message = value as { type?: unknown; name?: unknown; ceiling?: unknown }

  return (
    message.type === 'approve' &&
    typeof message.name === 'string' &&
    message.name.trim() !== '' &&
    typeof message.ceiling === 'string'
  )
}

/** Forget the panel — for a test that opens and closes one. */
export function forgetPanel(): void {
  current = undefined
}
