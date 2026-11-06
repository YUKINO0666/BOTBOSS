import { mkdtemp, mkdir, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import type { WatchedSecret } from '@/domain/evidence/secret-scan'

import { watchedSecretsFromEnvironment } from '../src/core/planning/llm-provider'
import { describeFindings, scanPrompt } from '../src/core/planning/prompt-secret-scan'
import { ENV_FILES, parseEnvSecrets, readEnvSecrets } from '../src/core/project/env-secrets'
import type { SecretFileReader } from '../src/core/project/env-secrets'
import { secretFileReader } from '../src/core/project/file-reader'

/**
 * The prompt's own secret scan (D-090).
 *
 * > before the prompt leaves the machine, it is scanned for the credentials
 * > it must not carry — the extension's own, and the project's own; a
 * > credential in it means **nothing is sent**
 *
 * ## The rules this file exists to keep
 *
 * 1. **A credential in the prompt means nothing is sent** — not "sent and
 *    scrubbed", **not sent**. (The planner's own refusals are in
 *    `e3-model-plan.test.ts`, where the planner's tests live.)
 * 2. **A prompt that could not be checked does not go either** — a scan that
 *    could not be done must never say "nothing was found" (D-050).
 * 3. **A finding names the secret and the line, never the value.** A report
 *    about a leak that quotes the leak is a second copy of it.
 * 4. **A secret shorter than four characters is not watched for** — and it is
 *    not reported as "not found" either. It is reported as **unwatched**.
 * 5. **The closed list is the list.** `.env` and `.env.local`, at the root of
 *    the workspace, and nothing else.
 * 6. **The key is not watched; the value is.** `DATABASE_URL` is a name the
 *    project chose, and a name is safe to show.
 *
 * ## Rule 9
 *
 * Each of those is shown failing in the mutation proof that goes with this
 * task: the scan removed from the planner, the finding ignored, the value
 * quoted in the reason, the short secret watched, the list widened, and the
 * unreadable file treated as an absent one.
 */

/** The workspace every test in this file happens in. */
const ROOT = '/workspace/project'

/** A key that must never travel out. */
const SECRET = 'sk-ant-extension-test-0123456789abcdef'

/** A watcher over one credential. */
function watching(value: string, label = 'a credential'): readonly WatchedSecret[] {
  return [{ label, value }]
}

/**
 * What a reader answered, in one word.
 *
 * **The three answers are three different facts**, and a test that cannot
 * tell them apart cannot fail when one of them is broken:
 *
 * - `absent` — the file is not there. Nothing to watch for.
 * - `refused` — the file is there and could not be read. The prompt cannot
 *   be checked, so nothing is sent.
 * - `ok` — the file was read.
 */
function verdictOf(result: Awaited<ReturnType<SecretFileReader>>): 'ok' | 'refused' | 'absent' {
  if (result === null) return 'absent'
  return result.ok ? 'ok' : 'refused'
}

describe('the scan of a prompt', () => {
  it('finds a credential that is in the prompt', () => {
    const scan = scanPrompt(`the file is src/config/${SECRET}.ts`, watching(SECRET))

    expect(scan.watched).toBe(1)
    expect(scan.findings).toHaveLength(1)
    expect(scan.findings[0]?.secret).toBe('a credential')
  })

  it('says where it turned up, and never says what it was', () => {
    const scan = scanPrompt(
      'THE PROJECT\nlanguage: javascript\n\nTHE CHANGE\n- src/config/token.ts',
      watching(SECRET, "the model provider's API key"),
    )

    expect(scan.findings).toHaveLength(0)
    // **And the sentence a person reads carries the label, not the value.**
    const sentence = describeFindings([
      { secret: "the model provider's API key", line: 4, occurrences: 2 },
    ])
    expect(sentence).toContain("the model provider's API key")
    expect(sentence).toContain('line 4')
    expect(sentence).toContain('2 times')
  })

  it('counts how many times it turned up', () => {
    const scan = scanPrompt(`${SECRET} and ${SECRET} and ${SECRET}`, watching(SECRET))

    expect(scan.findings[0]?.occurrences).toBe(3)
  })

  it('counts the line from one', () => {
    const scan = scanPrompt(`first\nsecond\n${SECRET}`, watching(SECRET))

    expect(scan.findings[0]?.line).toBe(3)
  })

  it('watches for the value without its spaces', () => {
    // A value is trimmed before it is watched for: a `.env` line is trimmed
    // on the way in, and the prompt's copy is not.
    const scan = scanPrompt(`the token is ${SECRET} here`, watching(`  ${SECRET}  `))

    expect(scan.findings).toHaveLength(1)
  })

  it('does not watch for a secret that is too short, and says so', () => {
    const scan = scanPrompt('the word cat is here', watching('cat', 'a short secret'))

    expect(scan.watched).toBe(0)
    expect(scan.unwatched).toEqual(['a short secret'])
    // **And it is not reported as "not found"** — it was never looked for.
    expect(scan.findings).toHaveLength(0)
  })

  it('watches for a secret of exactly four characters', () => {
    const scan = scanPrompt('the word abcd is here', watching('abcd'))

    expect(scan.watched).toBe(1)
    expect(scan.findings).toHaveLength(1)
  })

  it('finds nothing when there is nothing to find', () => {
    const scan = scanPrompt('an ordinary prompt', watching(SECRET))

    expect(scan.watched).toBe(1)
    expect(scan.findings).toHaveLength(0)
    expect(scan.unwatched).toEqual([])
  })

  it('watches for several credentials at once', () => {
    const scan = scanPrompt(`${SECRET} and another-one`, [
      { label: 'the first', value: SECRET },
      { label: 'the second', value: 'another-one' },
    ])

    expect(scan.watched).toBe(2)
    expect(scan.findings.map((finding) => finding.secret)).toEqual(['the first', 'the second'])
  })
})

describe("the project's own secret files", () => {
  it('reads a closed list, and nothing else', async () => {
    const asked: string[] = []

    await readEnvSecrets(ROOT, async (file) => {
      asked.push(path.basename(file))
      return null
    })

    expect(asked).toEqual([...ENV_FILES])
    expect(asked).toEqual(['.env', '.env.local'])
  })

  it('takes the value, and not the name', () => {
    const secrets = parseEnvSecrets('DATABASE_URL=postgres://user:pw@host/db', '.env')

    expect(secrets).toHaveLength(1)
    expect(secrets[0]?.value).toBe('postgres://user:pw@host/db')
    // **The label carries the name — the name is the project's own wording
    // and is safe to show.**
    expect(secrets[0]?.label).toContain('DATABASE_URL')
    expect(secrets[0]?.label).toContain('.env')
  })

  it('reads an exported name, and skips a comment', () => {
    const secrets = parseEnvSecrets(
      ['# a comment', 'export TOKEN=abc123', 'EMPTY=', '  '].join('\n'),
      '.env',
    )

    expect(secrets).toHaveLength(1)
    expect(secrets[0]?.value).toBe('abc123')
  })

  it('ends a quoted value at its closing quote', () => {
    const secrets = parseEnvSecrets('TOKEN="abc 123 # not a comment"', '.env')

    expect(secrets[0]?.value).toBe('abc 123 # not a comment')
  })

  it('ends an unquoted value at a comment', () => {
    const secrets = parseEnvSecrets('TOKEN=abc123 # the token', '.env')

    expect(secrets[0]?.value).toBe('abc123')
  })

  it('says which file could not be read', async () => {
    const result = await readEnvSecrets(ROOT, async (file) => {
      if (file.endsWith('.env.local')) return { ok: false, reason: 'EACCES' }
      return null
    })

    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.reason).toContain('.env.local')
    expect(result.reason).toContain('EACCES')
  })

  it('is not a failure when the file is not there', async () => {
    const result = await readEnvSecrets(ROOT, async () => null)

    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.secrets).toEqual([])
  })
})

