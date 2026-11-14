import { z } from 'zod'

import type {
  ArchetypeReach,
  ContentDrawRequest,
  ContentDrawResult,
} from '@/domain/rogue/app-kind'
import { seedPickMany, seedRange } from '@/domain/rogue/seed'

/**
 * The **ledger** — the **fifth** app kind (M9-T20).
 *
 * ## Why there is a fifth kind
 *
 * The PM's table of the five kinds (D-085 §4) named the fifth one **"a program with a command
 * line"**, and the arena's catalogue said the same thing in one line: *"the terminal program is not
 * in the catalogue until it is built"*. This is that program — and the PM's answer to the name was
 * **the app is `ledger`**, with **the terminal** as the name of its **page** (a *surface*). So the
 * app is a **ledger** (a book of money in and money out) and it is **reached through a terminal**:
 * the tester types a command and reads what the program printed.
 *
 * The other four kinds are all **websites**: the shop, the task board, the booking desk and the
 * helpdesk are pages a browser loads. The ledger is a **program**, and that is the whole point of
 * adding it: the thing under test is a **parameter** (D-085), and a catalogue of websites only
 * proves the parameter is a parameter over websites.
 *
 * ## What it does **not** do
 *
 * It does not widen the **permitted action set** (spec §9 rule 4). The tester types with the
 * actions that already exist — a `fill` into the program's prompt and a `click` on its **Run**
 * button — and reads the output with a `read_text`, exactly as the shop's search box is typed
 * into and read. There is no "execute a command" action, and none was added: a program that could
 * be given a shell command would be a different and much larger boundary.
 *
 * It also brings **no walk, no plan and no door** (the PM's answer: *"ยังไม่มี level ของโปรแกรมให้เล่น"*).
 * The level's door arms the **shop** (M9-T10), and the ledger's scenario is refused by that door —
 * so the ledger is a project under test that a player has not been sent to yet, exactly like the
 * board, the booking desk and the helpdesk before their own turns.
 *
 * ## The ledger's one kind of page
 *
 * - `terminal` — the program's own page (`/terminal`): the prompt, the **Run** button, and the
 *   output the program printed.
 *
 * The ledger has **one** page and it reaches **two** paths: the page itself, and the operation
 * that runs a command (`/terminal/run`). The operation belongs to the **terminal**, the way the
 * basket's operations belong to the basket — a level that has no terminal may not run a command.
 *
 * ## The ledger's numbers
 *
 * A ledger holds **transactions**: money in (**credit**) and money out (**debit**). Each one
 * carries an **amount** — the size of the movement, always positive — and the program prints it
 * **signed**, because that is what a balance is made of: a credit adds, a debit takes away.
 *
 * The ledger has **one** rule of its own: the **minimum balance**. It is the level's number (M9-T3),
 * and the program must warn when the balance goes below it.
 */
export const LEDGER_ID = 'ledger' as const

/**
 * What this app is called, in the room's two languages ✅.
 *
 * **The app's own name, and not a level's to write** ✅ — the words a level may
 * write on the app's pages are the copy slots (M9-T4), and the name of the
 * project under test is not one of them ✅ (D-110).
 */
export const LEDGER_LABEL = { en: 'Program', th: 'โปรแกรม' } as const

/** The kinds of page the ledger renders — the ledger's own closed list. */
export const LEDGER_SURFACES = ['terminal'] as const

export const LedgerSurfaceSchema = z.enum(LEDGER_SURFACES)

export type LedgerSurface = z.infer<typeof LedgerSurfaceSchema>

/**
 * The ledger's **areas** — where a fault of the ledger lives.
 *
 * The ledger is not a shop, not a board, not a desk and not a helpdesk: it has no basket, no
 * sprint, no day of appointments and no queue of tickets. So a family filed under "cart" or
 * "queue" would be a fault of another app, and the areas are the ledger's own.
 */
export const LEDGER_AREAS = ['amounts', 'commands', 'filtering', 'reporting'] as const

export type LedgerArea = (typeof LEDGER_AREAS)[number]

