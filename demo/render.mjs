/**
 * HTML rendering for the demo store. Server-rendered strings, no template
 * engine, no client-side framework — the demo must run with zero dependencies.
 *
 * Accessibility is not decoration here. A testing agent navigates this site
 * through a bounded action set (click, fill, select, read_text) with a small
 * budget, so every control needs a real <label>, real button text, and a
 * visible name. That is what makes a seeded defect findable at all.
 */

/**
 * @param {unknown} value
 * @returns {string}
 */
export function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

const STYLES = `
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin:0; font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;
         color:#1c1917; background:#fafaf9; }
  header { border-bottom:1px solid #e7e5e4; padding:14px 24px; display:flex; gap:20px;
           align-items:center; background:#fff; flex-wrap:wrap; }
  header a { color:#1c1917; text-decoration:none; font-weight:600; }
  main { max-width:960px; margin:0 auto; padding:24px; }
  h1 { font-size:1.6rem; margin:0 0 4px; }
  h2 { font-size:1.2rem; margin:32px 0 8px; }
  .th { color:#57534e; margin:0 0 20px; }
  .card { background:#fff; border:1px solid #e7e5e4; border-radius:10px; padding:16px;
          margin-bottom:12px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:12px; }
  label { display:block; font-weight:600; font-size:.9rem; margin:12px 0 4px; }
  input, select { width:100%; padding:9px 10px; border:1px solid #d6d3d1;
                  border-radius:7px; font:inherit; background:#fff; }
  button { margin-top:14px; padding:10px 18px; border:0; border-radius:7px;
           background:#1c1917; color:#fff; font:inherit; font-weight:600; cursor:pointer; }
  button.secondary { background:#fff; color:#1c1917; border:1px solid #d6d3d1; }
  table { width:100%; border-collapse:collapse; margin-top:8px; }
  th, td { text-align:left; padding:10px 8px; border-bottom:1px solid #e7e5e4;
           vertical-align:top; }
  td.num, th.num { text-align:right; font-variant-numeric:tabular-nums; }
  .total { font-size:1.15rem; font-weight:700; }
  .row { display:flex; gap:16px; flex-wrap:wrap; }
  .row > * { flex:1 1 220px; }
  .notice { border:1px solid #f59e0b; background:#fffbeb; color:#92400e;
            padding:12px 14px; border-radius:8px; margin:16px 0; font-weight:600; }
  .err { border:1px solid #dc2626; background:#fef2f2; color:#991b1b;
         padding:12px 14px; border-radius:8px; margin:16px 0; }
  .ok { border:1px solid #16a34a; background:#f0fdf4; color:#166534;
        padding:12px 14px; border-radius:8px; margin:16px 0; }
  .muted { color:#78716c; font-size:.9rem; }
  nav a { margin-right:14px; }
  .sandbox { font-weight:700; letter-spacing:.04em; }
`

/**
 * The shop's frame: the header, the title, and the page's own body.
 *
 * The shop's **name** is a parameter and not a constant (M9-T4): it is one of
 * the words a level may write, and it is printed in the header of every page.
 * It is escaped here like every other word that reaches the page.
 *
 * @param {{title: string, description?: string, user?: {email: string}|null, cartCount: number, body: string, shopName: string}} options
 * @returns {string}
 */
export function layout({ title, description, user, cartCount, body, shopName }) {
  return `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — ${esc(shopName)}</title>
<style>${STYLES}</style>
</head>
<body>
<header>
  <a href="/"><strong>${esc(shopName)}</strong></a>
  <nav>
    <a href="/">Shop</a>
    <a href="/cart">Cart${cartCount > 0 ? ` (${cartCount})` : ''}</a>
    <a href="/orders">Orders</a>
  </nav>
  <div style="margin-left:auto">
    ${user ? `Signed in as <strong>${esc(user.email)}</strong> · <a href="/logout">Sign out</a>` : '<a href="/login">Sign in</a> · <a href="/signup">Sign up</a>'}
  </div>
</header>
<main>
${description ? `<p class="th">${esc(description)}</p>` : ''}
${body}
</main>
</body>
</html>`
}

/**
 * @param {'err'|'ok'|'notice'} kind
 * @param {string|null|undefined} message
 * @returns {string}
 */
export function flash(kind, message) {
  if (!message) return ''
  return `<div class="${kind}">${esc(message)}</div>`
}

/**
 * The board's frame: the header, the title, and the page's own body.
 *
 * The board is the demo's **second app** (D-085), and it has its own frame —
 * its own name, its own navigation and its own pages. The shop's frame
 * carries a basket and an account; the board's carries a sprint and three
 * filters, and a link to a basket would be a link to nothing.
 *
 * The board's **name** is a parameter (M9-T4), the same way the shop's is,
 * and it is escaped here like every other word that reaches the page.
 *
 * @param {{title: string, body: string, boardName: string}} options
 * @returns {string}
 */
