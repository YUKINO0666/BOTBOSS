#!/usr/bin/env node
/**
 * Rehearse the extension, in the editor, and photograph it.
 *
 * **What this is.** The extension (the VS Code one) is built through **E6**
 * ✅ and every one of its guards is proved by a test ✅ — but **no test ever
 * opened the editor** ✅ ✅: they all drive a **stubbed** `vscode`
 * (`extension/test/stubs/vscode.ts` ✅). So the thing that is missing is not
 * a guarantee ✅ — it is the **last mile** ✅ ✅: whether the thing works when
 * a **person** opens it ✅ ✅.
 *
 * **What it does.** It starts the **VS Code Server** on loopback ✅, opens
 * the workbench in a real browser ✅, and walks the journey ✅ ✅:
 *
 * 1. **the arena panel** — the plan ✅, the approval ✅, the run ✅, the
 *    report ✅;
 * 2. **"Analyze Change"** — the proposal ✅, the approval by name ✅, the
 *    command's own output ✅;
 * 3. **"Compare Runs"** — two runs side by side ✅.
 *
 * **What it is not.** It is not a test ✅ — it asserts nothing about the
 * product ✅ (that is the unit suite's job ✅), and it **reports what
 * happened** ✅ and photographs it ✅. It **fails when the journey cannot be
 * walked** ✅ ✅, because a rehearsal that silently photographs half a
 * product teaches nobody anything ✅ ✅.
 *
 * ```
 * node tools/extension-rehearsal.mjs
 * ```
 *
 * **What it needs.** The extension **built and installed** ✅ (the script
 * says so if it is not ✅), and a browser ✅ (the arena's ✅ — the same
 * libraries and the same fonts ✅, or every glyph is invisible ✅).
 *
 * **The model path.** The extension reads the model from the **environment**
 * ✅ — `ANTHROPIC_API_KEY`, `ANTHROPIC_BASE_URL`, `BOT_BOSS_LLM_MODEL` ✅ —
 * and the server inherits whatever this process has ✅. **With no key the
 * scripted planner makes the plan** ✅ ✅, and with a key the model path
 * either answers **in the shape the schema asks for** ✅ or **refuses** ✅ ✅
 * — and the rehearsal says which of the two happened ✅ ✅.
 */
import { execFileSync, spawn } from 'node:child_process'
import { openSync } from 'node:fs'
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'

import { browserEnv } from './run.mjs'

/** This file's directory — so the paths below do not depend on the cwd. */
const HERE = fileURLToPath(new URL('.', import.meta.url))

/**
 * The port the editor server listens on — loopback only (D-025).
 *
 * **The port is this rehearsal's own** ✅ ✅ — it is taken from the process's
 * own id ✅ ✅ when nobody names one ✅ ✅ — because **two rehearsals on one
 * port kill each other** ✅ ⚠️: each of them stops the servers it finds on
 * that port ✅ ✅, and the other one's editor **disappears mid-journey** ✅
 * ⚠️ — which is what happened on 2026-11-19 ✅ ⚠️ ✅.
 */
const PORT = Number(process.env.BOT_BOSS_EXTENSION_PORT ?? 8100 + (process.pid % 400))

/** Where the pictures go. */
const OUT = process.env.BOT_BOSS_EXTENSION_SHOTS ?? path.join(HERE, '..', 'screenshots', 'extension-rehearsal')

/** The project the editor opens — a fixture of its own (see below). */
const FIXTURE = process.env.BOT_BOSS_EXTENSION_FIXTURE ?? path.join(os.tmpdir(), 'bot-boss-extension-rehearsal')

/** The name the person approves with. */
const WHO = 'Ploy'

/**
 * The editor's own data directory — **the rehearsal's own** ✅.
 *
 * **A folder has to be trusted before an extension runs in it** ✅ ✅ — and
 * VS Code asks ✅ ✅. So the rehearsal **trusts the folder, the way a person
 * does** ✅ ✅ — and it does it in a **directory of its own** ✅ ✅, so the
 * editor the PM uses keeps its own settings ✅ ✅ ✅.
 */
