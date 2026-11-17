import * as vscode from 'vscode'
import path from 'node:path'

import { analyzeChange, type EditorPort, type ProposalChoice } from './commands/analyze-change'
import { runPanelBridge } from './commands/panel'
import { EXTENSION_COMMANDS } from './commands/ids'
import { AnalysisSession } from './core/analyze'
import { gitRunner } from './core/git/git-runner'
import { fileReader, secretFileReader } from './core/project/file-reader'
import { fileRunLog } from './core/run-log'
import { openExtensionDatabase } from './store/database'
import { writeRunRecords } from './store/records'
import { fileProbe } from './store/file-probe'
import { EXTENSION_EVIDENCE_ROOT, writeEvidenceFile } from './store/evidence-files'
import { openArenaPanel } from './ui/panel'

/**
 * The extension's entry point.
 *
 * **It and the panel are the only places that touch the editor.** The
 * boundary is enforced by a lint rule, not by this comment
 * (`eslint.config.mjs`, `extension/no-vscode-in-core`): nothing under
 * `src/core/**` may import the editor's API, because the core is the part a
 * hook outside the editor would call. **The panel** (`src/ui/**`) is the
 * surface that shows things to a person, so it reaches the editor — and it
 * reaches **nothing else**: it may not import the core (the lint rule
 * `extension/ui-does-not-know-the-core`), so the plan and the report come
 * through the bridge in `src/commands/**`.
 *
 * **What the command does, in one line:** it reads the change, it proposes
 * what the project itself declared, and it asks — by name — before anything
 * runs. **The editor is reached through a port** (`EditorPort`), which is
 * what keeps the logic testable and the core free of the editor.
 */

/** The channel the captured output goes to. */
let output: vscode.OutputChannel | undefined

/**
 * The editor, as the command needs it.
 *
 * **A port, not the editor.** The command's logic takes this and knows
 * nothing about `vscode`, so a test can drive the whole command without an
 * editor — and the core can be called from outside one entirely.
 */
function editorPort(): EditorPort {
  return {
    workspaceRoot(): string | undefined {
      const folder = vscode.workspace.workspaceFolders?.[0]
      return folder?.uri.fsPath
    },
    showInformation(message: string): void {
      void vscode.window.showInformationMessage(message)
    },
    showWarning(message: string): void {
      void vscode.window.showWarningMessage(message)
    },
    showError(message: string): void {
      void vscode.window.showErrorMessage(message)
    },
    showOutput(text: string): void {
      output?.appendLine(text)
    },
    async chooseProposal(choices: readonly ProposalChoice[]): Promise<string | undefined> {
      const picked = await vscode.window.showQuickPick(
        choices.map((choice) => ({
          label: choice.label,
          detail: choice.detail,
          id: choice.id,
        })),
        { placeHolder: 'Which command may run?' },
      )
      return picked?.id
    },
    async askName(prompt: string): Promise<string | undefined> {
      return vscode.window.showInputBox({
        prompt,
        placeHolder: 'your name',
        // `validateInput` is the editor's own hook — the name box refuses a
        // blank answer, so the refusal is the editor's and not only ours.
        validateInput: (value: string) =>
          value.trim() === '' ? 'a name is needed — an approval with nobody on it is not one' : undefined,
      })
    },
  }
}

/**
 * Run the command.
 *
 * **The session is per run**, so the proposals of one analysis are the
 * proposals of that analysis and no other — and the decisions go into the
 * extension's own storage, never into the workspace.
 */
async function runCommand(context: vscode.ExtensionContext): Promise<void> {
  const editor = editorPort()
  const cwd = editor.workspaceRoot()
  if (cwd === undefined) {
    editor.showWarning(
      'BOT BOSS ARENA: open a folder first — there is no project to analyse without one.',
    )
    return
  }

  const session = new AnalysisSession({
    log: fileRunLog(path.join(context.globalStorageUri.fsPath, 'runs')),
  })

  await analyzeChange({
    editor,
    session,
    readFile: fileReader(cwd),
    git: gitRunner(),
  })
}

/**
 * The panel's command (E3-T6).
 *
 * **It opens the panel and hands it to the bridge** — and the bridge is the
 * only place the two meet: the panel shows, the core judges, and neither
 * knows the other.
 */
async function runPanelCommand(context: vscode.ExtensionContext): Promise<void> {
  const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath
  if (cwd === undefined) {
    void vscode.window.showWarningMessage(
      'BOT BOSS ARENA: open a folder first — there is no project to analyse without one.',
    )
    return
  }

  const panel = openArenaPanel()

  try {
    await runPanelBridge({
      panel,
      workspaceRoot: cwd,
      readFile: fileReader(cwd),
      git: gitRunner(),
      // **The project's own secret files** — read so the prompt can be
      // checked against them before it is sent (D-090).
      readSecretFile: secretFileReader(cwd),
      probe: fileProbe,
      writeOutput: async (output) =>
        writeEvidenceFile({
          root: path.join(context.globalStorageUri.fsPath, EXTENSION_EVIDENCE_ROOT),
          runId: output.runId,
          name: output.name,
          text: output.text,
        }),
      // **The run's records go to the extension's own database** — so the
      // panel's run is in the history, and the report on the screen is the
      // report the rows hold.
      records: async (rows) => {
        const db = openExtensionDatabase()
        try {
          writeRunRecords(db, rows)
        } finally {
          db.close()
        }
      },
      log: fileRunLog(path.join(context.globalStorageUri.fsPath, 'runs')),
    })
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    void vscode.window.showErrorMessage(`BOT BOSS ARENA: the panel failed — ${reason}`)
  }
}

/**
 * VS Code calls this when the extension is activated.
 *
 * The handler of every contributed command is registered here, and each
 * handler is pushed onto `context.subscriptions` so the editor disposes of
 * it when the extension is deactivated — the editor's own rule, and the only
 * one that can be relied on for cleanup.
 */
export function activate(context: vscode.ExtensionContext): void {
  output = vscode.window.createOutputChannel('BOT BOSS ARENA')
  context.subscriptions.push(output)

  for (const command of EXTENSION_COMMANDS) {
    const handler = command.id === 'botBossArena.openPanel' ? runPanelCommand : runCommand
    context.subscriptions.push(
      vscode.commands.registerCommand(command.id, () => handler(context)),
    )
  }
}

/**
 * VS Code calls this when the extension is deactivated.
 *
 * There is nothing to undo: the extension owns no state, no process and no
 * file yet. It is here because the editor's contract has it, and because a
 * missing `deactivate` is a smell that says the cleanup was never thought
 * about.
 */
export function deactivate(): void {
  output = undefined
}
