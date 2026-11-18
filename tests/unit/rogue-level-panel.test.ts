import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { APP_KINDS, APP_KIND_IDS, playableAppKinds } from '@/domain/rogue/app-kinds'

/**
 * The **level's panel** — the room's own page for the level's door (D-110).
 *
 * ## What is being held here
 *
 * The person **names the app** they want to play, and the panel is where they
 * name it: the panel offers the apps that can be played, and the request it
 * sends carries the app they chose.
 *
 * **The panel is a client component**, and this project has no DOM test — so
 * this file reads its **source**, the way `tests/unit/design-system.test.ts`
 * reads the arena's own pages. It says the rule is **written down**; it does
 * not say the browser honours it, and the e2e is that half.
 *
 * ## Why the source and not the code
 *
 * The panel's own choice is the **catalogue's** answer (`playableAppKinds`) —
 * which is tested behaviourally, in `tests/unit/rogue-app-guards.test.ts`,
 * against the server's own table. What is left for this file is the part that
 * only the source can say: **the request carries the app**, and **the panel
 * offers the apps and not the others**.
 *
 * ## Rule 9
 *
 * The guard here is broken on purpose by `tools/proofs/m9-mutation-proof.py`,
 * and this file goes red when it is.
 */

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const PANEL = join(ROOT, 'src', 'app', 'level', 'level-panel.tsx')

/** The panel, read once. */
const panel = readFileSync(PANEL, 'utf-8')

describe('the level’s panel — the app the person names', () => {
  it('offers the apps that can be played, and only those', () => {
    // **The catalogue's own answer** ✅ — and it is the answer the panel uses ✅.
    expect(panel).toContain('playableAppKinds()')

    // **The apps with no walks yet are not offered** ✅: the door would refuse
    // them, in their own words ✅, and a button that always refuses is a button
    // that lies ✅.
    const playable = playableAppKinds()
    expect(playable.length).toBeGreaterThan(0)
    for (const id of APP_KIND_IDS) {
      expect(APP_KINDS[id].playable).toBe(playable.includes(id))
    }
  })

  it('sends the app the person chose', () => {
    // **The one thing the prepare request names** ✅ (D-110) — without it the
    // door refuses, because a door that guesses is a door with two answers ✅.
    //
    // **And the item** ✅ ✅ ✅ ✅ (M9-T29 ✅ ✅) — the second thing the
    // request may name ✅ ✅ ✅ ✅ — and **nothing else** ✅ ✅ ✅ ✅.
    //
    // **The app is held *in the request's body*** ✅ ✅ ✅ — and the assertion
    // is **exact** ✅ ✅: `toContain('app,')` would also be satisfied by
    // `const [app, setApp] = useState(...)` ✅ ✅ and by the dependency list
    // ✅ ✅, so it stayed green when the panel stopped sending the app
    // ✅ ✅ (**M1472** ✅ ✅ — a guard that cannot fail is not a guard ✅ ✅).
    expect(panel).toMatch(/action: 'prepare',\s*\n\s*app,/)
    expect(panel).toContain("...(itemId === '' ? {} : { itemId }),")
  })

  it('shows the app’s own name, in the room’s two languages', () => {
    expect(panel).toContain('APP_KINDS[id].label.en')
    expect(panel).toContain('APP_KINDS[id].label.th')
  })
})
