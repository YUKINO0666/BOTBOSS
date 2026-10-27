/**
 * Route-level fallback while the arena segment streams (M1-T7).
 *
 * Next renders this the moment navigation starts, so the player sees a frame
 * that matches the layout they are about to get rather than a browser spinner.
 * The skeleton mirrors the real regions so the transition does not reflow.
 *
 * **Its box has its own test id**, `arena-loading-frame`, and not the Web
 * World's `web-world-pending`. Two different states used to answer to the
 * same id: this skeleton ("Loading the arena…") and the Web World's own
 * Suspense fallback ("Checking the demo store…"). A locator for the second
 * could land on the first — and did, which made a state that says *what it
 * waits for* look like one that does not. One id, one state.
 */

export default function ArenaLoading() {
  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6" data-testid="arena-loading">
      <section className="arena-panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <div className="h-3 w-28 rounded bg-arena-border" />
            <div className="h-7 w-64 rounded bg-arena-border" />
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div className="h-10 w-20 rounded bg-arena-border" />
            <div className="h-10 w-20 rounded bg-arena-border" />
            <div className="h-10 w-20 rounded bg-arena-border" />
          </div>
        </div>
        <div className="mt-4 h-4 w-3/4 rounded bg-arena-border" />
      </section>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section className="arena-panel overflow-hidden">
          <div className="border-b border-arena-border px-4 py-2">
            <span className="text-sm font-semibold text-slate-500">Web World</span>
          </div>
          <div
            className="flex h-[28rem] items-center justify-center bg-slate-900/40 text-sm text-slate-400"
            data-testid="arena-loading-frame"
          >
            Loading the arena…
          </div>
        </section>

        <section className="arena-panel p-4">
          <span className="text-sm font-semibold text-slate-500">AI Squad</span>
          <div className="mt-3 grid gap-2">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="h-16 rounded-lg border border-arena-border" />
            ))}
          </div>
        </section>
      </div>

      <p className="text-xs text-slate-600" lang="th">
        กำลังเตรียมสนาม — สถานะนี้แสดงระหว่างรอข้อมูลจริง ไม่ใช่ผลลัพธ์ที่จำลองขึ้นมา
      </p>
    </main>
  )
}