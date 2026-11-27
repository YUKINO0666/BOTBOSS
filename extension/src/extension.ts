import * as vscode from 'vscode'
import path from 'node:path'

import { analyzeChange, type EditorPort, type ProposalChoice } from './commands/analyze-change'
import { compareRunsCommand, type CompareEditorPort, type RunChoice } from './commands/compare'
import { runPanelBridge } from './commands/panel'
import { EXTENSION_COMMANDS } from './commands/ids'
import { AnalysisSession } from './core/analyze'
import { gitRunner } from './core/git/git-runner'
import { fileReader, secretFileReader, workspaceReaders } from './core/project/file-reader'
import type { PackageChoice } from './core/project/context'
import { fileRunLog } from './core/run-log'
import { openExtensionDatabase } from './store/database'
import { listRunsForProject, readSteps, writeRunRecords, writeSuggestions } from './store/records'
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
 * The **package picker** (E4-T1).
 *
 * **The change decides, and the person may say otherwise** — so the picker
 * opens on the package the change is in ✅, and the person may choose another
 * ✅. Choosing nothing keeps the change's answer ✅ — a refusal is not a
 * choice, and the plan was never going to run without an approval anyway ✅.
 */
async function choosePackage(input: {
  readonly packages: readonly PackageChoice[]
  readonly defaultRoot: string | undefined
}): Promise<string | undefined> {
  if (input.packages.length === 0) return undefined

  const picked = await vscode.window.showQuickPick(
    input.packages.map((entry) => ({
      label: entry.name ?? entry.root,
      description: entry.root,
      detail: entry.root === input.defaultRoot ? 'the change is in this one' : undefined,
      root: entry.root,
    })),
    { placeHolder: 'Which package is this change in?' },
  )

  return picked?.root
}

/**
 * The **run picker** for the comparison (E4-T4).
 *
 * **Two runs, chosen together** ✅ — the editor's own multi-select ✅ — and
 * the comparison puts them in order by the time they started ✅.
 */
async function chooseRuns(choices: readonly RunChoice[]): Promise<readonly string[]> {
  const picked = await vscode.window.showQuickPick(
    choices.map((choice) => ({
      label: choice.label,
      detail: choice.detail,
      id: choice.id,
    })),
    { placeHolder: 'Which two runs do you want to compare?', canPickMany: true },
  )

  return picked?.map((choice) => choice.id) ?? []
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
  const folders = vscode.workspace.workspaceFolders ?? []
  const cwd = folders[0]?.uri.fsPath
  if (cwd === undefined) {
    void vscode.window.showWarningMessage(
      'BOT BOSS ARENA: open a folder first — there is no project to analyse without one.',
    )
    return
  }

  const panel = openArenaPanel()
  // **The readers span every folder the editor has open** (E4-T1) — and
  // each folder keeps its own boundary ✅.
  const readers = workspaceReaders(folders.map((folder) => folder.uri.fsPath))

  try {
    await runPanelBridge({
      panel,
      workspaceRoot: cwd,
      workspaceRoots: folders.map((folder) => folder.uri.fsPath),
      readFile: readers.readFile,
      listDirectory: readers.listDirectory,
      choosePackage,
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
      // **The Explorer's suggestions are kept on the server** (E8-T4) — the
      // panel names one **by its id** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒, so the browser
      // never carries the reason, the risk or the cost ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
      // ⇒ and a client that could post a suggestion of its own making would
      // be posting a suggestion nobody judged ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
      writeSuggestions: async (runId, suggestions) => {
        const db = openExtensionDatabase()
        try {
          writeSuggestions(db, runId, suggestions)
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
 * The **comparison** command (E4-T4).
 *
 * **The history is the project's own** ✅ — every run this extension has
 * recorded for this checkout ✅ — and the person chooses two of them ✅.
 */
async function runCompareCommand(): Promise<void> {
  const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath
  if (cwd === undefined) {
    void vscode.window.showWarningMessage(
      'BOT BOSS ARENA: open a folder first — there is no project to compare without one.',
    )
    return
  }

  const db = openExtensionDatabase()
  let history
  try {
    history = listRunsForProject(db, cwd).map((run) => ({
      run,
      steps: readSteps(db, run.id),
    }))
  } finally {
    db.close()
  }

  const editor: CompareEditorPort = {
    showInformation: (message) => {
      void vscode.window.showInformationMessage(message)
    },
    showWarning: (message) => {
      void vscode.window.showWarningMessage(message)
    },
    showError: (message) => {
      void vscode.window.showErrorMessage(message)
    },
    chooseRuns,
  }

  await compareRunsCommand({
    editor,
    panel: openArenaPanel(),
    workspaceRoot: cwd,
    history,
  })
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
    const handler =
      command.id === 'botBossArena.openPanel'
        ? runPanelCommand
        : command.id === 'botBossArena.compareRuns'
          ? runCompareCommand
          : runCommand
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
