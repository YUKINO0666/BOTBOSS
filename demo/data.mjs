/**
 * Seed data for the demo store.
 *
 * Everything here is fixed literal data. Nothing is generated at runtime: the
 * demo must produce byte-identical results across runs so that characterisation
 * tests assert real values rather than "whatever it happened to do".
 *
 * Prices are integers in whole THB (satang only appear once the demo deliberately
 * introduces a rounding defect — see demo/defects.mjs).
 */

/**
 * @typedef {Object} Product
 * @property {string} id
 * @property {string} name
 * @property {string} nameTh
 * @property {string} category
 * @property {string} origin
 * @property {string} originTh
 * @property {string} notes
 * @property {string} notesTh
 * @property {string|null} roastDate
 * @property {Record<string, number>} prices keyed by weight in grams ("1" for single gear items)
 * @property {number} stock
 */

/**
 * @typedef {Object} Grind
 * @property {string} id
 * @property {string} label
 * @property {string} labelTh
 */

/**
 * @typedef {Object} Category
 * @property {string} id
 * @property {string} label
 * @property {string} labelTh
 */

/**
 * @typedef {Object} Promo
 * @property {'percent'|'flat'} kind
 * @property {number} value
 * @property {string} label
 */

export const SHOP = {
  name: 'R grounds',
  nameTh: 'อาร์ กราวนด์ส์',
  tagline: 'Specialty coffee, roasted in Chiang Mai',
  taglineTh: 'กาแฟสเปชิลตี้ คั่วสดในเชียงใหม่',
}

/** Fixed clock. The demo never calls Date.now() — see FIXED_NOW. */
export const FIXED_NOW = '2026-03-14T09:00:00+07:00'

/** @type {Grind[]} */
export const GRINDS = [
  { id: 'whole-bean', label: 'Whole Bean', labelTh: 'เมล็ดเต็ม' },
  { id: 'espresso', label: 'Espresso', labelTh: 'เอสเปรสโซ่' },
  { id: 'filter', label: 'Filter', labelTh: 'กรอง' },
]

/** @type {Category[]} */
export const CATEGORIES = [
  { id: 'single-origin', label: 'Single Origin', labelTh: 'ซิงเกิลออริจิ้น' },
  { id: 'blend', label: 'Blend', labelTh: 'บล็อนด์' },
  { id: 'gear', label: 'Gear', labelTh: 'อุปกรณ์' },
]

/**
 * weightGrams drives price. A 1kg bag is not simply 4x a 250g bag — it costs
 * slightly less per gram, which is realistic and gives the pricing module
 * something honest to compute.
 */
