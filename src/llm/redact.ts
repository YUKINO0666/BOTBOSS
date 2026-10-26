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
 *    replace that exact string wherever it appears.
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
  }

  return redactCredentialShaped(out)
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
