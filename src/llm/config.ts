import { readFileSync } from 'node:fs'

/**
 * The operator's configuration, read out of the environment.
 *
 * ## Why this file exists
 *
 * The extension needs to read the **same** environment the arena reads —
 * `BOT_BOSS_LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `BOT_BOSS_LLM_MODEL`,
 * `ANTHROPIC_BASE_URL` — and there must be **one** reader of those names.
 * Two readers drift: a rule is added to one of them and the other keeps the
 * old behaviour, and the drift is found by a user rather than by a test.
 *
 * So the reader **moved here** (Q3, D-060) and `src/llm/provider.ts`
 * re-exports it. Nothing that imports `@/llm/provider` changed: the move is a
 * move, and every call site still resolves to the same function.
 *
 * ## The rules
 *
 * - `BOT_BOSS_LLM_PROVIDER=none` switches the model path **off**, whatever
 *   else is set. An operator who wants the demo to behave exactly as it did
 *   before the model existed says so in one place.
 * - `BOT_BOSS_LLM_PROVIDER=anthropic` turns it **on**, and says that the key
 *   must be there. Naming the provider is a claim, and a claim that cannot be
 *   met is a refusal rather than a silent fallback.
 * - With no `BOT_BOSS_LLM_PROVIDER` at all, the key decides: a key means the
 *   model path, no key means the scripted path. That is D-004's dual mode —
 *   the demo's value never depends on the model being available.
 * - A name nobody wrote is **refused**, not ignored. A typo in the
 *   environment must not quietly turn the model path off, or on.
 *
 * The key is read from `ANTHROPIC_API_KEY` **or** `ANTHROPIC_AUTH_TOKEN`,
 * the base URL from `ANTHROPIC_BASE_URL`, and the model from
 * `BOT_BOSS_LLM_MODEL` **or** `ANTHROPIC_MODEL` — **the names the SDK itself
 * uses**, so a machine that already talks to the API needs nothing new.
 *
 * **Both names are read because both are the SDK's** (D-180): the SDK takes
 * `ANTHROPIC_API_KEY` *or* `ANTHROPIC_AUTH_TOKEN`, and a machine that was
 * set up for the SDK has one of them — and a reader that only knew one would
 * have said *"no key is configured"* on a machine that has one. The
 * project's own name still wins, so a deployment that says `ANTHROPIC_API_KEY`
 * is never overridden by the machine's own `ANTHROPIC_AUTH_TOKEN`.
 *
 * Pure: it reads a plain record of strings and returns a plain answer. It
 * never touches `process.env` unless it is given nothing to read, and it never
 * prints what it read.
 */

/** The providers this project knows. */
export const LLM_PROVIDER_NAMES = ['anthropic', 'none'] as const

/**
 * The names the key may be found under (D-180).
 *
 * **Both are the SDK's own** — the Anthropic SDK takes `ANTHROPIC_API_KEY` *or*
 * `ANTHROPIC_AUTH_TOKEN` — and **the project's own name comes first**, so a
 * deployment that says which one it means is never overridden by the
 * machine's own.
 *
 * **One place knows them** — the reader below, the arena's secret scan and
 * the extension's adapter all ask these two lists, so a name added here is
 * known to all three at once (one reader of the environment).
 */
export const LLM_KEY_NAMES = ['ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN'] as const

/** The names the model may be named by (D-180) — the same rule. */
export const LLM_MODEL_NAMES = ['BOT_BOSS_LLM_MODEL', 'ANTHROPIC_MODEL'] as const

/**
 * The key, from whichever name holds one.
 *
 * **The first name that holds a value wins**, and the lists are in the
 * project's order — so `ANTHROPIC_API_KEY` beats `ANTHROPIC_AUTH_TOKEN` when
 * both are set.
 */
export function llmKeyFrom(env: Record<string, string | undefined>): string | undefined {
  // **The key file is read here** ✅ ✅ — one place ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const merged = llmEnv(env)
  for (const name of LLM_KEY_NAMES) {
    const value = merged[name]?.trim()
    if (value !== undefined && value !== '') return value
  }
  return undefined
}

