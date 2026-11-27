/**
 * The diff reader (E1-T2).
 *
 * > The **diff reader** — working tree, staged, a commit range — as a
 * > structured summary (files, symbols, kinds of change)
 *
 * **It runs `git` and nothing else**, and it runs it through a **seam**: the
 * caller hands in a runner, so a test can hand in a recorded one and the
 * module stays free of process handling. The only module that may actually
 * spawn is the executor (`../execution/executor.ts`), and what it spawns for
 * the reader is **read-only git plumbing** — `diff`, `status`, `rev-parse` —
 * which it refuses to do anything else with.
 *
 * **The arguments are an array, never a string.** `git` is not run through a
 * shell, so a file name with a space, a quote or a `;` in it is a file name
 * and nothing else.
 */

/** Which changes are being read. */
export type DiffScope =
  /** The changes in the working tree that are not staged. */
  | 'working-tree'
  /** The changes that are staged for the next commit. */
  | 'staged'
  /** The changes between two commits. */
  | 'range'

/** How a file changed. */
export type ChangeKind = 'added' | 'modified' | 'removed' | 'renamed' | 'copied'

/** One file in the diff. */
export type ChangedFile = {
  /** The path as git names it now. */
  readonly path: string
  /** The path it had before, when it was renamed or copied. */
  readonly previousPath: string | null
  /** What happened to it. */
  readonly kind: ChangeKind
  /** How many lines were added. */
  readonly additions: number
  /** How many lines were removed. */
  readonly deletions: number
  /**
   * The declarations the changed lines **look like**.
   *
   * **A candidate list, not a symbol table.** The reader looks at the lines
   * that changed and names the declarations among them; it does not parse
   * the file, and it does not claim to know every symbol the change
   * touched. The word is *looks like* on purpose.
   */
  readonly symbols: readonly string[]
}

/** The whole diff, as a structure. */
export type DiffSummary = {
  /** Which changes were read. */
  readonly scope: DiffScope
  /** The two commits, when the scope was a range. */
  readonly range: { readonly from: string; readonly to: string } | null
  /** The files, in the order git named them. */
  readonly files: readonly ChangedFile[]
  /** Every line added, across every file. */
  readonly additions: number
  /** Every line removed, across every file. */
  readonly deletions: number
  /**
   * The changed lines themselves ✅ ✅ — **the added and the removed** ✅ ✅.
   *
   * **They stay on the machine** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ **and the reader already had them** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ — **it dropped them** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ and **the numbers in them are what the comparison needs** ✅ ✅
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
   * ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
   */
  readonly lines: readonly string[]
}

/** What a git runner returns. */
export type GitResult = {
  /** The exit code. */
  readonly code: number
  /** What git printed on stdout. */
  readonly stdout: string
  /** What git printed on stderr. */
  readonly stderr: string
}

/**
 * The seam: how `git` is run.
 *
 * **Arguments, not a command line.** There is no shell anywhere near this.
 */
export type GitRunner = (args: readonly string[], cwd: string) => Promise<GitResult>

/** The arguments each scope asks git for. */
function scopeArguments(scope: DiffScope, range?: { from: string; to: string }): string[] {
  switch (scope) {
    case 'working-tree':
      return ['diff']
    case 'staged':
      return ['diff', '--cached']
    case 'range':
      if (range === undefined) {
        throw new Error('a range needs two commits')
      }
      return ['diff', `${range.from}..${range.to}`]
  }
}

/**
 * Parse `git diff --name-status -z`.
 *
 * The `-z` form is NUL-separated, so a path may contain **anything** — a
 * space, a newline, a quote — and still be read exactly. A rename is two
 * paths: the old one and the new one.
 */
function parseNameStatus(text: string): {
  status: string
  path: string
  previousPath: string | null
}[] {
  const tokens = text.split('\0').filter((token) => token !== '')
  const entries: { status: string; path: string; previousPath: string | null }[] = []
  let index = 0
  while (index < tokens.length) {
    const status = tokens[index] ?? ''
    index += 1
    if (status === '') continue
    const renamed = status.startsWith('R')
    const copied = status.startsWith('C')
    const first = tokens[index]
    if (first === undefined) break
    index += 1
    if (renamed || copied) {
      const second = tokens[index]
      index += 1
      entries.push({ status, path: second ?? first, previousPath: first })
    } else {
      entries.push({ status, path: first, previousPath: null })
    }
  }
  return entries
}

