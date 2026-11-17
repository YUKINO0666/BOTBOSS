import { createServer, type Server } from 'node:http'

/**
 * A fake model endpoint on the loopback (E3-T1, E3-T7).
 *
 * **One copy, in a fixture.** The model path is proved **over a real
 * socket** — the environment, the adapter, the request, the answer and the
 * plan are all in play, and a stub provider would prove the factory's own
 * three lines and nothing else. So the endpoint is real, and two test files
 * need it — so it lives here, and there is **one** of it.
 *
 * It answers **every** path, because the SDK appends `/v1/messages` to the
 * base URL and the extension has no business knowing that.
 */

/** A message the API would answer with. */
export function messageResponse(text: string): string {
  return JSON.stringify({
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-sonnet-5-5',
    content: [{ type: 'text', text }],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 11, output_tokens: 22 },
  })
}

/** An endpoint that is open, and the count of what it was asked for. */
export type FakeEndpoint = {
  /** The base URL the environment should point at. */
  readonly baseUrl: string
  /** How many requests the endpoint was asked for — zero means nothing was sent. */
  readonly calls: { count: number }
}

/** The endpoints this file opened, so a test can close them. */
const open: Server[] = []

/** Close every endpoint that is still open. */
export async function closeFakeEndpoints(): Promise<void> {
  while (open.length > 0) {
    const server = open.pop()
    if (server === undefined) continue
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
}

/**
 * A fake endpoint on the loopback.
 *
 * `reply` is called with the number of the attempt, so a test can answer
 * differently the second time — which is how the "asked once more" paths are
 * proved.
 */
export async function fakeEndpoint(reply: (attempt: number) => string): Promise<FakeEndpoint> {
  let attempt = 0
  const calls = { count: 0 }

  const server = createServer((request, response) => {
    request.on('data', () => {
      /* the body is read so the request completes */
    })
    request.on('end', () => {
      const answer = reply(attempt)
      attempt += 1
      calls.count += 1
      response.writeHead(200, { 'content-type': 'application/json' })
      response.end(messageResponse(answer))
    })
  })

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  open.push(server)

  const address = server.address()
  const port = typeof address === 'object' && address !== null ? address.port : 0
  return { baseUrl: `http://127.0.0.1:${port}`, calls }
}
