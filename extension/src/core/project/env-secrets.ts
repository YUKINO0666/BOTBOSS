import path from 'node:path'

import type { WatchedSecret } from '@/domain/evidence/secret-scan'

/**
 * The project's own secret files (D-090).
 *
 * > the extension's **own** credential, and the **project's** own — a prompt
 * > that would carry one is not sent
 *
 * ## What is read, and what is not
 *
 * **A closed list: `.env` and `.env.local`, at the root of the workspace.**
 *
 * The list is closed on purpose. A file named `.env` is a file the project
 * wrote down, and its values are the project's own secrets — a database URL
 * with a password in it, an API token, a signing key. **Those are exactly the
 * strings that must not leave the machine.**
 *
 * What is **not** read: everything else. A glob (`.env.*`) would read files
 * the project never meant to be read, and a walk would read a hundred
 * directories looking for a name. **The list is what the project wrote, and
 * the list is short.**
 *
 * ## What a value is
 *
 * The **value** is the secret; the **key** is not. `DATABASE_URL` is a name
 * the project chose, and a name is safe to show; the password inside it is
 * not.
 *
 * The parsing is the ordinary `.env` shape: `KEY=value`, `export KEY=value`,
 * `#` comments, and a value that may be quoted. **A quoted value ends at its
 * closing quote**, and an unquoted one ends at a ` #` — the same rule every
 * dotenv reader uses, and the one a project that wrote `TOKEN=abc # the token`
 * meant.
 *
 * ## What happens when a file cannot be read
 *
 * **A file that is not there is not a failure.** Most projects have no
 * `.env`, and a file that is not there means there is nothing to watch for.
 *
 * **A file that is there and cannot be read is a failure**, and it is a
 * failure that **stops the prompt**: the extension cannot say what the
 * project holds, so it cannot say the prompt is free of it. That is the
 * arena's rule (D-050) applied to the other side of the wire — a scan that
 * could not be done says so, and never tells a reader "nothing was found".
 *
 * Pure: it decides about strings and asks for a file's text through a seam.
 */

/**
 * The files that are read.
 *
 * **A closed list.** A file that is not on it is never read, whatever else
 * the project wrote down.
 */
export const ENV_FILES = ['.env', '.env.local'] as const

/**
 * How a secret file is read.
 *
 * - `null` — the file is **not there**. Nothing to watch for.
 * - `{ ok: false }` — the file **is there and could not be read**. The prompt
 *   cannot be checked, so nothing is sent.
 */
export type SecretFileReader = (
  file: string,
) => Promise<
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly reason: string }
  | null
>

/**
 * The secrets a project's secret files hold.
 *
 * - `{ ok: true }` — the files were read; `secrets` is what they hold.
 * - `{ ok: false }` — a file was there and could not be read; the reason says
 *   which one and why.
 */
export type EnvSecretResult =
  | { readonly ok: true; readonly secrets: readonly WatchedSecret[] }
  | { readonly ok: false; readonly reason: string }

/**
 * Read the project's secret files.
 *
 * **The first file that cannot be read stops the reading** — the result says
 * why, and the caller refuses to send a prompt it could not check.
 */
export async function readEnvSecrets(
  root: string,
  read: SecretFileReader,
): Promise<EnvSecretResult> {
  const secrets: WatchedSecret[] = []

  for (const name of ENV_FILES) {
    const result = await read(path.join(root, name))

    if (result === null) continue
    if (!result.ok) {
      return { ok: false, reason: `${name} could not be read — ${result.reason}` }
    }

    secrets.push(...parseEnvSecrets(result.text, name))
  }

  return { ok: true, secrets }
}

/**
 * The secrets a `.env` file's text holds.
 *
 * **The values, not the names.** A name is the project's own wording and is
 * safe to show; the value is the credential.
 */
export function parseEnvSecrets(text: string, file: string): WatchedSecret[] {
  const secrets: WatchedSecret[] = []

  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue

    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(trimmed)
    if (match === null) continue

    const key = match[1] as string
    const value = valueOf(match[2] ?? '')
    if (value === '') continue

    secrets.push({ label: `the value of ${key} in ${file}`, value })
  }

  return secrets
}

/**
 * The value of one line.
 *
 * **A quoted value ends at its closing quote**, and an unquoted one ends at
 * a ` #` — the rule every dotenv reader uses, and the one a project that
 * wrote `TOKEN=abc # the token` meant.
 */
function valueOf(raw: string): string {
  const trimmed = raw.trim()

  const first = trimmed.charAt(0)
  if (first === '"' || first === "'") {
    const end = trimmed.indexOf(first, 1)
    if (end !== -1) return trimmed.slice(1, end)
  }

  const comment = trimmed.indexOf(' #')
  return comment === -1 ? trimmed : trimmed.slice(0, comment).trim()
}