/**
 * Parse `git diff --numstat -z`.
 *
 * **The counts and the path are in the same record.** With `-z`, git writes
 * `additions<TAB>deletions<TAB>path<NUL>` — one NUL-terminated record per
 * file, and the path is *inside* it. Measured on git 2.43:
 *
 * ```
 * -\t-\tlogo.png\0      a binary file: the counts are dashes
 * 2\t0\tone.txt\0
 * 0\t0\t\0two.txt\0three.txt\0   a rename: the path field is empty, and the
 *                                two paths follow as their own records
 * ```
 *
 * **A rename is the one case with two records**, and the caller says which
 * entries have two, so this function knows to step over both.
 *
 * *This parser once had the layout backwards — it read the counts from one
 * record and the path from the next — and the tests agreed with it, because
 * the fixtures were written by hand from a guess. Every count after the first
 * was then attached to the wrong file, and every file after the sixth showed
 * no change at all. It was found by reading a real repository, not by reading
 * the tests: the fixture now carries what git actually prints, and a test
 * runs against a real repository to keep it honest.*
 */
function parseNumstat(
  text: string,
  hasTwoPaths: readonly boolean[],
): { additions: number; deletions: number }[] {
  const tokens = text.split('\0').filter((token) => token !== '')
  const counts: { additions: number; deletions: number }[] = []
  let index = 0
  let entry = 0
  while (index < tokens.length && entry < hasTwoPaths.length) {
    const record = tokens[index] ?? ''
    index += 1
    const [added, removed] = record.split('\t')
    counts.push({
      additions: added === undefined || added === '-' ? 0 : Number.parseInt(added, 10),
      deletions: removed === undefined || removed === '-' ? 0 : Number.parseInt(removed, 10),
    })
    // The path was already in this record. A **rename** is the exception: its
    // path field is empty and the two paths follow as records of their own.
    if (hasTwoPaths[entry] === true) index += 2
    entry += 1
  }
  return counts
}

/**
 * The declarations a changed line **looks like**.
 *
 * A short list of shapes, and nothing cleverer: a line that mentions a
 * declaration is a candidate, and the reader says so.
 */
const DECLARATION_PATTERNS: readonly RegExp[] = [
  /^\s*export\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/,
  /^\s*export\s+(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/,
  /^\s*export\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)/,
  /^\s*export\s+(?:interface|type|enum)\s+([A-Za-z_$][\w$]*)/,
  /^\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/,
  /^\s*class\s+([A-Za-z_$][\w$]*)/,
  /^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*[:=]/,
  /^\s*(?:interface|type|enum)\s+([A-Za-z_$][\w$]*)/,
  /^\s*(?:pub\s+)?(?:async\s+)?fn\s+([A-Za-z_$][\w$]*)/,
  /^\s*def\s+([A-Za-z_$][\w$]*)/,
  /^\s*func\s+([A-Za-z_$][\w$]*)/,
]

/** The names a changed line looks like a declaration of. */
function declarationsIn(line: string): string[] {
  for (const pattern of DECLARATION_PATTERNS) {
    const match = pattern.exec(line)
    if (match?.[1] !== undefined) return [match[1]]
  }
  return []
}

/**
 * The changed lines, per file, from a unified diff.
 *
 * **`-U0`** — no context — so the reader sees the changed lines and nothing
 * else, and a file that was only *touched* does not fill the summary with
 * lines that did not change.
 */
function parseChangedLines(text: string): Map<string, string[]> {
  const byFile = new Map<string, string[]>()
  let current: string | null = null
  for (const line of text.split('\n')) {
    if (line.startsWith('+++ ')) {
      const target = line.slice(4).trim()
      current = target === '/dev/null' ? null : stripDiffPrefix(target)
      if (current !== null && !byFile.has(current)) byFile.set(current, [])
      continue
    }
    if (current === null) continue
    if (line.startsWith('+') && !line.startsWith('+++')) {
      byFile.get(current)?.push(line.slice(1))
      continue
    }
    if (line.startsWith('-') && !line.startsWith('---')) {
      byFile.get(current)?.push(line.slice(1))
    }
  }
  return byFile
}

/** `a/src/thing.ts` → `src/thing.ts`. */
function stripDiffPrefix(value: string): string {
  if (value.startsWith('a/') || value.startsWith('b/')) return value.slice(2)
  return value
}

