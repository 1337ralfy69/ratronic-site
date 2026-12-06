// Ratronic shop backend (Cloudflare Worker).
//   GET  /stock              public: {display, module}, read by the product page
//   POST /webhook            Stripe webhook: a paid checkout takes units off the shelf
//   POST /t                  anonymous page-view / buy-click counter
//   GET  /admin/api/stats    those counts, per day
//   GET  /admin           password-protected admin page (orders + stock)
//   GET  /admin/api/state    stock + whether the Stripe links are switched on
//   POST /admin/api/stock    set stock
//   GET  /admin/api/orders   orders from Stripe
//   POST /admin/api/order    mark an order shipped / add a note
import ADMIN_HTML from './admin.js';

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers },
  });

const count = (n) => Math.max(0, Math.floor(Number(n)) || 0);

// ---------- stock ----------
async function getStock(env) {
  const s = (await env.KV.get('stock', 'json')) || {};
  return { display: count(s.display), module: count(s.module) };
}
// The bundle needs one display and one module, and is only sold once BUNDLE_ON_SALE is "true"
// in wrangler.toml. Until then its Payment Link is kept switched off.
const bundleOnSale = (env) => env.BUNDLE_ON_SALE === 'true';
const available = (s, env) => ({ display: s.display, bundle: bundleOnSale(env) ? Math.min(s.display, s.module) : 0 });

// ---------- Stripe ----------
async function stripe(env, method, path, params) {
  let url = 'https://api.stripe.com/v1' + path;
  const opts = { method, headers: { authorization: 'Bearer ' + env.STRIPE_SECRET_KEY } };
  if (params) {
    const q = new URLSearchParams(params);
    if (method === 'GET') url += '?' + q;
    else opts.body = q;
  }
  const r = await fetch(url, opts);
  const data = await r.json();
  if (!r.ok) throw new Error('Stripe: ' + ((data.error && data.error.message) || r.status));
  return data;
}

// Find the Payment Link ids that belong to the two buy-button URLs (cached in KV).
async function getLinks(env) {
  const want = { display: env.LINK_DISPLAY_URL, bundle: env.LINK_BUNDLE_URL };
  const cached = await env.KV.get('links', 'json');
  if (cached && cached.display && cached.bundle &&
      cached.display.url === want.display && cached.bundle.url === want.bundle) return cached;
  const list = await stripe(env, 'GET', '/payment_links', { limit: '100' });
  const links = {};
  for (const key of ['display', 'bundle']) {
    const hit = list.data.find((l) => l.url === want[key]);
    if (!hit) throw new Error('Payment Link not found in this Stripe account: ' + want[key]);
    links[key] = { id: hit.id, url: hit.url };
  }
  await env.KV.put('links', JSON.stringify(links));
  return links;
}

// Switch each Payment Link on or off to match the shelf. Returns an error text or null.
async function syncLinks(env, stock) {
  try {
    const links = await getLinks(env);
    const left = available(stock, env);
    for (const key of ['display', 'bundle']) {
      await stripe(env, 'POST', '/payment_links/' + links[key].id, { active: left[key] > 0 ? 'true' : 'false' });
    }
    return null;
  } catch (e) {
    return String(e.message || e);
  }
}