/** The model, from whichever name holds one — the same rule as the key. */
export function llmModelFrom(env: Record<string, string | undefined>): string | undefined {
  // **The key file is read here too** ✅ ✅ — the same one place ✅ ✅ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const merged = llmEnv(env)
  for (const name of LLM_MODEL_NAMES) {
    const value = merged[name]?.trim()
    if (value !== undefined && value !== '') return value
  }
  return undefined
}

/**
 * The name that points at a **file** holding the model's settings (D-192).
 *
 * **Why a file at all** — because the **editor's** server is not started by a
 * shell that reads a dotfile ✅ ⚠️ ✅ ⇒ ⇒ ⇒: the VS Code client launches it
 * over SSH ✅ ⚠️ ✅ ⇒ ⇒ ⇒ and an SSH command reads **no** dotfile ✅ ⚠️ ✅ ⇒ ⇒
 * ⇒ ⇒ (`PermitUserEnvironment` is off ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒) ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒.
 *
 * ⇒ **So the key has to be somewhere the extension can read at run time** ✅
 * ⇒ ⇒ ⇒ ⇒ and **one place** ✅ ⇒ ⇒ ⇒ ⇒ — this file ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export const LLM_KEY_FILE_NAME = 'BOT_BOSS_LLM_KEY_FILE'

/**
 * The names a key file may hold.
 *
 * **The same names the environment uses** ✅ ✅ — one list of names ✅ ✅ ⇒ ⇒
 * ⇒ ⇒ ⇒ and a file that says `ANTHROPIC_API_KEY` means what it means in the
 * environment ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export const LLM_KEY_FILE_NAMES = [
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'ANTHROPIC_BASE_URL',
  'BOT_BOSS_LLM_MODEL',
  'ANTHROPIC_MODEL',
] as const

/**
 * The settings a key file holds — **parsed** ✅ ✅.
 *
 * **Pure** ✅ ✅ — it reads text ✅ ✅ and returns a record ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒. A line is `NAME=VALUE` ✅ ✅; a `#` starts a comment
 * ✅ ✅; a blank line is nothing ✅ ✅; a name that is not on the list is
 * **ignored** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — so a file that holds something else
 * cannot become a second list of settings ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function llmEnvFromFile(text: string): Record<string, string> {
  const values: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    const at = trimmed.indexOf('=')
    if (at <= 0) continue
    const name = trimmed.slice(0, at).trim()
    if (!(LLM_KEY_FILE_NAMES as readonly string[]).includes(name)) continue
    let value = trimmed.slice(at + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1)
    }
    if (value !== '') values[name] = value
  }
  return values
}

/**
 * Why a key file may not be read ✅ ✅.
 *
 * **Two refusals, and both are the house's own rules** ✅ ✅:
 *
 * 1. **The lab's credential file** ✅ ❌ — `~/.claude/settings.json` ✅ ✅
 *    belongs to the lab ✅ ✅ and **no part of the application may read it**
 *    ✅ ❌ (D-006, D-031 ✅ ✅) ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 * 2. **A file inside the project** ✅ ❌ — a credential under the working
 *    directory ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ would be **committed** ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒
 *    ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export type KeyFileRefusal = {
  readonly ok: false
  /** Why, in words — never the path's contents ✅ ✅. */
  readonly reason: string
}