/**
 * What each kind of page reaches — the closed table a level's policy is built from.
 *
 * The terminal reaches the page itself and the operation that runs a command. Both are named
 * exactly, because the path policy is a **path** policy: a path that is not written down is not
 * allowed, and `/terminal/run` is a different path from `/terminal`.
 */
export const LEDGER_REACH: Readonly<Record<LedgerSurface, ArchetypeReach>> = {
  terminal: { paths: ['/terminal', '/terminal/run'] },
}

/**
 * The commands the program knows — the ledger's own three.
 *
 * A **closed** list, because a command is a word the program either knows or does not, and a
 * command the program has never heard of is the fault LG-02 is about. The list lives here so the
 * arena and the store cannot answer "what can this program do?" differently.
 */
export const LEDGER_COMMANDS = ['balance', 'statement', 'summary'] as const

export const LedgerCommandSchema = z.enum(LEDGER_COMMANDS)

export type LedgerCommand = z.infer<typeof LedgerCommandSchema>

/**
 * The filters a statement may be asked for — the two kinds of movement there are.
 *
 * A **closed** list, and it is the same list as the kinds of transaction: a filter names the kind
 * of movement it wants, and a filter that named anything else would be a filter the program cannot
 * answer.
 */
export const LEDGER_FILTERS = ['credit', 'debit'] as const

export const LedgerFilterSchema = z.enum(LEDGER_FILTERS)

export type LedgerFilter = z.infer<typeof LedgerFilterSchema>

/**
 * The two kinds of movement — money in and money out.
 */
export const LEDGER_TRANSACTION_KINDS = ['credit', 'debit'] as const

export const LedgerTransactionKindSchema = z.enum(LEDGER_TRANSACTION_KINDS)

export type LedgerTransactionKind = z.infer<typeof LedgerTransactionKindSchema>

/**
 * One transaction the ledger holds.
 *
 * The shape is bounded on **every** side, because these are the words the program will print and
 * the words a check will read: the label is short enough to be a label, the amount is a whole
 * number of baht, and the amount is **positive** — the sign is the transaction's **kind**, so a
 * number that carries its own sign could say "-200 debit" and mean two different things.
 */
export const LedgerTransactionSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(40)
      .regex(/^[a-z0-9-]+$/, 'a transaction id is lowercase letters, digits and dashes'),
    /** What the movement was for, as the program prints it. */
    label: z.string().min(1).max(80),
    /** The same, in Thai. */
    labelTh: z.string().min(1).max(80),
    /** Whether the money came in or went out. */
    kind: LedgerTransactionKindSchema,
    /** How much moved — always positive; the sign comes from the kind. */
    amount: z.number().int().min(1).max(1_000_000),
  })
  .strict()

export type LedgerTransaction = z.infer<typeof LedgerTransactionSchema>

/** The content a level of the ledger supplies: its transactions. */
export const LedgerLevelContentSchema = z.array(LedgerTransactionSchema).min(1).max(12)

export type LedgerLevelContent = z.infer<typeof LedgerLevelContentSchema>

/**
 * The ledger's **rules** — the numbers the program judges itself against.
 *
 * The **minimum balance** is the level's own: the program must warn when the balance goes below
 * it, and the number belongs to the scenario and not to the code (M9-T3).
 */
export const LedgerRulesSchema = z
  .object({
    /** The balance the program warns about when the balance is below it. */
    minBalance: z.number().int().min(-1_000_000).max(1_000_000),
  })
  .strict()

export type LedgerRules = z.infer<typeof LedgerRulesSchema>

/**
 * The ledger's scenario — what a world of the ledger reads when it is armed.
 *
 * The `app` field is **required** here, like the other apps' and unlike the shop's: the ledger is
 * not the default, so a scenario that did not name it could be armed into the shop. A scenario
 * that names another app is refused by that app's own shape.
 */
export const LedgerScenarioSchema = z
  .object({
    /** Which app this scenario arms. The ledger always says. */
    app: z.literal(LEDGER_ID),
    /** The transactions this ledger holds. */
    transactions: z.array(LedgerTransactionSchema).min(1).max(12),
    /** The numbers the program judges itself against. */
    rules: LedgerRulesSchema,
    /** The faults this program has switched on. */
    armedFaults: z
      .array(z.string().min(1).max(80).regex(/^[a-z0-9-]+$/, 'a fault name is lowercase and dashed'))
      .max(64)
      .refine((faults) => new Set(faults).size === faults.length, 'a fault is armed twice'),
  })
  .strict()

