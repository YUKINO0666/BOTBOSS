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
 * ## Usage ✅ ✅
 *
 * ```
 * node tools/run.mjs node tools/lang-audit.mjs <base-url> <path[,path…]> [lang]
 * ```
 *
 * **The default language is Thai** ✅ ✅ — the room's own default ✅ ✅
 * (D-159 ✅ ✅) — and the cookie is set **before** the first request ✅ ✅,
 * because the room reads it **server-side** ✅ ✅.
 */
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'

const [, , base = 'http://127.0.0.1:3066', pathList = '/', language = 'th'] = process.argv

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
  const page = await context.newPage()

  for (const path of pathList.split(',')) {
    await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(600)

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
