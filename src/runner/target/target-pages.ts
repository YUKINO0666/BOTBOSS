import type { TargetPage, TargetPageRefusal } from '@/domain/targets/target-page'
import type { TargetDeclaration } from '@/domain/targets/target-guard'

import { errorMessage } from '@/llm/redact'
import { validateTargetUrl } from '@/runner/target/target-url'

/**
 * Reading a target's pages, for a planner to look at.
 *
 * The model planner needs to see the shop before it can write a plan
 * (D-046, the PM's answer **B**: *the brief plus the target's real pages,
 * fetched read-only through the guard*). So this module fetches them — and
 * the fetching is **the same guard a run uses**, not a second, looser path
 * to the target.
 *
 * ## What this is not
 *
 * It is not a browser and not a run. It is a `GET` of a few pages, and it
 * differs from a run in every way that matters:
 *
 * - **Read-only.** Only `GET`. No form is submitted, nothing is written, and
 *   no state changes — the demo store's basket, accounts and orders are
 *   exactly as they were.
 * - **No cookies.** Nothing is carried in and nothing is kept. A signed-in
 *   page is not a page a planner may read, and a planner that could read one
 *   would be reading a different shop from the one a run sees.
 * - **The same allowlist.** Every URL goes through `validateTargetUrl`:
 *   the shape, the declared origin, the resolved addresses and the path
 *   policy. `/__test__/reset` is out of reach here for the same reason it is
 *   out of a run's reach (D-024) — it is simply not a path the target
 *   declares.
 * - **Every hop re-checked.** A redirect is resolved, checked again, and
 *   followed only if it passes. The rule is D-033's: the guard never saw the
 *   hops of a chain, so each one is checked on its own.
 * - **Bounded.** A page is cut at a limit that says so, and a request that
 *   takes too long is abandoned. A planner must not be able to hang the
 *   arena by asking a slow page for a very large body.
 *
 * A page that could not be read is **refused and reported**, not thrown: the
 * planner decides what to do about a page it could not see, and a refusal
 * with a reason is what it needs to decide with.
 *
 * Server-only, like everything in `src/runner/`.
 */

/** How long one request may take. */
export const DEFAULT_PAGE_TIMEOUT_MS = 10_000

/** How much of one page is kept. */
export const DEFAULT_MAX_PAGE_CHARS = 60_000

/** How many redirects are followed. */
export const DEFAULT_MAX_REDIRECTS = 3

export type FetchPagesOptions = {
  /** How long one request may take. */
  timeoutMs?: number
  /** How much of one page is kept. */
  maxCharsPerPage?: number
  /** How many redirects are followed. */
  maxRedirects?: number
  /** The fetch to use. Here so a test can answer without a network. */
  fetchImpl?: typeof fetch
}

/** What the fetch found. */
export type PageFetchOutcome = {
  /** The pages that were read. */
  pages: TargetPage[]
  /** The pages that could not be read, and why. */
  refused: TargetPageRefusal[]
}

/**
 * Read some of a target's own pages.
 *
 * The paths are relative to the target's origin (`/cart`) or absolute URLs
 * that the guard will check. Every page is fetched through the guard, and
 * the pages that fail are reported beside the ones that worked.
 */
export async function fetchTargetPages(
  target: TargetDeclaration,
  paths: readonly string[],
  options: FetchPagesOptions = {},
): Promise<PageFetchOutcome> {
  const pages: TargetPage[] = []
  const refused: TargetPageRefusal[] = []

  for (const path of paths) {
    const url = absoluteUrl(target.origin, path)
    if (url === undefined) {
      refused.push({ url: path, reason: 'it is not a path or a URL' })
      continue
    }

    const outcome = await fetchOne(url, target, options)
    if (outcome.ok) pages.push(outcome.page)
    else refused.push({ url: outcome.url, reason: outcome.reason })
  }

  return { pages, refused }
}

/**
 * The paths a planner is shown.
 *
 * The front page, and the page the mission is about. Two pages, because a
 * plan that walks a shop needs to see the shop's front and the page the
 * objective names — and a planner that read the whole site would be reading
 * a lot of markup it has no use for.
 */
export function plannerPages(target: TargetDeclaration, missionPath: string): string[] {
  const paths = ['/']
  if (missionPath !== '/' && !paths.includes(missionPath)) paths.push(missionPath)
  return paths.map((path) => absoluteUrl(target.origin, path) ?? path)
}