export type LedgerScenario = z.infer<typeof LedgerScenarioSchema>

/**
 * The groups a level may write: the program's identity, and the one kind of page it renders.
 *
 * The one page comes from `LEDGER_SURFACES` rather than from a second list, so the kind a level's
 * **route** may walk and the kind it may write **words** for are one list and cannot drift apart.
 */
export const LEDGER_COPY_GROUPS = ['ledger', ...LEDGER_SURFACES] as const

export type LedgerCopyGroup = (typeof LEDGER_COPY_GROUPS)[number]

/**
 * How long each word may be — the **bounds**, group by group, slot by slot.
 *
 * These are the arena's bounds; the ledger holds its own copy (`demo/ledger-pages.mjs`) and a unit
 * test holds the two to each other, so a bound that drifts is a red test and not a program the
 * arena thinks it may send and the ledger refuses.
 *
 * ## The words a finding is read through belong to the program
 *
 * The catalogue is **not** every word on the page. It is the **copy slots** — the words that make
 * a level feel like a different program. The words a check reads and a plan clicks ("Run", "No
 * entries", "Balance below the minimum") are the program's own, and a level cannot write them: a
 * level that could rewrite them could write a finding off the page (M9-T4).
 */
export const LEDGER_COPY_BOUNDS = {
  ledger: { name: 60 },
  terminal: { heading: 60, subtitle: 120 },
} as const satisfies Record<LedgerCopyGroup, Record<string, number>>

/**
 * The ledger of today — its rules, as the arena holds them.
 *
 * The arena cannot import the demo's own constants (`src/**` may not import `demo/**`), so this is a
 * **copy**, and a copy is a thing that can drift. A unit test holds the two to each other, so a
 * drift is a red test and not a program that quietly warns about a different balance.
 */
export const DEFAULT_LEDGER_RULES: LedgerRules = {
  minBalance: 0,
}

/**
 * The scenarios the **ledger** performs (M9-T8).
 *
 * A ledger has no basket, no sprint, no day of appointments and no queue of tickets, so it has
 * none of the shop's shapes, none of the board's, none of the desk's and none of the helpdesk's: it
 * has an entry, a total, a filter and a balance. The list is closed for the same reason the others
 * are — a scenario the app has never been asked to perform is a scenario nobody can prove.
 */
export const LEDGER_SCENARIO_SHAPES = [
  'a-ledger-with-three-transactions',
  'a-ledger-asked-an-unknown-command',
  'a-ledger-with-no-credits',
  'a-ledger-below-the-minimum',
] as const

export type LedgerScenarioShape = (typeof LEDGER_SCENARIO_SHAPES)[number]

/**
 * The ledger's own transaction words — the labels a level's transactions may carry.
 *
 * The **labels** are the level's own, and the words a *finding* is read through — "No entries",
 * "Balance below the minimum" — are **not** here: a level that could rewrite those could write a
 * finding off the page (M9-T4).
 */
const LEDGER_TRANSACTION_WORDS = [
  { id: 'rent', label: 'Rent', labelTh: 'ค่าเช่า' },
  { id: 'groceries', label: 'Groceries', labelTh: 'ค่าซื้อของ' },
  { id: 'phone-bill', label: 'Phone bill', labelTh: 'ค่าโทรศัพท์' },
  { id: 'invoice-paid', label: 'Invoice paid', labelTh: 'จ่ายใบแจ้งหนี้' },
  { id: 'salary', label: 'Salary', labelTh: 'เงินเดือน' },
  { id: 'refund', label: 'Refund', labelTh: 'เงินคืน' },
  { id: 'transfer-in', label: 'Transfer in', labelTh: 'โอนเข้า' },
  { id: 'transfer-out', label: 'Transfer out', labelTh: 'โอนออก' },
] as const

/**
 * What each shape needs from the ledger.
 *
 * The **kinds** are the shape's own requirement: a ledger with no credits has to have none of
 * them, and a ledger below the minimum has to have nothing but withdrawals — otherwise the fault
 * it performs could not show itself.
 */
