import { Bilingual } from '@/app/_components/bilingual'
import { GAME_WORDS } from '@/domain/arena/vocabulary'

/**
 * The hunt's **loading state** (GAME.md §7.9).
 *
 * The hunt is the game's **main screen** — the door the player comes through
 * to play the whole thing — and until now it said **nothing** while it was
 * coming: no `loading.tsx`, so the page went from blank to everything, and a
 * player who arrived during that gap had nothing to look at. The arena's own
 * door has had a loading state since M1; the hunt did not.
 *
 * ## What it is
 *
 * **A frame that matches the layout the player is about to get** — the same
 * rule as the arena's own skeleton ✅ ✅ — so the transition does not reflow
 * and the player can see where they are going.
 *
 * ## Its own names
 *
 * **The skeleton never answers to the real regions' names** ✅ ✅ — the hunt's
 * own regions are `campaign-command-area` ✅ ✅, `campaign-pool` ✅ ✅,
 * `campaign-boss-bar` ✅ ✅ and `campaign-market` ✅ ✅, and a locator that
 * meant *"the hunt's command area"* ✅ ✅ must not land on a **skeleton** ✅ ✅
 * ✅ — two different states answering to one id is how a state that says
 * *what it waits for* ends up looking like one that does not ✅ ✅ (the same
 * lesson the arena's own skeleton carries ✅ ✅).
 *
 * ## It says what it is waiting for
 *
 * The arena's skeleton says what it waits for ✅ ✅; so does this one ✅ ✅ —
 * a loading state that names nothing is a spinner with better manners ✅ ✅.
 *
 * ## What it is not
 *
 * **It is not the hunt** ✅ ✅ — no number on it is the hunt's ✅ ✅ (the pool
 * is a bar of blocks ✅ ✅, the boss's five cells are blocks ✅ ✅ ✅), so a
 * reader can never mistake a shape for a finding ✅ ✅ ✅.
 */
export default function CampaignLoading() {
  return (
    <main
      id="main"
      tabIndex={-1}
      className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6"
      data-testid="campaign-loading"
    >
      <section className="arena-panel p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          {/* The title, while the title is being read. */}
          <div className="space-y-2">
            <div className="h-8 w-56 rounded bg-arena-border" />
            <div className="h-4 w-72 rounded bg-arena-border" />
          </div>

          {/* The three numbers the hunt's header carries. */}
          <div className="grid grid-cols-3 gap-4">
            {[0, 1, 2].map((row) => (
              <div key={row} className="h-10 w-20 rounded bg-arena-border" />
            ))}
          </div>
        </div>
      </section>

      {/* **The same two columns as the hunt itself** ✅ ✅ — the command area
          on the narrow side ✅ ✅, the hunt's panels on the wide one ✅ ✅ —
          so nothing moves when the real screen arrives ✅ ✅ ✅. */}
      <div className="grid gap-6 lg:grid-cols-[1fr_2fr] lg:items-start">
        <section className="arena-panel p-4" data-testid="campaign-loading-command">
          <div className="h-4 w-32 rounded bg-arena-border" />
          <div className="mt-3 space-y-2">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="h-14 rounded-lg border border-arena-border" />
            ))}
          </div>
        </section>

        <div className="flex flex-col gap-6">
          <section className="arena-panel p-4" data-testid="campaign-loading-pool">
            <div className="h-4 w-24 rounded bg-arena-border" />
            <div className="mt-3 h-3 w-full rounded bg-arena-border" />
          </section>

          <section className="arena-panel p-4" data-testid="campaign-loading-boss">
            <div className="h-4 w-28 rounded bg-arena-border" />
            {/* **Five cells** ✅ ✅ — the boss has five shields ✅ ✅ ✅, and the
                skeleton shows the shape of what is coming ✅ ✅ ✅. */}
            <div className="mt-3 grid grid-cols-5 gap-2">
              {[0, 1, 2, 3, 4].map((cell) => (
                <div key={cell} className="h-16 rounded-lg border border-arena-border" />
              ))}
            </div>
          </section>

          <section className="arena-panel p-4" data-testid="campaign-loading-market">
            <div className="h-4 w-32 rounded bg-arena-border" />
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {[0, 1].map((card) => (
                <div key={card} className="h-28 rounded-lg border border-arena-border" />
              ))}
            </div>
          </section>
        </div>
      </div>

      <Bilingual
        en="Loading the hunt… this state is shown while it waits for real data, not a simulated result."
        th={`กำลังโหลด${GAME_WORDS.hunt.th}… สถานะนี้แสดงระหว่างรอข้อมูลจริง ไม่ใช่ผลลัพธ์ที่จำลองขึ้นมา`}
        className="max-w-md text-xs text-slate-400"
      />
    </main>
  )
}