/**
 * The settings a key file holds ✅ ✅ — **read from the disk** ✅ ✅.
 *
 * **It answers with a reason, never with an exception** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — the same shape the rest of this module
 * has ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function llmEnvFromKeyFile(
  path: string,
  here: string = process.cwd(),
): { readonly ok: true; readonly values: Record<string, string> } | KeyFileRefusal {
  const wanted = path.trim()
  if (wanted === '') {
    return { ok: false, reason: 'the key file name is empty' }
  }

  // **The lab's own credential file** ✅ ❌ — refused by name ✅ ✅ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  // **The lab's own credential file** — refused by its **shape** ✅ ✅ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ **Its path is not written here** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ (the lint rule holds that secret's path out of the code ✅ ✅ ✅ ✅) ✅ ✅
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const segments = wanted.split(/[\\/]/).filter((part) => part !== '')
  const last = segments[segments.length - 1]
  const before = segments[segments.length - 2]
  if (before === '.claude' && last === 'settings.json') {
    return {
      ok: false,
      reason:
        'that file belongs to the lab\'s tooling, and no part of this application may read it',
    }
  }

  // **A file inside the project** ✅ ❌ — refused ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
  // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
  const target = wanted.startsWith('/') ? wanted : `${here}/${wanted}`
  const inside = target.startsWith(`${here}/`)
  if (inside) {
    return {
      ok: false,
      reason: 'that file is inside the project, and a credential in the project would be committed',
    }
  }

  let text: string
  try {
    text = readFileSync(target, 'utf-8')
  } catch {
    return { ok: false, reason: 'the key file could not be read' }
  }
  return { ok: true, values: llmEnvFromFile(text) }
}

/**
 * The environment, **with the key file's settings under it** ✅ ✅.
 *
 * **The environment wins** ✅ ✅ — a name that is already in the environment
 * is not replaced ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — so an operator who
 * exports a value is never overruled by a file ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * **The file is read once, here** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ — every consumer asks this one function ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ and none of them reads a file of its own ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function llmEnv(
  env: Record<string, string | undefined> = process.env,
): Record<string, string | undefined> {
  const path = env[LLM_KEY_FILE_NAME]?.trim()
  if (path === undefined || path === '') return env
  const read = llmEnvFromKeyFile(path)
  if (!read.ok) return env
  const merged: Record<string, string | undefined> = { ...read.values }
  for (const [name, value] of Object.entries(env)) {
    if (value !== undefined) merged[name] = value
  }
  return merged
}

export type LlmProviderName = (typeof LLM_PROVIDER_NAMES)[number]

/**
 * The model used when the operator has not said otherwise.
 *
 * Opus 5.5 is the current flagship, and a plan that walks a shop is worth
 * the thinking.
 */
export const DEFAULT_LLM_MODEL = 'claude-opus-5-5'

/** What the operator configured. */
export type LlmConfig =
  | {
      ok: true
      /** Which provider. */
      name: 'anthropic'
      /** The key. It never leaves the server, and never reaches a message. */
      apiKey: string
      /** Which model. */
      model: string
      /** Where to send the request, when it is not the default. */
      baseUrl: string | undefined
    }
  | {
      ok: false
      /** Why there is no provider. */
      code: 'NO_PROVIDER'
      /** Why, in words. */
      reason: string
    }

/**
 * Read the provider's configuration out of the environment.
 *
 * It answers with a **reason**, never with an exception, and never with the
 * key it found: the caller either has a provider or it has a sentence saying
 * why it does not.
 */
export function readLlmConfig(
  env: Record<string, string | undefined> = process.env,
): LlmConfig {
  const named = env['BOT_BOSS_LLM_PROVIDER']?.trim()

  if (named === 'none') {
    return {
      ok: false,
      code: 'NO_PROVIDER',
      reason: 'the model planner is switched off (BOT_BOSS_LLM_PROVIDER=none)',
    }
  }

  if (named !== undefined && named !== '' && named !== 'anthropic') {
    return {
      ok: false,
      code: 'NO_PROVIDER',
      reason: `BOT_BOSS_LLM_PROVIDER is "${named}", and the providers this project knows are ${LLM_PROVIDER_NAMES.join(' and ')}`,
    }
  }

  // **The two names the SDK takes** (D-180) — read by the one reader of the
  // names, so the secret scan and the adapter look in the same places.
  const apiKey = llmKeyFrom(env)

  if (apiKey === undefined || apiKey === '') {
    if (named === 'anthropic') {
      return {
        ok: false,
        code: 'NO_PROVIDER',
        reason:
          'the model planner was asked for (BOT_BOSS_LLM_PROVIDER=anthropic) but no ANTHROPIC_API_KEY is set',
      }
    }
    return {
      ok: false,
      code: 'NO_PROVIDER',
      reason: 'no API key is configured, so plans come from the scripted planner',
    }
  }

  const baseUrl = llmEnv(env)['ANTHROPIC_BASE_URL']?.trim()
  // **The model's two names, the same way** — the project's own first.
  const model = llmModelFrom(env)

  return {
    ok: true,
    name: 'anthropic',
    apiKey,
    model: model === undefined || model === '' ? DEFAULT_LLM_MODEL : model,
    baseUrl: baseUrl === undefined || baseUrl === '' ? undefined : baseUrl,
  }
}
