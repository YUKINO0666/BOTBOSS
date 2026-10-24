import { networkInterfaces } from 'node:os'
import net from 'node:net'

import { expect, test } from '@playwright/test'

/**
 * The arena must be reachable only from this machine.
 *
 * The demo store has always bound 127.0.0.1 (D-017). The arena used to bind
 * 0.0.0.0, and on a shared network that meant a second machine could open the
 * app — and open the store's reset route with it (D-024). The bind address is
 * now decided in `tools/run.mjs`, and this test checks the result against the
 * running server rather than against the argument that was passed.
 *
 * It is a real check, not a restatement of the code: with the old bind the
 * server answers on the machine's LAN address and this test goes red (D-023).
 */

/** The machine's routable addresses — the ones another machine could reach. */
function routableAddresses(): string[] {
  const addresses: string[] = []

  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal) addresses.push(entry.address)
    }
  }

  return addresses
}

/**
 * Can something be reached at this address?
 *
 * A refusal and a timeout both mean "not reachable", and both are a pass for
 * the check below — a firewall that drops packets is not the arena being
 * exposed. A connection that succeeds is the one answer that fails the test.
 */
function canConnect(address: string, port: number, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: address, port })
    const finish = (reachable: boolean): void => {
      socket.destroy()
      resolve(reachable)
    }

    socket.setTimeout(timeoutMs)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

test.describe('the arena bind address', () => {
  test('is not reachable from the network', async ({ baseURL }) => {
    const addresses = routableAddresses()
    test.skip(addresses.length === 0, 'this machine has no routable address to test')

    const port = Number(new URL(baseURL ?? 'http://127.0.0.1').port)

    for (const address of addresses) {
      const reachable = await canConnect(address, port, 2_000)
      expect(reachable, `the arena answered on ${address}:${port}`).toBe(false)
    }
  })

  test('is reachable on loopback', async ({ baseURL }) => {
    // The other half of the same claim: binding to loopback must not make the
    // app unreachable from the machine that runs it.
    const response = await fetch(baseURL ?? 'http://127.0.0.1')
    expect(response.status).toBeLessThan(500)
  })
})
