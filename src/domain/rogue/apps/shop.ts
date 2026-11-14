import { z } from 'zod'

import type {
  ArchetypeReach,
  ContentDrawRequest,
  ContentDrawResult,
} from '@/domain/rogue/app-kind'
import { PAGE_ARCHETYPES, PageArchetypeSchema } from '@/domain/rogue/page-archetypes'
import { seedPickMany, seedRange } from '@/domain/rogue/seed'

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

/**
 * What this app is called, in the room's two languages ✅.
 *
 * **The app's own name, and not a level's to write** ✅ — the words a level may
 * write on the app's pages are the copy slots (M9-T4), and the name of the
 * project under test is not one of them ✅ (D-110).
 */
export const SHOP_LABEL = { en: 'Coffee shop', th: 'ร้านกาแฟ' } as const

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

/**
 * The scenarios the **shop** performs (M9-T8).
 *
 * A shape is not a basket. The **level** supplies the products, the prices and
 * the stock (D-072 §3); the shape says what the scenario has to *be* for the
 * fault to show at all. `single-light-item` is one cheap thing in the basket;
 * `threshold-crossing` is a basket that only clears the free-shipping threshold
 * **before** the discount is applied.
 *
 * ## Why the list lives here and not in the fault catalogue
 *
 * The shapes are the **app's**, not the fault's: a task board has no basket, so
 * it has no `single-light-item` either, and a family may not perform a shape
 * its app does not have (D-085). So each app kind holds its own closed list,
 * and the fault catalogue reads them from here rather than keeping a second
 * list beside them — two lists would drift, and the drift would be a family
 * performing a scenario its app never heard of.
 */
export const SHOP_SCENARIO_SHAPES = [
  'single-light-item',
  'single-heavy-item',
  'single-item-with-promo',
  'threshold-crossing',
  'buy-then-look',
  'sell-out-then-search',
  'one-more-than-stock',
  'three-different-items',
  'malformed-address',
  'wrong-password',
  'same-address-twice',
  'known-address',
] as const

export type ShopScenarioShape = (typeof SHOP_SCENARIO_SHAPES)[number]

/**
 * The shop's own product words — the names a level's products may carry.
 *
 * The **names** are the level's own (the level supplies its catalogue), and
 * the words a *finding* is read through — "Add to basket", "Subtotal",
 * "Total" — are **not** here: a level that could rewrite those could write a
 * finding off the page (M9-T4). Only the product's own name is a level's, and
 * it is exactly what an accessibility check needs in order to name a control.
 */
const SHOP_PRODUCT_WORDS = [
  { id: 'arabica', name: 'Arabica Reserve', nameTh: 'อาราบิก้าสงวน' },
  { id: 'robusta', name: 'Robusta Dark', nameTh: 'โรบัสต้าดาร์ก' },
  { id: 'geisha', name: 'Geisha Floral', nameTh: 'เกอิชาดอกไม้' },
  { id: 'catimor', name: 'Catimor Blend', nameTh: 'คาติมอร์ผสม' },
  { id: 'bourbon', name: 'Bourbon Honey', nameTh: 'บอร์บอนน้ำผึ้ง' },
  { id: 'typica', name: 'Typica Bright', nameTh: 'ติปิกาสดใส' },
  { id: 'pacamara', name: 'Pacamara Lot', nameTh: 'ปากามาร่าล็อต' },
  { id: 'caturra', name: 'Caturra Honey', nameTh: 'คาตัวร่ามิ้ง' },
] as const

/**
 * What each shape needs from the catalogue.
 *
 * The plan is what makes the shape **true**: a "light" thing has to be light
 * against the threshold, a sold-out thing has to have one left, and a
 * threshold-crossing basket has to have a sum that sits **on** the threshold —
 * above it before the discount, below it after.
 */
type ShopShapePlan = {
  /** How many products the level's catalogue holds. */
  readonly count: number
  /** The price of the product at this index, in whole baht. */
  readonly price: (seed: string, index: number) => number
  /** How many of each product are in stock. */
  readonly stock: number
}

