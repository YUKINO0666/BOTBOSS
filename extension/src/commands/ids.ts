/**
 * The commands the extension contributes.
 *
 * **The ids live here, and nowhere else.** The manifest (`package.json`) is
 * what puts a command in the palette, and `src/extension.ts` is what
 * registers its handler — so the two could drift, and a drifted command is a
 * command that appears in the palette and does nothing when it is chosen.
 *
 * So the **ids are written down once**, and two tests hold the two sides to
 * it: the manifest's `contributes.commands` and the registered handlers must
 * be exactly this list. Neither side may grow a command on its own.
 *
 * **This file imports nothing.** It is the vocabulary the manifest, the
 * adapter and the test all read, so it has to be the one piece that cannot
 * fail to load.
 */

/** One contributed command. */
export type ExtensionCommand = {
  /** The id the editor and the handler agree on. */
  readonly id: string
  /** The title the palette shows. */
  readonly title: string
  /**
   * What the command promises, in one line.
   *
   * **It is a promise, and the test holds it to it.** In E0 the promise was
   * *"not built yet"* — the honest answer of a skeleton. In E1 it is the
   * consent boundary itself: **nothing runs without a name**. A command that
   * promised more than it does would be the E0 failure all over again.
   */
  readonly promise: string
}

/**
 * The commands — **one**, and it is E1's.
 *
 * The command is real, it is in the palette, and **what it does is bounded**:
 * it reads the change, it proposes what the project itself declared, and it
 * asks — by name — before anything runs. The promise below is the whole of
 * the promise, and the test proves it.
 */
export const EXTENSION_COMMANDS: readonly ExtensionCommand[] = [
  {
    id: 'botBossArena.analyzeChange',
    title: 'Analyze Change',
    promise: 'BOT BOSS ARENA: nothing runs without a name.',
  },
  {
    id: 'botBossArena.openPanel',
    title: 'Open the Arena Panel',
    promise:
      'BOT BOSS ARENA: the plan is shown before anything runs, the risk ceiling is the person\'s to state, and nothing runs without a name.',
  },
  {
    id: 'botBossArena.compareRuns',
    title: 'Compare Runs',
    promise:
      'BOT BOSS ARENA: two runs of this project, side by side — what changed in the statuses, not just in the output.',
  },
]
