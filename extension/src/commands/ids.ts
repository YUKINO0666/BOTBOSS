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
  /** What the command says when it is run and there is nothing behind it yet. */
  readonly notImplemented: string
}

/**
 * The commands — **one**, in E0.
 *
 * E0's rule is *"the extension installs, its one command appears, and nothing
 * else exists that could run anything"* (EXTENSION_PLAN §2). So the command
 * is **real** — it is registered, it is in the palette, it answers when it is
 * chosen — and what it answers is that **the work behind it has not been
 * built yet**. It does not pretend, and it does not run anything.
 */
export const EXTENSION_COMMANDS: readonly ExtensionCommand[] = [
  {
    id: 'botBossArena.analyzeChange',
    title: 'Analyze Change',
    notImplemented:
      'BOT BOSS ARENA: Analyze Change is not built yet — this is the E0 skeleton, and the command exists so the extension can be installed and seen.',
  },
]
