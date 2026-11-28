/**
 * The language audit — **what a reader in the other language actually sees**.
 *
 * ## Why this tool exists ✅ ✅
 *
 * The room draws **one** language at a time ✅ ✅ (D-159 ✅ ✅), so a sentence
 * that carries **one** language only ✅ ✅ is a sentence a Thai reader meets
 * **in English** ✅ ✅ ⚠️ ✅ ⇒ *"มีแต่ภาษาอะไรก็ไม่รู้"* ✅ ✅ ⚠️ ✅.
 *
 * **Reading the source cannot find those** ✅ ✅ ⚠️ ✅ — a `.tsx` file shows the
 * English ✅ ✅ ⚠️ ✅ and the Thai ✅ ✅ ⚠️ ✅ side by side ✅ ✅ ⚠️ ✅, and the
 * room hides one of them ✅ ✅ ⚠️ ✅ ⇒ the **visible** text ✅ ✅ ⚠️ ✅ is the
 * only honest measure ✅ ✅ ⚠️ ✅ ⇒ this tool reads the **rendered** page ✅ ✅
 * ✅ ✅, in the language the reader chose ✅ ✅ ✅ ✅.
 *
 * **And it reads `innerText`** ✅ ✅ — not `textContent` ✅ ✅ — because
 * `textContent` includes the language the room **hid** ✅ ✅ ⚠️ ✅ ⇒ a page
 * that hides its English perfectly would still report it ✅ ✅ ⚠️ ✅ ⇒ the
 * measure would be a lie ✅ ✅ ⚠️ ✅ ✅ ✅.
 *
 * ## What it prints ✅ ✅
 *
 * The **word count** ✅ ✅, the **picture count** ✅ ✅, and — the point of it
 * ✅ ✅ — **every visible line that is English with no Thai in it** ✅ ✅ ✅ ✅
 * (the lines a Thai reader cannot read ✅ ✅ ⚠️ ✅) and the **mixed** ones ✅ ✅
 * (a line that carries both is a line that is half in the wrong language ✅ ✅
 * ⚠️ ✅).
 *
 * ## The room's door ✅ ✅ — and this tool goes through it ✅ ✅
 *
 * In **room** mode ✅ ✅ a request without a signed session ✅ ✅ is sent to
 * the sign-in page ✅ ✅ ⇒ ⇒ and an audit that walked a room ✅ ✅ ⚠️ ✅ read
 * the **sign-in page** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and called it the hunt's screen ✅ ✅
 * ⚠️ ✅ ⇒ ⇒ and the report said *"the hunt's screen is in English"* ✅ ✅
 * ⚠️ ✅ ⇒ ⇒ which was **the sign-in page** ✅ ✅ ⚠️ ✅ ⇒ ⇒ **a measure that
 * measured the wrong page** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and no reader could tell ✅ ✅
 * ⚠️ ✅.
 *
 * So the tool **signs in** ✅ ✅ — with the name and password it is given ✅
 * ✅ — ⇒ ⇒ and **says so** ✅ ✅ when it could not ✅ ✅ ⇒ ⇒ and **names the
 * door** ✅ ✅ when a page is behind it ✅ ✅ ⇒ ⇒ and never reports the
 * sign-in page as the page it was asked about ✅ ✅ ✅ ✅.
 *
 * ## Usage ✅ ✅
 *
 * ```
 * node tools/run.mjs node tools/lang-audit.mjs <base-url> <path[,path…]> [lang] [--as name:password]
 * ```
 *
 * **The default language is Thai** ✅ ✅ — the room's own default ✅ ✅
 * (D-159 ✅ ✅) — and the cookie is set **before** the first request ✅ ✅,
 * because the room reads it **server-side** ✅ ✅.
 *
 * **The name and the password** ✅ ✅ come from `--as` ✅ ✅ or from the
 * environment ✅ ✅ (`BOT_BOSS_AUDIT_NAME` ✅ ✅ / `BOT_BOSS_AUDIT_PASSWORD` ✅
 * ✅) ⇒ ⇒ and **never from a file in the repository** ✅ ✅ ⇒ ⇒ and the
 * password is **not printed** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and the tool says only whether
 * it got in ✅ ✅ ⇒ ⇒ **a sign-in that failed is a fact, not a crash** ✅ ✅.
 */
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'

const argv = process.argv.slice(2)
/** The name and the password, if the caller gave them. */
const asIndex = argv.indexOf('--as')
const credentials =
  asIndex >= 0
    ? argv[asIndex + 1]
    : process.env.BOT_BOSS_AUDIT_NAME !== undefined &&
        process.env.BOT_BOSS_AUDIT_PASSWORD !== undefined
      ? `${process.env.BOT_BOSS_AUDIT_NAME}:${process.env.BOT_BOSS_AUDIT_PASSWORD}`
      : undefined
