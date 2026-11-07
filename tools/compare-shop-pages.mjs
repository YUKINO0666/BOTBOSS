/**
 * Compare the shop's pages **byte for byte** with the shop at `HEAD`.
 *
 * M9-T4 moves the shop's wording into a catalogue a level may write. A shop
 * nobody armed must render exactly what it rendered before — so the shop at
 * `HEAD` (unpacked from git) and the shop of today are booted side by side and
 * every page is compared: the status, and the bytes.
 *
 * Each journey gets a **fresh pair of shops** — the modules are re-imported
 * with a cache-busting query — because the shop at `HEAD` has one global world
 * and the shop of today has one world per visitor: a basket left in one journey
 * would otherwise show up in the next and read as a difference.
 *
 *   node tools/compare-shop-pages.mjs
 *
 * **It leaves its temporary directory on disk** and prints where it is. The
 * directory holds the shop at `HEAD` (about 190 KB) and the tool does not
 * remove it, because a tool that deletes a directory it made is a tool that
 * can delete a directory it did not.
 */

import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The checkout this script belongs to — the repository's root. */
const REPO = dirname(dirname(fileURLToPath(import.meta.url)))

const workdir = mkdtempSync(join(tmpdir(), 'bba-old-shop-'))
const tarball = join(workdir, 'old-demo.tar')
execFileSync('git', ['archive', '--format=tar', '-o', tarball, 'HEAD', 'demo'], { cwd: REPO })
execFileSync('tar', ['-xf', tarball, '-C', workdir])
console.log(`the shop at HEAD is unpacked in ${workdir}`)

const OLD = join(workdir, 'demo/server.mjs')
const NEW = join(REPO, 'demo/server.mjs')

let round = 0

/**
 * A fresh shop, from a fresh module — no state carried over.
 *
 * @param {string} path  the shop's server module
 * @returns {Promise<{server: import('node:http').Server, base: string}>}
 */
async function freshShop(path) {
  round += 1
  const shop = await import(`${path}?round=${round}`)
  const server = shop.server
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  if (address === null || typeof address === 'string') throw new Error('the shop did not bind')
  return { server, base: `http://127.0.0.1:${address.port}` }
}

/**
 * A cookie jar, so a journey can be walked on both shops.
 *
 * @returns {{
 *   get: (base: string, path: string) => Promise<Response>,
 *   post: (base: string, path: string, body: Record<string, string>) => Promise<Response>,
 * }}
 */
function jar() {
  const cookies = new Map()
  const header = () => [...cookies].map(([k, v]) => `${k}=${v}`).join('; ')
  /** @param {Response} response */
  const remember = (response) => {
    for (const cookie of response.headers.getSetCookie()) {
      const pair = cookie.split(';')[0]
      if (pair === undefined) continue
      const eq = pair.indexOf('=')
      if (eq >= 0) cookies.set(pair.slice(0, eq), pair.slice(eq + 1))
    }
  }
  return {
    /** @param {string} base @param {string} path */
    async get(base, path) {
      const headers = new Headers()
      if (cookies.size > 0) headers.set('cookie', header())
      const response = await fetch(`${base}${path}`, { headers, redirect: 'manual' })
      remember(response)
      return response
    },
    /**
     * @param {string} base
     * @param {string} path
     * @param {Record<string, string>} body
     */
    async post(base, path, body) {
      const headers = new Headers({ 'content-type': 'application/x-www-form-urlencoded' })
      if (cookies.size > 0) headers.set('cookie', header())
      const response = await fetch(`${base}${path}`, {
        method: 'POST',
        headers,
        body: new URLSearchParams(body).toString(),
        redirect: 'manual',
      })
      remember(response)
      return response
    },
  }
}

let failures = 0
let compared = 0

/**
 * Walk one journey on both shops and compare what they printed.
 *
 * @param {string} label
 * @param {string} path
 * @param {(client: ReturnType<typeof jar>, base: string) => Promise<void>} [prepare]
 */
async function compare(label, path, prepare) {
  const oldShop = await freshShop(OLD)
  const newShop = await freshShop(NEW)
  const oldClient = jar()
  const newClient = jar()
  try {
    if (prepare) {
      await prepare(oldClient, oldShop.base)
      await prepare(newClient, newShop.base)
    }
    const oldResponse = await oldClient.get(oldShop.base, path)
    const newResponse = await newClient.get(newShop.base, path)
    const oldBody = await oldResponse.text()
    const newBody = await newResponse.text()
    compared += 1
    if (oldResponse.status !== newResponse.status || oldBody !== newBody) {
      failures += 1
      console.log(`DIFFERENT  ${label} (${path})`)
      console.log(`  status ${oldResponse.status} vs ${newResponse.status}`)
      const at = [...oldBody].findIndex((c, i) => c !== newBody[i])
      console.log(`  first difference at ${at}`)
      console.log(`  old: ${JSON.stringify(oldBody.slice(Math.max(0, at - 60), at + 60))}`)
      console.log(`  new: ${JSON.stringify(newBody.slice(Math.max(0, at - 60), at + 60))}`)
    } else {
      console.log(`same       ${label} (${path}) — ${oldBody.length} bytes`)
    }
  } finally {
    oldShop.server.close()
    newShop.server.close()
  }
}

for (const path of ['/', '/?q=Khao', '/product/doi-tang-kolo', '/cart', '/login', '/signup', '/nope']) {
  await compare('a visitor', path)
}

await compare(
  'a basket',
  '/cart',
  async (client, base) => {
    await client.post(base, '/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    await client.post(base, '/cart/add', { productId: 'akha-washing-station', weightGrams: '1000' })
  },
)

await compare(
  'a basket with a promotion code',
  '/cart',
  async (client, base) => {
    await client.post(base, '/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    await client.post(base, '/cart/promo', { code: 'WELCOME10' })
  },
)

await compare(
  'a signed-in customer',
  '/checkout',
  async (client, base) => {
    await client.post(base, '/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })
    await client.post(base, '/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
  },
)

await compare(
  'a customer with an order',
  '/orders',
  async (client, base) => {
    await client.post(base, '/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })
    await client.post(base, '/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    await client.post(base, '/checkout', { address: '88 Nimman', city: 'Chiang Mai' })
  },
)

await compare(
  'a customer whose order is spent',
  '/',
  async (client, base) => {
    await client.post(base, '/signup', {
      name: 'Tester',
      email: 'tester@example.com',
      password: 'password123',
    })
    await client.post(base, '/cart/add', { productId: 'doi-tang-kolo', weightGrams: '250' })
    await client.post(base, '/checkout', { address: '88 Nimman', city: 'Chiang Mai' })
  },
)

console.log(`\ncompared ${compared} pages · ${failures} different`)
process.exit(failures === 0 ? 0 : 1)
