import Link from 'next/link'

import { Bilingual } from '@/app/_components/bilingual'
import { GAME_WORDS } from '@/domain/arena/vocabulary'
import { deployment } from '@/runner/http/deployment'

/**
 * The room's front page.
 *
 * **The heading is the room's own name** ✅ (M11-T3 ✅) — the deployment's
 * ✅ ✅, not a string written into this page ✅ — so a deployment that
 * renames the room has its name here ✅ ✅, and this page has **no** name of
 * its own ✅ ✅.
 */
export const dynamic = 'force-dynamic'

export default function LandingPage() {
  const brand = deployment().brand

  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center gap-10 p-8"
      data-testid="landing"
    >
      <header className="space-y-3">
        <h1 className="text-5xl font-bold tracking-tight">{brand.nameEn}</h1>
        <p className="max-w-lg text-slate-400">
          Take command of an AI testing squad. Run missions against a controlled demo world,
          inspect the evidence they collect, and produce bug reports you can defend.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        {/* The same card-and-title pattern as the mission list: the panel is a
            panel, and the title is the link whose ::after covers it. */}
        <div className="arena-button relative" data-testid="cta-play-demo">
          <h2 className="text-lg font-semibold">
            <Link
              href="/missions"
              className="after:absolute after:inset-0 after:content-[''] hover:text-arena-accent"
              data-testid="cta-play-demo-link"
            >
              Play Demo
            </Link>
          </h2>
          <p className="mt-2 max-w-md text-sm text-slate-400">
            Pick a mission and reproduce a known defect in the controlled demo website. No API key
            required.
          </p>
        </div>

        <div className="arena-button relative" data-testid="cta-test-my-website">
          <h2 className="text-lg font-semibold">
            <Link
              href="/target"
              className="after:absolute after:inset-0 after:content-[''] hover:text-arena-accent"
              data-testid="cta-test-my-website-link"
            >
              Test My Website
            </Link>
          </h2>
          <p className="mt-2 max-w-md text-sm text-slate-400">
            Point the squad at an authorized target URL and define what correct behaviour looks
            like.
          </p>
        </div>
      </section>

      <section className="arena-panel p-5" data-testid="cta-the-hunt">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">The hunt</h2>
            <Bilingual
              en="The whole campaign, played as a game: five raids, one pool of 150 actions, and a market of probes you choose from. Nothing runs until you say so."
              th={`${GAME_WORDS.hunt.th}ทั้งรอบ เล่นเป็นเกม — ห้ามัลติภาค ${GAME_WORDS.pool.th} 150 การกระทำ และตลาด${GAME_WORDS.probe.th}ที่คุณเลือกเอง และไม่มีอะไรรันจนกว่าคุณจะสั่ง`}
              className="max-w-md text-sm text-slate-400"
            />
          </div>
          <Link href="/campaign" className="arena-button px-4 py-2" data-testid="cta-the-hunt-link">
            Open the hunt
          </Link>
        </div>
      </section>

      <footer className="border-t border-arena-border pt-6 max-w-md text-sm text-slate-400">
        <p className="max-w-md">
          Evidence before claims. Every reported issue is backed by recorded actions and screenshots
          from a real browser run.
        </p>
      </footer>
    </main>
  )
}