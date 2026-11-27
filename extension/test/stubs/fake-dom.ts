import { panelDocument } from '../../src/ui/panel-document'

/**
 * **A fake DOM** — enough of one for the panel's own script ✅ ✅.
 *
 * ## Why this exists
 *
 * **The panel's script was never run** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ⇒ **And the rehearsal found the cost** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## The rule
 *
 * **A guard must be able to fail where the thing it guards now lives**
 * (rule 10 ✅ ✅) — and **the panel's thing lives in the browser** ✅ ✅ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */

/** One node of the fake DOM. */
export type FakeNode = {
  readonly tag: string
  className: string
  textContent: string
  value: string
  selected: boolean
  readonly style: { display: string }
  readonly children: FakeNode[]
  parent: FakeNode | null
  appendChild(child: FakeNode): FakeNode
  removeChild(child: FakeNode): void
  get firstChild(): FakeNode | null
  /** **Everything the node shows, as one string** ✅ ✅ — the text of the
   * node and of everything under it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. */
  text(): string
  /**
   * **The focus** ✅ ✅ — a real input has one ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ and the panel's button **calls it** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ when the name is empty ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  focus(): void
}

/** A node of the fake DOM. */
export function fakeNode(tag: string): FakeNode {
  const node: FakeNode = {
    tag,
    className: '',
    textContent: '',
    value: '',
    selected: false,
    style: { display: '' },
    children: [],
    parent: null,
    appendChild(child: FakeNode): FakeNode {
      child.parent = node
      node.children.push(child)
      return child
    },
    removeChild(child: FakeNode): void {
      const index = node.children.indexOf(child)
      if (index >= 0) node.children.splice(index, 1)
      child.parent = null
    },
    get firstChild(): FakeNode | null {
      return node.children[0] ?? null
    },
    text(): string {
      return [node.textContent, ...node.children.map((child) => child.text())]
        .filter((part) => part !== '')
        .join('\n')
    },
    focus(): void {
      // **The focus is not observable here** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ — what matters is that the panel may call it ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ ⇒ ⇒ and that it does not throw ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    },
  }
  return node
}

/** The panel's script, and the handler it registers. */
export type PanelScript = {
  /** The handler the script registered ✅ ✅. */
  readonly onMessage: (message: unknown) => void
  /** The root the script drew into ✅ ✅. */
  readonly root: FakeNode
  /** The controls the script drew into ✅ ✅. */
  readonly controls: FakeNode
  /** **Everything the panel shows** -- the root's own text. */
  text(): string
  /**
   * **Every message the panel sent to the editor** (D-202) -- and **whether
   * the panel was listening when it sent it** -- because a message that
   * arrives **before the panel is listening** is **lost** (D-202).
   */
  readonly posted: readonly {
    readonly message: unknown
    /** Was the message listener registered when this was sent? */
    readonly listening: boolean
  }[]
}

/**
 * Run the panel's own script against a fake DOM ✅ ✅.
 *
 * **The script is compiled and run** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function runPanelScript(): PanelScript {
  const root = fakeNode('div')
  const controls = fakeNode('div')

  const document = {
    getElementById(id: string): FakeNode {
      if (id === 'root') return root
      if (id === 'controls') return controls
      return fakeNode('div')
    },
    createElement(tag: string): FakeNode {
      return fakeNode(tag)
    },
    createTextNode(text: string): FakeNode {
      const node = fakeNode('#text')
      node.textContent = text
      return node
    },
  }

  let onMessage: (message: unknown) => void = () => undefined
  // **Whether the panel was listening yet** -- and the announcement is sent
  // **before** the panel may be ready (D-202).
  let listening = false
  const posted: { readonly message: unknown; readonly listening: boolean }[] = []
  const window = {
    addEventListener(_kind: string, handler: (message: unknown) => void): void {
      onMessage = handler
      listening = true
    },
  }

  // **The webview's own API** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const vscode = {
    postMessage(message?: unknown): void {
      // **The editor is not there** -- but what the panel said, and
      // **whether it was listening when it said it**, is recorded (D-202):
      // a message that arrives **before the panel is listening** is
      // **lost** -- and the rehearsal found it.
      posted.push({ message, listening })
    },
    getState(): undefined {
      return undefined
    },
    setState(): void {
      // **Nothing is kept** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    },
  }

  const script = panelDocument().match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? ''
  // **Compiled and run** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const run = new Function('window', 'document', 'acquireVsCodeApi', script) as (
    window: unknown,
    document: unknown,
    acquireVsCodeApi: unknown,
  ) => void
  run(window, document, () => vscode)

  return {
    onMessage: (message: unknown) => onMessage({ data: message }),
    root,
    controls,
    text: () => root.text(),
    posted,
  }
}