const SHOP_SHAPE_PLANS: Readonly<Record<ShopScenarioShape, ShopShapePlan>> = {
  'single-light-item': {
    count: 1,
    price: (seed, index) => seedRange(seed, `shop:price:${index}`, 120, 780),
    stock: 8,
  },
  'single-heavy-item': {
    count: 1,
    price: (seed, index) => seedRange(seed, `shop:price:${index}`, 2_600, 5_200),
    stock: 8,
  },
  'single-item-with-promo': {
    count: 1,
    price: (seed, index) => seedRange(seed, `shop:price:${index}`, 600, 1_400),
    stock: 8,
  },
  'threshold-crossing': {
    count: 2,
    // The two prices **add up** to a number just above the free-shipping
    // threshold, so a discount that takes a tenth off drops the goods total
    // below it. The threshold itself is the shop's own default (2,000) — the
    // rules a level runs on are derived at the door from these same defaults.
    price: (seed, index) => {
      if (index === 0) return seedRange(seed, 'shop:price:0', 1_000, 1_100)
      const first = seedRange(seed, 'shop:price:0', 1_000, 1_100)
      const sum = seedRange(seed, 'shop:price:sum', 2_050, 2_200)
      return sum - first
    },
    stock: 8,
  },
  'buy-then-look': {
    count: 1,
    price: (seed, index) => seedRange(seed, `shop:price:${index}`, 400, 1_500),
    stock: 8,
  },
  'sell-out-then-search': {
    count: 1,
    price: (seed, index) => seedRange(seed, `shop:price:${index}`, 400, 1_500),
    // One left: the scenario buys the last one, and the search after it must
    // find nothing. A stock of two would not show it.
    stock: 1,
  },
  'one-more-than-stock': {
    count: 1,
    price: (seed, index) => seedRange(seed, `shop:price:${index}`, 400, 1_500),
    stock: 2,
  },
  'three-different-items': {
    count: 3,
    // Three **different** prices as well as three different products: the
    // scenario says "three different things", and two things at the same
    // price are not different things.
    price: (seed, index) => {
      const band = index === 0 ? [300, 700] : index === 1 ? [800, 1_200] : [1_300, 1_700]
      return seedRange(seed, `shop:price:${index}`, band[0] as number, band[1] as number)
    },
    stock: 8,
  },
  'malformed-address': {
    count: 1,
    price: (seed, index) => seedRange(seed, `shop:price:${index}`, 400, 1_500),
    stock: 8,
  },
  'wrong-password': {
    count: 1,
    price: (seed, index) => seedRange(seed, `shop:price:${index}`, 400, 1_500),
    stock: 8,
  },
  'same-address-twice': {
    count: 1,
    price: (seed, index) => seedRange(seed, `shop:price:${index}`, 400, 1_500),
    stock: 8,
  },
  'known-address': {
    count: 1,
    price: (seed, index) => seedRange(seed, `shop:price:${index}`, 400, 1_500),
    stock: 8,
  },
}

/**
 * The shop's **drawer** — how a level's catalogue is drawn from a seed (M9-T8).
 *
 * ## Why the shop draws its own catalogue
 *
 * The content is the **app's own vocabulary**: a product is an id, a name, a
 * price and a stock, and the shop knows what those are. The arena asks the app
 * for its content and never learns what a product is — that is what makes the
 * app kind a **parameter** rather than a second copy of the shop (D-085).
 *
 * ## Why the drawer knows the shape
 *
 * A shape is a **requirement on the numbers**: one light thing, three
 * different things, one thing with one left in stock. A catalogue drawn
 * without the shape could not carry it, and the fault would never show — so
 * the shape chooses the plan, and the plan chooses the numbers.
 *
 * ## What the drawer does not do
 *
 * It does not decide the shop's **rules** (the postage, the threshold, the tax
 * rate, the promotion codes). Those are derived at the door, from the app's
 * own defaults and the shape — M9-T10. The drawer only has to make the shape
 * **possible**.
 */