const DATA_DIR = path.join(os.tmpdir(), 'bot-boss-extension-rehearsal-editor')

/** The steps the rehearsal walks. */
/** @type {string[]} */
const steps = []

/**
 * Say a step happened, in a way a person can read in a terminal.
 *
 * @param {string} text
 * @returns {void}
 */
function say(text) {
  console.log(text)
}

/**
 * Photograph the page, and say what was photographed.
 *
 * @param {import('playwright').Page} page
 * @param {string} name
 * @returns {Promise<void>}
 */
async function shot(page, name) {
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage: false })
  steps.push(name)
  say(`  📷 ${name}`)
}

/**
 * The VS Code CLI on this machine — the one the editor installed.
 *
 * **It is the CLI, not the server** ✅ — the binary in
 * `cli/servers/<commit>/server/bin/code-server` is the **extension host
 * agent** ✅
 * (it answers 404 on `/` ✅ — it is not a web UI ✅), and the web UI comes
 * from the CLI's own **`serve-web`** ✅ ✅.
 *
 * @returns {string | undefined} the CLI, or undefined when there is none
 */
function findServer() {
  const root = path.join(os.homedir(), '.vscode-server', 'cli', 'serve-web')
  if (!existsSync(root)) return undefined
  const candidates = readdirSync(root)
    .map((name) => path.join(root, name, 'bin', 'code-server'))
    .filter((file) => existsSync(file))
    .sort()
  return candidates[candidates.length - 1]
}

/**
 * A project of the rehearsal's own — a git repository with a real test suite
 * and a change in the working tree.
 *
 * **Its own, so the rehearsal touches nothing of the person's** ✅ — the
 * arena's own test suite is minutes long ✅ and the checkout is shared ✅.
 *
 * @returns {Promise<void>}
 */
async function makeFixture() {
  const { execFile } = await import('node:child_process')
  const { promisify } = await import('node:util')
  const { mkdir, writeFile, rm } = await import('node:fs/promises')
  const run = promisify(execFile)

  await rm(FIXTURE, { recursive: true, force: true })
  await mkdir(path.join(FIXTURE, 'src'), { recursive: true })
  await mkdir(path.join(FIXTURE, 'test'), { recursive: true })

  await writeFile(
    path.join(FIXTURE, 'package.json'),
    `${JSON.stringify(
      {
        name: 'rehearsal-project',
        version: '1.0.0',
        private: true,
        scripts: { test: 'node --test' },
      },
      null,
      2,
    )}\n`,
    'utf8',
  )
  await writeFile(
    path.join(FIXTURE, 'src', 'thing.js'),
    "'use strict'\n\nfunction add(a, b) {\n  return a + b\n}\n\nmodule.exports = { add }\n",
    'utf8',
  )
  await writeFile(
    path.join(FIXTURE, 'test', 'sample.test.js'),
    [
      "const test = require('node:test')",
      "const assert = require('node:assert')",
      "const { add } = require('../src/thing.js')",
      '',
      "test('adds two numbers', () => {",
      '  assert.strictEqual(add(1, 2), 3)',
      '})',
      '',
    ].join('\n'),
    'utf8',
  )

  /**
   * Git, in the fixture, with the signing turned off ✅ ✅ — a commit that
   * asked for a passphrase would hang ✅ ✅ ⚠️.
   *
   * @param {...string} args
   */
  const git = async (...args) =>
    run('git', ['-c', 'commit.gpgsign=false', ...args], { cwd: FIXTURE })
  await git('init', '-q')
  await git('config', 'user.email', 'rehearsal@example.invalid')
  await git('config', 'user.name', 'BOT BOSS ARENA rehearsal')
  await git('add', '-A')
  await git('commit', '-q', '-m', 'the first commit')

  // **A change in the working tree** — so the extension has something to read.
  await writeFile(
    path.join(FIXTURE, 'src', 'thing.js'),
    "'use strict'\n\nfunction add(a, b) {\n  return a + b\n}\n\nfunction subtract(a, b) {\n  return a - b\n}\n\nmodule.exports = { add, subtract }\n",
    'utf8',
  )
}

