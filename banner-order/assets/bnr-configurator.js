/*!
 * Banner configurator - the customer-facing ordering widget.
 * Vanilla JS, no dependencies, no build step. Needs bnr-pricing.js loaded first.
 *
 *   BannerConfigurator.mount(element, { config: <public config>, adapter: BannerConfigurator.httpAdapter({url, token}) })
 *
 * Everything shown (materials, rates, finishing, limits, upload rules) comes from `config`,
 * which the server builds from the tables edited in the admin panel.
 */
(function (root) {
  'use strict';
  var P = root.BannerPricing;
  var UNIT = {
    cm: { mm: 10, dp: 1 }, m: { mm: 1000, dp: 2 }, 'in': { mm: 25.4, dp: 1 }, ft: { mm: 304.8, dp: 2 }
  };
  var PERSON_MM = 1750;
  var uid = 0;

  // ---------------------------------------------------------------- helpers
  function el(tag, attrs, kids) {
    var n = document.createElement(tag), k;
    if (attrs) {
      for (k in attrs) {
        if (!Object.prototype.hasOwnProperty.call(attrs, k) || attrs[k] == null || attrs[k] === false) { continue; }
        if (k === 'class') { n.className = attrs[k]; }
        else if (k === 'text') { n.textContent = attrs[k]; }
        else if (k === 'html') { n.innerHTML = attrs[k]; }           // only ever used with our own static SVG strings
        else if (k.slice(0, 2) === 'on') { n.addEventListener(k.slice(2), attrs[k]); }
        else { n.setAttribute(k, attrs[k] === true ? '' : attrs[k]); }
      }
    }
    if (kids != null) {
      (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
        if (c == null || c === false) { return; }
        n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      });
    }
    return n;
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function trimZeros(s) { return s.indexOf('.') < 0 ? s : s.replace(/0+$/, '').replace(/\.$/, ''); }
  function parseLen(text) {
    var t = String(text).trim().replace(',', '.');
    return /^\d*\.?\d+$/.test(t) ? parseFloat(t) : NaN;
  }
  function toMm(value, unit) { return Math.round(value * UNIT[unit].mm); }
  /** mm -> text in a unit. mode 'floor' / 'ceil' keeps displayed limits inside the real limits. */
  function fromMm(mm, unit, mode) {
    var f = Math.pow(10, UNIT[unit].dp), v = mm / UNIT[unit].mm * f;
    v = mode === 'floor' ? Math.floor(v + 1e-6) : mode === 'ceil' ? Math.ceil(v - 1e-6) : Math.round(v);
    return trimZeros((v / f).toFixed(UNIT[unit].dp));
  }
  function areaText(mm2) { return (mm2 / 1e6).toFixed(2) + ' m²'; }
  function bytesText(b) { return b >= 1048576 ? (b / 1048576).toFixed(b >= 10485760 ? 0 : 1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  function extOf(name) { var m = /\.([A-Za-z0-9]+)$/.exec(name || ''); return m ? m[1].toLowerCase() : ''; }
  function formatList(list) {
    var seen = {}, out = [];
    list.forEach(function (f) { var k = f === 'jpeg' ? 'jpg' : f === 'tiff' ? 'tif' : f; if (!seen[k]) { seen[k] = 1; out.push(k.toUpperCase()); } });
    return out.join(', ');
  }

  var ICON = {
    check: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3.2 8.4l3 3 6.6-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    arrow: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4 10h11M11 5.5l4.5 4.5-4.5 4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    back: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M16 10H5M9 5.5L4.5 10 9 14.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    upload: '<svg viewBox="0 0 32 32" width="30" height="30" aria-hidden="true"><path d="M16 21V7m0 0l-5.5 5.5M16 7l5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 20v3.5A2.5 2.5 0 008.5 26h15a2.5 2.5 0 002.5-2.5V20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    file: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 2.5h6.5L15 6v11.5H5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M11.5 2.5V6H15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    x: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    alert: '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M8 1.8l6.6 11.6H1.4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 6.4v3.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="8" cy="11.6" r=".9" fill="currentColor"/></svg>',
    hem: '<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><rect x="4" y="5" width="20" height="18" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="7.5" y="8.5" width="13" height="11" fill="none" stroke="currentColor" stroke-width="1.4" stroke-dasharray="2.4 2"/></svg>',
    pocket: '<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><path d="M5 8.5h18V23H5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><rect x="1.5" y="5" width="25" height="4.6" rx="2.3" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M5 13h18" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2.4 2"/></svg>',
    eyelet: '<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><rect x="4" y="5" width="20" height="18" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="8.5" cy="9.5" r="1.9" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="19.5" cy="9.5" r="1.9" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="8.5" cy="18.5" r="1.9" fill="none" stroke="currentColor" stroke-width="1.4"/><circle cx="19.5" cy="18.5" r="1.9" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
    none: '<svg viewBox="0 0 28 28" width="28" height="28" aria-hidden="true"><rect x="4" y="5" width="20" height="18" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M14 10v8M10 14h8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
  };

  // ------------------------------------------------------- to-scale preview
  /** Points (0..1 along each edge) where per-piece hardware sits; mirrors BannerPricing.pieceCount exactly. */
  function piecePoints(f, w, h) {
    var pts = [], i;
    if (f.edges === 'corners' || !(f.spacing_mm > 0)) { return [[0, 0], [1, 0], [0, 1], [1, 1]]; }
    var nW = P.segments(w, f.spacing_mm), nH = P.segments(h, f.spacing_mm);
    if (f.edges === 'all' || f.edges === 'top_bottom' || f.edges === 'top') {
      for (i = 0; i <= nW; i++) { pts.push([i / nW, 0]); if (f.edges !== 'top') { pts.push([i / nW, 1]); } }
    }
    if (f.edges === 'all') { for (i = 1; i < nH; i++) { pts.push([0, i / nH]); pts.push([1, i / nH]); } }
    if (f.edges === 'left_right') { for (i = 0; i <= nH; i++) { pts.push([0, i / nH]); pts.push([1, i / nH]); } }
    return pts;
  }

  /**
   * Draw the banner to scale beside a 1.75 m person, with the chosen finishing on it.
   * v = { id, w, h (mm), unit, texture, finishings [selected], art {url} | null, title }
   */
  function stageSvg(v) {
    // compact = small screens: a squarer scene with larger labels so the measurements stay readable
    var compact = !!v.compact, id = v.id;
    var W = compact ? 520 : 760, H = compact ? 400 : 470, floor = H - 52;
    var left = compact ? 80 : 96, right = compact ? 20 : 40, top = compact ? 60 : 62;
    var fsz = compact ? 15 : 12, cw = compact ? 9.3 : 7.4, pillH = compact ? 26 : 22;
    var w = v.w, h = v.h;
    var personW = 460, gap = Math.max(260, Math.min(520, w * 0.08));
    var elev = h > 2100 ? 300 : Math.max(380, 1480 - h / 2);
    var worldW = w + gap + personW, worldH = Math.max(elev + h, PERSON_MM) + 60;
    var s = Math.min((W - left - right) / worldW, (floor - top) / worldH);
    var bw = w * s, bh = h * s;
    var x0 = left + ((W - left - right) - worldW * s) / 2;
    var bx = x0, by = floor - (elev + h) * s;
    var px = x0 + (w + gap) * s, ph = PERSON_MM * s, pk = ph / 395;
    var has = { hem: null, pocket: null, eyelet: [] };
    v.finishings.forEach(function (f) {
      if (f.style === 'hem') { has.hem = f; } else if (f.style === 'pocket') { has.pocket = f; } else if (f.style === 'eyelet') { has.eyelet.push(f); }
    });
    var o = [];
    o.push('<svg class="bnr-stage-svg" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' + esc(v.title) + '">');
    o.push('<defs>' +
      '<linearGradient id="' + id + 'wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="bnr-st-wall-a"/><stop offset="1" class="bnr-st-wall-b"/></linearGradient>' +
      '<radialGradient id="' + id + 'light" cx=".36" cy=".3" r=".8"><stop offset="0" class="bnr-st-light" stop-opacity=".95"/><stop offset=".7" class="bnr-st-light" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="' + id + 'floor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="bnr-st-floor-a"/><stop offset="1" class="bnr-st-floor-b"/></linearGradient>' +
      '<linearGradient id="' + id + 'gloss" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".28" stop-color="#fff" stop-opacity="0"/><stop offset=".52" stop-color="#fff" stop-opacity=".1"/><stop offset=".66" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".1"/></linearGradient>' +
      '<linearGradient id="' + id + 'matte" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".07"/></linearGradient>' +
      '<linearGradient id="' + id + 'tube" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset=".35" stop-color="#fff" stop-opacity=".28"/><stop offset=".6" stop-color="#fff" stop-opacity=".05"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient>' +
      '<linearGradient id="' + id + 'metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f5f6"/><stop offset=".45" stop-color="#b9bdc4"/><stop offset="1" stop-color="#7d828b"/></linearGradient>' +
      '<radialGradient id="' + id + 'ring" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#c9ccd2"/><stop offset="1" stop-color="#6f747d"/></radialGradient>' +
      '<pattern id="' + id + 'mesh" width="3.2" height="3.2" patternUnits="userSpaceOnUse"><circle cx="1.6" cy="1.6" r=".72" fill="#1a1c20" fill-opacity=".34"/></pattern>' +
      '<pattern id="' + id + 'weave" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 1h4M0 3h4" stroke="#fff" stroke-opacity=".13" stroke-width=".7"/><path d="M1 0v4M3 0v4" stroke="#000" stroke-opacity=".07" stroke-width=".7"/></pattern>' +
      '<pattern id="' + id + 'blank" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" class="bnr-st-blank-a"/><rect width="7" height="14" class="bnr-st-blank-b"/></pattern>' +
      '<filter id="' + id + 'blur" x="-20%" y="-40%" width="140%" height="190%"><feGaussianBlur stdDeviation="9"/></filter>' +
      '<filter id="' + id + 'soft" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="5"/></filter>' +
      '<clipPath id="' + id + 'clip"><rect x="' + bx.toFixed(2) + '" y="' + by.toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + bh.toFixed(2) + '" rx="1.6"/></clipPath>' +
      '</defs>');
    // room
    o.push('<rect width="' + W + '" height="' + H + '" fill="url(#' + id + 'wall)"/><rect width="' + W + '" height="' + H + '" fill="url(#' + id + 'light)"/>');
    o.push('<rect y="' + floor + '" width="' + W + '" height="' + (H - floor) + '" fill="url(#' + id + 'floor)"/><rect y="' + (floor - 4) + '" width="' + W + '" height="4" class="bnr-st-skirt"/><rect y="' + floor + '" width="' + W + '" height="1" fill="#000" fill-opacity=".25"/>');
    // person for scale
    o.push('<ellipse cx="' + (px + 60 * pk).toFixed(1) + '" cy="' + (floor + 5) + '" rx="' + (62 * pk).toFixed(1) + '" ry="' + Math.max(2.5, 9 * pk).toFixed(1) + '" fill="#000" fill-opacity=".16" filter="url(#' + id + 'soft)"/>');
    o.push('<g class="bnr-st-person" transform="translate(' + px.toFixed(2) + ' ' + (floor - ph).toFixed(2) + ') scale(' + pk.toFixed(4) + ')"><circle cx="60" cy="27" r="25"/><path d="M26 62h68a16 16 0 0 1 16 16v112a9 9 0 0 1-18 0v-92h-4v286a11 11 0 0 1-22 0v-160h-12v160a11 11 0 0 1-22 0v-286h-4v92a9 9 0 0 1-18 0v-112a16 16 0 0 1 16-16z"/></g>');
    var personLabel = (v.unit === 'in' || v.unit === 'ft') ? '5 ft 9 in' : '1.75 m';
    o.push('<text class="bnr-st-note" font-size="' + (compact ? 13 : 11) + '" x="' + (px + 60 * pk).toFixed(1) + '" y="' + Math.max(14, floor - ph - 9).toFixed(1) + '" text-anchor="middle">' + personLabel + '</text>');
    // pole pockets: poles sit behind the banner and stick out at both sides
    var pocketH = Math.max(7, Math.min(17, bh * 0.075)), poles = [];
    if (has.pocket) {
      var e = has.pocket.edges;
      if (e !== 'left_right') { poles.push(by + pocketH / 2); }
      if (e === 'all' || e === 'top_bottom') { poles.push(by + bh - pocketH / 2); }
      var over = Math.max(9, Math.min(20, bw * 0.03));
      if (poles.length) {
        var hookY = Math.max(8, by - 26);
        o.push('<path d="M' + (bx - over + 5).toFixed(1) + ' ' + poles[0].toFixed(1) + 'L' + (bx + bw * 0.18).toFixed(1) + ' ' + hookY.toFixed(1) + 'M' + (bx + bw + over - 5).toFixed(1) + ' ' + poles[0].toFixed(1) + 'L' + (bx + bw * 0.82).toFixed(1) + ' ' + hookY.toFixed(1) + '" class="bnr-st-cord"/>');
        o.push('<circle cx="' + (bx + bw * 0.18).toFixed(1) + '" cy="' + hookY.toFixed(1) + '" r="2.6" class="bnr-st-hook"/><circle cx="' + (bx + bw * 0.82).toFixed(1) + '" cy="' + hookY.toFixed(1) + '" r="2.6" class="bnr-st-hook"/>');
      }
      poles.forEach(function (py) {
        var r = Math.max(2.4, pocketH * 0.3);
        o.push('<rect x="' + (bx - over).toFixed(1) + '" y="' + (py - r).toFixed(1) + '" width="' + (bw + 2 * over).toFixed(1) + '" height="' + (2 * r).toFixed(1) + '" rx="' + r.toFixed(1) + '" fill="url(#' + id + 'metal)" stroke="#000" stroke-opacity=".25" stroke-width=".6"/>');
      });
    }
    // banner shadow + face
    o.push('<rect class="bnr-st-halo" x="' + (bx - 6).toFixed(1) + '" y="' + (by - 6).toFixed(1) + '" width="' + (bw + 12).toFixed(1) + '" height="' + (bh + 12).toFixed(1) + '" fill-opacity=".3" filter="url(#' + id + 'blur)"/>');
    o.push('<rect x="' + (bx + 2).toFixed(1) + '" y="' + (by + 10).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="#05060a" fill-opacity=".45" filter="url(#' + id + 'blur)"/>');
    o.push('<g clip-path="url(#' + id + 'clip)">');
    if (v.art && v.art.url) {
      o.push('<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" fill="#fff"/>');
      o.push('<image href="' + esc(v.art.url) + '" x="' + bx.toFixed(2) + '" y="' + by.toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + bh.toFixed(2) + '" preserveAspectRatio="xMidYMid slice"' + (v.texture === 'mesh' ? ' opacity=".93"' : '') + '/>');
    } else {
      o.push('<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" fill="url(#' + id + 'blank)"/>');
      var fs = Math.max(8, Math.min(30, bh * 0.2, bw / 9));
      if (bh > 20 && bw > 90) {
        o.push('<text class="bnr-st-blanktext" x="' + (bx + bw / 2).toFixed(1) + '" y="' + (by + bh / 2 + fs * 0.34).toFixed(1) + '" text-anchor="middle" font-size="' + fs.toFixed(1) + '">Your artwork</text>');
      }
    }
    var tex = v.texture === 'mesh' ? 'mesh' : v.texture === 'fabric' ? 'weave' : null;
    if (tex) { o.push('<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" fill="url(#' + id + tex + ')"/>'); }
    o.push('<rect x="' + bx + '" y="' + by + '" width="' + bw + '" height="' + bh + '" fill="url(#' + id + (v.texture === 'gloss' ? 'gloss' : 'matte') + ')"/>');
    if (has.pocket) {
      poles.forEach(function (py) {
        o.push('<rect x="' + bx + '" y="' + (py - pocketH / 2).toFixed(1) + '" width="' + bw + '" height="' + pocketH.toFixed(1) + '" fill="url(#' + id + 'tube)"/>');
        var seam = py < by + bh / 2 ? py + pocketH / 2 : py - pocketH / 2;
        o.push('<path d="M' + bx + ' ' + seam.toFixed(1) + 'h' + bw + '" stroke="#fff" stroke-opacity=".85" stroke-width="1" stroke-dasharray="4.5 3"/><path d="M' + bx + ' ' + (seam + 1).toFixed(1) + 'h' + bw + '" stroke="#000" stroke-opacity=".22" stroke-width=".8"/>');
      });
    }
    if (has.hem) {
      var inset = Math.max(3, Math.min(5.5, Math.min(bw, bh) * 0.06));
      o.push('<rect x="' + (bx + inset + 0.8).toFixed(1) + '" y="' + (by + inset + 0.8).toFixed(1) + '" width="' + Math.max(0, bw - 2 * inset).toFixed(1) + '" height="' + Math.max(0, bh - 2 * inset).toFixed(1) + '" fill="none" stroke="#000" stroke-opacity=".22" stroke-width=".8"/>');
      o.push('<rect x="' + (bx + inset).toFixed(1) + '" y="' + (by + inset).toFixed(1) + '" width="' + Math.max(0, bw - 2 * inset).toFixed(1) + '" height="' + Math.max(0, bh - 2 * inset).toFixed(1) + '" fill="none" stroke="#fff" stroke-opacity=".9" stroke-width="1" stroke-dasharray="4.5 3"/>');
    }
    o.push('</g>');
    o.push('<rect class="bnr-st-edge" x="' + bx.toFixed(2) + '" y="' + by.toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + bh.toFixed(2) + '" rx="1.6"/>');
    // eyelets: exactly as many as the price counts
    has.eyelet.forEach(function (f) {
      var pts = piecePoints(f, w, h), ins = Math.max(4.5, Math.min(10, Math.min(bw, bh) * 0.09));
      var stepPx = f.spacing_mm > 0 ? Math.min(bw / P.segments(w, f.spacing_mm), bh / P.segments(h, f.spacing_mm)) : 99;
      var r = Math.max(1.5, Math.min(3.6, stepPx / 3.2));
      pts.forEach(function (p) {
        var cx = bx + ins + p[0] * (bw - 2 * ins), cy = by + ins + p[1] * (bh - 2 * ins);
        o.push('<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="url(#' + id + 'ring)" stroke="#000" stroke-opacity=".4" stroke-width=".5"/><circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + (r * 0.45).toFixed(1) + '" fill="#23252a"/>');
      });
    });
    // dimension lines
    var wl = fromMm(w, v.unit) + ' ' + v.unit, hl = fromMm(h, v.unit) + ' ' + v.unit;
    var dy = Math.max(pillH / 2 + 4, by - (poles.length ? 40 : 22)), dx = Math.max(compact ? 42 : 52, bx - (compact ? 30 : 26));
    var wlw = wl.length * cw + 18, hlw = hl.length * cw + 18, half = pillH / 2, base = fsz * 0.35;
    o.push('<g class="bnr-st-dim" font-size="' + fsz + '">' +
      '<path d="M' + bx.toFixed(1) + ' ' + dy + 'H' + (bx + bw).toFixed(1) + 'M' + bx.toFixed(1) + ' ' + (dy - 5) + 'v10M' + (bx + bw).toFixed(1) + ' ' + (dy - 5) + 'v10"/>' +
      '<rect x="' + (bx + bw / 2 - wlw / 2).toFixed(1) + '" y="' + (dy - half) + '" width="' + wlw.toFixed(1) + '" height="' + pillH + '" rx="' + half + '"/>' +
      '<text x="' + (bx + bw / 2).toFixed(1) + '" y="' + (dy + base).toFixed(1) + '" text-anchor="middle">' + esc(wl) + '</text>' +
      '<path d="M' + dx.toFixed(1) + ' ' + by.toFixed(1) + 'V' + (by + bh).toFixed(1) + 'M' + (dx - 5).toFixed(1) + ' ' + by.toFixed(1) + 'h10M' + (dx - 5).toFixed(1) + ' ' + (by + bh).toFixed(1) + 'h10"/>' +
      '<rect x="' + (dx - hlw / 2).toFixed(1) + '" y="' + (by + bh / 2 - half).toFixed(1) + '" width="' + hlw.toFixed(1) + '" height="' + pillH + '" rx="' + half + '"/>' +
      '<text x="' + dx.toFixed(1) + '" y="' + (by + bh / 2 + base).toFixed(1) + '" text-anchor="middle">' + esc(hl) + '</text></g>');
    o.push('</svg>');
    return o.join('');
  }

  // ------------------------------------------------------------------ mount
  function mount(rootEl, opts) {
    var cfg = opts.config, adapter = opts.adapter || {};
    var preset = opts.preset || readPreset();
    var id = 'bnr' + (++uid) + '-';
    var cur = cfg.currency;
    function money(c) { return P.money(c, cur); }

    var unit = cfg.units.enabled.indexOf(preset.unit) >= 0 ? preset.unit : (cfg.units.enabled.indexOf(cfg.units['default']) >= 0 ? cfg.units['default'] : cfg.units.enabled[0] || 'cm');
    var st = {
      unit: unit,
      // millimetres are the source of truth; the text boxes only display them in the chosen unit
      wMm: preset.w != null ? toMm(preset.w, unit) : cfg.defaults.w_mm,
      hMm: preset.h != null ? toMm(preset.h, unit) : cfg.defaults.h_mm,
      wText: preset.w != null ? String(preset.w) : fromMm(cfg.defaults.w_mm, unit),
      hText: preset.h != null ? String(preset.h) : fromMm(cfg.defaults.h_mm, unit),
      material: null, fin: {}, qty: 1, mode: 'file', files: [], notes: '',
      view: 'configure', busy: false, art: null, touched: {}, serverErrors: {}, notice: null,
      customer: { name: '', email: '', phone: '', notes: '' }, lastGood: { w: cfg.defaults.w_mm, h: cfg.defaults.h_mm }
    };
    function initSelection() {
      var ids = cfg.materials.map(function (m) { return m.id; });
      if (ids.indexOf(st.material) < 0) { st.material = ids.indexOf(preset.material) >= 0 ? preset.material : (ids[0] != null ? ids[0] : null); }
      var fin = {};
      cfg.finishings.forEach(function (f) {
        if (st.fin[f.id] != null) { fin[f.id] = st.fin[f.id]; }
        else { fin[f.id] = preset.finishing ? preset.finishing.indexOf(f.id) >= 0 : !!f.is_default; }
      });
      st.fin = fin;
    }
    initSelection();
    if (preset.qty) { st.qty = Math.max(1, Math.min(cfg.limits.max_qty, preset.qty)); }

    // ---- derived values
    function selection() {
      return {
        width_mm: st.wMm, height_mm: st.hMm,
        quantity: st.qty, material_id: st.material,
        finishing_ids: cfg.finishings.filter(function (f) { return st.fin[f.id]; }).map(function (f) { return f.id; })
      };
    }
    function materialById(mid) { for (var i = 0; i < cfg.materials.length; i++) { if (cfg.materials[i].id === mid) { return cfg.materials[i]; } } return null; }
    function selectedFinishings() { return cfg.finishings.filter(function (f) { return st.fin[f.id]; }); }
    function compute() {
      var sel = selection(), errors = P.check(cfg, sel), quote = null;
      if (!errors.width && !errors.height && !errors.material && !errors.quantity && !errors.finishing) {
        quote = P.quote({
          width_mm: sel.width_mm, height_mm: sel.height_mm, quantity: sel.quantity,
          material: materialById(sel.material_id), finishings: selectedFinishings(), min_order_cents: cfg.min_order_cents
        });
        st.lastGood = { w: sel.width_mm, h: sel.height_mm };
      }
      return { sel: sel, errors: errors, quote: quote };
    }
    function sizeMessage(field, e) {
      var label = field === 'width' ? 'width' : 'height', m = materialById(st.material);
      if (e.code === 'not_a_number') { return 'Enter the ' + label + ' as a number, for example ' + fromMm(field === 'width' ? cfg.defaults.w_mm : cfg.defaults.h_mm, st.unit) + '.'; }
      if (e.code === 'too_small') { return 'Minimum ' + label + ' is ' + fromMm(e.min, st.unit, 'ceil') + ' ' + st.unit + '.'; }
      if (e.material_limit && m) { return m.name + ' is made up to ' + fromMm(e.max, st.unit, 'floor') + ' ' + st.unit + ' in ' + label + '. Choose another material or reduce the ' + label + '.'; }
      return 'Maximum ' + label + ' is ' + fromMm(e.max, st.unit, 'floor') + ' ' + st.unit + '.';
    }
    function allowedFormats() { return st.mode === 'brief' ? cfg.artwork.brief_formats : cfg.artwork.formats; }
    function checkFile(f) {
      var ext = extOf(f.name), allowed = allowedFormats();
      if (allowed.indexOf(ext) < 0) { return (ext ? '.' + ext.toUpperCase() + ' files are' : 'This file type is') + ' not accepted. Please send ' + formatList(allowed) + '.'; }
      if (f.size > cfg.artwork.max_file_mb * 1048576) { return bytesText(f.size) + ' is over the ' + cfg.artwork.max_file_mb + ' MB limit per file.'; }
      if (f.size === 0) { return 'This file is empty.'; }
      return null;
    }

    // ---- static DOM
    var R = {};
    rootEl.textContent = '';
    rootEl.classList.add('bnr');
    if (cfg.theme && /^#[0-9a-f]{6}$/i.test(cfg.theme.accent || '')) { rootEl.style.setProperty('--bnr-accent', cfg.theme.accent); }

    var wInput = el('input', { id: id + 'w', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'class': 'bnr-input bnr-input--dim', value: st.wText, 'aria-describedby': id + 'sizehint' });
    var hInput = el('input', { id: id + 'h', type: 'text', inputmode: 'decimal', autocomplete: 'off', 'class': 'bnr-input bnr-input--dim', value: st.hText, 'aria-describedby': id + 'sizehint' });
    R.wSuffix = el('span', { 'class': 'bnr-suffix' }); R.hSuffix = el('span', { 'class': 'bnr-suffix' });
    R.wErr = el('p', { 'class': 'bnr-error', role: 'alert', hidden: true }); R.hErr = el('p', { 'class': 'bnr-error', role: 'alert', hidden: true });
    R.units = el('div', { 'class': 'bnr-seg', role: 'group', 'aria-label': 'Units' });
    R.hint = el('p', { 'class': 'bnr-hint', id: id + 'sizehint' });
    R.presets = el('div', { 'class': 'bnr-chips' });
    function typed(text) { var v = parseLen(text); return isNaN(v) ? NaN : toMm(v, st.unit); }
    wInput.addEventListener('input', function () { st.wText = wInput.value; st.wMm = typed(st.wText); st.touched.w = true; delete st.serverErrors.width; update(); });
    hInput.addEventListener('input', function () { st.hText = hInput.value; st.hMm = typed(st.hText); st.touched.h = true; delete st.serverErrors.height; update(); });

    R.materials = el('div', { 'class': 'bnr-opts', role: 'radiogroup', 'aria-label': 'Material' });
    R.finishings = el('div', { 'class': 'bnr-opts bnr-opts--fin' });
    R.finEmpty = el('p', { 'class': 'bnr-hint', hidden: true, text: 'No finishing options are available right now. Your banner is trimmed to size.' });
    R.matErr = el('p', { 'class': 'bnr-error', role: 'alert', hidden: true });

    var fileInput = el('input', { type: 'file', multiple: true, 'class': 'bnr-sr', id: id + 'file', tabindex: '-1' });
    R.modes = el('div', { 'class': 'bnr-seg bnr-seg--wide', role: 'group', 'aria-label': 'Artwork' });
    R.dropTitle = el('b'); R.dropRules = el('small');
    R.drop = el('label', { 'class': 'bnr-drop', 'for': id + 'file' }, [
      el('span', { 'class': 'bnr-drop-icon', html: ICON.upload }),
      el('span', { 'class': 'bnr-drop-text' }, [R.dropTitle, el('span', null, [' or ', el('u', { text: 'browse your computer' })]), R.dropRules]),
      fileInput
    ]);
    R.files = el('ul', { 'class': 'bnr-files' });
    R.notes = el('textarea', { 'class': 'bnr-input bnr-textarea', rows: '3', maxlength: '2000', placeholder: 'What should the banner say? Colours, logo, where it will hang…', 'aria-label': 'Artwork guidelines' });
    R.notesWrap = el('div', { 'class': 'bnr-noteswrap', hidden: true }, [R.notes]);
    R.artErr = el('p', { 'class': 'bnr-error', role: 'alert', hidden: true });
    R.sample = adapter.sampleArtwork ? el('button', { type: 'button', 'class': 'bnr-link', text: 'No file handy? Try our sample artwork', onclick: function () {
      adapter.sampleArtwork().then(function (file) { addFiles([file]); });
    } }) : null;
    R.guides = el('details', { 'class': 'bnr-guides' });
    R.notes.addEventListener('input', function () { st.notes = R.notes.value; delete st.serverErrors.artwork; update(); });
    fileInput.addEventListener('change', function () { addFiles(Array.prototype.slice.call(fileInput.files)); fileInput.value = ''; });
    ['dragenter', 'dragover'].forEach(function (t) { R.drop.addEventListener(t, function (e) { e.preventDefault(); R.drop.classList.add('is-over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { R.drop.addEventListener(t, function (e) { e.preventDefault(); R.drop.classList.remove('is-over'); }); });
    R.drop.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files) { addFiles(Array.prototype.slice.call(e.dataTransfer.files)); } });

    function step(n, title, extra, body) {
      return el('section', { 'class': 'bnr-step' }, [
        el('header', { 'class': 'bnr-step-head' }, [el('span', { 'class': 'bnr-num', text: String(n) }), el('h2', { 'class': 'bnr-h2', text: title }), extra || null])
      ].concat(body));
    }
    R.steps = el('div', { 'class': 'bnr-steps' }, [
      step(1, 'Size', R.units, [
        el('div', { 'class': 'bnr-size' }, [
          el('div', { 'class': 'bnr-dim' }, [el('label', { 'for': id + 'w', 'class': 'bnr-label', text: 'Width' }), el('div', { 'class': 'bnr-inputwrap' }, [wInput, R.wSuffix])]),
          el('span', { 'class': 'bnr-times', text: '×', 'aria-hidden': 'true' }),
          el('div', { 'class': 'bnr-dim' }, [el('label', { 'for': id + 'h', 'class': 'bnr-label', text: 'Height' }), el('div', { 'class': 'bnr-inputwrap' }, [hInput, R.hSuffix])])
        ]),
        R.wErr, R.hErr,
        el('div', { 'class': 'bnr-sizefoot' }, [R.hint, R.presets])
      ]),
      step(2, 'Material', el('span', { 'class': 'bnr-step-note', text: 'Priced per m²' }), [R.materials, R.matErr]),
      step(3, 'Finishing', el('span', { 'class': 'bnr-step-note', text: 'Optional' }), [R.finishings, R.finEmpty]),
      step(4, 'Artwork', null, [R.modes, R.drop, R.files, R.notesWrap, R.artErr, el('div', { 'class': 'bnr-artfoot' }, [R.guides, R.sample])])
    ]);

    // preview + summary
    R.stage = el('div', { 'class': 'bnr-stage-art' });
    R.chipSize = el('span', { 'class': 'bnr-tag' }); R.chipArea = el('span', { 'class': 'bnr-tag' }); R.chipMat = el('span', { 'class': 'bnr-tag bnr-tag--ghost' });
    R.lines = el('dl', { 'class': 'bnr-lines' });
    R.unitPrice = el('dd');
    R.total = el('b', { 'class': 'bnr-total-num', 'aria-live': 'polite' });
    R.totalNote = el('p', { 'class': 'bnr-sum-note' });
    R.qty = el('input', { type: 'text', inputmode: 'numeric', 'class': 'bnr-qty-input', 'aria-label': 'Quantity', value: String(st.qty) });
    R.qty.addEventListener('change', function () { setQty(parseInt(R.qty.value, 10)); });
    R.cta = el('button', { type: 'button', 'class': 'bnr-cta', onclick: function () { goCheckout(); } });
    R.sumAlert = el('p', { 'class': 'bnr-error bnr-error--box', role: 'alert', hidden: true });
    function setQty(q) { st.qty = isNaN(q) ? 1 : Math.max(1, Math.min(cfg.limits.max_qty, q)); R.qty.value = String(st.qty); update(); }
    R.summary = el('section', { 'class': 'bnr-summary', 'aria-label': 'Price' }, [
      el('div', { 'class': 'bnr-sum-main' }, [
        el('header', { 'class': 'bnr-sum-head' }, [el('h2', { 'class': 'bnr-h2', text: 'Your price' }), el('span', { 'class': 'bnr-live' }, [el('i'), 'Updates as you type'])]),
        R.lines,
        el('div', { 'class': 'bnr-line bnr-line--unit' }, [el('dt', { text: 'Price per banner' }), R.unitPrice])
      ]),
      el('div', { 'class': 'bnr-sum-side' }, [
        el('div', { 'class': 'bnr-sum-foot' }, [
          el('div', { 'class': 'bnr-qty' }, [
            el('span', { 'class': 'bnr-label', text: 'Quantity' }),
            el('div', { 'class': 'bnr-stepper' }, [
              el('button', { type: 'button', 'aria-label': 'One less', text: '−', onclick: function () { setQty(st.qty - 1); } }), R.qty,
              el('button', { type: 'button', 'aria-label': 'One more', text: '+', onclick: function () { setQty(st.qty + 1); } })
            ])
          ]),
          el('div', { 'class': 'bnr-total' }, [el('span', { 'class': 'bnr-label', text: 'Total' }), R.total])
        ]),
        R.sumAlert, R.cta, R.totalNote
      ])
    ]);
    R.stageCol = el('div', { 'class': 'bnr-stagecol' }, [
      R.fig = el('figure', { 'class': 'bnr-stage' }, [
        R.stage,
        el('figcaption', { 'class': 'bnr-stage-cap' }, [el('span', { 'class': 'bnr-tag bnr-tag--dark', text: 'Live preview · to scale' }), el('span', { 'class': 'bnr-stage-tags' }, [R.chipSize, R.chipArea, R.chipMat])])
      ]),
      R.summary
    ]);

    // checkout
    function field(key, label, type, required, auto) {
      var input = el(type === 'textarea' ? 'textarea' : 'input', { 'class': 'bnr-input' + (type === 'textarea' ? ' bnr-textarea' : ''), id: id + key, type: type === 'textarea' ? null : type, rows: type === 'textarea' ? '2' : null, autocomplete: auto, required: required });
      var err = el('p', { 'class': 'bnr-error', role: 'alert', hidden: true });
      input.addEventListener('input', function () { st.customer[key] = input.value; delete st.serverErrors['customer_' + key]; err.hidden = true; input.classList.remove('is-bad'); });
      R['c_' + key] = input; R['c_' + key + '_err'] = err;
      return el('div', { 'class': 'bnr-field' }, [el('label', { 'class': 'bnr-label', 'for': id + key }, [label, required ? null : el('span', { 'class': 'bnr-optional', text: ' optional' })]), input, err]);
    }
    R.review = el('dl', { 'class': 'bnr-review' });
    R.place = el('button', { type: 'submit', 'class': 'bnr-cta' });
    R.checkAlert = el('p', { 'class': 'bnr-error bnr-error--box', role: 'alert', hidden: true });
    R.honey = el('input', { type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', 'class': 'bnr-sr', 'aria-hidden': 'true' });
    R.checkout = el('form', { 'class': 'bnr-checkout', hidden: true, novalidate: true, onsubmit: function (e) { e.preventDefault(); placeOrder(); } }, [
      el('button', { type: 'button', 'class': 'bnr-back', onclick: function () { st.view = 'configure'; st.notice = null; update(); R.steps.scrollIntoView({ block: 'nearest' }); } }, [el('span', { html: ICON.back }), 'Change my banner']),
      el('section', { 'class': 'bnr-step' }, [
        el('header', { 'class': 'bnr-step-head' }, [el('span', { 'class': 'bnr-num', html: ICON.check }), el('h2', { 'class': 'bnr-h2', text: 'Your banner' })]),
        R.review
      ]),
      el('section', { 'class': 'bnr-step' }, [
        el('header', { 'class': 'bnr-step-head' }, [el('span', { 'class': 'bnr-num', text: '5' }), el('h2', { 'class': 'bnr-h2', text: 'Your details' })]),
        el('div', { 'class': 'bnr-fields' }, [
          field('name', 'Full name', 'text', true, 'name'), field('email', 'Email', 'email', true, 'email'),
          field('phone', 'Phone', 'tel', false, 'tel'), field('notes', 'Order notes', 'textarea', false, 'off')
        ]),
        R.honey,
        el('p', { 'class': 'bnr-checknote', text: cfg.shop.checkout_note || '' }),
        R.checkAlert, R.place
      ])
    ]);
    R.done = el('section', { 'class': 'bnr-done', hidden: true, tabindex: '-1' });
    R.barTotal = el('b'); R.barMeta = el('small');
    R.barBtn = el('button', { type: 'button', 'class': 'bnr-cta', onclick: function () { if (st.view === 'checkout') { placeOrder(); } else { goCheckout(); } } });
    R.bar = el('div', { 'class': 'bnr-bar' }, [el('div', { 'class': 'bnr-bar-total' }, [R.barMeta, R.barTotal]), R.barBtn]);
    R.grid = el('div', { 'class': 'bnr-grid' }, [R.stageCol, el('div', { 'class': 'bnr-side' }, [R.steps, R.checkout])]);
    rootEl.appendChild(el('div', { 'class': 'bnr-in' }, [
      el('header', { 'class': 'bnr-head' }, [el('h1', { 'class': 'bnr-title', text: cfg.shop.title || 'Custom banner' }), cfg.shop.intro ? el('p', { 'class': 'bnr-intro', text: cfg.shop.intro }) : null]),
      R.grid, R.done, R.bar
    ]));

    // ---- option lists (rebuilt when the config changes, e.g. after a price update from the server)
    function buildOptions() {
      R.units.textContent = '';
      cfg.units.enabled.forEach(function (u) {
        R.units.appendChild(el('button', { type: 'button', 'data-unit': u, text: u, onclick: function () { setUnit(u); } }));
      });
      R.units.hidden = cfg.units.enabled.length < 2;
      R.materials.textContent = '';
      cfg.materials.forEach(function (m) {
        var radio = el('input', { type: 'radio', name: id + 'material', value: String(m.id), 'class': 'bnr-sr' });
        radio.addEventListener('change', function () { st.material = m.id; delete st.serverErrors.material; update(); });
        var limit = [];
        if (m.max_w_mm && m.max_w_mm < cfg.limits.max_w_mm) { limit.push('max ' + fromMm(m.max_w_mm, 'cm') + ' cm wide'); }
        if (m.max_h_mm && m.max_h_mm < cfg.limits.max_h_mm) { limit.push('max ' + fromMm(m.max_h_mm, 'cm') + ' cm high'); }
        R.materials.appendChild(el('label', { 'class': 'bnr-opt', 'data-id': String(m.id) }, [
          radio, el('span', { 'class': 'bnr-swatch bnr-swatch--' + m.texture, 'aria-hidden': 'true' }),
          el('span', { 'class': 'bnr-opt-main' }, [
            el('span', { 'class': 'bnr-opt-name' }, [m.name, limit.length ? el('em', { 'class': 'bnr-opt-tag', text: limit.join(', ') }) : null]),
            el('span', { 'class': 'bnr-opt-desc', text: m.description })
          ]),
          el('span', { 'class': 'bnr-opt-price' }, [el('b', { text: money(m.rate_cents) }), el('small', { text: 'per m²' })]),
          el('span', { 'class': 'bnr-tick', html: ICON.check })
        ]));
      });
      R.finishings.textContent = '';
      cfg.finishings.forEach(function (f) {
        var box = el('input', { type: 'checkbox', value: String(f.id), 'class': 'bnr-sr' });
        box.addEventListener('change', function () { st.fin[f.id] = box.checked; delete st.serverErrors.finishing; update(); });
        R.finishings.appendChild(el('label', { 'class': 'bnr-opt', 'data-id': String(f.id) }, [
          box, el('span', { 'class': 'bnr-ficon', html: ICON[f.style] || ICON.none }),
          el('span', { 'class': 'bnr-opt-main' }, [el('span', { 'class': 'bnr-opt-name', text: f.name }), el('span', { 'class': 'bnr-opt-desc', text: f.description })]),
          el('span', { 'class': 'bnr-opt-price' }, [el('b'), el('small')]),
          el('span', { 'class': 'bnr-tick', html: ICON.check })
        ]));
      });
      R.finEmpty.hidden = cfg.finishings.length > 0;
      R.modes.textContent = '';
      [['file', 'I have finished artwork'], ['brief', 'Send guidelines instead']].forEach(function (m) {
        R.modes.appendChild(el('button', { type: 'button', 'data-mode': m[0], text: m[1], onclick: function () { st.mode = m[0]; delete st.serverErrors.artwork; recheckFiles(); update(); } }));
      });
      R.guides.textContent = '';
      var guide = String(cfg.artwork.guidelines || '').split(/\r?\n/).filter(function (l) { return l.trim() !== ''; });
      if (guide.length) {
        R.guides.appendChild(el('summary', { text: 'Artwork guidelines' }));
        R.guides.appendChild(el('ul', null, guide.map(function (l) { return el('li', { text: l }); })));
      }
      R.guides.hidden = !guide.length;
    }

    function setUnit(u) {
      // switching units never changes the banner: only the way its size is written
      st.unit = u;
      if (!isNaN(st.wMm)) { st.wText = fromMm(st.wMm, u); } else { st.wText = ''; }
      if (!isNaN(st.hMm)) { st.hText = fromMm(st.hMm, u); } else { st.hText = ''; }
      wInput.value = st.wText; hInput.value = st.hText;
      update();
    }

    // ---- artwork files
    function addFiles(list) {
      list.forEach(function (f) {
        if (st.files.length >= 8) { return; }
        var item = { file: f, name: f.name, size: f.size, error: null, image: f.preview || null };
        st.files.push(item);
        if (!f.preview && typeof File !== 'undefined' && f instanceof File && /^(jpe?g|png)$/.test(extOf(f.name)) && f.size <= 80 * 1048576) {
          var url = URL.createObjectURL(f), img = new Image();
          img.onload = function () { item.image = { url: url, w: img.naturalWidth, h: img.naturalHeight }; update(); };
          img.onerror = function () { URL.revokeObjectURL(url); };
          img.src = url;
        }
      });
      delete st.serverErrors.artwork;
      recheckFiles(); update();
    }
    function recheckFiles() { st.files.forEach(function (f) { f.error = checkFile(f); }); }
    function goodFiles() { return st.files.filter(function (f) { return !f.error; }); }
    function artworkProblem() {
      var good = goodFiles();
      if (st.files.some(function (f) { return f.error; })) { return 'Remove the files that were not accepted, or replace them.'; }
      if (good.length > cfg.artwork.max_files) { return 'You can attach up to ' + cfg.artwork.max_files + ' files per order.'; }
      if (st.mode === 'file' && !good.length) { return 'Attach your artwork, or choose “Send guidelines instead”.'; }
      if (st.mode === 'brief' && !good.length && st.notes.trim() === '') { return 'Describe what you need, or attach a reference file.'; }
      return null;
    }
    function fileNote(item, calc) {
      if (!item.image || st.mode !== 'file' || !calc.quote) { return null; }
      var wIn = calc.sel.width_mm / 25.4, hIn = calc.sel.height_mm / 25.4;
      var dpi = Math.floor(Math.min(item.image.w / wIn, item.image.h / hIn));
      var ratioFile = item.image.w / item.image.h, ratioBanner = calc.sel.width_mm / calc.sel.height_mm;
      var notes = [], warn = false;
      notes.push(item.image.w + ' × ' + item.image.h + ' px = ' + dpi + ' dpi at this size');
      if (cfg.artwork.min_dpi > 0 && dpi < cfg.artwork.min_dpi) { warn = true; notes.push('below our ' + cfg.artwork.min_dpi + ' dpi guide, so it may look soft up close'); }
      if (Math.abs(ratioFile / ratioBanner - 1) > 0.03) { warn = true; notes.push('proportions differ from the banner (' + trimZeros(ratioFile.toFixed(2)) + ' : 1 vs ' + trimZeros(ratioBanner.toFixed(2)) + ' : 1), so edges will be cropped'); }
      return { text: notes.join(' · '), warn: warn };
    }

    // ---- update everything that depends on state
    function update() {
      var calc = compute(), q = calc.quote, errs = calc.errors, i;
      rootEl.setAttribute('data-view', st.view);

      // size
      R.wSuffix.textContent = st.unit; R.hSuffix.textContent = st.unit;
      Array.prototype.forEach.call(R.units.children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-unit') === st.unit ? 'true' : 'false'); });
      var m = materialById(st.material), L = cfg.limits;
      var maxW = m && m.max_w_mm ? Math.min(L.max_w_mm, m.max_w_mm) : L.max_w_mm, maxH = m && m.max_h_mm ? Math.min(L.max_h_mm, m.max_h_mm) : L.max_h_mm;
      R.hint.textContent = 'Any size from ' + fromMm(L.min_w_mm, st.unit, 'ceil') + ' × ' + fromMm(L.min_h_mm, st.unit, 'ceil') + ' to ' + fromMm(maxW, st.unit, 'floor') + ' × ' + fromMm(maxH, st.unit, 'floor') + ' ' + st.unit;
      var showW = errs.width && (st.touched.w || st.view !== 'configure' || st.attempted), showH = errs.height && (st.touched.h || st.view !== 'configure' || st.attempted);
      setErr(R.wErr, wInput, showW ? sizeMessage('width', errs.width) : st.serverErrors.width);
      setErr(R.hErr, hInput, showH ? sizeMessage('height', errs.height) : st.serverErrors.height);
      R.presets.textContent = '';
      cfg.presets.forEach(function (p) {
        if (p[0] < L.min_w_mm || p[0] > L.max_w_mm || p[1] < L.min_h_mm || p[1] > L.max_h_mm) { return; }
        var on = calc.sel.width_mm === p[0] && calc.sel.height_mm === p[1];
        R.presets.appendChild(el('button', { type: 'button', 'class': 'bnr-chip' + (on ? ' is-on' : ''), text: fromMm(p[0], st.unit) + ' × ' + fromMm(p[1], st.unit), onclick: function () {
          st.wMm = p[0]; st.hMm = p[1]; st.wText = fromMm(p[0], st.unit); st.hText = fromMm(p[1], st.unit); wInput.value = st.wText; hInput.value = st.hText; update();
        } }));
      });

      // materials + finishing
      Array.prototype.forEach.call(R.materials.children, function (node) {
        var on = Number(node.getAttribute('data-id')) === st.material;
        node.classList.toggle('is-on', on); node.querySelector('input').checked = on;
      });
      setErr(R.matErr, null, errs.material ? 'Please choose a material.' : (st.serverErrors.material || st.serverErrors.finishing));
      var dimsOk = !errs.width && !errs.height;
      cfg.finishings.forEach(function (f, idx) {
        var node = R.finishings.children[idx], on = !!st.fin[f.id];
        node.classList.toggle('is-on', on); node.querySelector('input').checked = on;
        var price = node.querySelector('.bnr-opt-price b'), detail = node.querySelector('.bnr-opt-price small');
        if (dimsOk) {
          var c = P.finishingCost(f, calc.sel.width_mm, calc.sel.height_mm);
          price.textContent = c.cents === 0 ? 'Included' : '+ ' + money(c.cents);
          detail.textContent = lineDetail({ kind: 'finishing', type: f.type, qty: c.qty, rate_cents: f.amount_cents });
        } else { price.textContent = '—'; detail.textContent = rateText(f); }
      });

      // artwork
      Array.prototype.forEach.call(R.modes.children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-mode') === st.mode ? 'true' : 'false'); });
      R.dropTitle.textContent = st.mode === 'file' ? 'Drop your print file here' : 'Drop logos, sketches or a brief here';
      R.dropRules.textContent = formatList(allowedFormats()) + ' · up to ' + cfg.artwork.max_file_mb + ' MB each';
      fileInput.setAttribute('accept', allowedFormats().map(function (f) { return '.' + f; }).join(','));
      R.notesWrap.hidden = st.mode !== 'brief';
      R.files.textContent = '';
      var art = null;
      st.files.forEach(function (item, idx) {
        var note = item.error ? null : fileNote(item, calc);
        if (!item.error && item.image && st.mode === 'file' && !art) { art = item.image; }
        var state = item.error ? 'bad' : (note && note.warn ? 'warn' : 'ok');
        R.files.appendChild(el('li', { 'class': 'bnr-file is-' + state }, [
          el('span', { 'class': 'bnr-file-icon', html: item.error ? ICON.alert : ICON.file }),
          el('span', { 'class': 'bnr-file-main' }, [
            el('span', { 'class': 'bnr-file-name' }, [el('b', { text: item.name }), el('small', { text: bytesText(item.size) })]),
            el('span', { 'class': 'bnr-file-note', text: item.error ? item.error : (note ? note.text : 'Ready to send with your order') })
          ]),
          el('span', { 'class': 'bnr-file-state', text: state === 'bad' ? 'Not accepted' : state === 'warn' ? 'Please check' : 'Ready' }),
          el('button', { type: 'button', 'class': 'bnr-file-x', 'aria-label': 'Remove ' + item.name, html: ICON.x, onclick: function () {
            if (item.image && !item.file.preview) { URL.revokeObjectURL(item.image.url); }
            st.files.splice(idx, 1); update();
          } })
        ]));
      });
      st.art = art;
      var artProblem = artworkProblem();
      setErr(R.artErr, null, st.serverErrors.artwork || (st.attempted && artProblem ? artProblem : null));

      // preview
      var pw = dimsOk ? calc.sel.width_mm : Math.max(L.min_w_mm, Math.min(maxW, isNaN(calc.sel.width_mm) ? st.lastGood.w : calc.sel.width_mm));
      var phh = dimsOk ? calc.sel.height_mm : Math.max(L.min_h_mm, Math.min(maxH, isNaN(calc.sel.height_mm) ? st.lastGood.h : calc.sel.height_mm));
      st.compact = R.fig.clientWidth > 0 && R.fig.clientWidth < 520;
      R.fig.classList.toggle('is-compact', st.compact);
      R.stage.innerHTML = stageSvg({
        id: id, compact: st.compact, w: pw, h: phh, unit: st.unit, texture: m ? m.texture : 'gloss', finishings: selectedFinishings(), art: art,
        title: 'Preview of a ' + fromMm(pw, st.unit) + ' by ' + fromMm(phh, st.unit) + ' ' + st.unit + ' banner next to a person'
      });
      R.stage.classList.toggle('is-invalid', !dimsOk);
      R.chipSize.textContent = fromMm(pw, st.unit) + ' × ' + fromMm(phh, st.unit) + ' ' + st.unit;
      var areaMm2 = pw * phh;
      R.chipArea.textContent = (st.unit === 'in' || st.unit === 'ft') ? (areaMm2 / 92903.04).toFixed(2) + ' ft² · ' + areaText(areaMm2) : areaText(areaMm2);
      R.chipMat.textContent = m ? m.name : '';

      // price
      R.lines.textContent = '';
      if (q) {
        q.lines.forEach(function (line) {
          R.lines.appendChild(el('div', { 'class': 'bnr-line' }, [
            el('dt', null, [line.name, el('small', { text: lineDetail(line) })]),
            el('dd', { text: line.kind === 'finishing' && line.cents === 0 ? 'Included' : money(line.cents) })
          ]));
        });
      } else {
        R.lines.appendChild(el('div', { 'class': 'bnr-line bnr-line--empty' }, [el('dt', { text: 'Enter a size within the limits to see your price.' }), el('dd', { text: '—' })]));
      }
      R.unitPrice.textContent = q ? money(q.unit_cents) : '—';
      var totalText = q ? money(q.total_cents) : '—';
      if (R.total.textContent !== totalText) {
        R.total.textContent = totalText;
        R.total.classList.remove('is-bump'); void R.total.offsetWidth; R.total.classList.add('is-bump');
      }
      R.totalNote.textContent = q && q.min_adjust_cents > 0
        ? 'Our minimum order is ' + money(cfg.min_order_cents) + ', so ' + money(q.min_adjust_cents) + ' has been added.'
        : 'Checked again on our server when you order. Shipping and tax not included.';
      R.totalNote.classList.toggle('is-min', !!(q && q.min_adjust_cents > 0));
      R.qty.value = String(st.qty);
      setErr(R.sumAlert, null, st.view === 'configure' ? st.notice : null);
      R.cta.disabled = !q;
      R.cta.textContent = ''; R.cta.appendChild(document.createTextNode('Continue to checkout')); R.cta.appendChild(el('span', { html: ICON.arrow }));
      R.cta.hidden = st.view !== 'configure';

      // checkout view
      R.steps.hidden = st.view !== 'configure';
      R.checkout.hidden = st.view !== 'checkout';
      R.grid.hidden = st.view === 'done';
      R.done.hidden = st.view !== 'done';
      if (st.view === 'checkout' && q) {
        R.review.textContent = '';
        var fins = selectedFinishings().map(function (f) { return f.name; });
        var good = goodFiles();
        [['Size', fromMm(q.width_mm, st.unit) + ' × ' + fromMm(q.height_mm, st.unit) + ' ' + st.unit + '  ·  ' + areaText(q.area_mm2)],
          ['Material', m ? m.name : ''], ['Finishing', fins.length ? fins.join(', ') : 'Trimmed to size'],
          ['Artwork', good.length ? good.map(function (f) { return f.name; }).join(', ') : 'Guidelines in your notes'],
          ['Quantity', String(q.quantity)]].forEach(function (r) {
          R.review.appendChild(el('div', null, [el('dt', { text: r[0] }), el('dd', { text: r[1] })]));
        });
      }
      R.place.textContent = st.busy ? 'Placing your order…' : 'Place order · ' + totalText;
      R.place.disabled = st.busy || !q;
      setErr(R.checkAlert, null, st.view === 'checkout' ? st.notice : null);
      ['name', 'email'].forEach(function (k) {
        var msg = st.serverErrors['customer_' + k];
        if (msg) { setErr(R['c_' + k + '_err'], R['c_' + k], msg); }
      });

      // mobile bar
      R.barTotal.textContent = totalText;
      R.barMeta.textContent = q ? (q.quantity > 1 ? q.quantity + ' banners · ' : '') + areaText(q.area_mm2) : 'Check the size';
      R.barBtn.textContent = st.view === 'checkout' ? (st.busy ? 'Placing…' : 'Place order') : 'Checkout';
      R.barBtn.disabled = !q || st.busy;
      R.bar.hidden = st.view === 'done';
    }
    function setErr(node, input, msg) {
      node.hidden = !msg;
      node.textContent = msg || '';
      if (input) { input.classList.toggle('is-bad', !!msg); input.setAttribute('aria-invalid', msg ? 'true' : 'false'); }
    }
    function rateText(f) {
      var r = money(f.amount_cents);
      return f.type === 'per_metre' ? r + ' per metre' : f.type === 'per_sqm' ? r + ' per m²' : f.type === 'per_piece' ? r + ' each' : 'Flat fee';
    }
    function lineDetail(line) {
      var r = money(line.rate_cents);
      if (line.kind === 'material' || line.type === 'per_sqm') { return areaText(line.qty) + ' × ' + r + '/m²'; }
      if (line.type === 'per_metre') { return (line.qty / 1000).toFixed(2) + ' m × ' + r + '/m'; }
      if (line.type === 'per_piece') { return line.qty + ' × ' + r; }
      return 'Flat fee';
    }

    // ---- flow
    function goCheckout() {
      st.attempted = true; st.notice = null;
      var calc = compute();
      if (!calc.quote) { update(); (calc.errors.width ? wInput : hInput).focus(); return; }
      if (artworkProblem()) { update(); R.drop.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
      st.view = 'checkout'; update();
      R.checkout.scrollIntoView({ block: 'start', behavior: 'smooth' });
      if (R.c_name && !st.customer.name) { try { R.c_name.focus({ preventScroll: true }); } catch (e) { /* older browsers */ } }
    }
    function placeOrder() {
      if (st.busy) { return; }
      var calc = compute(), bad = false;
      if (!calc.quote) { st.view = 'configure'; update(); return; }
      if (st.customer.name.trim() === '') { setErr(R.c_name_err, R.c_name, 'Please enter your name.'); bad = true; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(st.customer.email.trim())) { setErr(R.c_email_err, R.c_email, 'Please enter a valid email address so we can confirm your order.'); bad = true; }
      if (bad) { (R.c_name.classList.contains('is-bad') ? R.c_name : R.c_email).focus(); return; }
      var fd = new FormData();
      fd.append('width_mm', String(calc.sel.width_mm)); fd.append('height_mm', String(calc.sel.height_mm));
      fd.append('unit', st.unit); fd.append('quantity', String(st.qty)); fd.append('material_id', String(st.material));
      calc.sel.finishing_ids.forEach(function (fid) { fd.append('finishing_ids[]', String(fid)); });
      fd.append('artwork_mode', st.mode); fd.append('artwork_notes', st.mode === 'brief' ? st.notes : '');
      goodFiles().forEach(function (f) { if (typeof Blob !== 'undefined' && f.file instanceof Blob) { fd.append('artwork[]', f.file, f.name); } });
      fd.append('customer_name', st.customer.name); fd.append('customer_email', st.customer.email);
      fd.append('customer_phone', st.customer.phone); fd.append('customer_notes', st.customer.notes);
      fd.append('client_total_cents', String(calc.quote.total_cents));
      fd.append('website', R.honey.value);
      st.busy = true; st.notice = null; update();
      Promise.resolve(adapter.submit(fd, { quote: calc.quote, state: st })).then(function (res) {
        st.busy = false;
        if (res && res.ok) {
          if (res.redirect) { root.location.href = res.redirect; return; }
          showDone(res, calc.quote);
          return;
        }
        res = res || {};
        if (res.code === 'price_changed' && res.config) {
          cfg = res.config; cur = cfg.currency; initSelection(); buildOptions();
          st.notice = res.error || 'Our prices were updated. Please check the new total.';
        } else if (res.errors) {
          st.serverErrors = res.errors;
          var needConfig = ['width', 'height', 'material', 'finishing', 'quantity', 'artwork'].some(function (k) { return res.errors[k]; });
          if (needConfig) { st.view = 'configure'; st.attempted = true; st.notice = 'Please check the highlighted details, then continue.'; }
        } else {
          st.notice = res.error || 'We could not place your order. Please try again.';
        }
        update();
      }, function () {
        st.busy = false; st.notice = 'We could not reach the server. Check your connection and try again.'; update();
      });
    }
    function showDone(res, quote) {
      st.view = 'done';
      var q = res.quote || quote, m = materialById(st.material);
      R.done.textContent = '';
      R.done.appendChild(el('div', { 'class': 'bnr-done-card' }, [
        el('span', { 'class': 'bnr-done-icon', html: ICON.check }),
        el('p', { 'class': 'bnr-done-eyebrow', text: 'Order received' }),
        el('h2', { 'class': 'bnr-done-title' }, ['Thank you, ', st.customer.name.trim().split(/\s+/)[0] || 'there', '.']),
        el('p', { 'class': 'bnr-done-text' }, ['Your order number is ', el('b', { text: res.order_ref }), '. ', cfg.shop.checkout_note || '']),
        el('dl', { 'class': 'bnr-review bnr-review--done' }, [
          el('div', null, [el('dt', { text: 'Banner' }), el('dd', { text: q.quantity + ' × ' + fromMm(q.width_mm, st.unit) + ' × ' + fromMm(q.height_mm, st.unit) + ' ' + st.unit + (m ? ', ' + m.name : '') })]),
          el('div', null, [el('dt', { text: 'Total' }), el('dd', { text: money(q.total_cents) })]),
          el('div', null, [el('dt', { text: 'Confirmation' }), el('dd', { text: 'Sent to ' + st.customer.email })])
        ]),
        el('button', { type: 'button', 'class': 'bnr-cta bnr-cta--ghost', text: 'Order another banner', onclick: function () {
          st.files.forEach(function (f) { if (f.image && !f.file.preview) { URL.revokeObjectURL(f.image.url); } });
          st.files = []; st.notes = ''; R.notes.value = ''; st.view = 'configure'; st.attempted = false; st.serverErrors = {}; update();
          rootEl.scrollIntoView({ block: 'start' });
        } })
      ]));
      update();
      R.done.focus();
      R.done.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }

    buildOptions();
    update();
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(function () {
        var compact = R.fig.clientWidth > 0 && R.fig.clientWidth < 520;
        if (compact !== st.compact) { update(); }
      }).observe(R.fig);
    }
    if (preset.files) { addFiles(preset.files); }
    if (preset.sample && adapter.sampleArtwork) { adapter.sampleArtwork().then(function (f) { addFiles([f]); }); }
    if (preset.customer) {
      ['name', 'email', 'phone', 'notes'].forEach(function (k) { if (preset.customer[k]) { st.customer[k] = preset.customer[k]; R['c_' + k].value = preset.customer[k]; } });
    }
    if (preset.attempt) { st.attempted = true; st.touched = { w: true, h: true }; update(); }
    if (preset.view === 'checkout') { st.view = 'checkout'; update(); }

    return {
      /** Swap in a fresh config (used by the live demo when the admin tables change). */
      setConfig: function (next) { cfg = next; cur = cfg.currency; initSelection(); buildOptions(); recheckFiles(); update(); },
      getQuote: function () { return compute().quote; }
    };
  }

  /** ?w=300&h=100&unit=cm&material=2&finishing=1,2&qty=2 - deep links to a ready-made configuration. */
  function readPreset() {
    var out = {}, q;
    try { q = new URLSearchParams(root.location.search); } catch (e) { return out; }
    function num(k) { var v = parseFloat(q.get(k)); return isNaN(v) ? null : v; }
    out.w = num('w'); out.h = num('h');
    if (q.get('unit')) { out.unit = q.get('unit'); }
    if (q.get('material')) { out.material = parseInt(q.get('material'), 10); }
    if (q.get('finishing') != null) { out.finishing = q.get('finishing').split(',').map(function (s) { return parseInt(s, 10); }).filter(function (n) { return !isNaN(n); }); }
    if (q.get('qty')) { out.qty = parseInt(q.get('qty'), 10) || 1; }
    return out;
  }

  /** Talks to order.php. Resolves with the server's JSON whatever the HTTP status. */
  function httpAdapter(o) {
    return {
      submit: function (formData) {
        formData.append('token', o.token);
        return fetch(o.url, { method: 'POST', body: formData, headers: { 'Accept': 'application/json', 'X-Requested-With': 'fetch' }, credentials: 'same-origin' })
          .then(function (r) { return r.json(); });
      }
    };
  }

  root.BannerConfigurator = { mount: mount, httpAdapter: httpAdapter, stageSvg: stageSvg, readPreset: readPreset };
})(window);