export function boardLayout({ title, body, boardName }) {
  return `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — ${esc(boardName)}</title>
<style>${STYLES}</style>
</head>
<body>
<header>
  <a href="/board"><strong>${esc(boardName)}</strong></a>
  <nav>
    <a href="/board">Board</a>
    <a href="/sprint">Sprint</a>
    <a href="/board/filter?status=todo">To do</a>
    <a href="/board/filter?status=doing">In progress</a>
    <a href="/board/filter?status=done">Done</a>
  </nav>
</header>
<main>
${body}
</main>
</body>
</html>`
}

/**
 * The booking desk's frame: the header, the title, and the page's own body.
 *
 * The desk is the demo's **third app** (D-085), and it has its own frame — its
 * own name, its own navigation and its own pages. The shop's frame carries a
 * basket and an account; the board's carries a sprint and three filters; the
 * desk's carries a schedule and a day of availability. A link to a basket would
 * be a link to nothing, and the desk has no basket.
 *
 * The desk's **name** is a parameter (M9-T4), the same way the shop's and the
 * board's are, and it is escaped here like every other word that reaches the
 * page.
 *
 * @param {{title: string, body: string, deskName: string}} options
 * @returns {string}
 */
export function bookingLayout({ title, body, deskName }) {
  return `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — ${esc(deskName)}</title>
<style>${STYLES}</style>
</head>
<body>
<header>
  <a href="/services"><strong>${esc(deskName)}</strong></a>
  <nav>
    <a href="/services">Services</a>
    <a href="/schedule">Schedule</a>
    <a href="/slots">Slots</a>
  </nav>
</header>
<main>
${body}
</main>
</body>
</html>`
}

/**
 * The ledger's frame: the header, the title, and the page's own body.
 *
 * The ledger is the demo's **fifth app** (D-085), and the first that is not a
 * website: it is a **program**, so its frame carries a **terminal** and nothing
 * else. The shop's frame carries a basket and an account; the board's carries a
 * sprint; the booking desk's a schedule; the helpdesk's the tickets, the queue
 * and the day's report. The ledger's carries the one page it has, and none of
 * the others' links: a link to a basket would be a link to nothing, and the
 * ledger has no basket.
 *
 * The ledger's **name** is a parameter (M9-T4), the same way the shop's, the
 * board's, the desk's and the helpdesk's are, and it is escaped here like every
 * other word that reaches the page.
 *
 * @param {{title: string, body: string, programName: string}} options
 * @returns {string}
 */
export function ledgerLayout({ title, body, programName }) {
  return `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — ${esc(programName)}</title>
<style>${STYLES}</style>
</head>
<body>
<header>
  <a href="/terminal"><strong>${esc(programName)}</strong></a>
  <nav>
    <a href="/terminal">Terminal</a>
  </nav>
</header>
<main>
${body}
</main>
</body>
</html>`
}

/**
 * The helpdesk's frame: the header, the title, and the page's own body.
 *
 * The desk is the demo's **fourth app** (D-085), and it has its own frame — its
 * own name, its own navigation and its own pages. The shop's frame carries a
 * basket and an account; the board's carries a sprint; the booking desk's
 * carries a schedule. The helpdesk's carries the tickets, the queue and the
 * day's report, and none of the others' links: a link to a basket would be a
 * link to nothing, and the helpdesk has no basket.
 *
 * The helpdesk's **name** is a parameter (M9-T4), the same way the shop's, the
 * board's and the desk's are, and it is escaped here like every other word that
 * reaches the page.
 *
 * @param {{title: string, body: string, deskName: string}} options
 * @returns {string}
 */
export function helpdeskLayout({ title, body, deskName }) {
  return `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — ${esc(deskName)}</title>
<style>${STYLES}</style>
</head>
<body>
<header>
  <a href="/tickets"><strong>${esc(deskName)}</strong></a>
  <nav>
    <a href="/tickets">Tickets</a>
    <a href="/queue">Queue</a>
    <a href="/report">Report</a>
  </nav>
</header>
<main>
${body}
</main>
</body>
</html>`
}

/**
 * @param {import('./data.mjs').Product} product
 * @param {{priceLabel: string, stockLabel: string}} options
 * @returns {string}
 */
export function productCard(product, { priceLabel, stockLabel }) {
  return `
<div class="card">
  <h2 style="margin-top:0">${esc(product.name)}</h2>
  <p class="th" style="margin:0 0 8px">${esc(product.nameTh)}</p>
  <p class="muted" style="margin:0 0 8px">${esc(product.notes)}</p>
  <p style="margin:0 0 8px"><strong>${esc(priceLabel)}</strong></p>
  <p class="muted" style="margin:0">${esc(stockLabel)}</p>
  <form method="post" action="/cart/add">
    <input type="hidden" name="productId" value="${esc(product.id)}">
    <label for="weight-${esc(product.id)}">Weight</label>
    <select id="weight-${esc(product.id)}" name="weightGrams">
      ${Object.keys(product.prices)
        .map((w) => `<option value="${esc(w)}">${esc(w === '1' ? '1 item' : `${w} g`)}</option>`)
        .join('')}
    </select>
    <button type="submit">Add to cart</button>
  </form>
</div>`
}