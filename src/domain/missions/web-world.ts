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

import { SHOP_PREFIX } from '@/domain/shop/store-paths'

export const PROBE_TIMEOUT_MS = 1500

/**
 * The shop's window: the path the arena serves the demo store's pages under.
 *
 * The store is on loopback and the browser cannot reach it from another
 * machine, so the frame is pointed at the **arena's own origin** and the
 * arena proxies the shop (D-071 §4, M8-T4). The probe below still asks the
 * store itself — server-side, where loopback means what it says — because the
 * question the probe answers is *"is the shop up?"*, and the shop's own answer
 * is the only honest one.
 */
export { SHOP_PREFIX }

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
 * What the browser was able to read about a frame's document.
 *
 * `null` when the browser would not say: a frame on another origin has a
 * document the page may not read, and a frame that has not been created yet
 * has none. Either way there is nothing to claim.
 */
export type FrameObservation = {
  /** The document's own readiness. */
  readyState: string
  /** The document's own address. */
  href: string
}

/** What a frame's document means for the arena's wait. */
export type FrameVerdict = 'waiting' | 'answered'

/**
 * Has the frame really got the store's page?
 *
 * A frame that has fetched nothing yet still has a document: the initial
 * `about:blank`. That document is *complete*, and it fires a `load` event of
 * its own. Both signals therefore say "ready" while nothing has been asked of
 * the store — and a wait that ends on them ends before the thing it waits for
 * has happened.
 *
 * The document's own address is the honest signal: it is either the store's
 * page or it is nothing at all. A frame the browser will not let us read
 * cannot be claimed either way, so it counts as "not yet".
 *
 * This is pure logic on purpose. The browser is the only thing that can see
 * into the frame, but the *rule* about what the frame holding means does not
 * need a browser — so it lives here, where a unit test can hold it without
 * racing a page load.
 */
export function frameVerdict(observed: FrameObservation | null): FrameVerdict {
  if (!observed) return 'waiting'
  if (observed.readyState !== 'complete') return 'waiting'
  if (observed.href === 'about:blank') return 'waiting'
  return 'answered'
}

/**
 * What the frame's own title bar says.
 *
 * The frame holds the **target under test** — the shop's own pages, in the
 * shop's own colours. They must not be restyled to fit the game: the player
 * reproduces the defect by hand (D-023 rule 3), so what they see has to be
 * what the target serves.
 *
 * A white page dropped into a dark game used to read as a hole in the game
 * rather than as a screen in it (GAME.md §7.7), and the player's eye went to
 * the one part of the screen that is not the game. The bar says what the
 * frame is, so the white page reads as the target's own screen instead of as
 * a gap in the console.
 *
 * The words live here, beside the rest of the Web World's rules, so a unit
 * test can hold them without a browser — and so the page never writes its
 * own copy.
 */
export const WEB_WORLD_FRAME = {
  /** English — the same words the frame's own title announces to a reader. */
  labelEn: 'The target under test',
  /** Thai — the same statement in the other language of the room. */
  labelTh: 'เป้าหมายที่กำลังทดสอบ',
} as const

/**
 * The command that starts the shop ✅ ✅.
 *
 * **The same in both languages** ✅ ✅ ⇒ ⇒ and it is a **command** ✅ ✅ ⇒ ⇒
 * so it is not a sentence the room translates ✅ ✅ ⇒ ⇒ ⇒ — and it lives
 * **here** ✅ ✅ ⇒ ⇒ so the page never writes it out ✅ ✅ ⇒ ⇒ ⇒ and the
 * sentence that carries it ✅ ✅ has **one** place to put it ✅ ✅.
 */
export const DEMO_STORE_COMMAND = 'npm run demo'

/**
 * Derive the region to render.
 *
 * A non-2xx response counts as unreachable on purpose: a server that answers
 * with 500 is not showing us the shop, and putting that in an iframe would hide
 * the failure behind a blank white box.
 *
 * The frame points at the **arena's own origin** — the shop's window — and not
 * at the store: the store is on loopback, and a browser on another machine
 * cannot reach `127.0.0.1` (D-071 §4). The origin is still named in the
 * wording below, because when the shop is down the person needs to know
 * *which* shop.
 */
export function webWorldState(probe: DemoProbe, origin: string, path: string): WebWorldState {
  if (probe.up) return { kind: 'frame', src: `${SHOP_PREFIX}${path === '/' ? '' : path}` }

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