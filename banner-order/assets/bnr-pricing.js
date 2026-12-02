/*!
 * Banner pricing engine (browser + Node).
 *
 * This file is mirrored line for line by lib/Pricing.php. The browser uses it for
 * instant price updates; the server re-runs the PHP twin when the order is placed,
 * so the amount charged never depends on anything the browser sends.
 *
 * Everything is integer maths (millimetres and cents) so both sides always agree
 * to the cent. tests/parity.sh proves it on thousands of random configurations.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.BannerPricing = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Integer division, rounded half up. Exact for values below 2^53. */
  function divRound(a, b) { var n = a + Math.floor(b / 2); return (n - (n % b)) / b; }
  /** Integer division, rounded up. */
  function ceilDiv(a, b) { var n = a + b - 1; return (n - (n % b)) / b; }

  /** Length in mm of the edges a finishing option is applied to. */
  function edgeLength(edges, w, h) {
    switch (edges) {
      case 'all': return 2 * (w + h);
      case 'top_bottom': return 2 * w;
      case 'left_right': return 2 * h;
      case 'top': return w;
      default: return 0;
    }
  }

  /** How many segments an edge of `len` mm is split into so no gap exceeds `spacing` mm. */
  function segments(len, spacing) { return Math.max(1, ceilDiv(len, spacing)); }

  /** Number of pieces (eyelets, clips ...) for a per-piece option. Corners are shared between edges. */
  function pieceCount(edges, w, h, spacing) {
    if (edges === 'corners' || !(spacing > 0)) { return 4; }
    var nW = segments(w, spacing), nH = segments(h, spacing);
    switch (edges) {
      case 'all': return 2 * (nW + nH);
      case 'top_bottom': return 2 * (nW + 1);
      case 'left_right': return 2 * (nH + 1);
      case 'top': return nW + 1;
      default: return 4;
    }
  }

  /** Cost in cents of one finishing option for a w x h mm banner, plus the quantity it was charged on. */
  function finishingCost(f, w, h) {
    var area = w * h, qty = 0, cents = 0;
    switch (f.type) {
      case 'flat':
        qty = 1; cents = f.amount_cents; break;
      case 'per_sqm':
        qty = area; cents = divRound(area * f.amount_cents, 1000000); break;
      case 'per_metre':
        qty = edgeLength(f.edges, w, h); cents = divRound(qty * f.amount_cents, 1000); break;
      case 'per_piece':
        qty = pieceCount(f.edges, w, h, f.spacing_mm || 0); cents = qty * f.amount_cents; break;
    }
    return { qty: qty, cents: cents };
  }

  /**
   * Price a banner.
   * input: { width_mm, height_mm, quantity, material: {id, name, rate_cents},
   *          finishings: [{id, name, type, amount_cents, edges, spacing_mm}], min_order_cents }
   */
  function quote(input) {
    var w = input.width_mm, h = input.height_mm, q = input.quantity;
    var area = w * h;
    var materialCents = divRound(area * input.material.rate_cents, 1000000);
    var lines = [{
      kind: 'material', id: input.material.id, name: input.material.name,
      rate_cents: input.material.rate_cents, qty: area, cents: materialCents
    }];
    var unit = materialCents;
    for (var i = 0; i < input.finishings.length; i++) {
      var f = input.finishings[i], c = finishingCost(f, w, h);
      lines.push({
        kind: 'finishing', id: f.id, name: f.name, type: f.type, edges: f.edges,
        rate_cents: f.amount_cents, qty: c.qty, cents: c.cents
      });
      unit += c.cents;
    }
    var subtotal = unit * q;
    var minOrder = input.min_order_cents || 0;
    var total = subtotal < minOrder ? minOrder : subtotal;
    return {
      width_mm: w, height_mm: h, area_mm2: area, quantity: q, lines: lines,
      unit_cents: unit, subtotal_cents: subtotal,
      min_adjust_cents: total - subtotal, total_cents: total
    };
  }

  /**
   * Check a configuration against the shop's rules. Returns {field: {code, ...values}} (empty = valid).
   * cfg is the public config object; sel = {width_mm, height_mm, quantity, material_id, finishing_ids}.
   */
  function check(cfg, sel) {
    var errors = {}, L = cfg.limits, m = null, i;
    for (i = 0; i < cfg.materials.length; i++) { if (cfg.materials[i].id === sel.material_id) { m = cfg.materials[i]; } }
    if (!m) { errors.material = { code: 'material_missing' }; }
    var maxW = (m && m.max_w_mm) ? Math.min(L.max_w_mm, m.max_w_mm) : L.max_w_mm;
    var maxH = (m && m.max_h_mm) ? Math.min(L.max_h_mm, m.max_h_mm) : L.max_h_mm;
    var dims = [['width', sel.width_mm, L.min_w_mm, maxW], ['height', sel.height_mm, L.min_h_mm, maxH]];
    for (i = 0; i < dims.length; i++) {
      var d = dims[i], v = d[1];
      if (typeof v !== 'number' || !isFinite(v) || v !== Math.floor(v) || v <= 0) { errors[d[0]] = { code: 'not_a_number', min: d[2], max: d[3] }; }
      else if (v < d[2]) { errors[d[0]] = { code: 'too_small', min: d[2], max: d[3] }; }
      else if (v > d[3]) { errors[d[0]] = { code: 'too_large', min: d[2], max: d[3], material_limit: d[3] < (i ? L.max_h_mm : L.max_w_mm) }; }
    }
    var q = sel.quantity;
    if (typeof q !== 'number' || q !== Math.floor(q) || q < 1 || q > L.max_qty) { errors.quantity = { code: 'quantity', max: L.max_qty }; }
    var ids = sel.finishing_ids || [];
    for (i = 0; i < ids.length; i++) {
      var found = false;
      for (var j = 0; j < cfg.finishings.length; j++) { if (cfg.finishings[j].id === ids[i]) { found = true; } }
      if (!found) { errors.finishing = { code: 'finishing_missing' }; }
    }
    return errors;
  }

  /** Format cents with the shop's currency settings, e.g. 144000 -> "$1,440.00". */
  function money(cents, cur) {
    cur = cur || { symbol: '$', position: 'before' };
    var neg = cents < 0; if (neg) { cents = -cents; }
    var whole = String((cents - (cents % 100)) / 100), frac = String(cents % 100);
    if (frac.length < 2) { frac = '0' + frac; }
    whole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var s = whole + '.' + frac;
    s = cur.position === 'after' ? s + ' ' + cur.symbol : cur.symbol + s;
    return (neg ? '−' : '') + s;
  }

  return {
    divRound: divRound, ceilDiv: ceilDiv, edgeLength: edgeLength, segments: segments,
    pieceCount: pieceCount, finishingCost: finishingCost, quote: quote, check: check, money: money
  };
});
