/**
 * What the Web World region should show, and why.
 *
 * The arena has to be honest in both directions: it must not render a blank
 * frame when nothing is listening (which reads as a broken site under test),
 * and it must not render a cheerful "connection failed" message when the demo
 * is up (which invents a problem that does not exist).
 *
 * Deciding that from a probe result is pure logic, so it lives here rather than
 * inside the page component — the wording is then unit-testable without a
 * browser, a server, or a running demo store.
 *
 * M1 renders exactly two outcomes. `pending` is the Suspense fallback and is
 * deliberately absent from the union below: while it shows, no decision has
 * been made yet, and claiming otherwise would be the dishonest option.
 */

export const PROBE_TIMEOUT_MS = 1500

/** Why the demo store could not be reached, in terms the player can act on. */
export type UnreachableReason = 'refused' | 'timeout' | 'bad-status' | 'unknown'

export type DemoProbe =
  | { up: true; status: number }
  | { up: false; reason: UnreachableReason; status?: number }

export type WebWorldState =
  | { kind: 'frame'; src: string }
  | {
      kind: 'unreachable'
      reason: UnreachableReason
      headlineEn: string
      detailEn: string
      hintTh: string
    }

/**
 * Turn a fetch failure into a reason the UI can explain.
 *
 * Node reports a refused connection and a timeout differently, and the player
 * can act on them differently: a refusal means "you have not started the
 * server", a timeout means "the server is up but not answering". Collapsing
 * both into "error" would throw that away.
 */
export function classifyProbeFailure(error: unknown): UnreachableReason {
  const name = error instanceof Error ? error.name : ''
  if (name === 'TimeoutError' || name === 'AbortError') return 'timeout'
  // Node's connection errors are AggregateError/TypeError wrapping an errno.
  const codes = error instanceof Error && 'code' in error ? String(error.code) : ''
  if (codes === 'ECONNREFUSED' || codes === 'ECONNRESET' || codes === 'EHOSTUNREACH') return 'refused'
  return 'unknown'
}

/**
 * Derive the region to render.
 *
 * A non-2xx response counts as unreachable on purpose: a server that answers
 * with 500 is not showing us the shop, and putting that in an iframe would hide
 * the failure behind a blank white box.
 */
export function webWorldState(probe: DemoProbe, origin: string, path: string): WebWorldState {
  if (probe.up) return { kind: 'frame', src: `${origin}${path}` }

  const { reason, status } = probe

  const detailEn =
    reason === 'timeout'
      ? `The demo store accepted the connection but did not answer within ${PROBE_TIMEOUT_MS} ms.`
      : reason === 'bad-status'
        ? `The demo store answered with HTTP ${status ?? '?'} instead of the shop.`
        : reason === 'refused'
          ? `Nothing is listening at ${origin}.`
          : `The demo store at ${origin} could not be reached.`

  return {
    kind: 'unreachable',
    reason,
    headlineEn:
      reason === 'timeout'
        ? 'Demo store is not responding'
        : reason === 'bad-status'
          ? 'Demo store returned an error'
          : 'Demo store is not running',
    detailEn,
    hintTh: 'เว็บตัวอย่างยังตอบสนองไม่ได้ เราไม่แสดงเนื้อหาปลอมแทน — สั่ง npm run demo แล้วลองใหม่',
  }
}