/**
 * How many of the run's own pages a proposer is shown.
 *
 * A suggestion has to write selectors that exist, so the proposer needs the
 * markup of the pages the run was on — and the run may have walked a dozen of
 * them, which is a lot of markup for a prompt to carry.
 */
export const MAX_VISITED_PAGES = 4

/**
 * The paths a proposer is shown.
 *
 * The front page, the page the mission is about, and the pages the run
 * walked — the last because a proposer writing selectors has to copy them out
 * of real markup, and because a run that walked a page is a page the
 * suggestion should be *different* from.
 *
 * The visited pages are deduped and cut to a bound: a run that walked the
 * same page ten times needs it shown once.
 */
export function suggestionPages(
  target: TargetDeclaration,
  missionPath: string,
  visited: readonly string[],
): string[] {
  const urls: string[] = []

  const add = (url: string | undefined): void => {
    if (url === undefined || url === '') return
    if (urls.includes(url)) return
    urls.push(url)
  }

  add(absoluteUrl(target.origin, '/'))
  if (missionPath !== '/') add(absoluteUrl(target.origin, missionPath))

  for (const url of visited) {
    if (urls.length >= MAX_VISITED_PAGES + 2) break
    add(url)
  }

  return urls
}

/** One page, with its redirects followed and each hop checked. */
async function fetchOne(
  startUrl: string,
  target: TargetDeclaration,
  options: FetchPagesOptions,
): Promise<{ ok: true; page: TargetPage } | { ok: false; url: string; reason: string }> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_PAGE_TIMEOUT_MS
  const maxChars = options.maxCharsPerPage ?? DEFAULT_MAX_PAGE_CHARS
  const maxRedirects = options.maxRedirects ?? DEFAULT_MAX_REDIRECTS
  const fetchImpl = options.fetchImpl ?? fetch

  let url = startUrl

  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const verdict = await validateTargetUrl(url, target)
    if (!verdict.ok) {
      return { ok: false, url, reason: verdict.reason }
    }

    let response: Response
    try {
      response = await fetchImpl(url, {
        method: 'GET',
        // The redirects are followed here, one hop at a time, so that each
        // one can be checked. Letting fetch follow them would take the hops
        // past the guard entirely.
        redirect: 'manual',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { accept: 'text/html,application/xhtml+xml,text/plain;q=0.9' },
      })
    } catch (error) {
      return { ok: false, url, reason: `the page could not be read: ${errorMessage(error)}` }
    }

    const location = response.headers.get('location')
    if (isRedirect(response.status) && location !== null && location !== '') {
      const next = resolveLocation(url, location)
      if (next === undefined) {
        return { ok: false, url, reason: 'the page pointed somewhere that is not a URL' }
      }
      url = next
      continue
    }

    const body = await readCapped(response, maxChars)
    return {
      ok: true,
      page: { url, status: response.status, body: body.text, truncated: body.truncated },
    }
  }

  return { ok: false, url, reason: `the page redirected more than ${maxRedirects} times` }
}

/** Is this status a redirect? */
function isRedirect(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308
}

/** Where a redirect points, resolved against the page that sent it. */
function resolveLocation(from: string, location: string): string | undefined {
  try {
    return new URL(location, from).toString()
  } catch {
    return undefined
  }
}

/** An absolute URL for a path on the target, or `undefined` when there is none. */
function absoluteUrl(origin: string, pathOrUrl: string): string | undefined {
  try {
    return new URL(pathOrUrl, origin).toString()
  } catch {
    return undefined
  }
}

/**
 * Read a response, up to a limit.
 *
 * The limit is on the way **in**, not after: a page that is far larger than
 * the limit is not read to the end and then cut, it is cut while it arrives
 * and the rest is thrown away.
 */
async function readCapped(
  response: Response,
  limit: number,
): Promise<{ text: string; truncated: boolean }> {
  const body = response.body
  if (body === null) return { text: '', truncated: false }

  const reader = body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  let truncated = false

  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (value === undefined) continue

      const chunk = decoder.decode(value, { stream: true })
      if (text.length + chunk.length > limit) {
        text += chunk.slice(0, Math.max(0, limit - text.length))
        truncated = true
        break
      }
      text += chunk
    }
  } finally {
    await reader.cancel().catch(() => undefined)
  }

  text += decoder.decode()
  return { text, truncated }
}