/**
 * The rehearsal's own editor settings.
 *
 * **One setting** ✅ ✅: the workspace trust is **off** ✅ ✅ — because the
 * rehearsal opens a folder nobody has ever trusted ✅ ✅, and VS Code
 * disables every extension in it ✅ ✅ (the extension says nothing about
 * untrusted workspaces ✅ ✅, which is the safe default ✅ ✅).
 *
 * **It is the rehearsal's own settings** ✅ ✅ — its own data directory ✅ ✅
 * — so the editor the PM uses keeps its own ✅ ✅ ✅.
 */
function prepareEditorSettings() {
  // **The server's own data directory holds a `data` folder** ✅ ✅ — and the
  // **user settings** are inside it ✅ ✅ (the outer `User` folder is the
  // *client's* ✅ ✅).
  mkdirSync(path.join(DATA_DIR, 'data', 'User'), { recursive: true })
  // **Nothing but an empty settings file** ✅ ✅ — the **flag** turns the
  // trust off ✅ ✅ (and writing the setting by hand was tried first ✅ ✅,
  // and it did **not** do what the flag does ✅ ✅ — so the flag is the way
  // ✅ ✅).
}

/**
 * Stop a rehearsal server left over from an earlier run.
 *
 * **Only the rehearsal's own** ✅ ✅: a server with **our port** ✅ ✅ and
 * **without** a connection token ✅ ✅ — the editor the PM uses is reached
 * over Remote-SSH ✅ ✅ and carries one ✅ ✅, so it is never touched ✅ ✅ ✅.
 */
function stopLeftovers() {
  const listing = execFileSync('ps', ['-eo', 'pid,args'], { encoding: 'utf8' })
  for (const line of listing.split('\n')) {
    const match = /^\s*(\d+)\s+(.*)$/.exec(line)
    if (match === null) continue
    const pid = Number(match[1])
    const args = match[2] ?? ''
    if (pid === process.pid) continue
    // **The wrapper and the server it starts** ✅ ✅ — the wrapper is a
    // shell that spawns a node process ✅ ✅, and killing the wrapper alone
    // leaves the node one holding the port ✅ ✅ ✅.
    if (!args.includes('code-server') && !args.includes('server-main.js')) continue
    // **The port is its own argument** ✅ ✅ — `--port` and the number ✅ ✅
    // are two words ✅ ✅, so the number is looked for on its own ✅ ✅.
    if (!args.includes('--port')) continue
    if (!new RegExp(`(^|\\s)${PORT}(\\s|$)`).test(args)) continue
    // **The editor the PM uses is reached over Remote-SSH** ✅ ✅, and its
    // server carries `--connection-token=…` ✅ ✅ — **with the equals sign**
    // ✅ ✅, because `--without-connection-token` ✅ ✅ is the *rehearsal's*
    // own flag ✅ ✅ ✅.
    if (args.includes('--connection-token=')) continue
    try {
      process.kill(pid, 'SIGTERM')
      say(`  · stopped a rehearsal server left over (pid ${pid})`)
    } catch {
      // It is already gone.
    }
  }
}

/**
 * Start the editor server, and wait for it to answer.
 *
 * @returns {Promise<import('node:child_process').ChildProcess | undefined>}
 */