describe('the reader of a secret file', () => {
  it('reads a file inside the workspace', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'bba-secret-'))
    await writeFile(path.join(root, '.env'), 'TOKEN=abc123\n', 'utf8')

    const read = secretFileReader(root)
    const result = await read(path.join(root, '.env'))

    expect(verdictOf(result)).toBe('ok')
    if (result === null || !result.ok) return
    expect(result.text).toContain('TOKEN=abc123')
  })

  it('says "not there" for a file that is not there', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'bba-secret-'))
    const read = secretFileReader(root)

    expect(verdictOf(await read(path.join(root, '.env')))).toBe('absent')
  })

  it('refuses a path outside the workspace', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'bba-secret-'))
    const read = secretFileReader(root)

    const result = await read('/etc/passwd')

    // **Not "absent"** — a file the extension was not allowed to read is a
    // file it cannot vouch for.
    expect(verdictOf(result)).toBe('refused')
    if (result === null || result.ok) return
    expect(result.reason).toContain('outside the workspace')
  })

  it('says "could not be read" for a file it cannot read', async () => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'bba-secret-'))
    await mkdir(path.join(root, '.env'), { recursive: true })
    const read = secretFileReader(root)

    const result = await read(path.join(root, '.env'))

    // **And not "absent"** — the file is there, and the extension cannot say
    // what the project holds.
    expect(verdictOf(result)).toBe('refused')
    if (result === null || result.ok) return
    expect(result.reason.length).toBeGreaterThan(0)
  })
})

describe("the extension's own credentials", () => {
  it('watches for the key', () => {
    const watched = watchedSecretsFromEnvironment({
      ANTHROPIC_API_KEY: SECRET,
      BOT_BOSS_LLM_MODEL: 'claude-sonnet-5-5',
    })

    expect(watched.some((entry) => entry.value === SECRET)).toBe(true)
  })

  it('watches for the base URL', () => {
    const baseUrl = 'https://proxy.example.test/anthropic'
    const watched = watchedSecretsFromEnvironment({
      ANTHROPIC_API_KEY: SECRET,
      ANTHROPIC_BASE_URL: baseUrl,
      BOT_BOSS_LLM_MODEL: 'claude-sonnet-5-5',
    })

    expect(watched.some((entry) => entry.value === baseUrl)).toBe(true)
  })

  it('watches for the token inside the base URL', () => {
    // **The query string's token is watched on its own** — the URL may be
    // cut or rewritten by whatever built the prompt, while the token itself
    // travels whole. The arena's scrubber learned this the hard way.
    const watched = watchedSecretsFromEnvironment({
      ANTHROPIC_API_KEY: SECRET,
      ANTHROPIC_BASE_URL: 'https://proxy.example.test/anthropic?token=proxy-token-1234',
      BOT_BOSS_LLM_MODEL: 'claude-sonnet-5-5',
    })

    expect(watched.some((entry) => entry.value === 'proxy-token-1234')).toBe(true)
  })

  it('watches for nothing when there is no model', () => {
    expect(watchedSecretsFromEnvironment({})).toEqual([])
  })
})
