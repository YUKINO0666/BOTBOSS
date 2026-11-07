import { z } from 'zod'

import type { ArchetypeReach } from '@/domain/rogue/app-kind'
import { PAGE_ARCHETYPES, PageArchetypeSchema } from '@/domain/rogue/page-archetypes'

/**
 * The **shop** — the first **app kind** (D-085).
 *
 * ## What an app kind is
 *
 * A level is a **project under test** (D-085), and the project under test is
 * named by the level. The app kind is where everything the project brings is
 * written down, so the level itself carries only what **varies**:
 *
 * - the **surfaces** — the kinds of page the app has;
 * - the **paths** each surface reaches — the closed table the run's allowlist
 *   is built from (M9-T5);
 * - the **content** a level supplies (the shop's products);
 * - the **scenario's** shape — what the app reads when a world is armed
 *   (M9-T3);
 * - the **copy slots** — the words a level may write (M9-T4).
 *
 * The **fault families** are *not* here: they are the private face of the boss
 * and they live in `fault-grammar.ts`, which no client may import. The app kind
 * says what an app *is*, never what is wrong with it.
 *
 * ## The shop's own nine kinds of page
 *
 * The demo store serves seven URLs and renders nine kinds of page, because two
 * of the kinds are states of a URL the shop already serves:
 *
 * - `home` — the shop front (`/`): the catalogue, the search box, and the
 *   "add to basket" control on every card;
 * - `search` — the shop front **in its search state** (`/?q=…`): the same page,
 *   filtered;
 * - `list` — the catalogue as a list: the grid the front renders;
 * - `product` — one product's own page (`/product/<id>`);
 * - `basket` — `/cart`: the lines, the summary and the promo box;
 * - `promo` — the promo box inside the basket (a region of `/cart`);
 * - `checkout` — `/checkout`: the address form and the submit control;
 * - `orders` — `/orders`: what the customer has bought;
 * - `account` — the shop's account surfaces: the sign-up form, the sign-in
 *   form, and the header's account area (who the shop thinks you are).
 *
 * ## Why the list is a list of kinds and not of URLs
 *
 * A level's route is also the run's **allowlist** for that level (M9-T5), and
 * the allowlist is about paths. But the route is also about *what the plan
 * walks*, and the plan walks pages, not paths: the search state and the front
 * page are the same path and different pages, and the promo box is not a path
 * at all. Naming the kind keeps the two apart — the route says what the run
 * does, and the allowlist is built from the kinds that have a path.
 *
 * ## The basket's operations belong to the basket
 *
 * The "add to basket" control is printed on every product card — on the front
 * page, on the grid and on the product's own page — but what it does is change
 * **the basket**, and a level that has no basket may not change one. So the
 * three operations belong to the `basket` kind, and `home`, `search` and `list`
 * reach the front page and nothing else. The reason is a route that would
 * otherwise be broken: the search boss walks the **search page** and the basket,
 * and the card it clicks is on the search results — a page of the kind
 * `search`, which reaches `/` and nothing else.
 */

/** The app kind's id — how a level names the project under test. */
export const SHOP_ID = 'shop' as const

/** The kinds of page the shop renders — the shop's own closed list. */
export const SHOP_SURFACES = PAGE_ARCHETYPES

export const ShopSurfaceSchema = PageArchetypeSchema

export type ShopSurface = z.infer<typeof ShopSurfaceSchema>

/**
 * The shop's **areas** — where a fault of the shop lives.
 *
 * These are the seven the demo's own registry uses (`demo/defects.mjs`), so the
 * two can be compared against each other rather than each having its own
 * vocabulary — and a family's area is checked against this list, so a fault
 * cannot be filed under a part of the shop that does not exist.
 *
 * Another app brings its own areas: a task board has no "pricing", so the
 * areas are the **app's**, not the arena's.
 */
export const SHOP_AREAS = [
  'pricing',
  'cart',
  'checkout',
  'search',
  'inventory',
  'a11y',
  'auth',
] as const

export type ShopArea = (typeof SHOP_AREAS)[number]


/** The prefix the shop's product pages live under. */
export const PRODUCT_PATH_PREFIX = '/product/'

/**
 * What one kind of page reaches.
 *
 * `paths` are the paths the page reaches **exactly**; `collection` is the
 * prefix of a collection of things the page reaches (the product pages, whose
 * ids are the level's own products).
 */
export type { ArchetypeReach }

/** What each kind of page reaches — the closed table a level's policy is built from. */
export type ShopReach = Readonly<Record<ShopSurface, ArchetypeReach>>

/**
 * The table.
 *
 * Read off the shop's own pages (`demo/server.mjs`, `demo/render.mjs`): each
 * entry is the path the page is served on, plus the paths **the operation it
 * owns** posts to.
 *
 * - `home` — the shop front: the page itself;
 * - `search` — the front page in its search state: the **same path**, with a
 *   query on it;
 * - `list` — the catalogue as a grid: the front page again;
 * - `product` — one product's own page: a **collection** of the level's own
 *   products, and nothing else;
 * - `basket` — the basket page and the **operations on it** — put something
 *   in, change how many, take it out;
 * - `promo` — the promo box inside the basket: the path its form posts to;
 * - `checkout` — the checkout page, and the path its form posts to (the same
 *   path: a run may not post to a path the shop does not serve, and the shop
 *   serves this one twice);
 * - `account` — the sign-up form, the sign-in form, and the sign-out link in
 *   the header;
 * - `orders` — the order history.
 */