/** @type {Product[]} */
export const PRODUCTS = [
  {
    id: 'doi-tang-kolo',
    name: 'Doi Tang Kolo',
    nameTh: 'ดอยตังโกโล้',
    category: 'single-origin',
    origin: 'Chiang Mai, Thailand',
    originTh: 'เชียงใหม่ ประเทศไทย',
    notes: 'Dark chocolate, cinnamon, a long syrupy finish.',
    notesTh: 'รสช็อกโกแลตเข้ม อบเชย ท้องยาวและหวานลื่น',
    roastDate: '2026-03-10',
    prices: { 250: 420, 1000: 1520 },
    stock: 18,
  },
  {
    id: 'akha-washing-station',
    name: 'Akha Washing Station',
    nameTh: 'อาข่าวาชิ่งสเตชัน',
    category: 'single-origin',
    origin: 'Chiang Rai, Thailand',
    originTh: 'เชียงราย ประเทศไทย',
    notes: 'Red apple, black tea, bright acidity.',
    notesTh: 'แอปเปิลแดง ชาดำ ความเปรี้ยวสดชื่น',
    roastDate: '2026-03-11',
    prices: { 250: 480, 1000: 1750 },
    stock: 12,
  },
  {
    id: 'midnight-assembly',
    name: 'Midnight Assembly',
    nameTh: 'มิดไนต์ แอสเซมบลี',
    category: 'blend',
    origin: 'Brazil + Ethiopia',
    originTh: 'บราซิล + เอธิโอเปีย',
    notes: 'Built for milk. Cocoa, hazelnut, very low acidity.',
    notesTh: 'ผสมสำหรับกาแฟนม รสโกโก้ วอลนัต ความเปรี้ยวต่ำมาก',
    roastDate: '2026-03-09',
    prices: { 250: 350, 1000: 1280 },
    stock: 25,
  },
  {
    id: 'khao-luang',
    name: 'Khao Luang',
    nameTh: 'เขาหลวง',
    category: 'single-origin',
    origin: 'Phrae, Thailand',
    originTh: 'แพร่ ประเทศไทย',
    notes: 'Brown sugar, plum, gentle and very easy to drink.',
    notesTh: 'น้ำตาลอ้อ พลัม กลิ่นหวานนุ่ม ดื่มง่าย',
    roastDate: '2026-02-20',
    prices: { 250: 520, 1000: 1890 },
    stock: 4,
  },
  {
    id: 'steel-v60',
    name: 'Steel V60 Dripper',
    nameTh: 'กรวยกรองสเตนเลส V60',
    category: 'gear',
    origin: '—',
    originTh: '—',
    notes: 'One cup, size 02. Stainless steel.',
    notesTh: 'กรวยกรองขนาด 02 สำหรับกาแฟหนึ่งแก้ว วัสดุสเตนเลส',
    roastDate: null,
    prices: { 1: 690 },
    stock: 9,
  },
  {
    id: 'filter-papers',
    name: 'Filter Papers (100)',
    nameTh: 'กระดาษกรอง 100 แผ่น',
    category: 'gear',
    origin: '—',
    originTh: '—',
    notes: 'Oxygen-bleached, size 02.',
    notesTh: 'ฟอกแบบออกซิเจน ขนาด 02',
    roastDate: null,
    prices: { 1: 180 },
    stock: 40,
  },
]

/** Flat shipping, waived above the free-shipping threshold. */
export const SHIPPING_FLAT = 50
export const FREE_SHIPPING_THRESHOLD = 2000
export const VAT_RATE = 0.07

/** @type {Record<string, Promo>} */
export const PROMO_CODES = {
  WELCOME10: { kind: 'percent', value: 10, label: 'New customers — 10% off' },
  ARENA50: { kind: 'flat', value: 50, label: 'Flat ฿50 off' },
}

/**
 * The shop's **rules** — the numbers a scenario may carry (M9-T3).
 *
 * A level is a new shop, and a new shop has its own prices of postage, its own
 * threshold for free postage, its own rate of tax and its own promotion codes.
 * These four are the rules the quote pipeline reads, so they live together
 * here rather than being four separate constants the pricing module reaches
 * for by name.
 *
 * The default is the shop as it has always been: the same ฿50 of postage, the
 * same ฿2,000 threshold, the same 7% tax and the same two codes. A scenario
 * that does not change them changes nothing, and the default scenario is
 * required to be byte-identical to the shop that shipped (M9-T3).
 *
 * @typedef {Object} Rules
 * @property {number} shippingFlat
 * @property {number} freeShippingThreshold
 * @property {number} vatRate
 * @property {Record<string, Promo>} promoCodes
 */
export const DEFAULT_RULES = {
  shippingFlat: SHIPPING_FLAT,
  freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
  vatRate: VAT_RATE,
  promoCodes: PROMO_CODES,
}

/**
 * @param {string} id
 * @param {Product[]} catalog
 * @returns {Product|undefined}
 */
export function productById(id, catalog) {
  return catalog.find((p) => p.id === id)
}

/**
 * @param {Product} product
 * @returns {number[]}
 */
export function weightOptions(product) {
  return Object.keys(product.prices)
    .map(Number)
    .sort((a, b) => a - b)
}