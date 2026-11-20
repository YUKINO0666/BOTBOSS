import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import {
  approvePlayerName,
  DEFAULT_PLAYER_NAME,
  isPlayerName,
  PLAYER_NAME_ERROR,
  PLAYER_NAME_NOTICE,
  PLAYER_NAME_PROMPT,
  PLAYER_NAME_STORAGE_KEY,
  prefilledName,
  readPlayerName,
  writePlayerName,
  type PlayerNameStorage,
} from '@/domain/arena/player-name'

/**
 * The player's name — asked once, remembered in the browser (GAME.md §8 item H).
 *
 * ## What is being held here
 *
 * 1. **What counts as a name** — the extension's hook's own rule
 *    (`extension/src/core/hook.ts`: `request.approve.trim() === ''` is a name
 *    that names nobody). A name of spaces is the same name wearing different
 *    clothes.
 * 2. **Where the name is kept** — one key in the browser's own storage, and
 *    how it is read back and written down. A storage that refuses is an
 *    answer, not an exception.
 * 3. **The rule GAME.md §8 item H calls *"ห้ามพัง — สำคัญ"*** — the name in
 *    the browser is **for display only**: the server must still record the
 *    real approver's name every time (D-035, D-044).
 *
 * The third one is the load-bearing one, and it is proved **twice**:
 *
 * - in the **domain**, where the judgement lives — the box wins over the
 *   remembered name, and an empty box never borrows the remembered name;
 * - in the **pages**, whose own source is read and held — the pages ask the
 *   domain with the name **in the box**, and the server is never handed the
 *   browser's copy.
 *
 * Every test below names the mutation that would turn it red (rule 9).
 */

/** The repository's root. */
const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** The hunt's own client, read as text. */
const CAMPAIGN_CLIENT = join(ROOT, 'src', 'app', 'campaign', 'campaign-client.tsx')

/** The mission door's run panel, read as text. */
const RUN_PANEL = join(ROOT, 'src', 'app', 'arena', '[missionId]', 'run-panel.tsx')

/** The browser-side store, read as text. */
const PLAYER_NAME_STORE = join(ROOT, 'src', 'app', '_components', 'player-name-store.ts')

/** The prompt component, read as text. */
const PLAYER_NAME_PROMPT_COMPONENT = join(
  ROOT,
  'src',
  'app',
  '_components',
  'player-name-prompt.tsx',
)

/** The arena's own storage seam, on the server side. */
const ARENA_RUNS = join(ROOT, 'src', 'runner', 'orchestrator', 'arena-runs.ts')

/** A storage that keeps what it is given, in a map. */
function memoryStorage(seed: Record<string, string> = {}): PlayerNameStorage & {
  readonly entries: Map<string, string>
} {
  const entries = new Map(Object.entries(seed))
  return {
    entries,
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => {
      entries.set(key, value)
    },
  }
}

/** A storage that refuses to answer. */
function refusingStorage(): PlayerNameStorage {
  return {
    getItem: () => {
      throw new Error('the browser will not answer')
    },
    setItem: () => {
      throw new Error('the browser will not write')
    },
  }
}

describe('the name the arena asks for', () => {
  it('is kept under one namespaced key', () => {
    // Mutation: the key loses its namespace — two apps in one browser would
    // then share a name.
    expect(PLAYER_NAME_STORAGE_KEY).toBe('bot-boss-arena:player-name')
    expect(PLAYER_NAME_STORAGE_KEY.startsWith('bot-boss-arena:')).toBe(true)
  })

  it('is a name when it is not empty and not only spaces', () => {
    // The rule is the extension hook's rule, and this is where it is proved.
    expect(isPlayerName('Grace')).toBe(true)
    expect(isPlayerName('the tester')).toBe(true)
    // A name with spaces **inside** it is a name.
    expect(isPlayerName('Grace Hopper')).toBe(true)
    // A name with spaces **around** it is a name.
    expect(isPlayerName(' Grace ')).toBe(true)

    // Mutation: the rule forgets the spaces — `isPlayerName('   ')` answers
    // true, and the arena remembers a name that names nobody.
    expect(isPlayerName('')).toBe(false)
    expect(isPlayerName('   ')).toBe(false)
    expect(isPlayerName('\t\n ')).toBe(false)
  })

  it('is not a name when it is not a string', () => {
    expect(isPlayerName(undefined)).toBe(false)
    expect(isPlayerName(null)).toBe(false)
    expect(isPlayerName(42)).toBe(false)
    expect(isPlayerName({ name: 'Grace' })).toBe(false)
  })
})