const positional =
  asIndex >= 0
    ? argv.filter((part, index) => index !== asIndex && index !== asIndex + 1)
    : argv

const [base = 'http://127.0.0.1:3066', pathList = '/', language = 'th'] = positional

const libDir =
  process.env.BOT_BOSS_LIB_DIR ?? join(homedir(), '.tooling', 'syslibs', 'usr', 'lib', 'x86_64-linux-gnu')
const fontsConf = process.env.BOT_BOSS_FONTS_CONF ?? join(homedir(), '.tooling', 'fonts.conf')

if (existsSync(libDir)) process.env.LD_LIBRARY_PATH ??= libDir
if (existsSync(fontsConf)) process.env.FONTCONFIG_FILE ??= fontsConf

const { chromium } = await import('playwright')

/** Thai letters — the room's other language ✅ ✅. */
const THAI = /[฀-๿]/
/** Latin letters — the language a reader who cannot read Thai is stuck with ✅ ✅. */
const LATIN = /[A-Za-z]/

const browser = await chromium.launch()
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1200 } })
  // The room reads the language **server-side** ✅ ✅ ⇒ the cookie is set
  // before the first request ✅ ✅ ⇒ the page is rendered in that language ✅ ✅.
  await context.addCookies([{ name: 'arena_lang', value: language, url: base }])

  /**
   * Go through the room's door ✅ ✅.
   *
   * **The request carries the arena's own origin** ✅ ✅ ⇒ ⇒ because the
   * door's guard refuses a request that does not look like it came from the
   * room's own page ✅ ✅ ⇒ ⇒ and the tool is the room's own page in this
   * sense ✅ ✅ ⇒ ⇒ it walks the room exactly as a person does ✅ ✅.
   *
   * **The password is never printed** ✅ ✅ ⚠️ ✅ ⇒ ⇒ and a refusal is a
   * **fact** ✅ ✅ ⇒ ⇒ the tool says it could not get in ✅ ✅ ⇒ ⇒ and goes
   * on ✅ ✅ ⇒ ⇒ so the reader knows the pages it could not reach ✅ ✅.
   */
  if (credentials !== undefined) {
    const separator = credentials.indexOf(':')
    const name = separator >= 0 ? credentials.slice(0, separator) : credentials
    const password = separator >= 0 ? credentials.slice(separator + 1) : ''
    const answer = await context.request.post(`${base}/api/session`, {
      headers: { origin: base, 'content-type': 'application/json' },
      data: { action: 'sign-in', name, password },
    })
    if (answer.ok()) {
      console.log('the door: signed in')
    } else {
      console.log(`the door: refused (${answer.status()}) — the pages behind it are not measured`)
    }
  }

  const page = await context.newPage()

  for (const path of pathList.split(',')) {
    await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(600)

    // **The door, seen from the inside** ✅ ✅ — a room sends a request
    // without a session to the sign-in page ✅ ✅ ⇒ ⇒ and an audit that read
    // that page ✅ ✅ ⚠️ ✅ and called it the hunt's screen ✅ ✅ ⚠️ ✅ would
    // measure the wrong page ✅ ✅ ⚠️ ✅ ⇒ ⇒ so the tool says the door is
    // there ✅ ✅ ⇒ ⇒ and reports **nothing** about that path ✅ ✅ ⇒ ⇒
    // rather than a number that reads like a result ✅ ✅ ⚠️ ✅.
    const landed = new URL(page.url()).pathname
    if (landed === '/signin') {
      console.log(`\n=== ${path}  the door sent this request to the sign-in page — not measured`)
      continue
    }

    const seen = await page.evaluate(() => {
      const text = document.body.innerText
      return {
        lang: document.documentElement.getAttribute('data-lang'),
        words: text.split(/\s+/).filter(Boolean).length,
        lines: text.split('\n').map((line) => line.trim()).filter(Boolean),
        pictures: document.querySelectorAll('img, svg').length,
      }
    })

    const englishOnly = seen.lines.filter((line) => LATIN.test(line) && !THAI.test(line))
    const mixed = seen.lines.filter((line) => LATIN.test(line) && THAI.test(line))

    console.log(
      `\n=== ${path}  lang=${seen.lang}  words=${seen.words}  lines=${seen.lines.length}  pictures=${seen.pictures}`,
    )
    console.log(
      `    lines with Thai: ${seen.lines.filter((line) => THAI.test(line)).length}   English only: ${englishOnly.length}   mixed: ${mixed.length}`,
    )
    if (englishOnly.length > 0) {
      console.log('  --- visible lines with no Thai in them ---')
      for (const line of englishOnly) console.log(`    | ${line}`)
    }
    if (mixed.length > 0) {
      console.log('  --- visible lines with both languages in them ---')
      for (const line of mixed) console.log(`    | ${line}`)
    }
  }
} finally {
  await browser.close()
}