export const SHOP_REACH: ShopReach = {
  home: { paths: ['/'] },
  search: { paths: ['/'] },
  list: { paths: ['/'] },
  product: { paths: [], collection: PRODUCT_PATH_PREFIX },
  basket: { paths: ['/cart', '/cart/add', '/cart/update', '/cart/remove'] },
  promo: { paths: ['/cart/promo'] },
  checkout: { paths: ['/checkout'] },
  account: { paths: ['/login', '/signup', '/logout'] },
  orders: { paths: ['/orders'] },
}

/**
 * One product the level sells.
 *
 * The shape is bounded on **every** side, because these are the numbers the
 * shop will serve and the numbers a check will compare (D-072 §3): the price
 * is a whole number of baht, the stock is a whole number of items, and the
 * names are short enough to be a name and not a paragraph.
 *
 * The demo shop sells coffee by weight; a generated level sells one price per
 * product, because the level's own numbers are what its own checks compare.
 */
export const LevelProductSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(40)
      .regex(/^[a-z0-9-]+$/, 'a product id is lowercase letters, digits and dashes'),
    name: z.string().min(1).max(80),
    nameTh: z.string().min(1).max(80),
    /** The price, in whole baht. */
    price: z.number().int().min(0).max(1_000_000),
    /** How many are in stock. */
    stock: z.number().int().min(0).max(100_000),
  })
  .strict()

export type LevelProduct = z.infer<typeof LevelProductSchema>

/** The content a level of the shop supplies: its products. */
export const ShopLevelContentSchema = z.array(LevelProductSchema).min(1).max(12)

export type ShopLevelContent = z.infer<typeof ShopLevelContentSchema>

/** How long a piece of the shop's own text may be. */
export const SCENARIO_TEXT_MAX = 200

/** How many products a shop may sell. */
export const SCENARIO_PRODUCT_MAX = 12

/** How many faults a shop may have armed at once. */
export const SCENARIO_FAULT_MAX = 64

/** How long a product's id may be. */
export const SCENARIO_ID_MAX = 40

/** The largest price a shop may ask, in whole baht. */
export const SCENARIO_PRICE_MAX = 1_000_000

/** The most items a shop may have of one product. */
export const SCENARIO_STOCK_MAX = 100_000

/** A product's id: lowercase letters, digits and dashes. */
const ProductIdSchema = z
  .string()
  .min(1)
  .max(SCENARIO_ID_MAX)
  .regex(/^[a-z0-9-]+$/, 'a product id is lowercase letters, digits and dashes')

/** A piece of the shop's own text: something it can print. */
const ShopTextSchema = z.string().min(1).max(SCENARIO_TEXT_MAX)

/**
 * One product the shop **serves**.
 *
 * The shape is the shop's own — the fields the shop renders — and nothing
 * else. `.strict()`, so a scenario cannot carry a field the shop does not
 * understand: a field nobody reads is a place for something nobody checks to
 * hide.
 */
export const ScenarioProductSchema = z
  .object({
    id: ProductIdSchema,
    name: ShopTextSchema,
    nameTh: ShopTextSchema,
    category: ShopTextSchema,
    origin: ShopTextSchema,
    originTh: ShopTextSchema,
    notes: ShopTextSchema,
    notesTh: ShopTextSchema,
    /** The day it was roasted, or nothing for the things that are not roasted. */
    roastDate: ShopTextSchema.nullable(),
    /** The prices, keyed by weight in grams. */
    prices: z
      .record(z.string().regex(/^\d+$/, 'a weight is a number of grams'), z.number().int().min(0).max(SCENARIO_PRICE_MAX))
      .refine((prices) => Object.keys(prices).length > 0, 'a product has at least one price'),
    /** How many are in stock. */
    stock: z.number().int().min(0).max(SCENARIO_STOCK_MAX),
  })
  .strict()

export type ScenarioProduct = z.infer<typeof ScenarioProductSchema>

/** One promotion the shop honours. */
export const ScenarioPromoSchema = z
  .object({
    /** What the code takes off: a share of the goods, or a flat amount. */
    kind: z.enum(['percent', 'flat']),
    value: z.number().finite().min(0),
    /** What the shop calls the promotion, in a word a person can read. */
    label: ShopTextSchema,
  })
  .strict()

export type ScenarioPromo = z.infer<typeof ScenarioPromoSchema>

/**
 * The shop's **rules** — the numbers a quote is computed from.
 *
 * These are the four the pricing pipeline reads: the price of postage, the
 * threshold above which postage is free, the rate of tax, and the promotion
 * codes. A level that changes them changes what every number in the shop
 * means, so they are part of the scenario and not part of the code.
 */