describe('the name the browser remembers', () => {
  it('comes back as the name that was written', () => {
    const storage = memoryStorage({ [PLAYER_NAME_STORAGE_KEY]: 'Grace' })
    expect(readPlayerName(storage)).toBe('Grace')
  })

  it('comes back trimmed', () => {
    const storage = memoryStorage({ [PLAYER_NAME_STORAGE_KEY]: '  Grace  ' })
    expect(readPlayerName(storage)).toBe('Grace')
  })

  it('is nobody when the browser has never been told', () => {
    expect(readPlayerName(memoryStorage())).toBeNull()
  })

  it('is nobody when what the browser holds is not a name', () => {
    // Mutation: the read stops checking — the arena remembers a name of
    // spaces and never asks again.
    expect(readPlayerName(memoryStorage({ [PLAYER_NAME_STORAGE_KEY]: '   ' }))).toBeNull()
    expect(readPlayerName(memoryStorage({ [PLAYER_NAME_STORAGE_KEY]: '' }))).toBeNull()
  })

  it('is nobody when the browser refuses to answer', () => {
    // A browser that will not answer is a browser that cannot keep a name.
    // The arena asks again; it does not throw.
    expect(readPlayerName(refusingStorage())).toBeNull()
    expect(readPlayerName(null)).toBeNull()
  })

  it('is written down, trimmed, under the one key', () => {
    const storage = memoryStorage()
    expect(writePlayerName(storage, '  Grace  ')).toBe(true)
    expect(storage.entries.get(PLAYER_NAME_STORAGE_KEY)).toBe('Grace')
    expect(storage.entries.size).toBe(1)
  })

  it('is not written when it is not a name', () => {
    // Mutation: the write stops checking — the browser keeps a name of
    // spaces and the arena never asks again.
    const storage = memoryStorage()
    expect(writePlayerName(storage, '   ')).toBe(false)
    expect(writePlayerName(storage, '')).toBe(false)
    expect(storage.entries.size).toBe(0)
  })

  it('is not written when the browser refuses to write', () => {
    // A refusal is an answer, not an exception: the name still reaches the
    // server, which is where it has to be anyway.
    expect(writePlayerName(refusingStorage(), 'Grace')).toBe(false)
    expect(writePlayerName(null, 'Grace')).toBe(false)
  })

  it('fills the box with what the browser knows', () => {
    expect(prefilledName('Grace')).toBe('Grace')
    // And with the old default when the browser knows nothing — the server
    // refuses an approval that names nobody, so a player who never answers
    // must still be able to play.
    expect(prefilledName(null)).toBe(DEFAULT_PLAYER_NAME)
    expect(prefilledName('   ')).toBe(DEFAULT_PLAYER_NAME)
  })
})

describe('the approval — the box decides, never the browser', () => {
  it('carries the name in the box, even when the browser remembers another', () => {
    // **This is the rule GAME.md §8 item H states** ("ห้ามพัง — สำคัญ"):
    // the name the server records is the one the person approved, and the
    // browser's copy is for display only.
    //
    // Mutation: the judgement takes the remembered name — the run is
    // recorded under a name the person never gave.
    const answer = approvePlayerName({ field: 'Grace', remembered: 'the tester' })
    expect(answer.sent).toBe('Grace')
    expect(answer.usable).toBe(true)
    expect(answer.alreadyRemembered).toBe(false)
  })

  it('never borrows the remembered name for an empty box', () => {
    // The other half of the same rule: an empty box sends an **empty** name,
    // and the server refuses it (`NO_NAME`). A server that recorded the
    // remembered name here would be recording an approval nobody gave.
    //
    // Mutation: the judgement falls back to the remembered name — the
    // browser's copy becomes the approval.
    const empty = approvePlayerName({ field: '', remembered: 'Grace' })
    expect(empty.sent).toBe('')
    expect(empty.usable).toBe(false)

    const spaces = approvePlayerName({ field: '   ', remembered: 'Grace' })
    expect(spaces.sent).toBe('')
    expect(spaces.usable).toBe(false)
  })

  it('sends the name trimmed', () => {
    expect(approvePlayerName({ field: '  Grace  ', remembered: null }).sent).toBe('Grace')
  })

  it('says whether it is the name the browser already knew', () => {
    // **For display only.** It changes nothing about what is sent.
    expect(approvePlayerName({ field: 'Grace', remembered: 'Grace' }).alreadyRemembered).toBe(true)
    expect(approvePlayerName({ field: 'Grace', remembered: 'Grace ' }).alreadyRemembered).toBe(true)
    expect(approvePlayerName({ field: 'Grace', remembered: 'Ada' }).alreadyRemembered).toBe(false)
    expect(approvePlayerName({ field: 'Grace', remembered: null }).alreadyRemembered).toBe(false)
  })
})

