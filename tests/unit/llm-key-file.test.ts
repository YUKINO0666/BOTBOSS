import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import {
  LLM_KEY_FILE_NAME,
  llmEnv,
  llmEnvFromFile,
  llmEnvFromKeyFile,
  llmKeyFrom,
  readLlmConfig,
} from '@/llm/config'

/**
 * **The key file** (D-192) — the model path when the shell cannot carry it.
 *
 * ## Why this exists
 *
 * **Measured on 2026-11-26** ✅ — the editor's server is launched over SSH
 * by the VS Code client, and an SSH command reads **no** dotfile
 * (`PermitUserEnvironment` is off) ⇒ the server had **no** key ⇒ the
 * extension on the PM's screen used the **scripted** planner.
 *
 * ⇒ **So the key has to be somewhere the extension reads at run time** ✅ —
 * a file, named by one environment name ✅ ⇒ and **one place** reads it ✅.
 *
 * ## The rules this file holds
 *
 * 1. **The file's names are the environment's names** ✅ — one list ✅.
 * 2. **The environment wins** ✅ — an exported value is never overruled.
 * 3. **Two refusals** ✅ — the lab's credential file, and a file inside the
 *    project (a credential in a project would be committed).
 * 4. **The scan must know the key** ✅ — `llmKeyFrom` reads it too, so a
 *    credential in the file cannot leak into the evidence.
 */

const scratch: string[] = []

afterEach(() => {
  for (const directory of scratch) rmSync(directory, { recursive: true, force: true })
})

/** A file outside the project, holding what the operator wrote ✅. */
function aKeyFile(text: string): string {
  const directory = mkdtempSync(join(tmpdir(), 'bba-key-file-'))
  scratch.push(directory)
  const path = join(directory, 'llm.env')
  writeFileSync(path, text, 'utf-8')
  return path
}

describe('the key file is parsed', () => {
  it('reads the names the environment uses', () => {
    const values = llmEnvFromFile(
      [
        '# the lab gateway',
        'ANTHROPIC_BASE_URL=https://example.test/api',
        'ANTHROPIC_AUTH_TOKEN=sk-test-123',
        'ANTHROPIC_MODEL=minimax-m3',
      ].join('\n'),
    )

    expect(values['ANTHROPIC_BASE_URL']).toBe('https://example.test/api')
    expect(values['ANTHROPIC_AUTH_TOKEN']).toBe('sk-test-123')
    expect(values['ANTHROPIC_MODEL']).toBe('minimax-m3')
  })

  it('ignores a name it does not know', () => {
    // **A file that holds something else cannot become a second list** ✅ ✅.
    const values = llmEnvFromFile('PATH=/usr/bin\nHOME=/home/someone\n')

    expect(Object.keys(values)).toEqual([])
  })

  it('takes the quotes off a value', () => {
    const values = llmEnvFromFile('ANTHROPIC_API_KEY="sk-quoted"\n')

    expect(values['ANTHROPIC_API_KEY']).toBe('sk-quoted')
  })
})

describe('the refusals', () => {
  it('refuses the lab’s own credential file', () => {
    // **D-006** ✅ — the lab's file is not the application's to read ✅ ✅.
    const read = llmEnvFromKeyFile('/home/someone/.claude/settings.json', '/tmp')

    expect(read.ok).toBe(false)
    if (read.ok) return
    expect(read.reason).toContain('lab')
  })

  it('refuses a file inside the project', () => {
    // **A credential in the project would be committed** ✅ ✅.
    const read = llmEnvFromKeyFile('config/llm.env', '/home/someone/project')

    expect(read.ok).toBe(false)
    if (read.ok) return
    expect(read.reason).toContain('inside the project')
  })

  it('says so when the file cannot be read', () => {
    const read = llmEnvFromKeyFile('/nowhere/at/all/llm.env', '/tmp')

    expect(read.ok).toBe(false)
    if (read.ok) return
    expect(read.reason).toContain('could not be read')
  })
})

describe('the environment wins', () => {
  it('does not let the file overrule an exported value', () => {
    const path = aKeyFile('ANTHROPIC_MODEL=from-the-file\n')
    const merged = llmEnv({ [LLM_KEY_FILE_NAME]: path, ANTHROPIC_MODEL: 'from-the-environment' })

    expect(merged['ANTHROPIC_MODEL']).toBe('from-the-environment')
  })

  it('brings in what only the file holds', () => {
    const path = aKeyFile('ANTHROPIC_AUTH_TOKEN=sk-from-the-file\n')
    const merged = llmEnv({ [LLM_KEY_FILE_NAME]: path })

    expect(merged['ANTHROPIC_AUTH_TOKEN']).toBe('sk-from-the-file')
  })

  it('leaves the environment alone when no file is named', () => {
    const env = { ANTHROPIC_API_KEY: 'sk-plain' }

    expect(llmEnv(env)).toBe(env)
  })
})

describe('the model path reads the file', () => {
  it('finds the key', () => {
    const path = aKeyFile('ANTHROPIC_AUTH_TOKEN=sk-in-the-file\n')

    expect(llmKeyFrom({ [LLM_KEY_FILE_NAME]: path })).toBe('sk-in-the-file')
  })

  it('configures the provider', () => {
    const path = aKeyFile(
      [
        'ANTHROPIC_AUTH_TOKEN=sk-in-the-file',
        'ANTHROPIC_BASE_URL=https://example.test/api',
        'ANTHROPIC_MODEL=minimax-m3',
      ].join('\n'),
    )

    const config = readLlmConfig({ [LLM_KEY_FILE_NAME]: path })

    expect(config.ok).toBe(true)
    if (!config.ok) return
    expect(config.apiKey).toBe('sk-in-the-file')
    expect(config.baseUrl).toBe('https://example.test/api')
    expect(config.model).toBe('minimax-m3')
  })

  it('still refuses when the file is the lab’s', () => {
    // **The refusal is not a warning** ✅ ✅ — the key is simply not there ✅ ✅.
    const config = readLlmConfig({
      [LLM_KEY_FILE_NAME]: '/home/someone/.claude/settings.json',
    })

    expect(config.ok).toBe(false)
  })
})
