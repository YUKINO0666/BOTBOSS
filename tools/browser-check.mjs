/**
 * Browser check used by `npm run doctor`.
 *
 * Verifies two things that a plain "did the process start?" check would miss:
 *
 *  1. The browser can actually lay out a page.
 *  2. It can render TEXT at a non-zero size. On a machine with no working
 *     fontconfig every glyph lays out at zero height — the page looks blank,
 *     screenshots come out empty, and every visibility assertion silently
 *     fails. That failure mode is invisible unless we measure it.
 *
 * Run directly:  node tools/run.mjs node tools/browser-check.mjs
 * Exits non-zero with a one-line reason on failure.
 */
import process from 'node:process'

const MIN_TEXT_HEIGHT_PX = 8

try {
  const { chromium } = await import('playwright')

  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } })

    // charset=utf-8 is required: without it a data: URL is decoded as
    // windows-1252 and non-ASCII text arrives as mojibake.
    await page.goto(
      'data:text/html;charset=utf-8,' +
        encodeURIComponent(
          '<!doctype html><html><head><meta charset="utf-8"></head><body>' +
            '<main data-check="ok"><h1>BOT BOSS ARENA</h1></main>' +
            '</body></html>',
        ),
    )

    const heading = page.locator('h1')
    const headingText = (await heading.textContent())?.trim()
    const box = await heading.boundingBox()
    const height = box?.height ?? 0

    if (headingText !== 'BOT BOSS ARENA') {
      console.error(`page content did not load (heading=${JSON.stringify(headingText)})`)
      process.exit(1)
    }

    if (height < MIN_TEXT_HEIGHT_PX) {
      console.error(
        `text rendered at ${height}px height — no working font configuration. ` +
          'Set FONTCONFIG_FILE (see tools/setup-browser-libs.sh).',
      )
      process.exit(1)
    }

    console.log(`rendered (text height ${Math.round(height)}px)`)
  } finally {
    await browser.close()
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error)
  console.error(message.split('\n').at(-1))
  process.exit(1)
}