// ---------- webhook ----------
async function hmacHex(secret, text) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(text));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
function sameText(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function webhook(req, env) {
  const body = await req.text();
  const parts = (req.headers.get('stripe-signature') || '').split(',').map((p) => p.trim().split('='));
  const t = (parts.find((p) => p[0] === 't') || [])[1];
  const sigs = parts.filter((p) => p[0] === 'v1').map((p) => p[1]);
  if (!t || !sigs.length || !env.STRIPE_WEBHOOK_SECRET) return new Response('Bad signature', { status: 400 });
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return new Response('Stale', { status: 400 });
  const expected = await hmacHex(env.STRIPE_WEBHOOK_SECRET, t + '.' + body);
  if (!sigs.some((s) => sameText(s, expected))) return new Response('Bad signature', { status: 400 });

  const event = JSON.parse(body);
  const paidNow =
    (event.type === 'checkout.session.completed' && event.data.object.payment_status !== 'unpaid') ||
    event.type === 'checkout.session.async_payment_succeeded';
  if (!paidNow) return json({ ok: true, ignored: event.type });

  const session = event.data.object;
  const links = await getLinks(env);
  const product = session.payment_link === links.display.id ? 'display'
    : session.payment_link === links.bundle.id ? 'bundle' : null;
  if (!product) return json({ ok: true, ignored: 'not one of our links' });

  // Each checkout is counted once, however often Stripe repeats the event.
  const seenKey = 'sess:' + session.id;
  if (await env.KV.get(seenKey)) return json({ ok: true, duplicate: true });

  const items = await stripe(env, 'GET', '/checkout/sessions/' + session.id + '/line_items', { limit: '100' });
  const qty = items.data.reduce((n, li) => n + (li.quantity || 0), 0) || 1;

  await env.KV.put(seenKey, '1', { expirationTtl: 60 * 60 * 24 * 90 });
  const stock = await getStock(env);
  stock.display = count(stock.display - qty);
  if (product === 'bundle') stock.module = count(stock.module - qty);
  await env.KV.put('stock', JSON.stringify(stock));
  await syncLinks(env, stock);
  return json({ ok: true, product, qty, stock });
}

// ---------- visitor counts ----------
// Per day: how often each page was opened, how often each buy key was pressed, and how many
// different visitors came. Only counts are kept. To tell visitors apart for one day, a
// scrambled fingerprint of address + browser is held until the next day, then deleted.
const PAGES = ['soon', 'shop', 'docs'];
const EVENTS = ['view', 'buy_display', 'buy_bundle'];
let tablesReady = false;

async function statsDb(env) {
  if (!env.DB) return null;
  if (!tablesReady) {
    await env.DB.batch([
      env.DB.prepare('CREATE TABLE IF NOT EXISTS hits (day TEXT NOT NULL, page TEXT NOT NULL, event TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, page, event))'),
      env.DB.prepare('CREATE TABLE IF NOT EXISTS seen (day TEXT NOT NULL, hash TEXT NOT NULL, PRIMARY KEY (day, hash))'),
    ]);
    tablesReady = true;
  }
  return env.DB;
}
const bump = (db, day, page, event) =>
  db.prepare('INSERT INTO hits (day, page, event, n) VALUES (?, ?, ?, 1) ON CONFLICT (day, page, event) DO UPDATE SET n = n + 1').bind(day, page, event);

async function track(req, env) {
  const done = new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*' } });
  try {
    const origin = req.headers.get('origin');
    if (env.SITE_ORIGIN && origin && origin !== env.SITE_ORIGIN) return done;
    const ua = req.headers.get('user-agent') || '';
    if (!ua || /bot|crawl|spider|headless|preview|monitor/i.test(ua)) return done;
    const body = JSON.parse((await req.text()).slice(0, 200));
    if (!PAGES.includes(body.p) || !EVENTS.includes(body.e)) return done;
    const db = await statsDb(env);
    if (!db) return done;
    const day = new Date().toISOString().slice(0, 10);
    await bump(db, day, body.p, body.e).run();
    if (body.e === 'view') {
      const ip = req.headers.get('cf-connecting-ip') || '';
      const hash = (await hmacHex(env.ADMIN_PASSWORD || 'ratronic', day + '|' + ip + '|' + ua)).slice(0, 20);
      const r = await db.prepare('INSERT OR IGNORE INTO seen (day, hash) VALUES (?, ?)').bind(day, hash).run();
      if (r.meta.changes === 1) {
        await db.batch([bump(db, day, 'all', 'visitor'), db.prepare('DELETE FROM seen WHERE day < ?').bind(day)]);
      }
    }
  } catch (e) {}
  return done;
}

async function stats(env) {
  const db = await statsDb(env);
  if (!db) return { off: true, days: [] };
  const since = new Date(Date.now() - 89 * 86400000).toISOString().slice(0, 10);
  const { results } = await db.prepare('SELECT day, page, event, n FROM hits WHERE day >= ? ORDER BY day DESC').bind(since).all();
  const byDay = {};
  for (const r of results) {
    const d = byDay[r.day] || (byDay[r.day] = { day: r.day });
    d[r.event === 'visitor' ? 'visitors' : r.event === 'view' ? r.page : r.event] = r.n;
  }
  return { today: new Date().toISOString().slice(0, 10), days: Object.values(byDay) };
}

// ---------- admin ----------
async function authed(req, env) {
  const h = req.headers.get('authorization') || '';
  if (!env.ADMIN_PASSWORD || !h.startsWith('Basic ')) return false;
  let pass;
  try {
    const decoded = atob(h.slice(6));
    pass = decoded.slice(decoded.indexOf(':') + 1);
  } catch (e) {
    return false;
  }
  // Compare digests so the check takes the same time whatever was typed.
  const [a, b] = await Promise.all([hmacHex('admin', pass), hmacHex('admin', env.ADMIN_PASSWORD)]);
  return sameText(a, b);
}

async function adminState(env, linkError) {
  const stock = await getStock(env);
  return { stock, available: available(stock, env), bundleOnSale: bundleOnSale(env), linkError: linkError || null };
}

async function listOrders(env, after) {
  const params = [['limit', '50'], ['status', 'complete'], ['expand[]', 'data.line_items']];
  if (after) params.push(['starting_after', after]);
  const [list, links, meta] = await Promise.all([
    stripe(env, 'GET', '/checkout/sessions', params),
    getLinks(env).catch(() => null),
    env.KV.get('meta', 'json'),
  ]);
  const orders = list.data.map((s) => {
    const cust = s.customer_details || {};
    const ship = (s.collected_information && s.collected_information.shipping_details) || s.shipping_details || null;
    const m = (meta || {})[s.id] || {};
    return {
      id: s.id,
      created: s.created,
      product: links && s.payment_link === links.display.id ? 'Display'
        : links && s.payment_link === links.bundle.id ? 'Display + module' : '',
      items: ((s.line_items && s.line_items.data) || []).map((li) => ({ name: li.description, qty: li.quantity })),
      total: s.amount_total,
      currency: s.currency,
      paid: s.payment_status,
      name: (ship && ship.name) || cust.name || '',
      email: cust.email || '',
      phone: cust.phone || '',
      address: (ship && ship.address) || cust.address || null,
      stripeUrl: s.payment_intent
        ? 'https://dashboard.stripe.com/' + (s.livemode ? '' : 'test/') + 'payments/' + s.payment_intent : '',
      test: !s.livemode,
      shipped: !!m.shipped,
      note: m.note || '',
    };
  });
  return { orders, hasMore: list.has_more, next: list.data.length ? list.data[list.data.length - 1].id : null };
}

async function admin(req, env, url) {
  const path = url.pathname.replace(/\/$/, '');
  if (req.method === 'GET') {
    if (path === '/admin') {
      return new Response(ADMIN_HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
    }
    if (path === '/admin/api/state') return json(await adminState(env));
    if (path === '/admin/api/stats') return json(await stats(env));
    if (path === '/admin/api/orders') return json(await listOrders(env, url.searchParams.get('after')));
    return new Response('Not found', { status: 404 });
  }
  if (req.method === 'POST') {
    // Changes must come from the admin page itself, not from a form on another site.
    if (req.headers.get('origin') !== url.origin || !(req.headers.get('content-type') || '').includes('application/json')) {
      return json({ error: 'Forbidden' }, 403);
    }
    const body = await req.json();
    if (path === '/admin/api/stock') {
      const stock = { display: count(body.display), module: count(body.module) };
      await env.KV.put('stock', JSON.stringify(stock));
      return json(await adminState(env, await syncLinks(env, stock)));
    }
    if (path === '/admin/api/order') {
      if (typeof body.id !== 'string' || !body.id) return json({ error: 'Missing order id' }, 400);
      const meta = (await env.KV.get('meta', 'json')) || {};
      meta[body.id] = { shipped: !!body.shipped, note: String(body.note || '').slice(0, 300) };
      await env.KV.put('meta', JSON.stringify(meta));
      return json({ ok: true });
    }
    return new Response('Not found', { status: 404 });
  }
  return new Response('Method not allowed', { status: 405 });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/stock' && req.method === 'GET') {
        return json(await getStock(env), 200, { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=15' });
      }
      if (url.pathname === '/t' && req.method === 'POST') return await track(req, env);
      if (url.pathname === '/webhook' && req.method === 'POST') return await webhook(req, env);
      if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
        if (!(await authed(req, env))) {
          return new Response('Login required', { status: 401, headers: { 'www-authenticate': 'Basic realm="Ratronic admin", charset="UTF-8"' } });
        }
        return await admin(req, env, url);
      }
      if (url.pathname === '/') return Response.redirect(url.origin + '/admin', 302);
      return new Response('Not found', { status: 404 });
    } catch (e) {
      return json({ error: String(e.message || e) }, 500);
    }
  },
};