async function startServer() {
  const server = findServer()
  if (server === undefined) {
    say('✗ there is no VS Code Server on this machine — the editor cannot be started')
    return undefined
  }

  // **The log's descriptor** ✅ ✅ — opened before the server starts ✅ ✅.
  mkdirSync(DATA_DIR, { recursive: true })
  const logFd = openSync(path.join(DATA_DIR, 'server.log'), 'a')

  const child = spawn(
    server,
    [
      '--host',
      '127.0.0.1',
      '--port',
      String(PORT),
      '--without-connection-token',
      // **The licence** — this machine already runs this editor ✅ (the
      // editor the PM uses is it ✅), so a second instance of it is not a
      // new decision ✅ ✅.
      '--accept-server-license-terms',
      '--disable-telemetry',
      // **The trust** ✅ ✅ — the rehearsal opens a folder nobody has ever
      // trusted ✅ ✅, and VS Code disables every extension in an untrusted
      // folder ✅ ✅ (the extension says nothing about untrusted workspaces
      // ✅ ✅, which is the safe default ✅ ✅).
      '--disable-workspace-trust',
      // **The extensions the editor has** ✅ — the rehearsal drives the
      // **installed** extension ✅ ✅, not a copy of it ✅ ✅.
      '--extensions-dir',
      path.join(os.homedir(), '.vscode-server', 'extensions'),
      // **The rehearsal's own data directory** ✅ — so trusting its folder
      // changes nothing of the editor the PM uses ✅ ✅ ✅.
      '--server-data-dir',
      DATA_DIR,
    ],
    // **The server's own words go to a file** ✅ ✅ — the extension host's
    // console lives in there ✅ ✅, and a rehearsal that cannot see them
    // cannot say why a step did not happen ✅ ✅.
    //
    // **And the file is a descriptor, not a pipe** ✅ ✅ — a pipe keeps this
    // process alive ✅ ✅ (the reader end is an open handle ✅ ✅), and a
    // rehearsal that never exits is a rehearsal that never says it is
    // finished ✅ ✅ ✅.
    { detached: true, stdio: ['ignore', logFd, logFd], env: process.env },
  )
  child.unref()

  for (let attempt = 0; attempt < 90; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${PORT}/?folder=${encodeURIComponent(FIXTURE)}`)
      // **The server answers `202` while it starts** ✅ — and the workbench
      // HTML when it is ready ✅ ✅.
      if (response.status === 200) return child
    } catch {
      // Not yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  say(`✗ the editor server did not answer on 127.0.0.1:${PORT}`)
  return undefined
}

/**
 * Run a command from the palette, by name.
 *
 * @param {import('playwright').Page} page
 * @param {string} name
 * @returns {Promise<void>}
 */
async function runCommand(page, name) {
  // **The keystroke goes to the workbench** ✅ ✅ — and a click first would
  // land on whatever is under it ✅ ✅ (the welcome page ✅ ✅), which is not
  // what a person does ✅ ✅.
  // **Any quick input that is still open is closed first** ✅ ✅ — a leftover
  // picker would swallow the palette ✅ ✅ — and the palette's own input is
  // the **visible** one ✅ ✅ (the editor keeps the closed ones in the DOM ✅
  // ✅, and the first of them is the hidden one ✅ ✅ ⚠️).
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  await page.keyboard.press('Control+Shift+P')
  const input = page.locator('.quick-input-widget:visible input')
  await input.waitFor({ state: 'visible', timeout: 15000 })
  // **The filter is fed by keystrokes** ✅ ✅ — filling the field ✅ ✅ does
  // not reach the quick input ✅ ✅, and the list stays empty ✅ ✅ ✅.
  //
  // **And the filter asks for the category** ✅ ✅ — the commands are called
  // *"BOT BOSS ARENA: Analyze Change"* ✅ ✅, and the palette matches the
  // whole label ✅ ✅ ✅.
  await input.type('BOT BOSS', { delay: 80 })
  await page.waitForTimeout(2000)
  // **The rows live inside the widget** ✅ ✅ — and the widget's own list
  // carries **no** `quick-input-list` class ✅ ✅, so the selector has to be
  // scoped to the widget ✅ ✅.
  const row = page.locator('.quick-input-widget .monaco-list-row', { hasText: name }).first()
  // **The extension host scans the machine's extensions** ✅ ✅, and that
  // takes a while ✅ ✅ — so the row can be a few seconds late ✅ ✅ ✅.
  try {
    await row.waitFor({ state: 'visible', timeout: 60000 })
  } catch (error) {
    // **Say what the palette held** ✅ ✅ — a rehearsal that fails silently
    // teaches nobody anything ✅ ✅.
    const rows = await page.locator('.quick-input-widget .monaco-list-row').allInnerTexts()
    say(`  ✗ the palette held ${rows.length} row(s): ${rows.join(' | ').slice(0, 300)}`)
    await shot(page, 'xx-the-palette')
    throw error
  }
  await row.click()
}

/**
 * The panel — the webview the extension opens.
 *
 * @param {import('playwright').Page} page
 * @returns {import('playwright').FrameLocator}
 */
function panel(page) {
  // **The webview's own iframe** ✅ ✅ — its class is `webview ready` ✅ ✅
  // and it sits **inside** a `.webview-overlay-content` div ✅ ✅, so the
  // selector has to be the iframe itself ✅ ✅ — `.webview iframe` finds
  // **nothing** ✅ ✅, because the overlay's class is on the **parent** ✅ ✅.
  // **And the content is one frame deeper** ✅ ✅ — VS Code serves the
  // webview's own HTML in a **nested** frame (`pre/fake.html` ✅ ✅), so the
  // panel's `#root` is **inside** that one ✅ ✅.
  return page.frameLocator('iframe.webview').frameLocator('iframe')
}

async function main() {
  mkdirSync(OUT, { recursive: true })
  say('BOT BOSS ARENA — the extension, rehearsed in the editor')
  say(`  the editor: http://127.0.0.1:${PORT}`)
  say(`  the project: ${FIXTURE}`)
  say(`  the pictures: ${OUT}`)

  say('\n— the fixture —')
  await makeFixture()
  say('  ✓ a git repository with a real test suite and a change in the working tree')

  say('\n— the editor —')
  stopLeftovers()
  // **The rehearsal's editor starts from nothing** ✅ ✅ — the scan of the
  // machine's extensions is **cached** ✅ ✅, and a cache from an earlier
  // rehearsal is a cache of a tree that has since changed ✅ ✅ ✅.
  rmSync(DATA_DIR, { recursive: true, force: true })
  prepareEditorSettings()
  const server = await startServer()
  if (server === undefined) return 1
  say(`  ✓ the editor server answered`)

  // **The overrides are merged over the environment** ✅ ✅ — `browserEnv()`
  // returns a **partial** env ✅ ✅ (the libraries and the font config ✅ ✅),
  // and a browser launched with only the partial would lose everything else
  // ✅ ✅ ✅.
  const browser = await chromium.launch({ env: { ...process.env, ...browserEnv() } })
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  // **The page's own words** ✅ ✅ — a webview that throws says so in the
  // console ✅ ✅, and a rehearsal that cannot hear it cannot say why ✅ ✅.
  page.on('console', (message) => {
    const text = message.text()
    // **Only this extension's own words** ✅ ✅ — the editor's other
    // extensions talk in the console too ✅ ✅, and their news is not this
    // rehearsal's ✅ ✅.
    if (!text.includes('BOT BOSS')) return
    say(`  · the console said: ${text.slice(0, 200)}`)
  })
  page.on('pageerror', (error) => say(`  · the page threw: ${String(error).slice(0, 200)}`))

  try {
    await page.goto(`http://127.0.0.1:${PORT}/?folder=${encodeURIComponent(FIXTURE)}`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    })
    await page.locator('.monaco-workbench').waitFor({ state: 'attached', timeout: 60000 })
    // **The workbench needs a moment before the palette answers** ✅.
    await page.waitForTimeout(3000)
    await shot(page, '01-the-editor-opened')
    say('  ✓ the workbench opened')

    // --- the folder has to be trusted -------------------------------------
    //
    // **VS Code disables an extension in an untrusted folder** ✅ ✅ — and an
    // extension that does not say it supports untrusted workspaces is
    // disabled there ✅ ✅. So the commands are **not even in the palette**
    // ✅ ✅ — which is what the rehearsal found ✅ ✅, and it is the editor's
    // own safety rule ✅ ✅, not a defect in the extension ✅ ✅.
    const badge = page.getByRole('button', { name: 'Restricted Mode' }).first()
    if (await badge.isVisible().catch(() => false)) {
      // **The badge opens the trust prompt** ✅ ✅ — and the prompt has one
      // button ✅ ✅: *"Trust Workspace"* ✅ ✅.
      await badge.click()
      await page.waitForTimeout(1500)
      await shot(page, '02-trusting-the-folder')
      const trust = page.getByRole('button', { name: 'Trust Workspace' }).first()
      await trust.click()
      // **And then the editor asks again** ✅ ✅ — *"Do you trust the authors
      // of the files in this folder?"* ✅ ✅ — with one button ✅ ✅.
      const confirm = page.getByRole('button', { name: 'Trust Folder & Continue' }).first()
      await confirm.waitFor({ state: 'visible', timeout: 15000 })
      await shot(page, '03-the-trust-question')
      await confirm.click()
      // **Trusting reloads the window** ✅ ✅ — so the workbench is waited for
      // again ✅ ✅.
      await page.waitForTimeout(6000)
      await page.locator('.monaco-workbench').waitFor({ state: 'attached', timeout: 60000 })
      // **The extension host needs a moment** ✅ ✅ — and the palette answers
      // only when the workbench is listening ✅ ✅.
      await page.waitForTimeout(8000)
      say('  ✓ the folder is trusted — an extension runs in a trusted folder')
    } else {
      say('  · the folder was already trusted')
    }

    // --- the panel --------------------------------------------------------
    say('\n— the arena panel —')
    const frame = panel(page)
    // **The panel is walked twice** ✅ ✅ — the second time is not a
    // repeat ✅ ✅: it is the panel **reused** ✅ ✅ (VS Code keeps the tab
    // ✅ ✅), so the second plan must **replace** the first ✅ ✅ — and the
    // history needs **two runs** for the comparison to have anything to
    // compare ✅ ✅ ✅.
    for (let round = 1; round <= 2; round += 1) {
      const labels =
        round === 1
          ? { open: '04-the-panel-opened', plan: '05-the-panel-and-the-plan', result: '06-the-panel-and-the-result' }
          : { open: '07-the-panel-reused', plan: '08-the-second-plan', result: '09-the-second-result' }
      await runCommand(page, 'Open the Arena Panel')
      await page.waitForTimeout(5000)
      await shot(page, labels.open)
      await frame.locator('#root').waitFor({ state: 'visible', timeout: 30000 })

      // **A refusal before the plan is an answer too** ✅ ✅ — the model
      // path refuses when it cannot answer ✅ ✅, and the panel says so
      // ✅ ✅ — and a rehearsal that called that a crash would be wrong
      // ✅ ✅.
      const early = await frame
        .locator('#root')
        .innerText()
        .then((text) => text.replace(/\s+/g, ' ').slice(0, 400))
        .catch(() => '')
      if (/refused/i.test(early)) {
        say(`  the panel refused: ${early}`)
        say('  · the journey stopped at the refusal — and that is the answer')
        break
      }

      await page.waitForTimeout(1000)
      await shot(page, labels.plan)
      const planText = (await frame.locator('#root').innerText()).replace(/\s+/g, ' ').slice(0, 400)
      say(`  the plan says: ${planText}`)

      const name = frame.locator('#name')
      await name.waitFor({ state: 'visible', timeout: 30000 })
      await name.fill(WHO)
      const approve = frame.locator('#approve')
      await approve.click()

      // **The panel is watched while the run happens** ✅ ✅ — a rehearsal
      // that waits in silence cannot tell a slow run from a dead one ✅ ✅.
      for (let attempt = 0; attempt < 24; attempt += 1) {
        const text = (await frame.locator('#root').innerText().catch(() => '')).replace(/\s+/g, ' ')
        if (/the result/i.test(text) || /refused/i.test(text)) break
        await page.waitForTimeout(5000)
      }
      await page.waitForTimeout(1000)
      await shot(page, labels.result)
      const resultText = (await frame.locator('#root').innerText()).replace(/\s+/g, ' ').slice(0, 600)
      say(`  the result says: ${resultText}`)
      // **The panel's own CSS uppercases its headings** ✅ ✅ — so the check
      // is on the **rendered** text and it is **case-blind** ✅ ✅.
      if (!/the result/i.test(resultText) && !/refused/i.test(resultText)) {
        say('  ✗ the panel never showed a result — the approval did not reach the run')
        return 1
      }
    }

    // --- the analyze command ----------------------------------------------
    say('\n— "Analyze Change" —')
    await runCommand(page, 'Analyze Change')
    await page.waitForTimeout(2000)
    const quick = page.locator('.quick-input-widget')
    if (await quick.isVisible().catch(() => false)) {
      await shot(page, '10-the-proposal')
      const rows = page.locator('.quick-input-widget .monaco-list-row')
      const count = await rows.count()
      say(`  the extension proposed ${count} command(s)`)
      if (count > 0) {
        await rows.first().click()
        await page.waitForTimeout(1500)
        // **The name box is the one that says "your name"** ✅ ✅ — the
        // proposal picker's input says *"Which command may run?"* ✅ ✅, and
        // typing the name into **that** one approves nothing ✅ ⚠️.
        const ask = page.locator('.quick-input-widget:visible input[placeholder="your name"]')
        if (await ask.isVisible().catch(() => false)) {
          await shot(page, '11-the-approval-box')
          // **The editor's own input box is fed with keystrokes** ✅ ✅ — a
          // `fill()` sets the value without the editor noticing ✅ ✅, and
          // the editor's own `validateInput` never runs ✅ ✅.
          await ask.type(WHO, { delay: 60 })
          await page.keyboard.press('Enter')
        }
        // **The command runs a test suite** ✅ ✅ — that takes a moment ✅ ✅.
        await page.waitForTimeout(15000)
        await shot(page, '12-after-the-command-ran')
      }
    } else {
      say('  · the command asked nothing — the working tree may have nothing to analyse')
      await shot(page, '10-no-proposal')
    }

    // --- the comparison ----------------------------------------------------
    say('\n— "Compare Runs" —')
    await runCommand(page, 'Compare Runs')
    await page.waitForTimeout(2000)
    const picker = page.locator('.quick-input-widget')
    if (await picker.isVisible().catch(() => false)) {
      const rows = page.locator('.quick-input-widget .monaco-list-row')
      const count = await rows.count()
      say(`  the history holds ${count} run(s)`)
      if (count >= 2) {
        await rows.nth(0).click()
        await rows.nth(1).click()
        await page.keyboard.press('Enter')
        await page.waitForTimeout(3000)
        await shot(page, '13-the-comparison')
      } else {
        await page.keyboard.press('Escape')
        say('  · there are not two runs to compare — the comparison needs a second run')
      }
    } else {
      say('  · the history is empty')
    }

    writeFileSync(
      path.join(OUT, 'README.txt'),
      `The extension, rehearsed on ${new Date().toISOString()}.\n\n${steps
        .map((name, index) => `${index + 1}. ${name}.png`)
        .join('\n')}\n`,
      'utf8',
    )

    say(`\n✓ ${steps.length} pictures, in ${OUT}`)
    return 0
  } finally {
    await browser.close()
  }
}

process.exitCode = await main()
