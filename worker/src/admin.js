// The admin page, served by the worker at /admin. Keep backticks and dollar-brace out of the markup below.
export default `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>Ratronic admin</title>
<style>
  :root{--bg:#141516;--panel:#1e2022;--line:#313437;--text:#e8e8ea;--muted:#96999e;--brand:#f0692c;--ok:#3ddc84;--warn:#ffa53d}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--text);font:15px/1.45 "Helvetica Neue",Helvetica,Arial,sans-serif}
  .wrap{max-width:1180px;margin:0 auto;padding:24px 20px 60px}
  h1{font-size:20px;margin:0 0 20px;letter-spacing:.04em}
  h1 span{color:var(--brand)}
  h2{font-size:13px;text-transform:uppercase;letter-spacing:.14em;color:var(--muted);margin:0 0 14px}
  .panel{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:20px;margin-bottom:20px}
  .stock{display:flex;flex-wrap:wrap;gap:24px;align-items:flex-end}
  .field label{display:block;font-size:12px;color:var(--muted);margin-bottom:6px}
  .num{display:flex;gap:6px}
  .num input{width:84px;text-align:center;font-size:20px;font-weight:700}
  input,button{font:inherit;color:var(--text);background:#121314;border:1px solid var(--line);border-radius:8px;padding:8px 10px}
  button{cursor:pointer;background:#2a2c2f}
  button:hover{border-color:#55585c}
  button.primary{background:var(--brand);border-color:var(--brand);color:#1d0a02;font-weight:700;padding:9px 20px}
  button:disabled{opacity:.5;cursor:default}
  .avail{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}
  .pill{font-size:13px;padding:5px 12px;border-radius:99px;border:1px solid var(--line);color:var(--muted)}
  .pill.on{color:var(--ok);border-color:#235c3d}
  .pill.off{color:var(--warn);border-color:#6b4517}
  .msg{font-size:13px;color:var(--muted);margin-left:4px}
  .msg.err{color:#ff7b6b}
  .bar{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-bottom:14px}
  .bar h2{margin:0;flex:1}
  .bar label{font-size:13px;color:var(--muted);display:flex;gap:6px;align-items:center}
  .scroll{overflow-x:auto}
  table{width:100%;border-collapse:collapse;font-size:14px}
  th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.1em;color:var(--muted);font-weight:600;padding:0 10px 8px 0;white-space:nowrap}
  td{padding:12px 10px 12px 0;border-top:1px solid var(--line);vertical-align:top}
  td small{display:block;color:var(--muted)}
  tr.done td{opacity:.55}
  td.r{text-align:right;white-space:nowrap}
  td input[type=text]{width:170px;font-size:13px;padding:6px 8px}
  td input[type=checkbox]{width:18px;height:18px;accent-color:var(--ok)}
  a{color:#ffb38f}
  .test{font-size:10px;letter-spacing:.1em;color:var(--warn);border:1px solid #6b4517;border-radius:4px;padding:1px 5px;margin-left:6px;vertical-align:middle}
  .empty{color:var(--muted);padding:18px 0}
  .cap{font-size:13px;color:var(--muted);margin:0 0 8px}
  .chart{position:relative;margin:0 0 20px}
  .chart svg{display:block}
  .chart text{fill:var(--muted);font-size:11px}
  .chart .hit{fill:transparent;outline:none}
  .chart .hit:hover,.chart .hit:focus{fill:rgba(255,255,255,.06)}
  .tip{position:absolute;top:0;pointer-events:none;background:#0d0e0f;border:1px solid var(--line);border-radius:8px;padding:8px 11px;font-size:12px;line-height:1.5;white-space:nowrap;display:none;z-index:2}
  .tip .d{color:var(--muted)}
  .tip b{font-size:15px;margin-right:5px}
  .tip span{color:var(--muted)}
</style>
</head>
<body>
<div class="wrap">
  <h1><span>RATRONIC</span> admin</h1>

  <div class="panel">
    <h2>Stock on the shelf</h2>
    <div class="stock">
      <div class="field"><label for="sDisplay">Displays</label>
        <div class="num"><button type="button" data-step="-1" data-for="sDisplay">&minus;</button><input id="sDisplay" type="number" min="0" step="1"><button type="button" data-step="1" data-for="sDisplay">+</button></div></div>
      <div class="field"><label for="sModule">Sensor modules</label>
        <div class="num"><button type="button" data-step="-1" data-for="sModule">&minus;</button><input id="sModule" type="number" min="0" step="1"><button type="button" data-step="1" data-for="sModule">+</button></div></div>
      <div><button type="button" class="primary" id="saveStock">Save stock</button><span class="msg" id="stockMsg"></span></div>
    </div>
    <div class="avail" id="avail"></div>
  </div>

  <div class="panel">
    <h2>Visitors and buy clicks</h2>
    <p class="cap">Visitors per day, last 30 days</p>
    <div class="chart" id="chart"></div>
    <div class="scroll">
      <table>
        <thead><tr><th>Period</th><th>Visitors</th><th>Coming-soon views</th><th>Shop page views</th><th>Docs views</th><th>Buy display clicks</th><th>Buy bundle clicks</th></tr></thead>
        <tbody id="statRows"></tbody>
      </table>
    </div>
    <span class="msg" id="statsMsg"></span>
  </div>

  <div class="panel">
    <div class="bar">
      <h2 id="ordersTitle">Orders</h2>
      <label><input type="checkbox" id="onlyOpen"> Only not shipped</label>
      <button type="button" id="reload">Refresh</button>
    </div>
    <div class="scroll">
      <table>
        <thead><tr><th>Date</th><th>Customer</th><th>Ship to</th><th>Order</th><th>Total</th><th>Shipped</th><th>Tracking / note</th><th></th></tr></thead>
        <tbody id="rows"></tbody>
      </table>
    </div>
    <div class="empty" id="empty" hidden>No orders yet.</div>
    <p><button type="button" id="more" hidden>Load older orders</button><span class="msg" id="ordersMsg"></span></p>
  </div>
</div>
<script>
(function(){
  var $ = function(id){ return document.getElementById(id); };
  var orders = [], next = null;

  function api(path, body){
    var opts = body ? {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)} : {};
    return fetch(path, opts).then(function(r){
      return r.json().then(function(d){ if (!r.ok) throw new Error(d.error || ('Error ' + r.status)); return d; });
    });
  }
  function el(tag, text, cls){ var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function msg(id, text, err){ var m = $(id); m.textContent = text || ''; m.className = 'msg' + (err ? ' err' : ''); }

  // ----- stock -----
  function showState(s){
    $('sDisplay').value = s.stock.display;
    $('sModule').value = s.stock.module;
    var box = $('avail'); box.textContent = '';
    [['Display', s.available.display], ['Display + module', s.available.bundle]].forEach(function(p){
      var soon = p[0] !== 'Display' && !s.bundleOnSale;
      box.appendChild(el('span', p[0] + ': ' + (soon ? 'coming soon, not on sale yet' : p[1] > 0 ? p[1] + ' can be sold' : 'sold out, buying is off'), 'pill ' + (p[1] > 0 ? 'on' : 'off')));
    });
    if (s.linkError) msg('stockMsg', 'Stock saved, but the Stripe links were not updated: ' + s.linkError, true);
  }
  document.querySelectorAll('[data-step]').forEach(function(b){
    b.addEventListener('click', function(){
      var i = $(b.getAttribute('data-for'));
      i.value = Math.max(0, (parseInt(i.value, 10) || 0) + Number(b.getAttribute('data-step')));
    });
  });
  $('saveStock').addEventListener('click', function(){
    var btn = this; btn.disabled = true; msg('stockMsg', 'Saving...');
    api('/admin/api/stock', {display: $('sDisplay').value, module: $('sModule').value})
      .then(function(s){ msg('stockMsg', 'Saved.'); showState(s); })
      .catch(function(e){ msg('stockMsg', e.message, true); })
      .then(function(){ btn.disabled = false; });
  });

  // ----- orders -----
  function addressText(a){
    if (!a) return '';
    return [a.line1, a.line2, [a.postal_code, a.city].filter(Boolean).join(' '), a.state, a.country].filter(Boolean).join(', ');
  }
  function saveOrder(o, tr){
    api('/admin/api/order', {id: o.id, shipped: o.shipped, note: o.note})
      .then(function(){ msg('ordersMsg', 'Saved.'); tr.className = o.shipped ? 'done' : ''; title(); })
      .catch(function(e){ msg('ordersMsg', e.message, true); });
  }
  function title(){
    var open = orders.filter(function(o){ return !o.shipped; }).length;
    $('ordersTitle').textContent = 'Orders \\u00b7 ' + open + ' to ship';
  }
  function draw(){
    var rows = $('rows'), onlyOpen = $('onlyOpen').checked; rows.textContent = '';
    var list = orders.filter(function(o){ return !onlyOpen || !o.shipped; });
    list.forEach(function(o){
      var tr = el('tr', null, o.shipped ? 'done' : '');
      var d = new Date(o.created * 1000);
      var td = el('td', d.toLocaleDateString()); td.appendChild(el('small', d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'}))); tr.appendChild(td);
      td = el('td', o.name || '-'); td.appendChild(el('small', o.email)); if (o.phone) td.appendChild(el('small', o.phone)); tr.appendChild(td);
      tr.appendChild(el('td', addressText(o.address) || '-'));
      td = el('td', o.product || o.items.map(function(i){ return i.name; }).join(', ') || '-');
      var qty = o.items.reduce(function(n, i){ return n + (i.qty || 0); }, 0);
      if (qty > 1) td.appendChild(el('small', 'Quantity ' + qty));
      if (o.test) td.appendChild(el('span', 'TEST', 'test'));
      tr.appendChild(td);
      td = el('td', (o.total / 100).toFixed(2) + ' ' + String(o.currency || '').toUpperCase(), 'r');
      if (o.paid !== 'paid') td.appendChild(el('small', o.paid));
      tr.appendChild(td);
      td = el('td'); var cb = el('input'); cb.type = 'checkbox'; cb.checked = o.shipped;
      cb.addEventListener('change', function(){ o.shipped = cb.checked; saveOrder(o, tr); }); td.appendChild(cb); tr.appendChild(td);
      td = el('td'); var note = el('input'); note.type = 'text'; note.value = o.note; note.maxLength = 300; note.placeholder = 'Tracking number';
      note.addEventListener('change', function(){ o.note = note.value; saveOrder(o, tr); }); td.appendChild(note); tr.appendChild(td);
      td = el('td');
      if (o.stripeUrl) { var a = el('a', 'Stripe'); a.href = o.stripeUrl; a.target = '_blank'; a.rel = 'noopener'; td.appendChild(a); }
      tr.appendChild(td);
      rows.appendChild(tr);
    });
    $('empty').hidden = list.length > 0;
    $('more').hidden = !next;
    title();
  }
  function load(reset){
    if (reset) { orders = []; next = null; }
    msg('ordersMsg', 'Loading...');
    api('/admin/api/orders' + (next ? '?after=' + encodeURIComponent(next) : ''))
      .then(function(r){ orders = orders.concat(r.orders); next = r.hasMore ? r.next : null; msg('ordersMsg', ''); draw(); })
      .catch(function(e){ msg('ordersMsg', e.message, true); });
  }
  $('onlyOpen').addEventListener('change', draw);
  $('more').addEventListener('click', function(){ load(false); });
  $('reload').addEventListener('click', function(){ refresh(); });

  // ----- visitors -----
  var COLS = ['visitors', 'soon', 'shop', 'docs', 'buy_display', 'buy_bundle'];
  function statRow(label, days, strong){
    var tr = el('tr'); var first = el('td', label); if (strong) first.style.fontWeight = '700'; tr.appendChild(first);
    COLS.forEach(function(c){
      tr.appendChild(el('td', String(days.reduce(function(n, d){ return n + (d[c] || 0); }, 0))));
    });
    return tr;
  }
  // Bar chart: one bar per day for the last 30 days, hover or tap a day for its numbers.
  var SVGNS = 'http://www.w3.org/2000/svg', lastStats = null;
  function svgEl(tag, attrs, text){
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    return e;
  }
  function tipRow(tip, value, label){
    var row = el('div'); row.appendChild(el('b', String(value))); row.appendChild(el('span', label)); tip.appendChild(row);
  }
  function drawChart(){
    var s = lastStats, box = $('chart'); box.textContent = '';
    if (!s || s.off) return;
    var byDay = {}; s.days.forEach(function(d){ byDay[d.day] = d; });
    var days = [], t = Date.parse(s.today);
    for (var i = 29; i >= 0; i--) { var key = new Date(t - i * 86400000).toISOString().slice(0, 10); days.push(byDay[key] || {day: key}); }
    var max = Math.max.apply(null, days.map(function(d){ return d.visitors || 0; }));
    var top;
    if (max <= 10) top = Math.max(2, max + (max % 2));
    else { var p = Math.pow(10, Math.floor(Math.log(max) / Math.LN10)); top = [1, 2, 3, 4, 5, 6, 8, 10].map(function(m){ return m * p; }).filter(function(v){ return v >= max; })[0]; }
    var W = Math.max(280, box.clientWidth), H = 190, L = 32, R = 6, T = 10, B = 22, plotH = H - T - B;
    var step = (W - L - R) / days.length, bw = Math.max(2, Math.min(26, step - 2)), y0 = T + plotH;
    var svg = svgEl('svg', {width: W, height: H, role: 'img', 'aria-label': 'Visitors per day, last 30 days'});
    [0, top / 2, top].forEach(function(v){
      var y = y0 - v / top * plotH;
      svg.appendChild(svgEl('line', {x1: L, x2: W - R, y1: y, y2: y, stroke: v ? '#2a2c2f' : '#4a4d51', 'stroke-width': 1}));
      svg.appendChild(svgEl('text', {x: L - 7, y: y + 4, 'text-anchor': 'end'}, String(v)));
    });
    var tip = el('div', null, 'tip');
    var every = W < 520 ? 14 : 7;
    days.forEach(function(d, i){
      var v = d.visitors || 0, h = v / top * plotH, x = L + i * step + (step - bw) / 2, y = y0 - h, r = Math.min(4, bw / 2, h);
      if (v > 0) svg.appendChild(svgEl('path', {fill: '#338ced', d:
        'M' + x + ',' + y0 + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y +
        'H' + (x + bw - r) + 'Q' + (x + bw) + ',' + y + ' ' + (x + bw) + ',' + (y + r) + 'V' + y0 + 'Z'}));
      var date = new Date(d.day + 'T00:00:00Z');
      if ((days.length - 1 - i) % every === 0) {
        svg.appendChild(svgEl('text', {x: Math.min(x + bw / 2, W - R - 14), y: H - 6, 'text-anchor': 'middle'},
          date.toLocaleDateString(undefined, {day: 'numeric', month: 'short', timeZone: 'UTC'})));
      }
      var hit = svgEl('rect', {'class': 'hit', x: L + i * step, y: T, width: step, height: plotH, tabindex: 0});
      function show(){
        tip.textContent = '';
        tip.appendChild(el('div', date.toLocaleDateString(undefined, {weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC'}), 'd'));
        tipRow(tip, v, v === 1 ? 'visitor' : 'visitors');
        tipRow(tip, d.shop || 0, 'shop page views');
        tipRow(tip, (d.buy_display || 0) + (d.buy_bundle || 0), 'buy clicks');
        tip.style.display = 'block';
        var left = L + i * step + step / 2 + 12;
        if (left + tip.offsetWidth > W) left = L + i * step + step / 2 - 12 - tip.offsetWidth;
        tip.style.left = Math.max(0, left) + 'px';
      }
      function hide(){ tip.style.display = 'none'; }
      hit.addEventListener('pointerenter', show); hit.addEventListener('focus', show);
      hit.addEventListener('pointerleave', hide); hit.addEventListener('blur', hide);
      svg.appendChild(hit);
    });
    box.appendChild(svg); box.appendChild(tip);
  }
  var resizeTimer;
  window.addEventListener('resize', function(){ clearTimeout(resizeTimer); resizeTimer = setTimeout(drawChart, 150); });

  function showStats(s){
    lastStats = s; drawChart();
    var rows = $('statRows'); rows.textContent = '';
    if (s.off) { msg('statsMsg', 'Visitor counting is not set up (no database attached to the worker).'); return; }
    msg('statsMsg', 'Days are counted in UTC. Visitors are different people per day, summed over the period.');
    function lastDays(n){
      var from = new Date(Date.parse(s.today) - (n - 1) * 86400000).toISOString().slice(0, 10);
      return s.days.filter(function(d){ return d.day >= from; });
    }
    rows.appendChild(statRow('Today', lastDays(1), true));
    rows.appendChild(statRow('Last 7 days', lastDays(7), true));
    rows.appendChild(statRow('Last 30 days', lastDays(30), true));
    rows.appendChild(statRow('Last 90 days', lastDays(90), true));
    s.days.slice(0, 14).forEach(function(d){ rows.appendChild(statRow(d.day, [d])); });
  }

  function refresh(){
    api('/admin/api/stats').then(showStats).catch(function(e){ msg('statsMsg', e.message, true); });
    api('/admin/api/state').then(showState).catch(function(e){ msg('stockMsg', e.message, true); });
    load(true);
  }
  refresh();
})();
</script>
</body>
</html>
`;
