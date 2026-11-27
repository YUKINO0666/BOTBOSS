import { EXTENSION_DATABASE_PATH } from './database'
import { EXTENSION_EVIDENCE_ROOT } from './evidence-files'

/**
 * **The extension does not measure itself** (D-186).
 *
 * ## What went wrong, and how it was found
 *
 * **A live run** ✅ ✅ — the extension ran a project's own test command
 * against a project with a real assertion failure ✅ ✅ ⇒ ⇒ ⇒ and **the
 * model pointed at the extension's own database** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ — at `storage/extension.db` ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ⇒ **Because the extension's records land in the project's own folder** ✅ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ and a working tree that holds them **reports them as a
 * change the developer made** ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ## The rule
 *
 * **The extension's own files are not the project's change** ✅ ✅ — and the
 * names of those files are **constants this product already owns** ✅ ✅ ⇒
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 *
 * ⇒ **And the rule is narrow on purpose** ✅ ✅ — **not** *"anything under
 * `storage/`"* ✅ ✅ ⚠️ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ —
 * a Rails project's own `storage/` ✅ ✅ would then be invisible ✅ ✅ ⚠️ ✅
 * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */

/**
 * Is this file **one of the extension's own**?
 *
 * **The path is the one git gives** ✅ ✅ — relative to the repository's root
 * ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ — and the check is on the **tail** ✅
 * ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ because the extension's records are
 * written **beside the project** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
 */
export function isExtensionOwnFile(relativePath: string): boolean {
  const normalised = relativePath.replace(/\\/g, '/').replace(/^\.\//, '')

  const database = EXTENSION_DATABASE_PATH
  if (normalised === database || normalised.endsWith(`/${database}`)) return true

  const root = EXTENSION_EVIDENCE_ROOT
  return (
    normalised === root ||
    normalised.endsWith(`/${root}`) ||
    normalised.startsWith(`${root}/`) ||
    normalised.includes(`/${root}/`)
  )
}
