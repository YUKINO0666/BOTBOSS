import Link from 'next/link'

export default function LandingPage() {
  return (
    <main
      className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center gap-10 p-8"
      data-testid="landing"
    >
      <header className="space-y-3">
        <p className="text-xs tracking-[0.3em] text-arena-accent uppercase">Software Testing Arena</p>
        <h1 className="text-5xl font-bold tracking-tight">BOT BOSS ARENA</h1>
        <p className="max-w-2xl text-slate-400">
          Take command of an AI testing squad. Run missions against a controlled demo world,
          inspect the evidence they collect, and produce bug reports you can defend.
        </p>
      </header>

      <section className="grid gap-4 sm:grid-cols-2">
        <Link href="/missions" className="arena-button" data-testid="cta-play-demo">
          <h2 className="text-lg font-semibold">Play Demo</h2>
          <p className="mt-2 text-sm text-slate-400">
            Pick a mission and reproduce a known defect in the controlled demo website. No API key
            required.
          </p>
        </Link>

        <Link href="/target" className="arena-button" data-testid="cta-test-my-website">
          <h2 className="text-lg font-semibold">Test My Website</h2>
          <p className="mt-2 text-sm text-slate-400">
            Point the squad at an authorized target URL and define what correct behaviour looks
            like.
          </p>
        </Link>
      </section>

      <section className="arena-panel p-5" data-testid="cta-the-hunt">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold">The hunt</h2>
            <p className="max-w-2xl text-sm text-slate-400">
              The whole campaign, played as a game: five raids, one pool of 150 actions, and a
              market of probes you choose from. Nothing runs until you say so.
            </p>
            <p className="max-w-2xl text-sm text-slate-500" lang="th">
              การล่าค้นทั้งรอบ เล่นเป็นเกม — ห้ามัลติภาค กองกำลัง 150 การกระทำ และตลาดเบาะที่คุณเลือกเอง
              และไม่มีอะไรรันจนกว่าคุณจะสั่ง
            </p>
          </div>
          <Link href="/campaign" className="arena-button px-4 py-2" data-testid="cta-the-hunt-link">
            Open the hunt
          </Link>
        </div>
      </section>

      <footer className="border-t border-arena-border pt-6 text-sm text-slate-500">
        <p>
          Evidence before claims. Every reported issue is backed by recorded actions and screenshots
          from a real browser run.
        </p>
      </footer>
    </main>
  )
}