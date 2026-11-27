import type { WatchedSecret } from '@/domain/evidence/secret-scan'
import { anthropicProvider } from '@/llm/anthropic'
import { llmKeyFrom, readLlmConfig } from '@/llm/config'
import type { LlmProvider } from '@/llm/provider'
import { credentialParts, redactSecrets } from '@/llm/redact'

/**
 * The extension's model path (E3-T1, D-069 option **A**).
 *
 * > The **AI Planner Adapter** — the arena's `LlmProvider` seam, imported:
 * > the Zod schema travels with the request, the failures are **named**, the
 * > credential never travels back out (`redactAnswer` over the answer's whole
 * > shape).
 *
 * ## What this module is, and what it is not
 *
 * It is **the extension's door to a model**, and it is deliberately thin:
 *
 * - **One implementation.** The Anthropic call is the arena's, imported — not
 *   a second copy (D-056, D-069). The extension's bundle therefore *carries*
 *   the SDK, which is a **price** and not a secret: D-069 measured it and the
 *   PM approved it.
 * - **One reader of the environment.** `readLlmConfig` is the arena's, so
 *   `BOT_BOSS_LLM_PROVIDER`, `ANTHROPIC_API_KEY`, `BOT_BOSS_LLM_MODEL` and
 *   `ANTHROPIC_BASE_URL` mean the same thing in both products (D-060). Two
 *   readers drift, and the drift is found by a user rather than by a test.
 * - **One refusal.** When there is no provider, this **refuses** with the
 *   reason the reader gave. It does **not** fall back to the scripted plan
 *   and call it something else — that is the project's rule 8, and a label
 *   that can lie is worse than no label (D-046, D-067).
 *
 * ## The credential's path, in one line
 *
 * `environment → readLlmConfig → anthropicProvider → the request`, and **no
 * further**. The key is **not** in the value this module returns: what comes
 * back is either a provider or a sentence. That is the whole of the
 * extension's own contribution to the credential's safety, and it is a
 * *shape*, not a promise: the thing that comes back cannot carry the key
 * because the shape has no place to put it.
 *
 * The provider itself scrubs **both** ways out — the answer and every message
 * (the arena's `redactAnswer` and `redactSecrets`) — and that is proved
 * again on this side, over a real socket, because the extension's plans are
 * the extension's own.
 *
 * ## Where this may live
 *
 * **Server-side only** — the extension host, or the headless entry. The
 * editor's webview is untrusted surface, and the lint rule
 * `extension/no-llm-in-ui` keeps the adapter out of it (D-069).
 */

/** What the extension found in the environment. */
export type ModelChoice =
  | {
      /** There is a model. */
      readonly ok: true
      /**
       * The provider — the arena's, through the arena's seam.
       *
       * **It does not carry the key.** The key was handed to the provider and
       * goes no further; a caller that could read it off this object could
       * not, because there is nowhere on it for a key to be.
       */
      readonly provider: LlmProvider
    }
  | {
      /** There is no model, and the reason is in words. */
      readonly ok: false
      /** The named failure — the same name the arena uses. */
      readonly code: 'NO_PROVIDER'
      /** Why, in words a person can be shown. Never carries a credential. */
      readonly reason: string
    }

/**
 * Choose the model, out of the environment.
 *
 * **Pure in everything but the provider it builds**: it reads a plain record
 * of strings and answers with a plain answer. The provider it hands back is
 * the only thing here that can talk to a network — and the credential is
 * inside it, never outside it.
 *
 * The environment may be **given** rather than read, which is what makes the
 * choice testable without a key: a test can hand it a key it invented and a
 * base URL that points at a fake endpoint on this machine.
 */
export function chooseModel(
  env: Record<string, string | undefined> = process.env,
): ModelChoice {
  const config = readLlmConfig(env)

  if (!config.ok) {
    // **The refusal carries the reader's own words.** A reason this project
    // wrote would be a second reader's opinion, and the two would drift.
    //
    // **And the reason is scrubbed before it leaves.** A reason goes to a
    // person and into a report, and the environment is the one place a
    // credential can still be hiding in plain sight — a key typed into
    // `BOT_BOSS_LLM_PROVIDER` by mistake would otherwise be quoted back
    // verbatim. The scrubber knows the key it was given **and** the shapes a
    // credential wears, so a name that looks like a key is scrubbed too.
    return {
      ok: false,
      code: 'NO_PROVIDER',
      // **The key the reader found** (D-180) — **whichever name held it** —
      // so a reason cannot quote a credential because the machine named it
      // the SDK's other way.
      reason: redactSecrets(config.reason, [llmKeyFrom(env)]),
    }
  }

  return {
    ok: true,
    provider: anthropicProvider({
      apiKey: config.apiKey,
      model: config.model,
      ...(config.baseUrl === undefined ? {} : { baseUrl: config.baseUrl }),
    }),
  }
}

/**
 * The credentials the extension holds, as things to **watch for**.
 *
 * > the extension's **own** credential — the key it hands the model provider
 * > — must never travel back out inside the prompt
 *
 * ## What is watched, and why these three
 *
 * - **The API key.** The obvious one: a project that wrote the key into a
 *   script would have the extension show it to a model.
 * - **The base URL.** A proxy's address can carry a token in its **query
 *   string** — the arena learned this the hard way (D-047): the scrubber
 *   missed it, and a token in the query reached a message a person read.
 * - **The tokens inside that URL.** Watched **by name**, separately, because
 *   the URL may be cut, shortened or rewritten by whatever built the prompt,
 *   while the token itself travels whole. The arena's `credentialParts` is
 *   the one reader of that rule, so the extension does not have a second.
 *
 * ## When there is no model
 *
 * **Empty.** No provider means no credential, and the scripted path never
 * sends a prompt anyway.
 */
export function watchedSecretsFromEnvironment(
  env: Record<string, string | undefined> = process.env,
): WatchedSecret[] {
  const config = readLlmConfig(env)

  if (!config.ok) return []

  const secrets: WatchedSecret[] = [
    { label: "the model provider's API key", value: config.apiKey },
  ]

  if (config.baseUrl !== undefined) {
    secrets.push({
      label: "the model provider's base URL",
      value: config.baseUrl,
    })

    for (const part of credentialParts(config.baseUrl)) {
      secrets.push({
        label: "a token in the model provider's base URL",
        value: part,
      })
    }
  }

  return secrets
}