export const ScenarioRulesSchema = z
  .object({
    /** The price of postage, in whole baht. */
    shippingFlat: z.number().int().min(0).max(SCENARIO_PRICE_MAX),
    /** The goods total above which postage is free, in whole baht. */
    freeShippingThreshold: z.number().int().min(0).max(SCENARIO_PRICE_MAX * 100),
    /** The rate of tax: a share of the goods, below one. */
    vatRate: z.number().finite().min(0).lt(1, 'the tax rate is a rate'),
    /** The promotion codes this shop honours, keyed by the code itself. */
    promoCodes: z.record(
      z.string().min(1).max(40).regex(/^[A-Z0-9-]+$/, 'a promotion code is capitals and dashes'),
      ScenarioPromoSchema,
    ),
  })
  .strict()

export type ScenarioRules = z.infer<typeof ScenarioRulesSchema>

/**
 * The shop's scenario — what a world of the shop reads when it is armed.
 *
 * The `app` field is **optional** and absent means the shop, so the scenario
 * the shop has always read stays byte-identical (M9-T3's promise). Every other
 * app names itself, because a scenario that did not would be read as the
 * shop's.
 */
export const ShopScenarioSchema = z
  .object({
    /** Which app this scenario arms. Absent means the shop. */
    app: z.literal(SHOP_ID).optional(),
    /** The catalogue this shop sells. */
    products: z.array(ScenarioProductSchema).min(1).max(SCENARIO_PRODUCT_MAX),
    /** The numbers the shop's quotes are computed from. */
    rules: ScenarioRulesSchema,
    /**
     * The faults this shop has switched on.
     *
     * Checked by **shape** here — a fault's name is lowercase letters, digits
     * and dashes — and by **known-ness** at the shop. The same fault twice is
     * refused: a list that says the same thing twice says nothing about what
     * is switched on.
     */
    armedFaults: z
      .array(z.string().min(1).max(80).regex(/^[a-z0-9-]+$/, 'a fault name is lowercase and dashed'))
      .max(SCENARIO_FAULT_MAX)
      .refine((faults) => new Set(faults).size === faults.length, 'a fault is armed twice'),
  })
  .strict()

export type ShopScenario = z.infer<typeof ShopScenarioSchema>

/**
 * The groups a level may write: the shop's identity, and the nine kinds of
 * page it renders.
 *
 * The nine come from `SHOP_SURFACES` rather than from a second list, so the
 * kinds a level's **route** may walk and the kinds it may write **words** for
 * are one list and cannot drift apart.
 */
export const SHOP_COPY_GROUPS = ['shop', ...SHOP_SURFACES] as const

export type ShopCopyGroup = (typeof SHOP_COPY_GROUPS)[number]

/**
 * How long each word may be — the **bounds**, group by group, slot by slot.
 *
 * These are the arena's bounds; the shop holds its own copy (`demo/pages.mjs`)
 * and a unit test holds the two to each other, so a bound that drifts is a red
 * test and not a level the arena thinks it may send and the shop refuses.
 *
 * The bounds are not decoration: a word is a word on a page, not a paragraph
 * and not a payload. The longest is the shop's tagline (200), the shortest are
 * the count nouns (20).
 */
export const SHOP_COPY_BOUNDS = {
  shop: { name: 60 },
  home: { heading: 60, subtitle: 120, tagline: 200 },
  search: { label: 60, placeholder: 80, categoryLabel: 40, allCategories: 40 },
  list: { countOne: 20, countMany: 20 },
  product: { originLabel: 20, roastedLabel: 30 },
  basket: { heading: 40, subtitle: 120, emptyTh: 120, summaryHeading: 60 },
  promo: { label: 80, appliedLabel: 30 },
  checkout: { heading: 40, subtitle: 120, notice: 240 },
  orders: { heading: 40, subtitle: 120, emptyTh: 120 },
  account: {
    signUpHeading: 60,
    signUpSubtitle: 120,
    signInHeading: 60,
    signInSubtitle: 120,
    titleSignUp: 60,
    titleSignIn: 60,
  },
} as const satisfies Record<ShopCopyGroup, Record<string, number>>

/**
 * The shop of today — its rules, as the arena holds them.
 *
 * The arena cannot import the demo's own constants (`src/**` may not import
 * `demo/**`), so this is a **copy**, and a copy is a thing that can drift. A
 * unit test holds the two to each other — the same way `DEMO_PRODUCT_IDS` is
 * held to `demo/data.mjs` — so a drift is a red test and not a shop that
 * quietly charges a different tax.
 *
 * The catalogue is **not** copied here: the default scenario is the shop of
 * today, and the shop of today is the shop's own business. A scenario that
 * does not change the rules changes nothing.
 */
export const DEFAULT_SCENARIO_RULES: ScenarioRules = {
  shippingFlat: 50,
  freeShippingThreshold: 2000,
  vatRate: 0.07,
  promoCodes: {
    WELCOME10: { kind: 'percent', value: 10, label: 'New customers — 10% off' },
    ARENA50: { kind: 'flat', value: 50, label: 'Flat ฿50 off' },
  },
}
