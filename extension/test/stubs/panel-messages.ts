import { panels } from './vscode'

/**
 * The panel's message of this kind.
 *
 * **Found by what it is, never by its number** ✅ ✅ — the panel's messages
 * grew a third kind (D-183 ✅ ✅ — *"the run started"* ✅ ✅) ⇒ ⇒ ⇒ ⇒ and a
 * test that read *"the second message"* ✅ ✅ would have read the running
 * state and called it the result ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — **the same lesson
 * the comparison's own rule already holds** (E4-T4 ✅ ✅: *"a step is matched
 * by what it is, and never by its number"* ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function panelMessage<T>(type: string): T {
  const posted = panels[0]?.posted ?? []
  const found = posted.find((message) => (message as { type?: string }).type === type)
  // **A message that is not there is a loud failure** ✅ ✅ — and not an
  // `undefined` a test would read a field of ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  if (found === undefined) {
    throw new Error(`the panel was never told a ${type} message`)
  }
  return found as T
}
