/**
 * The arena's **own identity** (M11-T3 — the limited white-label).
 *
 * ## What this is
 *
 * A deployment may put **its own name** on the arena ✅ — the name the room
 * shows, the name the export's title carries ✅ — and **its own accent** ✅.
 * That is the whole of it ✅: **limited** ✅, on purpose ✅.
 *
 * ## What it may not reach
 *
 * - **The target's words** ✅ — the shop's copy ✅, and the words a **finding**
 *   is read through ✅ (*"Subtotal"* ✅, *"In stock"* ✅) are the **shop's** ✅
 *   (D-085 ✅). A deployment's name is a label on the **room** ✅, and the room
 *   is not the shop ✅.
 * - **The game's nouns** ✅ — *"shield"* ✅, *"probe"* ✅ — are **one thing,
 *   one word, in one place** ✅ (D-150 ✅), and the brand is not that place ✅.
 * - **The product's role** ✅ — the model's **system prompt** ✅ says what the
 *   arena *is* ✅ (*"You write test plans for BOT BOSS ARENA"* ✅), and that is
 *   the **product** ✅, not the deployment's label ✅. A room with another name
 *   on the door is still the same product ✅.
 *
 * ## The accent is a **closed set**
 *
 * The accent is **never** a colour a person wrote ✅ — it is the **name** of
 * one ✅, and the room's stylesheet holds the colours ✅. So a deployment
 * cannot put a colour in the room that the design never chose ✅, cannot put
 * **markup** in the page ✅, and cannot break the contrast the design worked
 * out ✅. **A name that can lie is worse than no name** ✅ (rule 8 ✅), and a
 * colour that can be anything is a colour that can be wrong ✅.
 *
 * ## Pure
 *
 * No I/O, no framework ✅ — the brand is **data** ✅, and data can be checked
 * by a test that never opens a browser ✅.
 */

/** The accents the room knows. The **name** of each, never its colour. */
export const BRAND_ACCENTS = ['cyan', 'amber', 'violet', 'rose'] as const

/** One of the room's accents. */
export type BrandAccent = (typeof BRAND_ACCENTS)[number]

/** The accent the room wears when a deployment names none. */
export const DEFAULT_BRAND_ACCENT: BrandAccent = 'cyan'

/** The name the room wears when a deployment names none. */
export const DEFAULT_BRAND_NAME_EN = 'BOT BOSS ARENA'

/**
 * How long a name may be.
 *
 * **A name is a label** ✅ — it goes in a title ✅, a heading ✅ and a line of
 * a Markdown file ✅, and a name longer than this is not a label ✅ but a
 * paragraph that breaks every one of them ✅.
 */
export const MAX_BRAND_NAME_CHARS = 60

/** The room's identity, as a deployment may change it. */
export type Brand = {
  /** The name, in English. */
  readonly nameEn: string
  /** The name, in Thai. Falls back to the English one when a deployment names none. */
  readonly nameTh: string
  /** Which accent the room wears. */
  readonly accent: BrandAccent
}

/**
 * The room's own identity, unchanged.
 *
 * **The default is the product's** ✅ — a deployment that says nothing gets
 * the arena this project ships ✅, and a deployment that says something gets
 * its own ✅.
 */
export function defaultBrand(): Brand {
  return {
    nameEn: DEFAULT_BRAND_NAME_EN,
    // **The Thai name falls back to the English one** ✅ — and **always** ✅,
    // so there is **one** rule ✅ and **one** answer ✅ to *"what is the room
    // called"* ✅ ✅. A deployment that names the room in Thai sets it ✅ ✅.
    nameTh: DEFAULT_BRAND_NAME_EN,
    accent: DEFAULT_BRAND_ACCENT,
  }
}

/** What the parser answers. */
export type BrandResult = { ok: true; brand: Brand } | { ok: false; reason: string }

/**
 * Read the room's identity out of the environment.
 *
 * **The refusals say what is wrong** ✅ — a name that is too long ✅, a name
 * that carries a control character ✅, an accent the room does not wear ✅ —
 * and each names the thing that is wrong ✅ ✅.
 *
 * **An unset name is not a refusal** ✅ — it is the product's own name ✅ ✅.
 * Only a name that is **there and cannot be used** is refused ✅.
 */
export function parseBrand(env: Record<string, string | undefined>): BrandResult {
  const nameEn = readName(env['BOT_BOSS_ARENA_NAME'], DEFAULT_BRAND_NAME_EN)
  if (!nameEn.ok) return { ok: false, reason: nameEn.reason }

  // **The Thai name is optional** ✅ — and when it is absent the English one
  // stands in for it ✅, because a deployment that names the room in one
  // language should not be refused for the other ✅.
  const nameTh = readName(env['BOT_BOSS_ARENA_NAME_TH'], nameEn.value)
  if (!nameTh.ok) return { ok: false, reason: nameTh.reason }

  const accent = readAccent(env['BOT_BOSS_ARENA_ACCENT'])
  if (!accent.ok) return { ok: false, reason: accent.reason }

  return { ok: true, brand: { nameEn: nameEn.value, nameTh: nameTh.value, accent: accent.value } }
}

/** A name, or the reason it cannot be one. */
function readName(
  raw: string | undefined,
  fallback: string,
): { ok: true; value: string } | { ok: false; reason: string } {
  if (raw === undefined) return { ok: true, value: fallback }
  const trimmed = raw.trim()
  // **An empty name is no name** ✅ — and no name is the fallback ✅.
  if (trimmed === '') return { ok: true, value: fallback }

  if (trimmed.length > MAX_BRAND_NAME_CHARS) {
    return {
      ok: false,
      reason: `the arena's name is ${trimmed.length} characters long, and a name may be at most ${MAX_BRAND_NAME_CHARS}`,
    }
  }

  // **A control character** ✅ — a newline in a name would break the title,
  // the heading and the file's first line ✅, and it is never a name ✅.
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) {
    return { ok: false, reason: "the arena's name carries a control character" }
  }

  return { ok: true, value: trimmed }
}

/** The accent, or the reason it cannot be one. */
function readAccent(raw: string | undefined): { ok: true; value: BrandAccent } | { ok: false; reason: string } {
  if (raw === undefined) return { ok: true, value: DEFAULT_BRAND_ACCENT }
  const trimmed = raw.trim().toLowerCase()
  if (trimmed === '') return { ok: true, value: DEFAULT_BRAND_ACCENT }

  const known = BRAND_ACCENTS.find((accent) => accent === trimmed)
  if (known === undefined) {
    return {
      ok: false,
      reason: `the accent "${trimmed}" is not one this room wears — the accents are ${BRAND_ACCENTS.join(', ')}`,
    }
  }
  return { ok: true, value: known }
}