export function drawShopContent(request: ContentDrawRequest): ContentDrawResult {
  const plan = SHOP_SHAPE_PLANS[request.shape as ShopScenarioShape]
  if (plan === undefined) {
    return { ok: false, reason: `the shop does not perform a "${request.shape}" scenario` }
  }

  const words = seedPickMany(request.seed, 'shop:catalogue', SHOP_PRODUCT_WORDS, plan.count)
  const products = words.map((word, index) => ({
    id: word.id,
    name: word.name,
    nameTh: word.nameTh,
    price: plan.price(request.seed, index),
    stock: plan.stock,
  }))

  const parsed = ShopLevelContentSchema.safeParse(products)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the shop drew a catalogue it cannot serve: ${issues}` }
  }

  return { ok: true, content: parsed.data }
}

/**
 * The fields of a product that the **shop** fills in.
 *
 * A level supplies a product's **name** and its **price** and its **stock** —
 * the three things that make the level its own (D-072 §3). The rest is the
 * shop's own vocabulary: the category the shop's filter knows, where the goods
 * came from, what they taste like, and the day they were roasted.
 *
 * So the shop fills them in here, in the shop's own words, rather than the
 * level carrying fields it has no business choosing. The category is one the
 * shop's own filter knows (`single-origin`), so a level's product can still be
 * found by the shop's search.
 */
export const SHOP_PRODUCT_DEFAULTS = {
  category: 'single-origin',
  origin: 'Chiang Mai, Thailand',
  originTh: 'เชียงใหม่ ประเทศไทย',
  notes: 'A coffee of this shop.',
  notesTh: 'กาแฟของร้านนี้',
  roastDate: null,
} as const satisfies {
  category: string
  origin: string
  originTh: string
  notes: string
  notesTh: string
  roastDate: string | null
}

/**
 * The **weight** a level's product is sold in.
 *
 * A level sells **one** product at **one** price, so the weight is the shop's
 * own "one item" — and the shop renders that as "1 item" rather than as a
 * number of grams (the demo's `productCard` does exactly this for a weight of
 * `1`). So the basket line says "—" for its weight, and the Remove control's
 * accessible name names the product and nothing else.
 */
export const LEVEL_WEIGHT_GRAMS = '1'

/**
 * What the shop needs to be turned into a **scenario** (M9-T10).
 *
 * The door asks the app for the scenario it arms; this is what it asks with.
 */
export type ShopScenarioRequest = {
  /**
   * The scenario the shop performs — the shape the boss needs.
   *
   * A **string**, because the shape arrives from the fault catalogue and the
   * catalogue names it in its own words. The shop narrows it and says why when
   * it cannot.
   */
  readonly shape: string
  /** The level's own catalogue — its products. */
  readonly content: readonly unknown[]
  /** The faults this shop has switched on. */
  readonly armedFaults: readonly string[]
}

export type ShopScenarioResult =
  | { ok: true; scenario: ShopScenario }
  | { ok: false; reason: string }

/**
 * The shop's **rules** for a level.
 *
 * The rules are the shop's own defaults, with **one** number changed: the
 * free-postage threshold.
 *
 * The threshold decides whether postage is charged, and a level's prices are
 * drawn for the shape the boss needs — so the threshold has to be **above** the
 * goods the level's own basket carries, or the shop would send everything free
 * and the boss could never show. So the threshold is the catalogue's own total
 * plus one baht: one baht more than the goods, and postage is charged.
 *
 * **The one shape that keeps the default** is `threshold-crossing`. That
 * shape's prices are drawn *against* the shop's own threshold (its two prices
 * add up to just over ฿2,000), and its boss is about the threshold itself: a
 * discount that drops the goods below ฿2,000 must bring the postage back. A
 * threshold of "catalogue total plus one" would be above the raw total as
 * well, and the boss would have nothing to say.
 */
export function deriveShopRules(shape: ShopScenarioShape, catalogueTotal: number): ScenarioRules {
  const freeShippingThreshold =
    shape === 'threshold-crossing'
      ? DEFAULT_SCENARIO_RULES.freeShippingThreshold
      : catalogueTotal + 1

  return {
    shippingFlat: DEFAULT_SCENARIO_RULES.shippingFlat,
    freeShippingThreshold,
    vatRate: DEFAULT_SCENARIO_RULES.vatRate,
    // A copy, not the shared object: a scenario that a run may change must
    // not change the defaults the next level starts from.
    promoCodes: Object.fromEntries(
      Object.entries(DEFAULT_SCENARIO_RULES.promoCodes).map(([code, promo]) => [code, { ...promo }]),
    ),
  }
}

/**
 * Turn a level's content into the shop's **scenario** (M9-T10).
 *
 * This is the shop's half of the door: the level says what varies (the
 * catalogue, the shape, the fault) and the shop says what it can serve.
 *
 * The refusal is a refusal and not an exception — a level the shop cannot
 * serve is a thing the caller has to be told about, in words.
 */
export function deriveShopScenario(request: ShopScenarioRequest): ShopScenarioResult {
  const shape = SHOP_SCENARIO_SHAPES.find((candidate) => candidate === request.shape)
  if (shape === undefined) {
    return { ok: false, reason: `the shop does not perform a "${request.shape}" scenario` }
  }

  const content = ShopLevelContentSchema.safeParse(request.content)
  if (!content.success) {
    const issues = content.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the level's catalogue is not one the shop can serve: ${issues}` }
  }

  const products: ScenarioProduct[] = content.data.map((product) => ({
    id: product.id,
    name: product.name,
    nameTh: product.nameTh,
    category: SHOP_PRODUCT_DEFAULTS.category,
    origin: SHOP_PRODUCT_DEFAULTS.origin,
    originTh: SHOP_PRODUCT_DEFAULTS.originTh,
    notes: SHOP_PRODUCT_DEFAULTS.notes,
    notesTh: SHOP_PRODUCT_DEFAULTS.notesTh,
    roastDate: SHOP_PRODUCT_DEFAULTS.roastDate,
    prices: { [LEVEL_WEIGHT_GRAMS]: product.price },
    stock: product.stock,
  }))

  const catalogueTotal = content.data.reduce((sum, product) => sum + product.price, 0)
  const rules = deriveShopRules(shape, catalogueTotal)

  const scenario = {
    products,
    rules,
    armedFaults: [...request.armedFaults],
  }

  const parsed = ShopScenarioSchema.safeParse(scenario)
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || '(root)'} ${issue.message}`)
      .join('; ')
    return { ok: false, reason: `the shop cannot serve this scenario: ${issues}` }
  }

  return { ok: true, scenario: parsed.data }
}
