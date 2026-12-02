/*!
 * Live-demo data layer.
 *
 * The demo pages (index.html, admin.html) run the exact same front-end files as the PHP build
 * (banner-order/assets/*). Only this file differs: instead of talking to PHP + MySQL it keeps the
 * tables in the browser's localStorage, so everything can be tried on a static host.
 * Nothing here is used by the real installation.
 */
(function (root) {
  'use strict';
  var P = root.BannerPricing, KEY = 'bnr-demo-v1', mem = null;
  var FORMATS = ['pdf', 'ai', 'eps', 'tif', 'tiff', 'jpg', 'jpeg', 'png', 'psd', 'svg', 'doc', 'docx', 'txt', 'zip'];
  var SETTINGS = {
    shop_name: 'Custom Banners', page_title: 'Custom banner',
    page_intro: 'Any size, printed and finished to order. Your price updates as you type.',
    currency_symbol: '$', currency_code: 'USD', currency_position: 'before', min_order: '25.00',
    notify_email: '', customer_email_copy: '1', accent_color: '#2B4DFF',
    checkout_note: 'No payment is taken on this page. We check your artwork first, then email you a secure payment link.',
    min_width_cm: '30', max_width_cm: '1000', min_height_cm: '30', max_height_cm: '300',
    default_width_cm: '300', default_height_cm: '100', default_unit: 'cm', units: 'cm,m,in,ft',
    max_quantity: '50', size_presets: '200x100, 300x100, 400x120, 600x150',
    max_file_mb: '100', max_files: '3', artwork_formats: 'pdf,ai,eps,tif,tiff,jpg,jpeg,png',
    brief_formats: 'pdf,doc,docx,txt,jpg,jpeg,png,zip', min_dpi: '50',
    artwork_guidelines: 'Build your file at full size, or at 1:10 scale and 10x the resolution.\nKeep text and logos 3 cm away from every edge; hems and pole pockets use that space.\nSave as PDF with fonts outlined. CMYK is preferred, RGB is converted for you.\nPhotos should be at least 50 dpi at full size; 100 dpi if the banner is read up close.'
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function toCents(v) {
    var s = String(v == null ? '' : v).replace(/[, ]/g, '').trim();
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) { return null; }
    var p = s.split('.');
    return parseInt(p[0], 10) * 100 + parseInt(((p[1] || '0') + '0').slice(0, 2), 10);
  }
  function fromCents(c) { var f = String(c % 100); return ((c - (c % 100)) / 100) + '.' + (f.length < 2 ? '0' + f : f); }
  function csv(v) { return String(v || '').split(',').map(function (s) { return s.trim().toLowerCase(); }).filter(Boolean); }
  function intIn(v, min, max) { var s = String(v == null ? '' : v).trim(); if (!/^\d{1,9}$/.test(s)) { return null; } var n = parseInt(s, 10); return n < min || n > max ? null : n; }
  function presets(text) {
    var out = [];
    String(text).split(',').forEach(function (item) { var m = /^\s*(\d{1,4})\s*[x×]\s*(\d{1,4})\s*$/i.exec(item); if (m) { out.push([parseInt(m[1], 10) * 10, parseInt(m[2], 10) * 10]); } });
    return out.slice(0, 6);
  }

  function seed() {
    var s = {
      v: 1, seq: 10, settings: clone(SETTINGS),
      materials: [
        { id: 1, name: 'Standard vinyl · 13 oz', description: 'Everyday 440 gsm PVC, indoors and out.', rate: '14.00', max_width_cm: null, max_height_cm: null, texture: 'gloss', is_active: true },
        { id: 2, name: 'Heavy-duty vinyl · 18 oz', description: 'Thick blockout PVC that lasts outdoors.', rate: '19.50', max_width_cm: null, max_height_cm: null, texture: 'matte', is_active: true },
        { id: 3, name: 'Mesh vinyl', description: 'Wind passes through. Made for fences.', rate: '17.00', max_width_cm: null, max_height_cm: null, texture: 'mesh', is_active: true },
        { id: 4, name: 'Polyester fabric', description: 'Soft and glare-free, for indoor displays.', rate: '24.00', max_width_cm: null, max_height_cm: 150, texture: 'fabric', is_active: true }
      ],
      finishings: [
        { id: 1, name: 'Hemmed edges', description: 'Stitched on all four sides.', charge_type: 'per_metre', amount: '1.50', edges: 'all', spacing_cm: null, style: 'hem', is_default: true, is_active: true },
        { id: 2, name: 'Pole pockets', description: 'Sleeves at top and bottom.', charge_type: 'per_metre', amount: '3.00', edges: 'top_bottom', spacing_cm: null, style: 'pocket', is_default: false, is_active: true },
        { id: 3, name: 'Eyelets', description: 'One at least every 50 cm.', charge_type: 'per_piece', amount: '0.40', edges: 'all', spacing_cm: 50, style: 'eyelet', is_default: false, is_active: false }
      ],
      orders: []
    };
    var cfg = publicConfig(s), now = Date.now();
    function order(ref, minsAgo, status, name, email, phone, w, h, qty, mat, fins, mode, notes, files, cnotes) {
      var material = cfg.materials.filter(function (m) { return m.id === mat; })[0];
      var finishing = cfg.finishings.filter(function (f) { return fins.indexOf(f.id) >= 0; });
      var q = P.quote({ width_mm: w, height_mm: h, quantity: qty, material: material, finishings: finishing, min_order_cents: cfg.min_order_cents });
      s.orders.push({
        id: s.seq++, ref: ref, status: status, created_at: new Date(now - minsAgo * 60000).toISOString(),
        customer: { name: name, email: email, phone: phone, notes: cnotes || '' },
        width_mm: w, height_mm: h, unit: 'cm', quantity: qty, material: material.name,
        finishing: finishing.map(function (f) { return f.name; }).join(', '), artwork_mode: mode, artwork_notes: notes,
        unit_cents: q.unit_cents, total_cents: q.total_cents, currency: 'USD', quote: q, files: files
      });
    }
    order('BN-7K4M2Q', 38, 'new', 'Jamie Rivera', 'jamie.rivera@example.com', '(555) 010-4477', 3000, 1000, 2, 1, [1, 2], 'file', '',
      [{ id: 1, name: 'summer-sale-banner.jpg', size_bytes: 428162, width_px: 6000, height_px: 2000 }], 'Needed by Friday for the weekend market.');
    order('BN-Q8T3WN', 190, 'in_production', 'Priya Nair', 'priya@example.com', '', 4000, 1200, 1, 3, [1], 'file', '',
      [{ id: 2, name: 'site-fence-banner.pdf', size_bytes: 19293798, width_px: null, height_px: null }]);
    order('BN-D5HX9R', 1500, 'confirmed', 'Marcus Lee', 'marcus.lee@example.com', '(555) 010-2291', 2000, 1000, 4, 2, [1], 'brief',
      'Grand opening banner. Dark blue background, our logo on the left, phone number as large as possible.',
      [{ id: 3, name: 'logo-vector.pdf', size_bytes: 812400, width_px: null, height_px: null }]);
    order('BN-M2VB6C', 4400, 'completed', 'Elena Petrova', 'elena.p@example.com', '', 1500, 800, 1, 4, [], 'file', '',
      [{ id: 4, name: 'backdrop-final.png', size_bytes: 6501171, width_px: 4500, height_px: 2400 }]);
    return s;
  }
  function read() {
    if (mem) { return mem; }
    try {
      var raw = root.localStorage.getItem(KEY);
      if (raw) { var s = JSON.parse(raw); if (s && s.v === 1) { mem = s; return s; } }
    } catch (e) { /* private mode or file:// - keep the data in memory */ }
    mem = seed();
    return mem;
  }
  function write(s) { mem = s; try { root.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* in-memory only */ } }
  function later(value, ms) { return new Promise(function (resolve) { setTimeout(function () { resolve(value); }, ms == null ? 280 : ms); }); }

  /** Same shape as Store::publicConfig() in PHP. */
  function publicConfig(s) {
    var st = s.settings;
    return {
      shop: { name: st.shop_name, title: st.page_title, intro: st.page_intro, checkout_note: st.checkout_note },
      currency: { symbol: st.currency_symbol, code: st.currency_code, position: st.currency_position },
      limits: { min_w_mm: st.min_width_cm * 10, max_w_mm: st.max_width_cm * 10, min_h_mm: st.min_height_cm * 10, max_h_mm: st.max_height_cm * 10, max_qty: parseInt(st.max_quantity, 10) },
      units: { 'default': st.default_unit, enabled: csv(st.units) },
      defaults: { w_mm: st.default_width_cm * 10, h_mm: st.default_height_cm * 10 },
      presets: presets(st.size_presets),
      min_order_cents: toCents(st.min_order) || 0,
      materials: s.materials.filter(function (m) { return m.is_active; }).map(function (m) {
        return { id: m.id, name: m.name, description: m.description, rate_cents: toCents(m.rate), max_w_mm: m.max_width_cm ? m.max_width_cm * 10 : null, max_h_mm: m.max_height_cm ? m.max_height_cm * 10 : null, texture: m.texture };
      }),
      finishings: s.finishings.filter(function (f) { return f.is_active; }).map(function (f) {
        return { id: f.id, name: f.name, description: f.description, type: f.charge_type, amount_cents: toCents(f.amount), edges: f.edges, spacing_mm: f.spacing_cm ? f.spacing_cm * 10 : null, style: f.style, is_default: !!f.is_default };
      }),
      artwork: { max_file_mb: parseInt(st.max_file_mb, 10), max_files: parseInt(st.max_files, 10), formats: csv(st.artwork_formats), brief_formats: csv(st.brief_formats), min_dpi: parseInt(st.min_dpi, 10), guidelines: st.artwork_guidelines },
      theme: { accent: st.accent_color }
    };
  }
  function adminConfig(s) {
    return { settings: clone(s.settings), materials: clone(s.materials), finishings: clone(s.finishings), meta: { formats: FORMATS, server_upload_mb: 128, php: 'demo', database: 'browser', version: '1.0.0' } };
  }

  // ---- the same rules lib/Store.php enforces on the server, so the demo behaves like the real thing
  function saveRows(list, rows, deleted) {
    var s = read(), errors = {}, clean = [], active = 0, isMat = list === 'materials';
    rows.forEach(function (row, i) {
      var err = {}, name = String(row.name || '').trim();
      if (!name) { err.name = isMat ? 'Give this material a name.' : 'Give this option a name.'; }
      var cents = toCents(isMat ? row.rate : row.amount), out;
      if (isMat) {
        if (cents === null || cents < 1 || cents > 999999) { err.rate = 'Enter a price per m² between 0.01 and 9,999.99.'; }
        out = { id: row.id || null, name: name, description: String(row.description || '').trim(), rate: fromCents(cents || 0), texture: row.texture || 'gloss', is_active: !!row.is_active };
        ['max_width_cm', 'max_height_cm'].forEach(function (k) {
          var raw = String(row[k] == null ? '' : row[k]).trim();
          out[k] = raw === '' ? null : intIn(raw, 1, 5000);
          if (raw !== '' && out[k] === null) { err[k] = 'Leave empty, or enter 1 to 5000 cm.'; }
        });
        if (out.is_active) { active++; }
      } else {
        if (cents === null || cents > 999999) { err.amount = 'Enter an amount between 0.00 and 9,999.99.'; }
        if (row.charge_type === 'per_metre' && row.edges === 'corners') { err.edges = 'A per-metre charge needs edges, not corners.'; }
        var spacing = null;
        if (row.charge_type === 'per_piece' && row.edges !== 'corners') {
          spacing = intIn(row.spacing_cm, 1, 1000);
          if (spacing === null) { err.spacing_cm = 'Enter the spacing in cm (1 to 1000).'; }
        }
        out = { id: row.id || null, name: name, description: String(row.description || '').trim(), charge_type: row.charge_type, amount: fromCents(cents || 0), edges: row.edges, spacing_cm: spacing, style: row.style || 'none', is_default: !!row.is_default, is_active: !!row.is_active };
      }
      if (Object.keys(err).length) { errors[i] = err; }
      clean.push(out);
    });
    if (Object.keys(errors).length) { return { ok: false, errors: { rows: errors }, config: adminConfig(s) }; }
    if (isMat && !active) { return { ok: false, errors: { form: 'Keep at least one material active, otherwise customers cannot order.' }, config: adminConfig(s) }; }
    clean.forEach(function (r) { if (!r.id) { r.id = s.seq++; } });
    s[list] = clean;
    write(s);
    return { ok: true, config: adminConfig(s) };
  }
  function saveSettings(group, v) {
    var s = read(), err = {}, out = {};
    if (group === 'limits') {
      ['min_width_cm', 'max_width_cm', 'min_height_cm', 'max_height_cm', 'default_width_cm', 'default_height_cm'].forEach(function (k) {
        out[k] = intIn(v[k], 1, 5000); if (out[k] === null) { err[k] = 'Enter a whole number of cm between 1 and 5000.'; }
      });
      if (!Object.keys(err).length) {
        ['width', 'height'].forEach(function (side) {
          if (out['min_' + side + '_cm'] >= out['max_' + side + '_cm']) { err['max_' + side + '_cm'] = 'Maximum ' + side + ' must be larger than the minimum.'; }
          else if (out['default_' + side + '_cm'] < out['min_' + side + '_cm'] || out['default_' + side + '_cm'] > out['max_' + side + '_cm']) { err['default_' + side + '_cm'] = 'The starting ' + side + ' must sit between the minimum and maximum.'; }
        });
      }
      var units = ['cm', 'm', 'in', 'ft'].filter(function (u) { return csv(v.units).indexOf(u) >= 0; });
      if (!units.length) { err.units = 'Offer at least one unit.'; }
      out.units = units.join(','); out.default_unit = v.default_unit;
      if (units.indexOf(v.default_unit) < 0) { err.default_unit = 'The default unit must be one of the units you offer.'; }
      out.max_quantity = intIn(v.max_quantity, 1, 10000); if (out.max_quantity === null) { err.max_quantity = 'Enter a quantity between 1 and 10,000.'; }
      var items = String(v.size_presets || '').split(',').filter(function (x) { return x.trim() !== ''; });
      if (presets(v.size_presets).length !== items.length || items.length > 6) { err.size_presets = 'Use up to six sizes in cm, e.g. 200x100, 300x100.'; }
      out.size_presets = String(v.size_presets || '').trim();
    } else if (group === 'artwork') {
      out.max_file_mb = intIn(v.max_file_mb, 1, 2048); if (out.max_file_mb === null) { err.max_file_mb = 'Enter a size between 1 and 2048 MB.'; }
      out.max_files = intIn(v.max_files, 1, 10); if (out.max_files === null) { err.max_files = 'Enter a number between 1 and 10.'; }
      ['artwork_formats', 'brief_formats'].forEach(function (k) {
        var f = FORMATS.filter(function (x) { return csv(v[k]).indexOf(x) >= 0; });
        if (!f.length) { err[k] = 'Allow at least one file format.'; }
        out[k] = f.join(',');
      });
      out.min_dpi = intIn(v.min_dpi, 0, 600); if (out.min_dpi === null) { err.min_dpi = 'Enter 0 (no check) to 600 dpi.'; }
      out.artwork_guidelines = String(v.artwork_guidelines || '').trim();
    } else {
      ['shop_name', 'page_title'].forEach(function (k) { out[k] = String(v[k] || '').trim(); if (!out[k]) { err[k] = 'This cannot be empty.'; } });
      out.page_intro = String(v.page_intro || '').trim(); out.checkout_note = String(v.checkout_note || '').trim();
      out.currency_symbol = String(v.currency_symbol || '').trim().slice(0, 4); if (!out.currency_symbol) { err.currency_symbol = 'Enter a symbol such as $ or €.'; }
      out.currency_code = String(v.currency_code || '').trim().toUpperCase(); if (!/^[A-Z]{3}$/.test(out.currency_code)) { err.currency_code = 'Use a three-letter code such as USD.'; }
      out.currency_position = v.currency_position === 'after' ? 'after' : 'before';
      var min = toCents(v.min_order); if (min === null) { err.min_order = 'Enter an amount such as 25.00 (0 for no minimum).'; }
      out.min_order = fromCents(min || 0);
      out.notify_email = String(v.notify_email || '').trim();
      if (out.notify_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.notify_email)) { err.notify_email = 'This does not look like an email address.'; }
      out.customer_email_copy = v.customer_email_copy === '1' ? '1' : '0';
      out.accent_color = String(v.accent_color || '').trim().toUpperCase(); if (!/^#[0-9A-F]{6}$/.test(out.accent_color)) { err.accent_color = 'Use a hex colour such as #2B4DFF.'; }
    }
    if (Object.keys(err).length) { return { ok: false, errors: { fields: err }, config: adminConfig(s) }; }
    Object.keys(out).forEach(function (k) { s.settings[k] = String(out[k]); });
    write(s);
    return { ok: true, config: adminConfig(s) };
  }

  var Demo = {
    publicConfig: function () { return publicConfig(read()); },
    reset: function () { mem = null; try { root.localStorage.removeItem(KEY); } catch (e) { /* ignore */ } },
    /** Fires when the tables change in another tab (e.g. the admin demo), so the order page re-prices live. */
    onChange: function (cb) { root.addEventListener('storage', function (e) { if (e.key === KEY || e.key === null) { mem = null; cb(publicConfig(read())); } }); },
    configuratorAdapter: function () {
      return {
        submit: function (fd, ctx) {
          var s = read(), q = ctx.quote, st = ctx.state, alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', ref = 'BN-', i;
          for (i = 0; i < 6; i++) { ref += alphabet.charAt(Math.floor(Math.random() * alphabet.length)); }
          s.orders.unshift({
            id: s.seq++, ref: ref, status: 'new', created_at: new Date().toISOString(),
            customer: { name: st.customer.name, email: st.customer.email, phone: st.customer.phone, notes: st.customer.notes },
            width_mm: q.width_mm, height_mm: q.height_mm, unit: st.unit, quantity: q.quantity, material: q.lines[0].name,
            finishing: q.lines.slice(1).map(function (l) { return l.name; }).join(', '), artwork_mode: st.mode, artwork_notes: st.mode === 'brief' ? st.notes : '',
            unit_cents: q.unit_cents, total_cents: q.total_cents, currency: s.settings.currency_code, quote: q,
            files: st.files.filter(function (f) { return !f.error; }).map(function (f) { return { id: s.seq++, name: f.name, size_bytes: f.size, width_px: f.image ? f.image.w : null, height_px: f.image ? f.image.h : null }; })
          });
          write(s);
          return later({ ok: true, order_ref: ref, quote: q, redirect: null }, 650);
        },
        sampleArtwork: function () {
          var fallback = { name: 'summer-sale-banner.jpg', size: 428162, preview: { url: 'demo/sample-artwork.jpg', w: 6000, h: 2000 } };
          if (root.location.protocol === 'file:') { return Promise.resolve(fallback); }
          return fetch('demo/sample-artwork.jpg').then(function (r) { if (!r.ok) { throw new Error('missing'); } return r.blob(); })
            .then(function (b) { return new File([b], 'summer-sale-banner.jpg', { type: 'image/jpeg' }); })
            .catch(function () { return fallback; });
        }
      };
    },
    adminAdapter: function () {
      return {
        demo: true,
        load: function () { var s = read(); return later({ ok: true, config: adminConfig(s), orders: clone(s.orders) }, 0); },
        saveMaterials: function (rows) { return later(saveRows('materials', rows)); },
        saveFinishings: function (rows) { return later(saveRows('finishings', rows)); },
        saveSettings: function (group, values) { return later(saveSettings(group, values)); },
        setOrderStatus: function (id, status) { var s = read(); s.orders.forEach(function (o) { if (o.id === id) { o.status = status; } }); write(s); return later({ ok: true }, 120); },
        changePassword: function () { return later({ ok: true }); },
        fileUrl: function () { return null; },
        reset: function () { Demo.reset(); }
      };
    }
  };
  root.BannerDemo = Demo;
})(window);
