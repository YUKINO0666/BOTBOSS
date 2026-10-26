/**
 * The credential scrubber.
 *
 * M3-T1's rule is short: *"credentials never logged"*, and its named test is
 * *"the adapter never returns a credential in any error string"*. This module
 * is how that test is passed — not by hoping no error ever mentions the key,
 * but by making it **impossible for a key to survive a trip through a
 * message**.
 *
 * Why it has to be here and not in the adapter: an error string is written in
 * one place and read in another. The adapter catches whatever the provider
 * threw, and the provider's error messages are not under our control — the
 * HTTP layer, the SDK, the proxy in between all get a say in what a failure
 * looks like. Some of them echo the request. So the scrubbing happens at the
 * boundary where the string becomes visible, and it happens to **every** string
 * the adapter returns, not only to the ones we expect to be dangerous.
 *
 * Three defences, in order of how well they know the secret:
 *
 * 1. **The secret itself.** The adapter knows the key it was given, so it can
 *    replace that exact string wherever it appears — and, when that secret is
 *    a URL, the credentials hiding in its query string as well. A proxy URL
 *    with a token in it is one secret on the way in and two on the way out.
 * 2. **The shape of a credential.** A key that came from somewhere else — a
 *    proxy's token, a key in a URL, a second provider's key — is not known to
 *    the adapter, but it still looks like a credential. `sk-ant-…`,
 *    `x-api-key: …` and `Bearer …` are scrubbed by shape.
 * 3. **Nothing at all.** A string that is too short to be a credential is
 *    left alone, because redacting a three-letter string would garble every
 *    message it appears in and make the logs useless.
 *
 * Pure: no I/O, no framework. Server-only by folder, but nothing here is
 * secret itself — the *secrets* are, and they are passed in.
 */

/** What a redacted secret is replaced with. */
export const REDACTED = '[redacted]'

/**
 * The shortest string treated as a secret.
 *
 * Below this, a "secret" is more likely to be a word in a sentence than a
 * credential, and replacing every occurrence of it would make the message
 * unreadable. Four characters is low enough for a test key and high enough to
 * spare ordinary words.
 */
const MIN_SECRET_LENGTH = 4

/**
 * Replace every occurrence of each secret, and anything that looks like a
 * credential.
 *
 * The secrets are replaced **first** and the shapes are scrubbed **after**,
 * so a secret that is itself shaped like a credential is replaced before the
 * pattern rules get a chance to mangle it.
 */
export function redactSecrets(
  text: string,
  secrets: readonly (string | undefined | null)[],
): string {
  let out = text

  for (const secret of secrets) {
    if (typeof secret !== 'string') continue
    const trimmed = secret.trim()
    if (trimmed.length < MIN_SECRET_LENGTH) continue
    out = out.split(trimmed).join(REDACTED)
    // A secret that is a **URL** may carry another credential inside it: a
    // proxy's token in the query string. An error message may quote that
    // token without the URL around it, and then replacing the whole URL
    // would not catch it. So the parts are scrubbed too, not only the whole.
    for (const part of credentialParts(trimmed)) {
      out = out.split(part).join(REDACTED)
    }
  }

  return redactCredentialShaped(out)
}

/**
 * The credentials hiding inside a secret that is a URL.
 *
 * Only the query string is looked at. A path is part of the URL itself, and
 * the URL is replaced whole when it appears; a query value is a secret of
 * its own, and it may travel without the URL that carried it. A value
 * shorter than `MIN_SECRET_LENGTH` is left alone, for the same reason a
 * short secret is: replacing every occurrence of it would garble the
 * message.
 */
export function credentialParts(secret: string): string[] {
  let url: URL
  try {
    url = new URL(secret)
  } catch {
    return []
  }

  const parts: string[] = []
  for (const [, value] of url.searchParams) {
    if (value.length >= MIN_SECRET_LENGTH) parts.push(value)
  }
  return parts
}

/**
 * Scrub anything that **looks** like a credential, whether or not we know its
 * value.
 *
 * The three shapes are the ones that actually turn up: an Anthropic key, a
 * header carrying a key, and a bearer token. Each is replaced with the
 * marker, and the name of the header is kept — a message that says
 * `x-api-key: [redacted]` still says *which* credential was involved, which
 * is what a reader needs.
 */
export function redactCredentialShaped(text: string): string {
  return text
    .replace(/sk-ant-[A-Za-z0-9_-]{4,}/g, REDACTED)
    .replace(
      /(x-api-key|authorization|api[-_]?key)(\s*[:=]\s*)"?(?:Bearer\s+)?[^\s",}]+/gi,
      `$1$2${REDACTED}`,
    )
    .replace(/\bBearer\s+[^\s",}]+/gi, `Bearer ${REDACTED}`)
}

/**
 * The message of a thrown value, in words.
 *
 * Never `String(error)` for an `Error`, because that gives `"Error: "` in
 * front of the message and nothing at all for an object that is not an error.
 */
export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  try {
    return JSON.stringify(error) ?? String(error)
  } catch {
    return String(error)
  }
}

/**
 * Scrub every string inside an answer.
 *
 * The error messages were scrubbed; the **answer** was not, and the answer is
 * the part that matters. A model's answer is a **plan**, and a plan's words
 * go everywhere: into a field the runner types, into a needle it looks for, a
 * label it names a screenshot with, a URL it navigates to. A plan is written
 * by a model that was shown the target's pages — so if a credential is on a
 * page, the model may copy it into the plan, and from there into the
 * evidence.
 *
 * So the whole answer is walked and every string in it is scrubbed, with the
 * same rules as a message: the secrets the adapter was given, and anything
 * shaped like a credential.
 *
 * **The shape of the answer does not change.** Only the strings inside it are
 * replaced, so a value that fitted the schema before still fits it after —
 * a plan that named a credential now names `[redacted]` instead, and a person
 * approving the plan sees that.
 *
 * The **keys** are left alone: the shape of the answer is the schema's, and a
 * key is a field name (`header`, `cookie`), not a value.
 */
export function redactAnswer<T>(value: T, secrets: readonly (string | undefined | null)[]): T {
  if (typeof value === 'string') {
    return redactSecrets(value, secrets) as T
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactAnswer(item, secrets)) as T
  }

  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = redactAnswer(item, secrets)
    }
    return out as T
  }

  return value
}