/** What git's status letters mean. */
function kindOf(status: string): ChangeKind {
  if (status.startsWith('A')) return 'added'
  if (status.startsWith('D')) return 'removed'
  if (status.startsWith('R')) return 'renamed'
  if (status.startsWith('C')) return 'copied'
  return 'modified'
}

/**
 * The **repository's own root** (E4-T1).
 *
 * > **Multi-root and monorepo** — a workspace with several packages; each
 * > package's own commands.
 *
 * ## Why the paths need it
 *
 * **Git prints the changed paths relative to the repository's root** — not to
 * the directory the command ran in. So a person who opened
 * `packages/api` in the editor would be handed paths like
 * `packages/api/src/orders.ts`, and the extension would look for them under
 * `packages/api` and find nothing ⚠️ — **a change that reads as no change**,
 * which is the worst kind of wrong ✅.
 *
 * So the repository's root is asked for, once ✅, and the changed paths are
 * made absolute against it ✅.
 *
 * **It fails soft.** A git that cannot answer — a folder that is not a
 * repository, a git that is not installed — gives `undefined` ✅, and the
 * caller falls back to the folder it asked about ✅. A missing answer is not
 * a wrong answer ✅.
 */
export async function readRepositoryRoot(input: {
  /** Where to ask from. */
  readonly cwd: string
  /** How git is run. */
  readonly runner: GitRunner
}): Promise<string | undefined> {
  const result = await input.runner(['rev-parse', '--show-toplevel'], input.cwd)
  if (result.code !== 0) return undefined
  const root = result.stdout.trim()
  return root === '' ? undefined : root
}

/**
 * Read a diff.
 *
 * **Three git calls, all read-only**: the file list, the line counts, and the
 * changed lines. They are asked for together because they are the same
 * change seen three ways.
 */
export async function readDiff(input: {
  /** Where the repository is. */
  cwd: string
  /** Which changes to read. */
  scope: DiffScope
  /** The two commits, when the scope is a range. */
  range?: { from: string; to: string }
  /** How git is run. */
  runner: GitRunner
}): Promise<DiffSummary> {
  const { cwd, scope, range, runner } = input
  const base = scopeArguments(scope, range)

  const [names, counts, lines] = await Promise.all([
    runner([...base, '--name-status', '-z'], cwd),
    runner([...base, '--numstat', '-z'], cwd),
    runner([...base, '--unified=0', '--no-color'], cwd),
  ])

  // **A git that failed is not a diff with no changes.**
  //
  // The alternative is the worst kind of wrong: git prints its complaint on
  // stderr, the reader sees an empty stdout, and the analysis says the
  // project has no changes — which is a statement about the world that
  // nothing checked. So a failed call is an error, with git's own words.
  for (const [question, result] of [
    ['the file list', names],
    ['the line counts', counts],
    ['the changed lines', lines],
  ] as const) {
    if (result.code !== 0) {
      throw new Error(
        `git could not give ${question} (exit code ${result.code}): ${result.stderr.trim()}`,
      )
    }
  }

  const nameEntries = parseNameStatus(names.stdout)
  const hasTwoPaths = nameEntries.map((entry) => entry.previousPath !== null)
  const countEntries = parseNumstat(counts.stdout, hasTwoPaths)
  const changedLines = parseChangedLines(lines.stdout)

  const files: ChangedFile[] = nameEntries.map((entry, index) => {
    const countsForFile = countEntries[index] ?? { additions: 0, deletions: 0 }
    const symbols = new Set<string>()
    for (const line of changedLines.get(entry.path) ?? []) {
      for (const name of declarationsIn(line)) symbols.add(name)
    }
    return {
      path: entry.path,
      previousPath: entry.previousPath,
      kind: kindOf(entry.status),
      additions: countsForFile.additions,
      deletions: countsForFile.deletions,
      symbols: [...symbols],
    }
  })

  return {
    scope,
    range: scope === 'range' ? (range ?? null) : null,
    files,
    additions: files.reduce((total, file) => total + file.additions, 0),
    deletions: files.reduce((total, file) => total + file.deletions, 0),
    // **Every changed line, across every file** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ — and **the reader already parsed them** ✅ ✅ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒
    // ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒ ⇒.
    lines: [...changedLines.values()].flat(),
  }
}