type LedgerShapePlan = {
  /** How many transactions the level's ledger holds. */
  readonly count: number
  /** What kind of movement each transaction is. */
  readonly kinds: readonly LedgerTransactionKind[]
}

const LEDGER_SHAPE_PLANS: Readonly<Record<LedgerScenarioShape, LedgerShapePlan>> = {
  'a-ledger-with-three-transactions': {
    count: 3,
    kinds: ['credit', 'debit', 'debit'],
  },
  'a-ledger-asked-an-unknown-command': {
    count: 3,
    kinds: ['credit', 'debit', 'debit'],
  },
  'a-ledger-with-no-credits': {
    count: 3,
    kinds: ['debit', 'debit', 'debit'],
  },
  'a-ledger-below-the-minimum': {
    count: 3,
    kinds: ['debit', 'debit', 'debit'],
  },
}

/**
 * The ledger's **drawer** — how a level's transactions are drawn from a seed (M9-T8).
 *
 * The content is the **ledger's own vocabulary**: a transaction is an id, a label, a kind and an
 * amount, and the ledger knows what those are. The arena asks the app for its content and never
 * learns what a transaction is (D-085).
 */
export function drawLedgerContent(request: ContentDrawRequest): ContentDrawResult {
  const plan = LEDGER_SHAPE_PLANS[request.shape as LedgerScenarioShape]
  if (plan === undefined) {
    return { ok: false, reason: `the ledger does not perform a "${request.shape}" scenario` }
  }

  const words = seedPickMany(request.seed, 'ledger:catalogue', LEDGER_TRANSACTION_WORDS, plan.count)
  const transactions = words.map((word, index) => ({
    id: word.id,
    label: word.label,
    labelTh: word.labelTh,
    kind: plan.kinds[index] ?? 'debit',
    amount: seedRange(request.seed, `ledger:amount:${index}`, 10, 900),
  }))

  const parsed = LedgerLevelContentSchema.safeParse(transactions)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the ledger drew transactions it cannot hold: ${issues}` }
  }

  return { ok: true, content: parsed.data }
}

/**
 * What the program is asked for when a level is played in it (M9-T25).
 *
 * The same three things every app is asked for ✅ — the **shape** the boss
 * needs ✅, the level's own **content** ✅ and the **faults** the program has
 * switched on ✅ — and the app answers with **its own** scenario ✅.
 */
export type LedgerScenarioRequest = {
  /** The scenario the program performs — the shape the boss needs. */
  readonly shape: string
  /** The level's own transactions — what the program holds. */
  readonly content: readonly unknown[]
  /** The faults this program has switched on. */
  readonly armedFaults: readonly string[]
}

/** What the program answered. */
export type LedgerScenarioResult =
  | { ok: true; scenario: LedgerScenario }
  | { ok: false; reason: string }

/**
 * Turn a level's content into the program's **scenario**.
 *
 * The program's rules are the program's own ✅: **the minimum balance** it
 * warns about, and nothing else ✅. A program has no basket, no points and no
 * day of appointments — those are other apps' ✅.
 *
 * The refusal is a refusal and not an exception ✅ — a level the program
 * cannot serve is a thing the caller has to be told about, in words ✅.
 */
export function deriveLedgerScenario(request: LedgerScenarioRequest): LedgerScenarioResult {
  const shape = LEDGER_SCENARIO_SHAPES.find((candidate) => candidate === request.shape)
  if (shape === undefined) {
    return { ok: false, reason: `the program does not perform a "${request.shape}" scenario` }
  }

  const content = LedgerLevelContentSchema.safeParse(request.content)
  if (!content.success) {
    const issues = content.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the level's transactions are not the program's: ${issues}` }
  }

  const scenario = {
    app: LEDGER_ID,
    transactions: content.data.map((transaction) => ({ ...transaction })),
    rules: { ...DEFAULT_LEDGER_RULES },
    armedFaults: [...request.armedFaults],
  }

  const parsed = LedgerScenarioSchema.safeParse(scenario)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the program cannot serve this scenario: ${issues}` }
  }

  return { ok: true, scenario: parsed.data }
}
