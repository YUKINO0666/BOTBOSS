import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { TargetDeclaration } from '@/domain/targets/target-guard'
import { fetchTargetPages, plannerPages } from '@/runner/target/target-pages'
/**
 * Reading a target's pages, through the guard.
 *
 * The model planner is only as good as what it is allowed to look at, and
 * what it looks at has to come through the **same guard a run uses** — not a
 * second, looser path to the target. So these tests are about the guard:
 *
 * - a page inside the allowlist is read;
 * - a page outside it is **refused and not fetched**;
 * - a redirect is followed only when the hop it points at passes the guard;
 * - a page that is too big is cut, and the cut says so;
 * - the request is a `GET`, and it carries no cookie.
 *
 * The demo store itself is not used here: a small server of our own makes
 * the refusals exact.
 */

/** What the server was asked for. */
type Asked = { url: string; method: string; cookie: string | undefined }

/** A server that answers as the test needs it to. */
const asked: Asked[] = []

const server = createServer((request: IncomingMessage, response: ServerResponse) => {
  asked.push({
    url: request.url ?? '',
    method: request.method ?? '',
    cookie: request.headers.cookie,
  })

  const url = request.url ?? '/'

  if (url.startsWith('/big')) {
    response.writeHead(200, { 'content-type': 'text/html' })
    response.end('x'.repeat(5000))
    return
  }

  if (url.startsWith('/away')) {
    // A redirect to a path the target does not declare.
    response.writeHead(302, { location: '/secret' })
    response.end()
    return
  }

  if (url.startsWith('/secret')) {
    response.writeHead(200, { 'content-type': 'text/html' })
    response.end('<html>the secret page</html>')
    return
  }

  response.writeHead(200, { 'content-type': 'text/html' })
  response.end('<html><body><h1>the shop</h1></body></html>')
})

let origin = ''

/** The target, as a run would be given it. */
let target: TargetDeclaration

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address() as AddressInfo
  origin = `http://127.0.0.1:${address.port}`
  target = {
    origin,
    addresses: ['127.0.0.1'],
    paths: { allowed: ['/', '/big', '/away'] },
  }
})

afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  )
})

describe('reading a target’s pages', () => {
  it('reads a page the target declares', async () => {
    const outcome = await fetchTargetPages(target, ['/'])

    expect(outcome.pages).toHaveLength(1)
    expect(outcome.pages[0]?.status).toBe(200)
    expect(outcome.pages[0]?.body).toContain('the shop')
    expect(outcome.refused).toHaveLength(0)
  })

  it('refuses a path the target does not declare, and does not fetch it', async () => {
    const before = asked.length
    const outcome = await fetchTargetPages(target, ['/secret'])

    expect(outcome.pages).toHaveLength(0)
    expect(outcome.refused).toHaveLength(1)
    expect(outcome.refused[0]?.reason).toContain('/secret')
    // The page was never asked for: the guard refused it first.
    expect(asked.length).toBe(before)
  })

  it('refuses a redirect whose hop is not allowed', async () => {
    const outcome = await fetchTargetPages(target, ['/away'])

    expect(outcome.pages).toHaveLength(0)
    expect(outcome.refused).toHaveLength(1)
    expect(outcome.refused[0]?.reason).toContain('/secret')
  })

  it('cuts a page that is too big, and says that it did', async () => {
    const outcome = await fetchTargetPages(target, ['/big'], { maxCharsPerPage: 100 })

    expect(outcome.pages).toHaveLength(1)
    expect(outcome.pages[0]?.truncated).toBe(true)
    expect(outcome.pages[0]?.body).toHaveLength(100)
  })

  it('asks with a GET, and carries no cookie', async () => {
    const before = asked.length
    await fetchTargetPages(target, ['/'])

    const request = asked[before]
    expect(request?.method).toBe('GET')
    expect(request?.cookie).toBeUndefined()
  })

  it('refuses a target it cannot reach', async () => {
    const outcome = await fetchTargetPages(
      { origin: 'http://127.0.0.1:1', addresses: ['127.0.0.1'], paths: { allowed: ['/'] } },
      ['/'],
    )

    expect(outcome.pages).toHaveLength(0)
    expect(outcome.refused).toHaveLength(1)
  })
})

describe('the pages a planner is shown', () => {
  it('are the front page and the page the mission is about', () => {
    const paths = plannerPages(target, '/cart')

    expect(paths).toContain(`${origin}/`)
    expect(paths).toContain(`${origin}/cart`)
  })

  it('are not read twice when the mission is about the front page', () => {
    const paths = plannerPages(target, '/')

    expect(paths).toEqual([`${origin}/`])
  })
})
