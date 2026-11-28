/**
 * Photograph the room.
 *
 * **What it is for.** The room's appearance is judged by eye, not by a class
 * name: a design system can be correct in the source and wrong on the screen.
 * This walks the screens a person meets and photographs each one, so that a
 * change to the room's look can be *seen* before it is described.
 *
 * **How to run it.**
 *
 *     node tools/room-look.mjs [where]
 *
 * `where` defaults to `/tmp/bba-look`. The arena must be running — the one on
 * `127.0.0.1:3066` — and the demo store must be up, or the screens that show
 * the shop will say that the shop is not answering.
 *
 * **The browser needs this machine's own libraries and fonts.** Without
 * `LD_LIBRARY_PATH` and `FONTCONFIG_FILE` every glyph lays out at zero
 * height, so the pictures come back blank — a silent failure that looks like
 * a broken product and is not one (D-014, D-015, D-016).
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'

const libDir = `${process.env.HOME}/.tooling/syslibs/usr/lib/x86_64-linux-gnu`
process.env.LD_LIBRARY_PATH = process.env.LD_LIBRARY_PATH
  ? `${libDir}:${process.env.LD_LIBRARY_PATH}`
  : libDir
process.env.FONTCONFIG_FILE ??= `${process.env.HOME}/.tooling/fonts.conf`

const base = process.env.ARENA ?? 'http://127.0.0.1:3066'
const out = process.argv[2] ?? '/tmp/bba-look'
mkdirSync(out, { recursive: true })

/** The screens a person meets, in the order they meet them. */
const screens = [
  ['landing', '/'],
  ['missions', '/missions'],
  ['arena', '/arena/m1-price-check'],
  ['hunt', '/campaign'],
  ['level', '/level'],
  ['objective', '/objective'],
  ['inventory', '/inventory'],
  ['runs', '/runs'],
  ['signin', '/signin'],
]

const browser = await chromium.launch()

for (const [name, path] of screens) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  await page.goto(`${base}${path}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
  await page.screenshot({ path: `${out}/${name}.png` })
  console.log(`${name} — ${path}`)
  await page.close()
}

/** The phone, because the room's density rule lives there. */
const phone = await browser.newPage({ viewport: { width: 390, height: 844 } })
await phone.goto(`${base}/arena/m1-price-check`, { waitUntil: 'networkidle' })
await phone.waitForTimeout(600)
await phone.screenshot({ path: `${out}/arena-phone.png` })
console.log('arena-phone — 390px')
await phone.close()

await browser.close()
console.log(`the pictures are in ${out}`)