describe('the words the arena says', () => {
  it('asks, in both languages', () => {
    expect(PLAYER_NAME_PROMPT.english.trim()).not.toBe('')
    expect(PLAYER_NAME_PROMPT.thai.trim()).not.toBe('')
    // The prompt says the name is remembered — a player who is not told that
    // will think they are being asked again next time.
    expect(PLAYER_NAME_PROMPT.english.toLowerCase()).toContain('remember')
  })

  it('explains the refusal, in both languages', () => {
    expect(PLAYER_NAME_ERROR.english.trim()).not.toBe('')
    expect(PLAYER_NAME_ERROR.thai.trim()).not.toBe('')
    // The error says **why**: a run is recorded under the name that approves
    // it, so an empty name is not an approval.
    expect(PLAYER_NAME_ERROR.english.toLowerCase()).toContain('recorded')
  })

  it('says that the browser holds the name for display only', () => {
    // Mutation: the notice stops saying it — the player is left believing a
    // remembered name is an approval, which is exactly what GAME.md §8 item H
    // forbids.
    expect(PLAYER_NAME_NOTICE.english.trim()).not.toBe('')
    expect(PLAYER_NAME_NOTICE.thai.trim()).not.toBe('')
    expect(PLAYER_NAME_NOTICE.english.toLowerCase()).toContain('display')
    expect(PLAYER_NAME_NOTICE.english.toLowerCase()).toContain('recorded')
    // And the Thai says it too — the room has a Thai-reading half.
    expect(PLAYER_NAME_NOTICE.thai).not.toBe('')
  })
})

describe('the pages — the wiring', () => {
  /** The two pages that ask for a name. */
  const pages: readonly { readonly name: string; readonly path: string }[] = [
    { name: "the hunt's client", path: CAMPAIGN_CLIENT },
    { name: "the mission door's run panel", path: RUN_PANEL },
  ]

  for (const page of pages) {
    it(`${page.name} asks the domain with the name in the box`, () => {
      const source = readFileSync(page.path, 'utf-8')

      // **The box decides.** The pages hand the domain the name the person
      // has typed, not the one the browser happens to hold.
      //
      // Mutation: the page hands over `remembered` instead of `name` — the
      // browser's copy becomes the approval.
      expect(source).toMatch(/approvePlayerName\(\{\s*field:\s*name\b/)
      expect(source).not.toMatch(/approvePlayerName\(\{\s*field:\s*(remembered|player)\b/)
    })

    it(`${page.name} asks the question, once, and remembers the answer`, () => {
      const source = readFileSync(page.path, 'utf-8')

      // The prompt is asked.
      expect(source).toContain('<PlayerNamePrompt')
      // And the browser is the one that remembers — **the call**, not the
      // import: an import names the hook without using it.
      expect(source).toMatch(/usePlayerName\(\)/)
      // The old literal default is gone: the default is the domain's now, so
      // there is **one** spelling of it.
      expect(source).not.toContain("'the tester'")
    })
  }

  it('the store keeps the name under the domain’s one key', () => {
    // One spelling of the key, not two.
    const source = readFileSync(PLAYER_NAME_STORE, 'utf-8')
    // **The calls**, not the mentions: an import line names the domain's
    // functions without using them, so a store that kept the import and
    // stopped reading through the domain would still say the name.
    expect(source).toMatch(/readPlayerName\(/)
    expect(source).toMatch(/writePlayerName\(/)
    // And the store never spells the key out itself.
    expect(source).not.toContain('bot-boss-arena:player-name')
  })

  it('the prompt component says the words the domain holds', () => {
    // The words live in the domain, so a unit test can fail when they
    // change — a sentence buried in a JSX file cannot (rule 9).
    const source = readFileSync(PLAYER_NAME_PROMPT_COMPONENT, 'utf-8')
    expect(source).toContain('PLAYER_NAME_PROMPT')
    expect(source).toContain('PLAYER_NAME_ERROR')
    expect(source).toContain('PLAYER_NAME_NOTICE')
    // And the component writes no words of its own.
    expect(source).not.toMatch(/remembered in this browser/i)
  })
})

describe('the server — the browser is not where an approval is kept', () => {
  it('still refuses an approval that names nobody', () => {
    // The browser's copy never reaches this: the server judges the name the
    // request carries, on its own.
    const source = readFileSync(ARENA_RUNS, 'utf-8')
    expect(source).toContain('NO_NAME')
    expect(source).toContain('by.trim()')
  })

  it('is never given the browser’s stored name', () => {
    // The rule, checked over the whole server: nothing under `src/runner/**`
    // or `src/app/api/**` may reach for the name the browser keeps. A server
    // that could read it could approve on the browser’s say-so.
    const offenders: string[] = []
    for (const dir of [join(ROOT, 'src', 'runner'), join(ROOT, 'src', 'app', 'api')]) {
      for (const file of walk(dir)) {
        const source = readFileSync(file, 'utf-8')
        if (source.includes('player-name') || source.includes('PLAYER_NAME_STORAGE_KEY')) {
          offenders.push(file)
        }
      }
    }
    expect(offenders).toEqual([])
  })
})

/** Every file under a directory, in a stable order. */
function walk(dir: string): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0,
  )) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) {
      found.push(...walk(path))
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      found.push(path)
    }
  }
  return found
}
